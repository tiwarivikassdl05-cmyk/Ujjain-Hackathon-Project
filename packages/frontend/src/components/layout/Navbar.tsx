import React from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Shield, Activity, AlertTriangle, Cpu, LogOut, Radio } from 'lucide-react';
import { useAuthStore } from '../../store/auth_store';

export const Navbar: React.FC = () => {
  const { isAuthenticated, clearToken, user } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = () => {
    clearToken();
    navigate('/login');
  };

  return (
    <header className="bg-slate-900 border-b border-slate-850 sticky top-0 z-40 backdrop-blur-md bg-slate-900/90">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <Link to="/" className="flex items-center space-x-2.5">
            <Shield className="w-7 h-7 text-amber-500 shrink-0" />
            <span className="text-xl font-black tracking-wider text-white">MineGuard AI</span>
          </Link>
          <span className="text-[11px] bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded font-mono font-semibold hidden sm:inline-block">
            SIH26007
          </span>
          <Link
            to="/overview"
            className={`text-xs font-mono px-2.5 py-1 rounded border transition-colors ${
              location.pathname === '/overview'
                ? 'bg-[#2F6BFF]/25 text-[#22D3EE] border-[#2F6BFF]/60 font-bold'
                : 'text-slate-300 border-slate-700 hover:border-[#22D3EE]/60 hover:text-white'
            }`}
          >
            Overview
          </Link>
          <div className="hidden md:flex items-center space-x-1.5 px-2 py-0.5 rounded-full bg-emerald-950/60 border border-emerald-800 text-[11px] text-emerald-400 font-mono">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>AI Edge Active</span>
          </div>
        </div>

        {isAuthenticated && (
          <nav className="flex items-center space-x-4 md:space-x-6">
            <Link
              to="/"
              className={`flex items-center space-x-1.5 text-xs md:text-sm font-medium transition-colors ${
                location.pathname === '/' ? 'text-amber-400 font-bold' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Activity className="w-4 h-4" />
              <span>Command Center</span>
            </Link>

            <Link
              to="/devices"
              className={`flex items-center space-x-1.5 text-xs md:text-sm font-medium transition-colors ${
                location.pathname === '/devices' ? 'text-amber-400 font-bold' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Cpu className="w-4 h-4" />
              <span>Telemetry Fleet</span>
            </Link>

            <Link
              to="/alerts"
              className={`flex items-center space-x-1.5 text-xs md:text-sm font-medium transition-colors ${
                location.pathname === '/alerts' ? 'text-amber-400 font-bold' : 'text-slate-300 hover:text-white'
              }`}
            >
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              <span>Alerts Feed</span>
            </Link>

            <div className="flex items-center space-x-3 pl-3 md:pl-4 border-l border-slate-800">
              <span className="text-xs text-slate-400 font-mono hidden sm:inline-block">
                {user?.username || 'Safety Operator'}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="text-slate-400 hover:text-red-400 transition-colors p-1"
                title="Logout"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </nav>
        )}
      </div>
    </header>
  );
};
