import {
  applySegmentEdits, getLeafPrompts, getPartsRevision, getTemplateError, hasPromptDependencyCycle,
  SampleEdits, SCRIPT_EDITS_COLLECTION, SCRIPT_SAMPLES_COLLECTION, SegmentEdits,
} from "./script-catalog";
import { createScriptReview, isReviewTopic } from "./script-review";
import { currentSegments } from "./segments";
import { PromptObject, Segment } from "./types";

const fields = ["name", "line", "speaker", "hint", "headline", "response", "playerName", "lastName"] as const;
type Field = typeof fields[number];
type TextEdit = {
  field: Field; segmentId?: string; key?: string; before: string; value: string; partsRevision?: string;
};
type PartsEdit = { field: "parts"; segmentId: string; before: string; value: unknown };
type Edit = TextEdit | PartsEdit;

export class ScriptEditError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

function isEdit(input: unknown): input is Edit {
  if (!input || typeof input !== "object") return false;
  const edit = input as Edit;
  if (edit.field === "parts") return typeof edit.segmentId === "string" && typeof edit.before === "string";
  return fields.includes(edit.field) && typeof edit.before === "string" && typeof edit.value === "string" &&
    (edit.segmentId === undefined || typeof edit.segmentId === "string") &&
    (edit.key === undefined || typeof edit.key === "string") &&
    (edit.partsRevision === undefined || typeof edit.partsRevision === "string");
}

function checkValue(edit: Edit, current: string | undefined, value: string, revision?: string) {
  if (current === undefined) throw new ScriptEditError("The item you are editing is no longer in this script.");
  const stale = "partsRevision" in edit && edit.partsRevision !== undefined && edit.partsRevision !== revision;
  if (current !== value && (stale || current !== edit.before)) {
    throw new ScriptEditError("This item changed since you opened it. Refresh the script before saving again.", 409);
  }
}

function readPartText(value: unknown, label: string, limit: number, optional = false) {
  const text = typeof value === "string" ? value.trim() : "";
  if (optional && (value === undefined || value === "")) return "";
  if (!text || Buffer.byteLength(text, "utf8") > limit) {
    throw new ScriptEditError(`Enter ${label} up to ${limit} bytes.`);
  }
  return text;
}

