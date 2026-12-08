import React from "react";
import { ArrowRightIcon } from "@primer/octicons-react";
import { Link } from "react-router-dom";
import { GAME_OPTIONS } from "../constants/gameTypes";

export default function GameTypeSelector({ selectedGame, onSelect, previews, getGamePath }) {
  return (
    <div className="game-options" role="group" aria-label="Game">
      {GAME_OPTIONS.map((option) => {
        const description = (
          <>
            <span className="section-title">{option.title}</span>
            <span className="text-sm leading-relaxed text-muted">{option.summary}</span>
          </>
        );
        return getGamePath ? (
          <Link key={option.id} to={getGamePath(option.id)} className="game-option-tile game-option-tile--preview">
            {previews?.[option.id]}
            <span className="game-option">
              {description}
              <ArrowRightIcon className="absolute right-4 top-5 text-accent" aria-hidden="true" />
            </span>
          </Link>
        ) : (
          <button
            key={option.id}
            type="button"
            onClick={() => onSelect(option.id)}
            aria-pressed={option.id === selectedGame}
            className="game-option"
          >
            {description}
            <span className="game-option-mark" aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
