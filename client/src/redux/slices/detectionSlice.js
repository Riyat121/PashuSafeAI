import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { getApiError } from '../../services/api.js';
import detectionApi from '../../services/detectionApi.js';

export const submitDetection = createAsyncThunk(
  'detection/submit',
  async (formData, { rejectWithValue }) => {
    try {
      return await detectionApi.detectAndReport(formData);
    } catch (error) {
      return rejectWithValue(
        error.status
          ? { status: error.status, message: error.message }
          : getApiError(error),
      );
    }
  },
);

const initialState = {
  detectionResults: null,
  loading: false,
  error: null,
  createdIncidents: [],
};

const detectionSlice = createSlice({
  name: 'detection',
  initialState,
  reducers: {
    clearDetection(state) {
      state.submitId = null;
      state.detectionResults = null;
      state.error = null;
      state.createdIncidents = [];
      state.loading = false;
    },
  },
  extraReducers(builder) {
    builder
      .addCase(submitDetection.pending, (state, action) => {
        state.submitId = action.meta.requestId;
        state.loading = true;
        state.error = null;
        state.detectionResults = null;
        state.createdIncidents = [];
      })
      .addCase(submitDetection.fulfilled, (state, action) => {
        if (state.submitId !== action.meta.requestId) return;
        state.loading = false;
        state.detectionResults = action.payload;
        state.createdIncidents = action.payload.incidents;
      })
      .addCase(submitDetection.rejected, (state, action) => {
        if (state.submitId !== action.meta.requestId) return;
        state.loading = false;
        state.error = action.payload || {
          message: action.error.message || 'Detection could not be completed.',
        };
      });
  },
});

export const { clearDetection } = detectionSlice.actions;
export default detectionSlice.reducer;
