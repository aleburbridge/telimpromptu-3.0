import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ChevronDownIcon, ChevronRightIcon, PlayIcon } from "@primer/octicons-react";
import CreateRoomForm from "../components/CreateRoomForm";
import AllRoomsList from "../components/AllRoomsList";
import GameTypeSelector from "../components/GameTypeSelector";
import SavedComics from "../components/SavedComics";
import axios from "../config/axios";
import { doc, runTransaction, serverTimestamp, updateDoc } from "firebase/firestore";
import { db, playerCollectionRef, PROJECT_ID, REGION, roomsCollectionRef } from "../config/firebase";
import { setRoomHeadline } from "../utils/room-utils";
import {
  getGameOptionById,
  GAME_TYPES,
  normalizeGameType,
} from "../constants/gameTypes";
import {
  buildVoteKey,
  encodeResponsesMap,
  selectRandomImages,
  shuffleArray,
} from "../utils/funnies-utils";
import { readAvailableComicImages } from "../utils/funnies-catalog";
import { readPastSessions } from "../utils/past-sessions";

export default function HomePage({ rooms, roomsStatus, create, preview, savedComics }) {
  const showCreateRoomForm = preview?.create ?? create;
  const [isCreatingTestRoom, setIsCreatingTestRoom] = useState(false);
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  const searchParams = new URLSearchParams(search);
  const requestedGame = showCreateRoomForm && getGameOptionById(searchParams.get("create"));
  const storedGameType = !preview && typeof window !== "undefined" ? window.localStorage.getItem("gameType") : null;
  const selectedGameType = requestedGame?.id ?? normalizeGameType(storedGameType);
  const pastSessions = preview ? preview.sessions : readPastSessions();
  const activeRooms = preview?.rooms ?? rooms;

  const isTestMode = !preview && process.env.REACT_APP_TEST_MODE === "true";
  const selectedGameOption = getGameOptionById(selectedGameType);
  const testButtonLabel = `Test ${selectedGameOption.title} Room`;

  useEffect(() => {
    if (!preview && typeof window !== "undefined") {
      window.localStorage.setItem(
        "gameType",
        normalizeGameType(selectedGameType),
      );
    }
  }, [preview, selectedGameType]);

  function selectSetupGame(gameType) {
    searchParams.set("create", gameType);
    navigate({ pathname, search: searchParams.toString(), hash }, { replace: true });
  }

  const createTestRoomWith4Players = async () => {
    setIsCreatingTestRoom(true);
    const isBroadcast = selectedGameType === GAME_TYPES.BROADCAST;
    try {
      const timestamp = Date.now();
      const roomResponse = await axios.post(
        `https://${REGION}-${PROJECT_ID}.cloudfunctions.net/saveRoomToDb`,
        {
          roomName: `${selectedGameOption.title} Test Room ${timestamp}`,
          password: "test123",
          gameType: selectedGameType,
        },
      );

      const roomResult = roomResponse.data;
      if (!roomResult.success) {
        throw new Error(roomResult.message || "Failed to create room");
      }

      const roomId = roomResult.roomId;
      const playerNames = ["Player1", "Player2", "Player3", "Player4"];
      const playerPromises = playerNames.map(async (playerName) => {
        const playerResponse = await axios.post(
          `https://${REGION}-${PROJECT_ID}.cloudfunctions.net/savePlayerToDb`,
          {
            playerName,
            roomId,
          },
        );
        return playerResponse.data;
      });

      const playerResults = await Promise.all(playerPromises);
      const mainPlayer = playerResults[0];

      localStorage.setItem("playerId", mainPlayer.playerId);
      localStorage.setItem("gameType", selectedGameType);

      if (isBroadcast) {
        const votePromises = playerResults.map(async (playerResult) => {
          const playerDocRef = doc(playerCollectionRef, playerResult.playerId);
          await updateDoc(playerDocRef, {
            topicVote: "sports",
          });
        });

        await Promise.all(votePromises);
        await setRoomHeadline(roomId, "Local Sports Team Wins Big Game");
        navigate("/prompt-answering");
        return;
      }

      const readyPromises = playerResults.map(async (playerResult) => {
        const playerDocRef = doc(playerCollectionRef, playerResult.playerId);
        await updateDoc(playerDocRef, {
          isReady: true,
        });
      });

      await Promise.all(readyPromises);

      const roomDocRef = doc(roomsCollectionRef, roomId);
      await runTransaction(db, async transaction => {
        const images = selectRandomImages(await readAvailableComicImages(transaction));
        if (!images.length) throw new Error("No provided comics are available.");

        const orders = {};
        const responses = {};
        const votes = {};
        const completedPlayers = [];

        playerResults.forEach((playerResult, index) => {
          const order = index === 0 ? [...images] : shuffleArray(images);
          orders[playerResult.playerId] = order;
          if (index === 0) {
            responses[playerResult.playerId] = {};
          } else {
            responses[playerResult.playerId] = images.reduce((accumulator, imageId, imageIndex) => {
              accumulator[imageId] = `Sample punchline ${imageIndex + 1}`;
              return accumulator;
            }, {});
            completedPlayers.push(playerResult.playerId);
          }
        });

        const samplePlayers = playerResults.slice(1);
        samplePlayers.forEach(({ playerId }, index) => {
          const captionOwnerId = samplePlayers[(index + 1) % samplePlayers.length].playerId;
          images.forEach((imageId) => {
            votes[buildVoteKey(imageId, playerId)] = {
              imageId,
              playerId: captionOwnerId,
              voterId: playerId,
              captionOwnerId,
              captionText: responses[captionOwnerId][imageId],
              votedAt: serverTimestamp(),
            };
          });
        });

        transaction.update(roomDocRef, {
          gameType: GAME_TYPES.FUNNIES,
          "funnies.images": images,
          "funnies.orders": orders,
          "funnies.responses": encodeResponsesMap(responses),
          "funnies.votes": votes,
          "funnies.completedPlayers": completedPlayers,
          "funnies.updatedAt": serverTimestamp(),
        });
      });

      navigate("/funnies-caption");
    } catch (error) {
      console.error("Error creating test room:", error);
      alert("Failed to create test room: " + error.message);
    } finally {
      setIsCreatingTestRoom(false);
    }
  };

  return (
    <div className="page-frame room-stack">
      {showCreateRoomForm ? (
        <CreateRoomForm
          selectedGameType={selectedGameType}
          onGameTypeChange={selectSetupGame}
          onPreviewCreate={preview?.openWaitingRoom}
        />
      ) : (
        <>
          <h1 className="sr-only">Improv news games with friends</h1>
          <GameTypeSelector
            getGamePath={preview?.createPath ?? (gameType => `/?create=${gameType}`)}
            previews={{
              [GAME_TYPES.BROADCAST]: <BroadcastPreview />,
              [GAME_TYPES.FUNNIES]: <ComicPreview />,
            }}
          />
        </>
      )}
      {isTestMode && (
        <button type="button" className="btn btn-secondary justify-self-start" onClick={createTestRoomWith4Players} disabled={isCreatingTestRoom}>
          {isCreatingTestRoom ? "Creating test room…" : testButtonLabel}
        </button>
      )}
      {!showCreateRoomForm && (
        activeRooms ? (
          <AllRoomsList rooms={activeRooms} selectedGameType={selectedGameType} onPreviewJoin={preview?.openJoin} />
        ) : roomsStatus
      )}
      {!showCreateRoomForm && !preview && savedComics?.length > 0 && (
        <SavedComics comics={savedComics} />
      )}
      {!showCreateRoomForm && pastSessions.length > 0 && (
        <PastSessions sessions={pastSessions} />
      )}
    </div>
  );
}

