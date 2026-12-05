import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { PROJECT_ID, REGION } from "../config/firebase";
import { availableComicImages } from "../utils/funnies-catalog";
import "./ComicCatalog.css";

const catalogUrl = process.env.REACT_APP_FUNNIES_CATALOG_URL
  || `https://${REGION}-${PROJECT_ID}.cloudfunctions.net/manageFunniesCatalog`;

async function sendCatalogRequest(password, imageId) {
  const headers = { Authorization: `Bearer ${password}` };
  if (imageId) headers["Content-Type"] = "application/json";
  const response = await fetch(catalogUrl, {
    headers,
    method: imageId ? "DELETE" : "GET",
    body: imageId ? JSON.stringify({ imageId }) : undefined,
  }).catch(() => {
    throw new Error("Could not reach the comic catalog. Try again.");
  });
  if (!response.ok) {
    const { message } = await response.json().catch(() => ({}));
    throw new Error(message || "Could not access the comic catalog. Try again.");
  }
  if (!imageId) {
    const catalog = await response.json().catch(() => null);
    if (!Array.isArray(catalog?.removedImages)) throw new Error("Could not load the comic catalog. Try again.");
    return availableComicImages(catalog.removedImages);
  }
}

function panelTitle(imageId) {
  const stem = imageId.split("/").pop().replace(/\.[^.]+$/, "");
  return /^\d+$/.test(stem) ? `Panel ${stem}` : stem[0].toUpperCase() + stem.slice(1).replace(/-/g, " ");
}

export default function ComicCatalog() {
  const [password, setPassword] = useState("");
  const [catalog, setCatalog] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const oldTitle = document.title;
    document.title = "Comic catalog · Telimpromptu";
    return () => { document.title = oldTitle; };
  }, []);

  async function unlock(event) {
    event.preventDefault();
    const key = password.trim();
    if (!key || pending) return;
    setPending(true);
    setError("");
    try {
      const images = await sendCatalogRequest(key);
      setCatalog({ key, images });
      setPassword("");
    } catch (error) {
      setError(error.message);
    } finally {
      setPending(false);
    }
  }

  async function deletePanel(imageId, title) {
    if (pending) return;
    setPending(true);
    setError("");
    setNotice("");
    try {
      await sendCatalogRequest(catalog.key, imageId);
      setCatalog(current => ({ ...current, images: current.images.filter(image => image !== imageId) }));
      setConfirming(null);
      setNotice(`${title} was removed from future games.`);
    } catch (error) {
      setError(error.message);
    } finally {
      setPending(false);
    }
  }

  function lock() {
    setCatalog(null);
    setConfirming(null);
    setError("");
    setNotice("");
  }

  return (
    <div className="page-frame page-frame--wide comic-catalog">
      <Link className="text-link" to="/dev-preview">Dev preview</Link>
      <div className="comic-catalog-heading">
        <h1 className="page-title">Comic catalog</h1>
        {catalog && <button className="btn btn-secondary" type="button" onClick={lock} disabled={pending}>Lock catalog</button>}
      </div>
      {!catalog ? (
        <>
          <form className="comic-catalog-password" onSubmit={unlock}>
            <label className="field">
              <span className="field-label">Script editor key</span>
              <input className="input" type="password" autoComplete="current-password" required
                value={password} onChange={event => setPassword(event.target.value)} disabled={pending} />
            </label>
            <button className="btn btn-primary" disabled={pending || !password.trim()}>
              {pending ? "Unlocking…" : "Unlock"}
            </button>
          </form>
          {error && <p className="text-danger" role="alert">{error}</p>}
        </>
      ) : (
        <>
          <p className="text-muted" role="status">
            {notice ? `${notice} ` : ""}
            {catalog.images.length === 1 ? "1 panel available." : `${catalog.images.length} panels available.`}
          </p>
          <ul className="comic-catalog-grid" aria-label="Available comic panels">
            {catalog.images.map(imageId => {
              const title = panelTitle(imageId);
              return (
                <li className="comic-catalog-panel" key={imageId}>
                  <a href={imageId} target="_blank" rel="noreferrer" aria-label={`Open ${title} at full size`}>
                    <img src={imageId} alt="" loading="lazy" />
                    <span>{title}</span>
                  </a>
                  {confirming === imageId ? (
                    <div className="comic-catalog-confirm">
                      <p className="text-sm">Delete this panel from future games?</p>
                      {error && <p className="text-sm text-danger" role="alert">{error}</p>}
                      <div className="comic-catalog-actions">
                        <button type="button" className="btn btn-secondary" onClick={() => setConfirming(null)} disabled={pending}>Cancel</button>
                        <button type="button" className="btn comic-catalog-delete" onClick={() => deletePanel(imageId, title)} disabled={pending}>
                          {pending ? "Deleting…" : "Confirm delete"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button type="button" className="btn comic-catalog-delete" aria-label={`Delete ${title}`} disabled={pending}
                      onClick={() => { setConfirming(imageId); setError(""); }}>
                      Delete
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
