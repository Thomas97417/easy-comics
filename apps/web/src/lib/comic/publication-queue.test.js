import { expect, test } from "bun:test";
import { ComicRequestError } from "./errors";
import { blocked, createPublicationQueue, sameSeries } from "./publication-queue";

function chapter(id, seriesId = "lune") {
  return {
    project: { _id: id, ownerId: "creator", revision: 3, pageCount: 2 },
    series: { _id: seriesId, title: "La lune", chapterCount: 1 },
    options: { chapterTitle: id, description: "Une nuit", seriesId },
  };
}

function runQueue() {
  const attempts = [];
  const queue = createPublicationQueue("creator", (job, report, signal) => {
    const pending = Promise.withResolvers();
    attempts.push({ ...pending, job, report, signal });
    return pending.promise;
  });
  const order = () => attempts.map(({ job }) => job.project._id);
  const phases = () => queue.snapshot().map(job => job.state.phase);
  return { queue, attempts, order, phases };
}

test("un seul rendu à la fois, sans doublon ni retrait de l’envoi actif", async () => {
  const { queue, attempts, phases, order } = runQueue();
  const first = queue.enqueue(chapter("un"));
  expect(queue.enqueue(chapter("un"))).toBe(first);
  const second = queue.enqueue(chapter("deux"));
  queue.enqueue(chapter("trois"));
  attempts[0].report({ phase: "uploading", completed: 1, total: 2 });
  expect(phases()).toEqual(["uploading", "queued", "queued"]);
  queue.remove(first);
  queue.remove(second);
  expect(phases()).toEqual(["uploading", "queued"]);
  expect(order()).toEqual(["un"]);
  attempts[0].resolve({ publicationId: "page-un" });
  await Promise.resolve();
  expect(order()).toEqual(["un", "trois"]);
  attempts[0].report({ phase: "finalizing" });
  expect(phases()).toEqual(["done", "preparing"]);
  attempts[1].resolve({ publicationId: "page-trois" });
  await Promise.resolve();
  expect(phases()).toEqual(["done", "done"]);
});

test("une erreur suspend seulement la série concernée, la reprise garde la position et la version", async () => {
  const { queue, attempts, order, phases } = runQueue();
  const first = queue.enqueue(chapter("un"));
  queue.enqueue(chapter("deux"));
  queue.enqueue(chapter("autre", "soleil"));
  attempts[0].reject(new ComicRequestError("Erreur de transfert", 503));
  await Promise.resolve();
  expect(order()).toEqual(["un", "autre"]);
  expect(phases()).toEqual(["failed", "queued", "preparing"]);
  expect(queue.snapshot()[0].state.message).toBe("Erreur de transfert");
  expect(blocked(queue.snapshot()[1], queue.snapshot())).toBe(true);
  queue.retry(first);
  queue.retry(first);
  expect(order()).toEqual(["un", "autre"]);
  attempts[1].resolve({ publicationId: "autre" });
  await Promise.resolve();
  expect(order()).toEqual(["un", "autre", "un"]);
  expect(attempts[2].job.options).toEqual(attempts[0].job.options);
  expect(attempts[2].job.project.revision).toBe(3);
  attempts[2].resolve({ publicationId: "premier" });
  await Promise.resolve();
  expect(order()).toEqual(["un", "autre", "un", "deux"]);
  attempts[3].resolve({ publicationId: "second" });
  await Promise.resolve();
  expect(phases()).toEqual(["done", "done", "done"]);
});

test("le retrait d’un échec débloque le chapitre suivant, une date dépassée ne publie jamais immédiatement", async () => {
  const { queue, attempts, phases, order } = runQueue();
  const late = chapter("hier");
  late.options.publishAt = Date.now() - 1000;
  const id = queue.enqueue(late);
  queue.enqueue(chapter("suite"));
  expect(phases()).toEqual(["failed", "queued"]);
  expect(order()).toEqual([]);
  queue.remove(id);
  expect(order()).toEqual(["suite"]);
  attempts[0].resolve({ publicationId: "suite" });
  await Promise.resolve();
  expect(phases()).toEqual(["done"]);
});

test("les dépendances d’une série en création suivent le projet choisi, même pour des titres identiques", () => {
  const first = { project: chapter("un").project, options: { seriesTitle: "Lune" } };
  const second = { project: chapter("deux").project, series: { creating: "un", title: "Lune" }, options: {} };
  expect(sameSeries(first, second)).toBe(true);
  expect(sameSeries({ ...first, project: chapter("autre").project }, second)).toBe(false);
});

test("retirer une création de série en attente retire aussi les envois qui en dépendent", async () => {
  const { queue, attempts, order, phases } = runQueue();
  queue.enqueue(chapter("en cours"));
  const start = queue.enqueue({ project: chapter("début").project, options: { seriesTitle: "Lune" } });
  queue.enqueue({ project: chapter("suite").project, series: { creating: "début", title: "Lune" }, options: {} });
  queue.enqueue(chapter("autre"));
  queue.remove(start);
  expect(phases()).toEqual(["preparing", "queued"]);
  attempts[0].resolve({ publicationId: "pub" });
  await Promise.resolve();
  expect(order()).toEqual(["en cours", "autre"]);
  queue.reset();
});

test("la fin de session annule la file et ignore les réponses tardives", async () => {
  const { queue, attempts, order } = runQueue();
  const other = chapter("privé");
  other.project.ownerId = "other";
  expect(queue.enqueue(other)).toBeUndefined();
  queue.enqueue(chapter("un"));
  queue.enqueue(chapter("deux"));
  queue.reset();
  expect(attempts[0].signal.aborted).toBe(true);
  attempts[0].resolve({ publicationId: "tardif" });
  await Promise.resolve();
  expect(order()).toEqual(["un"]);
  expect(queue.snapshot()).toEqual([]);
});
