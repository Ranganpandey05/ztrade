import { Platform } from 'react-native';

import { BASE_URL } from '../endpoint';
const WS_URL = BASE_URL.replace(/^http/, 'ws') + '/ws';

export function createWebSocket(onMessage, onOpen, onClose) {
  let ws;
  try {
    ws = new WebSocket(WS_URL);
  } catch (e) {
    console.warn('WebSocket init failed', e);
    return null;
  }

  ws.onopen = () => {
    onOpen && onOpen();
  };

  ws.onmessage = (evt) => {
    try {
      const data = JSON.parse(evt.data);
      onMessage && onMessage(data);
    } catch (e) {
      // sometimes server sends plain text
      onMessage && onMessage({ raw: evt.data });
    }
  };

  ws.onclose = (evt) => {
    onClose && onClose(evt);
    // try reconnect after short delay
    setTimeout(() => {
      createWebSocket(onMessage, onOpen, onClose);
    }, 3000);
  };

  ws.onerror = (err) => {
    console.warn('WS error', err.message);
  };

  return ws;
}
