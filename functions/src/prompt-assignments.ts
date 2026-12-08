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

  const dependencies = new Map<string, Set<string>>();
  for (const promptObject of promptObjects) {
    for (const { id, description, context } of promptObject.subPrompts ?? [promptObject]) {
      if (id) {
        const references = (description ?? "").matchAll(/\{!([\w-]+)\}/g);
        dependencies.set(id, new Set([
          ...[...references].map(([, reference]) => reference),
          // Older updates are optional reading and already precede the latest update.
          ...(context ?? []).filter(({ earlier }) => !earlier).map(({ promptId }) => promptId),
        ]));
      }
    }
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
    const candidates = (eligible.length ? eligible : players).map(({ id }) => {
      const assigned = assignments.get(id)!;
      // A setup can appear after the prompt that uses it.
      const selfReferences = promptIds.reduce((count, promptId) => count + assigned.filter((assignedId) =>
        dependencies.get(promptId)?.has(assignedId) || dependencies.get(assignedId)?.has(promptId),
      ).length, 0);
      return { id, selfReferences, promptCount: assigned.length };
    });
    const fewestSelfReferences = Math.min(...candidates.map(({ selfReferences }) => selfReferences));
    const preferred = candidates.filter(({ selfReferences }) => selfReferences === fewestSelfReferences);
    const fewestPrompts = Math.min(...preferred.map(({ promptCount }) => promptCount));
    const leastBusy = preferred.filter(({ promptCount }) => promptCount === fewestPrompts);
    const player = leastBusy[Math.floor(Math.random() * leastBusy.length)];

    assignments.get(player.id)!.push(...promptIds);
    promptIds.forEach((id) => assignedIds.add(id));
  }
  return assignments;
}
