// The Onderweg-boekje (15 Dec): a printable activity book for the kids, made from the trip on the server.
import { apiClient, baseURL } from '@/lib/apiClient';

export interface KidsBookStatus { unlocked: boolean; plus: boolean; priceCents: number; pages: number }

export const kidsBookStatus = (tripId: string) => apiClient.get<KidsBookStatus>(`/trips/${tripId}/kids-book`).then((r) => r.data);

export const kidsBookPreview = (tripId: string, lang: string, names: string[]) =>
  apiClient.post<{ pages: string[]; total: number }>(`/trips/${tripId}/kids-book/preview`, { lang, names }).then((r) => r.data);

/** Asks the server for the PDF and saves it (the names travel in the request body, never in an address). */
export async function downloadKidsBook(tripId: string, lang: string, names: string[]): Promise<void> {
  const res = await apiClient.post<Blob>(`/trips/${tripId}/kids-book/pdf`, { lang, names }, { responseType: 'blob' });
  const name = /filename="([^"]+)"/.exec(String(res.headers['content-disposition'] ?? ''))?.[1] ?? 'roamgem-activity-book.pdf';
  const url = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Stripe's payment page for the book of this trip. */
export const buyKidsBook = (tripId: string, consent: boolean) => apiClient.post<{ url: string }>('/stripe/kids-book', { tripId, consent }).then((r) => r.data.url);

/** "Emma, Lars & Mia" → three first names (at most four). */
export const splitNames = (s: string) => s.split(/[,&+/]/).map((x) => x.trim()).filter(Boolean).slice(0, 4);

/** A whole sample book (Lake Garda) to look at before buying. */
export const sampleBookUrl = (lang: string) => `${baseURL ?? '/api'}/kids-book/samples/lake-garda?lang=${lang}`;
