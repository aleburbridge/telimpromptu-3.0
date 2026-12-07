import { useId, useRef, useState } from "react";
import { scriptReviewTopics } from "../constants/broadcastTopics";

const storageKey = "script-review:segment-drafts";
const segmentTypes = { introduction: "Opening", segment: "Story", closing: "Closing" };

function readDrafts() {
  try {
    const drafts = JSON.parse(localStorage.getItem(storageKey));
    return Array.isArray(drafts) ? drafts : [];
  } catch {
    return [];
  }
}

export function previewDraft(draft, activeTopic, review) {
  const topic = !draft.topic || draft.topic === "any" ? activeTopic : draft.topic;
  const [{ speaker }] = draft.lines;
  const sampleName = review?.players.find(({ role }) => role === speaker.toLowerCase())?.playerName;
  return {
    topic: scriptReviewTopics[topic],
    headline: (review?.topic === topic && review.headline) || "Tonight’s top story",
    players: [{ id: "name", role: "name", playerName: sampleName ?? speaker }],
    responses: Object.fromEntries(draft.prompts.map(({ id, sample }) => [id, sample || "Sample answer"])),
    segments: [{ ...draft, label: segmentTypes[draft.tag] }],
  };
}

export default function SegmentCreator({ selected, onSelect, defaultTopic }) {
  const savedId = useId();
  const exampleId = useId();
  const lineNumber = useRef(0);
  const promptNumber = useRef(0);
  const [drafts, setDrafts] = useState(readDrafts);
  const [form, setForm] = useState(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  function open(draft) {
    lineNumber.current = Math.max(0, ...(draft?.lines ?? []).map(({ id }) => id));
    promptNumber.current = Math.max(0, ...(draft?.prompts ?? []).map(({ id }) => Number(id.slice(7))));
    setForm(draft ? { ...draft, topic: draft.topic ?? "any" } : {
      name: "", tag: "segment", topic: defaultTopic, lines: [newLine()], prompts: [],
    });
    setError("");
    setStatus("");
  }

  function newLine() {
    return { id: ++lineNumber.current, speaker: "Host", content: "" };
  }

  function updateRow(field, id, changes) {
    setForm({ ...form, [field]: form[field].map(row => row.id === id ? { ...row, ...changes } : row) });
  }

  function removeRow(field, id) {
    setForm({ ...form, [field]: form[field].filter(row => row.id !== id) });
  }

  function save(event) {
    event.preventDefault();
    setError("");
    const { id, name, tag, topic, lines, prompts } = form;
    const draft = {
      id: id ?? `draft-${Date.now()}-${Math.random().toString(36).slice(2)}`, name: name.trim(), tag, topic,
      lines: lines.map(line => ({ ...line, speaker: line.speaker.trim(), content: line.content.trim() })),
      prompts: prompts.map(prompt => ({ ...prompt, description: prompt.description.trim(), sample: prompt.sample.trim() })),
    };
    if (!draft.name || draft.lines.some(({ speaker, content }) => !speaker || !content) ||
        draft.prompts.some(({ description }) => !description)) {
      setError("Enter a segment name, a speaker and dialogue for each line, and text for each prompt.");
      return;
    }

    const placeholders = new Set(["{#headline}", "{#topic}", "{@name}", ...prompts.map(({ id }) => `{!${id}}`)]);
    const templateText = [...lines.map(({ content }) => content), ...prompts.map(({ description }) => description)];
    const unknown = templateText.flatMap(text => text.match(/\{[!@#][^{}]*\}/g) ?? [])
      .find(token => !placeholders.has(token));
    if (unknown) {
      setError(`Unknown placeholder ${unknown}.`);
      return;
    }

    const updated = [draft, ...readDrafts().filter(entry => entry.id !== draft.id)];
    try {
      localStorage.setItem(storageKey, JSON.stringify(updated));
    } catch {
      setError("Could not save this draft in your browser.");
      return;
    }
    setDrafts(updated);
    onSelect(draft);
    setForm(null);
    setStatus("Draft saved in this browser");
  }

  if (!form) {
    return (
      <div className="form-fields script-review-creator">
        <button type="button" className="btn btn-secondary" onClick={() => open()}>Create a segment</button>
        {drafts.length > 0 && (
          <div className="field">
            <label className="field-label" htmlFor={savedId}>Segment drafts</label>
            <select id={savedId} className="input" value={selected?.id ?? ""}
              onChange={event => onSelect(drafts.find(draft => draft.id === event.target.value) ?? null)}>
              <option value="">Choose a draft</option>
              {drafts.map(draft => <option key={draft.id} value={draft.id}>{draft.name}</option>)}
            </select>
            {selected && <button type="button" className="text-link" onClick={() => open(selected)}>Edit draft</button>}
          </div>
        )}
        {status && <p className="text-muted" role="status">{status}</p>}
      </div>
    );
  }

  return (
    <form className="form-fields script-review-creator" onSubmit={save}>
      <label className="field">
        <span className="field-label">Segment name</span>
        <input className="input" value={form.name} required maxLength={120} autoFocus
          onChange={event => setForm({ ...form, name: event.target.value })} />
      </label>
      <label className="field">
        <span className="field-label">Segment type</span>
        <select className="input" value={form.tag} onChange={event => setForm({ ...form, tag: event.target.value })}>
          {Object.entries(segmentTypes).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <label className="field">
        <span className="field-label">Segment topic</span>
        <select className="input" value={form.topic} onChange={event => setForm({ ...form, topic: event.target.value })}>
          <option value="any">Any topic</option>
          {Object.entries(scriptReviewTopics).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <p id={exampleId} className="text-sm text-muted">
        <code>{"I’m {@name}, and tonight we’re covering {#topic}."}</code>
      </p>
      {form.lines.map(({ id, speaker, content }, index) => (
        <fieldset className="form-fields script-review-creator-row" key={id}>
          <legend className="field-label">Line {index + 1}</legend>
          <label className="field">
            <span className="field-label">Speaker</span>
            <input className="input" value={speaker} required maxLength={80}
              onChange={event => updateRow("lines", id, { speaker: event.target.value })} />
          </label>
          <label className="field">
            <span className="field-label">Dialogue</span>
            <textarea className="input" value={content} required rows={3} maxLength={2000} aria-describedby={exampleId}
              onChange={event => updateRow("lines", id, { content: event.target.value })} />
          </label>
          {form.lines.length > 1 && (
            <button type="button" className="text-link" onClick={() => removeRow("lines", id)}>Remove line {index + 1}</button>
          )}
        </fieldset>
      ))}
      <div className="script-review-edit-actions">
        <button type="button" className="btn btn-secondary"
          onClick={() => setForm({ ...form, lines: [...form.lines, newLine()] })}>Add line</button>
        <button type="button" className="btn btn-secondary" onClick={() => {
          const prompt = { id: `answer-${++promptNumber.current}`, description: "", sample: "" };
          setForm({ ...form, prompts: [...form.prompts, prompt] });
        }}>Add prompt</button>
      </div>
      {form.prompts.map(({ id, description, sample }, index) => (
        <fieldset className="form-fields script-review-creator-row" key={id}>
          <legend className="field-label">Prompt {index + 1} <code>{`{!${id}}`}</code></legend>
          <label className="field">
            <span className="field-label">Prompt for players</span>
            <textarea className="input" value={description} required rows={2} maxLength={2000}
              onChange={event => updateRow("prompts", id, { description: event.target.value })} />
          </label>
          <label className="field">
            <span className="field-label">Sample answer (optional)</span>
            <input className="input" value={sample} maxLength={2000}
              onChange={event => updateRow("prompts", id, { sample: event.target.value })} />
          </label>
          <button type="button" className="text-link" onClick={() => removeRow("prompts", id)}>Remove prompt {index + 1}</button>
        </fieldset>
      ))}
      {error && <p className="script-review-edit-error" role="alert">{error}</p>}
      <div className="script-review-edit-actions">
        <button className="btn btn-primary" type="submit">Save draft</button>
        <button className="btn btn-secondary" type="button" onClick={() => setForm(null)}>Cancel</button>
      </div>
    </form>
  );
}
