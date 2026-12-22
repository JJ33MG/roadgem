import i18n from '@/i18n';
import { useState } from 'react';
import axios from 'axios';
import { apiClient } from '@/lib/apiClient';
import { saveEditKey } from '@/lib/tripEdits';
import type { GeneratedTrip, TripSearchParams } from '@/types';
import { metaEventId, pixelEvent } from '@/lib/pixel';

const TIMEOUT_MS = 90_000;

interface UseTripGenerationResult {
  trip: GeneratedTrip | null;
  isLoading: boolean;
  error: string | null;
  limitReached: boolean;
  generateTrip: (params: TripSearchParams) => Promise<GeneratedTrip | null>;
  dismissLimit: () => void;
}

export function useTripGeneration(): UseTripGenerationResult {
  const [trip, setTrip] = useState<GeneratedTrip | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [limitReached, setLimitReached] = useState(false);

  async function generateTrip(params: TripSearchParams): Promise<GeneratedTrip | null> {
    setIsLoading(true);
    setError(null);
    setLimitReached(false);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort('timeout'), TIMEOUT_MS);

    try {
      const res = await apiClient.post<GeneratedTrip>('/trips/generate', params, {
        signal: controller.signal,
      });
      if (res.data.editKey) saveEditKey(res.data.tripId, res.data.editKey);
      setTrip(res.data);
      pixelEvent('Lead', undefined, res.data.tripId ? metaEventId.lead(res.data.tripId) : undefined); // a trip planned (only with marketing consent; same id as the server's event)
      return res.data;
    } catch (err) {
      // Timeout — AbortController fired
      if (
        err instanceof DOMException && err.name === 'AbortError' ||
        (axios.isAxiosError(err) && err.code === 'ERR_CANCELED') ||
        (err instanceof Error && err.message === 'timeout')
      ) {
        setError(
          i18n.t('planner.slow'),
        );
        return null;
      }

      if (axios.isAxiosError(err)) {
        if (err.response?.data?.code === 'TRIP_LIMIT_REACHED') {
          setLimitReached(true);
          setError(err.response.data.error);
          return null;
        }

        if (err.response?.status && err.response.status >= 500) {
          setError(i18n.t('planner.serverError'));
          return null;
        }

        // Network error (no response received)
        if (!err.response) {
          setError(i18n.t('planner.offline'));
          return null;
        }

        const message = (err.response.data as { error?: unknown } | undefined)?.error;
        setError(typeof message === 'string' && message ? message : i18n.t('planner.failed'));
        return null;
      }

      setError(err instanceof Error ? err.message : i18n.t('planner.failed'));
      return null;
    } finally {
      clearTimeout(timeoutId);
      setIsLoading(false);
    }
  }

  function dismissLimit() {
    setLimitReached(false);
  }

  return { trip, isLoading, error, limitReached, generateTrip, dismissLimit };
}
