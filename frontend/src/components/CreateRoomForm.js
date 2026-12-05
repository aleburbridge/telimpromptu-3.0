import React, { useState, useEffect } from "react";
import { DiceIcon } from "@primer/octicons-react";
import { useNavigate } from "react-router-dom";
import axios from "../config/axios";
import { generateSlug } from "random-word-slugs";
import { REGION, PROJECT_ID } from "../config/firebase.js";
import GameTypeSelector from "./GameTypeSelector";
import { DEFAULT_GAME_TYPE } from "../constants/gameTypes";

export default function CreateRoomForm({
  selectedGameType = DEFAULT_GAME_TYPE,
  onGameTypeChange,
  onPreviewCreate,
}) {
  const navigate = useNavigate();
  const [error, setError] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [initialRoomName, setInitialRoomName] = useState("");
  const [gameType, setGameType] = useState(selectedGameType);

  const generateWordSlug = () => {
    let wordSlug = generateSlug(2, { format: "title" });

    if (wordSlug.endsWith("y")) {
      wordSlug = wordSlug.slice(0, -1) + "ies";
    } else if (wordSlug.endsWith("oo")) {
      wordSlug = wordSlug + "s";
    } else if (wordSlug.endsWith("ch") || wordSlug.endsWith("o")) {
      wordSlug = wordSlug + "es";
    } else if (wordSlug.endsWith("s")) {
      // do nothing
    } else {
      wordSlug = wordSlug + "s";
    }

    return wordSlug;
  };

  useEffect(() => {
    setInitialRoomName(generateWordSlug());
  }, []);

  useEffect(() => {
    setGameType(selectedGameType);
  }, [selectedGameType]);

  const handleRegenerate = () => {
    setInitialRoomName(generateWordSlug());
  };

  const handleGameSelection = (nextGameType) => {
    setGameType(nextGameType);
    if (onGameTypeChange) {
      onGameTypeChange(nextGameType);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (onPreviewCreate) {
      onPreviewCreate(gameType);
      return;
    }
    setIsLoading(true);
    setError(false);
    const formData = new FormData(e.target);
    const payload = Object.fromEntries(formData);

    try {
      const { data } = await axios.post(
        `https://${REGION}-${PROJECT_ID}.cloudfunctions.net/saveRoomToDb`,
        {
          roomName: payload.roomName,
          password: payload.password,
          gameType: payload.gameType || gameType,
          playerName: payload.playerName,
        },
      );

      if (!data.success || !data.roomId || !data.playerId) {
        throw new Error(data.message || "Room creation response is incomplete");
      }

      localStorage.setItem("playerId", data.playerId);
      localStorage.setItem("gameType", data.gameType);
      navigate("/waiting-room", {
        state: {
          roomId: data.roomId,
          playerId: data.playerId,
          roomName: payload.roomName,
        },
      });
    } catch (e) {
      setError(e.response?.data?.message || "Could not create room. Please try again");
      console.error("Error creating room: ", e);
      setIsLoading(false);
    }
  };

  return (
    <form className="room-stack" aria-label="Room setup" onSubmit={handleSubmit}>
      <GameTypeSelector
        selectedGame={gameType}
        onSelect={handleGameSelection}
      />
      <input type="hidden" name="gameType" value={gameType} />

      <div className="form-fields">
        <label className="field">
          <span className="field-label">Your name</span>
          <input className="input" type="text" name="playerName" required />
        </label>
        <div className="field">
          <label className="field-label" htmlFor="create-room-name">Room name</label>
          <div className="input-with-action">
            <input
              id="create-room-name"
              className="input"
              type="text"
              name="roomName"
              value={initialRoomName}
              onChange={(e) => setInitialRoomName(e.target.value)}
              required
            />
            <button
              type="button"
              className="input-action"
              onClick={handleRegenerate}
              aria-label="Randomize room name"
              title="Randomize room name"
            >
              <DiceIcon size={20} />
            </button>
          </div>
        </div>
        <label className="field">
          <span className="field-label">Room password</span>
          <input className="input" type="password" name="password" required />
        </label>
      </div>

      {error && <p className="text-sm text-danger" role="alert">{error}</p>}
      <button type="submit" className="btn btn-yellow w-full justify-self-start sm:w-auto" disabled={isLoading}>
        {isLoading ? "Creating room…" : "Create Room"}
      </button>
    </form>
  );
}
