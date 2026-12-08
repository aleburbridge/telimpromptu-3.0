import { createHash } from "node:crypto";
import { currentSegments } from "./segments";
import { PromptObject, ScriptLine, Segment } from "./types";

export const SCRIPT_EDITS_COLLECTION = "scriptSegmentEdits";
export const SCRIPT_SAMPLES_COLLECTION = "scriptReviewSamples";

export interface SegmentEdits {
  name?: string;
  parts?: Pick<Segment, "lines" | "prompts">;
  lines?: Record<string, string>;
  speakers?: Record<string, string>;
  hints?: Record<string, string>;
}

export interface SampleEdits {
  headline?: string;
  responses?: Record<string, string>;
  playerNames?: Record<string, string>;
  lastNames?: Record<string, string>;
}

export function getLeafPrompts(segment: Pick<Segment, "prompts">) {
  return segment.prompts.flatMap(prompt => prompt.subPrompts ?? [prompt]);
}

export function getPartsRevision(segment: Pick<Segment, "lines" | "prompts">) {
  const lines = segment.lines.map(({ speaker, content, name }) => [speaker, content, name]);
  const prompts = getLeafPrompts(segment).map(({ id, description, name }) => [id, description, name]);
  return createHash("sha256").update(JSON.stringify([lines, prompts])).digest("hex");
}

export function applySegmentEdits(segment: Segment, edits?: SegmentEdits): Segment {
  if (!edits) return segment;

  function applyHint(prompt: PromptObject): PromptObject {
    const description = prompt.id && edits?.hints?.[prompt.id];
    return description ? { ...prompt, description } : prompt;
  }

  return {
    ...segment,
    name: edits.name ?? segment.name,
    lines: (edits.parts?.lines ?? segment.lines).map((line, index) => ({
      ...line,
      speaker: edits.speakers?.[index] ?? line.speaker,
      content: edits.lines?.[index] ?? line.content,
    })),
    prompts: (edits.parts?.prompts ?? segment.prompts).map(prompt => prompt.subPrompts
      ? { ...prompt, subPrompts: prompt.subPrompts.map(applyHint) }
      : applyHint(prompt)),
  };
}

function mergeSegmentEdits(segments: Segment[], docs: FirebaseFirestore.DocumentSnapshot[]) {
  const edits = new Map(docs.map(doc => [doc.id, doc.data() as SegmentEdits | undefined]));
  return segments.map(segment => applySegmentEdits(segment, edits.get(segment.id)));
}

export async function loadPublishedCatalog(db: FirebaseFirestore.Firestore) {
  const { docs } = await db.collection(SCRIPT_EDITS_COLLECTION).get();
  return mergeSegmentEdits(currentSegments, docs);
}

export async function loadPublishedSegments(
  db: FirebaseFirestore.Firestore, segments: Segment[], transaction: FirebaseFirestore.Transaction,
) {
  const refs = segments.map(({ id }) => db.collection(SCRIPT_EDITS_COLLECTION).doc(id));
  if (!refs.length) return [];
  return mergeSegmentEdits(segments, await transaction.getAll(...refs));
}

export function getTemplateError(segment: Segment, text: string, context: PromptObject["context"] = [],
  cast: ScriptLine[] = segment.lines,
) {
  const promptIds = new Set([
    ...getLeafPrompts(segment).map(({ id }) => id),
    ...context.map(({ promptId }) => promptId),
  ]);
  const roles = new Set(cast.map(({ speaker }) => speaker.toLowerCase()));
  roles.delete("mother-child");
  for (const [, kind, id] of text.matchAll(/\{([!@#])([^{}]*)\}/g)) {
    if (kind === "!" && promptIds.has(id)) continue;
    if (kind === "#" && id === "headline") continue;
    if (kind === "@" && roles.has(id.replace(/-lastname$/, ""))) continue;
    return `Unknown placeholder {${kind}${id}} in this segment.`;
  }
  return null;
}

export function hasPromptDependencyCycle(segments: Segment[]) {
  const dependencies = new Map<string, Set<string>>();
  for (const segment of segments) {
    for (const { id, description, context = [] } of getLeafPrompts(segment)) {
      if (!id) continue;
      const refs = dependencies.get(id) ?? new Set<string>();
      for (const [, ref] of (description ?? "").matchAll(/\{!([\w-]+)\}/g)) refs.add(ref);
      for (const { promptId } of context) refs.add(promptId);
      dependencies.set(id, refs);
    }
  }

  const visiting = new Set<string>();
  const visited = new Set<string>();
  function hasCycle(id: string): boolean {
    if (visiting.has(id)) return true;
    if (visited.has(id)) return false;
    visiting.add(id);
    if ([...(dependencies.get(id) ?? [])].some(hasCycle)) return true;
    visiting.delete(id);
    visited.add(id);
    return false;
  }

  return [...dependencies.keys()].some(hasCycle);
}
