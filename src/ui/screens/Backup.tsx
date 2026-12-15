/**
 * Backup and data (DAT-1, DAT-2, DAT-4, DAT-5, ADR 0008, T4, T7, T18).
 * Export is two taps: prepare (encrypt), then save. Safari opens the share sheet only right after a tap (DL-61).
 * Restore never writes until the user has seen the backup's date and size and confirmed (T18).
 */
import { useCallback, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'wouter';
import type { BackupFile, OpenedBackup, OpenProblem } from '../../application/usecases/backup';
import { MAX_FILE_CHARS, passphraseStrength } from '../../domain/backup/envelope';
import { useQuery, useServices } from '../app/services';
import { TextField } from '../components/fields';
import { useI18n } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/messages';

function useDateTime() {
  const { locale } = useI18n();
  return (iso: string) =>
    new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
}

export function Backup() {
  const { t } = useI18n();
  const focusExport = () => {
    const field = document.getElementById(PASSPHRASE_ID);
    field?.scrollIntoView({ block: 'center' });
    field?.focus();
  };
  return (
    <section className="screen form">
      <Link href="/settings" className="back">
        {t('action.back')}
      </Link>
      <h1>{t('backup.title')}</h1>
      <ExportSection />
      <RestoreSection onBackupFirst={focusExport} />
      <DeleteSection />
    </section>
  );
}

const PASSPHRASE_ID = 'backup-passphrase';

function ExportSection() {
  const { t } = useI18n();
  const { backup } = useServices();
  const dateTime = useDateTime();
  const status = useQuery(
    ['settings'],
    useCallback(() => backup.status(), [backup]),
  );
  const [passphrase, setPassphrase] = useState('');
  const [again, setAgain] = useState('');
  const [plain, setPlain] = useState(false);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<BackupFile>();
  const [message, setMessage] = useState<string>();
  const [showErrors, setShowErrors] = useState(false);

  const strength = passphraseStrength(passphrase);
  const mismatch = again !== passphrase;
  const passphraseError = showErrors && strength === 'tooShort' ? t('backup.strength.tooShort') : undefined;
  const againError = showErrors && mismatch ? t('backup.mismatch') : undefined;

  async function prepare(e: FormEvent) {
    e.preventDefault();
    setMessage(undefined);
    if (!plain && (strength === 'tooShort' || mismatch)) return setShowErrors(true);
    setBusy(true);
    try {
      const r = await backup.create(plain ? null : passphrase);
      if (r.ok) setFile(r.value);
      else setShowErrors(true);
    } catch {
      setMessage(t('error.generic'));
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!file) return;
    try {
      const outcome = await backup.save(file);
      setMessage(outcome === 'cancelled' ? t('backup.notSaved') : t('backup.saved'));
      if (outcome !== 'cancelled') {
        setFile(undefined);
        setPassphrase('');
        setAgain('');
        setShowErrors(false);
      }
    } catch {
      setMessage(t('error.generic'));
    }
  }

  // Any change to the inputs makes a prepared file stale.
  const edit = (set: (v: string) => void) => (v: string) => {
    set(v);
    setFile(undefined);
  };

  return (
    <form className="panel" onSubmit={(e) => void prepare(e)} noValidate>
      <h2>{t('backup.exportTitle')}</h2>
      {status.status === 'ready' && (
        <p role="status">
          {status.data.lastBackupAt
            ? t('backup.last', { date: dateTime(status.data.lastBackupAt) })
            : t('backup.never')}
        </p>
      )}
      <p className="hint">{t('backup.explain')}</p>
      {!plain && (
        <>
          <TextField
            label={t('backup.passphrase')}
            type="password"
            autoComplete="new-password"
            value={passphrase}
            onChange={edit(setPassphrase)}
            error={passphraseError}
            id={PASSPHRASE_ID}
          >
            {passphrase && !passphraseError && <p className="hint">{t(`backup.strength.${strength}`)}</p>}
          </TextField>
          <TextField
            label={t('backup.passphraseConfirm')}
            type="password"
            autoComplete="new-password"
            value={again}
            onChange={edit(setAgain)}
            error={againError}
          />
          <p className="hint">{t('backup.passphraseNote')}</p>
        </>
      )}
      <label className="check">
        <input
          type="checkbox"
          checked={plain}
          onChange={(e) => {
            setPlain(e.target.checked);
            setFile(undefined);
          }}
        />
        <span>{t('backup.unencrypted')}</span>
      </label>
      {plain && (
        <p className="warning" role="note">
          {t('backup.unencryptedWarning')}
        </p>
      )}
      {!file && (
        <button type="submit" className="primary" disabled={busy} aria-busy={busy}>
          {busy ? t('backup.preparing') : t('backup.prepare')}
        </button>
      )}
      {file && (
        <>
          <p role="status">{t('backup.ready', { name: file.name })}</p>
          <button type="button" className="primary" onClick={() => void save()}>
            {t('backup.save')}
          </button>
        </>
      )}
      {message && <p role="status">{message}</p>}
    </form>
  );
}

function RestoreSection({ onBackupFirst }: { onBackupFirst: () => void }) {
  const { t } = useI18n();
  const { backup } = useServices();
  const [, navigate] = useLocation();
  const dateTime = useDateTime();
  const [text, setText] = useState<string>();
  const [needsPassphrase, setNeedsPassphrase] = useState(false);
  const [passphrase, setPassphrase] = useState('');
  const [opened, setOpened] = useState<OpenedBackup>();
  const [problem, setProblem] = useState<OpenProblem | 'failed'>();
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const clear = () => {
    setText(undefined);
    setNeedsPassphrase(false);
    setPassphrase('');
    setOpened(undefined);
    setProblem(undefined);
  };
  const cancel = () => {
    clear();
    if (fileInput.current) fileInput.current.value = '';
  };

  async function open(content: string, pass?: string) {
    setBusy(true);
    setProblem(undefined);
    try {
      const r = await backup.open(content, pass);
      if (r.ok) return setOpened(r.value);
      if (r.error === 'needsPassphrase') return setNeedsPassphrase(true);
      setProblem(r.error);
    } catch {
      setProblem('invalid');
    } finally {
      setBusy(false);
    }
  }

  async function pick(file: File | undefined) {
    clear();
    if (!file) return;
    if (file.size > MAX_FILE_CHARS) return setProblem('tooLarge');
    const content = await file.text();
    setText(content);
    await open(content);
  }

  async function restore() {
    if (!opened) return;
    setBusy(true);
    try {
      await backup.restore(opened.doc);
      navigate('/');
    } catch {
      setProblem('failed');
      setBusy(false);
    }
  }

  const total = opened ? Object.values(opened.summary.counts).reduce((a, b) => a + (b ?? 0), 0) : 0;

  return (
    <div className="panel">
      <h2>{t('restore.title')}</h2>
      <p className="hint">{t('restore.explain')}</p>
      <div className="field">
        <label htmlFor="restore-file">{t('restore.choose')}</label>
        <input
          id="restore-file"
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          onChange={(e) => void pick(e.target.files?.[0])}
        />
      </div>
      {needsPassphrase && !opened && text !== undefined && (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            void open(text, passphrase);
          }}
        >
          <TextField
            label={t('restore.passphrase')}
            type="password"
            autoComplete="current-password"
            value={passphrase}
            onChange={setPassphrase}
          />
          <button type="submit" className="secondary" disabled={busy || !passphrase} aria-busy={busy}>
            {busy ? t('restore.opening') : t('restore.open')}
          </button>
        </form>
      )}
      {problem && (
        <p className="field-error" role="alert">
          {t(`restore.problem.${problem}` as MessageKey)}
        </p>
      )}
      {opened && (
        <div
          className="confirm"
          role="alertdialog"
          aria-labelledby="restore-summary"
          aria-describedby="restore-warning"
        >
          <p id="restore-summary">
            <strong>
              {t('restore.summary', { date: dateTime(opened.summary.exportedAt), version: opened.summary.appVersion })}
            </strong>
            <br />
            {t('restore.records', { count: total })}
          </p>
          <p id="restore-warning" className="warning">
            {t('restore.warning')}
          </p>
          <button type="button" className="secondary" onClick={onBackupFirst}>
            {t('restore.backupFirst')}
          </button>
          <div className="actions">
            <button type="button" className="danger" disabled={busy} onClick={() => void restore()}>
              {t('restore.confirm')}
            </button>
            <button type="button" className="secondary" onClick={cancel}>
              {t('action.cancel')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function DeleteSection() {
  const { t } = useI18n();
  const { backup } = useServices();
  const [, navigate] = useLocation();
  const [confirming, setConfirming] = useState(false);
  const [failed, setFailed] = useState(false);

  async function deleteAll() {
    try {
      await backup.deleteAll();
      // The app now shows onboarding; afterwards it should open on Today, not on this screen.
      navigate('/');
    } catch {
      setFailed(true);
    }
  }

  return (
    <div className="panel">
      <h2>{t('delete.title')}</h2>
      <p className="hint">{t('delete.explain')}</p>
      {!confirming && (
        <button type="button" className="danger" onClick={() => setConfirming(true)}>
          {t('delete.start')}
        </button>
      )}
      {confirming && (
        <div className="confirm" role="alertdialog" aria-labelledby="delete-confirm">
          <p id="delete-confirm" className="warning">
            {t('delete.confirmText')}
          </p>
          <div className="actions">
            <button type="button" className="danger" onClick={() => void deleteAll()}>
              {t('delete.confirm')}
            </button>
            <button type="button" className="secondary" autoFocus onClick={() => setConfirming(false)}>
              {t('action.cancel')}
            </button>
          </div>
        </div>
      )}
      {failed && (
        <p className="field-error" role="alert">
          {t('error.generic')}
        </p>
      )}
    </div>
  );
}
