import axios from 'axios';

const TOKEN_KEY = 'lifepilot_token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token) => localStorage.setItem(TOKEN_KEY, token);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

// Full roadmap generation can take several minutes on slower free models.
// Keep this a little longer than the server's AI_TIMEOUT_MS (300s) so the
// server's provider-specific error reaches the page first.
export const AI_REQUEST_TIMEOUT = 330_000;

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 90_000,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => {
    const balance = response.headers?.['x-token-balance'];
    if (balance !== undefined && typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('lifepilot:token-balance', {
          detail: { balance: Number(balance) },
        })
      );
    }
    return response;
  },
  (error) => {
    const code = error.response?.data?.code;
    if ((error.response?.status === 401 || code === 'ACCOUNT_SUSPENDED') && getToken()) {
      window.dispatchEvent(new CustomEvent('lifepilot:unauthorized'));
    }
    return Promise.reject(error);
  }
);

export const errorMessage = (error) => {
  if (!error) return 'Something went wrong. Please try again.';
  if (error.code === 'ECONNABORTED') {
    return 'The request took too long. The AI may be busy — please try again.';
  }
  if (!error.response) {
    return 'Cannot reach the server. Check that the API is running and try again.';
  }
  return (
    error.response.data?.message ||
    error.response.data?.error ||
    'Something went wrong. Please try again.'
  );
};

export const errorCode = (error) => error?.response?.data?.code || null;

export const isAiSetupError = (error) =>
  ['AI_NOT_CONFIGURED', 'AI_AUTH_FAILED', 'AI_MODEL_ERROR'].includes(errorCode(error));
