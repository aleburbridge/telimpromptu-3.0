import { useId, useState } from "react";

export default function ShareLink({ path, label, description }) {
  const inputId = useId();
  const [message, setMessage] = useState("");
  const url = new URL(path, window.location.origin).href;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Link copied.");
    } catch {
      setMessage("Select the link to copy it manually.");
    }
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
        <button type="button" className="btn btn-secondary" onClick={copyLink}>Copy link</button>
      </div>
      {description && <p className="text-sm text-muted">{description}</p>}
      {message && <p className="text-sm text-muted" role="status">{message}</p>}
    </div>
  );
}
