import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import '@/i18n';

const post = vi.fn().mockResolvedValue({ data: { reported: true } });
vi.mock('@/lib/apiClient', () => ({ apiClient: { post: (...a: unknown[]) => post(...a) } }));
const { ReportPhoto } = await import('./ReportPhoto');

describe('report a photo', () => {
  it('needs a reason, then sends it with the note and thanks the reporter', async () => {
    render(<ReportPhoto postId="p1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Report' }));
    const send = screen.getByRole('button', { name: 'Send report' }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    fireEvent.click(screen.getByLabelText('Shows me or someone else without permission'));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'my face' } });
    fireEvent.click(send);
    await screen.findByText(/looks at every report/);
    expect(post).toHaveBeenCalledWith('/community/posts/p1/report', { reason: 'private', note: 'my face' });
  });
});
