import axios from 'axios';
import FormData from 'form-data';
import path from 'node:path';
import ApiError from '../utils/ApiError.js';

const DEFAULT_AI_SERVICE_URL = 'http://127.0.0.1:8000';
const DEFAULT_AI_REQUEST_TIMEOUT = 30000;
const MAX_UPSTREAM_IMAGE_BYTES = 20 * 1024 * 1024;
const supportedAnimalTypes = new Set(['cow', 'dog', 'horse', 'sheep']);

const getAiServiceUrl = () =>
  (process.env.AI_SERVICE_URL || DEFAULT_AI_SERVICE_URL).replace(/\/+$/, '');

const getRequestTimeout = () => {
  const timeout = Number(
    process.env.AI_REQUEST_TIMEOUT || DEFAULT_AI_REQUEST_TIMEOUT,
  );
  return Number.isSafeInteger(timeout) && timeout > 0
    ? timeout
    : DEFAULT_AI_REQUEST_TIMEOUT;
};

const invalidUpstreamResponse = () =>
  new ApiError(502, 'AI service returned an invalid response.');

const validateDetectionResponse = (data) => {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw invalidUpstreamResponse();
  }

  const {
    success,
    animalDetected,
    animalCount,
    animalCountsByType,
    detections,
    processingTimeMs,
    imageWidth,
    imageHeight,
    modelName,
  } = data;

  if (
    success !== true ||
    typeof animalDetected !== 'boolean' ||
    !Number.isSafeInteger(animalCount) ||
    animalCount < 0 ||
    !animalCountsByType ||
    typeof animalCountsByType !== 'object' ||
    Array.isArray(animalCountsByType) ||
    !Array.isArray(detections) ||
    !Number.isFinite(processingTimeMs) ||
    processingTimeMs < 0 ||
    !Number.isSafeInteger(imageWidth) ||
    imageWidth < 1 ||
    !Number.isSafeInteger(imageHeight) ||
    imageHeight < 1 ||
    typeof modelName !== 'string' ||
    modelName.trim() === ''
  ) {
    throw invalidUpstreamResponse();
  }

  const computedCounts = {};
  for (const detection of detections) {
    if (
      !detection ||
      typeof detection !== 'object' ||
      !supportedAnimalTypes.has(detection.animalType) ||
      !Number.isFinite(detection.confidence) ||
      detection.confidence < 0 ||
      detection.confidence > 1 ||
      !Array.isArray(detection.boundingBox) ||
      detection.boundingBox.length !== 4 ||
      !detection.boundingBox.every(Number.isSafeInteger)
    ) {
      throw invalidUpstreamResponse();
    }

    const [x1, y1, x2, y2] = detection.boundingBox;
    if (
      x1 < 0 ||
      y1 < 0 ||
      x2 < x1 ||
      y2 < y1 ||
      x2 >= imageWidth ||
      y2 >= imageHeight
    ) {
      throw invalidUpstreamResponse();
    }

    computedCounts[detection.animalType] =
      (computedCounts[detection.animalType] || 0) + 1;
  }

  const actualCountKeys = Object.keys(animalCountsByType).sort();
  const expectedCountKeys = Object.keys(computedCounts).sort();
  const countsMatch =
    actualCountKeys.length === expectedCountKeys.length &&
    expectedCountKeys.every(
      (animalType) =>
        animalCountsByType[animalType] === computedCounts[animalType],
    );

  if (
    animalCount !== detections.length ||
    animalDetected !== (detections.length > 0) ||
    !countsMatch
  ) {
    throw invalidUpstreamResponse();
  }

  return data;
};

const mapUpstreamError = (error) => {
  if (error.response) {
    const { status } = error.response;
    if (status === 400) {
      return new ApiError(422, 'The uploaded image is invalid or corrupted.');
    }
    if (status === 413) {
      return new ApiError(413, 'Image upload exceeds the AI service limit.');
    }
    if (status === 415) {
      return new ApiError(415, 'Only JPEG and PNG images are supported.');
    }
    if (status === 422) {
      return new ApiError(400, 'The AI service rejected the detection request.');
    }
    if (status === 503) {
      return new ApiError(503, 'AI detection service is unavailable.');
    }

    return new ApiError(502, 'AI detection service returned an error.');
  }

  if (
    error.code === 'ECONNABORTED' ||
    error.code === 'ETIMEDOUT' ||
    error.code === 'ERR_CANCELED'
  ) {
    return new ApiError(504, 'AI detection service request timed out.');
  }

  if (
    error.code === 'ECONNREFUSED' ||
    error.code === 'ENOTFOUND' ||
    error.code === 'EHOSTUNREACH' ||
    error.code === 'ECONNRESET'
  ) {
    return new ApiError(503, 'AI detection service is unavailable.');
  }

  return new ApiError(502, 'Could not communicate with AI detection service.');
};

const createImageForm = (file) => {
  if (!file?.buffer || !Buffer.isBuffer(file.buffer)) {
    throw new ApiError(400, 'An image file is required.');
  }

  const form = new FormData();
  const filename = process.env.NODE_ENV === 'production' ? 'upload' : path.basename(file.originalname || 'upload');
  form.append('file', file.buffer, {
    filename: filename || 'upload',
    contentType: file.mimetype,
    knownLength: file.buffer.length,
  });
  return form;
};

const detectAnimals = async (file) => {
  const form = createImageForm(file);

  try {
    const response = await axios.post(
      `${getAiServiceUrl()}/api/v1/detect`,
      form,
      {
        headers: {
          ...form.getHeaders(),
          'Content-Length': form.getLengthSync(),
          ...(process.env.AI_SERVICE_SECRET ? { 'X-AI-Secret':process.env.AI_SERVICE_SECRET } : {}),
        },
        maxRedirects: 0,
        timeout: getRequestTimeout(),
        maxBodyLength: MAX_UPSTREAM_IMAGE_BYTES,
        maxContentLength: MAX_UPSTREAM_IMAGE_BYTES,
      },
    );

    return validateDetectionResponse(response.data);
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    throw mapUpstreamError(error);
  }
};

const getAnnotatedImage = async (file) => {
  const form = createImageForm(file);

  try {
    const response = await axios.post(
      `${getAiServiceUrl()}/api/v1/detect/annotated`,
      form,
      {
        headers: {
          ...form.getHeaders(),
          'Content-Length': form.getLengthSync(),
          ...(process.env.AI_SERVICE_SECRET ? { 'X-AI-Secret':process.env.AI_SERVICE_SECRET } : {}),
        },
        maxRedirects: 0,
        timeout: getRequestTimeout(),
        maxBodyLength: MAX_UPSTREAM_IMAGE_BYTES,
        maxContentLength: MAX_UPSTREAM_IMAGE_BYTES,
        responseType: 'arraybuffer',
      },
    );

    const contentType = response.headers?.['content-type'];
    const image = Buffer.from(response.data);
    if (
      typeof contentType !== 'string' ||
      !contentType.toLowerCase().startsWith('image/jpeg') ||
      image.length < 3 ||
      image[0] !== 0xff ||
      image[1] !== 0xd8 ||
      image[image.length - 2] !== 0xff ||
      image[image.length - 1] !== 0xd9
    ) {
      throw invalidUpstreamResponse();
    }

    return image;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    throw mapUpstreamError(error);
  }
};

export { detectAnimals, getAnnotatedImage };
