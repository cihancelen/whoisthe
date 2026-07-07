/**
 * Case Files relay sunucusu — otoriter aksiyon sıralayıcı.
 * Teknik not: Sunucu oyun kuralı bilmez; tek işi oda tutmak, aksiyonları
 * geldiği sırayla TÜM istemcilere (gönderen dahil) yayınlamak ve geç
 * katılana host'un başlangıç snapshot'ı + aksiyon log'unu vermektir.
 * Her istemci aynı sıralı akışı aynı deterministik reducer'dan geçirdiği
 * için state replikasyonu bedavadır (bkz. docs/ARCHITECTURE.md §3).
 *
 * Çalıştırma: npm run relay  (varsayılan port 8787, PORT env ile değişir)
 */

import { WebSocketServer } from 'ws';

const PORT = Number(process.env.PORT ?? 8787);
/** Karışması zor alfabe: 0/O, 1/I yok. */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PLAYER_HUES = [210, 8, 130, 275, 45, 330];
const MAX_NAME = 24;

/** code -> { caseId, state, log, players: Map, clients: Map, nextIdx } */
const rooms = new Map();

const wss = new WebSocketServer({ port: PORT });
console.log(`[relay] dinleniyor: ws://localhost:${PORT}`);

function makeCode() {
  let code;
  do {
    code = Array.from({ length: 4 }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join('');
  } while (rooms.has(code));
  return code;
}

function broadcast(room, obj, exceptId = null) {
  const raw = JSON.stringify(obj);
  for (const [id, client] of room.clients) {
    if (id !== exceptId && client.readyState === 1) client.send(raw);
  }
}

wss.on('connection', (ws) => {
  let room = null;
  let player = null;
  const send = (obj) => ws.readyState === 1 && ws.send(JSON.stringify(obj));

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    if (msg.t === 'create' && !room) {
      const code = makeCode();
      player = { id: 'p1', name: String(msg.name || 'Dedektif').slice(0, MAX_NAME), hue: PLAYER_HUES[0] };
      room = {
        code,
        caseId: String(msg.caseId || ''),
        state: msg.state ?? null,
        log: [],
        players: new Map([[player.id, player]]),
        clients: new Map([[player.id, ws]]),
        nextIdx: 2,
      };
      rooms.set(code, room);
      send({ t: 'created', code, player });
      console.log(`[relay] oda kuruldu: ${code} (${room.caseId}) — ${player.name}`);
      return;
    }

    if (msg.t === 'join' && !room) {
      const target = rooms.get(String(msg.code || '').toUpperCase());
      if (!target) {
        send({ t: 'error', code: 'room-not-found' });
        return;
      }
      room = target;
      const idx = room.nextIdx++;
      player = {
        id: `p${idx}`,
        name: String(msg.name || 'Dedektif').slice(0, MAX_NAME),
        hue: PLAYER_HUES[(idx - 1) % PLAYER_HUES.length],
      };
      room.players.set(player.id, player);
      room.clients.set(player.id, ws);
      send({
        t: 'joined',
        code: room.code,
        player,
        caseId: room.caseId,
        state: room.state,
        log: room.log,
        players: [...room.players.values()],
      });
      broadcast(room, { t: 'player', kind: 'join', player }, player.id);
      console.log(`[relay] katılım: ${room.code} — ${player.name}`);
      return;
    }

    if (msg.t === 'action' && room && player && msg.action && typeof msg.action === 'object') {
      // Otoriter sıra: geliş sırası = uygulanma sırası; `by` sunucuda damgalanır.
      const action = { ...msg.action, by: player.id };
      room.log.push(action);
      broadcast(room, { t: 'action', action });
      return;
    }

    if (msg.t === 'presence' && room && player && msg.pos && typeof msg.pos === 'object') {
      // Geçici veri: log'a YAZILMAZ, yalnızca diğerlerine akar (konum/yön).
      broadcast(room, { t: 'presence', player, pos: msg.pos }, player.id);
    }
  });

  ws.on('close', () => {
    if (!room || !player) return;
    room.clients.delete(player.id);
    room.players.delete(player.id);
    broadcast(room, { t: 'player', kind: 'leave', player });
    if (room.clients.size === 0) {
      rooms.delete(room.code);
      console.log(`[relay] oda kapandı: ${room.code}`);
    }
  });
});
