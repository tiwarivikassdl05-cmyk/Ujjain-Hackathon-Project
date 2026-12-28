import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { LandingPage } from '../pages/LandingPage';

describe('LandingPage', () => {
  it('renders problem, solution, animated architecture diagram, and Open Dashboard link', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );
    expect(screen.getByText(/The Mining Safety Problem/i)).toBeInTheDocument();
    expect(screen.getByText(/Our Prototype Solution/i)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Animated system architecture/i })).toBeInTheDocument();
    const cta = screen.getByRole('link', { name: /Open Dashboard/i });
    expect(cta).toHaveAttribute('href', '/');
  });

  it('states prototype limits honestly without claiming braking or proven hardware', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );
    expect(screen.getAllByText(/Tabletop Prototype/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Prototype Scope & Known Limits/i)).toBeInTheDocument();
    expect(screen.getByText(/remain untested/i)).toBeInTheDocument();
    expect(screen.getByText('SAFE')).toBeInTheDocument();
    expect(screen.getByText('CAUTION')).toBeInTheDocument();
    expect(screen.getByText('DANGER')).toBeInTheDocument();
    expect(screen.getByText('NO DATA')).toBeInTheDocument();
  });
});
