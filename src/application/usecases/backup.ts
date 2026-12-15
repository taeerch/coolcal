/**
 * Backup, restore and delete-all use cases (DAT-1, DAT-2, DAT-4, DAT-5, ADR 0008, threats T7 and T18).
 * Restore is: open (decrypt + validate, nothing written) → the user confirms the summary → replace everything.
 */
import {
  backupDue,
  backupFileName,
  buildBackup,
  parseBackup,
  type BackupDocument,
  type BackupProblem,
  type BackupSummary,
} from '../../domain/backup/backup';
import { passphraseStrength, readBackupFile } from '../../domain/backup/envelope';
import { toInstant, type Instant } from '../../domain/shared/instant';
import { err, ok, type Result } from '../../domain/shared/result';
import { ALL_TOPICS, type ChangeBus } from '../changes';
import type { BackupCrypto, Clock, DataStore, FileSharing, UnitOfWork } from '../ports';

export interface BackupDeps {
  readonly uow: UnitOfWork;
  readonly data: DataStore;
  readonly crypto: BackupCrypto;
  readonly files: FileSharing;
  readonly clock: Clock;
  readonly bus: ChangeBus;
  readonly appVersion: string;
}

export interface BackupFile {
  readonly name: string;
  readonly text: string;
  readonly exportedAt: Instant;
  readonly encrypted: boolean;
}

export interface BackupStatus {
  readonly lastBackupAt?: Instant;
  readonly due: boolean;
}

export type OpenProblem = BackupProblem | 'needsPassphrase' | 'wrongPassphraseOrDamaged';

export interface OpenedBackup {
  readonly doc: BackupDocument;
  readonly summary: BackupSummary;
  readonly encrypted: boolean;
}

export function backupUseCases({ uow, data, crypto, files, clock, bus, appVersion }: BackupDeps) {
  return {
    async status(): Promise<BackupStatus> {
      return uow.read(async (r) => {
        const [settings, profile] = await Promise.all([r.settings.get(), r.profile.get()]);
        if (!settings) return { due: false };
        const due = backupDue(settings.lastBackupAt, profile?.createdAt, clock.now(), settings.backupReminderDays);
        return { due, ...(settings.lastBackupAt && { lastBackupAt: settings.lastBackupAt }) };
      });
    },

    /**
     * Builds the backup file; `passphrase` null means unencrypted (the screen warns first, ADR 0008).
     * Nothing is saved yet: `save` hands it to the user.
     */
    async create(passphrase: string | null): Promise<Result<BackupFile, 'passphraseTooShort'>> {
      if (passphrase !== null && passphraseStrength(passphrase) === 'tooShort') return err('passphraseTooShort');
      const exportedAt = toInstant(clock.now());
      const doc = buildBackup(await data.dumpAll(), exportedAt, appVersion);
      const json = JSON.stringify(doc);
      const text =
        passphrase === null ? json : JSON.stringify(await crypto.encrypt(new TextEncoder().encode(json), passphrase));
      return ok({
        name: backupFileName(exportedAt, passphrase !== null),
        text,
        exportedAt,
        encrypted: passphrase !== null,
      });
    },

    /** Opens the share sheet; once the file has left the app, the reminder starts counting again (DAT-5). */
    async save(file: BackupFile): Promise<'shared' | 'downloaded' | 'cancelled'> {
      const outcome = await files.save(file);
      if (outcome === 'cancelled') return outcome;
      await uow.write(async (r) => {
        const settings = await r.settings.get();
        if (settings)
          await r.settings.put({ ...settings, lastBackupAt: file.exportedAt, updatedAt: toInstant(clock.now()) });
      });
      bus.publish(['settings']);
      return outcome;
    },

    /** Reads and checks a backup file without writing anything, so the user can confirm what it holds (T18). */
    async open(text: string, passphrase?: string): Promise<Result<OpenedBackup, OpenProblem>> {
      const file = readBackupFile(text);
      if (!file.ok) return file.error === 'invalid' ? err('invalid') : err(file.error);
      if (file.value.kind === 'plain') {
        const parsed = parseBackup(file.value.text);
        return parsed.ok ? ok({ ...parsed.value, encrypted: false }) : parsed;
      }
      if (passphrase === undefined) return err('needsPassphrase');
      const plain = await crypto.decrypt(file.value.envelope, passphrase);
      if (!plain.ok) return plain;
      let json: string;
      try {
        json = new TextDecoder('utf-8', { fatal: true }).decode(plain.value);
      } catch {
        return err('invalid');
      }
      const parsed = parseBackup(json);
      return parsed.ok ? ok({ ...parsed.value, encrypted: true }) : parsed;
    },

    /** Replaces all data with the backup's, in one transaction: on any failure the old data stays (T7). */
    async restore(doc: BackupDocument): Promise<void> {
      await data.replaceAll(doc.stores);
      bus.publish(ALL_TOPICS);
    },

    /** Deletes everything on this device (DAT-4). The app returns to onboarding. */
    async deleteAll(): Promise<void> {
      await data.clearAll();
      bus.publish(ALL_TOPICS);
    },
  };
}

export type BackupUseCases = ReturnType<typeof backupUseCases>;
