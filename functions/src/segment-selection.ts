import { currentSegments, segmentTags } from "./segments";
import { Segment } from "./types";
import { awardsShowSegments, awardsShowTopic } from "./awards-show";

export const getRandomElement = <T>(items: T[]): T =>
  items[Math.floor(Math.random() * items.length)];

export const weatherGuestRoles = ["meteorologist", "stormchaser"];

export function prioritizeWeatherGuests(topic: string, guests: string[]) {
  if (topic.toLowerCase() !== "weather") return guests;
  // Give small broadcasts a weather guest before filling the remaining seats.
  return [
    ...guests.filter(role => weatherGuestRoles.includes(role)),
    ...guests.filter(role => !weatherGuestRoles.includes(role)),
  ];
}

export function segmentHasTopic(segment: Segment, topic: string) {
  const normalizedTopic = topic.toLowerCase();
  return segment.topic.toLowerCase() === normalizedTopic || (segment.topic === "any" && normalizedTopic !== awardsShowTopic);
}

export function getSegmentRoles(segment: Segment) {
  return new Set(segment.lines.map(({ speaker }) => speaker.toLowerCase())
    .filter(role => role !== "mother-child"));
}

export function segmentContainsOnlyTheseRoles(segment: Segment, roles: string[]) {
  return [...getSegmentRoles(segment)].every(role => roles.includes(role));
}

export function getEligibleSegments(topic: string, roles: string[]) {
  return currentSegments.filter(segment =>
    segmentHasTopic(segment, topic) && segmentContainsOnlyTheseRoles(segment, roles),
  );
}

function canIncludeSegment(segment: Segment, rolesCovered: ReadonlySet<string>) {
  return !(rolesCovered.has("mother") && getSegmentRoles(segment).has("mother"));
}

export function getClosingChoices(closings: Segment[], includedStories: Segment[]) {
  const storyRoles = new Set(includedStories.flatMap(story => [...getSegmentRoles(story)]));
  return closings.filter(closing => {
    const requiredStoryId = closing.continuity?.requiredStoryId;
    return requiredStoryId
      ? includedStories.some(({ id }) => id === requiredStoryId)
      : canIncludeSegment(closing, storyRoles);
  });
}

function isUncoveredGuest(role: string, rolesCovered: ReadonlySet<string>) {
  return role !== "host" && role !== "cohost" && !rolesCovered.has(role);
}

export function getStoryChoices(stories: Segment[], rolesCovered: ReadonlySet<string>, role?: string) {
  return stories.filter(segment =>
    canIncludeSegment(segment, rolesCovered) &&
    [...getSegmentRoles(segment)].some(speaker =>
      isUncoveredGuest(speaker, rolesCovered) && (role === undefined || speaker === role),
    ),
  );
}

export function selectSegments(topic: string, roles: string[]) {
  if (topic.toLowerCase() === awardsShowTopic) return awardsShowSegments;

  const eligible = getEligibleSegments(topic, roles);
  const intro = getRandomElement(eligible.filter(segment => segment.tag === segmentTags.introduction));
  const stories = eligible.filter(segment => segment.tag === segmentTags.segment);
  const storiesById = new Map(stories.map(story => [story.id, story]));
  const closingChoices = eligible.filter(segment => segment.tag === segmentTags.closing).flatMap(closing => {
    const requiredStoryId = closing.continuity?.requiredStoryId;
    const requiredStory = requiredStoryId ? storiesById.get(requiredStoryId) : undefined;
    return requiredStoryId && !requiredStory ? [] : [{ closing, requiredStory }];
  });
  const { closing, requiredStory } = getRandomElement(closingChoices);
  const selected = requiredStory ? [intro, requiredStory] : [intro];
  const rolesCovered = getSegmentRoles(requiredStory ?? closing);

  for (const role of roles) {
    if (!isUncoveredGuest(role, rolesCovered)) continue;
    const choices = getStoryChoices(stories, rolesCovered, role);
    if (!choices.length) continue;

    const story = getRandomElement(choices);
    selected.push(story);
    getSegmentRoles(story).forEach(speaker => rolesCovered.add(speaker));
  }

  return [...selected, closing];
}

export function linkStoryUpdates(segments: Segment[]) {
  const guestUpdates: { label: string; promptId: string }[] = [];
  return segments.map(segment => {
    const { followUpId, updateId } = segment.continuity ?? {};
    const latest = guestUpdates[guestUpdates.length - 1];
    const earlier = guestUpdates.slice(0, -1);
    if (updateId) guestUpdates.push({ label: segment.name, promptId: updateId });
    if (!followUpId || !latest) return segment;

    return {
      ...segment,
      prompts: segment.prompts.map(prompt => prompt.id === followUpId
        ? { ...prompt, context: [
          ...(prompt.context ?? []),
          { ...latest, label: "Latest update" },
          ...earlier.map(update => ({ ...update, earlier: true as const })),
        ] }
        : prompt),
    };
  });
}
