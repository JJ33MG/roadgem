import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MapWhenNear } from './MapWhenNear';

describe('the map waits until it is near (26 Dec: 283 KB before anyone had seen a photo)', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
  const observe = () => {
    let cb: (e: { isIntersecting: boolean }[]) => void = () => undefined;
    vi.stubGlobal('IntersectionObserver', class { constructor(f: typeof cb) { cb = f; } observe() {} disconnect() {} });
    return (seen: boolean) => act(() => cb([{ isIntersecting: seen }]));
  };
  it('loads when it comes near the screen', () => {
    const near = observe();
    render(<MapWhenNear><p>map</p></MapWhenNear>);
    expect(screen.queryByText('map')).toBeNull();
    near(false);
    expect(screen.queryByText('map')).toBeNull();
    near(true);
    expect(screen.getByText('map')).toBeInTheDocument();
  });
  it('loads by itself once the page is quiet, and at once in a browser that cannot watch', () => {
    vi.useFakeTimers();
    observe();
    const { unmount } = render(<MapWhenNear><p>map</p></MapWhenNear>);
    act(() => { vi.advanceTimersByTime(3000); });
    expect(screen.getByText('map')).toBeInTheDocument();
    unmount();
    vi.unstubAllGlobals();
    render(<MapWhenNear><p>map</p></MapWhenNear>);
    expect(screen.getByText('map')).toBeInTheDocument();
  });
});
