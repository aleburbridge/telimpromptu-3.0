import { FUNNIES_ROUND_IMAGE_COUNT } from "../constants/funniesImages";
import { drawingIdentity, drawingImage, drawingRef, isDrawingComic, saveDrawingVersion } from "./funnies-drawings";
import { selectRandomImages, shuffleArray } from "./funnies-utils";

const SAVED_COMIC_PREFIX = "funnies:comic-pool:";
const SAVED_COMICS_CHANGED = "funnies:saved-comics-changed";
// One roll determines the chance of at least one, two, or three saved comics.
const SAVED_COMIC_CHANCES = [0.8, 0.2, 0.03];

export function saveComicToPool(imageId) {
  writeSavedComic(imageId, "1");
}

function writeSavedComic(id, value) {
  localStorage.setItem(SAVED_COMIC_PREFIX + id, value);
  window.dispatchEvent(new Event(SAVED_COMICS_CHANGED));
}

export function subscribeToSavedComics(onChange) {
  const handleStorage = ({ key }) => {
    if (key === null || key.startsWith(SAVED_COMIC_PREFIX)) onChange();
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(SAVED_COMICS_CHANGED, onChange);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(SAVED_COMICS_CHANGED, onChange);
  };
}

function savedImageId(id) {
  if (!isDrawingComic(id)) return null;
  const value = localStorage.getItem(SAVED_COMIC_PREFIX + id);
  if (value === "1") return id;
  return isDrawingComic(value) ? value : null;
}

export function readSavedComics() {
  try {
    return Object.keys(localStorage)
      .filter(key => key.startsWith(SAVED_COMIC_PREFIX))
      .map(key => key.slice(SAVED_COMIC_PREFIX.length))
      .flatMap(id => {
        const imageId = savedImageId(id);
        return imageId ? [{ id, imageId }] : [];
      });
  } catch {
    return [];
  }
}

export function isComicSaved(imageId) {
  return readSavedComics().some(comic => comic.id === imageId || comic.imageId === imageId);
}

export function deleteSavedComic(id) {
  localStorage.removeItem(SAVED_COMIC_PREFIX + id);
  window.dispatchEvent(new Event(SAVED_COMICS_CHANGED));
}

export async function saveEditedComic({ id, imageId }, image, overwrite) {
  if (overwrite && savedImageId(id) !== imageId) return false;

  // Keep drawings used in active and archived rounds intact when the saved entry changes.
  const versionId = await saveDrawingVersion(imageId, image);
  if (overwrite) {
    if (savedImageId(id) !== imageId) return false;
    writeSavedComic(id, versionId);
  } else {
    saveComicToPool(versionId);
  }
  return true;
}

export function sampleComicPool() {
  const images = readSavedComics().map(({ imageId }) => imageId);
  return selectRandomImages([...new Set(images)], SAVED_COMIC_CHANCES.length);
}

export async function selectSuppliedComics(transaction, suppliedImages, players) {
  const roll = Math.random();
  const savedCount = SAVED_COMIC_CHANCES.filter(chance => roll < chance).length;
  if (!savedCount) return selectRandomImages(suppliedImages);

  const candidates = [...new Set(players.flatMap(({ comicPoolPicks }) =>
    Array.isArray(comicPoolPicks)
      ? comicPoolPicks.slice(0, SAVED_COMIC_CHANCES.length).filter(isDrawingComic)
      : [],
  ))];
  const drawings = await Promise.all(candidates.map(imageId => transaction.get(drawingRef(imageId))));
  const comics = new Map();
  for (const [index, imageId] of candidates.entries()) {
    const drawing = drawings[index].data();
    if (!drawingImage(drawing)) continue;

    const { comicId, isEdited } = drawingIdentity(imageId, drawing);
    const comic = comics.get(comicId);
    if (!comic || (isEdited && !comic.isEdited)) {
      comics.set(comicId, { isEdited, versions: [imageId] });
    } else if (isEdited === comic.isEdited) {
      comic.versions.push(imageId);
    }
  }
  const saved = shuffleArray([...comics.values()]).slice(0, savedCount).map(({ versions }) =>
    versions.length === 1 ? versions[0] : versions[Math.floor(Math.random() * versions.length)],
  );

  const supplied = selectRandomImages(suppliedImages, FUNNIES_ROUND_IMAGE_COUNT - saved.length);
  return saved.length ? shuffleArray([...saved, ...supplied]) : supplied;
}
