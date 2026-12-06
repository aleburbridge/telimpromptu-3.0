import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  arrayRemove,
  arrayUnion,
  doc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
} from "firebase/firestore";
import PlayersAndRoles from "../components/PlayersAndRoles";
import ComicCredits from "../components/ComicCredits";
import ComicImage from "../components/ComicImage";
import SharedDrawingCanvas from "../components/SharedDrawingCanvas";
import { db, IS_FIREBASE_CONFIGURED } from "../config/firebase";
import { DRAWN_COMICS, FUNNIES_TITLE, GAME_TYPES, normalizeGameType } from "../constants/gameTypes";
import { FUNNIES_ROUND_IMAGE_COUNT } from "../constants/funniesImages";
import { readAvailableComicImages } from "../utils/funnies-catalog";
import {
  calculateCompletionState,
  decodeResponsesMap,
  encodePlayerResponses,
  ensureImageSet,
  filterCaptionsByImages,
  getRoundImages,
  normalizeOrder,
  shuffleArray,
} from "../utils/funnies-utils";
import { getRoomIdFromPlayerId, subscribeToRoomPlayers } from "../utils/player-utils";

function draftKey(roomId, playerId) {
  return `funnies:draft:${roomId}:${playerId}`;
}

export default function FunniesCaptionPage({ preview }) {
  const navigate = useNavigate();
  const [session, setSession] = useState(preview?.session ?? null);
  const [captions, setCaptions] = useState(preview?.captions ?? {});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [players, setPlayers] = useState(preview?.players ?? null);
  const [playerIds, setPlayerIds] = useState(() => preview?.players.map(player => player.id) ?? []);
  const [completedPlayerIds, setCompletedPlayerIds] = useState(() => new Set(preview?.completedPlayerIds));
  const [submissionAction, setSubmissionAction] = useState(null);
  const [error, setError] = useState("");

  const { roomId, playerId, displayOrder = [], drawn } = session || {};
  const currentImageId = displayOrder[currentIndex];
  const isPlayerComplete = completedPlayerIds.has(playerId);
  const pendingPlayerIds = new Set(playerIds.filter((id) => !completedPlayerIds.has(id)));
  const playersById = new Map(players?.map((player) => [player.id, player]));
  const roomPlayers = players && playerIds.map((id) => playersById.get(id) || { id });
  const { isComplete, remaining } = calculateCompletionState({
    images: displayOrder,
    responses: { [playerId]: captions },
    playerId,
  });
  const submitLabel = isComplete
    ? "Submit Answers"
    : `Need ${remaining} more ${remaining === 1 ? "caption" : "captions"}`;

  useEffect(() => {
    if (preview) return;
    let active = true;

    const initialize = async () => {
      if (!IS_FIREBASE_CONFIGURED) {
        setError("This environment is not configured to connect to Firebase");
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
          const drawn = data.comicSource === DRAWN_COMICS;
          if (drawn && data.isJoinable !== false) return { redirect: "/waiting-room" };

          let images = getRoundImages(data);
          if (!drawn && images.length < FUNNIES_ROUND_IMAGE_COUNT) {
            images = ensureImageSet(images, await readAvailableComicImages(transaction));
          }
          if (drawn && !images.length) return { redirect: "/funnies-draw" };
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
            drawn,
            order,
            responses: decodeResponsesMap(funnies.responses)[storedPlayerId],
            completedPlayerIds: new Set(funnies.completedPlayers || []),
          };
        });

        if (!active) return;
        if (!initialState) {
          navigate("/");
          return;
        }
        if (initialState.redirect) {
          navigate(initialState.redirect, { replace: true });
          return;
        }

        let draft;
        if (!initialState.completedPlayerIds.has(storedPlayerId)) {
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
        setCompletedPlayerIds(initialState.completedPlayerIds);
        setSession({
          drawn: initialState.drawn,
          roomId: targetRoomId,
          playerId: storedPlayerId,
          displayOrder: initialState.order,
        });
      } catch (initializeError) {
        if (!active) return;
        console.error("Failed to initialize funnies session", initializeError);
        setError(`We could not start this ${FUNNIES_TITLE} game. Please try again`);
      }
    };

    initialize();
    return () => { active = false; };
  }, [navigate, preview]);

  useEffect(() => {
    if (!roomId) return undefined;

    const handleProgressError = (snapshotError) => {
      console.error("Failed to track funnies caption progress", snapshotError);
      setError("We could not load player progress. Please check your connection");
    };

    const stopRoom = onSnapshot(doc(db, "rooms", roomId), (snapshot) => {
      if (!snapshot.exists()) {
        setError("This room is no longer available");
        return;
      }

      const data = snapshot.data();
      const playerIds = Array.isArray(data.players) ? [...new Set(data.players)] : [];
      const completed = new Set(data.funnies?.completedPlayers || []);
      setPlayerIds(playerIds);
      setCompletedPlayerIds(completed);

      if (playerIds.length > 0 && playerIds.every((id) => completed.has(id))) {
        navigate("/funnies-showcase", { replace: true });
      }
    }, handleProgressError);
    const stopPlayers = subscribeToRoomPlayers(roomId, setPlayers, handleProgressError);
    return () => {
      stopRoom();
      stopPlayers();
    };
  }, [navigate, roomId]);

  const handleCaptionChange = (event) => {
    const nextCaptions = { ...captions, [currentImageId]: event.target.value };
    setCaptions(nextCaptions);
    setError("");
    if (!preview) {
      try {
        sessionStorage.setItem(draftKey(roomId, playerId), JSON.stringify(nextCaptions));
      } catch {
        // The current page still retains the draft when storage is unavailable.
      }
    }

    if (isPlayerComplete) updateSubmission("unready");
  };

  const updateSubmission = async (action) => {
    const isSubmitting = action === "submit";
    if (submissionAction || (isSubmitting && (!isComplete || isPlayerComplete))) return;

    function setPlayerCompletion() {
      setCompletedPlayerIds((completed) => {
        const nextCompleted = new Set(completed);
        if (isSubmitting) nextCompleted.add(playerId);
        else nextCompleted.delete(playerId);
        return nextCompleted;
      });
    }
    if (preview) {
      setPlayerCompletion();
      return;
    }

    setSubmissionAction(action);
    setError("");
    try {
      const roomRef = doc(db, "rooms", roomId);
      const showcaseStarted = await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(roomRef);
        const room = snapshot.data();
        if (!room?.players?.includes(playerId)) {
          throw new Error("Player is no longer in this room");
        }

        const funnies = room.funnies || {};
        const completed = new Set(funnies.completedPlayers);
        if (!isSubmitting) {
          if (room.players.every((id) => completed.has(id))) return true;
          if (completed.has(playerId)) {
            transaction.update(roomRef, {
              "funnies.completedPlayers": arrayRemove(playerId),
              "funnies.updatedAt": serverTimestamp(),
            });
          }
          return false;
        }

        if (completed.has(playerId)) return false;

        const images = getRoundImages(room);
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
        return false;
      });

      if (showcaseStarted) {
        navigate("/funnies-showcase", { replace: true });
        return;
      }

      setPlayerCompletion();

      if (isSubmitting) {
        try {
          sessionStorage.removeItem(draftKey(roomId, playerId));
        } catch {
          // Submission is already saved in the room.
        }
      }
    } catch (submitError) {
      console.error("Failed to update caption submission", submitError);
      setError(isSubmitting
        ? "We could not submit your captions. Please try again"
        : "We could not change your readiness. Select Unready to try again");
    } finally {
      setSubmissionAction(null);
    }
  };

  if (!session) {
    return (
      <div className="page-frame">
        {error ? (
          <p className="text-danger" role="alert">{error}</p>
        ) : (
          <p className="text-muted" role="status">Loading comics…</p>
        )}
      </div>
    );
  }

  return (
    <div className="page-frame space-y-6">
      <section className="space-y-6">
        <h1 className="page-title" aria-live="polite">
          Caption {currentIndex + 1} of {displayOrder.length}
        </h1>

        <div className="funnies-image-frame">
          <ComicImage
            imageId={currentImageId}
            alt={drawn ? "Player-drawn comic" : "Comic strip panel"}
            className="w-full max-h-[420px] object-contain"
          />
        </div>

        <div className="space-y-2">
          <label className="field-label" htmlFor="funnies-caption">Write your punchline</label>
          <textarea
            value={captions[currentImageId] || ""}
            onChange={handleCaptionChange}
            readOnly={submissionAction === "submit"}
            rows={3}
            id="funnies-caption"
            className="input input--highlight"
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
            className={`btn sm:ml-auto ${isPlayerComplete ? "btn-secondary" : "btn-primary"}`}
            onClick={() => updateSubmission(isPlayerComplete ? "unready" : "submit")}
            disabled={Boolean(submissionAction) || (!isPlayerComplete && !isComplete)}
          >
            {submissionAction === "submit" && "Submitting…"}
            {submissionAction === "unready" && "Updating…"}
            {!submissionAction && (isPlayerComplete ? "Unready" : submitLabel)}
          </button>
        </div>
      </section>

      <aside className="caption-progress space-y-2">
        <p>{playerIds.length - pendingPlayerIds.size} of {playerIds.length || "?"} players finished</p>
        {isPlayerComplete && (
          <p className="font-semibold text-accent" role="status">
            Your captions are in. Waiting for the other players…
          </p>
        )}
      </aside>
      <PlayersAndRoles
        label="Players"
        players={roomPlayers}
        pendingPlayerIds={pendingPlayerIds}
        pendingLabel="Has unsubmitted captions"
      />
      {!drawn && <ComicCredits />}
      {isPlayerComplete && pendingPlayerIds.size > 0 && <SharedDrawingCanvas roomId={roomId} preview={preview} />}
    </div>
  );
}
