import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import api from '../api/axios_client';
import { SafetyBanner } from '../components/SafetyBanner';
import { HazardRadar } from '../components/HazardRadar';

describe('SafetyBanner', () => {
  it('shows NO DATA when the backend is unreachable', async () => {
    vi.spyOn(api, 'get').mockRejectedValueOnce(new Error('Network down'));
    render(<SafetyBanner />);
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('NO DATA');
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
