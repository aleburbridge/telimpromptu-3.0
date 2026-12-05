import React from "react";
import { GAME_OPTIONS } from "../constants/gameTypes";

export default function GameTypeSelector({ selectedGame, onSelect, previews }) {
  return (
    <div className="game-options" role="group" aria-label="Game">
      {GAME_OPTIONS.map((option) => (
        <div key={option.id} className={previews ? "game-option-tile game-option-tile--preview" : "game-option-tile"}>
          {previews?.[option.id]}
          <button
            type="button"
            onClick={() => onSelect(option.id)}
            aria-pressed={option.id === selectedGame}
            className="game-option"
          >
            <span className="section-title">{option.title}</span>
            <span className="text-sm leading-relaxed text-muted">{option.summary}</span>
            <span className="game-option-mark" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}