function validateParts(input: unknown, segment: Segment, original: Segment, catalog: Segment[]) {
  const { lines, prompts } = (input ?? {}) as Partial<Pick<Segment, "lines" | "prompts">>;
  if (!Array.isArray(lines) || !lines.length || lines.length > 50 || !Array.isArray(prompts) || prompts.length > 30) {
    throw new ScriptEditError("Keep 1–50 dialogue lines and up to 30 prompts in a segment.");
  }

  const speakers = new Set(original.lines.map(({ speaker }) => speaker));
  const nextLines = lines.map(line => {
    if (!line || !speakers.has(line.speaker)) throw new ScriptEditError("Choose a speaker from this segment.");
    const name = readPartText(line.name, "a part name", 120, true);
    return { speaker: line.speaker, content: readPartText(line.content, "dialogue", 2000), ...(name && { name }) };
  });

  const existing = new Map(getLeafPrompts(segment).map(prompt => [prompt.id, prompt]));
  const nextPrompts = new Map<string, PromptObject>();
  for (const prompt of prompts) {
    const id = prompt?.id;
    const previous = existing.get(id);
    const prefix = `${segment.id}-part-`;
    if (typeof id !== "string" || nextPrompts.has(id) || (!previous &&
        (!id.startsWith(prefix) || !/^[a-f0-9]{32}$/.test(id.slice(prefix.length))))) {
      throw new ScriptEditError("Each prompt needs a unique placeholder for this segment.");
    }
    const name = readPartText(prompt.name, "a part name", 120, true);
    const updated = { ...previous, id, description: readPartText(prompt.description, "a prompt", 2000) };
    delete updated.name;
    nextPrompts.set(id, { ...updated, ...(name && { name }) });
  }

  const updatedPrompts = segment.prompts.flatMap(prompt => {
    if (prompt.subPrompts) {
      const subPrompts = prompt.subPrompts.flatMap(({ id }) => id && nextPrompts.has(id) ? [nextPrompts.get(id)!] : []);
      return subPrompts.length ? [{ ...prompt, subPrompts }] : [];
    }
    return prompt.id && nextPrompts.has(prompt.id) ? [nextPrompts.get(prompt.id)!] : [];
  });
  updatedPrompts.push(...[...nextPrompts].filter(([id]) => !existing.has(id)).map(([, prompt]) => prompt));
  const updatedSegment = { ...segment, lines: nextLines, prompts: updatedPrompts };

  for (const id of existing.keys()) {
    if (!id || nextPrompts.has(id)) continue;
    if (id === segment.continuity?.followUpId || id === segment.continuity?.updateId) {
      throw new ScriptEditError(`Keep {!${id}} so the broadcast can link story updates.`);
    }
    if (catalog.some(candidate => {
      const entry = candidate.id === segment.id ? updatedSegment : candidate;
      const token = `{!${id}}`;
      return entry.lines.some(({ content }) => content.includes(token)) || getLeafPrompts(entry).some(
        ({ description, context }) => description?.includes(token) || context?.some(({ promptId }) => promptId === id),
      );
    })) {
      throw new ScriptEditError(`Remove references to {!${id}} before deleting this prompt.`);
    }
  }

  for (const { content } of nextLines) {
    const error = getTemplateError(updatedSegment, content, [], original.lines);
    if (error) throw new ScriptEditError(error);
  }
  for (const { description, context } of nextPrompts.values()) {
    const error = getTemplateError(updatedSegment, description!, context, original.lines);
    if (error) throw new ScriptEditError(error);
  }
  return { lines: nextLines, prompts: updatedPrompts };
}

