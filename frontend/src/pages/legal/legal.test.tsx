import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { PrivacyPage } from './PrivacyPage';
import { TermsPage } from './TermsPage';
import { Footer } from '@/components/nav/Footer';
import { NotFoundPage } from '../NotFoundPage';

const wrap = (el: JSX.Element) => render(<MemoryRouter>{el}</MemoryRouter>);

describe('legal pages', () => {
  it('privacy says what is collected, who processes it, the rights and the storage used', () => {
    wrap(<PrivacyPage />);
    for (const h of ['What we collect', 'Who processes it', 'How long we keep it', 'Your rights', 'Cookies and storage']) {
      expect(screen.getByRole('heading', { level: 2, name: h })).toBeInTheDocument();
    }
    expect(document.title).toBe('Privacy | RoamGem');
  });

  it('privacy names the Meta Pixel as consent-only and points to the self-service rights (30 Nov)', () => {
    wrap(<PrivacyPage />);
    expect(screen.getAllByText(/Meta Pixel/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/TikTok Pixel/).length).toBeGreaterThan(2); // collected, who processes it, cookies
    // "Send me this trip" (24 Dec): the address kept only with the follow-up box ticked, and who sends the mail.
    expect(screen.getByText(/two short emails about that trip/)).toBeInTheDocument();
    expect(screen.getByText(/Resend: sends RoamGem's emails/)).toBeInTheDocument();
    expect(screen.getByText(/TikTok Technology Limited/)).toBeInTheDocument();
    expect(screen.getAllByText(/only after you say yes/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Download my data/)).toBeInTheDocument();
  });

  it('privacy says how we learn where visitors come from, kept first-party and not shared (17 Dec)', () => {
    wrap(<PrivacyPage />);
    expect(screen.getByText(/How you found RoamGem/)).toHaveTextContent(/is not shared/);
    expect(screen.getByText(/remembers where you first came from/)).toHaveTextContent(/without any identifier/);
  });

  it('privacy lists gem ratings and that others never see who rated (12 Dec)', () => {
    wrap(<PrivacyPage />);
    expect(screen.getByText(/Gem ratings you give after a visit/)).toHaveTextContent(/never who wrote them/);
  });

  it('privacy says the activity book is sold through Stripe and the children\'s names are never saved (15 Dec)', () => {
    wrap(<PrivacyPage />);
    expect(screen.getByText(/activity book was bought/)).toHaveTextContent(/only printed in the PDF: we do not save them/);
    expect(screen.getByText(/Stripe: payments for/)).toHaveTextContent(/activity book/);
  });

  it('terms list the activity book as a one-off purchase for one trip, free with Plus (15 Dec)', () => {
    wrap(<TermsPage />);
    expect(screen.getByText(/The activity book for the kids/)).toHaveTextContent(/one-off payment/);
    expect(screen.getByText(/The activity book for the kids/)).toHaveTextContent(/free with Plus/);
  });

  it('terms explain estimates, partner links, Plus and the Trip pass', () => {
    wrap(<TermsPage />);
    for (const h of ['Estimates, not promises', 'Partner links', 'Plus and the Trip pass', 'Community photos and gems']) {
      expect(screen.getByRole('heading', { level: 2, name: h })).toBeInTheDocument();
    }
    expect(document.title).toBe('Terms | RoamGem');
  });

  it('terms cover the AI plan, your account, stopping Plus, gift vouchers and reporting (30 Nov)', () => {
    wrap(<TermsPage />);
    for (const h of ['Plans written with AI', 'Your account']) {
      expect(screen.getByRole('heading', { level: 2, name: h })).toBeInTheDocument();
    }
    expect(screen.getByText(/Stop Plus/)).toBeInTheDocument();
    expect(screen.getByText(/gift voucher/i)).toBeInTheDocument();
    expect(screen.getByText(/Report/)).toBeInTheDocument();
  });

  it('the footer links to both', () => {
    wrap(<Footer />);
    expect(screen.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy');
    expect(screen.getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms');
  });

  it('the 404 page uses the current design and a title', () => {
    const { container } = wrap(<NotFoundPage />);
    expect(container.innerHTML).not.toMatch(/mercury|starlight/);
    expect(document.title).toBe('Page not found | RoamGem');
  });
});
