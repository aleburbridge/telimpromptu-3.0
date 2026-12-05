import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate, useParams } from "react-router-dom";
import DrawingCanvas from "../components/DrawingCanvas";
import { readSavedComics, saveEditedComic } from "../utils/funnies-comic-pool";
import { loadDrawingImage } from "../utils/funnies-drawings";

function SavedComicEditor({ comicId }) {
  const [comic] = useState(() => readSavedComics().find(({ id }) => id === comicId));
  const [initialImage, setInitialImage] = useState(undefined);
  const [imageLoaded, setImageLoaded] = useState(undefined);
  const [hasInk, setHasInk] = useState(true);
  const [changed, setChanged] = useState(false);
  const [saving, setSaving] = useState(null);
  const [saveError, setSaveError] = useState("");
  const [notice, setNotice] = useState("");
  const canvas = useRef(null);
  const heading = useRef(null);

  useEffect(() => { heading.current?.focus(); }, []);

  useEffect(() => {
    if (!comic) return;
    let active = true;
    loadDrawingImage(comic.imageId).then((image) => {
      if (active) setInitialImage(image);
    }).catch((error) => {
      console.error("Could not load saved comic", error);
      if (active) setInitialImage(null);
    });
    return () => { active = false; };
  }, [comic]);

  const handleDrawingChange = useCallback((withInk) => {
    setHasInk(withInk);
    setChanged(true);
  }, []);

  async function save(overwrite) {
    setSaving(overwrite ? "overwrite" : "copy");
    setSaveError("");
    try {
      const image = changed ? canvas.current.getImage() : initialImage;
      if (!image) return;
      if (await saveEditedComic(comic, image, overwrite)) {
        setNotice(overwrite ? "Comic overwritten." : "Comic copy saved.");
      } else {
        setSaveError("This saved comic changed. Open it again from the home page, or save your edits as a copy.");
      }
    } catch {
      setSaveError("Could not save this comic. Try again.");
    } finally {
      setSaving(null);
    }
  }

  if (notice) return <Navigate to="/#saved-comics" replace state={{ savedComicNotice: notice }} />;

  const canSave = imageLoaded && hasInk && !saving;

  return (
    <div className="page-frame space-y-4">
      <h1 className="page-title" ref={heading} tabIndex={-1}>Edit comic</h1>
      {!comic ? (
        <p className="text-danger" role="alert">This comic is no longer saved in this browser.</p>
      ) : initialImage === null || imageLoaded === false ? (
        <p className="text-danger" role="alert">Could not load this comic.</p>
      ) : (
        <>
          {imageLoaded === undefined && <p className="text-muted" role="status">Loading comic…</p>}
          {initialImage && (
            <>
              <DrawingCanvas ref={canvas} initialImage={initialImage} onImageLoad={setImageLoaded}
                onChange={handleDrawingChange} disabled={Boolean(saving)} />
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-primary" onClick={() => save(true)} disabled={!canSave || !changed}>
                  {saving === "overwrite" ? "Overwriting…" : "Overwrite original"}
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => save(false)} disabled={!canSave}>
                  {saving === "copy" ? "Saving copy…" : "Save a copy"}
                </button>
              </div>
            </>
          )}
        </>
      )}
      {saveError && <p className="text-danger" role="alert">{saveError}</p>}
    </div>
  );
}

export default function SavedComicEditorPage() {
  const { comicId } = useParams();
  return <SavedComicEditor key={comicId} comicId={comicId} />;
}
