// Live check 22 Dec: /api/photos/place/<id> answered 404 and the trip page showed a broken image.
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StayPhotoPlaceholder, TripPhoto } from './TripPhoto';

describe('TripPhoto', () => {
  it('shows the photo and its credit while it loads fine', () => {
    render(<TripPhoto src="/api/photos/place/P1" alt="Gem" credit={<span>Photo: Anna</span>} />);
    expect(screen.getByRole('img', { name: 'Gem' })).toHaveAttribute('src', expect.stringContaining('/api/photos/place/P1'));
    expect(screen.getByText('Photo: Anna')).toBeInTheDocument();
  });
  it('a photo that fails to load disappears with its credit (no broken image)', () => {
    render(<TripPhoto src="/api/photos/place/Gone" alt="Gem" credit={<span>Photo: Anna</span>} />);
    fireEvent.error(screen.getByRole('img', { name: 'Gem' }));
    expect(screen.queryByRole('img', { name: 'Gem' })).toBeNull();
    expect(screen.queryByText('Photo: Anna')).toBeNull();
  });
  it('shows the placeholder instead when one is given, also without any photo', () => {
    const { rerender } = render(<TripPhoto src="/api/photos/place/Gone" alt="Stay" placeholder={<StayPhotoPlaceholder />} />);
    fireEvent.error(screen.getByRole('img', { name: 'Stay' }));
    expect(screen.getByTestId('stay-photo-placeholder')).toBeInTheDocument();
    rerender(<TripPhoto alt="Stay" placeholder={<StayPhotoPlaceholder />} />);
    expect(screen.getByTestId('stay-photo-placeholder')).toBeInTheDocument();
  });
  it('keeps full addresses as they are', () => {
    render(<TripPhoto src="https://upload.wikimedia.org/a.jpg" alt="Gem" />);
    expect(screen.getByRole('img', { name: 'Gem' })).toHaveAttribute('src', 'https://upload.wikimedia.org/a.jpg');
  });
});
