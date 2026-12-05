import { useEffect, useState } from "react";
import { getDocFromServer } from "firebase/firestore";
import { drawingImage, drawingRef, isDrawingComic } from "../utils/funnies-drawings";

function PlayerDrawing({ imageId, alt, className }) {
  const [image, setImage] = useState(undefined);

  useEffect(() => {
    let active = true;
    getDocFromServer(drawingRef(imageId)).then((snapshot) => {
      if (active) setImage(drawingImage(snapshot.data()));
    }).catch((error) => {
      console.error("Could not load player drawing", error);
      if (active) setImage(null);
    });
    return () => { active = false; };
  }, [imageId]);

  if (!image) {
    return <p className="text-slate-700" role={image === null ? "alert" : "status"}>
      {image === null ? "Could not load this drawing." : "Loading drawing…"}
    </p>;
  }
  return <img src={image} alt={alt} className={`funnies-player-drawing ${className}`} />;
}

export default function ComicImage({ imageId, alt, className }) {
  return isDrawingComic(imageId)
    ? <PlayerDrawing key={imageId} imageId={imageId} alt={alt} className={className} />
    : <img src={imageId} alt={alt} className={className} />;
}
