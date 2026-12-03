import { Player, PromptObject, ScriptLine } from "./types";

export function assignPrompts(
  scriptLines: ScriptLine[],
  promptObjects: PromptObject[],
  players: Player[],
): Map<string, string[]> {
  const promptsBySpeaker = new Map<string, Set<string>>();
  for (const { speaker, content } of scriptLines) {
    const role = speaker.toLowerCase();
    const references = promptsBySpeaker.get(role) ?? new Set<string>();
    for (const [, id] of content.matchAll(/\{!([^\s{}]+)\}/g)) references.add(id);
    promptsBySpeaker.set(role, references);
  }

  const assignments = new Map<string, string[]>(players.map((player) => [player.id, []]));
  const assignedIds = new Set<string>();
  for (const promptObject of promptObjects) {
    const prompts = promptObject.subPrompts ?? [promptObject];
    const promptIds = [...new Set(prompts.flatMap(({ id }) => id ? [id] : []))]
      .filter((id) => !assignedIds.has(id));
    if (!promptIds.length) continue;

    const eligible = players.filter(({ role }) => {
      const references = promptsBySpeaker.get(role?.toLowerCase() ?? "");
      return !promptIds.some((id) => references?.has(id));
    });
    const candidates = eligible.length ? eligible : players;
    const fewestPrompts = Math.min(...candidates.map(({ id }) => assignments.get(id)!.length));
    const leastBusy = candidates.filter(({ id }) => assignments.get(id)!.length === fewestPrompts);
    const player = leastBusy[Math.floor(Math.random() * leastBusy.length)];

    assignments.get(player.id)!.push(...promptIds);
    promptIds.forEach((id) => assignedIds.add(id));
  }
  return assignments;
}
