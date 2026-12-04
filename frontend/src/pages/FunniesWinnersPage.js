import React, { useEffect, useId, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { doc, getDocFromServer, runTransaction } from "firebase/firestore";
import { db, IS_FIREBASE_CONFIGURED } from "../config/firebase";
import { GAME_TYPES, normalizeGameType } from "../constants/gameTypes";
import {
  archiveFunniesResults,
  FUNNIES_RESULTS_COLLECTION,
  funniesWinnersPath,
  hasFinishedFunnies,
} from "../utils/funnies-results";
import {
  getListOfPlayersFromRoomId,
  getRoomIdFromPlayerId,
} from "../utils/player-utils";

async function getOrArchiveRoomResults(roomId) {
  const players = await getListOfPlayersFromRoomId(roomId);
  const playersMap = Object.fromEntries(
    players.map((player) => [player.id, player.playerName || "Player"]),
  );
  const roomRef = doc(db, "rooms", roomId);

  return runTransaction(db, async (transaction) => {
    const room = (await transaction.get(roomRef)).data();
    if (!room || normalizeGameType(room.gameType) !== GAME_TYPES.FUNNIES) {
      return "/";
    }
    if (!hasFinishedFunnies(room.funnies)) {
      return "/funnies-showcase";
    }

    let { resultsId } = room.funnies;
    if (!resultsId) {
      resultsId = archiveFunniesResults(transaction, room.funnies, playersMap);
      transaction.update(roomRef, { "funnies.resultsId": resultsId });
    }
    return funniesWinnersPath(resultsId);
  });
}

function isResultsPanel(panel) {
  return panel
    && typeof panel.imageId === "string"
    && /^\/comicstrips\/[\w-]+\.(?:png|jpe?g)$/i.test(panel.imageId)
    && Array.isArray(panel.captions)
    && panel.captions.every((entry) => entry
      && typeof entry.caption === "string"
      && typeof entry.playerName === "string"
      && Number.isInteger(entry.votes)
      && entry.votes >= 0);
}

function ResultsShareLink({ resultId }) {
  const inputId = useId();
  const [message, setMessage] = useState("");
  const url = new URL(funniesWinnersPath(resultId), window.location.origin).href;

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
      <label className="field-label" htmlFor={inputId}>Share results</label>
      <div className="flex flex-wrap gap-2">
        <input
          id={inputId}
          className="input min-w-0 sm:w-auto sm:flex-1"
          type="url"
          readOnly
          value={url}
          onFocus={(event) => event.currentTarget.select()}
        />
        <button type="button" className="btn btn-secondary" onClick={copyLink}>Copy link</button>
      </div>
      <p className="text-sm text-muted">Anyone with the link can see the captions, player names, and vote totals.</p>
      {message && <p className="text-sm text-muted" role="status">{message}</p>}
    </div>
  );
}

function CaptionEntry({ entry }) {
  return (
    <>
      <p className="text-sm font-semibold text-muted break-words">{entry.playerName}</p>
      <p className="funnies-caption-text">&ldquo;{entry.caption}&rdquo;</p>
      <p className="text-sm text-accent">{entry.votes} {entry.votes === 1 ? "vote" : "votes"}</p>
    </>
  );
}

function FunniesResults({ resultId }) {
  const navigate = useNavigate();
  const [panels, setPanels] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadResults() {
      if (!IS_FIREBASE_CONFIGURED) {
        setError("This environment is not connected to Firebase, so winners cannot be displayed.");
        return;
      }

      try {
        if (!resultId) {
          const playerId = localStorage.getItem("playerId");
          const roomId = playerId && await getRoomIdFromPlayerId(playerId);
          if (!active) return;
          const path = roomId ? await getOrArchiveRoomResults(roomId) : "/";
          if (active) navigate(path, { replace: true });
          return;
        }

        if (!/^[A-Za-z0-9]{20}$/.test(resultId)) {
          setError("We couldn't find results for this link.");
          return;
        }

        const snapshot = await getDocFromServer(doc(db, FUNNIES_RESULTS_COLLECTION, resultId));
        if (!active) return;
        const savedPanels = snapshot.data()?.panels;
        if (!Array.isArray(savedPanels) || !savedPanels.length || !savedPanels.every(isResultsPanel)) {
          setError("We couldn't find results for this link.");
          return;
        }
        setPanels(savedPanels);
      } catch (loadError) {
        if (!active) return;
        console.error("Failed to load Funnies results", loadError);
        setError("We couldn't load the winners. Please try again.");
      }
    }

    loadResults();
    return () => { active = false; };
  }, [navigate, resultId]);

  if (!panels) {
    return (
      <div className="page-frame space-y-4">
        <h1 className="page-title">The Winners</h1>
        {error ? (
          <>
            <p className="text-danger" role="alert">{error}</p>
            <Link to="/" className="btn btn-secondary">Back to Home</Link>
          </>
        ) : (
          <p className="text-muted" role="status">Setting the stage…</p>
        )}
      </div>
    );
  }

  return (
    <div className="page-frame page-frame--wide space-y-6">
      <section className="space-y-6">
        <h1 className="page-title">The Winners</h1>
        <ResultsShareLink resultId={resultId} />

        <div className="funnies-winners-grid">
          {panels.map(({ imageId, captions }, index) => {
            const [winner, ...otherCaptions] = captions;
            return (
              <article key={imageId} className="panel funnies-winners-card">
                <p className="section-label">Panel {index + 1}</p>
                <div className="funnies-image-frame">
                  <img
                    src={imageId}
                    alt={"Comic panel " + (index + 1)}
                    className="w-full object-contain"
                  />
                </div>
                {winner ? (
                  <div className="space-y-2">
                    <CaptionEntry entry={winner} />
                    {otherCaptions.length > 0 && (
                      <details className="space-y-2">
                        <summary className="cursor-pointer text-sm text-muted">Other captions</summary>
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
                  <p className="text-muted">No captions were submitted for this panel.</p>
                )}
              </article>
            );
          })}
        </div>
      </section>

      <nav className="flex flex-wrap gap-3">
        <Link to="/" className="btn btn-secondary">Back to Home</Link>
      </nav>
    </div>
  );
}

export default function FunniesWinnersPage() {
  const { resultId } = useParams();
  return <FunniesResults key={resultId} resultId={resultId} />;
}
