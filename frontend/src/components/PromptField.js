import { useId } from "react";

export function PromptContext({ entries, id }) {
  if (!entries?.length) return null;

  const earlierUpdates = entries.filter(({ earlier }) => earlier);
  return (
    <>
      <ContextQuotes entries={entries.filter(({ earlier }) => !earlier)} id={id} />
      {earlierUpdates.length > 0 && (
        <details className="text-sm">
          <summary>Earlier updates</summary>
          <ContextQuotes entries={earlierUpdates} />
        </details>
      )}
    </>
  );
}

function ContextQuotes({ entries, id }) {
  return (
    <dl id={id} className="space-y-2 border-s-2 border-[var(--line)] ps-3 text-sm">
      {entries.map(({ label, promptId, text }) => (
        <div key={promptId}>
          <dt className="font-semibold text-muted">{label}</dt>
          <dd><blockquote dir="auto" className="whitespace-pre-wrap break-words">{text}</blockquote></dd>
        </div>
      ))}
    </dl>
  );
}

export default function PromptField({ prompt, players, value, onChange, readOnly = false }) {
  const inputId = useId();
  const contextId = prompt.context?.length ? `${inputId}-context` : undefined;
  const handleChange = onChange && (event => onChange(event.target.value));

  return (
    <div className="field">
      <label htmlFor={inputId} className="field-label whitespace-pre-line">{prompt.description}</label>
      <PromptContext entries={prompt.context} id={contextId} />
      {prompt.type === "player" ? (
        <select id={inputId} aria-describedby={contextId} className="input" value={value} onChange={handleChange} disabled={readOnly}>
          <option value="">Choose a player</option>
          {players.map(({ id, playerName }) => <option key={id} value={id}>{playerName || "Unnamed Player"}</option>)}
        </select>
      ) : (
        <textarea id={inputId} aria-describedby={contextId} className="input" value={value} onChange={handleChange} readOnly={readOnly} />
      )}
    </div>
  );
}
