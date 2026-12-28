import { render, screen } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { DashboardPage } from '../pages/DashboardPage';
import { describe, it, expect, vi } from 'vitest';

describe('DashboardPage', () => {
  it('renders the Dashboard header', () => {
    render(
      <BrowserRouter>
        <DashboardPage />
      </BrowserRouter>
    );
    expect(screen.getByText('MineGuard AI')).toBeInTheDocument();
  });
});
