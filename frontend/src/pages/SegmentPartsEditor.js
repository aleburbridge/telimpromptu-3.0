import { useEffect, useRef, useState } from "react";
import { getScriptPromptsById } from "../utils/scripts-utils";

function partValues({ lines, prompts }) {
  return {
    lines: lines.map(({ speaker, content, name }) => ({ speaker, content: content.trim(), name: name?.trim() || undefined })),
    prompts: prompts.map(({ id, description, name }) => ({ id, description: description.trim(), name: name?.trim() || undefined })),
  };
}

export default function SegmentPartsEditor({ segment, onSave, saving }) {
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState("");
  const nextLineKey = useRef(0);
  const toggleRef = useRef(null);
  const returnFocus = useRef(false);

  useEffect(() => {
    if (!draft && returnFocus.current) {
      toggleRef.current?.focus();
      returnFocus.current = false;
    }
  }, [draft]);

  function open() {
    const lines = segment.lines.map((line, index) => ({ ...line, rowKey: index }));
    const prompts = [...getScriptPromptsById([segment]).values()];
    nextLineKey.current = lines.length;
    setDraft({
      lines, prompts, before: segment.partsRevision, initial: JSON.stringify(partValues({ lines, prompts })),
    });
    setError("");
  }

  function update(field, index, changes) {
    setDraft(current => ({ ...current, [field]: current[field].map((row, i) => i === index ? { ...row, ...changes } : row) }));
  }

  function remove(field, index) {
    setDraft(current => ({ ...current, [field]: current[field].filter((_, i) => i !== index) }));
  }

  function close() {
    returnFocus.current = true;
    setDraft(null);
  }

  if (!draft) {
    return (
      <button ref={toggleRef} type="button" className="text-link script-review-parts-button" disabled={saving}
        aria-label={`Edit parts for ${segment.name}`} onClick={open}>Edit parts</button>
    );
  }

  const value = partValues(draft);
  const canSave = JSON.stringify(value) !== draft.initial && value.lines.every(({ content }) => content) &&
    value.prompts.every(({ description }) => description);

  async function save(event) {
    event.preventDefault();
    if (!canSave || saving) return;
    setError("");
    try {
      await onSave([{ field: "parts", segmentId: segment.id, before: draft.before, value }]);
      close();
    } catch (error) {
      setError(error.message);
    }
  }

  function addLine() {
    const line = { rowKey: nextLineKey.current++, speaker: draft.lines.at(-1).speaker, content: "" };
    setDraft(current => ({ ...current, lines: [...current.lines, line] }));
  }

  function addPrompt() {
    const suffix = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
    const prompt = { id: `${segment.id}-part-${suffix}`, description: "" };
    setDraft(current => ({ ...current, prompts: [...current.prompts, prompt] }));
  }

  return (
    <form className="script-review-edit-form script-review-parts-editor" aria-label={`Edit parts for ${segment.name}`} onSubmit={save}>
      <fieldset className="form-fields" disabled={saving}>
        {draft.lines.map(({ rowKey, speaker, content, name }, index) => (
          <fieldset className="form-fields script-review-creator-row" key={rowKey}>
            <legend className="field-label">{name || `Line ${index + 1}`}</legend>
            <PartName value={name} autoFocus={rowKey === 0} onChange={name => update("lines", index, { name })} />
            <label className="field">
              <span className="field-label">Speaker</span>
              <select className="input" value={speaker} onChange={event => update("lines", index, { speaker: event.target.value })}>
                {segment.speakers.map(role => <option key={role} value={role}>{role}</option>)}
              </select>
            </label>
            <label className="field">
              <span className="field-label">Dialogue</span>
              <textarea className="input" required rows={2} maxLength={2000} value={content} autoFocus={rowKey >= segment.lines.length}
                onChange={event => update("lines", index, { content: event.target.value })} />
            </label>
            {draft.lines.length > 1 && (
              <button type="button" className="text-link" onClick={() => remove("lines", index)}>Delete line</button>
            )}
          </fieldset>
        ))}
        <button type="button" className="btn btn-secondary" disabled={draft.lines.length >= 50} onClick={addLine}>Add line</button>
        {draft.prompts.length > 0 && <p className="text-sm text-muted">Use a prompt’s placeholder in dialogue to insert its answer.</p>}
        {draft.prompts.map(({ id, description, name }, index) => (
          <fieldset className="form-fields script-review-creator-row" key={id}>
            <legend className="field-label">{name || `Prompt ${index + 1}`}</legend>
            <PartName value={name} onChange={name => update("prompts", index, { name })} />
            <label className="field">
              <span className="field-label">Prompt for players</span>
              <textarea className="input" required rows={2} maxLength={2000} value={description} autoFocus={!description}
                onChange={event => update("prompts", index, { description: event.target.value })} />
            </label>
            <code className="script-review-part-token">{`{!${id}}`}</code>
            <button type="button" className="text-link" onClick={() => remove("prompts", index)}>Delete prompt</button>
          </fieldset>
        ))}
        <button type="button" className="btn btn-secondary" disabled={draft.prompts.length >= 30} onClick={addPrompt}>Add prompt</button>
        {error && <p role="alert" className="text-danger">{error}</p>}
        <div className="script-review-edit-actions">
          <button className="btn btn-primary" disabled={!canSave}>{saving ? "Saving…" : "Save changes"}</button>
          <button type="button" className="btn btn-secondary" onClick={close}>Cancel</button>
        </div>
      </fieldset>
    </form>
  );
}

function PartName({ value, onChange, autoFocus }) {
  return (
    <label className="field">
      <span className="field-label">Name (optional)</span>
      <input className="input" maxLength={120} value={value ?? ""} autoFocus={autoFocus} onChange={event => onChange(event.target.value)} />
    </label>
  );
}
