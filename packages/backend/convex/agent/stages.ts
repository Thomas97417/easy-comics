"use node";
import { planDetail } from "../../agent/activity-details";
import type { AgentContext, AgentPlan } from "../../agent/commands";
import { frameGuide } from "../../agent/composition";
import { bubbles } from "../../agent/bubbles";
import { fonts } from "../../agent/font-guide";
import { pagePresets } from "../../agent/pages";
import { effects, effectOpacity } from "../../graphic-presets";
import { soundGuide } from "../../agent/sound-guide";
import { shapes } from "../../panel-shapes";
import { cutPresets } from "../../agent/cuts";
import type { Doc } from "../_generated/dataModel";
import { correctionPrompt, planStep } from "./corrections";
import type { Phase } from "./planSchema";
import { startPlanning, type Publish } from "./progress";
import { fontInstructions } from "./prompt";

const artwork = `Étape 1 sur 2. Prépare les pages, les cadres, les illustrations, les coupes et les transformations de groupes demandées, dans l'ordre d'exécution. Les outils de l'atelier ont déjà fourni les modèles ci-dessous. Le moteur vérifiera ton plan.
Réserve les zones de lettrage. Ne crée ni texte, ni effet, ni bulle à cette étape. Respecte le nombre de dessins demandé. Pour un panorama continu, crée un cadre unique, illustre-le puis découpe cette même image avec cutPanel, avec tous les traits dans une seule commande. Prévois les gouttières dans le dessin et garde les visages et les gestes hors des séparations. Décris dans message les sujets et les zones à garder libres pour la suite.`;

const lettering = `Étape 2 sur 2. La structure fournie est déjà validée. Renvoie UNIQUEMENT les commandes complémentaires d'effets, de lettrage et de composition. Ne répète aucune commande de la première étape et ne régénère aucune illustration.
${fontInstructions}
Utilise les identifiants des cadres après coupe comme panelId. Les positions des calques sont en pixels de page même pour les enfants. Choisis des positions lisibles dans les polygones, loin des visages et du centre des rayons. Les effets qui remplissent une case n'ont pas besoin de bounds. Les sons restent des addSound modifiables. Utilise des couleurs contrastées et laisse respirer le dessin.
Vérifie chaque détail demandé. Ton message résume la proposition entière à l'auteur. Le moteur va assembler et vérifier les commandes.`;

type StageRequest = (phase: Phase, instruction: string, data: object, tracker: ReturnType<typeof startPlanning>["middleware"]) => Promise<unknown>;

export async function planInStages(
  turn: Doc<"agentTurns">, context: AgentContext, publish: Publish, deadline: number, request: StageRequest,
) {
  const session = startPlanning(turn, publish, []);
  const { operations, middleware } = session;
  function stage(phase: Phase, instruction: string, data: object, base?: AgentPlan) {
    return planStep({
      session, phase, context, base, deadline,
      request: correction => request(phase, correction ? instruction + "\n" + correctionPrompt : instruction,
        correction ? { ...data, correction } : data, middleware),
    });
  }

  operations.push({ tool: "getStudioPresets", status: "done", startedAt: Date.now(), target: "Formats, formes et découpes" });
  const first = await stage("artwork", artwork, { shapes, ...cutPresets, pages: pagePresets(context.webtoon) });
  if (!first.plan.commands.length) {
    await session.flush();
    return { ...first.meta, ...first.plan };
  }
  const second = await stage("lettering", lettering, {
    structure: first.plan, cadres: frameGuide(first.plan, context), sounds: soundGuide, bubbles, fonts,
    effects: effects.map(({ name, style }) => ({ name, effect: style, opacity: effectOpacity(style.pattern) })),
  }, first.plan);
  operations.push({ tool: "proposeChanges", status: "done", startedAt: Date.now(), detail: planDetail(second.plan) });
  await session.flush();
  return { ...second.meta, ...first.meta, ...second.plan };
}
