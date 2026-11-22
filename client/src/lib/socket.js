import { io } from 'socket.io-client';

// One shared connection for the whole app, opened the first time it's needed.
let socket;

export function getSocket() {
  if (!socket) {
    socket = io({ path: '/socket.io', transports: ['websocket', 'polling'] });
  }
  return socket;
}