export async function saveScriptEdits(db: FirebaseFirestore.Firestore, body: unknown) {
  const { topic, segmentIds, edits } = (body ?? {}) as { topic?: unknown; segmentIds?: unknown; edits?: unknown };
  if (!isReviewTopic(topic) || !Array.isArray(segmentIds) || segmentIds.length > currentSegments.length ||
      !segmentIds.every(id => typeof id === "string") || !Array.isArray(edits) || !edits.length ||
      edits.length > 4 || !edits.every(isEdit) || (edits.length > 1 && edits.some(({ field }) => field === "parts"))) {
    throw new ScriptEditError("Choose a valid script and at least one item to edit.");
  }

  const segmentRefs = currentSegments.map(({ id }) => db.collection(SCRIPT_EDITS_COLLECTION).doc(id));
  const samplesRef = db.collection(SCRIPT_SAMPLES_COLLECTION).doc(topic);
  await db.runTransaction(async transaction => {
    const docs = await transaction.getAll(...segmentRefs, samplesRef);
    const samples = (docs.pop()?.data() ?? {}) as SampleEdits;
    const originals = new Map(currentSegments.map(segment => [segment.id, segment]));
    const overrides = new Map(docs.map(doc => [doc.id, (doc.data() ?? {}) as SegmentEdits]));
    const catalog = currentSegments.map(segment => applySegmentEdits(segment, overrides.get(segment.id)));
    const review = createScriptReview(topic, segmentIds, catalog, samples);
    if (!review) throw new ScriptEditError("The selected script is unavailable.");

    const segmentChanges = new Map<string, SegmentEdits>();
    const sampleChanges = { ...samples };
    let changedSamples = false;
    for (const edit of edits) {
      if (edit.field === "parts") {
        const id = edit.segmentId;
        const segment = catalog.find(segment => segment.id === id);
        const original = originals.get(id);
        if (!segment || !original || !review.segments.some(segment => segment.id === id)) {
          throw new ScriptEditError("Choose a segment in this script.");
        }
        const parts = validateParts(edit.value, segment, original, catalog);
        checkValue(edit, getPartsRevision(segment), getPartsRevision(parts));
        const changes = { ...overrides.get(id), parts };
        delete changes.lines;
        delete changes.speakers;
        delete changes.hints;
        segmentChanges.set(id, changes);
        continue;
      }

      const { field, key, segmentId } = edit;
      const value = edit.value.trim();
      const limit = ["name", "playerName", "lastName"].includes(field) ? 120 : 2000;
      if (!value || Buffer.byteLength(value, "utf8") > limit) {
        throw new ScriptEditError(`Enter text up to ${limit} bytes.`);
      }

      if (field === "name" || field === "line" || field === "speaker" || field === "hint") {
        const id = segmentId ?? "";
        const segment = review.segments.find(segment => segment.id === id);
        const original = originals.get(id);
        const template = catalog.find(segment => segment.id === id);
        if (!segment || !original || !template) throw new ScriptEditError("Choose a segment in this script.");
        const changes = segmentChanges.get(id) ?? { ...overrides.get(id) };

        if (field === "name") {
          checkValue(edit, segment.name, value);
          changes.name = value;
        } else if ((field === "line" || field === "speaker") && key && /^(0|[1-9]\d*)$/.test(key)) {
          const line = segment.lines[Number(key)];
          if (field === "speaker") {
            checkValue(edit, line?.speaker, value, segment.partsRevision);
            if (!segment.speakers.includes(value)) throw new ScriptEditError("Choose a speaker from this segment.");
            changes.speakers = { ...changes.speakers, [key]: value };
          } else {
            checkValue(edit, line?.content, value, segment.partsRevision);
            const error = getTemplateError(template, value, [], original.lines);
            if (error) throw new ScriptEditError(error);
            changes.lines = { ...changes.lines, [key]: value };
          }
        } else if (field === "hint" && key) {
          const prompt = getLeafPrompts(segment).find(prompt => prompt.id === key);
          checkValue(edit, prompt?.description, value, segment.partsRevision);
          const context = getLeafPrompts(template).find(prompt => prompt.id === key)?.context;
          const error = getTemplateError(template, value, context, original.lines);
          if (error) throw new ScriptEditError(error);
          changes.hints = { ...changes.hints, [key]: value };
        } else {
          throw new ScriptEditError("Choose a valid line or prompt.");
        }
        segmentChanges.set(id, changes);
        continue;
      }

      if (field === "headline") {
        checkValue(edit, review.headline, value);
        sampleChanges.headline = value;
      } else if (field === "response" && key && Object.prototype.hasOwnProperty.call(review.responses, key)) {
        checkValue(edit, review.responses[key], value);
        if (key === "whose-mom" && !review.players.some(player => player.id === value)) {
          throw new ScriptEditError("Choose a player in this script.");
        }
        sampleChanges.responses = { ...sampleChanges.responses, [key]: value };
      } else if ((field === "playerName" || field === "lastName") && key) {
        const player = review.players.find(player => player.role === key);
        checkValue(edit, player?.[field], value);
        if (field === "playerName") sampleChanges.playerNames = { ...sampleChanges.playerNames, [key]: value };
        else sampleChanges.lastNames = { ...sampleChanges.lastNames, [key]: value };
      } else {
        throw new ScriptEditError("Choose a sample in this script.");
      }
      changedSamples = true;
    }

    if (edits.some(({ field }) => field === "hint" || field === "parts") && hasPromptDependencyCycle(currentSegments.map(segment =>
      applySegmentEdits(segment, segmentChanges.get(segment.id) ?? overrides.get(segment.id)),
    ))) {
      throw new ScriptEditError("These edits would make prompts wait on each other. Remove the circular reference.");
    }

    for (const [id, changes] of segmentChanges) transaction.set(db.collection(SCRIPT_EDITS_COLLECTION).doc(id), changes);
    if (changedSamples) transaction.set(samplesRef, sampleChanges);
  });
}
