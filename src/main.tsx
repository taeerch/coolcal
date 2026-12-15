/** Composition root: the only module that wires adapters into ports (ADR 0006). */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ChangeBus } from './application/changes';
import { backupUseCases } from './application/usecases/backup';
import { profileUseCases } from './application/usecases/profile';
import { CoolcalDb } from './adapters/persistence/dexie/db';
import { dexieUnitOfWork } from './adapters/persistence/dexie/unitOfWork';
import { dexieDataStore } from './adapters/persistence/dexie/dataStore';
import { webCryptoBackup } from './adapters/crypto/webCryptoBackup';
import {
  browserFileSharing,
  browserStoragePersistence,
  cryptoIdGenerator,
  systemClock,
} from './adapters/platform/platform';
import { Root } from './ui/app/Root';
import './ui/app/app.css';

const bus = new ChangeBus();
const db = new CoolcalDb();
const uow = dexieUnitOfWork(db);
const services = {
  bus,
  profile: profileUseCases({
    uow,
    clock: systemClock,
    ids: cryptoIdGenerator(systemClock),
    storage: browserStoragePersistence(),
    bus,
  }),
  backup: backupUseCases({
    uow,
    data: dexieDataStore(db),
    crypto: webCryptoBackup(),
    files: browserFileSharing(),
    clock: systemClock,
    bus,
    appVersion: __APP_VERSION__,
  }),
};

const root = document.getElementById('root');
if (!root) throw new Error('#root element missing');

createRoot(root).render(
  <StrictMode>
    <Root services={services} />
  </StrictMode>,
);
