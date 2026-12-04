import React, { useEffect, useId, useRef, useState } from "react";
import { getScriptReview, renderTeleprompterDialogue } from "../utils/scripts-utils";
import "./Teleprompter.css";
import "./ScriptReview.css";

const topics = [
  ["other", "General"],
  ["crime", "Crime"],
  ["politics", "Politics"],
  ["sports", "Sports"],
];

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

export default function ScriptReview() {
  const previewRef = useRef(null);
  const [request, setRequest] = useState({ topic: "other" });
  const [result, setResult] = useState({});
  const { review, error } = result;
  const loading = result.request !== request;

  useEffect(() => {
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
  }, [request]);

  function editSegments(index, removeCount, ...newIds) {
    const segmentIds = review.segments.map(({ id }) => id);
    segmentIds.splice(index, removeCount, ...newIds);
    setRequest({ topic: review.topic, segmentIds });
  }

  return (
    <div className="page-frame script-review">
      <h1 className="page-title">Script review</h1>
      <a className="text-link script-review-jump" href="#script-review-preview">Jump to preview</a>
      <div className="script-review-grid">
        <div className="panel script-review-controls">
          <fieldset className="form-fields" disabled={loading}>
            <legend className="section-title">Build a broadcast</legend>
            <label className="field">
              <span className="field-label">Topic</span>
              <select className="input" value={loading ? request.topic : review?.topic ?? request.topic}
                onChange={event => setRequest({ topic: event.target.value })}>
                {topics.map(([value, name]) => <option value={value} key={value}>{name}</option>)}
              </select>
            </label>
            <button type="button" className="btn btn-primary"
              onClick={() => setRequest({ topic: review?.topic ?? request.topic })}>
              Randomize script
            </button>
            {review && (
              <>
                <SegmentSelect label="Opening" value={review.segments[0].id}
                  options={review.options.introductions} onChange={id => editSegments(0, 1, id)} />
                {review.segments.slice(1, -1).map(({ id, name }, index) => (
                  <SegmentSelect key={index} label={`Story ${index + 1}`} value={id}
                    options={review.options.stories[index]} onChange={nextId => editSegments(index + 1, 1, nextId)}
                    action={(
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
              <p role="alert">Could not load the script review.</p>
              <button type="button" className="btn btn-secondary" onClick={() => setRequest({ ...request })}>
                Try again
              </button>
            </div>
          )}
        </div>
        <section className="script-review-preview" aria-labelledby="script-review-heading" aria-busy={loading}>
          <div className="script-review-preview-header">
            <h2 className="section-title" id="script-review-heading">Teleprompter preview</h2>
            <div className="script-review-legend">
              <span>Scripted text</span>
              <span className="script-review-response">Sample responses</span>
            </div>
          </div>
          <div className="script-review-screen" id="script-review-preview" ref={previewRef} role="region"
            aria-label="Scrollable teleprompter script" tabIndex={0}>
            {review ? <ReviewDialogue review={review} /> : (
              <p className="script-review-message" role="status">
                {loading ? "Loading script…" : "Preview unavailable."}
              </p>
            )}
          </div>
          {loading && review && <p className="sr-only" role="status">Updating script…</p>}
        </section>
      </div>
    </div>
  );
}

function ReviewDialogue({ review }) {
  const { players, segments } = review;

  return segments.map((segment, index) => {
    const dialogue = renderTeleprompterDialogue([segment], review, players, { includePromptResponses: true });
    const label = index === 0 ? "Opening" : index === segments.length - 1 ? "Closing" : `Story ${index}`;
    return (
      <section className="script-review-segment" key={segment.id}>
        <h3 className="script-review-segment-title">
          <span>{label}</span>
          {segment.name}
        </h3>
        <div className="teleprompter-type script-review-dialogue">
          {dialogue.map(({ speaker, parts }, line) => {
            const continues = speaker === dialogue[line - 1]?.speaker;
            return (
              <p key={line} dir="auto" className={continues ? "script-review-continuation" : undefined}>
                {!continues && <span className="text-accent">{speaker}: </span>}
                {parts.map(({ text, isResponse }, part) => isResponse
                  ? <span className="script-review-response" key={part}>{text}</span>
                  : text)}
              </p>
            );
          })}
        </div>
      </section>
    );
  });
}
