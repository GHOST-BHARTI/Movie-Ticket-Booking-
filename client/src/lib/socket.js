import { io } from 'socket.io-client';
import { API_URL } from '../api.js';

// One shared connection for the whole app, opened the first time it's needed.
let socket;

export function getSocket() {
  if (!socket) {
    const options = { path: '/socket.io', transports: ['websocket', 'polling'] };
    // Same origin in development (Vite proxy); the API's own address in production.
    socket = API_URL ? io(API_URL, options) : io(options);
  }
  return socket;
}
