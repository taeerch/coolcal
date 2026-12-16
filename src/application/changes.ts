/**
 * ChangeBus (ARCHITECTURE §4.5, DL-29): use cases announce what changed, after their transaction commits.
 * Screens re-run their queries when a topic they read is announced.
 */
export const ALL_TOPICS = ['settings', 'body', 'plan', 'diary', 'food', 'water', 'workout', 'coffee'] as const;
export type ChangeTopic = (typeof ALL_TOPICS)[number];

type Listener = (topics: ReadonlySet<ChangeTopic>) => void;

export class ChangeBus {
  private readonly listeners = new Set<{ topics: ReadonlySet<ChangeTopic>; fn: Listener }>();

  /** @returns a function that stops listening */
  subscribe(topics: readonly ChangeTopic[], fn: Listener): () => void {
    const entry = { topics: new Set(topics), fn };
    this.listeners.add(entry);
    return () => this.listeners.delete(entry);
  }

  publish(topics: readonly ChangeTopic[]): void {
    const changed = new Set(topics);
    for (const l of [...this.listeners]) {
      if ([...changed].some((t) => l.topics.has(t))) l.fn(changed);
    }
  }
}
