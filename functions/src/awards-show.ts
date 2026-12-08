import { Segment } from "./types";

export const awardsShowTopic = "awards show";

const podiumRoles = ["bronze", "silver", "gold"];
const broadcasterRoles = ["fieldreporter", "commentator", "analyst"];
export const awardsGuestRoles = [...podiumRoles, ...broadcasterRoles];

const judgingCriterion = { label: "Judging criterion", promptId: "awards-judging-criterion" };
const bronzeName = { label: "Third-place finisher", promptId: "awards-bronze-name-v3" };
const bronzePerformance = { label: "Third-place performance", promptId: "awards-bronze-performance" };
const bronzeResult = { label: "Third-place result", promptId: "awards-bronze-result" };
const silverName = { label: "Second-place finisher", promptId: "awards-silver-name-v3" };
const silverPerformance = { label: "Second-place performance", promptId: "awards-silver-performance" };
const silverResult = { label: "Second-place replay", promptId: "awards-silver-result" };
const goldName = { label: "Winner", promptId: "awards-gold-name-v3" };
const goldPerformance = { label: "Winning performance", promptId: "awards-gold-performance" };
const goldSpeech = { label: "Acceptance speech", promptId: "awards-gold-speech-v3" };

export const awardsShowSegments: Segment[] = [
  {
    id: "awards-opening-v3",
    name: "Live from the Awards Show",
    tag: "introduction",
    topic: awardsShowTopic,
    lines: [
      { speaker: "Host", content: "This is Telimpromptu News. We're live at {#headline}." },
      { speaker: "Cohost", content: "Before we count down the results, here's what the judges were looking for. {!awards-judging-criterion}" },
    ],
    prompts: [{
      id: judgingCriterion.promptId,
      description: "What one thing are the judges looking for at “{#headline}”? Write a complete sentence explaining what contestants have to do to earn a high score.",
    }],
  },
  {
    id: "awards-third-place-v3",
    name: "Third Place Sets the Standard",
    tag: "segment",
    topic: awardsShowTopic,
    lines: [
      { speaker: "Host", content: "In third place, {!awards-bronze-name-v3}. How did it go for you?" },
      { speaker: "bronze", content: "[As the third-place finisher.]\n{!awards-bronze-performance}" },
      { speaker: "fieldreporter", content: "{!awards-bronze-result}" },
    ],
    prompts: [
      {
        id: bronzeName.promptId,
        description: "Invent a name for the third-place finisher at “{#headline}”. Enter just the name.",
      },
      {
        id: bronzePerformance.promptId,
        context: [judgingCriterion, bronzeName],
        description: "As the third-place finisher, describe how you tried to meet the judging criterion and what happened. Give the broadcasters a concrete moment they can call back to.",
      },
      {
        id: bronzeResult.promptId,
        context: [judgingCriterion, bronzeName, bronzePerformance],
        description: "As the broadcaster, explain how the judges scored the moment the third-place finisher described. Point out what someone would need to do to beat that result.",
      },
    ],
  },
  {
    id: "awards-second-place-v3",
    name: "Second Place on Replay",
    tag: "segment",
    topic: awardsShowTopic,
    lines: [
      { speaker: "Cohost", content: "In second place, {!awards-silver-name-v3}. What did you try?" },
      { speaker: "silver", content: "[As the second-place finisher.]\n{!awards-silver-performance}" },
      { speaker: "commentator", content: "Let's take a look at the replay. {!awards-silver-result}" },
    ],
    prompts: [
      {
        id: silverName.promptId,
        description: "Invent a name for the second-place finisher at “{#headline}”. Enter just the name.",
      },
      {
        id: silverPerformance.promptId,
        context: [judgingCriterion, bronzeResult, silverName],
        description: "As the second-place finisher, describe what you did differently from the third-place finisher on the same challenge.",
      },
      {
        id: silverResult.promptId,
        context: [judgingCriterion, bronzeResult, silverName, silverPerformance],
        description: "Describe one visible detail from the runner-up's replay that explains how they beat third place and what still kept them from a perfect result.",
      },
    ],
  },
  {
    id: "awards-first-place-v3",
    name: "What Won First Place",
    tag: "segment",
    topic: awardsShowTopic,
    lines: [
      { speaker: "Host", content: "And in first place, {!awards-gold-name-v3}." },
      { speaker: "analyst", content: "Here's the moment that decided it. {!awards-gold-performance}" },
      { speaker: "Cohost", content: "The microphone is yours." },
      { speaker: "gold", content: "[As the winner.]\n{!awards-gold-speech-v3}" },
    ],
    prompts: [
      {
        id: goldName.promptId,
        description: "Invent a name for the winner at “{#headline}”. Enter just the name.",
      },
      {
        id: goldPerformance.promptId,
        context: [judgingCriterion, silverResult, goldName, { ...bronzeResult, earlier: true }],
        description: "As the analyst, describe how the winner handled the same challenge. Explain what they did that the runner-up couldn't and tie it to the judging criterion.",
      },
      {
        id: goldSpeech.promptId,
        context: [judgingCriterion, goldName, goldPerformance],
        description: "Give a short acceptance speech in the winner's voice. Bring back a specific detail from the winning moment and thank someone or something that helped make it happen.",
      },
    ],
  },
  {
    id: "awards-closing-v3",
    name: "Good Night from the Awards Show",
    tag: "closing",
    topic: awardsShowTopic,
    lines: [
      { speaker: "Cohost", content: "{!awards-final-call}" },
      { speaker: "Host", content: "Thanks for joining us. Good night from Telimpromptu News." },
    ],
    prompts: [{
      id: "awards-final-call",
      context: [judgingCriterion, goldPerformance, goldSpeech, { ...bronzeResult, earlier: true }, { ...silverResult, earlier: true }],
      description: "Give the broadcast a closing line about what decided the result tonight. Bring back one detail from earlier in the show that has a new meaning after the winner's speech.",
    }],
  },
];

export function castAwardsShow(script: Segment[], roles: string[]): Segment[] {
  const finalists = podiumRoles.filter(role => roles.includes(role));
  const podiumCast = finalists.length ? finalists : ["host"];
  const understudies = new Map([
    ...podiumRoles.map((role, index) => [role, podiumCast[index % podiumCast.length]] as const),
    ...broadcasterRoles.map(role => [role, "cohost"] as const),
  ]);
  const castRole = (role: string) => roles.includes(role.toLowerCase()) ? role : understudies.get(role.toLowerCase()) ?? role;
  const castText = (content: string) => content.replace(/\{@([\w-]+?)(-lastname)?\}/g,
    (_, role, suffix = "") => `{@${castRole(role)}${suffix}}`);

  return script.map(segment => ({
    ...segment,
    lines: segment.lines.map(({ speaker, content }) => ({ speaker: castRole(speaker), content: castText(content) })),
    prompts: segment.prompts.map(prompt => ({ ...prompt, description: castText(prompt.description ?? "") })),
  }));
}
