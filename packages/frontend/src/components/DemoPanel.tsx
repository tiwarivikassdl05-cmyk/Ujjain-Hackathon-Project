import React, { useEffect, useRef, useState } from 'react';
import api from '../api/axios_client';

const BUTTONS = [
  ['clear', 'Clear road'], ['fog', 'Dense fog'], ['person', 'Person ahead'],
  ['vehicle', 'Vehicle close'], ['fog_obstacle', 'Obstacle in fog'],
  ['sensor_fail', 'Sensor failure'], ['tour', 'Auto tour'],
];

export const DemoPanel: React.FC = () => {
  const [demo, setDemo] = useState<any>(null);
  const [risk, setRisk] = useState<string>('NO DATA');
  const [sound, setSound] = useState(false);
  const audio = useRef<AudioContext | null>(null);

  useEffect(() => {
    let alive = true;
    const poll = async () => {
      try {
        const [d, s] = await Promise.all([api.get('/demo/state'), api.get('/safety/state')]);
        if (alive) { setDemo(d.data); setRisk(s.data.risk_state); }
      } catch {
        if (alive) { setDemo(null); setRisk('NO DATA'); }
      }
    };
    poll();
    const id = window.setInterval(poll, 800);
    return () => { alive = false; window.clearInterval(id); };
  }, []);

  useEffect(() => {
    if (!sound || risk !== 'DANGER') return;
    const beep = () => {
      const ctx = audio.current!;
      const osc = ctx.createOscillator();
      osc.frequency.value = 880;
      osc.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.2);
    };
    beep();
    const id = window.setInterval(beep, 500);
    return () => window.clearInterval(id);
  }, [risk, sound]);

  if (!demo) return null;   // demo mode off: the panel does not appear

  const send = (scenario: string) => api.post('/demo/scenario', { scenario });
  const lamp = (on: boolean, color: string) =>
    <span className={`inline-block w-10 h-10 rounded-full ${on ? color : 'bg-gray-700'}`} />;

  return (
    <section className="rounded-xl border border-amber-500 p-5 space-y-4">
      <div className="font-bold text-amber-400">
        SIMULATION MODE · sensor values are simulated, safety logic is real
      </div>
      <div className="flex flex-wrap gap-2">
        {BUTTONS.map(([id, label]) => (
          <button key={id} onClick={() => send(id)}
            className={`px-4 py-2 rounded-lg border ${(id === 'tour' ? demo.tour : !demo.tour && demo.scenario === id) ? 'bg-amber-500 text-black' : 'border-gray-600'}`}>
            {label}
          </button>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-3 text-sm">
        <div>Scenario<div className="text-xl font-bold">{demo.label}</div></div>
        <div>Range sensor (simulated)
          <div className="text-xl font-bold">{!demo.range_ok ? 'FAILED' : `${demo.distance_cm} cm`}</div></div>
        <div>Camera ({demo.camera_source === 'LIVE' ? 'real' : 'simulated'})
          <div className="text-xl font-bold">{demo.visibility} · {demo.objects.map((o: any) => o.class).join(', ') || 'no objects'}</div></div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <span>Virtual vehicle unit:</span>
        {lamp(risk === 'SAFE', 'bg-emerald-500')}
        {lamp(risk === 'CAUTION', 'bg-amber-400')}
        {lamp(risk === 'DANGER', 'bg-red-600')}
        <button className="px-4 py-2 rounded-lg border border-gray-600"
          onClick={() => { audio.current = audio.current || new AudioContext(); setSound(!sound); }}>
          Buzzer sound: {sound ? 'on' : 'off'}
        </button>
      </div>
    </section>
  );
};
