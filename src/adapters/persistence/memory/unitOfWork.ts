/**
 * In-memory repositories for tests (ARCHITECTURE §4.1). They behave like the Dexie adapter, including the
 * all-or-nothing rule: if a write throws, every change made inside it is rolled back.
 */
import type { MetaKey, Repositories, UnitOfWork } from '../../../application/ports';
import type { GoalChange, Settings, UserProfile } from '../../../domain/profile/profile';
import type { Measurement } from '../../../domain/body/measurement';

interface State {
  profile?: UserProfile;
  settings?: Settings;
  goals: GoalChange[];
  measurements: Measurement[];
  meta: Map<MetaKey, string>;
}

const copy = <T>(v: T): T => structuredClone(v);

export function memoryUnitOfWork(): UnitOfWork {
  let state: State = { goals: [], measurements: [], meta: new Map() };
  // Transactions run one after another, like a single IndexedDB connection with overlapping scopes.
  let queue: Promise<unknown> = Promise.resolve();

  const reposFor = (s: State, writable: boolean): Repositories => {
    const guard = () => {
      if (!writable) throw new Error('write inside a read transaction');
    };
    return {
      profile: {
        get: async () => (s.profile ? copy(s.profile) : undefined),
        put: async (p) => {
          guard();
          s.profile = copy(p);
        },
      },
      settings: {
        get: async () => (s.settings ? copy(s.settings) : undefined),
        put: async (v) => {
          guard();
          s.settings = copy(v);
        },
      },
      goals: {
        list: async () => copy([...s.goals].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))),
        add: async (g) => {
          guard();
          if (s.goals.some((x) => x.id === g.id)) throw new Error('duplicate key');
          s.goals.push(copy(g));
        },
      },
      measurements: {
        add: async (m) => {
          guard();
          if (s.measurements.some((x) => x.id === m.id)) throw new Error('duplicate key');
          s.measurements.push(copy(m));
        },
        list: async () => copy(s.measurements),
      },
      meta: {
        get: async (k) => s.meta.get(k),
        put: async (k, v) => {
          guard();
          s.meta.set(k, v);
        },
      },
    };
  };

  const run = <T>(work: (r: Repositories) => Promise<T>, writable: boolean): Promise<T> => {
    const next = queue.then(async () => {
      const draft = copy(state);
      const result = await work(reposFor(draft, writable));
      if (writable) state = draft;
      return result;
    });
    queue = next.catch(() => undefined);
    return next;
  };

  return {
    read: (work) => run(work, false),
    write: (work) => run(work, true),
  };
}
