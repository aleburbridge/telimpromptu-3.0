import { roleToLastNameList } from "./role-to-lastname";
import { awardsShowSegments, awardsShowTopic } from "./awards-show";
import { getLeafPrompts, getPartsRevision, SampleEdits } from "./script-catalog";
import { reviewSampleResponses, reviewTopics } from "./script-review-samples";
import {
  getClosingChoices, getEligibleSegments, getSegmentRoles, getStoryChoices, linkStoryUpdates, prioritizeWeatherGuests,
  selectSegments,
} from "./segment-selection";
import { currentSegments, segmentTags } from "./segments";
import { Segment } from "./types";

type ReviewTopic = keyof typeof reviewTopics;

export function isReviewTopic(topic: unknown): topic is ReviewTopic {
  return typeof topic === "string" && Object.prototype.hasOwnProperty.call(reviewTopics, topic);
}

const castNames: Readonly<Record<string, string>> = {
  host: "Morgan",
  cohost: "Riley",
  fieldreporter: "Jamie",
  guestexpert: "Ellis",
  mother: "Pat",
  witness: "Avery",
  bystander: "Kit",
  expert: "Quinn",
  player: "Drew",
  coach: "Sam",
  fan: "Robin",
  analyst: "Charlie",
  referee: "Jules",
  commentator: "Jordan",
  sportscaster: "Alex",
  athlete: "Casey",
  politician: "Cameron",
  politicalcorrespondent: "Blair",
  campaignstrategist: "Sydney",
  voter: "Dakota",
  pundit: "Reese",
  advisor: "Sage",
  lobbyist: "Shawn",
  criminal: "Taylor",
  detective: "Sidney",
  criminologist: "Ari",
  prosecutor: "Dana",
  defense: "Linden",
  meteorologist: "Sky",
  stormchaser: "Lee",
  bronze: "Jo",
  silver: "Max",
  gold: "Sasha",
};

function randomizeRoles(roles: string[]) {
  const shuffled = [...roles];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
  }
  return shuffled;
}

function createRandomScript(topic: string, stories: Segment[]) {
  const anchors = ["host", "cohost"];
  if (topic === awardsShowTopic) return selectSegments(topic, anchors);

  const guestRoles = new Set(stories.flatMap(segment => [...getSegmentRoles(segment)]));
  anchors.forEach(role => guestRoles.delete(role));
  // A normal broadcast seats up to eight players, including both anchors.
  const guestCount = 1 + Math.floor(Math.random() * Math.min(6, guestRoles.size));
  const guests = prioritizeWeatherGuests(topic, randomizeRoles([...guestRoles]));
  return selectSegments(topic, [...anchors, ...guests.slice(0, guestCount)]);
}

export function createScriptReview(topic: unknown, ids?: string[], catalog = currentSegments, samples: SampleEdits = {}) {
  if (!isReviewTopic(topic)) return null;

  const sample = reviewTopics[topic];
  const isAwardsShow = topic === awardsShowTopic;
  if (isAwardsShow && ids && (ids.length !== awardsShowSegments.length ||
    !awardsShowSegments.every(({ id }, index) => ids[index] === id))) return null;
  const roles = Object.keys(castNames);
  const eligible = getEligibleSegments(topic, roles);
  const published = new Map(catalog.map(segment => [segment.id, segment]));
  const describeSegments = (segments: Segment[]) =>
    segments.map(({ id, name }) => ({ id, name: published.get(id)?.name ?? name }));
  const introductions = eligible.filter(({ tag }) => tag === segmentTags.introduction);
  const stories = eligible.filter(({ tag }) => tag === segmentTags.segment);
  const closings = eligible.filter(({ tag }) => tag === segmentTags.closing);
  const eligibleById = new Map(eligible.map(segment => [segment.id, segment]));
  const requested = ids
    ? ids.map(id => eligibleById.get(id))
    : createRandomScript(topic, stories);

  const introduction = requested[0];
  const requestedClosing = requested[requested.length - 1];
  if (introduction?.tag !== segmentTags.introduction || requestedClosing?.tag !== segmentTags.closing) return null;

  const storyOptions = [];
  const includedStories = [];
  const rolesCovered = requestedClosing.continuity?.requiredStoryId ? new Set<string>() : getSegmentRoles(requestedClosing);
  for (const story of requested.slice(1, -1)) {
    if (story?.tag !== segmentTags.segment) return null;

    // A changed earlier selection can make a later story ineligible.
    const choices = isAwardsShow ? [story] : getStoryChoices(stories, rolesCovered);
    if (!choices.includes(story)) continue;

    storyOptions.push(describeSegments(choices));
    includedStories.push(story);
    getSegmentRoles(story).forEach(role => rolesCovered.add(role));
  }
  const closingChoices = getClosingChoices(closings, includedStories);
  const closing = closingChoices.includes(requestedClosing) ? requestedClosing : closingChoices[0];
  const selected = [introduction, ...includedStories, closing];
  const templates = selected.map(segment => published.get(segment.id) ?? segment);
  const script = linkStoryUpdates(templates);

  const usedRoles = new Set(selected.flatMap(segment => [...getSegmentRoles(segment)]));
  const players = [...usedRoles].map(role => ({
    id: role,
    role,
    playerName: samples.playerNames?.[role] ?? castNames[role],
    lastName: samples.lastNames?.[role] ?? roleToLastNameList.find(entry => entry.role === role)?.lastNames[0],
  }));

  const answers: Readonly<Record<string, string>> = {
    ...reviewSampleResponses,
    ...sample.responses,
    ...samples.responses,
  };
  const responses: Record<string, string> = Object.fromEntries(script.flatMap(segment =>
    getLeafPrompts(segment).flatMap(({ id }) => id ? [[id, answers[id] ?? "Sample answer"]] : []),
  ));
  if (responses["whose-mom"] && !players.some(player => player.id === responses["whose-mom"])) {
    responses["whose-mom"] = "host";
  }

  return {
    topic,
    headline: samples.headline ?? sample.headline,
    players,
    responses,
    segments: script.map(({ id, name, lines, prompts, continuity }, index) => ({
      id, name, lines, prompts, continuity,
      partsRevision: getPartsRevision(templates[index]),
      speakers: [...new Set(selected[index].lines.map(({ speaker }) => speaker))],
    })),
    options: {
      introductions: describeSegments(introductions),
      stories: storyOptions,
      nextStory: describeSegments(getStoryChoices(stories, rolesCovered)),
      closings: describeSegments(closingChoices),
    },
  };
}
