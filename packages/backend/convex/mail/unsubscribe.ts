import { internal } from "../_generated/api";
import { httpAction } from "../_generated/server";
import { SITE_URL } from "../env";

// Le formulaire de Trame et le POST en un clic (RFC 8058) utilisent le même jeton.
// Un robot qui précharge un lien en GET ne peut donc pas désactiver une alerte.
export const unsubscribe = httpAction(async (ctx, request) => {
  const url = new URL(request.url);
  const token = url.searchParams.get("token");
  if (!token || !/^[a-f0-9-]{36}$/.test(token)) return new Response("Lien invalide.", { status: 400 });
  await ctx.runMutation(internal.chapterAlerts.unsubscribe, { token });
  if (url.searchParams.has("form")) {
    return Response.redirect(new URL("/desabonnement?termine=oui", SITE_URL).href, 303);
  }
  return new Response(null, { status: 204 });
});
