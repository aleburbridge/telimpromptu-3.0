import { doc } from "firebase/firestore";
import { db } from "../config/firebase";
import { FUNNIES_IMAGE_PATHS } from "../constants/funniesImages";

export function availableComicImages(removedImages) {
  const removed = new Set(removedImages ?? []);
  return FUNNIES_IMAGE_PATHS.filter(imageId => !removed.has(imageId));
}

export async function readAvailableComicImages(transaction) {
  const catalog = await transaction.get(doc(db, "funniesCatalog", "provided"));
  return availableComicImages(catalog.data()?.removedImages);
}
