import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { rateGem, removeGemRating, type GemRatings, type MyRating } from '@/lib/ratings';
import { ReportNote } from '@/components/community/ReportPhoto';
import { formatNumber } from '@/i18n/format';

const NOTE_MAX = 280;

function Thumb({ down = false }: { down?: boolean }) {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={down ? { transform: 'rotate(180deg)' } : undefined}>
      <path d="M7 10v11H3V10z" />
      <path d="M7 10l4-8a2.5 2.5 0 0 1 3 2.5V9h5.5a2 2 0 0 1 2 2.3l-1.4 8A2 2 0 0 1 18.1 21H7" />
    </svg>
  );
}

/** What travellers who went say (12 Dec): the share that recommends it, from 3 ratings on, and checked notes. Never names. */
export function GemVerdict({ ratings }: { ratings?: GemRatings }) {
  const { t } = useTranslation();
  if (!ratings || ratings.recommendPct === null) return null;
  return (
    <div className="gem-verdict grid gap-6">
      <span className="inline-flex items-center gap-8 text-[16px] text-ink" style={{ fontWeight: 600 }}>
        <Thumb />
        {t('rating.summary', { count: formatNumber(ratings.count) as unknown as number, pct: ratings.recommendPct })}
      </span>
      {ratings.notes.length > 0 && (
        <ul className="grid gap-6 p-0" style={{ listStyle: 'none' }} aria-label={t('rating.notesLabel')}>
          {ratings.notes.map((n) => (
            <li key={n.id} className="gem-verdict-note text-[15px] text-muted">
              <span>“{n.text}”</span> <ReportNote ratingId={n.id} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

type Props = {
  tripId: string;
  gem: { placeId: string; name: string };
  ratings?: GemRatings;
  onSaved?: (placeId: string, mine: MyRating | null) => void;
};

/** "Been there? Rate it": on your own trip, once the gem's day has come or you checked in there. */
export function GemRating({ tripId, gem, ratings, onSaved }: Props) {
  const { t } = useTranslation();
  const mine = ratings?.mine ?? null;
  const [editing, setEditing] = useState(false);
  const [choice, setChoice] = useState<boolean | null>(mine?.recommend ?? null);
  const [note, setNote] = useState(mine?.note ?? '');
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [error, setError] = useState('');
  const [current, setCurrent] = useState<MyRating | null>(mine);
  const [noteWaits, setNoteWaits] = useState(false);
  // The page reloads the totals after a save or a check-in: follow its idea of my rating.
  useEffect(() => setCurrent(mine), [mine?.recommend, mine?.note, mine?.noteStatus]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ratings?.canRate && !current) return null;
  const open = !current || editing;

  async function save() {
    if (choice === null) return;
    setState('saving');
    try {
      const r = await rateGem(tripId, gem.placeId, { recommend: choice, note: note.trim() });
      setCurrent(r.mine);
      setNoteWaits(r.mine.noteStatus === 'pending');
      setEditing(false);
      setState('saved');
      onSaved?.(gem.placeId, r.mine);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('rating.failed'));
      setState('error');
    }
  }

  async function remove() {
    setState('saving');
    try {
      await removeGemRating(gem.placeId);
      setCurrent(null);
      setEditing(false);
      setChoice(null);
      setNote('');
      setState('idle');
      onSaved?.(gem.placeId, null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('rating.failed'));
      setState('error');
    }
  }

  const shown = current;
  return (
    <div className="gem-rate mt-8" role="group" aria-label={t('rating.groupLabel', { name: gem.name })}>
      {open ? (
        <div className="grid gap-8">
          <span className="text-[17px] text-ink" style={{ fontWeight: 600 }}>{t('rating.beenThere')}</span>
          <div className="flex flex-wrap gap-8">
            {([true, false] as const).map((up) => (
              <button
                key={String(up)}
                type="button"
                aria-pressed={choice === up}
                onClick={() => setChoice(up)}
                className={`gem-rate-thumb ${choice === up ? 'is-on' : ''}`}
              >
                <Thumb down={!up} />
                {t(up ? 'rating.recommend' : 'rating.notWorth')}
              </button>
            ))}
          </div>
          <label className="grid gap-4 text-[15px] text-muted">
            {t('rating.noteLabel')}
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={NOTE_MAX}
              rows={2}
              placeholder={t('rating.notePlaceholder')}
              className="rounded-btn border border-rule bg-paper p-8 text-[16px] text-ink"
            />
          </label>
          <span className="text-[14px] text-muted">{t('rating.noNames')}</span>
          <div className="flex flex-wrap items-center gap-12">
            <button type="button" className="btn-primary" disabled={choice === null || state === 'saving'} onClick={() => void save()}>
              {state === 'saving' ? t('rating.saving') : t('rating.save')}
            </button>
            {editing && current && (
              <button type="button" className="min-h-[48px] text-[16px] text-muted underline" disabled={state === 'saving'} onClick={() => void remove()}>
                {t('rating.remove')}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-12">
          <span className="inline-flex items-center gap-8 text-[16px] text-ink" style={{ fontWeight: 500 }}>
            <Thumb down={!shown?.recommend} />
            {t(shown?.recommend ? 'rating.mineUp' : 'rating.mineDown')}
          </span>
          <button
            type="button"
            className="min-h-[44px] text-[16px] text-ink underline"
            onClick={() => { setChoice(shown?.recommend ?? null); setNote(shown?.note ?? ''); setEditing(true); setState('idle'); }}
          >
            {t('rating.change')}
          </button>
        </div>
      )}
      {state === 'saved' && (
        <p className="mt-4 text-[15px] text-accent" role="status">
          <span className="block">{t('rating.thanks')}</span>
          {noteWaits && <span className="block text-muted">{t('rating.notePending')}</span>}
        </p>
      )}
      {state === 'error' && <p role="alert" className="mt-4 text-[15px] text-error">{error}</p>}
    </div>
  );
}
