export const awardsShowTopic = "Awards Show";
export const broadcastTopics = ["Sports", "Politics", "Crime", "Weather", awardsShowTopic, "Other"];

export const scriptReviewTopics = Object.fromEntries([
  ["other", "General"],
  ...broadcastTopics.filter(topic => topic !== "Other").sort().map(topic => [topic.toLowerCase(), topic]),
]);
