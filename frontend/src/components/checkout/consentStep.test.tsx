// The consent step (25 Dec): the buy buttons are always active; the EU withdrawal tick is asked after the click, in a
// small dialog, and payment only continues with the express tick.
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { useState } from 'react';
import { ConsentStep } from './ConsentStep';

function Host({ onContinue, onClose = vi.fn(), onChange }: { onContinue: () => void; onClose?: () => void; onChange?: (v: boolean) => void }) {
  const [checked, setChecked] = useState(false);
  return (
    <MemoryRouter>
      <ConsentStep open id="consent-x" summary="Trip pass for this trip, €4.99" checked={checked} onChange={(v) => { setChecked(v); onChange?.(v); }} onContinue={onContinue} onClose={onClose} />
    </MemoryRouter>
  );
}

describe('ConsentStep', () => {
  it('shows the same sentence with an unticked box and the Terms link; "Continue to payment" is off until the tick', () => {
    const go = vi.fn();
    const ticked = vi.fn();
    render(<Host onContinue={go} onChange={ticked} />);
    const dialog = screen.getByRole('dialog', { name: 'One step before payment' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText('Trip pass for this trip, €4.99')).toBeInTheDocument();
    expect(screen.getByText('If something does not work, email hello@roamgem.com and we put it right.')).toBeInTheDocument(); // the promise of the Terms, at the moment of paying
    const box = screen.getByRole('checkbox', { name: /I want Plus or the Trip pass to start right away, and I know that my 14-day right of withdrawal then ends\./ });
    expect(box).not.toBeChecked();
    expect(screen.getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms');
    const next = screen.getByRole('button', { name: 'Continue to payment' }) as HTMLButtonElement;
    expect(next.disabled).toBe(true);
    fireEvent.click(next);
    expect(go).not.toHaveBeenCalled();
    fireEvent.click(box);
    expect(ticked).toHaveBeenCalledWith(true);
    expect(next.disabled).toBe(false);
    fireEvent.click(next);
    expect(go).toHaveBeenCalledTimes(1);
  });

  it('closes with Esc, the cross and "Not now", and keeps the focus inside', () => {
    const close = vi.fn();
    render(<Host onContinue={vi.fn()} onClose={close} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(close).toHaveBeenCalledTimes(3);
    const dialog = screen.getByRole('dialog');
    expect(dialog.contains(document.activeElement)).toBe(true);
    const x = screen.getByRole('button', { name: 'Close' });
    const last = screen.getByRole('button', { name: 'Not now' });
    last.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(x);
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);
  });

  it('renders nothing while closed', () => {
    render(<MemoryRouter><ConsentStep open={false} id="c" checked={false} onChange={vi.fn()} onContinue={vi.fn()} onClose={vi.fn()} /></MemoryRouter>);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
