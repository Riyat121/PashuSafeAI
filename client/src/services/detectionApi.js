import api from './api.js';

const detectAndReport = async (formData) => {
  const response = await api.post('/incidents/detect', formData);
  const body = response.data;
  const result = body?.data;

  if (
    !body?.success ||
    !result ||
    typeof result.animalDetected !== 'boolean' ||
    !Array.isArray(result.detections) ||
    !Array.isArray(result.incidents)
  ) {
    const error = new Error('The detection service returned an invalid response.');
    error.status = 502;
    throw error;
  }

  return result;
};

const analyzeFrame = async (blob, mode, signal) => {
  const formData = new FormData();
  formData.append('file', blob, 'driver-frame.jpg');
  formData.append('mode', mode);

  const response = await api.post('/incidents/analyze', formData, {
    signal,
    timeout: 45000,
  });
  const body = response.data;
  const result = body?.data;

  if (
    !body?.success ||
    !result ||
    typeof result.animalDetected !== 'boolean' ||
    !Number.isSafeInteger(result.animalCount) ||
    !Array.isArray(result.detections) ||
    !Number.isSafeInteger(result.imageWidth) ||
    !Number.isSafeInteger(result.imageHeight) ||
    !Number.isFinite(result.processingTimeMs) ||
    (result.detectionId !== null && typeof result.detectionId !== 'string')
  ) {
    const error = new Error('The analysis service returned an invalid response.');
    error.status = 502;
    throw error;
  }

  return result;
};

const reportDetection = async (payload, signal) => {
  const response = await api.post('/incidents/report-detection', payload, {
    signal,
    timeout: 6000,
  });
  const body = response.data;
  if (!body?.success || !body.data || !Array.isArray(body.data.incidents)) {
    const error = new Error('The incident service returned an invalid response.');
    error.status = 502;
    throw error;
  }
  return body.data;
};

let lastInference = null;
export const latestInference = () => lastInference;
const observe = request => async (...args) => {
  try {
    const result = await request(...args);
    lastInference = { ok:true, time:new Date() };
    return result;
  } catch (error) {
    if (error.code !== 'ERR_CANCELED' && !(error.status >= 400 && error.status < 500))
      lastInference = { ok:false, time:new Date() };
    throw error;
  }
};
const detectionApi = { detectAndReport:observe(detectAndReport), analyzeFrame:observe(analyzeFrame), reportDetection };
export default detectionApi;
