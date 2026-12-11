import { io, type Socket } from 'socket.io-client';

const SERVER_URL = import.meta.env.VITE_SERVER_URL || undefined;

export const socket: Socket = io(SERVER_URL, {
  autoConnect: true,
  reconnectionAttempts: 8,
  reconnectionDelay: 1200,
});
