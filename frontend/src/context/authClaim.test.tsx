import { act, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const order: string[] = [];
const authApi = vi.hoisted(() => ({
  login: vi.fn(async () => ({ data: { token: 'tok', user: { id: 'u1', email: 'a@b.co', name: 'A' } } })),
  signup: vi.fn(async () => ({ data: { token: 'tok', user: { id: 'u1', email: 'a@b.co', name: 'A' } } })),
  me: vi.fn(async () => ({ data: null })),
}));
vi.mock('@/lib/api', () => ({ authApi }));
vi.mock('@/lib/apiClient', async (orig) => { const m = await orig<typeof import('@/lib/apiClient')>(); return { ...m, apiClient: { ...m.apiClient, patch: vi.fn(async () => ({})) } }; });
vi.mock('@/lib/tripEdits', () => ({ claimHeldTrips: vi.fn(async () => { order.push('claim'); }) }));
import { AuthProvider, useAuth } from './AuthContext';

describe('signing up or in claims the trips this browser planned (launch review, 16 Dec)', () => {
  it('claims them with the new token before the sign-in finishes', async () => {
    let auth!: ReturnType<typeof useAuth>;
    function Grab() { auth = useAuth(); return null; }
    render(<AuthProvider><Grab /></AuthProvider>);
    await act(async () => { await auth.signup('a@b.co', 'password1', 'A'); order.push('signed up'); });
    await act(async () => { await auth.login('a@b.co', 'password1'); order.push('logged in'); });
    expect(order).toEqual(['claim', 'signed up', 'claim', 'logged in']);
  });
});
