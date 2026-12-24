import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AdLandingPage } from './AdLandingPage';

function Where() {
  const l = useLocation();
  return <p data-testid="at">{l.pathname + l.search}</p>;
}
const go = (url: string) => render(
  <MemoryRouter initialEntries={[url]}>
    <Routes>
      <Route path="/go/:slug" element={<AdLandingPage />} />
      <Route path="*" element={<Where />} />
    </Routes>
  </MemoryRouter>,
);

describe('/go/<slug> (24 Dec)', () => {
  it('opens the ready trip of the ad, with from_ad and the utm parameters kept', () => {
    go('/go/story-lagos?utm_source=instagram&utm_medium=paid&utm_content=story-lagos');
    expect(screen.getByTestId('at').textContent).toBe('/trips/cmxz19fiz0072b39sa82qn7yb?utm_source=instagram&utm_medium=paid&utm_content=story-lagos&from_ad=story-lagos');
  });
  it('an unknown slug lands on the planner, parameters kept', () => {
    go('/go/unknown?utm_source=youtube');
    expect(screen.getByTestId('at').textContent).toBe('/plan?utm_source=youtube');
  });
});
