import React, { useEffect, useId, useRef, useState } from "react";
import PromptField from "../components/PromptField";
import { awardsShowTopic, scriptReviewTopics } from "../constants/broadcastTopics";
import {
  fillPromptPlaceholders, getPromptPlaceholders, getScriptPromptsById, getScriptReview, renderTeleprompterDialogue,
  sendScriptReviewEdit,
} from "../utils/scripts-utils";
import { EditorAccess, InlineScriptEdit, PromptEdits, SampleEdit } from "./ScriptReviewEditor";
import SegmentCreator, { previewDraft } from "./SegmentCreator";
import SegmentPartsEditor from "./SegmentPartsEditor";
import "./Teleprompter.css";
import "./ScriptReview.css";

function SegmentSelect({ label, value, options, placeholder, onChange, action }) {
  const inputId = useId();
  return (
    <div className="field">
      <div className="script-review-field-heading">
        <label className="field-label" htmlFor={inputId}>{label}</label>
        {action}
      </div>
      <select className="input" id={inputId} value={value} onChange={event => onChange(event.target.value)}>
        {placeholder && <option value="" disabled>{placeholder}</option>}
        {options.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
      </select>
    </div>
  );
}

export default function ScriptReview({ preview }) {
  const previewRef = useRef(null);
  const promptDialogRef = useRef(null);
  const [request, setRequest] = useState({ topic: "other" });
  const [result, setResult] = useState({});
  const [promptPreview, setPromptPreview] = useState(null);
  const [editorKey, setEditorKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState("");
  const [draft, setDraft] = useState(null);
  const { review, error } = preview ? { review: preview } : result;
  const loading = !preview && result.request !== request;
  const activeTopic = preview?.topic ?? request.topic;
  const isAwardsShow = activeTopic === awardsShowTopic.toLowerCase();
  const displayedReview = draft ? previewDraft(draft, activeTopic, review) : review;
  const canEditPreview = editorKey && !draft;

  useEffect(() => {
    if (preview) return;
    const controller = new AbortController();
    const { topic, segmentIds } = request;

    getScriptReview(topic, segmentIds, controller.signal).then(review => {
      if (controller.signal.aborted) return;
      setResult({ request, review });
      if (!segmentIds && previewRef.current) previewRef.current.scrollTop = 0;
    }).catch(() => {
      if (!controller.signal.aborted) {
        setResult(previous => ({ request, review: previous.review, error: true }));
      }
    });

    return () => controller.abort();
  }, [preview, request]);

  function editSegments(index, removeCount, ...newIds) {
    const segmentIds = review.segments.map(({ id }) => id);
    segmentIds.splice(index, removeCount, ...newIds);
    setDraft(null);
    setRequest({ topic: review.topic, segmentIds });
  }

  function selectDraft(nextDraft) {
    setDraft(nextDraft);
    if (previewRef.current) previewRef.current.scrollTop = 0;
  }

  async function publish(edits) {
    const segmentIds = review.segments.map(({ id }) => id);
    setSaving(true);
    setSaveStatus("");
    try {
      await sendScriptReviewEdit(editorKey, { topic: review.topic, segmentIds, edits });
      try {
        const updatedReview = await getScriptReview(review.topic, segmentIds);
        setResult({ request, review: updatedReview });
        const affectsBroadcasts = edits.some(({ field }) => ["name", "line", "speaker", "hint", "parts"].includes(field));
        setSaveStatus(affectsBroadcasts ? "Saved for future broadcasts" : "Sample saved");
      } catch {
        setSaveStatus("Saved. Reload the page to see the latest script");
      }
    } finally {
      setSaving(false);
    }
  }

  function inspectPrompt({ prompt, segmentId }) {
    const { players, responses } = displayedReview;
    const [filled] = fillPromptPlaceholders([prompt], displayedReview, players);
    const placeholders = canEditPreview ? getPromptPlaceholders(displayedReview, segmentId, prompt) : [];
    const partsRevision = displayedReview.segments.find(({ id }) => id === segmentId)?.partsRevision;
    setPromptPreview({ filled, definition: prompt, segmentId, players, placeholders, partsRevision, answer: responses[prompt.id] });
    promptDialogRef.current.showModal();
  }

  function inspectSample(target, value) {
    const labels = { headline: "Sample headline", playerName: "Sample first name", lastName: "Sample last name" };
    setPromptPreview({ target, value, label: labels[target.field] });
    promptDialogRef.current.showModal();
  }

  return (
    <div className="page-frame script-review">
      <h1 className="page-title">Script review</h1>
      <a className="text-link script-review-jump" href="#script-review-preview">Jump to preview</a>
      <EditorAccess editorKey={editorKey} onUnlock={setEditorKey} onLock={() => setEditorKey("")} saving={saving}
        disabled={Boolean(preview)} />
      {saveStatus && <p className="text-muted" role="status">{saveStatus}</p>}
      <div className="script-review-grid">
        <div className="panel script-review-controls">
          <fieldset className="form-fields" disabled={loading || saving || Boolean(preview)}>
            <legend className="section-title">Build a broadcast</legend>
            <label className="field">
              <span className="field-label">Topic</span>
              <select className="input" value={loading ? request.topic : review?.topic ?? request.topic}
                onChange={event => {
                  setDraft(null);
                  setRequest({ topic: event.target.value });
                }}>
                {Object.entries(scriptReviewTopics).map(([value, name]) => <option value={value} key={value}>{name}</option>)}
              </select>
            </label>
            {!isAwardsShow && (
              <button type="button" className="btn btn-primary"
                onClick={() => {
                  setDraft(null);
                  setRequest({ topic: review?.topic ?? request.topic });
                }}>
                Randomize script
              </button>
            )}
            {review && (
              <>
                <SegmentSelect label="Opening" value={review.segments[0].id}
                  options={review.options.introductions} onChange={id => editSegments(0, 1, id)} />
                {review.segments.slice(1, -1).map(({ id, name }, index) => (
                  <SegmentSelect key={index} label={`Story ${index + 1}`} value={id}
                    options={review.options.stories[index]} onChange={nextId => editSegments(index + 1, 1, nextId)}
                    action={!isAwardsShow && (
                      <button type="button" className="text-link script-review-remove"
                        aria-label={`Remove story ${index + 1}, ${name}`}
                        onClick={() => editSegments(index + 1, 1)}>
                        Remove
                      </button>
                    )}
                  />
                ))}
                {review.options.nextStory.length > 0 && (
                  <SegmentSelect label="Add a story" value="" options={review.options.nextStory}
                    placeholder="Choose a segment" onChange={id => editSegments(review.segments.length - 1, 0, id)} />
                )}
                <SegmentSelect label="Closing" value={review.segments.at(-1).id}
                  options={review.options.closings} onChange={id => editSegments(review.segments.length - 1, 1, id)} />
              </>
            )}
          </fieldset>
          {!loading && error && (
            <div className="script-review-error">
              <p role="alert">Could not load the script review</p>
              <button type="button" className="btn btn-secondary" onClick={() => setRequest({ ...request })}>
                Try again
              </button>
            </div>
          )}
          <SegmentCreator selected={draft} onSelect={selectDraft} defaultTopic={activeTopic} />
        </div>
        <section className="script-review-preview" aria-labelledby="script-review-heading" aria-busy={!draft && loading}>
          <div className="script-review-preview-header">
            <div className="script-review-field-heading">
              <h2 className="section-title" id="script-review-heading">{draft ? "Draft preview" : "Teleprompter preview"}</h2>
              {draft && (
                <button type="button" className="text-link" onClick={() => selectDraft(null)}>Back to broadcast</button>
              )}
            </div>
            <div className="script-review-legend">
              <span>Scripted text{canEditPreview && " (select to edit)"}</span>
              <span className="script-review-response">
                Sample responses{displayedReview?.segments.some(segment => segment.prompts?.length) && " (select to view prompt)"}
              </span>
            </div>
          </div>
          <div className="script-review-screen" id="script-review-preview" ref={previewRef} role="region"
            aria-label="Scrollable teleprompter script" tabIndex={0}>
            {displayedReview ? (
              <ReviewDialogue key={draft?.id ?? (editorKey ? request.topic : "viewer")} review={displayedReview} onInspect={inspectPrompt}
                editor={canEditPreview && { publish, saving: saving || loading, inspectSample }} />
            ) : (
              <p className="script-review-message" role="status">
                {loading ? "Loading script…" : "Preview unavailable"}
              </p>
            )}
          </div>
          {!draft && loading && review && <p className="sr-only" role="status">Updating script…</p>}
        </section>
      </div>
      <dialog id="script-review-prompt" className="panel script-review-prompt-dialog" ref={promptDialogRef}
        aria-labelledby="script-review-prompt-title" onClose={() => setPromptPreview(null)}
        onCancel={event => { if (saving) event.preventDefault(); }}>
        <div className="script-review-prompt-header">
          <h2 className="section-title" id="script-review-prompt-title">
            {promptPreview?.target ? promptPreview.label : canEditPreview ? "Edit prompt" : "Prompt preview"}
          </h2>
          <form method="dialog">
            <button type="submit" className="btn btn-secondary" disabled={saving} autoFocus>Close</button>
          </form>
        </div>
        {promptPreview?.target && (
          <SampleEdit preview={promptPreview} onSave={publish} saving={saving}
            onCancel={() => promptDialogRef.current.close()} />
        )}
        {promptPreview?.filled && (canEditPreview ? (
          <PromptEdits preview={promptPreview} onSave={publish} saving={saving}
            onCancel={() => promptDialogRef.current.close()} />
        ) : (
          <PromptField prompt={promptPreview.filled} players={promptPreview.players} value={promptPreview.answer} readOnly />
        ))}
      </dialog>
    </div>
  );
}

function ReviewDialogue({ review, onInspect, editor }) {
  const { players, segments } = review;
  const promptsById = new Map(segments.flatMap(segment =>
    [...getScriptPromptsById([segment])].map(([id, prompt]) => [id, { prompt, segmentId: segment.id }]),
  ));

  return segments.map((segment, index) => {
    const dialogue = renderTeleprompterDialogue([segment], review, players, { includePromptResponses: true });
    const speakerOptions = segment.speakers?.map(role => {
      const player = players.find(player => player.role === role.toLowerCase());
      return { role, name: player ? `${role} (${player.playerName})` : role };
    });
    const label = segment.label ?? (index === 0 ? "Opening" : index === segments.length - 1 ? "Closing" : `Story ${index}`);
    const heading = onEdit => (
      <h3 className="script-review-segment-title">
        <span>{label}</span>
        {onEdit ? (
          <ReviewTextAction text={segment.name} onActivate={onEdit} className="script-review-script-link" />
        ) : segment.name}
      </h3>
    );
    return (
      <section className="script-review-segment" key={segment.id}>
        {editor ? (
          <InlineScriptEdit label="Segment name" value={segment.name}
            target={{ field: "name", segmentId: segment.id }} onSave={editor.publish} saving={editor.saving}>
            {heading}
          </InlineScriptEdit>
        ) : heading()}
        {editor && segment.partsRevision && (
          <SegmentPartsEditor segment={segment} onSave={editor.publish} saving={editor.saving} />
        )}
        <div className="teleprompter-type script-review-dialogue">
          {dialogue.map(({ speaker, speakerRole, parts }, line) => {
            const continues = speaker === dialogue[line - 1]?.speaker;
            const hasEditableText = parts.some(({ text, promptId, variable }) => !promptId && !variable && text.trim());
            const content = onEdit => (
              <p dir="auto">
                {!continues && (
                  <span className="text-accent">
                    {editor && speakerRole ? (
                      <ReviewTextAction text={speaker} className="script-review-variable" opensDialog
                        onActivate={() => editor.inspectSample({ field: "playerName", key: speakerRole }, speaker)} />
                    ) : speaker}{": "}
                  </span>
                )}
                {parts.map(({ text, promptId, variable }, part) => {
                  if (editor && variable) {
                    return <ReviewTextAction text={text} className="script-review-variable" key={part} opensDialog
                      onActivate={() => editor.inspectSample(variable,
                        variable.field === "headline" ? review.headline : players.find(player => player.role === variable.key)?.[variable.field],
                      )} />;
                  }
                  if (!promptId) {
                    return onEdit && text.trim()
                      ? <ReviewTextAction text={text} className="script-review-script-link" key={part} onActivate={onEdit} />
                      : text;
                  }
                  const prompt = promptsById.get(promptId);
                  return prompt
                    ? <ReviewTextAction key={part} text={text} opensDialog onActivate={() => onInspect(prompt)} />
                    : <span className="script-review-response" key={part}>{text}</span>;
                })}
                {onEdit && !hasEditableText && (
                  <button type="button" className="ms-2 inline-grid min-h-6 min-w-6 place-items-center align-middle text-accent"
                    aria-label="Edit script line" title="Edit script line" onClick={onEdit}>
                    <span aria-hidden="true">✎</span>
                  </button>
                )}
              </p>
            );
            return (
              <div className={continues ? "script-review-turn script-review-continuation" : "script-review-turn"} key={line}>
                {editor ? (
                  <InlineScriptEdit label="Script line" value={segment.lines[line].content}
                    target={{ field: "line", segmentId: segment.id, key: String(line), partsRevision: segment.partsRevision }}
                    speaker={speakerOptions?.length ? { options: speakerOptions, value: segment.lines[line].speaker } : undefined}
                    onSave={editor.publish} saving={editor.saving} multiline>
                    {content}
                  </InlineScriptEdit>
                ) : content()}
              </div>
            );
          })}
        </div>
      </section>
    );
  });
}

function ReviewTextAction({ text, onActivate, className = "script-review-response", opensDialog = false }) {
  return (
    <a href={opensDialog ? "#script-review-prompt" : "#script-review-preview"} role="button"
      className={`${className} script-review-text-action`}
      aria-haspopup={opensDialog ? "dialog" : undefined}
      aria-controls={opensDialog ? "script-review-prompt" : undefined}
      onClick={event => {
        event.preventDefault();
        onActivate();
      }}
      onKeyDown={event => {
        if (event.key === " ") event.preventDefault();
      }}
      onKeyUp={event => {
        if (event.key === " ") onActivate();
      }}>
      {text}
    </a>
  );
}
