import { Segment } from "./types";

export const awardsShowTopic = "awards show";

const podiumRoles = ["bronze", "silver", "gold"];
const broadcasterRoles = ["fieldreporter", "commentator", "analyst"];
export const awardsGuestRoles = [...podiumRoles, ...broadcasterRoles];

export const awardsShowSegments: Segment[] = [
  {
    id: "awards-opening",
    name: "Live from the Awards Show",
    tag: "introduction",
    topic: awardsShowTopic,
    lines: [
      { speaker: "Host", content: "This is Telimpromptu News. We're live at {#headline}! Thanks for joining us tonight." },
      { speaker: "Cohost", content: "We're counting down from third place to first. The judges just handed me the envelopes, and one of them is warm." },
      { speaker: "Host", content: "Let's open that one before it hatches." },
    ],
    prompts: [],
  },
  {
    id: "awards-third-place",
    name: "Third Place and a Minor Setback",
    tag: "segment",
    topic: awardsShowTopic,
    lines: [
      { speaker: "Host", content: "Taking third place tonight: {!awards-bronze-name}! What did you have to overcome to get here?" },
      { speaker: "bronze", content: "[As the third-place finisher.]\n{!awards-bronze-setback}" },
      { speaker: "fieldreporter", content: "We saw that from the press seats. {!awards-bronze-comment}" },
      { speaker: "Cohost", content: "One quick thing before you go. Is that a trophy or were they asking you to hold it for a second?" },
      { speaker: "bronze", content: "It's a trophy if I get it to the parking lot." },
    ],
    prompts: [
      { id: "awards-bronze-name", description: "Invent the name of the third-place finisher at “{#headline}”. Enter just the name." },
      { id: "awards-bronze-setback", description: "What absurd setback did {!awards-bronze-name} overcome to finish third at “{#headline}”? Answer as the finisher in one sentence." },
      { id: "awards-bronze-comment", description: "The third-place finisher describes their setback: “{!awards-bronze-setback}” Write one dry observation from a broadcaster who saw it happen." },
    ],
  },
  {
    id: "awards-second-place",
    name: "Second Place Asks for a Replay",
    tag: "segment",
    topic: awardsShowTopic,
    lines: [
      { speaker: "Cohost", content: "In second place, it's {!awards-silver-name}! How close did you think you were to winning?" },
      { speaker: "silver", content: "[As the second-place finisher.]\n{!awards-silver-reaction}" },
      { speaker: "commentator", content: "We can go to the replay. [Squint at the monitor.] {!awards-silver-replay}" },
      { speaker: "Host", content: "Our producer just asked if you'd like us to delete that footage." },
      { speaker: "silver", content: "Only if you've got a better angle." },
    ],
    prompts: [
      { id: "awards-silver-name", description: "Invent the name of the second-place finisher at “{#headline}”. Enter just the name." },
      { id: "awards-silver-reaction", description: "How does {!awards-silver-name} explain narrowly missing first place at “{#headline}”? Answer as the finisher in one sentence." },
      { id: "awards-silver-replay", description: "The runner-up says “{!awards-silver-reaction}” Write one sentence describing a detail the replay reveals." },
    ],
  },
  {
    id: "awards-first-place",
    name: "First Place Takes the Mic",
    tag: "segment",
    topic: awardsShowTopic,
    lines: [
      { speaker: "Host", content: "And the winner tonight is… {!awards-gold-name}! [Applaud.]" },
      { speaker: "analyst", content: "Here's what clinched it. {!awards-gold-highlight}" },
      { speaker: "Cohost", content: "The microphone is yours. Who do you want to thank?" },
      { speaker: "gold", content: "[As the winner.]\n{!awards-gold-speech}" },
      { speaker: "Host", content: "[Listen to the walk-off music.] They're playing you off already. That's the same music they used when our parking meter expired." },
    ],
    prompts: [
      { id: "awards-gold-name", description: "Invent the winner's name for “{#headline}”. Enter just the name." },
      { id: "awards-gold-highlight", description: "What remarkable thing did {!awards-gold-name} do to win at “{#headline}”? Describe the moment in one sentence of broadcaster commentary." },
      { id: "awards-gold-speech", description: "The broadcaster says this clinched your win: “{!awards-gold-highlight}” Give a short acceptance speech thanking an unexpected person or thing." },
    ],
  },
  {
    id: "awards-closing",
    name: "Good Night from the Awards Show",
    tag: "closing",
    topic: awardsShowTopic,
    lines: [
      { speaker: "Cohost", content: "Congratulations to all three finishers. If you're headed to the after-party, look for {!awards-after-party}." },
      { speaker: "Host", content: "And if you find a warm envelope under your seat, please leave it with an usher." },
      { speaker: "Cohost", content: "Thanks for spending the evening with us. Good night from Telimpromptu News!" },
    ],
    prompts: [
      { id: "awards-after-party", description: "Give viewers an oddly specific thing to look for to find the after-party for “{#headline}”. Finish “Look for ___.” Leave off the final punctuation." },
    ],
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
