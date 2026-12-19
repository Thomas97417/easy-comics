"use node";
import type { PlanningOperation } from "../../agent/activity";
import type { AgentContext, AgentPlan } from "../../agent/commands";
import { construction, frameGuide } from "../../agent/composition";
import { bubbles } from "../../agent/bubbles";
import { fonts } from "../../agent/font-guide";
import { pagePresets } from "../../agent/pages";
import { maxPlanningCalls } from "../../agent/models";
import { effects, effectOpacity, soundPresets } from "../../graphic-presets";
import { cuts, shapes } from "../../panel-shapes";
import type { Doc } from "../_generated/dataModel";
import { checkPlan, PlanFormatError, ProviderError } from "./generation";
import type { Phase } from "./planSchema";
import { trackPlanning, type Publish } from "./progress";
import { fontInstructions } from "./prompt";

const artwork = `Étape 1 sur 2. Prépare uniquement les pages, les cadres, les illustrations et les coupes, dans l'ordre d'exécution. Les outils de l'atelier ont déjà fourni les modèles ci-dessous. Le moteur vérifiera ton plan.
Réserve les zones de lettrage. Ne crée ni texte, ni effet, ni bulle à cette étape. Respecte le nombre de dessins demandé. Pour un panorama continu, crée un cadre unique, illustre-le puis découpe cette même image avec cutPanel, sans redemander les deux moitiés. Décris dans message les sujets et les zones à garder libres pour la suite.`;

const lettering = `Étape 2 sur 2. La structure fournie est déjà validée. Renvoie UNIQUEMENT les commandes complémentaires d'effets, de lettrage et de composition. Ne répète aucune commande de la première étape et ne régénère aucune illustration.
${fontInstructions}
Utilise les identifiants des cadres après coupe comme panelId. Les positions des calques sont en pixels de page même pour les enfants. Choisis des positions lisibles dans les polygones, loin des visages et du centre des rayons. Les effets qui remplissent une case n'ont pas besoin de bounds. Les sons restent des addSound modifiables. Utilise des couleurs contrastées et laisse respirer le dessin.
Vérifie chaque détail demandé. Ton message résume la proposition entière à l'auteur. Le moteur va assembler et vérifier les commandes.`;

type StageRequest = (phase: Phase, instruction: string, data: object, tracker: ReturnType<typeof trackPlanning>) => Promise<unknown>;

function combine(response: unknown, base: AgentPlan | undefined, context: AgentContext) {
  if (!response || typeof response !== "object" || !("commands" in response) ||
    !Array.isArray(response.commands) || !("message" in response)) throw new PlanFormatError("Plan JSON incomplet.");
  const { commands, message, ...meta } = response;
  if (commands.some(c => !c || construction.has(c.tool) === !!base)) {
    throw new PlanFormatError("Respecte uniquement les commandes de cette étape, sans répéter la précédente.");
  }
  try {
    const { plan } = checkPlan({ message, commands: [...(base?.commands ?? []), ...commands] }, context, "simulation");
    return { plan, meta };
  } catch (error) {
    if (error instanceof ProviderError) throw new PlanFormatError(error.message);
    throw error;
  }
}

// A single tracker holds the provider budget and the cancellation ticket across
// both model calls. Neither draft becomes runnable until the merged plan passes.
export async function planInStages(
  turn: Doc<"agentTurns">, context: AgentContext, publish: Publish, request: StageRequest,
) {
  const operations: PlanningOperation[] = [];
  let latest: Parameters<Publish>[0] | undefined;
  const tracker = trackPlanning(turn, (progress) => {
    latest = progress;
    return publish(progress);
  }, operations);
  let attempts = 0;
  async function stage(phase: Phase, instruction: string, data: object, base?: AgentPlan) {
    let correction = "";
    for (;;) {
      const op: PlanningOperation = {
        tool: correction ? "repairPlan" : base ? "planLettering" : "planArtwork",
        status: "running", startedAt: Date.now(),
      };
      operations.push(op);
      attempts++;
      try {
        const response = await request(phase, instruction + correction, data, tracker);
        const result = combine(response, base, context);
        op.status = "done";
        return result;
      } catch (error) {
        op.status = "review";
        const remaining = maxPlanningCalls - attempts;
        if (!(error instanceof PlanFormatError) || remaining <= (base ? 0 : 1)) throw error;
        correction = "\nCorrige cette étape uniquement. " + error.message;
      } finally {
        op.durationMs = Date.now() - op.startedAt;
      }
    }
  }

  operations.push({ tool: "getStudioPresets", status: "done", startedAt: Date.now(), durationMs: 0 });
  const first = await stage("artwork", artwork, { shapes, cuts, pages: pagePresets(context.webtoon) });
  if (!first.plan.commands.length) {
    if (latest) await publish({ ...latest, operations, usageCost: undefined });
    return { ...first.meta, ...first.plan };
  }
  const second = await stage("lettering", lettering, {
    structure: first.plan, cadres: frameGuide(first.plan, context), sounds: soundPresets, bubbles, fonts,
    effects: effects.map(({ name, style }) => ({ name, effect: style, opacity: effectOpacity(style.pattern) })),
  }, first.plan);
  operations.push({ tool: "proposeChanges", status: "done", startedAt: Date.now(), durationMs: 0 });
  if (latest && !await publish({ ...latest, operations, usageCost: undefined })) throw new ProviderError("Demande interrompue.");
  return { ...second.meta, ...first.meta, ...second.plan };
}
