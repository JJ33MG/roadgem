import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PhotoAttribution } from '@/types';

const known = new Map<string, Promise<PhotoAttribution | null>>();

/** Who took a photo our server serves (Google's authorAttributions, or a Commons author and licence). */
function creditOf(src: string): Promise<PhotoAttribution | null> {
  let p = known.get(src);
  if (!p) {
    p = fetch(`${import.meta.env.VITE_BACKEND_URL ?? ''}/api/photos/credit?src=${encodeURIComponent(src)}`)
      // 204: the server knows no credit for this photo (no body to read).
      .then((r) => (r.ok && r.status !== 204 ? (r.json() as Promise<PhotoAttribution>) : null))
      .catch(() => null);
    // A failed answer is not kept (project rule): the next page view asks again.
    p.then((c) => { if (!c) known.delete(src); });
    known.set(src, p);
  }
  return p;
}

const https = (url?: string) => (url && /^https:\/\//.test(url) ? url : undefined);

type Props = { src?: string; by?: PhotoAttribution; source?: string; className?: string };

/** The credit line under a photo (9 Dec QA): author (linked to their profile), licence and source (linked to the
 * file page). Text only: what the server sends is never read as HTML. */
export function PhotoCredit({ src, by, source, className = '' }: Props) {
  const { t } = useTranslation();
  const [asked, setAsked] = useState<PhotoAttribution | null>(null);
  const ask = !by && !!src?.startsWith('/api/photos/');
  useEffect(() => {
    setAsked(null);
    if (!ask || !src) return;
    let live = true;
    void creditOf(src).then((c) => { if (live) setAsked(c); });
    return () => { live = false; };
  }, [ask, src]);

  const credit = by ?? asked;
  if (!credit?.author && !credit?.licence) {
    return source ? <span className={`text-[13px] text-muted ${className}`}>{t('trip.photoBy', { credit: source })}</span> : null;
  }
  const rest = [credit.licence, source].filter(Boolean).join(', ');
  const page = https(credit.pageUrl);
  const profile = https(credit.authorUrl);
  return (
    <span className={`text-[13px] text-muted ${className}`}>
      {/* "Photo: " in the traveller's language ({{credit}} ends the line in every language). */}
      {t('trip.photoBy', { credit: '' })}
      {credit.author && (profile ? <a href={profile} target="_blank" rel="noopener noreferrer nofollow" className="text-muted underline">{credit.author}</a> : credit.author)}
      {credit.author && rest ? ', ' : ''}
      {rest && (page ? <a href={page} target="_blank" rel="noopener noreferrer nofollow" className="text-muted underline">{rest}</a> : rest)}
    </span>
  );
}
