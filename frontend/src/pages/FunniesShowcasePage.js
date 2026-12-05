import React, { useEffect, useLayoutEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { doc, onSnapshot, runTransaction, serverTimestamp } from "firebase/firestore";
import { db, IS_FIREBASE_CONFIGURED } from "../config/firebase";
import {
  getListOfPlayersFromRoomId,
  getRoomIdFromPlayerId,
} from "../utils/player-utils";
import { DRAWN_COMICS, GAME_TYPES, normalizeGameType } from "../constants/gameTypes";
import ComicCredits from "../components/ComicCredits";
import ComicImage from "../components/ComicImage";
import PlayersAndRoles from "../components/PlayersAndRoles";
import { archiveFunniesResults, funniesWinnersPath, rememberFunniesSession } from "../utils/funnies-results";
import {
  buildVoteKey,
  decodeResponsesMap,
  getRoundImages,
  tallyVotesByCaption,
} from "../utils/funnies-utils";

function getRound(room) {
  const funnies = room.funnies || {};
  const images = getRoundImages(room);
  const presentation = funnies.presentation || {};
  const imageIndex = Number.isInteger(presentation.imageIndex)
    ? Math.min(Math.max(presentation.imageIndex, 0), images.length)
    : 0;
  const imageId = images[imageIndex];
  const revealedCount = Number.isInteger(presentation.revealedCount)
    ? Math.max(presentation.revealedCount, 1)
    : 1;
  const responses = decodeResponsesMap(funnies.responses);
  const captions = Object.entries(responses)
    .map(([playerId, entries]) => ({ playerId, caption: entries[imageId] }))
    .filter(({ caption }) => typeof caption === "string" && caption.trim())
    .sort((a, b) => a.playerId.localeCompare(b.playerId, "en"));
  const playerIds = Array.isArray(room.players) ? [...new Set(room.players)] : [];
  const votes = funnies.votes || {};
  const pendingPlayerIds = new Set(playerIds.filter(id => !votes[buildVoteKey(imageId, id)]));

  return {
    imageId,
    imageIndex,
    imageCount: images.length,
    revealedCount,
    captions,
    playerIds,
    votes,
    pendingPlayerIds,
    canAdvance: playerIds.length > 0
      && pendingPlayerIds.size === 0
      && revealedCount >= captions.length,
    hasFinished: images.length > 0 && imageIndex === images.length,
  };
}

export default function FunniesShowcasePage({ preview }) {
  const navigate = useNavigate();
  const [session, setSession] = useState(preview?.session ?? null);
  const [room, setRoom] = useState(preview?.room ?? null);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [isUpdating, setIsUpdating] = useState(false);

  const { roomId, playerId, playersMap } = session || {};
  const round = getRound(room || {});
  const drawn = room?.comicSource === DRAWN_COMICS;
  const { imageId, imageIndex, imageCount, revealedCount, captions, votes } = round;
  const currentUserVote = votes[buildVoteKey(imageId, playerId)];
  const currentImageTallies = tallyVotesByCaption(votes)[imageId] || {};
  const nextCaption = captions[revealedCount];
  const isFinalImage = imageIndex + 1 === imageCount;
  const votesNeeded = round.pendingPlayerIds.size;
  const roomPlayers = round.playerIds.map(id => ({ id, playerName: playersMap?.[id] }));
  let advanceLabel = isFinalImage ? "See Winners" : "Next Comic";
  if (votesNeeded > 0) {
    advanceLabel = `Need ${votesNeeded} more ${votesNeeded === 1 ? "vote" : "votes"}`;
  } else if (nextCaption) {
    advanceLabel = "Reveal all captions to continue";
  }

  useEffect(() => {
    if (preview) return;
    let active = true;

    const initialize = async () => {
      if (!IS_FIREBASE_CONFIGURED) {
        setLoadError("This environment is not configured to connect to Firebase");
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

        const players = await getListOfPlayersFromRoomId(targetRoomId);
        if (!active) return;
        setSession({
          roomId: targetRoomId,
          playerId: storedPlayerId,
          playersMap: Object.fromEntries(
            players.map((player) => [player.id, player.playerName || "Player"]),
          ),
        });
      } catch (initializeError) {
        if (!active) return;
        console.error("Unable to load funnies showcase", initializeError);
        setLoadError("We could not load this showcase. Please try again");
      }
    };

    initialize();
    return () => { active = false; };
  }, [navigate, preview]);

  useEffect(() => {
    if (!roomId) return undefined;

    return onSnapshot(doc(db, "rooms", roomId), (snapshot) => {
      if (!snapshot.exists()) {
        setLoadError("This room is no longer available");
        return;
      }

      const data = snapshot.data();
      if (normalizeGameType(data.gameType) !== GAME_TYPES.FUNNIES) {
        navigate("/", { replace: true });
        return;
      }

      const nextRound = getRound(data);
      if (data.comicSource === DRAWN_COMICS && !nextRound.hasFinished
          && (!nextRound.imageCount || !nextRound.playerIds.every((id) => data.funnies.completedPlayers?.includes(id)))) {
        navigate("/funnies-caption", { replace: true });
        return;
      }
      if (nextRound.hasFinished) {
        rememberFunniesSession(data.funnies.resultsId, data.roomName, playersMap[playerId]);
        navigate(funniesWinnersPath(data.funnies.resultsId), { replace: true });
        return;
      }

      setLoadError(nextRound.imageCount ? "" : "We could not find any images for this showcase");
      setRoom(data);
    }, (snapshotError) => {
      console.error("Failed to track funnies showcase", snapshotError);
      setLoadError("We could not load the showcase. Please check your connection");
    });
  }, [navigate, playerId, playersMap, roomId]);

  useLayoutEffect(() => {
    if (imageId && !preview) window.scrollTo(0, 0);
  }, [imageId, preview]);

  const updateRound = async (action, captionOwnerId) => {
    if (preview) {
      if (action === "advance" && isFinalImage) {
        preview.onComplete();
        return;
      }
      setRoom(current => {
        const funnies = { ...current.funnies };
        if (action === "vote") {
          funnies.votes = {
            ...votes,
            [buildVoteKey(imageId, playerId)]: { imageId, captionOwnerId, voterId: playerId },
          };
        } else {
          funnies.presentation = action === "reveal"
            ? { imageIndex, revealedCount: revealedCount + 1 }
            : { imageIndex: imageIndex + 1, revealedCount: 1 };
        }
        return { ...current, funnies };
      });
      return;
    }
    if (!roomId || !imageId || isUpdating) return;

    setIsUpdating(true);
    setActionError("");
    try {
      const roomRef = doc(db, "rooms", roomId);
      await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(roomRef);
        if (!snapshot.exists()) throw new Error("Room not found");

        const currentRoom = snapshot.data();
        const current = getRound(currentRoom);
        if (
          current.imageIndex !== imageIndex ||
          current.imageId !== imageId ||
          !current.playerIds.includes(playerId)
        ) {
          return;
        }

        const updatedAt = serverTimestamp();

        if (action === "vote") {
          const selection = current.captions
            .slice(0, current.revealedCount)
            .find((caption) => caption.playerId === captionOwnerId);
          if (!selection) return;

          transaction.update(roomRef, {
            [`funnies.votes.${buildVoteKey(imageId, playerId)}`]: {
              imageId,
              playerId: captionOwnerId,
              voterId: playerId,
              captionOwnerId,
              captionText: selection.caption,
              votedAt: updatedAt,
            },
            "funnies.updatedAt": updatedAt,
          });
          return;
        }

        if (action === "reveal") {
          if (current.revealedCount !== revealedCount || current.revealedCount >= current.captions.length) {
            return;
          }
          transaction.update(roomRef, {
            "funnies.presentation": { imageIndex, revealedCount: revealedCount + 1 },
            "funnies.updatedAt": updatedAt,
          });
          return;
        }

        if (current.canAdvance) {
          const changes = {
            "funnies.presentation": { imageIndex: imageIndex + 1, revealedCount: 1 },
            "funnies.updatedAt": updatedAt,
          };
          if (current.imageIndex + 1 === current.imageCount) {
            changes["funnies.resultsId"] = await archiveFunniesResults(transaction, currentRoom, playersMap);
          }
          transaction.update(roomRef, changes);
        }
      });
    } catch (updateError) {
      console.error("Failed to update funnies showcase", updateError);
      setActionError("We could not save that change. Please try again");
    } finally {
      setIsUpdating(false);
    }
  };

  if (loadError) {
    return (
      <div className="page-frame">
        <p className="text-danger" role="alert">{loadError}</p>
      </div>
    );
  }

  if (!imageId) {
    return (
      <div className="page-frame">
        <p className="text-muted" role="status">Loading captions…</p>
      </div>
    );
  }

  return (
    <div className="page-frame page-frame--wide space-y-6">
      <section className="space-y-6">
        <header className="space-y-2">
          <p className="section-label" aria-live="polite">
            Comic {imageIndex + 1} of {imageCount}
          </p>
          <h1 className="page-title">Caption showcase</h1>
        </header>

        <div className="funnies-image-frame">
          <ComicImage
            imageId={imageId}
            alt={drawn ? "Player-drawn comic" : "Comic strip panel"}
            className="w-full max-h-[50vh] object-contain"
          />
        </div>

        {captions.length ? (
          <div className="space-y-3">
            {captions.slice(0, revealedCount).map((response) => {
              const voteCount = currentImageTallies[response.playerId] || 0;
              return (
                <article key={response.playerId} className="funnies-caption-card">
                  <p className="text-sm font-semibold text-muted break-words">
                    {playersMap[response.playerId] || "Anonymous Player"}
                  </p>
                  <p className="funnies-caption-text">{response.caption}</p>
                  <div className="funnies-caption-actions">
                    <button
                      type="button"
                      className="btn btn-secondary funnies-vote-button"
                      aria-pressed={currentUserVote?.captionOwnerId === response.playerId}
                      onClick={() => updateRound("vote", response.playerId)}
                      disabled={isUpdating}
                    >
                      Vote
                    </button>
                    <div className="text-sm tabular-nums text-muted">
                      {voteCount} {voteCount === 1 ? "vote" : "votes"}
                    </div>
                  </div>
                </article>
              );
            })}
            {nextCaption && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => updateRound("reveal")}
                disabled={isUpdating}
              >
                Reveal Next Caption
              </button>
            )}
          </div>
        ) : (
          <div className="panel text-muted">
            <p>No captions were submitted for this image</p>
          </div>
        )}

        <div className="space-y-2">
          <div aria-live="polite">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => updateRound("advance")}
              disabled={isUpdating || !round.canAdvance}
            >
              {advanceLabel}
            </button>
          </div>
          {actionError && <p className="text-sm text-danger" role="alert">{actionError}</p>}
        </div>

        <PlayersAndRoles
          label="Players"
          players={roomPlayers}
          pendingPlayerIds={round.pendingPlayerIds}
          pendingLabel="Still needs to vote"
        />
        {!drawn && <ComicCredits />}
      </section>
    </div>
  );
}
