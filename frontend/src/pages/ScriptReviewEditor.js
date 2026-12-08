import React, { useState } from "react";
import PromptField, { PromptContext } from "../components/PromptField";
import { sendScriptReviewEdit } from "../utils/scripts-utils";
import PlaceholderTextarea from "./PlaceholderTextarea";

export function EditorAccess({ editorKey, onUnlock, onLock, saving, disabled }) {
  const [isOpen, setIsOpen] = useState(false);
  const [key, setKey] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function unlock(event) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      await sendScriptReviewEdit(key.trim());
      onUnlock(key.trim());
      setKey("");
      setIsOpen(false);
    } catch (error) {
      setError(error.message);
    } finally {
      setPending(false);
    }
  }

  if (editorKey) return (
    <div className="script-review-editor-access">
      <span>Editing enabled</span>
      <button type="button" className="btn btn-secondary" disabled={saving} onClick={onLock}>Lock editing</button>
    </div>
  );

  return (
    <div className="script-review-editor-access">
      {isOpen ? (
        <form className="script-review-key-form" onSubmit={unlock}>
          <label className="field">
            <span className="field-label">Script editor key</span>
            <input className="input" type="password" value={key} onChange={event => setKey(event.target.value)}
              autoComplete="off" required />
          </label>
          <button className="btn btn-primary" disabled={pending || !key.trim()}>Unlock</button>
          <button type="button" className="btn btn-secondary" disabled={pending} onClick={() => {
            setKey("");
            setError("");
            setIsOpen(false);
          }}>Cancel</button>
          {error && <p role="alert" className="script-review-edit-error">{error}</p>}
        </form>
      ) : (
        <button type="button" className="btn btn-secondary" disabled={disabled} onClick={() => setIsOpen(true)}>Unlock editing</button>
      )}
    </div>
  );
}

export function EditForm({ changes, onSave, onCancel, saving, children }) {
  const [error, setError] = useState("");
  const pending = changes.filter(change => change.before !== change.value.trim());

  async function save(event) {
    event.preventDefault();
    if (!pending.length || saving) return;
    setError("");
    try {
      await onSave(pending);
      onCancel();
    } catch (error) {
      setError(error.message);
    }
  }

  return (
    <form className="script-review-edit-form" onSubmit={save}>
      <fieldset className="form-fields" disabled={saving}>
        {children}
        {error && <p role="alert" className="text-danger">{error}</p>}
        <div className="script-review-edit-actions">
          <button className="btn btn-primary" disabled={!pending.length || pending.some(change => !change.value.trim())}>
            {saving ? "Saving…" : "Save"}
          </button>
          <button type="button" className="btn btn-secondary" onClick={onCancel}>Cancel</button>
        </div>
      </fieldset>
    </form>
  );
}

export function EditText({ label, value, onChange, multiline, autoFocus = false }) {
  const Input = multiline ? "textarea" : "input";
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <Input className="input" value={value} onChange={event => onChange(event.target.value)} autoFocus={autoFocus} required />
    </label>
  );
}

export function InlineScriptEdit({ label, target, value, onSave, saving, multiline, speaker, children }) {
  const [draft, setDraft] = useState(null);
  if (draft !== null) {
    const changes = [{ ...draft.target, before: draft.before, value: draft.value }];
    if (speaker) changes.push({ ...draft.target, field: "speaker", before: draft.originalSpeaker, value: draft.speaker });
    return (
      <EditForm changes={changes} onSave={onSave} saving={saving} onCancel={() => setDraft(null)}>
        {speaker && (
          <label className="field">
            <span className="field-label">Speaker</span>
            <select className="input" value={draft.speaker}
              onChange={event => {
                const choice = event.target.value;
                setDraft(current => ({ ...current, speaker: choice }));
              }}>
              {speaker.options.map(({ role, name }) => <option key={role} value={role}>{name}</option>)}
            </select>
          </label>
        )}
        <EditText label={label} value={draft.value} multiline={multiline} autoFocus
          onChange={value => setDraft(current => ({ ...current, value }))} />
        {multiline && <p className="text-sm text-muted">Placeholders such as {"{!prompt-id}"} insert answers into the script</p>}
      </EditForm>
    );
  }

  function beginEdit() {
    if (!saving) setDraft({ target, before: value, value, originalSpeaker: speaker?.value, speaker: speaker?.value });
  }

  return children(saving ? undefined : beginEdit);
}

export function PromptEdits({ preview, onSave, onCancel, saving }) {
  const { filled, definition, segmentId, players, placeholders, partsRevision, answer } = preview;
  const [hint, setHint] = useState(definition.description);
  const [sample, setSample] = useState(answer);
  const changes = [
    { field: "hint", segmentId, key: definition.id, before: definition.description, value: hint, partsRevision },
    { field: "response", key: definition.id, before: answer, value: sample },
  ];
  return (
    <EditForm changes={changes} onSave={onSave} onCancel={onCancel} saving={saving}>
      <PlaceholderTextarea label="Prompt hint" value={hint} onChange={setHint} placeholders={placeholders} />
      {filled.description !== definition.description && <p className="text-sm text-muted">{filled.description}</p>}
      <PromptContext entries={filled.context} />
      <PromptField prompt={{ type: filled.type, description: "Sample response" }} players={players}
        value={sample} onChange={setSample} />
    </EditForm>
  );
}

export function SampleEdit({ preview, onSave, onCancel, saving }) {
  const [draft, setDraft] = useState(preview.value);
  return (
    <EditForm changes={[{ ...preview.target, before: preview.value, value: draft }]}
      onSave={onSave} onCancel={onCancel} saving={saving}>
      <EditText label={preview.label} value={draft} onChange={setDraft} />
    </EditForm>
  );
}
