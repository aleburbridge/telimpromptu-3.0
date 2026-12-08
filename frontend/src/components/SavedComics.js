import { useEffect, useRef, useState } from "react";
import { ChevronDownIcon, ChevronRightIcon } from "@primer/octicons-react";
import { Link, useLocation } from "react-router-dom";
import ComicImage from "./ComicImage";
import { deleteSavedComic } from "../utils/funnies-comic-pool";

export default function SavedComics({ comics }) {
  const { hash, state } = useLocation();
  const toggle = useRef(null);
  const deleteButton = useRef(null);
  const cancelButton = useRef(null);
  const [expanded, setExpanded] = useState(hash === "#saved-comics");
  const [confirming, setConfirming] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (hash === "#saved-comics") {
      setExpanded(true);
      toggle.current?.focus();
    }
  }, [hash]);

  useEffect(() => {
    if (confirming) {
      cancelButton.current?.focus();
    } else if (deleteButton.current?.isConnected) {
      deleteButton.current.focus();
    }
  }, [confirming]);

  function removeComic(id) {
    try {
      deleteSavedComic(id);
      setConfirming(null);
      toggle.current?.focus();
    } catch {
      setError("Could not delete this comic. Try again.");
    }
  }

  return (
    <section className="room-stack mt-3 border-t border-[var(--line)] pt-5" aria-labelledby="saved-comics">
      <h2 className="section-title" id="saved-comics">
        <button type="button" ref={toggle} className="inline-flex items-center gap-2 hover:text-accent"
          aria-expanded={expanded} aria-controls="saved-comic-list"
          onClick={() => {
            setExpanded(!expanded);
            setConfirming(null);
          }}>
          Saved comics
          {expanded ? <ChevronDownIcon aria-hidden="true" /> : <ChevronRightIcon aria-hidden="true" />}
        </button>
      </h2>
      {state?.savedComicNotice && <p role="status">{state.savedComicNotice}</p>}
      <ul id="saved-comic-list" hidden={!expanded} className={expanded ? "grid gap-4 sm:grid-cols-2" : undefined}>
        {expanded && comics.map(({ id, imageId }, index) => (
          <li className="space-y-3" key={id}>
            <div className="funnies-image-frame aspect-[3/2] bg-[var(--surface)]">
              <ComicImage imageId={imageId} alt={`Saved comic ${index + 1}`} className="h-full w-full object-contain" />
            </div>
            <div hidden={confirming === id} className={confirming === id ? undefined : "flex flex-wrap gap-2"}>
              <Link className="btn btn-primary" to={`/funnies-comics/${id}/edit`} aria-label={`Edit saved comic ${index + 1}`}>Edit</Link>
              <button type="button" className="btn btn-secondary" aria-label={`Delete saved comic ${index + 1}`}
                onClick={(event) => {
                  deleteButton.current = event.currentTarget;
                  setConfirming(id);
                  setError("");
                }}>
                Delete
              </button>
            </div>
            {confirming === id && (
              <div className="space-y-2">
                <p className="text-sm">Delete this saved comic?</p>
                {error && <p className="text-sm text-danger" role="alert">{error}</p>}
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn btn-secondary" ref={cancelButton} onClick={() => setConfirming(null)}>Cancel</button>
                  <button type="button" className="btn btn-secondary text-danger" onClick={() => removeComic(id)}>Confirm delete</button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
