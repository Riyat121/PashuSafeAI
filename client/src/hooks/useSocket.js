import { useSyncExternalStore } from 'react';
import { subscribe, getStatus } from '../services/socketService.js';

export default function useSocket() {
  return useSyncExternalStore(subscribe, getStatus);
}
