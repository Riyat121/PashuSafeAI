import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { getApiError } from '../../services/api.js';
import incidentApi from '../../services/incidentApi.js';

export const fetchIncidents = createAsyncThunk(
  'incidents/fetchPage',
  async ({ page = 1, limit = 10, filters = {} } = {}, { rejectWithValue }) => {
    try {
      return await incidentApi.listIncidents({ page, limit, ...filters });
    } catch (error) {
      return rejectWithValue(getApiError(error));
    }
  },
);

export const fetchIncidentById = createAsyncThunk(
  'incidents/fetchById',
  async (id, { rejectWithValue }) => {
    try {
      return await incidentApi.getIncidentById(id);
    } catch (error) {
      return rejectWithValue(getApiError(error));
    }
  },
);

export const fetchDashboardData = createAsyncThunk(
  'incidents/fetchDashboard',
  async (_, { rejectWithValue }) => {
    try {
      const recent = await incidentApi.listIncidents({ page: 1, limit: 6, summary: true });
      return {
        recentIncidents: recent.incidents,
        stats: { ...recent.statusCounts, total: recent.totalRecords },
        statusCounts: recent.statusCounts,
      };
    } catch (error) {
      return rejectWithValue(getApiError(error));
    }
  },
);

const initialState = {
  incidents: [],
  totalRecords: 0,
  currentPage: 1,
  totalPages: 0,
  loading: false,
  error: null,
  filters: { animalType: '', status: '', source: '' },
  selectedIncident: null,
  selectedIncidentLoading: false,
  selectedIncidentError: null,
  dashboardLoading: false,
  dashboardError: null,
  recentIncidents: [],
  stats: { total: 0, pending: 0, verified: 0, expired: 0, resolved: 0 },
  statusCounts: { pending: 0, verified: 0, expired: 0, resolved: 0, rejected: 0 },
};

const incidentSlice = createSlice({
  name: 'incidents',
  initialState,
  reducers: {
    setFilters(state, action) {
      state.filters = { ...state.filters, ...action.payload };
    },
    clearSelectedIncident(state) {
      state.detailId = null;
      state.selectedIncidentLoading = false;
      state.selectedIncident = null;
    },
  },
  extraReducers(builder) {
    builder
      .addCase(fetchIncidents.pending, (state, action) => {
        state.listId = action.meta.requestId;
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchIncidents.fulfilled, (state, action) => {
        if (state.listId !== action.meta.requestId) return;
        state.loading = false;
        state.incidents = action.payload.incidents;
        state.totalRecords = action.payload.totalRecords;
        state.currentPage = action.payload.currentPage;
        state.totalPages = action.payload.totalPages;
      })
      .addCase(fetchIncidents.rejected, (state, action) => {
        if (state.listId !== action.meta.requestId) return;
        state.loading = false;
        state.error = action.payload?.message || action.error.message;
      })
      .addCase(fetchIncidentById.pending, (state, action) => {
        state.detailId = action.meta.requestId;
        state.selectedIncidentLoading = true;
        state.selectedIncidentError = null;
      })
      .addCase(fetchIncidentById.fulfilled, (state, action) => {
        if (state.detailId !== action.meta.requestId) return;
        state.selectedIncidentLoading = false;
        state.selectedIncident = action.payload.incident || action.payload;
      })
      .addCase(fetchIncidentById.rejected, (state, action) => {
        if (state.detailId !== action.meta.requestId) return;
        state.selectedIncidentLoading = false;
        state.selectedIncidentError =
          action.payload?.message || action.error.message || 'Unable to load incident details.';
      })
      .addCase(fetchDashboardData.pending, (state, action) => {
        state.dashboardId = action.meta.requestId;
        state.dashboardLoading = true;
        state.dashboardError = null;
      })
      .addCase(fetchDashboardData.fulfilled, (state, action) => {
        if (state.dashboardId !== action.meta.requestId) return;
        state.dashboardLoading = false;
        state.recentIncidents = action.payload.recentIncidents;
        state.stats = action.payload.stats;
        state.statusCounts = action.payload.statusCounts;
      })
      .addCase(fetchDashboardData.rejected, (state, action) => {
        if (state.dashboardId !== action.meta.requestId) return;
        state.dashboardLoading = false;
        state.dashboardError =
          action.payload?.message || action.error.message || 'Unable to load dashboard data.';
      });
  },
});

export const { setFilters, clearSelectedIncident } = incidentSlice.actions;
export default incidentSlice.reducer;
