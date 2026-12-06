import React, { useEffect, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { doc, getDocFromServer, runTransaction } from "firebase/firestore";
import { db, IS_FIREBASE_CONFIGURED } from "../config/firebase";
import ComicCredits from "../components/ComicCredits";
import ComicImage from "../components/ComicImage";
import ShareLink from "../components/ShareLink";
import SharedDrawingCanvas from "../components/SharedDrawingCanvas";
import { GAME_TYPES, normalizeGameType } from "../constants/gameTypes";
import { isComicSaved, saveComicToPool } from "../utils/funnies-comic-pool";
import { drawingPlayerId, isDrawingComic } from "../utils/funnies-drawings";
import {
  archiveFunniesResults,
  FUNNIES_RESULTS_COLLECTION,
  funniesWinnersPath,
  hasFinishedFunnies,
  rememberFunniesSession,
} from "../utils/funnies-results";
import {
  getListOfPlayersFromRoomId,
  getPlayerNameFromPlayerId,
  getRoomIdFromPlayerId,
} from "../utils/player-utils";

async function getOrArchiveRoomResults(roomId, playerId) {
  const players = await getListOfPlayersFromRoomId(roomId);
  const playersMap = Object.fromEntries(
    players.map((player) => [player.id, player.playerName || "Player"]),
  );
  const roomRef = doc(db, "rooms", roomId);

  const result = await runTransaction(db, async (transaction) => {
    const room = (await transaction.get(roomRef)).data();
    if (!room || normalizeGameType(room.gameType) !== GAME_TYPES.FUNNIES) {
      return { path: "/" };
    }
    if (!hasFinishedFunnies(room)) {
      return { path: "/funnies-showcase" };
    }

    let { resultsId } = room.funnies;
    if (!resultsId) {
      resultsId = await archiveFunniesResults(transaction, room, playersMap);
      transaction.update(roomRef, { "funnies.resultsId": resultsId });
    }
    return { path: funniesWinnersPath(resultsId), resultsId, roomName: room.roomName };
  });
  rememberFunniesSession(result.resultsId, result.roomName, playersMap[playerId]);
  return result.path;
}

function isResultsPanel(panel) {
  return panel
    && typeof panel.imageId === "string"
    && (isDrawingComic(panel.imageId) || /^\/comicstrips\/[\w-]+\.(?:png|jpe?g|webp)$/i.test(panel.imageId))
    && Array.isArray(panel.captions)
    && panel.captions.every((entry) => entry
      && typeof entry.caption === "string"
      && typeof entry.playerName === "string"
      && Number.isInteger(entry.votes)
      && entry.votes >= 0);
}

function CaptionEntry({ entry }) {
  return (
    <>
      <p className="text-sm font-semibold text-muted break-words">{entry.playerName}</p>
      <p className="funnies-caption-text">{entry.caption}</p>
      <p className="text-sm text-accent">{entry.votes} {entry.votes === 1 ? "vote" : "votes"}</p>
    </>
  );
}

function SaveComicButton({ imageId }) {
  const [saved, setSaved] = useState(() => isComicSaved(imageId));
  const [error, setError] = useState("");

  function handleSave() {
    try {
      saveComicToPool(imageId);
      setSaved(true);
      setError("");
    } catch {
      setError("Could not save this comic. Try again.");
    }
  }

  return (
    <div className="space-y-2" aria-live="polite">
      <button type="button" className="btn btn-secondary" disabled={saved} onClick={handleSave}>
        {saved ? "Saved to your comic pool" : "Save to my comic pool"}
      </button>
      {error && <p className="text-sm text-danger" role="alert">{error}</p>}
    </div>
  );
}

function FunniesResults({ resultId, preview }) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const [panels, setPanels] = useState(preview?.panels ?? null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (preview) return;
    let active = true;

    async function loadResults() {
      if (!IS_FIREBASE_CONFIGURED) {
        setError("This environment is not connected to Firebase, so winners cannot be displayed");
        return;
      }

      try {
        if (!resultId) {
          const playerId = localStorage.getItem("playerId");
          const roomId = playerId && await getRoomIdFromPlayerId(playerId);
          if (!active) return;
          const path = roomId ? await getOrArchiveRoomResults(roomId, playerId) : "/";
          if (active) navigate(path, { replace: true, state: { canvasRoomId: roomId } });
          return;
        }

        if (!/^(?:[A-Za-z0-9]{6}|[A-Za-z0-9]{20})$/.test(resultId)) {
          setError("We couldn't find results for this link");
          return;
        }

        const snapshot = await getDocFromServer(doc(db, FUNNIES_RESULTS_COLLECTION, resultId));
        if (!active) return;
        const savedPanels = snapshot.data()?.panels;
        if (!Array.isArray(savedPanels) || !savedPanels.length || !savedPanels.every(isResultsPanel)) {
          setError("We couldn't find results for this link");
          return;
        }
        const labeledPanels = await Promise.all(savedPanels.map(async (panel) => {
          if (!isDrawingComic(panel.imageId)) return panel;
          if (typeof panel.artistName === "string" && panel.artistName.trim()) return panel;
          const artistId = drawingPlayerId(panel.imageId);
          const artistName = artistId && await getPlayerNameFromPlayerId(artistId);
          return {
            ...panel,
            artistName: typeof artistName === "string" && artistName.trim() ? artistName : "Unknown player",
          };
        }));
        if (active) setPanels(labeledPanels);
      } catch (loadError) {
        if (!active) return;
        console.error("Failed to load Funnies results", loadError);
        setError("We couldn't load the winners. Please try again");
      }
    }

    loadResults();
    return () => { active = false; };
  }, [navigate, preview, resultId]);

  if (!panels) {
    return (
      <div className="page-frame space-y-4">
        {error ? (
          <>
            <p className="text-danger" role="alert">{error}</p>
            <ComicCredits />
          </>
        ) : (
          <p className="text-muted" role="status">Loading winners…</p>
        )}
      </div>
    );
  }

  return (
    <div className="page-frame page-frame--wide space-y-6">
      <section className="space-y-6">
        <ShareLink path={preview?.sharePath ?? funniesWinnersPath(resultId)} inline />

        <div className="funnies-winners-grid">
          {panels.map(({ imageId, captions, artistName }, index) => {
            const [winner, ...otherCaptions] = captions;
            const isDrawing = isDrawingComic(imageId);
            return (
              <article key={imageId} className="panel funnies-winners-card">
                <figure className="space-y-2">
                  <div className="funnies-image-frame">
                    <ComicImage
                      imageId={imageId}
                      alt={"Comic panel " + (index + 1)}
                      className="w-full object-contain"
                    />
                  </div>
                  {isDrawing && (
                    <figcaption className="text-sm font-semibold text-muted break-words">
                      {artistName}&apos;s drawing
                    </figcaption>
                  )}
                </figure>
                {winner ? (
                  <div className="space-y-2">
                    <CaptionEntry entry={winner} />
                    {otherCaptions.length > 0 && (
                      <details className="space-y-2">
                        <summary className="text-sm">Other captions</summary>
                        <ul className="space-y-3">
                          {otherCaptions.map((entry, captionIndex) => (
                            <li key={captionIndex} className="space-y-1">
                              <CaptionEntry entry={entry} />
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </div>
                ) : (
                  <p className="text-muted">No captions were submitted for this panel</p>
                )}
                {isDrawing && !preview && <SaveComicButton imageId={imageId} />}
              </article>
            );
          })}
        </div>
      </section>

      {panels.some(({ imageId }) => !isDrawingComic(imageId)) && <ComicCredits />}
      {state?.canvasRoomId && <SharedDrawingCanvas roomId={state.canvasRoomId} readOnly />}
    </div>
  );
}

export default function FunniesWinnersPage({ preview }) {
  const { resultId } = useParams();
  return <FunniesResults key={resultId} resultId={resultId} preview={preview} />;
}
