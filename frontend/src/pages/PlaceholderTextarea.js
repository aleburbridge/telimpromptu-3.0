import { useId, useLayoutEffect, useRef, useState } from "react";

function getCompletion(input) {
  const { value, selectionStart, selectionEnd } = input;
  if (selectionStart !== selectionEnd) return null;

  const match = value.slice(0, selectionStart).match(/\{([@#!]?)([\w-]*)$/);
  if (!match) return null;

  const [query, prefix, search] = match;
  const tokenEnd = query === "{" ? /^[@#!]?[\w-]*\}/ : /^[\w-]*\}/;
  const remainder = value.slice(selectionStart).match(tokenEnd)?.[0] ?? "";
  return { start: match.index, end: selectionStart + remainder.length, query, prefix, search: search.toLowerCase() };
}

export default function PlaceholderTextarea({ label, value, onChange, placeholders }) {
  const inputId = useId();
  const listId = `${inputId}-placeholders`;
  const inputRef = useRef(null);
  const pendingCaret = useRef(null);
  const [completion, setCompletion] = useState(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const suggestions = completion ? placeholders.filter(({ token, label }) => {
    const { prefix, search } = completion;
    const kind = token[1];
    return (!prefix || kind === prefix || (prefix === "#" && kind === "!")) &&
      (token.slice(2, -1).includes(search) || label?.toLowerCase().includes(search));
  }) : [];
  const open = suggestions.length > 0;

  useLayoutEffect(() => {
    if (pendingCaret.current === null) return;
    inputRef.current.focus();
    inputRef.current.setSelectionRange(pendingCaret.current, pendingCaret.current);
    pendingCaret.current = null;
  });

  function updateCompletion(input) {
    const current = getCompletion(input);
    if (current?.start === completion?.start && current?.end === completion?.end && current?.query === completion?.query) return;
    setCompletion(current);
    setActiveIndex(0);
  }

  function insert(token) {
    const { start, end } = completion;
    pendingCaret.current = start + token.length;
    onChange(value.slice(0, start) + token + value.slice(end));
    setCompletion(null);
  }

  function handleKeyDown(event) {
    if (!open || event.nativeEvent.isComposing) return;
    const { key } = event;
    if (key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setCompletion(null);
    } else if (key === "Enter") {
      event.preventDefault();
      insert(suggestions[activeIndex].token);
    } else if (key === "ArrowDown" || key === "ArrowUp") {
      event.preventDefault();
      const step = key === "ArrowDown" ? 1 : -1;
      const next = (activeIndex + step + suggestions.length) % suggestions.length;
      setActiveIndex(next);
      document.getElementById(`${listId}-${next}`)?.scrollIntoView?.({ block: "nearest" });
    }
  }

  return (
    <div className="field">
      <label className="field-label" htmlFor={inputId}>{label}</label>
      <textarea id={inputId} ref={inputRef} className="input" required value={value}
        aria-autocomplete="list" aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${activeIndex}` : undefined}
        onChange={event => {
          onChange(event.target.value);
          updateCompletion(event.target);
        }}
        onSelect={event => updateCompletion(event.currentTarget)}
        onKeyDown={handleKeyDown} onBlur={() => setCompletion(null)} />
      {open && (
        <ul className="script-review-placeholder-list" role="listbox" id={listId} aria-label="Placeholders">
          {suggestions.map(({ token, label }, index) => (
            <li role="option" key={token} id={`${listId}-${index}`} aria-selected={index === activeIndex}
              onPointerDown={event => event.preventDefault()} onClick={() => insert(token)}>
              <code>{token}</code>
              {label && <span title={label}>{label}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
