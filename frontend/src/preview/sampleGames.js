import { GAME_TYPES } from "../constants/gameTypes";
import { buildFunniesPanels } from "../utils/funnies-results";
import { buildVoteKey, encodeResponsesMap } from "../utils/funnies-utils";
import { renderTeleprompterDialogue } from "../utils/scripts-utils";

export const players = [
  { id: "maya", playerName: "Maya", lastName: "Chen", role: "Host", prompts: ["signoff"] },
  { id: "theo", playerName: "Theo", lastName: "Reed", role: "Cohost", prompts: ["opening-report", "interview-question"] },
  { id: "imani", playerName: "Imani", lastName: "Brooks", role: "Reporter", prompts: ["opening-question"] },
  { id: "lucas", playerName: "Lucas", lastName: "Silva", role: "Guest", prompts: ["reporter-update"] },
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
const openingReport = { label: "Opening report", promptId: "opening-report" };
const openingQuestion = { label: "Opening question", promptId: "opening-question" };
const interviewQuestion = { label: "Interview question", promptId: "interview-question" };
const latestUpdate = { label: "Latest update", promptId: "reporter-update" };
const scriptSegments = [
  {
    id: "opening", name: "At the news desk",
    prompts: [
      { id: openingReport.promptId, description: "Add one concrete detail to the headline." },
      { id: openingQuestion.promptId, context: [openingReport], description: "Ask one question the broadcast can answer by the end." },
    ],
    lines: [
      { speaker: "Host", content: "Good evening. I’m {@host}, and this is the Night Desk." },
      { speaker: "Cohost", content: "Tonight’s top story: {#headline}." },
      { speaker: "Host", content: "{!opening-report}" },
      { speaker: "Cohost", content: "{!opening-question}" },
    ],
  },
  {
    id: "city-hall", name: "Live from City Hall",
    prompts: [
      {
        id: interviewQuestion.promptId, context: [openingReport],
        description: "Ask the reporter a question about what they can see at City Hall.",
      },
      {
        id: latestUpdate.promptId, context: [openingReport, openingQuestion, interviewQuestion],
        description: "Answer the interview question as a reporter at City Hall. Add one detail that could help answer the opening question.",
      },
    ],
    lines: [
      { speaker: "Guest", content: "Let's go to {@reporter} at City Hall." },
      { speaker: "Host", content: "{!interview-question}" },
      { speaker: "Reporter", content: "{!reporter-update}" },
    ],
  },
  {
    id: "closing", name: "Sign-off",
    prompts: [{
      id: "signoff", context: [openingReport, openingQuestion, latestUpdate],
      description: "Answer the opening question in a short sign-off. Bring back a detail from the opening or the reporter’s update.",
    }],
    lines: [
      { speaker: "Cohost", content: "{!signoff}" },
      { speaker: "Host", content: "Thanks for watching the Night Desk. Good night." },
    ],
  },
];
const responses = {
  "opening-report": "The mayor's office ordered fifty benches but has only one street permit.",
  "opening-question": "Where can the mayor put fifty benches with one permit?",
  "interview-question": "What are workers doing with the benches outside City Hall?",
  "reporter-update": "They're bolting the benches end to end. The permit is for one bench and the mayor is calling this a single installation.",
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
  responses: {
    ...responses,
    signoff: "The mayor will put all fifty benches on the same street, bolted together under one permit. To use the far end, City Hall recommends taking the bus.",
  },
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
  ["goldfish-genius-underwater-rescue.webp", [
    "Does it count as a walk-in if we swam here?",
    "The listing did say waterfront.",
    "Wait here. I’ll see if they validate parking.",
    "Ask him if the flippers go in the coat closet.",
  ]],
  ["the-red-umbrella-chick-in-the-rain.webp", [
    "Weather report says a hundred percent chance of me staying here.",
    "For the last time, this is my outdoor shower.",
    "I’m waiting for the puddle to get deep enough to take the ferry.",
    "I hear the worms are doing curbside pickup now.",
  ]],
  ["springloaded-space-somersault.webp", [
    "I bounced once. Nobody said there’d be a second planet.",
    "They can’t make me use the stairs now.",
    "My watch says I’ve done zero steps.",
    "The return trip is mostly downhill.",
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
