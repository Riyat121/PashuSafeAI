import { createSlice } from '@reduxjs/toolkit';
import { authApi, authChannel } from '../../services/authApi.js';

const empty = {officer:null,csrfToken:null,phase:'unknown',error:''};
const auth = createSlice({
  name:'auth',initialState:empty,
  reducers:{
    checking:() => ({...empty,phase:'loading'}),
    signedIn:(_state,{payload}) => ({...empty,...payload,phase:'signedIn'}),
    signedOut:(_state,{payload}) => ({...empty,phase:'guest',error:payload || ''}),
  },
});
export const { checking,signedIn,signedOut } = auth.actions;
export default auth.reducer;

// Keep login credentials out of Redux action metadata.
let sequence = 0;
export const restore = () => async dispatch => {
  const current = ++sequence;
  dispatch(checking());
  try {
    const session = await authApi.me();
    if (current === sequence) dispatch(signedIn(session));
  } catch (error) {
    if (current === sequence) dispatch(signedOut(error.response?.status === 401 ? '' : 'Unable to restore officer access.'));
  }
};
export const login = credentials => async dispatch => {
  const current = ++sequence;
  dispatch(checking());
  try {
    const session = await authApi.login(credentials);
    if (current !== sequence) return;
    dispatch(signedIn(session));
    authChannel?.postMessage('refresh');
  } catch (error) {
    if (current === sequence) dispatch(signedOut(error.response?.data?.message || 'Unable to reach the authority service.'));
  }
};
export const logout = () => async (dispatch,getState) => {
  const token = getState().auth.csrfToken;
  const current = ++sequence;
  dispatch(checking());
  try {
    await authApi.logout(token);
  } catch (error) {
    if (error.response?.status !== 401) {
      if (sequence === current) dispatch(signedOut('Sign-out could not be confirmed. Close this browser on shared devices.'));
      return;
    }
  }
  if (current === sequence) {
    dispatch(signedOut());
    authChannel?.postMessage('refresh');
  }
};
export function accessFor({phase,officer}) {
  if (phase === 'unknown' || phase === 'loading') return 'wait';
  return phase === 'signedIn' && officer?.role === 'authority' ? 'allow' : 'login';
}
