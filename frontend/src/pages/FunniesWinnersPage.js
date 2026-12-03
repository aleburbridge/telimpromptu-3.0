import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { doc, onSnapshot, updateDoc } from "firebase/firestore";
import { db, IS_FIREBASE_CONFIGURED } from "../config/firebase";
import {
  decodeResponsesMap,
  filterCaptionsByImages,
  sanitizeImageSet,
  tallyVotesByCaption,
} from "../utils/funnies-utils";
import {
  getListOfPlayersFromRoomId,
  getRoomIdFromPlayerId,
} from "../utils/player-utils";

function groupResponsesByImage({ images, responses, playersMap }) {
  if (!Array.isArray(images) || images.length === 0) {
    return [];
  }

  return images.map((imageId) => {
    const groupedResponses = Object.entries(responses || {})
      .map(([playerId, playerResponses]) => {
        const caption = playerResponses?.[imageId];
        if (!caption || typeof caption !== "string") {
          return null;
        }
        return {
          playerId,
          playerName: playersMap[playerId] || "Anonymous Player",
          caption,
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.playerName.localeCompare(b.playerName));

    return {
      imageId,
      responses: groupedResponses,
    };
  });
}

function selectWinningEntry(responses, tallies) {
  if (!Array.isArray(responses) || responses.length === 0) {
    return null;
  }

  const enriched = responses.map((response) => ({
    ...response,
    votes: tallies?.[response.playerId] || 0,
  }));

  enriched.sort((first, second) => {
    if (second.votes !== first.votes) {
      return second.votes - first.votes;
    }
    return first.playerName.localeCompare(second.playerName);
  });

  return enriched[0];
}

export default function FunniesWinnersPage() {
  const navigate = useNavigate();
  const playerIdRef = useRef(null);
  const hasClearedReadyListRef = useRef(false);

  const [roomId, setRoomId] = useState("");
  const [playersMap, setPlayersMap] = useState({});
  const [images, setImages] = useState([]);
  const [responses, setResponses] = useState({});
  const [votes, setVotes] = useState({});
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  const goHome = useCallback(() => {
    navigate("/");
  }, [navigate]);

  useEffect(() => {
    const initialize = async () => {
      if (!IS_FIREBASE_CONFIGURED) {
        setError(
          "This environment is not connected to Firebase, so winners cannot be displayed.",
        );
        setIsLoading(false);
        return;
      }

      const storedPlayerId = localStorage.getItem("playerId");
      if (!storedPlayerId) {
        goHome();
        return;
      }
      playerIdRef.current = storedPlayerId;

      setIsLoading(true);
      try {
        const derivedRoomId = await getRoomIdFromPlayerId(storedPlayerId);
        if (!derivedRoomId) {
          goHome();
          return;
        }
        setRoomId(derivedRoomId);

        const players = await getListOfPlayersFromRoomId(derivedRoomId);
        const map = players.reduce((accumulator, player) => {
          accumulator[player.id] = player.playerName || "Player";
          return accumulator;
        }, {});
        setPlayersMap(map);
      } catch (initializeError) {
        console.error("Failed to load winners page", initializeError);
        setError("We couldn't load the winners. Please try again.");
        setIsLoading(false);
      }
    };

    initialize();
  }, [goHome]);

  useEffect(() => {
    if (!roomId || !IS_FIREBASE_CONFIGURED) {
      return undefined;
    }

    const roomRef = doc(db, "rooms", roomId);
    const unsubscribe = onSnapshot(
      roomRef,
      (snapshot) => {
        if (!snapshot.exists()) {
          setError("This room is no longer available.");
          return;
        }
        const data = snapshot.data() || {};
        const funniesData = data.funnies || {};

        const rawImages = Array.isArray(funniesData.images)
          ? funniesData.images
          : [];
        const normalizedImages = sanitizeImageSet(rawImages);
        setImages(normalizedImages);

        const decodedResponses = decodeResponsesMap(funniesData.responses);
        const filteredResponses = Object.entries(decodedResponses).reduce(
          (accumulator, [playerId, playerResponses]) => {
            accumulator[playerId] = filterCaptionsByImages(
              playerResponses,
              normalizedImages,
            );
            return accumulator;
          },
          {},
        );
        setResponses(filteredResponses);

        const votesMap =
          funniesData.votes && typeof funniesData.votes === "object"
            ? funniesData.votes
            : {};
        setVotes(votesMap);
        setIsLoading(false);
      },
      (snapshotError) => {
        console.error("Realtime snapshot error while loading winners", snapshotError);
        setError("We couldn't load the winners. Please try again.");
      },
    );

    return () => unsubscribe();
  }, [IS_FIREBASE_CONFIGURED, roomId]);

  useEffect(() => {
    if (
      !roomId ||
      !IS_FIREBASE_CONFIGURED ||
      hasClearedReadyListRef.current
    ) {
      return;
    }

    const roomRef = doc(db, "rooms", roomId);
    updateDoc(roomRef, {
      "funnies.winnersReadyPlayers": [],
      "funnies.updatedAt": Date.now(),
    }).catch((clearError) => {
      console.error("Failed to reset winners readiness state", clearError);
    });
    hasClearedReadyListRef.current = true;
  }, [IS_FIREBASE_CONFIGURED, roomId]);

  const voteTallies = useMemo(() => tallyVotesByCaption(votes), [votes]);

  const showcaseGroups = useMemo(
    () => groupResponsesByImage({ images, responses, playersMap }),
    [images, responses, playersMap],
  );

  const winningSlides = useMemo(
    () =>
      showcaseGroups.map((group, index) => {
        const winningEntry = selectWinningEntry(
          group.responses,
          voteTallies[group.imageId] || {},
        );
        return {
          ...group,
          displayIndex: index + 1,
          winner: winningEntry,
        };
      }),
    [showcaseGroups, voteTallies],
  );

  if (error) {
    return (
      <div className="page-frame space-y-4">
        <h1 className="page-title">Winners Circle</h1>
        <p className="text-danger" role="alert">{error}</p>
        <button type="button" className="btn btn-secondary" onClick={goHome}>
          Back to Home
        </button>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="page-frame space-y-4">
        <h1 className="page-title">Winners Circle</h1>
        <p className="text-muted" role="status">Setting the stage…</p>
      </div>
    );
  }

  return (
    <div className="page-frame page-frame--wide space-y-6">
      <section className="space-y-6">
        <h1 className="page-title">The Winners Circle</h1>

        <div className="funnies-winners-grid">
          {winningSlides.length ? (
            winningSlides.map((slide) => (
              <article key={slide.imageId} className="panel funnies-winners-card">
                <p className="section-label">
                  Panel {slide.displayIndex}
                </p>
                <div className="funnies-image-frame">
                  <img
                    src={slide.imageId}
                    alt={`Winning comic panel ${slide.displayIndex}`}
                    className="w-full object-contain"
                  />
                </div>
                <div className="space-y-2">
                  {slide.winner ? (
                    <>
                      <p className="text-sm font-semibold text-muted break-words">
                        {slide.winner.playerName}
                      </p>
                      <p className="funnies-caption-text">
                        &ldquo;{slide.winner.caption}&rdquo;
                      </p>
                      <p className="text-sm text-accent">
                        {slide.winner.votes} vote{slide.winner.votes === 1 ? "" : "s"}
                      </p>
                    </>
                  ) : (
                    <p className="text-muted">
                      No captions were submitted for this panel.
                    </p>
                  )}
                </div>
              </article>
            ))
          ) : (
            <p className="col-span-full text-muted">
              No winning captions yet.
            </p>
          )}
        </div>
      </section>

      <nav className="flex flex-wrap gap-3">
        <button type="button" className="btn btn-secondary" onClick={goHome}>
          Back to Home
        </button>
      </nav>
    </div>
  );
}
