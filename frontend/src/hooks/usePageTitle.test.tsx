import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { usePageTitle } from './usePageTitle';

const Page = ({ title }: { title?: string | null }) => { usePageTitle(title); return null; };

describe('usePageTitle', () => {
  it('leaves the server\'s title alone while a page is still loading (null), then sets its own', () => {
    document.title = 'Berlin to Tyrol: drive cost, tolls & vignettes | RoamGem';
    const { rerender } = render(<Page title={null} />);
    expect(document.title).toBe('Berlin to Tyrol: drive cost, tolls & vignettes | RoamGem');
    rerender(<Page title="Berlin to Tyrol" />);
    expect(document.title).toBe('Berlin to Tyrol | RoamGem');
  });
});