function PastSessions({ sessions }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <section className="rooms-section room-stack" aria-labelledby="past-sessions">
      <h2 id="past-sessions" className="section-title">
        <button type="button" className="inline-flex items-center gap-2 hover:text-accent"
          aria-expanded={expanded} aria-controls="past-session-list"
          onClick={() => setExpanded(wasExpanded => !wasExpanded)}>
          Past sessions
          {expanded ? <ChevronDownIcon aria-hidden="true" /> : <ChevronRightIcon aria-hidden="true" />}
        </button>
      </h2>
      <ul id="past-session-list" hidden={!expanded} className={expanded ? "room-stack" : undefined}>
        {expanded && sessions.map(({ path, title, gameType, playerName, role }) => (
          <li key={path}>
            <Link to={path} className="room-row">
              <span className="min-w-0 break-words">
                <span className="room-row-title block font-semibold">{title}</span>
                <span className="block text-sm text-muted">
                  {[getGameOptionById(normalizeGameType(gameType)).title, playerName, role].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="text-accent" aria-hidden="true">→</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ComicPreview() {
  return (
    <div className="game-preview preview-comic" aria-hidden="true">
      <img src="/comicstrips/cats-playing-poker.jpg" alt="" />
      <div className="preview-comic-caption">
        <span className="animated-pencil">✏️</span>
        <span className="preview-track" />
      </div>
    </div>
  );
}

function BroadcastPreview() {
  return (
    <div className="game-preview preview-broadcast" aria-hidden="true">
      <div className="preview-script">
        <span>Tonight’s forecast:</span>
        <span>a chance of<ForecastAnswer /></span>
      </div>
      <div className="preview-playback">
        <PlayIcon size={16} />
        <span className="preview-track" />
      </div>
    </div>
  );
}

const FORECAST_ANSWERS = [
  "meatballs",
  "silly rain",
  "chicanery",
  "tomfoolery",
  "shenanigans",
  "debauchery",
  "buffonery",
  "balderdash",
  "skylarking",
];

function ForecastAnswer() {
  const [answer, setAnswer] = useState("");

  useEffect(() => {
    const motionPreference = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!motionPreference) return;

    const answers = shuffleArray(FORECAST_ANSWERS);
    let wordIndex = 0;
    let characterCount = 0;
    let erasing = false;
    let timer;

    function tick() {
      const word = answers[wordIndex];
      characterCount += erasing ? -1 : 1;
      setAnswer(word.slice(0, characterCount));

      if (characterCount === word.length) {
        erasing = true;
        timer = window.setTimeout(tick, 3400);
      } else if (characterCount === 0) {
        erasing = false;
        wordIndex = (wordIndex + 1) % answers.length;
        timer = window.setTimeout(tick, 840);
      } else {
        const delay = erasing ? 45 : 180 + Math.floor(Math.random() * 61);
        timer = window.setTimeout(tick, delay);
      }
    }

    function applyMotionPreference() {
      window.clearTimeout(timer);
      if (motionPreference.matches) {
        setAnswer("");
      } else {
        wordIndex = 0;
        characterCount = 0;
        erasing = false;
        timer = window.setTimeout(tick, 1300);
      }
    }

    applyMotionPreference();
    motionPreference.addEventListener("change", applyMotionPreference);
    return () => {
      window.clearTimeout(timer);
      motionPreference.removeEventListener("change", applyMotionPreference);
    };
  }, []);

  return answer ? <>{" "}<strong>{answer}</strong></> : null;
}
