import {test} from 'node:test';
import assert from 'node:assert/strict';
import reducer,{accessFor,checking,signedIn,signedOut} from '../src/redux/slices/authSlice.js';

test('authority route waits for restoration and denies guests, wrong roles and logged-out sessions',()=>{
  let state = reducer(undefined,checking());
  assert.equal(accessFor(state),'wait');
  state = reducer(state,signedOut());
  assert.equal(accessFor(state),'login');
  state = reducer(state,signedIn({officer:{role:'observer'}}));
  assert.equal(accessFor(state),'login');
  state = reducer(state,signedIn({officer:{role:'authority'},csrfToken:'temporary'}));
  assert.equal(accessFor(state),'allow');
  state = reducer(state,signedOut());
  assert.equal(accessFor(state),'login');
  assert.equal(state.csrfToken,null);
});
