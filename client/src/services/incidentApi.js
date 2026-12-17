import api from './api.js';

const unwrapResponse = (response) => {
  const body = response.data;
  if (!body?.success || !body.data) {
    throw new Error('The server returned an invalid response.');
  }
  return body.data;
};

const listIncidents = async (params = {}, signal) => {
  const query = Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== '' && value !== undefined && value !== null,
    ),
  );
  const response = await api.get('/incidents', { params: query, signal });
  return unwrapResponse(response);
};

const getIncidentById = async (id) => {
  const response = await api.get(`/incidents/${encodeURIComponent(id)}`);
  return unwrapResponse(response);
};

const nearby = async (params, signal) =>
  unwrapResponse(await api.get('/incidents/nearby', { params, signal }));

const incidentApi = { listIncidents, getIncidentById, nearby };
export default incidentApi;
