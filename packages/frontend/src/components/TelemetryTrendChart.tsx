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
import { Activity, Thermometer, Gauge, Zap, TrendingUp, TrendingDown, Minus } from 'lucide-react';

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
}

export const TelemetryTrendChart: React.FC<TelemetryTrendChartProps> = ({ data, deviceId }) => {
  const [activeTab, setActiveTab] = useState<'vib_temp' | 'speed_current'>('vib_temp');

  const latest = data.length > 0 ? data[data.length - 1] : null;
  const previous = data.length > 1 ? data[data.length - 2] : null;

  // Format data for Recharts (limit to last 25 readings for clean view)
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
    if (curr === undefined || prev === undefined) return <Minus className="w-3.5 h-3.5 text-gray-500" />;
    const diff = curr - prev;
    if (Math.abs(diff) < 0.01) return <Minus className="w-3.5 h-3.5 text-gray-400" />;
    return diff > 0 ? (
      <TrendingUp className="w-3.5 h-3.5 text-red-400" />
    ) : (
      <TrendingDown className="w-3.5 h-3.5 text-emerald-400" />
    );
  };

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden flex flex-col shadow-lg">
      {/* Header & Mode Switcher */}
      <div className="bg-gray-950/80 px-4 py-3 border-b border-gray-800 flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <Activity className="w-4 h-4 text-emerald-400" />
          <span className="text-xs font-bold text-gray-200 tracking-wider uppercase">
            Equipment Telemetry Stream ({deviceId})
          </span>
        </div>
        <div className="flex items-center space-x-1 bg-gray-800 p-0.5 rounded text-xs">
          <button
            onClick={() => setActiveTab('vib_temp')}
            className={`px-2.5 py-1 rounded transition-colors ${
              activeTab === 'vib_temp' ? 'bg-blue-600 text-white font-bold' : 'text-gray-400 hover:text-white'
            }`}
          >
            Vib &amp; Temp
          </button>
          <button
            onClick={() => setActiveTab('speed_current')}
            className={`px-2.5 py-1 rounded transition-colors ${
              activeTab === 'speed_current' ? 'bg-blue-600 text-white font-bold' : 'text-gray-400 hover:text-white'
            }`}
          >
            Speed &amp; Current
          </button>
        </div>
      </div>

      {/* Live Metric Cards Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 bg-gray-950/30 border-b border-gray-800/80">
        {/* Vibration */}
        <div className="bg-gray-900/90 p-2.5 rounded-lg border border-gray-800 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[11px] text-gray-400">
            <span>Vib RMS</span>
            {getTrendIcon(latest?.vibration_rms, previous?.vibration_rms)}
          </div>
          <div className="text-lg font-mono font-bold text-white mt-1">
            {latest?.vibration_rms?.toFixed(2) || '--'}{' '}
            <span className="text-xs text-gray-500 font-normal">g</span>
          </div>
          <div className="text-[10px] font-mono text-gray-500 flex justify-between mt-1">
            <span>Warn: 1.5g</span>
            <span>Crit: 2.5g</span>
          </div>
        </div>

        {/* Temperature */}
        <div className="bg-gray-900/90 p-2.5 rounded-lg border border-gray-800 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[11px] text-gray-400">
            <span>Bearing Temp</span>
            {getTrendIcon(latest?.temperature, previous?.temperature)}
          </div>
          <div className="text-lg font-mono font-bold text-amber-300 mt-1">
            {latest?.temperature?.toFixed(1) || '--'}{' '}
            <span className="text-xs text-gray-500 font-normal">°C</span>
          </div>
          <div className="text-[10px] font-mono text-gray-500 flex justify-between mt-1">
            <span>Warn: 65°</span>
            <span>Crit: 75°</span>
          </div>
        </div>

        {/* Speed */}
        <div className="bg-gray-900/90 p-2.5 rounded-lg border border-gray-800 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[11px] text-gray-400">
            <span>Belt Speed</span>
            {getTrendIcon(latest?.belt_speed, previous?.belt_speed)}
          </div>
          <div className="text-lg font-mono font-bold text-cyan-300 mt-1">
            {latest?.belt_speed?.toFixed(2) || '--'}{' '}
            <span className="text-xs text-gray-500 font-normal">m/s</span>
          </div>
          <div className="text-[10px] font-mono text-gray-500 flex justify-between mt-1">
            <span>Nom: 2.50</span>
            <span>Min: 0.50</span>
          </div>
        </div>

        {/* Motor Current */}
        <div className="bg-gray-900/90 p-2.5 rounded-lg border border-gray-800 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[11px] text-gray-400">
            <span>Motor Current</span>
            {getTrendIcon(latest?.motor_current, previous?.motor_current)}
          </div>
          <div className="text-lg font-mono font-bold text-purple-300 mt-1">
            {latest?.motor_current?.toFixed(1) || '--'}{' '}
            <span className="text-xs text-gray-500 font-normal">A</span>
          </div>
          <div className="text-[10px] font-mono text-gray-500 flex justify-between mt-1">
            <span>Warn: 22A</span>
            <span>Crit: 28A</span>
          </div>
        </div>
      </div>

      {/* Explicit Signal & Axis Mapping Legend Bar */}
      <div className="px-4 py-2 bg-slate-950/70 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
        {activeTab === 'vib_temp' ? (
          <>
            <div className="flex items-center space-x-3">
              <span className="flex items-center space-x-1.5 text-cyan-400 font-bold">
                <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 inline-block" />
                <span>Left Y-Axis: Vibration RMS (g)</span>
              </span>
              <span className="text-slate-600">|</span>
              <span className="flex items-center space-x-1.5 text-amber-400 font-bold">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" />
                <span>Right Y-Axis: Temperature (°C)</span>
              </span>
            </div>
            <div className="flex items-center space-x-2 text-[10px] text-slate-400">
              <span className="text-amber-400">--- Warning (1.5g / 65°C)</span>
              <span>•</span>
              <span className="text-red-400">--- Critical (2.5g / 75°C)</span>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center space-x-3">
              <span className="flex items-center space-x-1.5 text-cyan-400 font-bold">
                <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 inline-block" />
                <span>Left Y-Axis: Belt Speed (m/s)</span>
              </span>
              <span className="text-slate-600">|</span>
              <span className="flex items-center space-x-1.5 text-purple-400 font-bold">
                <span className="w-2.5 h-2.5 rounded-full bg-purple-400 inline-block" />
                <span>Right Y-Axis: Motor Current (A)</span>
              </span>
            </div>
            <div className="flex items-center space-x-2 text-[10px] text-slate-400">
              <span className="text-amber-400">--- Warning (22A)</span>
              <span>•</span>
              <span className="text-red-400">--- Critical Stall (28A / 0.5 m/s)</span>
            </div>
          </>
        )}
      </div>

      {/* Chart Canvas */}
      <div className="p-4 h-64 w-full">
        {chartData.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            {activeTab === 'vib_temp' ? (
              <LineChart data={chartData} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
                <XAxis dataKey="time" stroke="#6b7280" fontSize={10} tickLine={false} />
                <YAxis yAxisId="left" stroke="#38bdf8" fontSize={10} domain={[0, 4.0]} tickLine={false} unit="g" />
                <YAxis yAxisId="right" orientation="right" stroke="#f59e0b" fontSize={10} domain={[20, 90]} tickLine={false} unit="°" />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '8px', fontSize: '11px' }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                <ReferenceLine yAxisId="left" y={1.5} stroke="#eab308" strokeDasharray="3 3" label={{ value: 'Vib Warn 1.5g', fill: '#eab308', fontSize: 9 }} />
                <ReferenceLine yAxisId="left" y={2.5} stroke="#ef4444" strokeDasharray="3 3" label={{ value: 'Vib Crit 2.5g', fill: '#ef4444', fontSize: 9 }} />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="vibration"
                  name="Vibration (g)"
                  stroke="#38bdf8"
                  strokeWidth={2}
                  dot={{ r: 2 }}
                  isAnimationActive={false}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="temperature"
                  name="Temperature (°C)"
                  stroke="#f59e0b"
                  strokeWidth={2}
                  dot={{ r: 2 }}
                  isAnimationActive={false}
                />
              </LineChart>
            ) : (
              <LineChart data={chartData} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
                <XAxis dataKey="time" stroke="#6b7280" fontSize={10} tickLine={false} />
                <YAxis yAxisId="left" stroke="#06b6d4" fontSize={10} domain={[0, 5.0]} tickLine={false} unit="m/s" />
                <YAxis yAxisId="right" orientation="right" stroke="#c084fc" fontSize={10} domain={[0, 35]} tickLine={false} unit="A" />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '8px', fontSize: '11px' }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                <ReferenceLine yAxisId="right" y={22.0} stroke="#eab308" strokeDasharray="3 3" label={{ value: 'Current Warn 22A', fill: '#eab308', fontSize: 9 }} />
                <ReferenceLine yAxisId="right" y={28.0} stroke="#ef4444" strokeDasharray="3 3" label={{ value: 'Current Crit 28A', fill: '#ef4444', fontSize: 9 }} />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="speed"
                  name="Speed (m/s)"
                  stroke="#06b6d4"
                  strokeWidth={2}
                  dot={{ r: 2 }}
                  isAnimationActive={false}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="current"
                  name="Current (A)"
                  stroke="#c084fc"
                  strokeWidth={2}
                  dot={{ r: 2 }}
                  isAnimationActive={false}
                />
              </LineChart>
            )}
          </ResponsiveContainer>
        ) : (
          <div className="h-full flex items-center justify-center text-gray-500 font-mono text-xs">
            Awaiting equipment telemetry stream...
          </div>
        )}
      </div>
    </div>
  );
};
