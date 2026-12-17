import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env?.PROD
    ? '/api/v1'
    : import.meta.env?.VITE_API_BASE_URL || 'http://localhost:5000/api/v1',
  timeout: 45000,
});

export function getApiError(error) {
  const status = error.response?.status;
  const upstreamMessage = error.response?.data?.message;

  if (error.code === 'ECONNABORTED') {
    return {
      status: 504,
      message: 'The request timed out. Please try again.',
    };
  }

  if (!error.response) {
    return {
      status: 0,
      message: 'The backend could not be reached. Check the server connection.',
    };
  }

  return {
    status,
    message: upstreamMessage || 'The request could not be completed.',
  };
}

export default api;
