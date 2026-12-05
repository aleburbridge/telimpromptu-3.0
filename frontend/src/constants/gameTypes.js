export const GAME_TYPES = {
  BROADCAST: "broadcast",
  FUNNIES: "funnies",
};

export const DEFAULT_GAME_TYPE = GAME_TYPES.BROADCAST;
export const COMICS_TITLE = "Comics";
export const DRAWN_COMICS = "drawn";

export const GAME_OPTIONS = [
  {
    id: GAME_TYPES.BROADCAST,
    title: "Teleprompter",
    summary: "Write a fill-in-the-blank news script and read it live.",
  },
  {
    id: GAME_TYPES.FUNNIES,
    title: COMICS_TITLE,
    summary: "Caption comic strips and vote for your favorites.",
  },
];

export const SUPPORTED_GAME_TYPES = GAME_OPTIONS.map((option) => option.id);

export function getGameOptionById(gameType) {
  return GAME_OPTIONS.find((option) => option.id === gameType);
}

export function normalizeGameType(gameType) {
  if (typeof gameType === "string") {
    const lowered = gameType.toLowerCase();
    if (SUPPORTED_GAME_TYPES.includes(lowered)) {
      return lowered;
    }
  }
  return DEFAULT_GAME_TYPE;
}
