import { render, screen, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import api from '../api/axios_client';
import { DeviceDetailPage } from '../pages/DeviceDetailPage';

afterEach(() => {
  vi.restoreAllMocks();
});

function renderAt(deviceId = 'device001') {
  return render(
    <MemoryRouter initialEntries={[`/devices/${deviceId}`]}>
      <Routes>
        <Route path="/devices/:deviceId" element={<DeviceDetailPage />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('DeviceDetailPage', () => {
  it('shows loading state initially', () => {
    vi.spyOn(api, 'get').mockImplementation(() => new Promise(() => {}));
    renderAt();
    expect(screen.getByText(/Loading device telemetry/i)).toBeInTheDocument();
  });

  it('shows NO DATA error state when device fetch fails', async () => {
    vi.spyOn(api, 'get').mockRejectedValue(new Error('Not found'));
    renderAt('missing');
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/NO DATA/i);
    });
  });

  it('shows OFFLINE and NO DATA when device is offline', async () => {
    vi.spyOn(api, 'get').mockImplementation(async (url: string) => {
      if (url === '/devices/device001') {
        return { data: { device_id: 'device001', name: 'Dumper 01', location: 'Haul road A', online: false, state: 'OFFLINE' } };
      }
      if (url === '/devices/device001/cv/latest') throw new Error('404');
      return { data: { alerts: [] } };
    });
    renderAt();
    await waitFor(() => {
      expect(screen.getByText('Dumper 01')).toBeInTheDocument();
    });
    expect(screen.getByRole('status')).toHaveTextContent('NO DATA');
    expect(screen.getByRole('alert')).toHaveTextContent(/OFFLINE/i);
  });

  it('shows DANGER state, detected object, and active alert for online device', async () => {
    vi.spyOn(api, 'get').mockImplementation(async (url: string) => {
      if (url === '/devices/device001') {
        return { data: { device_id: 'device001', name: 'Dumper 01', location: 'Haul road A', online: true, state: 'RUNNING' } };
      }
      if (url === '/devices/device001/cv/latest') {
        return {
          data: {
            device_id: 'device001',
            timestamp_ms: Date.now(),
            sequence_no: 42,
            pipeline_status: 'LIVE',
            visibility_score: 0.75,
            visibility_state: 'CLEAR',
            risk_state: 'DANGER',
            reason_codes: ['CLOSE_PERSON'],
            objects: [{ class: 'person', confidence: 0.9, bbox: [10, 10, 200, 300], proximity: 'CLOSE' }],
          },
        };
      }
      return {
        data: {
          alerts: [{
            alert_id: 'ALT_CV_1',
            device_id: 'device001',
            severity: 'CRITICAL',
            type: 'DANGER',
            message: '[DANGER] CLOSE_PERSON',
            status: 'ACTIVE',
          }],
        },
      };
    });
    renderAt();
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('DANGER');
    });
    expect(screen.getByText('person')).toBeInTheDocument();
    expect(screen.getByText('[DANGER] CLOSE_PERSON')).toBeInTheDocument();
  });

  it('shows NO DATA when latest CV frame is stale (>3 s) even if device is online', async () => {
    vi.spyOn(api, 'get').mockImplementation(async (url: string) => {
      if (url === '/devices/device001') {
        return { data: { device_id: 'device001', name: 'Dumper 01', location: 'Haul road A', online: true, state: 'RUNNING' } };
      }
      if (url === '/devices/device001/cv/latest') {
        return {
          data: {
            device_id: 'device001',
            timestamp_ms: Date.now() - 4500, // older than STALE_S = 3.0 s
            sequence_no: 43,
            pipeline_status: 'LIVE',
            visibility_score: 0.9,
            visibility_state: 'CLEAR',
            risk_state: 'SAFE',
            reason_codes: [],
            objects: [],
          },
        };
      }
      return { data: { alerts: [] } };
    });
    renderAt();
    await waitFor(() => {
      expect(screen.getByText('Dumper 01')).toBeInTheDocument();
    });
    expect(screen.getByRole('status')).toHaveTextContent('NO DATA');
    expect(screen.getByText(/within 3\.0 s/i)).toBeInTheDocument();
  });

  it('transitions SAFE to NO DATA on a timer even when polling stops', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'Date', 'performance'] });
    try {
      const startTime = 1_700_000_000_000;
      vi.setSystemTime(startTime);
      let calls = 0;
      vi.spyOn(api, 'get').mockImplementation(async (url: string) => {
        if (url === '/devices/device001') {
          return { data: { device_id: 'device001', name: 'Dumper 01', location: 'Haul road A', online: true, state: 'RUNNING' } };
        }
        if (url === '/devices/device001/cv/latest') {
          calls += 1;
          if (calls > 1) return new Promise(() => {}); // polling hangs after frame 1
          return {
            data: {
              device_id: 'device001',
              timestamp_ms: startTime,
              sequence_no: 100,
              pipeline_status: 'LIVE',
              visibility_score: 0.9,
              visibility_state: 'CLEAR',
              risk_state: 'SAFE',
              reason_codes: [],
              objects: [],
            },
          };
        }
        return { data: { alerts: [] } };
      });
      renderAt();
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(screen.getByRole('status')).toHaveTextContent('SAFE');

      await act(async () => {
        await vi.advanceTimersByTimeAsync(3600);
      });
      expect(screen.getByRole('status')).toHaveTextContent('NO DATA');
    } finally {
      vi.useRealTimers();
    }
  });

  it('handles future clock skew safely using monotonic elapsed time', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'Date', 'performance'] });
    try {
      const startTime = 1_700_000_000_000;
      vi.setSystemTime(startTime);
      vi.spyOn(api, 'get').mockImplementation(async (url: string) => {
        if (url === '/devices/device001') {
          return { data: { device_id: 'device001', name: 'Dumper 01', location: 'Haul road A', online: true, state: 'RUNNING' } };
        }
        if (url === '/devices/device001/cv/latest') {
          return {
            data: {
              device_id: 'device001',
              timestamp_ms: startTime + 3_600_000, // +1 hour future clock skew
              sequence_no: 200,
              pipeline_status: 'LIVE',
              visibility_score: 0.9,
              visibility_state: 'CLEAR',
              risk_state: 'SAFE',
              reason_codes: [],
              objects: [],
            },
          };
        }
        return { data: { alerts: [] } };
      });
      renderAt();
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(screen.getByText(/clock skew/i)).toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent('SAFE');

      await act(async () => {
        await vi.advanceTimersByTimeAsync(3600);
      });
      expect(screen.getByRole('status')).toHaveTextContent('NO DATA');
    } finally {
      vi.useRealTimers();
    }
  });
});
