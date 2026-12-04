import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import CreateRoomForm from "../components/CreateRoomForm";
import AllRoomsList from "../components/AllRoomsList";
import GameTypeSelector from "../components/GameTypeSelector";
import axios from "../config/axios";
import { REGION, PROJECT_ID } from "../config/firebase.js";
import { doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { playerCollectionRef, roomsCollectionRef } from "../config/firebase";
import { setRoomHeadline } from "../utils/room-utils";
import {
  DEFAULT_GAME_TYPE,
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
import { FUNNIES_IMAGE_PATHS } from "../constants/funniesImages";
import { readPastSessions } from "../utils/past-sessions";

export default function HomePage() {
  const [showCreateRoomForm, setShowCreateRoomForm] = useState(false);
  const [isCreatingTestRoom, setIsCreatingTestRoom] = useState(false);
  const [selectedGameType, setSelectedGameType] = useState(() => {
    if (typeof window !== "undefined") {
      const storedGameType = window.localStorage.getItem("gameType");
      return normalizeGameType(storedGameType);
    }
    return DEFAULT_GAME_TYPE;
  });
  const navigate = useNavigate();
  const pastSessions = readPastSessions();

  const isTestMode = process.env.REACT_APP_TEST_MODE === "true";
  const selectedGameOption = getGameOptionById(selectedGameType);
  const createButtonLabel = selectedGameOption
    ? `Create ${selectedGameOption.title} Room`
    : "Create Room";
  const testButtonLabel = `Test ${selectedGameOption.title} Room`;

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(
        "gameType",
        normalizeGameType(selectedGameType),
      );
    }
  }, [selectedGameType]);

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

      const selectedImages = selectRandomImages(FUNNIES_IMAGE_PATHS);
      const images = selectedImages.length
        ? selectedImages
        : FUNNIES_IMAGE_PATHS.slice(0, 4);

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

      const roomDocRef = doc(roomsCollectionRef, roomId);
      await updateDoc(roomDocRef, {
        gameType: GAME_TYPES.FUNNIES,
        "funnies.images": images,
        "funnies.orders": orders,
        "funnies.responses": encodeResponsesMap(responses),
        "funnies.votes": votes,
        "funnies.completedPlayers": completedPlayers,
        "funnies.updatedAt": serverTimestamp(),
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
    <div className="page-frame">
      {showCreateRoomForm ? (
        <CreateRoomForm
          selectedGameType={selectedGameType}
          onGameTypeChange={setSelectedGameType}
          onBack={() => setShowCreateRoomForm(false)}
        />
      ) : (
        <section className="space-y-6" aria-labelledby="choose-game">
          <h1 id="choose-game" className="room-setup-title">Choose a game</h1>
          <GameTypeSelector
            selectedGame={selectedGameType}
            onSelect={setSelectedGameType}
            labelledBy="choose-game"
          />
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              className="btn btn-primary w-full sm:w-auto"
              onClick={() => setShowCreateRoomForm(true)}
            >
              {createButtonLabel} <span aria-hidden="true">→</span>
            </button>
            {selectedGameType === GAME_TYPES.BROADCAST && (
              <Link to="/script-review" className="text-link">Review scripts</Link>
            )}
          </div>
        </section>
      )}
      {isTestMode && (
        <button
          type="button"
          className="btn btn-secondary mt-4"
          onClick={createTestRoomWith4Players}
          disabled={isCreatingTestRoom}
        >
          {isCreatingTestRoom ? "Creating test room…" : testButtonLabel}
        </button>
      )}
      <AllRoomsList selectedGameType={selectedGameType} />
      {pastSessions.length > 0 && (
        <section className="rooms-section space-y-3" aria-labelledby="past-sessions">
          <h2 id="past-sessions" className="section-title">Past sessions</h2>
          <ul className="grid gap-2">
            {pastSessions.map(({ path, title, gameType, playerName, role }) => (
              <li key={path}>
                <Link to={path} className="room-row">
                  <span className="min-w-0 break-words">
                    <span className="block font-semibold">{title}</span>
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
      )}
    </div>
  );
}
