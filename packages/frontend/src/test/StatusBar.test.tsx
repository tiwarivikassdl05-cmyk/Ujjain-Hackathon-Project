import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import api from '../api/axios_client';
import { StatusBar } from '../components/layout/StatusBar';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('StatusBar', () => {
  it('shows Backend OFFLINE and DB Unknown when /health fails (never fake Active)', async () => {
    vi.spyOn(api, 'get').mockRejectedValueOnce(new Error('Down'));
    render(<StatusBar />);
    await waitFor(() => {
      expect(screen.getByText(/Backend: OFFLINE/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/DB: Unknown/i)).toBeInTheDocument();
    expect(screen.getByText(/MQTT: Not reported by \/health/i)).toBeInTheDocument();
  });

  it('shows Backend ONLINE and DB Connected when /health succeeds', async () => {
    vi.spyOn(api, 'get').mockResolvedValueOnce({ data: { status: 'healthy', db: 'ok' } });
    render(<StatusBar />);
    await waitFor(() => {
      expect(screen.getByText(/Backend: ONLINE/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/DB: Connected/i)).toBeInTheDocument();
  });
});
