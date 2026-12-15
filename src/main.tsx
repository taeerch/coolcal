/** Composition root: the only module that wires adapters into ports (ADR 0006). */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ChangeBus } from './application/changes';
import { profileUseCases } from './application/usecases/profile';
import { CoolcalDb } from './adapters/persistence/dexie/db';
import { dexieUnitOfWork } from './adapters/persistence/dexie/unitOfWork';
import { browserStoragePersistence, cryptoIdGenerator, systemClock } from './adapters/platform/platform';
import { Root } from './ui/app/Root';
import './ui/app/app.css';

const bus = new ChangeBus();
const services = {
  bus,
  profile: profileUseCases({
    uow: dexieUnitOfWork(new CoolcalDb()),
    clock: systemClock,
    ids: cryptoIdGenerator(systemClock),
    storage: browserStoragePersistence(),
    bus,
  }),
};

const root = document.getElementById('root');
if (!root) throw new Error('#root element missing');

createRoot(root).render(
  <StrictMode>
    <Root services={services} />
  </StrictMode>,
);
