import { create } from 'zustand';

export interface User {
  id?: number;
  username: string;
  role: string;
  full_name?: string;
}

interface AuthState {
  token: string | null;
  user: User | null;
  isAuthenticated: boolean;
  sessionExpired: boolean;
  setToken: (token: string, user?: User) => void;
  clearToken: () => void;
  setSessionExpired: (value: boolean) => void;
}

// PROTOTYPE WARNING:
// JWT is stored in localStorage for the P4 prototype demonstration.
// This is susceptible to XSS. In a production environment, this should be
// moved to secure HttpOnly cookies or a robust session manager.
export const useAuthStore = create<AuthState>((set) => ({
  token: localStorage.getItem('token'),
  user: null,
  isAuthenticated: !!localStorage.getItem('token'),
  sessionExpired: false,
  setToken: (token: string, user?: User) => {
    localStorage.setItem('token', token);
    set({ token, user: user || null, isAuthenticated: true });
  },
  clearToken: () => {
    localStorage.removeItem('token');
    set({ token: null, user: null, isAuthenticated: false });
  },
  setSessionExpired: (value: boolean) => set({ sessionExpired: value }),
}));
