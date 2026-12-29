export function makeRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 4; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export function peerIdForRoom(code) {
  return `abhiram-riichi-${code.toUpperCase()}`;
}

export function createHostPeer(code, { onReady, onConnection, onError }) {
  const peer = new Peer(peerIdForRoom(code));
  peer.on('open', () => onReady());
  peer.on('connection', (conn) => onConnection(conn));
  peer.on('error', (err) => onError(err));
  return peer;
}

export function connectGuestPeer(code, name, { onJoined, onState, onChat, onError, onClose }) {
  const peer = new Peer();
  let conn = null;

  peer.on('open', () => {
    conn = peer.connect(peerIdForRoom(code), { reliable: true });
    conn.on('open', () => conn.send({ type: 'join', name }));
    conn.on('data', (data) => {
      if (data.type === 'error') onError(new Error(data.message));
      else if (data.type === 'joined') onJoined(data);
      else if (data.type === 'state') onState(data.state);
      else if (data.type === 'chat') onChat(data);
    });
    conn.on('close', () => onClose());
  });

  peer.on('error', (err) => onError(err));

  return {
    send: (msg) => {
      if (conn && conn.open) conn.send(msg);
    },
    destroy: () => peer.destroy()
  };
}
