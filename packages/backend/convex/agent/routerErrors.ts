"use node";
import { ProviderError } from "./generation";

// On OpenRouter, "Google" denotes Vertex, while AI Studio has its own identifier.
// Only report recognized values. An INVALID_ARGUMENT alone does not identify a field.
function invalidArgumentSource(detail: string) {
  try {
    const body = JSON.parse(detail);
    const metadata = (body.error ?? body).metadata;
    const provider = metadata?.provider_name;
    if (provider === "Google" || provider === "Google Vertex") return "Google Vertex";
    if (provider === "Google AI Studio") return "Google AI Studio";
  } catch {
    // The adapter may expose a plain error message.
  }
  return "Le fournisseur";
}

// Upstream errors can echo prompts, API keys or image data. Only return known categories.
function badRequestMessage(detail: string) {
  // OpenRouter can omit the upstream message and return only metadata.error_type.
  if (/\bzdr\b|zero.data.retention|stored image url|signed url/i.test(detail))
    return "Ce compte OpenRouter ne permet pas les URL temporaires requises pour les illustrations (400). Vérifiez ses réglages de conservation.";
  if (/max_tokens_exceeded/i.test(detail))
    return "La réponse a atteint la limite de génération (OpenRouter 400). Demandez moins de cases à la fois.";
  if (/token_limit_exceeded/i.test(detail))
    return "OpenRouter a refusé le budget de jetons demandé (400). Vérifiez la limite de la clé et les crédits disponibles.";
  if (/string_too_long|payload_too_large|request entity too large/i.test(detail))
    return "Une partie de la demande est trop volumineuse (OpenRouter 400). Réduisez les références ou le contexte.";
  if (/invalid_prompt/i.test(detail))
    return "Le modèle a rejeté un message de la conversation (OpenRouter 400).";
  if (/thought.signature|reasoning.details/i.test(detail))
    return "Le modèle a refusé la reprise après une consultation d’outil (OpenRouter 400).";
  if (/too many states|schema.{0,80}(?:complex|large)/i.test(detail))
    return "Le modèle refuse un schéma de réponse trop complexe (OpenRouter 400).";
  if (/function.calling|function.declarations?|tool.choice|tool.calls?|\btools\b/i.test(detail))
    return "Le modèle a refusé la configuration des outils de l’atelier (OpenRouter 400).";
  if (/response.format|schema|structured.output|response.mime.type/i.test(detail))
    return "Le modèle a refusé le format de réponse demandé (OpenRouter 400).";
  if (/context.length|context.window|too many tokens|token limit|input tokens|payload too large/i.test(detail))
    return "Le contexte dépasse la capacité du modèle (OpenRouter 400). Réduisez les références ou ouvrez une nouvelle conversation.";
  if (/image|mime.type|base64/i.test(detail))
    return "Le modèle n’a pas pu lire une image de référence (OpenRouter 400). Vérifiez son format et sa taille.";
  if (/invalid model|not a valid model|model.{0,60}(?:not found|unavailable)/i.test(detail))
    return "Ce modèle est indisponible sur OpenRouter (400). Choisissez un autre modèle.";
  if (/session_id|stream_options|max_completion_tokens|parallel_tool_calls/i.test(detail))
    return "OpenRouter a refusé un paramètre de conversation avancé (400).";
  if (/invalid_argument/i.test(detail))
    return invalidArgumentSource(detail) + " a signalé un paramètre de requête invalide (OpenRouter 400, INVALID_ARGUMENT).";
  if (/invalid_request|invalid argument|malformed/i.test(detail))
    return "Le fournisseur a signalé un paramètre de requête invalide (OpenRouter 400).";
  return "OpenRouter a refusé la demande (400) sans préciser le paramètre en cause.";
}

export function openRouterError(code: number, cost?: number, detail = "") {
  const messages: Record<number, string> = {
    400: badRequestMessage(detail),
    401: "Clé refusée. Reconnectez OpenRouter dans les paramètres.",
    402: "Crédits OpenRouter insuffisants. Rechargez votre compte avant de reprendre.",
    403: "Demande refusée par le fournisseur. Vérifiez le contenu et vos paramètres.",
    429: "Limite OpenRouter atteinte. Réessayez dans quelques instants.",
  };
  return new ProviderError(messages[code] ?? "Le fournisseur n’a pas traité la demande (" + code + ").", cost, code);
}
