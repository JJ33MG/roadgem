import i18n from '@/i18n';
// Gem ratings after the visit (12 Dec): recommend or not, with an optional short note. Totals are public, never names.
import axios from 'axios';
import { apiClient } from './apiClient';
import { editKeyFor } from './tripEdits';

export type MyRating = { recommend: boolean; note: string; noteStatus: 'none' | 'pending' | 'public' | 'rejected' | string };
export type GemRatings = {
  count: number;
  /** Shown from 3 ratings on; null before that. */
  recommendPct: number | null;
  /** Checked notes, newest first (no names). */
  notes: { id: string; text: string; recommend: boolean }[];
  mine: MyRating | null;
  /** The server would accept a rating now: your own trip, and the gem's day has come (or you checked in there). */
  canRate: boolean;
};

const keyHeader = (tripId?: string): Record<string, string> => {
  const key = tripId ? editKeyFor(tripId) : null;
  return key ? { 'x-edit-key': key } : {};
};

function reason(err: unknown, fallback: string): Error {
  const msg = axios.isAxiosError(err) ? (err.response?.data as { error?: unknown } | undefined)?.error : null;
  return new Error(typeof msg === 'string' && msg ? msg : i18n.t(fallback));
}

export async function getGemRatings(placeIds: string[], tripId?: string): Promise<Record<string, GemRatings>> {
  if (!placeIds.length) return {};
  const params = { placeIds: placeIds.join(','), ...(tripId ? { tripId } : {}) };
  return (await apiClient.get('/community/gem-ratings', { params, headers: keyHeader(tripId) })).data;
}

export async function rateGem(tripId: string, placeId: string, body: { recommend: boolean; note: string }): Promise<{ mine: MyRating }> {
  try {
    return (await apiClient.put(`/community/gem-ratings/${encodeURIComponent(placeId)}`, { tripId, ...body }, { headers: keyHeader(tripId) })).data;
  } catch (err) {
    throw reason(err, 'rating.failed');
  }
}

export async function removeGemRating(placeId: string): Promise<void> {
  try {
    await apiClient.delete(`/community/gem-ratings/${encodeURIComponent(placeId)}`);
  } catch (err) {
    throw reason(err, 'rating.failed');
  }
}
