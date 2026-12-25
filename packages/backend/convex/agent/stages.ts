"use node";
import { planDetail } from "../../agent/activity-details";
import { planSchema, type AgentContext, type AgentPlan } from "../../agent/commands";
import { frameGuide, graphicReview, withGraphics } from "../../agent/composition";
import type { PlanningOperation } from "../../agent/activity";
import { bubbles } from "../../agent/bubbles";
import { fonts } from "../../agent/font-guide";
import { pagePresets } from "../../agent/pages";
import { effectGuide } from "../../agent/graphics";
import { soundGuide } from "../../agent/sound-guide";
import { shapes } from "../../panel-shapes";
import { cutPresets, newFrameIds } from "../../agent/cuts";
import type { Doc } from "../_generated/dataModel";
import { correctionPrompt, planStep } from "./corrections";
import { checkPlan, omitNullFields, PlanFormatError } from "./generation";
import type { Phase } from "./planSchema";
import { startPlanning, type Publish } from "./progress";
import { fontInstructions } from "./prompt";

const artwork = `Étape 1 sur 2. Prépare les pages, les cadres, les illustrations, les coupes et les transformations de groupes demandées, dans l'ordre d'exécution. Les outils de l'atelier ont déjà fourni les modèles ci-dessous. Le moteur vérifiera ton plan.
Réserve les zones de lettrage. Ne crée ni texte, ni effet, ni bulle à cette étape. Respecte le nombre de dessins demandé. Pour un panorama continu, crée un cadre unique, illustre-le puis découpe cette même image avec cutPanel, avec tous les traits dans une seule commande. Prévois les gouttières dans le dessin et garde les visages et les gestes hors des séparations. Décris dans message les sujets et les zones à garder libres pour la suite.`;

const lettering = `Étape 2 sur 2. La structure fournie est déjà validée. Renvoie UNIQUEMENT les commandes complémentaires d'effets, de lettrage et de composition. Ne répète aucune commande de la première étape et ne régénère aucune illustration.
${fontInstructions}
Utilise les identifiants des cadres après coupe comme panelId. Les positions des calques sont en pixels de page même pour les enfants. Choisis des positions lisibles dans les polygones, loin des visages et du centre des rayons. Les effets qui remplissent une case n'ont pas besoin de bounds. Les sons restent des addSound modifiables. Utilise des couleurs contrastées et laisse respirer le dessin.
Vérifie chaque détail demandé. Ton message résume la proposition entière à l'auteur. Le moteur va assembler et vérifier les commandes.`;

type Session = ReturnType<typeof startPlanning>;
export type StageRequest = (phase: Phase | "graphics", instruction: string, data: object, tracker: Session["middleware"]) => Promise<unknown>;

const graphicPresets = { sounds: soundGuide, effects: effectGuide };

const graphicInstructions = `Relis l'action case par case. Identifie la source sonore et le geste décisif avant de choisir un outil. Un silence peut être intentionnel. Respecte les scènes calmes et toute exclusion de l'auteur.
Si le récit s'y prête, place le bruitage avec addSound près de la source, dans un espace libre, avec des bounds adaptés, une inclinaison qui suit le mouvement et un contour contrasté. Utilise addEffect dans la case concernée, sous le lettrage. Pour une course, aligne speed sur le mouvement. Pour un choc, place le centre de burst sur le contact en pourcentages de l'effet. Dose densité et opacité pour préserver les silhouettes. Ne duplique pas dans les pixels un élément ajouté en calque.`;

// A final, bounded pass can complete a valid proposal without rewriting it.
// The only allowed additions are editable graphics in already planned frames.
export async function reviewGraphics(
  turn: Doc<"agentTurns">, plan: AgentPlan, context: AgentContext, session: Session, deadline: number, request: StageRequest,
  staged = false,
) {
  const review = graphicReview(turn.text, plan);
  const alreadyReviewed = staged || session.remaining < 2 || session.operations.some(op => op.tool === "repairPlan");
  if (!review || (!review.missing.length && alreadyReviewed)) return plan;
  const illustrated = new Set<string>();
  for (const c of plan.commands) {
    if (c.tool === "generateImage") illustrated.add(c.panelId ?? c.id);
    if (c.tool === "cutPanel" && illustrated.has(c.id)) for (const key of newFrameIds(c)) illustrated.add(key);
  }
  const frames = frameGuide(plan, context).filter(frame => illustrated.has(frame.id));
  if (!frames.length) return plan;
  const operation: PlanningOperation = {
    tool: "repairPlan", repair: "model", status: "running", startedAt: Date.now(), target: "Onomatopées et effets",
  };
  session.operations.push(operation);
  const warn = () => {
    operation.status = "review";
    operation.detail = "Effets et onomatopées à vérifier";
  };
  let result = plan;
  if (session.remaining < 1 || Date.now() >= deadline) warn();
  else {
    await session.flush();
    try {
      const response = await request("graphics", graphicInstructions + `
La proposition est déjà valide. Analyse la séquence et ses temps forts. Si missing liste des outils oubliés, limite tes ajouts à ces outils. Sinon décide si le rythme gagnerait à recevoir des effets ou des sons. Renvoie seulement les nouveaux addEffect et addSound justifiés avec panelId choisi dans cadres, sans répéter les autres commandes ni leur contenu. Si rien ne manque ou si l'auteur veut des illustrations seules, renvoie commands vide. Résume la proposition complète dans message.`,
        { structure: plan, cadres: frames, ...review, ...graphicPresets }, session.middleware);
      const supplement = planSchema.safeParse(omitNullFields(response));
      if (!supplement.success || !supplement.data.commands.every(c =>
        (c.tool === "addSound" || c.tool === "addEffect") &&
        (!review.missing.length || review.missing.includes(c.tool)) &&
        frames.some(f => c.panelId === f.id && c.pageId === f.pageId))) {
        throw new PlanFormatError("Finitions hors périmètre.", "scope");
      }
      const { message, commands } = supplement.data;
      if (commands.length) {
        const merged = withGraphics(plan.commands, commands);
        result = checkPlan({ message, commands: merged }, context, "simulation").plan;
        for (const prior of session.operations) {
          if (prior.correctedCommands) prior.correctedCommands = prior.correctedCommands.map(i => merged.indexOf(plan.commands[i]));
        }
        operation.correctedCommands = commands.map(c => merged.indexOf(c));
      }
      operation.status = "done";
      operation.detail = commands.length ? planDetail(supplement.data) : "Composition conservée";
      if (graphicReview(turn.text, result)?.missing.length) warn();
    } catch (error) {
      if (!(error instanceof PlanFormatError)) throw error;
      warn();
    }
  }
  operation.durationMs = Date.now() - operation.startedAt;
  await session.flush();
  return result;
}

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
  const second = await stage("lettering", lettering + "\n" + graphicInstructions, {
    structure: first.plan, cadres: frameGuide(first.plan, context), bubbles, fonts, ...graphicPresets,
  }, first.plan);
  const reviewed = await reviewGraphics(turn, second.plan, context, session, deadline, request, true);
  operations.push({ tool: "proposeChanges", status: "done", startedAt: Date.now(), detail: planDetail(reviewed) });
  await session.flush();
  return { ...second.meta, ...first.meta, ...reviewed };
}
