import axios from 'axios';
import i18n from '../config/i18n';
import { formatCurrency } from '../utils/formatCurrency';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('ledger_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && !error.config?.url?.includes('/auth/login')) {
      localStorage.removeItem('ledger_token');
      window.dispatchEvent(new CustomEvent('ledger:unauthorized'));
    }
    return Promise.reject(error);
  }
);

export function extractErrorMessage(error, fallbackKey = 'errors.SERVER_ERROR') {
  const data = error?.response?.data;
  if (data?.errorCode) {
    const key = `errors.${data.errorCode}`;
    if (i18n.exists(key)) {
      const params = { ...(data.params || {}) };
      if (params.outstandingBalance !== undefined) {
        params.balance = formatCurrency(params.outstandingBalance);
      }
      if (params.amount !== undefined) {
        params.amount = formatCurrency(params.amount);
      }
      return i18n.t(key, params);
    }
  }

  if (!error?.response && error?.request) {
    return i18n.t('errors.NETWORK_ERROR');
  }

  if (data?.message && (i18n.resolvedLanguage || i18n.language || 'en') === 'en') {
    return data.message;
  }

  return i18n.t(fallbackKey);
}

export function extractSuccessMessage(res, fallbackKey = 'common.success') {
  if (res?.messageCode) {
    const key = `notifications.${res.messageCode}`;
    if (i18n.exists(key)) {
      const params = {};
      if (res.customerSummary?.name) params.name = res.customerSummary.name;
      if (res.transaction?.amount !== undefined) {
        params.amount = formatCurrency(res.transaction.amount);
      }
      return i18n.t(key, params);
    }
  }
  return i18n.t(fallbackKey);
}

export const authService = {
  login: (credentials) => api.post('/auth/login', credentials).then((r) => r.data),
  getMe: () => api.get('/auth/me').then((r) => r.data),
  changePassword: (payload) => api.put('/auth/password', payload).then((r) => r.data),
};

export const vehicleService = {
  list: () => api.get('/vehicles').then((r) => r.data),
  create: (name) => api.post('/vehicles', { name }).then((r) => r.data),
  update: (id, name) => api.put(`/vehicles/${id}`, { name }).then((r) => r.data),
  remove: (id) => api.delete(`/vehicles/${id}`).then((r) => r.data),
};

export const dashboardService = {
  getSummary: () => api.get('/dashboard/summary').then((r) => r.data),
  getReports: (vehicleId, signal) => api.get('/dashboard/reports', { params: { vehicleId }, signal }).then((r) => r.data),
  downloadCsvReport: (lang = 'en', vehicleId) =>
    api
      .get('/dashboard/reports', {
        params: { export: 'csv', lang, vehicleId },
        responseType: 'blob',
      })
      .then((r) => r.data),
};

export const customerService = {
  list: (params = {}) => api.get('/customers', { params }).then((r) => r.data),
  getById: (id, params = {}) => api.get(`/customers/${id}`, { params }).then((r) => r.data),
  create: (payload) => api.post('/customers', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/customers/${id}`, payload).then((r) => r.data),
  remove: (id) => api.delete(`/customers/${id}`).then((r) => r.data),
  getLedger: (id, params = {}) => api.get(`/customers/${id}/ledger`, { params }).then((r) => r.data),
};

export const transactionService = {
  list: (params = {}) => api.get('/transactions', { params }).then((r) => r.data),
  create: (payload) => api.post('/transactions', payload).then((r) => r.data),
};

export default api;
