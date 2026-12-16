/**
 * How screens reach the application core: use cases and the ChangeBus, provided once by main.tsx.
 * Screens never see adapters (ADR 0006).
 */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { ChangeBus, ChangeTopic } from '../../application/changes';
import type { FileSharing } from '../../application/ports';
import type { BackupUseCases } from '../../application/usecases/backup';
import type { BodyUseCases } from '../../application/usecases/body';
import type { DiaryUseCases } from '../../application/usecases/diary';
import type { FoodUseCases } from '../../application/usecases/foods';
import type { ImportUseCases } from '../../application/usecases/import';
import type { PlanUseCases } from '../../application/usecases/plan';
import type { ProfileUseCases } from '../../application/usecases/profile';
import type { WaterUseCases } from '../../application/usecases/water';
import type { WorkoutUseCases } from '../../application/usecases/workout';
import type { CoffeeUseCases } from '../../application/usecases/coffee';

export interface AppServices {
  readonly profile: ProfileUseCases;
  readonly backup: BackupUseCases;
  readonly plans: PlanUseCases;
  readonly imports: ImportUseCases;
  readonly diary: DiaryUseCases;
  readonly foods: FoodUseCases;
  readonly water: WaterUseCases;
  readonly workout: WorkoutUseCases;
  readonly coffee: CoffeeUseCases;
  readonly body: BodyUseCases;
  /** The share sheet or a download, for the dietitian report's CSV (DAT-3) */
  readonly files: FileSharing;
  readonly bus: ChangeBus;
}

const ServicesContext = createContext<AppServices | null>(null);

export function ServicesProvider({ services, children }: { services: AppServices; children: ReactNode }) {
  return <ServicesContext.Provider value={services}>{children}</ServicesContext.Provider>;
}

export function useServices(): AppServices {
  const s = useContext(ServicesContext);
  if (!s) throw new Error('useServices must be used inside <ServicesProvider>');
  return s;
}

export type QueryState<T> =
  { readonly status: 'loading' } | { readonly status: 'ready'; readonly data: T } | { readonly status: 'error' };

/**
 * Runs `query` now and again whenever one of `topics` changes (ARCHITECTURE §4.5).
 * `query` must be stable (wrap it in useCallback) or it re-runs on every render.
 */
export function useQuery<T>(topics: readonly ChangeTopic[], query: () => Promise<T>): QueryState<T> {
  const { bus } = useServices();
  const [state, setState] = useState<QueryState<T>>({ status: 'loading' });
  const topicKey = topics.join(',');

  const run = useCallback(() => {
    let current = true;
    query().then(
      (data) => current && setState({ status: 'ready', data }),
      () => current && setState({ status: 'error' }),
    );
    return () => {
      current = false;
    };
  }, [query]);

  useEffect(() => {
    let cancel = run();
    const off = bus.subscribe(topicKey.split(',') as ChangeTopic[], () => {
      cancel();
      cancel = run();
    });
    return () => {
      cancel();
      off();
    };
  }, [bus, run, topicKey]);

  return state;
}
