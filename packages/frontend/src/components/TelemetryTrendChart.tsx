import React, { useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
  Legend,
} from 'recharts';
import { Activity, TrendingUp, TrendingDown, Minus } from 'lucide-react';

export interface TelemetryPoint {
  timestamp_ms: number;
  vibration_rms: number;
  temperature: number;
  belt_speed: number;
  motor_current: number;
}

interface TelemetryTrendChartProps {
  data: TelemetryPoint[];
  deviceId: string;
  pauseMotion?: boolean;
}

export const TelemetryTrendChart: React.FC<TelemetryTrendChartProps> = ({
  data,
  deviceId,
  pauseMotion = false,
}) => {
  const [activeTab, setActiveTab] = useState<'vib_temp' | 'speed_current'>('vib_temp');

  const latest = data.length > 0 ? data[data.length - 1] : null;
  const previous = data.length > 1 ? data[data.length - 2] : null;

  const chartData = data.slice(-25).map((d) => {
    const date = new Date(d.timestamp_ms);
    const timeStr = `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}:${date.getSeconds().toString().padStart(2, '0')}`;
    return {
      time: timeStr,
      vibration: Number(d.vibration_rms?.toFixed(3) || 0),
      temperature: Number(d.temperature?.toFixed(1) || 0),
      speed: Number(d.belt_speed?.toFixed(2) || 0),
      current: Number(d.motor_current?.toFixed(1) || 0),
    };
  });

  const getTrendIcon = (curr?: number, prev?: number) => {
    if (curr === undefined || prev === undefined) return <Minus className="w-3.5 h-3.5 text-[#4A6072]" />;
    const diff = curr - prev;
    if (Math.abs(diff) < 0.01) return <Minus className="w-3.5 h-3.5 text-[#4A6072]" />;
    return diff > 0 ? (
      <TrendingUp className="w-3.5 h-3.5 text-[#DC2626]" />
    ) : (
      <TrendingDown className="w-3.5 h-3.5 text-[#15803D]" />
    );
  };

  return (
    <div className="oc-panel overflow-hidden flex flex-col">
      {/* Header & Sliding Mode Toggle */}
      <div className="px-5 py-3.5 border-b border-[#14202A]/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#9FDCE0] flex items-center justify-center text-[#173F5F]">
            <Activity className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#14202A] leading-tight">
              Telemetry Trend
            </h3>
            <p className="text-[11px] font-mono-tabular text-[#4A6072]">
              Equipment stream · {deviceId || 'device001'}
            </p>
          </div>
        </div>

        <div className="relative inline-grid grid-cols-2 p-1 rounded-full bg-[#14202A]/8 border border-white/80 text-xs font-semibold">
          <span
            aria-hidden="true"
            className="absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-full bg-[#173F5F] shadow-sm transition-transform duration-200 ease-out"
            style={{ transform: activeTab === 'vib_temp' ? 'translateX(0%)' : 'translateX(100%)' }}
          />
          <button
            type="button"
            onClick={() => setActiveTab('vib_temp')}
            className={`relative z-10 px-3 py-1 rounded-full transition-colors ${
              activeTab === 'vib_temp' ? 'text-white' : 'text-[#4A6072] hover:text-[#14202A]'
            }`}
          >
            Vib &amp; Temp
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('speed_current')}
            className={`relative z-10 px-3 py-1 rounded-full transition-colors ${
              activeTab === 'speed_current' ? 'text-white' : 'text-[#4A6072] hover:text-[#14202A]'
            }`}
          >
            Speed &amp; Current
          </button>
        </div>
      </div>

      {/* Live Metric Cards Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-4">
        <div className="oc-subpanel p-3 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#4A6072]">
            <span>Vib RMS</span>
            {getTrendIcon(latest?.vibration_rms, previous?.vibration_rms)}
          </div>
          <div className="text-lg font-mono-tabular font-bold text-[#14202A] mt-1">
            {latest?.vibration_rms?.toFixed(2) || '--'}{' '}
            <span className="text-xs text-[#4A6072] font-normal">g</span>
          </div>
          <div className="text-[10px] font-mono-tabular text-[#4A6072] mt-0.5">Warn 1.5g · Crit 2.5g</div>
        </div>

        <div className="oc-subpanel p-3 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#4A6072]">
            <span>Bearing Temp</span>
            {getTrendIcon(latest?.temperature, previous?.temperature)}
          </div>
          <div className="text-lg font-mono-tabular font-bold text-[#173F5F] mt-1">
            {latest?.temperature?.toFixed(1) || '--'}{' '}
            <span className="text-xs text-[#4A6072] font-normal">°C</span>
          </div>
          <div className="text-[10px] font-mono-tabular text-[#4A6072] mt-0.5">Warn 65° · Crit 75°</div>
        </div>

        <div className="oc-subpanel p-3 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#4A6072]">
            <span>Belt Speed</span>
            {getTrendIcon(latest?.belt_speed, previous?.belt_speed)}
          </div>
          <div className="text-lg font-mono-tabular font-bold text-[#2A6F9A] mt-1">
            {latest?.belt_speed?.toFixed(2) || '--'}{' '}
            <span className="text-xs text-[#4A6072] font-normal">m/s</span>
          </div>
          <div className="text-[10px] font-mono-tabular text-[#4A6072] mt-0.5">Nom 2.50 · Min 0.50</div>
        </div>

        <div className="oc-subpanel p-3 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#4A6072]">
            <span>Motor Current</span>
            {getTrendIcon(latest?.motor_current, previous?.motor_current)}
          </div>
          <div className="text-lg font-mono-tabular font-bold text-[#173F5F] mt-1">
            {latest?.motor_current?.toFixed(1) || '--'}{' '}
            <span className="text-xs text-[#4A6072] font-normal">A</span>
          </div>
          <div className="text-[10px] font-mono-tabular text-[#4A6072] mt-0.5">Warn 22A · Crit 28A</div>
        </div>
      </div>

      {/* Chart Canvas */}
      <div className="px-4 pb-4 h-64 w-full">
        {chartData.length > 0 ? (
          <div className={`w-full h-full ${pauseMotion ? '' : 'oc-chart-draw'}`}>
            <ResponsiveContainer width="100%" height="100%">
              {activeTab === 'vib_temp' ? (
                <LineChart data={chartData} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(20,32,42,0.10)" />
                  <XAxis dataKey="time" stroke="#4A6072" fontSize={10} tickLine={false} />
                  <YAxis yAxisId="left" stroke="#2A6F9A" fontSize={10} domain={[0, 4.0]} tickLine={false} unit="g" />
                  <YAxis yAxisId="right" orientation="right" stroke="#173F5F" fontSize={10} domain={[20, 90]} tickLine={false} unit="°" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'rgba(255,255,255,0.95)',
                      borderColor: 'rgba(20,32,42,0.15)',
                      borderRadius: '12px',
                      fontSize: '11px',
                      color: '#14202A',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                  <ReferenceLine yAxisId="left" y={1.5} stroke="#F59E0B" strokeDasharray="3 3" />
                  <ReferenceLine yAxisId="left" y={2.5} stroke="#DC2626" strokeDasharray="3 3" />
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="vibration"
                    name="Vibration (g)"
                    stroke="#2A6F9A"
                    strokeWidth={2.5}
                    dot={{ r: 2.5 }}
                    isAnimationActive={false}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="temperature"
                    name="Temperature (°C)"
                    stroke="#173F5F"
                    strokeWidth={2.5}
                    dot={{ r: 2.5 }}
                    isAnimationActive={false}
                  />
                </LineChart>
              ) : (
                <LineChart data={chartData} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(20,32,42,0.10)" />
                  <XAxis dataKey="time" stroke="#4A6072" fontSize={10} tickLine={false} />
                  <YAxis yAxisId="left" stroke="#2A6F9A" fontSize={10} domain={[0, 5.0]} tickLine={false} unit="m/s" />
                  <YAxis yAxisId="right" orientation="right" stroke="#173F5F" fontSize={10} domain={[0, 35]} tickLine={false} unit="A" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'rgba(255,255,255,0.95)',
                      borderColor: 'rgba(20,32,42,0.15)',
                      borderRadius: '12px',
                      fontSize: '11px',
                      color: '#14202A',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                  <ReferenceLine yAxisId="right" y={22.0} stroke="#F59E0B" strokeDasharray="3 3" />
                  <ReferenceLine yAxisId="right" y={28.0} stroke="#DC2626" strokeDasharray="3 3" />
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="speed"
                    name="Speed (m/s)"
                    stroke="#2A6F9A"
                    strokeWidth={2.5}
                    dot={{ r: 2.5 }}
                    isAnimationActive={false}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="current"
                    name="Current (A)"
                    stroke="#173F5F"
                    strokeWidth={2.5}
                    dot={{ r: 2.5 }}
                    isAnimationActive={false}
                  />
                </LineChart>
              )}
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="h-full rounded-[16px] bg-[#E8EEF3]/80 border border-[#14202A]/10 flex items-center justify-center text-[#4A6072] font-mono-tabular text-xs">
            Awaiting equipment telemetry stream...
          </div>
        )}
      </div>
    </div>
  );
};
