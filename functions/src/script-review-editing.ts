import {
  applySegmentEdits, getLeafPrompts, getTemplateError, hasPromptDependencyCycle,
  SampleEdits, SCRIPT_EDITS_COLLECTION, SCRIPT_SAMPLES_COLLECTION, SegmentEdits,
} from "./script-catalog";
import { createScriptReview, isReviewTopic } from "./script-review";
import { currentSegments } from "./segments";

const fields = ["name", "line", "speaker", "hint", "headline", "response", "playerName", "lastName"] as const;
type Field = typeof fields[number];
type Edit = { field: Field; segmentId?: string; key?: string; before: string; value: string };

export class ScriptEditError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

function isEdit(input: unknown): input is Edit {
  if (!input || typeof input !== "object") return false;
  const edit = input as Edit;
  return fields.includes(edit.field) && typeof edit.before === "string" && typeof edit.value === "string" &&
    (edit.segmentId === undefined || typeof edit.segmentId === "string") &&
    (edit.key === undefined || typeof edit.key === "string");
}

function checkValue(edit: Edit, current: string | undefined, value: string) {
  if (current === undefined) throw new ScriptEditError("The item you are editing is no longer in this script.");
  if (current !== edit.before && current !== value) {
    throw new ScriptEditError("This item changed since you opened it. Refresh the script before saving again.", 409);
  }
}

export async function saveScriptEdits(db: FirebaseFirestore.Firestore, body: unknown) {
  const { topic, segmentIds, edits } = (body ?? {}) as { topic?: unknown; segmentIds?: unknown; edits?: unknown };
  if (!isReviewTopic(topic) || !Array.isArray(segmentIds) || segmentIds.length > currentSegments.length ||
      !segmentIds.every(id => typeof id === "string") || !Array.isArray(edits) || !edits.length ||
      edits.length > 4 || !edits.every(isEdit)) {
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
        if (!segment || !original) throw new ScriptEditError("Choose a segment in this script.");
        const changes = segmentChanges.get(id) ?? { ...overrides.get(id) };

        if (field === "name") {
          checkValue(edit, segment.name, value);
          changes.name = value;
        } else if ((field === "line" || field === "speaker") && key && /^(0|[1-9]\d*)$/.test(key)) {
          const line = segment.lines[Number(key)];
          if (field === "speaker") {
            checkValue(edit, line?.speaker, value);
            if (!segment.speakers.includes(value)) throw new ScriptEditError("Choose a speaker from this segment.");
            changes.speakers = { ...changes.speakers, [key]: value };
          } else {
            checkValue(edit, line?.content, value);
            const error = getTemplateError(original, value);
            if (error) throw new ScriptEditError(error);
            changes.lines = { ...changes.lines, [key]: value };
          }
        } else if (field === "hint" && key) {
          const prompt = getLeafPrompts(segment).find(prompt => prompt.id === key);
          checkValue(edit, prompt?.description, value);
          const context = getLeafPrompts(original).find(prompt => prompt.id === key)?.context;
          const error = getTemplateError(original, value, context);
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

    if (edits.some(({ field }) => field === "hint") && hasPromptDependencyCycle(currentSegments.map(segment =>
      applySegmentEdits(segment, segmentChanges.get(segment.id) ?? overrides.get(segment.id)),
    ))) {
      throw new ScriptEditError("This hint would make prompts wait on each other. Remove the circular reference.");
    }

    for (const [id, changes] of segmentChanges) transaction.set(db.collection(SCRIPT_EDITS_COLLECTION).doc(id), changes);
    if (changedSamples) transaction.set(samplesRef, sampleChanges);
  });
}
