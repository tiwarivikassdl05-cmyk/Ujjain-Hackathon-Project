import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Cpu, Compass, LogOut } from 'lucide-react';
import { MineGuardMark } from './MineGuardMark';
import { useAuthStore } from '../store/auth_store';

interface OceanDockProps {
  active: 'dashboard' | 'device' | 'overview';
  deviceId?: string;
}

export const OceanDock: React.FC<OceanDockProps> = ({ active, deviceId = 'device001' }) => {
  const navigate = useNavigate();
  const clearToken = useAuthStore((s) => s.clearToken);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  const handleLogout = () => {
    clearToken();
    navigate('/login');
  };

  const itemClass = (isActive: boolean) =>
    `w-12 h-12 rounded-2xl flex flex-col items-center justify-center gap-0.5 transition-colors ${
      isActive
        ? 'bg-[#2A6F9A] text-white shadow-md'
        : 'text-white/70 hover:text-white hover:bg-white/10'
    }`;

  return (
    <aside
      aria-label="Primary navigation dock"
      className="hidden lg:flex fixed left-4 top-4 bottom-4 w-[68px] rounded-[34px] bg-[#14202A] text-white flex-col items-center justify-between py-5 z-40 shadow-[0_22px_48px_-16px_rgba(20,32,42,0.55)]"
    >
      <div className="flex flex-col items-center gap-6">
        <Link
          to="/"
          className="w-11 h-11 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center hover:bg-white/15 transition-colors"
          title="MineGuard AI Dashboard"
        >
          <MineGuardMark className="w-7 h-7" />
        </Link>

        <nav className="flex flex-col items-center gap-3">
          <Link to="/" title="Dashboard" aria-label="Dashboard" className={itemClass(active === 'dashboard')}>
            <LayoutDashboard className="w-5 h-5" aria-hidden="true" />
            <span className="text-[9px] font-semibold">Dash</span>
          </Link>

          <Link
            to={`/devices/${deviceId}`}
            title="Device Detail"
            aria-label="Device"
            className={itemClass(active === 'device')}
          >
            <Cpu className="w-5 h-5" aria-hidden="true" />
            <span className="text-[9px] font-semibold">Device</span>
          </Link>

          <Link to="/overview" title="Overview" aria-label="Overview" className={itemClass(active === 'overview')}>
            <Compass className="w-5 h-5" aria-hidden="true" />
            <span className="text-[9px] font-semibold">Info</span>
          </Link>
        </nav>
      </div>

      {isAuthenticated ? (
        <button
          type="button"
          onClick={handleLogout}
          title="Logout"
          aria-label="Logout"
          className="w-11 h-11 rounded-2xl text-white/65 hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors"
        >
          <LogOut className="w-4 h-4" aria-hidden="true" />
        </button>
      ) : (
        <div className="w-11 h-11" aria-hidden="true" />
      )}
    </aside>
  );
};
