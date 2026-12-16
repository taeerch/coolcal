/** Composition root: the only module that wires adapters into ports (ADR 0006). */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ChangeBus } from './application/changes';
import { backupUseCases } from './application/usecases/backup';
import { importUseCases } from './application/usecases/import';
import { planUseCases } from './application/usecases/plan';
import { diaryUseCases } from './application/usecases/diary';
import { foodUseCases } from './application/usecases/foods';
import { bodyUseCases } from './application/usecases/body';
import { waterUseCases } from './application/usecases/water';
import { workoutUseCases } from './application/usecases/workout';
import { coffeeUseCases } from './application/usecases/coffee';
import { profileUseCases } from './application/usecases/profile';
import { CoolcalDb } from './adapters/persistence/dexie/db';
import { dexieUnitOfWork } from './adapters/persistence/dexie/unitOfWork';
import { dexieDataStore } from './adapters/persistence/dexie/dataStore';
import { webCryptoBackup } from './adapters/crypto/webCryptoBackup';
import { tesseractOcr } from './adapters/ocr/tesseractOcr';
import { fetchReferenceCatalog } from './adapters/catalog/referenceCatalog';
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
const ids = cryptoIdGenerator(systemClock);
const files = browserFileSharing();
const plans = planUseCases({ uow, clock: systemClock, ids, bus });
const services = {
  bus,
  plans,
  diary: diaryUseCases({ uow, clock: systemClock, ids, bus }),
  foods: foodUseCases({ uow, clock: systemClock, ids, bus, catalog: fetchReferenceCatalog() }),
  water: waterUseCases({ uow, clock: systemClock, ids, bus }),
  workout: workoutUseCases({ uow, clock: systemClock, ids, bus }),
  coffee: coffeeUseCases({ uow, clock: systemClock, ids, bus }),
  body: bodyUseCases({ uow, clock: systemClock, ids, bus }),
  files,
  // The OCR engine loads only when a PDF is imported (ADR 0004): it is not part of the first download.
  imports: importUseCases({ ocr: tesseractOcr(), plans, ids }),
  profile: profileUseCases({
    uow,
    clock: systemClock,
    ids,
    storage: browserStoragePersistence(),
    bus,
  }),
  backup: backupUseCases({
    uow,
    data: dexieDataStore(db),
    crypto: webCryptoBackup(),
    files,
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
