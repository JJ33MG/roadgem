import { currentLang } from '@/i18n';
import axios from 'axios';
import { attributionHeader } from './attribution';
import { isInternal } from './internal';
import { currentArm } from './offer';
import { readConsent } from './consent';
import { metaCookieHeader } from './pixel';

const backendUrl = import.meta.env.VITE_BACKEND_URL;
const apiVersion = import.meta.env.VITE_API_VERSION;
const baseURL =
  backendUrl && apiVersion ? `${backendUrl}/${apiVersion}` : import.meta.env.VITE_API_BASE_URL;

export { baseURL };

export const apiClient = axios.create({
  baseURL,
  headers: {
    'Content-Type': 'application/json',
  },
});

const TOKEN_STORAGE_KEY = 'roadgem_token';

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  // The server answers in the traveller's language and writes trips in it.
  config.headers['x-lang'] = currentLang();
  // Where this visitor came from (first and latest source), so sign-ups, trips and purchases can be counted per
  // channel (17 Dec). Only same-site API calls; never sent to anyone else.
  const src = attributionHeader();
  if (src) config.headers['x-rg-src'] = src;
  // Our own scripts' browser (opened once with ?rg_internal=1, 22 Dec): its trips are kept out of the numbers.
  if (isInternal()) config.headers['x-rg-internal'] = '1';
  // The discount popup's A/B arm (24 Dec), once given: the funnel's checkout steps are counted per arm.
  const arm = currentArm();
  if (arm) config.headers['x-rg-arm'] = arm;
  // Only after a yes to marketing cookies: the server may then tell Meta about a trip, an account or a payment
  // (Conversions API, 22 Dec), with Meta's own cookies so it is matched to the same visitor. Without a yes: nothing.
  if (readConsent()?.marketing) {
    config.headers['x-rg-consent'] = '1';
    const fb = metaCookieHeader();
    if (fb) config.headers['x-rg-fb'] = fb;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
    return Promise.reject(error);
  },
);

export function setAuthToken(token: string | null) {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

/** What to show when a call fails: the server's own sentence (already in the traveller's language), else the fallback. Never "Request failed with status code …". */
export function apiErrorText(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    const msg = (err.response?.data as { error?: unknown } | undefined)?.error;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return fallback;
}
