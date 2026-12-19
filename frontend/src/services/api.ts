import axios from 'axios';

// Backend address: VITE_API_URL at build time (see .env.example),
// the local NestJS server otherwise.
export const API_URL: string =
  import.meta.env.VITE_API_URL?.replace(/\/+$/, '') || 'http://localhost:3000';

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Automatically attach JWT to API requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('accessToken');

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

// An expired or revoked session: drop the token and go to the login page
// (except for the login request itself, whose 401 is a wrong password).
api.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (
      axios.isAxiosError(error) &&
      error.response?.status === 401 &&
      !error.config?.url?.includes('/auth/login') &&
      localStorage.getItem('accessToken')
    ) {
      localStorage.removeItem('accessToken');
      if (window.location.pathname !== '/login') {
        window.location.assign('/login');
      }
    }
    return Promise.reject(error);
  },
);

export default api;
