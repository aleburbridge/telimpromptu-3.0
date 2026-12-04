import { currentSegments, segmentTags } from "./segments";
import { Segment } from "./types";

export const getRandomElement = <T>(items: T[]): T =>
  items[Math.floor(Math.random() * items.length)];

export function segmentHasTopic(segment: Segment, topic: string) {
  return segment.topic === "any" || segment.topic.toLowerCase() === topic.toLowerCase();
}

function getSegmentRoles(segment: Segment) {
  return new Set(segment.lines.map(({ speaker }) => speaker.toLowerCase())
    .filter(role => role !== "mother-child"));
}

export function segmentContainsOnlyTheseRoles(segment: Segment, roles: string[]) {
  return [...getSegmentRoles(segment)].every(role => roles.includes(role));
}

export function selectSegments(topic: string, roles: string[]) {
  const eligible = currentSegments.filter(segment =>
    segmentHasTopic(segment, topic) && segmentContainsOnlyTheseRoles(segment, roles),
  );
  const intro = getRandomElement(eligible.filter(segment => segment.tag === segmentTags.introduction));
  const closing = getRandomElement(eligible.filter(segment => segment.tag === segmentTags.closing));
  const stories = eligible.filter(segment => segment.tag === segmentTags.segment);
  const selected = [intro];
  const rolesCovered = getSegmentRoles(closing);

  for (const role of roles) {
    if (rolesCovered.has(role) || role === "host" || role === "cohost") continue;

    const choices = stories.filter(segment => {
      const speakers = getSegmentRoles(segment);
      return speakers.has(role) && !(rolesCovered.has("mother") && speakers.has("mother"));
    });
    if (!choices.length) continue;

    const story = getRandomElement(choices);
    selected.push(story);
    getSegmentRoles(story).forEach(speaker => rolesCovered.add(speaker));
  }

  return [...selected, closing];
}
