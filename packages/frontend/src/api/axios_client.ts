import axios from 'axios';
import { useAuthStore } from '../store/auth_store';

const api = axios.create({
  baseURL: '/api/v1',
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      useAuthStore.getState().setSessionExpired(true);
      useAuthStore.getState().clearToken();
    }
    return Promise.reject(error);
  }
);

export { api };
export default api;
