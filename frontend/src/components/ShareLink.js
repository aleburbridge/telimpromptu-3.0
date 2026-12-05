import { CopyIcon } from "@primer/octicons-react";
import { useId, useState } from "react";

export default function ShareLink({ path, label, inline = false, iconOnly = false }) {
  const inputId = useId();
  const [message, setMessage] = useState("");
  const url = new URL(path, window.location.origin).href;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Link copied");
    } catch {
      setMessage(inline ? "Use your browser’s link menu to copy the link" : "Select the link to copy it manually");
    }
  }

  if (inline) {
    return (
      <div>
        <div className="flex w-fit max-w-full items-center">
          <a className="text-link min-w-0 break-words" href={url}>{url}</a>
          <button
            type="button"
            className="btn share-copy-button"
            onClick={copyLink}
            aria-label="Copy link"
            title="Copy link"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="8" y="8" width="12" height="12" rx="2" />
              <path d="M16 4H6a2 2 0 0 0-2 2v10" />
            </svg>
          </button>
        </div>
        {message && <p className="text-sm text-muted" role="status">{message}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <label className="field-label" htmlFor={inputId}>{label}</label>
      <div className="flex flex-wrap gap-2">
        <input
          id={inputId}
          className="input min-w-0 flex-1"
          type="url"
          readOnly
          value={url}
          onFocus={event => event.currentTarget.select()}
        />
        <button
          type="button"
          className={iconOnly ? "btn btn-secondary share-copy-button" : "btn btn-secondary"}
          onClick={copyLink}
          aria-label={iconOnly ? "Copy link" : undefined}
          title={iconOnly ? "Copy link" : undefined}
        >
          {iconOnly ? <CopyIcon size={20} aria-hidden="true" /> : "Copy link"}
        </button>
      </div>
      {message && <p className="text-sm text-muted" role="status">{message}</p>}
    </div>
  );
}
