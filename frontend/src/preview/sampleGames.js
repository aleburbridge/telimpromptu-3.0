import { GAME_TYPES } from "../constants/gameTypes";
import { buildFunniesPanels } from "../utils/funnies-results";
import { buildVoteKey, encodeResponsesMap } from "../utils/funnies-utils";
import { renderTeleprompterDialogue } from "../utils/scripts-utils";

export const players = [
  { id: "maya", playerName: "Maya", lastName: "Chen", role: "Host", prompts: ["mayor"] },
  { id: "theo", playerName: "Theo", lastName: "Reed", role: "Cohost", prompts: ["traffic"] },
  { id: "imani", playerName: "Imani", lastName: "Brooks", role: "Reporter", prompts: ["excuse"] },
  { id: "lucas", playerName: "Lucas", lastName: "Silva", role: "Guest", prompts: ["solution"] },
].map(player => ({ ...player, isReady: true }));

export const playerId = players[0].id;
export const broadcastRoom = {
  id: "night-desk",
  roomName: "Night Desk",
  gameType: GAME_TYPES.BROADCAST,
  isJoinable: true,
  hostPlayerId: playerId,
  headlineWriterId: playerId,
  topic: "Other",
};
export const comicsRoom = {
  id: "sunday-funnies",
  roomName: "Sunday Funnies",
  gameType: GAME_TYPES.FUNNIES,
  isJoinable: true,
  hostPlayerId: playerId,
};
export const rooms = [
  broadcastRoom,
  comicsRoom,
  { ...broadcastRoom, id: "morning-edition", roomName: "Morning Edition", isJoinable: false },
];

export const topicVoters = players.map((player, index) => ({
  ...player, topicVote: [null, "Sports", "Other", "Other"][index],
}));

export const headline = "Pigeon elected mayor after promising more benches";
const scriptSegments = [
  {
    id: "opening", name: "At the news desk",
    lines: [
      { speaker: "Host", content: "Good evening. I’m {@host} {@host-lastname}, and this is the Night Desk." },
      { speaker: "Cohost", content: "Tonight’s top story: {#headline}. Our reporter is already outside City Hall." },
    ],
  },
  {
    id: "city-hall", name: "Live from City Hall",
    prompts: [
      { id: "mayor", type: "text", description: "Give the new mayor a full name" },
      { id: "traffic", type: "text", description: "What unusual thing is holding up traffic?" },
      { id: "excuse", type: "text", description: "What was the mayor’s excuse for missing the first meeting?" },
      { id: "solution", type: "text", description: "How does the mayor plan to fix traffic?" },
    ],
    lines: [
      { speaker: "Reporter", content: "I’m here with Mayor {!mayor}. Traffic on Main Street has been held up by {!traffic}." },
      { speaker: "Guest", content: "First, I missed the meeting because {!excuse}. Second, my plan is simple: {!solution}." },
      { speaker: "Reporter", content: "The city council has asked whether the plan will fit on a bumper sticker. Back to you." },
    ],
  },
  {
    id: "closing", name: "Sign-off",
    lines: [
      { speaker: "Cohost", content: "We’ll follow up after the council’s emergency session at the birdbath." },
      { speaker: "Host", content: "Thanks for watching the Night Desk. Good night, and keep an eye on your sandwiches." },
    ],
  },
];
const responses = {
  traffic: "a marching band rehearsing its U-turns",
  excuse: "the minutes were written on a cracker and I ate them",
  solution: "replace rush hour with a synchronized nap",
};

export const promptRoom = {
  ...broadcastRoom,
  headline,
  segmentIds: scriptSegments.map(segment => segment.id),
  scriptSegments,
  responses,
};

export const scriptReview = {
  topic: "other",
  headline,
  players,
  responses: { ...responses, mayor: "Beatrice Breadcrumb" },
  segments: scriptSegments,
  options: {
    introductions: [scriptSegments[0]],
    stories: [[scriptSegments[1]]],
    closings: [scriptSegments[2]],
    nextStory: [],
  },
};
export const teleprompterLines = renderTeleprompterDialogue(scriptSegments, scriptReview, players);

const comics = [
  ["cats-playing-poker.jpg", [
    "We said best of three lives, not nine.",
    "He’s bluffing. Listen to his tail.",
    "I raise you the sunbeam by the window.",
    "Nobody leaves until we find out who ate the chips.",
  ]],
  ["goldfish-genius-octopus-encounter.webp", [
    "I asked for an extra hand. This is excessive.",
    "You must be from the group chat.",
    "The hug was optional on the reservation form.",
    "I said I wanted to meet more people, not more elbows.",
  ]],
  ["the-red-umbrella-chick-in-the-rain.webp", [
    "Weather report says a hundred percent chance of me staying here.",
    "For the last time, this is my outdoor shower.",
    "I’m waiting for the puddle to get deep enough to take the ferry.",
    "I hear the worms are doing curbside pickup now.",
  ]],
  ["springloaded-propeller-hat.webp", [
    "It’s business casual until I pull the cord.",
    "They can’t make me use the stairs now.",
    "And you said there was no room for growth in hats.",
    "That’s the carry-on. I’m wearing the checked bag.",
  ]],
];

const images = comics.map(([file]) => `/comicstrips/${file}`);
const comicResponses = Object.fromEntries(players.map(({ id }, index) => [
  id, Object.fromEntries(comics.map(([, captions], imageIndex) => [images[imageIndex], captions[index]])),
]));
const playerIds = players.map(player => player.id);
const playersMap = Object.fromEntries(players.map(player => [player.id, player.playerName]));

function sampleVotes(voters) {
  return Object.fromEntries(images.flatMap((imageId, imageIndex) => voters.map((voterId, index) => {
    const captionOwnerId = playerIds[(imageIndex + (index === 0 ? 1 : 0)) % playerIds.length];
    return [buildVoteKey(imageId, voterId), { imageId, voterId, captionOwnerId }];
  })));
}

export const captionPreview = {
  session: { playerId, displayOrder: images },
  captions: comicResponses[playerId],
  players: players.map(({ id, playerName }) => ({ id, playerName })),
  completedPlayerIds: playerIds.slice(1, 3),
};
export const showcasePreview = {
  session: { playerId, playersMap },
  room: {
    ...comicsRoom,
    players: playerIds,
    funnies: {
      images,
      responses: encodeResponsesMap(comicResponses),
      votes: sampleVotes(playerIds.slice(1)),
      presentation: { imageIndex: 0, revealedCount: 3 },
    },
  },
};
export const winningPanels = buildFunniesPanels({
  ...showcasePreview.room,
  funnies: { ...showcasePreview.room.funnies, votes: sampleVotes(playerIds) },
}, playersMap);
