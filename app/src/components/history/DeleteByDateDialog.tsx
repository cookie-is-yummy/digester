import { useState, type FormEvent } from 'react';
import { Dialog } from '../dialog/Dialog';
import { DialogCloseGlyph } from '../rules/glyphs';
import '../rules/buttons.css';
import '../projects/fields.css';

/** What a delete of a range would remove, in numbers only (search-loop A-054). */
export type DeleteCount = { from: string; to: string; items: number; rows: number; undated: number };
export type DeleteDone = DeleteCount & { deleted: boolean; olderCopyKept: boolean };

export type DeleteByDateDialogProps = {
  open: boolean;
  onClose: () => void;
  /** Counts what the range holds. Nothing is changed by it. */
  count: (from: string, to: string) => Promise<DeleteCount>;
  /** Deletes the range; it carries the count the person was shown, and is refused if the library changed since. */
  run: (shown: DeleteCount) => Promise<DeleteDone>;
  /** Called once it's deleted. */
  onDeleted: (done: DeleteDone) => void;
};

const FORM_ID = 'sd-delete-by-date';
const n = (k: number, one: string, many: string) => `${k.toLocaleString()} ${k === 1 ? one : many}`;

/**
 * Delete what was kept between two days (A-054). Two steps, as the amendment asks: the count first, then the
 * delete with its warning. The days are the person's own; both are included.
 */
export function DeleteByDateDialog({ open, onClose, count, run, onDeleted }: DeleteByDateDialogProps) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [shown, setShown] = useState<DeleteCount | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setFrom('');
      setTo('');
      setShown(null);
      setError(null);
    }
  }
  const ready = Boolean(from && to && from <= to);
  const current = shown && shown.from === from && shown.to === to ? shown : null;
  const said = (e: unknown) => (e instanceof Error ? e.message : 'It could not be done just now.');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    if (!current) {
      count(from, to)
        .then(setShown, (err) => setError(said(err)))
        .finally(() => setBusy(false));
      return;
    }
    run(current)
      .then(onDeleted, (err) => {
        setShown(null); // the library may have changed: count again
        setError(said(err));
      })
      .finally(() => setBusy(false));
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Delete history by date"
      width={460}
      initialFocus="#sd-delete-from"
      closeIcon={<DialogCloseGlyph />}
      footer={
        <>
          <button type="button" className="sd-rule-btn" onClick={onClose}>
            Cancel
          </button>
          {current && current.rows > 0 ? (
            <button type="submit" form={FORM_ID} className="sd-rule-btn sd-rule-btn--danger" disabled={busy}>
              {busy ? 'Deleting…' : 'Delete for good'}
            </button>
          ) : (
            <button type="submit" form={FORM_ID} className="sd-rule-btn sd-rule-btn--strong" disabled={!ready || busy || Boolean(current)}>
              {busy ? 'Counting…' : 'Count'}
            </button>
          )}
        </>
      }
    >
      <form id={FORM_ID} onSubmit={submit}>
        <label className="sd-field">
          <span className="sd-field__label">From</span>
          <input id="sd-delete-from" className="sd-field__input" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="sd-field">
          <span className="sd-field__label">To (included)</span>
          <input id="sd-delete-to" className="sd-field__input" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
        </label>
        {current && (
          <p className="sd-field__hint" data-delete-count role="status">
            {current.rows === 0
              ? 'Nothing you kept falls in those days.'
              : `${n(current.items, 'item', 'items')} would go, with ${n(current.rows, 'thing you did', 'things you did')} (a watch, a like, a save).`}
            {current.undated > 0 && ` ${n(current.undated, 'item has', 'items have')} no date and ${current.undated === 1 ? 'is' : 'are'} never touched.`}
          </p>
        )}
        {current && current.rows > 0 && (
          <p className="sd-field__hint" data-delete-warning>
            These leave your library and everything made from them: search, themes, sessions and their digests. They come back only if you send an export that
            still holds them. Without such a file they are gone for good. Answers already written in your chats keep the links they showed.
          </p>
        )}
        {error && (
          <p className="sd-field__hint" role="alert">
            {error}
          </p>
        )}
      </form>
    </Dialog>
  );
}
