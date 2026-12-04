import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  arrayUnion,
  doc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
} from "firebase/firestore";
import { db, IS_FIREBASE_CONFIGURED } from "../config/firebase";
import { GAME_TYPES, normalizeGameType } from "../constants/gameTypes";
import {
  calculateCompletionState,
  decodeResponsesMap,
  encodePlayerResponses,
  ensureImageSet,
  filterCaptionsByImages,
  normalizeOrder,
  sanitizeImageSet,
  shuffleArray,
} from "../utils/funnies-utils";
import { getRoomIdFromPlayerId } from "../utils/player-utils";

function draftKey(roomId, playerId) {
  return `funnies:draft:${roomId}:${playerId}`;
}

export default function FunniesCaptionPage() {
  const navigate = useNavigate();
  const [session, setSession] = useState(null);
  const [captions, setCaptions] = useState({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [playersCount, setPlayersCount] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);
  const [isPlayerComplete, setIsPlayerComplete] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  const { roomId, playerId, displayOrder = [] } = session || {};
  const currentImageId = displayOrder[currentIndex];
  const { isComplete } = calculateCompletionState({
    images: displayOrder,
    responses: { [playerId]: captions },
    playerId,
  });

  useEffect(() => {
    let active = true;

    const initialize = async () => {
      if (!IS_FIREBASE_CONFIGURED) {
        setError("This environment is not configured to connect to Firebase.");
        return;
      }

      const storedPlayerId = localStorage.getItem("playerId");
      if (!storedPlayerId) {
        navigate("/");
        return;
      }

      try {
        const targetRoomId = await getRoomIdFromPlayerId(storedPlayerId);
        if (!targetRoomId) {
          if (active) navigate("/");
          return;
        }

        const roomRef = doc(db, "rooms", targetRoomId);
        const initialState = await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(roomRef);
          if (!snapshot.exists()) {
            throw new Error("Room not found");
          }

          const data = snapshot.data();
          if (normalizeGameType(data.gameType) !== GAME_TYPES.FUNNIES) {
            return null;
          }

          const funnies = data.funnies || {};
          const images = ensureImageSet(funnies.images);
          if (!images.length) {
            throw new Error("No images available for this game");
          }

          const savedOrder = funnies.orders?.[storedPlayerId];
          const order = normalizeOrder(savedOrder || shuffleArray(images), images);
          if (!savedOrder || images.some((image, index) => image !== funnies.images?.[index])) {
            transaction.set(roomRef, {
              funnies: { images, orders: { [storedPlayerId]: order } },
            }, { merge: true });
          }

          return {
            order,
            responses: decodeResponsesMap(funnies.responses)[storedPlayerId],
            completed: funnies.completedPlayers?.includes(storedPlayerId) || false,
          };
        });

        if (!active) return;
        if (!initialState) {
          navigate("/");
          return;
        }

        let draft;
        if (!initialState.completed) {
          try {
            draft = JSON.parse(sessionStorage.getItem(draftKey(targetRoomId, storedPlayerId)));
          } catch {
            // A missing or inaccessible draft should not prevent captioning.
          }
        }

        setCaptions(filterCaptionsByImages({
          ...initialState.responses,
          ...draft,
        }, initialState.order));
        setIsPlayerComplete(initialState.completed);
        setSession({
          roomId: targetRoomId,
          playerId: storedPlayerId,
          displayOrder: initialState.order,
        });
      } catch (initializeError) {
        if (!active) return;
        console.error("Failed to initialize funnies session", initializeError);
        setError("We could not start this Funnies game. Please try again.");
      }
    };

    initialize();
    return () => { active = false; };
  }, [navigate]);

  useEffect(() => {
    if (!roomId) return undefined;

    return onSnapshot(doc(db, "rooms", roomId), (snapshot) => {
      if (!snapshot.exists()) {
        setError("This room is no longer available.");
        return;
      }

      const data = snapshot.data();
      const playerIds = Array.isArray(data.players) ? [...new Set(data.players)] : [];
      const completed = new Set(data.funnies?.completedPlayers || []);
      const finishedCount = playerIds.filter((id) => completed.has(id)).length;
      setPlayersCount(playerIds.length);
      setCompletedCount(finishedCount);
      setIsPlayerComplete(completed.has(playerId));

      if (playerIds.length > 0 && finishedCount === playerIds.length) {
        navigate("/funnies-showcase", { replace: true });
      }
    }, (snapshotError) => {
      console.error("Failed to track funnies caption progress", snapshotError);
      setError("We could not load player progress. Please check your connection.");
    });
  }, [navigate, playerId, roomId]);

  const handleCaptionChange = (event) => {
    const nextCaptions = { ...captions, [currentImageId]: event.target.value };
    setCaptions(nextCaptions);
    setError("");
    try {
      sessionStorage.setItem(draftKey(roomId, playerId), JSON.stringify(nextCaptions));
    } catch {
      // The current page still retains the draft when storage is unavailable.
    }
  };

  const handleSubmit = async () => {
    if (!isComplete || isSubmitting || isPlayerComplete) return;

    setIsSubmitting(true);
    setError("");
    try {
      const roomRef = doc(db, "rooms", roomId);
      await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(roomRef);
        if (!snapshot.exists() || !snapshot.data().players?.includes(playerId)) {
          throw new Error("Player is no longer in this room");
        }

        const funnies = snapshot.data().funnies || {};
        if (funnies.completedPlayers?.includes(playerId)) return;

        const images = sanitizeImageSet(funnies.images);
        if (!calculateCompletionState({
          images,
          responses: { [playerId]: captions },
          playerId,
        }).isComplete) {
          throw new Error("Captions do not cover the current round");
        }

        const answers = Object.fromEntries(images.map((imageId) => [
          imageId,
          captions[imageId].trim(),
        ]));
        transaction.update(roomRef, {
          [`funnies.responses.${playerId}`]: encodePlayerResponses(answers),
          "funnies.completedPlayers": arrayUnion(playerId),
          "funnies.updatedAt": serverTimestamp(),
        });
      });
      setIsPlayerComplete(true);
      try {
        sessionStorage.removeItem(draftKey(roomId, playerId));
      } catch {
        // Submission is already saved in the room.
      }
    } catch (submitError) {
      console.error("Failed to submit captions", submitError);
      setError("We could not submit your captions. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!session) {
    return (
      <div className="page-frame space-y-4">
        <h1 className="page-title">Funnies Edition</h1>
        {error ? (
          <>
            <p className="text-danger" role="alert">{error}</p>
            <button type="button" className="btn btn-secondary" onClick={() => navigate("/")}>
              Back to Home
            </button>
          </>
        ) : (
          <p className="text-muted" role="status">Setting up your Funnies game…</p>
        )}
      </div>
    );
  }

  return (
    <div className="page-frame space-y-6">
      <section className="space-y-6">
        <header className="space-y-2">
          <p className="section-label" aria-live="polite">
            Caption {currentIndex + 1} of {displayOrder.length}
          </p>
          <h1 className="page-title">Newsroom Caption Desk</h1>
        </header>

        <div className="funnies-image-frame">
          <img
            src={currentImageId}
            alt="Comic strip panel"
            className="w-full max-h-[420px] object-contain"
          />
        </div>

        <div className="space-y-4">
          <label className="field-label" htmlFor="funnies-caption">Write your punchline</label>
          <textarea
            value={captions[currentImageId] || ""}
            onChange={handleCaptionChange}
            readOnly={isPlayerComplete || isSubmitting}
            rows={4}
            id="funnies-caption"
            className="input"
            placeholder="Type something hilarious"
          />
          {error && <p className="text-sm text-danger" role="alert">{error}</p>}
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setCurrentIndex(currentIndex - 1)}
            disabled={currentIndex === 0}
          >
            Previous Comic
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setCurrentIndex(currentIndex + 1)}
            disabled={currentIndex + 1 === displayOrder.length}
          >
            Next Comic
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleSubmit}
            disabled={!isComplete || isSubmitting || isPlayerComplete}
          >
            {isSubmitting ? "Submitting…" : "Submit Answers"}
          </button>
        </div>
      </section>

      <aside className="panel space-y-2">
        <p className="section-label">Player progress</p>
        <p>{completedCount} of {playersCount || "?"} players finished.</p>
        {isPlayerComplete && (
          <p className="font-semibold text-accent" role="status">
            Your captions are in. Waiting for the other players…
          </p>
        )}
      </aside>
    </div>
  );
}
