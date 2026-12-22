import { useEffect, useState, type ReactNode } from 'react';

/** Where a photo path from our server is fetched ("/api/photos/…" is on the backend; full URLs stay as they are). */
export const photoSrc = (path: string) => (/^https?:\/\//.test(path) ? path : `${import.meta.env.VITE_BACKEND_URL ?? ''}${path}`);

/** A gem's or stay's photo that never shows as a broken image (live check 22 Dec: /api/photos/place/<id> answered 404).
 * When the photo is missing or fails to load, `placeholder` is shown instead (nothing when none is given), and the
 * photo's credit (`credit`) goes with it. */
export function TripPhoto({ src, alt, className, width, height, placeholder = null, credit = null }: {
  src?: string;
  alt: string;
  className?: string;
  width?: number;
  height?: number;
  placeholder?: ReactNode;
  credit?: ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (!src || failed) return <>{placeholder}</>;
  return (
    <>
      <img src={photoSrc(src)} alt={alt} loading="lazy" width={width} height={height} className={className} onError={() => setFailed(true)} />
      {credit}
    </>
  );
}

/** What a stay shows without a photo: a quiet tile the size of the photo, never an empty slot (live check 22 Dec). */
export function StayPhotoPlaceholder({ className = '' }: { className?: string }) {
  return (
    <div aria-hidden="true" data-testid="stay-photo-placeholder" className={`grid place-items-center rounded-[12px] border border-rule bg-paper-2 text-muted ${className}`}>
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 20h20M4 20V9l8-5 8 5v11M9 20v-6h6v6" />
      </svg>
    </div>
  );
}
