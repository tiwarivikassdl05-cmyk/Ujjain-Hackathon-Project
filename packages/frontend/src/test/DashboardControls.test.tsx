import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { BrowserRouter } from 'react-router-dom';
import { api } from '../api/client';
import { DashboardPage } from '../pages/DashboardPage';

afterEach(() => {
  vi.restoreAllMocks();
});

function mockDashboardApis(opts: {
  safety: { risk_state: string; reasons: string[] };
  estopStatus?: number;
  resumeStatus?: number;
}) {
  vi.spyOn(api, 'get').mockImplementation(async (url: string) => {
    if (url === '/demo/state') {
      const err: any = new Error('Not Found');
      err.response = { status: 404 };
      throw err;
    }
    if (url === '/safety/state') return { data: opts.safety };
    if (url === '/devices') return { data: { devices: [{ device_id: 'device001', name: 'Dumper 01', online: true }] } };
    if (url === '/alerts') return { data: { alerts: [] } };
    if (url.includes('/cv/latest')) {
      return {
        data: {
          device_id: 'device001',
          timestamp_ms: Date.now(),
          sequence_no: 1,
          pipeline_status: 'LIVE',
          visibility_score: 0.9,
          visibility_state: 'CLEAR',
          risk_state: 'SAFE',
          reason_codes: [],
          objects: [],
        },
      };
    }
    return { data: { data: [] } };
  });

  vi.spyOn(api, 'post').mockImplementation(async (url: string) => {
    if (url.endsWith('/emergency_stop')) {
      if ((opts.estopStatus ?? 200) >= 400) {
        const err: any = new Error('Service Unavailable');
        err.response = { status: opts.estopStatus };
        throw err;
      }
      return { data: { status: 'SENT' } };
    }
    if (url.endsWith('/resume')) {
      if ((opts.resumeStatus ?? 200) >= 400) {
        const err: any = new Error('Service Unavailable');
        err.response = { status: opts.resumeStatus };
        throw err;
      }
      return { data: { status: 'SENT' } };
    }
    return { data: {} };
  });
}

describe('DashboardPage flow diagram and command errors', () => {
  it('shows camera and range links grey and stopped when stale even during DANGER', async () => {
    mockDashboardApis({
      safety: {
        risk_state: 'DANGER',
        reasons: ['EMERGENCY_STOP', 'CAMERA_NO_DATA', 'RANGE_SENSOR_NO_DATA'],
      },
    });
    render(
      <BrowserRouter>
        <DashboardPage />
      </BrowserRouter>
    );
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('DANGER');
    });
    const camLine = screen.getByTestId('cam-flow-line');
    const rangeLine = screen.getByTestId('range-flow-line');
    expect(camLine).toHaveAttribute('data-active', 'false');
    expect(camLine).toHaveAttribute('stroke', '#6b7280');
    expect(camLine.getAttribute('class') || '').not.toContain('mg-flow-dash');
    expect(rangeLine).toHaveAttribute('data-active', 'false');
    expect(rangeLine).toHaveAttribute('stroke', '#6b7280');
    expect(rangeLine.getAttribute('class') || '').not.toContain('mg-flow-dash');
    expect(screen.getByTestId('zone-danger')).toHaveAttribute('data-active', 'false');
    expect(screen.getByTestId('zone-caution')).toHaveAttribute('data-active', 'false');
    expect(screen.getByTestId('zone-clear')).toHaveAttribute('data-active', 'false');
  });

  it('highlights only the reported discrete range zone with no marker pin', async () => {
    mockDashboardApis({
      safety: { risk_state: 'CAUTION', reasons: ['OBSTACLE_AHEAD'] },
    });
    render(
      <BrowserRouter>
        <DashboardPage />
      </BrowserRouter>
    );
    await waitFor(() => {
      expect(screen.getByTestId('zone-caution')).toHaveAttribute('data-active', 'true');
    });
    expect(screen.getByTestId('zone-danger')).toHaveAttribute('data-active', 'false');
    expect(screen.getByTestId('zone-clear')).toHaveAttribute('data-active', 'false');
  });

  it('shows error (never success) when Emergency Stop and Resume return 503', async () => {
    mockDashboardApis({
      safety: { risk_state: 'CAUTION', reasons: ['CAMERA_NO_DATA'] },
      estopStatus: 503,
      resumeStatus: 503,
    });
    render(
      <BrowserRouter>
        <DashboardPage />
      </BrowserRouter>
    );
    fireEvent.click(screen.getByRole('button', { name: /Emergency Stop/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Emergency Stop failed (503)');
    });
    expect(screen.queryByText(/Emergency Stop sent/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Resume/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Resume failed (503)');
    });
    expect(screen.queryByText(/Resume sent/i)).not.toBeInTheDocument();
  });

  it('shows success feedback when Emergency Stop and Resume return 200', async () => {
    mockDashboardApis({
      safety: { risk_state: 'SAFE', reasons: [] },
      estopStatus: 200,
      resumeStatus: 200,
    });
    render(
      <BrowserRouter>
        <DashboardPage />
      </BrowserRouter>
    );
    fireEvent.click(screen.getByRole('button', { name: /Emergency Stop/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Emergency Stop sent to device001');
    });

    fireEvent.click(screen.getByRole('button', { name: /Resume/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Resume sent to device001');
    });
  });
});
