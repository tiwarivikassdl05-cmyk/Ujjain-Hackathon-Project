import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import api from '../api/axios_client';
import { SafetyBanner } from '../components/SafetyBanner';
import { HazardRadar } from '../components/HazardRadar';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('SafetyBanner', () => {
  it('shows NO DATA in grey when the backend is unreachable', async () => {
    vi.spyOn(api, 'get').mockRejectedValueOnce(new Error('Network down'));
    render(<SafetyBanner />);
    await waitFor(() => {
      const status = screen.getByRole('status');
      expect(status).toHaveTextContent('NO DATA');
      expect(status.className).toContain('bg-[#6B7280]');
      expect(status.className).not.toContain('mg-danger-pulse');
    });
  });

  it('shows SAFE in green with no danger pulse', async () => {
    vi.spyOn(api, 'get').mockResolvedValueOnce({ data: { risk_state: 'SAFE', reasons: [] } });
    render(<SafetyBanner />);
    await waitFor(() => {
      const status = screen.getByRole('status');
      expect(status).toHaveTextContent('SAFE');
      expect(status.className).toContain('bg-[#15803D]');
      expect(status.className).not.toContain('mg-danger-pulse');
    });
  });

  it('shows CAUTION in amber with dark text and reasons', async () => {
    vi.spyOn(api, 'get').mockResolvedValueOnce({
      data: { risk_state: 'CAUTION', reasons: ['LOW_VISIBILITY'] },
    });
    render(<SafetyBanner />);
    await waitFor(() => {
      const status = screen.getByRole('status');
      expect(status).toHaveTextContent('CAUTION');
      expect(status).toHaveTextContent('LOW_VISIBILITY');
      expect(status.className).toContain('bg-[#F59E0B]');
      expect(status.className).toContain('text-[#14202A]');
    });
  });

  it('shows DANGER in red with calm pulse', async () => {
    vi.spyOn(api, 'get').mockResolvedValueOnce({
      data: { risk_state: 'DANGER', reasons: ['OBSTACLE_VERY_CLOSE'] },
    });
    render(<SafetyBanner />);
    await waitFor(() => {
      const status = screen.getByRole('status');
      expect(status).toHaveTextContent('DANGER');
      expect(status).toHaveTextContent('OBSTACLE_VERY_CLOSE');
      expect(status.className).toContain('bg-[#DC2626]');
      expect(status.className).toContain('mg-danger-pulse');
    });
  });
});

describe('HazardRadar', () => {
  it('shows NO DATA when cvData is null', () => {
    render(<HazardRadar cvData={null} />);
    expect(screen.getByText('NO DATA')).toBeInTheDocument();
  });

  it('shows NO DATA when isStale is true', () => {
    render(
      <HazardRadar
        cvData={{
          device_id: 'device001',
          timestamp_ms: Date.now(),
          sequence_no: 1,
          pipeline_status: 'LIVE',
          visibility_score: 0.9,
          visibility_state: 'CLEAR',
          risk_state: 'SAFE',
          reason_codes: [],
          objects: [],
        }}
        isStale={true}
      />
    );
    expect(screen.getByText('NO DATA')).toBeInTheDocument();
  });
});
