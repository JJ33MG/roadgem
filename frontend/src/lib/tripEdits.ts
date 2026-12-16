import i18n from '@/i18n';
import axios from 'axios';
import { apiClient } from './apiClient';
import type { GeneratedTrip } from '@/types';

export type TripEdit =
  | { type: 'night'; day: number; stopIndex: number }
  | { type: 'hideGem'; placeId: string }
  | { type: 'showGem'; placeId: string }
  | { type: 'restDay'; afterDay: number }
  | { type: 'route' };

const storeKey = (tripId: string) => `routify.edit.${tripId}`;

/** The key handed out when this browser planned the trip; it lets the planner change it later. */
export function saveEditKey(tripId: string, key: string): void {
  try {
    localStorage.setItem(storeKey(tripId), key);
  } catch {
    // private mode: changes are then only possible right away
  }
}

export function editKeyFor(tripId: string): string | null {
  try {
    return localStorage.getItem(storeKey(tripId));
  } catch {
    return null;
  }
}

export async function sendEdit(tripId: string, edit: TripEdit): Promise<GeneratedTrip> {
  const key = editKeyFor(tripId);
  try {
    const res = await apiClient.patch<GeneratedTrip>(`/trips/${tripId}/plan`, { edit }, { headers: key ? { 'x-edit-key': key } : {} });
    return res.data;
  } catch (err) {
    const msg = axios.isAxiosError(err) ? (err.response?.data as { error?: string } | undefined)?.error : null;
    throw new Error(msg || i18n.t('errors.saveChange'));
  }
}

/** Write the days that failed (or were cut short) again. */
export async function retryDays(tripId: string): Promise<void> {
  const key = editKeyFor(tripId);
  try {
    await apiClient.post(`/trips/${tripId}/days/retry`, {}, { headers: key ? { 'x-edit-key': key } : {} });
  } catch (err) {
    const msg = axios.isAxiosError(err) ? (err.response?.data as { error?: string } | undefined)?.error : null;
    throw new Error(msg || i18n.t('errors.restart'));
  }
}

/** Every trip this browser planned, with its edit key. */
export function heldEditKeys(): { tripId: string; key: string }[] {
  const out: { tripId: string; key: string }[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const name = localStorage.key(i);
      if (!name?.startsWith('routify.edit.')) continue;
      const key = localStorage.getItem(name);
      if (key) out.push({ tripId: name.slice('routify.edit.'.length), key });
    }
  } catch {
    // storage blocked: nothing to claim
  }
  return out;
}

/**
 * After signing up or in (launch review, 16 Dec): the trips this browser planned without an account join it.
 * The server checks the edit key and only moves trips without an owner. Never throws: signing in must not fail on it.
 */
export async function claimHeldTrips(): Promise<void> {
  await Promise.all(
    heldEditKeys().slice(0, 20).map(({ tripId, key }) =>
      apiClient.post(`/trips/${encodeURIComponent(tripId)}/claim`, {}, { headers: { 'x-edit-key': key } }).catch(() => undefined),
    ),
  );
}
