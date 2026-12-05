import { FUNNIES_ROUND_IMAGE_COUNT } from "../constants/funniesImages";
import { drawingImage, drawingRef, isDrawingComic } from "./funnies-drawings";
import { selectRandomImages, shuffleArray } from "./funnies-utils";

const SAVED_COMIC_PREFIX = "funnies:comic-pool:";
// One roll determines the chance of at least one, two, or three saved comics.
const SAVED_COMIC_CHANCES = [0.8, 0.2, 0.03];

export function saveComicToPool(imageId) {
  localStorage.setItem(SAVED_COMIC_PREFIX + imageId, "1");
}

export function isComicSaved(imageId) {
  try {
    return localStorage.getItem(SAVED_COMIC_PREFIX + imageId) === "1";
  } catch {
    return false;
  }
}

export function sampleComicPool() {
  try {
    const drawings = Object.keys(localStorage)
      .filter(key => key.startsWith(SAVED_COMIC_PREFIX))
      .map(key => key.slice(SAVED_COMIC_PREFIX.length))
      .filter(isDrawingComic);
    return selectRandomImages(drawings, SAVED_COMIC_CHANCES.length);
  } catch {
    return [];
  }
}

export async function selectSuppliedComics(transaction, suppliedImages, players) {
  const roll = Math.random();
  const savedCount = SAVED_COMIC_CHANCES.filter(chance => roll < chance).length;
  if (!savedCount) return selectRandomImages(suppliedImages);

  const candidates = shuffleArray([...new Set(players.flatMap(({ comicPoolPicks }) =>
    Array.isArray(comicPoolPicks)
      ? comicPoolPicks.slice(0, SAVED_COMIC_CHANCES.length).filter(isDrawingComic)
      : [],
  ))]);
  const saved = [];
  for (const imageId of candidates) {
    if (saved.length === savedCount) break;
    const drawing = await transaction.get(drawingRef(imageId));
    if (drawingImage(drawing.data())) saved.push(imageId);
  }

  const supplied = selectRandomImages(suppliedImages, FUNNIES_ROUND_IMAGE_COUNT - saved.length);
  return saved.length ? shuffleArray([...saved, ...supplied]) : supplied;
}
