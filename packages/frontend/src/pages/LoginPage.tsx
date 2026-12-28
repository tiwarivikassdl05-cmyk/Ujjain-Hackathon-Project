import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, User, ArrowRight } from 'lucide-react';
import { useAuthStore } from '../store/auth_store';
import api from '../api/axios_client';
import { OceanBackdrop } from '../components/OceanBackdrop';
import { MineGuardMark } from '../components/MineGuardMark';

export const LoginPage: React.FC = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const setToken = useAuthStore((s) => s.setToken);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!username || !password) {
      setError('Please provide username and password');
      return;
    }

    setLoading(true);
    try {
      const res = await api.post('/auth/login', { username, password });
      setToken(res.data.access_token, res.data.user || { username, role: 'operator' });
      navigate('/');
    } catch (err: any) {
      console.error(err);
      if (err.response && err.response.status === 401) {
        setError('Invalid username or password');
      } else {
        setError('Backend is unavailable or failed to authenticate.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-[calc(100vh-40px)] flex flex-col font-urbanist text-[#14202A]">
      <OceanBackdrop />

      {/* Top minimal pill bar */}
      <div className="relative z-10 max-w-[1280px] w-full mx-auto px-5 pt-4 flex items-center justify-between">
        <div className="oc-pill-bar rounded-full px-4 py-2 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#14202A] flex items-center justify-center shrink-0">
            <MineGuardMark className="w-5 h-5" />
          </div>
          <span className="font-extrabold text-sm text-[#14202A]">MineGuard AI</span>
          <span className="text-[10px] font-mono-tabular font-bold px-2 py-0.5 rounded-full bg-[#173F5F] text-white">
            SIH26007
          </span>
        </div>

        <Link
          to="/overview"
          className="oc-pill-bar rounded-full px-4 py-2 text-xs font-bold text-[#173F5F] hover:bg-white transition-colors inline-flex items-center gap-1.5"
        >
          <span>Overview</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
      </div>

      {/* Centered Ocean Login Card */}
      <div className="relative z-10 flex-1 flex items-center justify-center px-4 py-8 mg-page-enter">
        <div className="oc-panel max-w-md w-full p-8 sm:p-9 space-y-6">
          <div className="text-center space-y-2">
            <div className="inline-flex w-14 h-14 rounded-2xl bg-[#14202A] items-center justify-center shadow-md mb-1">
              <MineGuardMark className="w-9 h-9" />
            </div>
            <h1 className="text-3xl font-extrabold text-[#14202A] tracking-tight">MineGuard AI</h1>
            <p className="text-sm text-[#4A6072] font-medium">
              Mine Vehicle Safety Monitoring in Fog Conditions
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-[14px] bg-[#DC2626]/12 border border-[#DC2626]/40 text-[#991b1b] text-xs font-bold"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-[11px] font-bold text-[#173F5F] uppercase tracking-wider mb-1.5">
                Username
              </label>
              <div className="relative">
                <User className="w-4 h-4 absolute left-3.5 top-3 text-[#4A6072]" aria-hidden="true" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full bg-white/85 border border-white rounded-[14px] pl-10 pr-4 py-2.5 text-[#14202A] placeholder-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#2A6F9A] text-sm shadow-inner"
                  placeholder="Enter username"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#173F5F] uppercase tracking-wider mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3.5 top-3 text-[#4A6072]" aria-hidden="true" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-white/85 border border-white rounded-[14px] pl-10 pr-4 py-2.5 text-[#14202A] placeholder-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#2A6F9A] text-sm shadow-inner"
                  placeholder="Enter password"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 bg-[#14202A] hover:bg-[#1E3140] text-white font-bold py-3 rounded-full transition-colors shadow-[0_12px_26px_-10px_rgba(20,32,42,0.55)] text-sm disabled:opacity-60"
            >
              {loading ? 'Authenticating...' : 'Sign In to Monitoring Console'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
