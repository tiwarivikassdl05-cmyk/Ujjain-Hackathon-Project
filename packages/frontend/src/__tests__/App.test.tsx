import { render, screen } from '@testing-library/react';
import { describe, it, expect, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import { useAuthStore } from '../store/auth_store';

describe('App Component', () => {
  beforeEach(() => {
    useAuthStore.getState().clearToken();
  });

  it('renders without crashing', () => {
    render(
      <MemoryRouter initialEntries={['/login']}>
        <App />
      </MemoryRouter>
    );
    const brandElements = screen.getAllByText(/MineGuard AI/i);
    expect(brandElements.length).toBeGreaterThan(0);
    expect(brandElements[0]).toBeInTheDocument();
  });

  it('/login route renders LoginPage component', () => {
    render(
      <MemoryRouter initialEntries={['/login']}>
        <App />
      </MemoryRouter>
    );
    expect(screen.getByText(/Sign In to Monitoring Console/i)).toBeInTheDocument();
  });

  it('/ route redirects to /login when unauthenticated', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );
    expect(screen.getByText(/Sign In to Monitoring Console/i)).toBeInTheDocument();
  });
});
