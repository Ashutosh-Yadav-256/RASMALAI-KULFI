import http from 'node:http';
import { RealtimeGames, LIVE_GAMES } from './realtimeGames.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { RasmalaiDatabase } from './db.js';
import { JIGSAW_CATALOG, JIGSAW_PACKS, getJigsawPuzzleById, getJigsawPuzzlesByPack } from '../frontend/jigsawCatalog.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
};

const rateLimits = new Map();
const MAX_RATE_LIMIT_KEYS = 5000;

function pruneRateLimits() {
  const now = Date.now();
  for (const [key, timestamps] of rateLimits.entries()) {
    const valid = timestamps.filter(t => now - t < 60000);
    if (valid.length === 0) {
      rateLimits.delete(key);
    } else {
      rateLimits.set(key, valid);
    }
  }
}

const rateLimitCleaner = setInterval(pruneRateLimits, 120000);
if (rateLimitCleaner.unref) rateLimitCleaner.unref();

function checkRateLimit(ip, limit = 60, windowMs = 60000) {
  const now = Date.now();
  if (rateLimits.size > MAX_RATE_LIMIT_KEYS) {
    pruneRateLimits();
    if (rateLimits.size > MAX_RATE_LIMIT_KEYS) {
      const iter = rateLimits.keys();
      for (let i = 0; i < 500; i++) {
        const next = iter.next();
        if (next.done) break;
        rateLimits.delete(next.value);
      }
    }
  }
  let timestamps = rateLimits.get(ip) || [];
  timestamps = timestamps.filter(t => now - t < windowMs);
  if (timestamps.length >= limit) {
    rateLimits.set(ip, timestamps);
    return false;
  }
  timestamps.push(now);
  rateLimits.set(ip, timestamps);
  return true;
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-session-token',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, PATCH, OPTIONS',
  'Access-Control-Max-Age': '86400',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY'
};

export function createServerInstance(dbInstance = null) {
  const db = dbInstance || new RasmalaiDatabase();
  const realtimeGames = new RealtimeGames(db);
  const gameInvites = new Map();
  const activeCalls = new Map();

  const roomSockets = new Map();

  const roomOnlineParticipants = new Map();

  const participantSockets = new Map();

  function sendGameState(roomId, id, type = 'GAME_STATE_UPDATED') {
    for (const socket of roomSockets.get(roomId) || []) {
      if (socket.readyState !== WebSocket.OPEN || !socket.participantId) continue;
      socket.send(JSON.stringify({ type, snapshot: realtimeGames.get(id, socket.participantId) }));
    }
  }

  function closeParticipantSockets(participantId, code = 4001, reason = 'Participant session revoked') {
    const sockets = participantSockets.get(participantId);
    if (!sockets) return;
    for (const ws of [...sockets]) {
      try {
        ws.send(JSON.stringify({ type: 'ERROR', code: 'REVOKED', message: reason }));
        ws.close(code, reason);
      } catch {}
    }
    participantSockets.delete(participantId);
  }

  function closeRoomSockets(roomId, code = 4000, reason = 'Room closed') {
    const clients = roomSockets.get(roomId);
    if (!clients) return;
    for (const ws of [...clients]) {
      try {
        ws.send(JSON.stringify({ type: 'ERROR', code: 'ROOM_CLOSED', message: reason }));
        ws.close(code, reason);
      } catch {}
    }
    roomSockets.delete(roomId);
    roomOnlineParticipants.delete(roomId);
  }

  function getRoomOnlineParticipantIds(roomId) {
    const pMap = roomOnlineParticipants.get(roomId);
    if (!pMap) return [];
    const online = [];
    for (const [pid, sockets] of pMap.entries()) {
      let hasOpen = false;
      for (const s of sockets) {
        if (s.readyState === WebSocket.OPEN) {
          hasOpen = true;
          break;
        }
      }
      if (hasOpen) online.push(pid);
    }
    return online;
  }

  function broadcastPresence(roomId) {
    const onlineParticipantIds = getRoomOnlineParticipantIds(roomId);
    broadcastToRoom(roomId, {
      type: 'PRESENCE_STATE',
      onlineParticipantIds,
      timestamp: Date.now()
    });
  }

  function broadcastToRoom(roomId, payload, excludeWs = null) {
    const dedicated = [
      ['OBJECT_GUESS_', 'guess_my_object', 'object-guess/rooms', payload.ogRoomId],
      ['GUESS_NUMBER_', 'guess_my_number', 'guess-number/rooms', payload.gnRoomId],
      ['MINI_SUDOKU_', 'mini_sudoku', 'mini-sudoku/rooms', payload.msRoomId],
      ['ALOO_GOLF_', 'aloo_golf', 'aloo-golf/matches', payload.matchId],
      ['SPEED_CHESS_', 'chess', 'speed-chess/matches', payload.matchId],
      ['HANGMAN_', 'hangman', 'love-hangman/rounds', payload.roundId],
      ['JIGSAW_', 'jigsaw', 'jigsaw/sessions', payload.sessionId],
      ['LUDO_', 'ludo_duel', 'ludo/matches', payload.matchId],
      ['PENALTY_', 'penalty', 'penalty/matches', payload.matchId],
      ['BASKETBALL_', 'basketball_rivalry', 'basketball/matches', payload.matchId]
    ].find(([prefix,,, id]) => payload.type.startsWith(prefix) && id);
    if (dedicated && (payload.snapshot || payload.result?.snapshot)) {
      realtimeGames.linkDedicated(roomId, dedicated[1], `/api/games/${dedicated[2]}/${encodeURIComponent(dedicated[3])}`);
    }
    const clients = roomSockets.get(roomId);
    if (!clients) return;
    for (const ws of clients) {
      if (ws !== excludeWs && ws.readyState === WebSocket.OPEN) {
        try {
          let personalized = payload;
          if (ws.participantId && (payload.snapshot || payload.result?.snapshot)) {
            const getters = [
              ['OBJECT_GUESS_', 'getObjectGuessRoomSnapshot', payload.ogRoomId || payload.snapshot?.roomId],
              ['GUESS_NUMBER_', 'getGuessNumberRoomSnapshot', payload.gnRoomId || payload.snapshot?.roomId],
              ['MINI_SUDOKU_', 'getMiniSudokuRoomSnapshot', payload.msRoomId || payload.snapshot?.roomId],
              ['ALOO_GOLF_', 'getAlooGolfSnapshot', payload.matchId],
              ['SPEED_CHESS_', 'getSpeedChessSnapshot', payload.matchId],
              ['HANGMAN_', 'getLoveHangmanSnapshot', payload.roundId || payload.snapshot?.round?.roundId || payload.result?.snapshot?.round?.roundId],
              ['JIGSAW_', 'getJigsawSnapshot', payload.sessionId],
              ['LUDO_', 'getLudoSnapshot', payload.matchId],
              ['PENALTY_', 'getPenaltySnapshot', payload.matchId],
              ['BASKETBALL_', 'getBasketballSnapshot', payload.matchId]
            ];
            const match = getters.find(([prefix]) => payload.type.startsWith(prefix));
            if (match && match[2]) {
              const snapshot = db[match[1]](match[2], ws.participantId);
              personalized = payload.snapshot ? { ...payload, snapshot } : { ...payload, result: { ...payload.result, snapshot } };
            }
          }
          ws.send(JSON.stringify(personalized));
        } catch (e) {
          console.warn('WS broadcast error', e);
        }
      }
    }
  }

  function readJson(req, maxBytes = 2 * 1024 * 1024) {
    return new Promise((resolve, reject) => {
      let totalBytes = 0;
      const chunks = [];
      let settled = false;

      function fail(err, statusCode) {
        if (settled) return;
        settled = true;
        err.statusCode = statusCode;
        req.removeAllListeners('data');
        req.removeAllListeners('end');
        try { req.pause(); } catch {}
        try { req.destroy(); } catch {}
        reject(err);
      }

      req.on('data', chunk => {
        if (settled) return;
        totalBytes += chunk.length;
        if (totalBytes > maxBytes) {
          const err = new Error('Payload too large');
          err.code = 'PAYLOAD_TOO_LARGE';
          fail(err, 413);
          return;
        }
        chunks.push(chunk);
      });

      req.on('end', () => {
        if (settled) return;
        settled = true;
        const raw = Buffer.concat(chunks).toString('utf8').trim();
        if (!raw) return resolve({});
        try {
          resolve(JSON.parse(raw));
        } catch (syntaxErr) {
          syntaxErr.statusCode = 400;
          syntaxErr.code = 'MALFORMED_JSON';
          reject(syntaxErr);
        }
      });

      req.on('error', err => {
        if (settled) return;
        settled = true;
        reject(err);
      });
    });
  }

  function sendJson(res, statusCode, data, extraHeaders = {}) {
    let payload = data;
    if (statusCode >= 400 || (data && typeof data === 'object' && data.error)) {
      payload = {
        error: data?.error || (statusCode === 404 ? 'NOT_FOUND' : statusCode === 401 ? 'UNAUTHORIZED' : statusCode === 403 ? 'FORBIDDEN' : statusCode === 400 ? 'VALIDATION_ERROR' : 'INTERNAL_ERROR'),
        message: data?.message || (statusCode === 404 ? 'Resource not found' : 'An error occurred'),
        requestId: res.req?.id || ('req_' + crypto.randomUUID().slice(0, 12)),
        ...(data || {})
      };
    }

    res.writeHead(statusCode, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'Pragma': 'no-cache',
      ...CORS_HEADERS,
      ...extraHeaders
    });
    res.end(JSON.stringify(payload));
  }

  function getBearerToken(req) {
    const auth = req.headers['authorization'];
    if (auth && auth.startsWith('Bearer ')) return auth.slice(7).trim();
    if (req.headers['x-session-token']) return req.headers['x-session-token'].trim();
    return null;
  }

  let cachedMeteredIceServers = null;
  let cachedMeteredTimestamp = 0;

  async function handleTurnCredentials(req, res) {
    const now = Date.now();
    if (cachedMeteredIceServers && (now - cachedMeteredTimestamp < 10 * 60 * 1000)) {
      return sendJson(res, 200, cachedMeteredIceServers);
    }

    const baseIceServers = [
      { urls: 'stun:stun.relay.metered.ca:80' },
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ];

    if (process.env.STATIC_TURN_USERNAME && process.env.STATIC_TURN_CREDENTIAL) {
      baseIceServers.push(
        {
          urls: 'turn:global.relay.metered.ca:80',
          username: process.env.STATIC_TURN_USERNAME,
          credential: process.env.STATIC_TURN_CREDENTIAL
        },
        {
          urls: 'turns:global.relay.metered.ca:443?transport=tcp',
          username: process.env.STATIC_TURN_USERNAME,
          credential: process.env.STATIC_TURN_CREDENTIAL
        }
      );
    }

    const apiKey = process.env.METERED_API_KEY;
    if (apiKey) {
      try {
        const response = await fetch(`https://rasmalai.metered.live/api/v1/turn/credentials?apiKey=${apiKey}`, {
          signal: AbortSignal.timeout(3000)
        });
        if (response.ok) {
          const iceServers = await response.json();
          if (Array.isArray(iceServers) && iceServers.length > 0) {
            cachedMeteredIceServers = iceServers;
            cachedMeteredTimestamp = now;
            return sendJson(res, 200, iceServers);
          }
        }
      } catch (err) {
        console.warn('Metered dynamic TURN fetch note:', err.message);
      }
    }

    cachedMeteredIceServers = baseIceServers;
    cachedMeteredTimestamp = now;
    return sendJson(res, 200, baseIceServers);
  }

  const server = http.createServer(async (req, res) => {
    req.id = 'req_' + crypto.randomUUID().slice(0, 12);
    res.req = req;
    const ip = req.socket.remoteAddress || '127.0.0.1';

    if (process.env.NODE_ENV === 'production' && req.headers['x-forwarded-proto'] === 'http') {
      res.writeHead(301, {
        'Location': `https://${req.headers.host}${req.url}`,
        'Strict-Transport-Security': 'max-age=31536000; includeSubDomains'
      });
      res.end();
      return;
    }

    if (req.method === 'OPTIONS') {
      res.writeHead(204, CORS_HEADERS);
      res.end();
      return;
    }

    const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = urlObj.pathname;

    if (req.method === 'GET' && pathname === '/health/live') {
      return sendJson(res, 200, {
        status: 'live',
        uptime: process.uptime()
      });
    }

    if (req.method === 'GET' && pathname === '/health/ready') {
      try {
        db.db.prepare('SELECT 1').get();
        return sendJson(res, 200, {
          status: 'ready',
          db: 'connected'
        });
      } catch (err) {
        return sendJson(res, 503, {
          status: 'not_ready',
          error: err.message
        });
      }
    }

    if (pathname.startsWith('/api/')) {
      try {

        if (req.method === 'POST' && pathname === '/api/rooms') {
          if (!checkRateLimit(ip, 20, 60000)) {
            return sendJson(res, 429, { error: 'RATE_LIMITED', message: 'Too many room creations' });
          }
          const body = await readJson(req);
          const roomResult = db.createRoom(body.displayName || 'Host', {
            avatar: body.avatar || null,
            relationshipStage: body.relationshipStage || body.relationshipStatus || null,
            betterHalfName: body.betterHalfName || null
          });
          const host = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`;
          const proto = req.headers['x-forwarded-proto'] || 'http';
          const inviteLink = `${proto}://${host}/?invite=${encodeURIComponent(roomResult.inviteToken)}`;

          return sendJson(res, 201, {
            roomId: roomResult.roomId,
            hostToken: roomResult.hostSessionToken,
            hostParticipantId: roomResult.hostParticipantId,
            hostDisplayName: roomResult.hostDisplayName,
            hostAvatar: roomResult.hostAvatar,
            betterHalfName: roomResult.betterHalfName,
            relationshipStage: roomResult.relationshipStage,
            inviteToken: roomResult.inviteToken,
            inviteLink,
            expiresAt: roomResult.expiresAt
          });
        }

        if (req.method === 'GET' && pathname === '/api/invites/preview') {
          const token = urlObj.searchParams.get('token');
          const preview = db.getInvitePreview(token);
          const statusMap = {
            'INVITE_NOT_FOUND': 404,
            'ROOM_CLOSED': 410,
            'INVITE_EXPIRED': 410,
            'INVITE_REVOKED': 410,
            'INVITE_ALREADY_CLAIMED': 409,
            'ROOM_FULL': 409
          };
          const httpStatus = preview.valid ? 200 : (statusMap[preview.code] || 400);
          return sendJson(res, httpStatus, preview);
        }

        if (req.method === 'POST' && pathname === '/api/invites/claim') {
          if (!checkRateLimit(ip, 30, 60000)) {
            return sendJson(res, 429, { error: 'RATE_LIMITED', message: 'Too many claim attempts' });
          }
          const body = await readJson(req);
          try {
            const claimResult = db.claimInvite(body.inviteToken, body.displayName || 'Guest', {
              avatar: body.avatar || null
            });

            broadcastToRoom(claimResult.roomId, {
              type: 'PARTICIPANT_JOINED',
              participant: {
                id: claimResult.guestParticipantId,
                displayName: claimResult.guestDisplayName,
                avatar: claimResult.guestAvatar,
                role: 'guest'
              }
            });

            return sendJson(res, 200, {
              roomId: claimResult.roomId,
              guestToken: claimResult.guestSessionToken,
              guestParticipantId: claimResult.guestParticipantId,
              guestDisplayName: claimResult.guestDisplayName,
              guestAvatar: claimResult.guestAvatar,
              hostDisplayName: claimResult.hostDisplayName,
              hostAvatar: claimResult.hostAvatar
            });
          } catch (claimErr) {
            const status = claimErr.statusCode || 400;
            return sendJson(res, status, {
              error: claimErr.code || 'CLAIM_FAILED',
              message: claimErr.message
            });
          }
        }

        if (req.method === 'GET' && pathname === '/api/turn-credentials') {
          return handleTurnCredentials(req, res);
        }

        if (req.method === 'GET' && pathname === '/api/games/jigsaw/puzzles') {
          try {
            const packId = urlObj.searchParams.get('packId');
            const category = urlObj.searchParams.get('category');
            const search = (urlObj.searchParams.get('search') || '').toLowerCase().trim();

            let puzzles = JIGSAW_CATALOG;
            if (packId && packId !== 'all') {
              puzzles = puzzles.filter(p => p.packId === packId);
            }
            if (category && category !== 'all') {
              puzzles = puzzles.filter(p => p.category === category);
            }
            if (search) {
              puzzles = puzzles.filter(p =>
                p.title.toLowerCase().includes(search) ||
                p.description.toLowerCase().includes(search)
              );
            }

            return sendJson(res, 200, {
              packs: JIGSAW_PACKS,
              total: puzzles.length,
              puzzles
            });
          } catch (err) {
            return sendJson(res, 500, { error: 'CATALOG_ERROR', message: err.message });
          }
        }

        if (req.method === 'GET' && pathname.startsWith('/api/games/jigsaw/puzzles/')) {
          try {
            const pId = pathname.slice('/api/games/jigsaw/puzzles/'.length);
            const puzzle = getJigsawPuzzleById(pId);
            if (!puzzle) {
              return sendJson(res, 404, { error: 'NOT_FOUND', message: 'Puzzle not found' });
            }
            return sendJson(res, 200, puzzle);
          } catch (err) {
            return sendJson(res, 500, { error: 'PUZZLE_ERROR', message: err.message });
          }
        }

        const sessionToken = getBearerToken(req);
        if (!sessionToken) {
          return sendJson(res, 401, { error: 'SESSION_REQUIRED', message: 'Authorization header with Bearer token required' });
        }

        const session = db.authenticateSession(sessionToken);
        if (!session || session.error) {
          const status = session?.statusCode || 401;
          const code = session?.error || 'SESSION_REQUIRED';
          return sendJson(res, status, { error: code, message: 'Invalid or revoked session' });
        }

        const roomMatch = pathname.match(/^\/api\/rooms\/([^/]+)$/);
        if (req.method === 'GET' && roomMatch) {
          const roomId = roomMatch[1];
          if (session.roomId !== roomId) {
            return sendJson(res, 403, { error: 'ROOM_ACCESS_DENIED', message: 'Not authorized for this room' });
          }

          const details = db.getRoomDetails(roomId, session.participantId);
          if (!details) {
            return sendJson(res, 404, { error: 'ROOM_NOT_FOUND', message: 'Room not found' });
          }
          return sendJson(res, 200, details);
        }

        const presenceMatch = pathname.match(/^\/api\/rooms\/([^/]+)\/presence$/);
        if (req.method === 'GET' && presenceMatch) {
          const roomId = presenceMatch[1];
          if (session.roomId !== roomId) {
            return sendJson(res, 403, { error: 'ROOM_ACCESS_DENIED', message: 'Not authorized for this room' });
          }
          const onlineParticipantIds = getRoomOnlineParticipantIds(roomId);
          return sendJson(res, 200, { onlineParticipantIds });
        }

        const messagesMatch = pathname.match(/^\/api\/rooms\/([^/]+)\/messages$/);
        if (req.method === 'GET' && messagesMatch) {
          const roomId = messagesMatch[1];
          if (session.roomId !== roomId) {
            return sendJson(res, 403, { error: 'ROOM_ACCESS_DENIED', message: 'Not authorized for this room' });
          }

          const limit = parseInt(urlObj.searchParams.get('limit') || '50', 10);
          const beforeSeq = urlObj.searchParams.get('beforeSeq') ? parseInt(urlObj.searchParams.get('beforeSeq'), 10) : null;
          const messages = db.getMessages(roomId, session.participantId, { limit, beforeSeq });
          return sendJson(res, 200, { messages });
        }

        if (req.method === 'POST' && messagesMatch) {
          const roomId = messagesMatch[1];
          if (session.roomId !== roomId) {
            return sendJson(res, 403, { error: 'ROOM_ACCESS_DENIED', message: 'Not authorized for this room' });
          }
          if (!checkRateLimit(`${session.participantId}:chat`, 60)) return sendJson(res, 429, { error: 'RATE_LIMITED', message: 'Too many messages. Please wait and retry.' });

          const body = await readJson(req);
          const clientMessageId = body.clientMessageId || ('cmsg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8));

          try {
            const saved = db.saveMessage(roomId, session.participantId, clientMessageId, body.text);

            if (!saved.isDuplicate) {
              broadcastToRoom(roomId, {
                type: 'CHAT_MESSAGE',
                message: saved
              });
            }

            return sendJson(res, 201, saved);
          } catch (sendErr) {
            const status = sendErr.statusCode || 400;
            return sendJson(res, status, { error: sendErr.code || 'SEND_FAILED', message: sendErr.message });
          }
        }

        const delMessageMatch = pathname.match(/^\/api\/rooms\/([^/]+)\/messages\/([^/]+)$/);
        if (req.method === 'DELETE' && delMessageMatch) {
          const roomId = delMessageMatch[1];
          const messageId = delMessageMatch[2];
          if (session.roomId !== roomId) {
            return sendJson(res, 403, { error: 'ROOM_ACCESS_DENIED', message: 'Not authorized for this room' });
          }

          try {
            const delResult = db.deleteMessage(roomId, session.participantId, messageId);
            broadcastToRoom(roomId, {
              type: 'MESSAGE_DELETED',
              messageId,
              deletedAt: delResult.deletedAt
            });
            return sendJson(res, 200, delResult);
          } catch (delErr) {
            const status = delErr.statusCode || 400;
            return sendJson(res, status, { error: delErr.code || 'DELETE_FAILED', message: delErr.message });
          }
        }

        const rotateInviteMatch = pathname.match(/^\/api\/rooms\/([^/]+)\/invites$/);
        if (req.method === 'POST' && rotateInviteMatch) {
          const roomId = rotateInviteMatch[1];
          if (session.roomId !== roomId) {
            return sendJson(res, 403, { error: 'ROOM_ACCESS_DENIED', message: 'Not authorized for this room' });
          }

          try {
            const rotateResult = db.rotateInvite(roomId, session.participantId);
            const host = req.headers.host || `localhost:${PORT}`;
            const proto = req.headers['x-forwarded-proto'] || 'http';
            const inviteLink = `${proto}://${host}/?invite=${encodeURIComponent(rotateResult.inviteToken)}`;
            return sendJson(res, 200, {
              inviteToken: rotateResult.inviteToken,
              inviteLink,
              expiresAt: rotateResult.expiresAt
            });
          } catch (rErr) {
            const status = rErr.statusCode || 400;
            return sendJson(res, status, { error: rErr.code || 'ROTATE_FAILED', message: rErr.message });
          }
        }

        const revokeInviteMatch = pathname.match(/^\/api\/rooms\/([^/]+)\/invites\/revoke$/);
        if (req.method === 'POST' && revokeInviteMatch) {
          const roomId = revokeInviteMatch[1];
          if (session.roomId !== roomId) {
            return sendJson(res, 403, { error: 'ROOM_ACCESS_DENIED', message: 'Not authorized for this room' });
          }

          try {
            db.revokeInvite(roomId, session.participantId);
            const guest = db.db.prepare('SELECT id FROM participants WHERE room_id = ? AND role = "guest"').get(roomId);
            if (guest && guest.id) {
              closeParticipantSockets(guest.id, 4001, 'Invite revoked');
            }
            return sendJson(res, 200, { success: true });
          } catch (revErr) {
            const status = revErr.statusCode || 400;
            return sendJson(res, status, { error: revErr.code || 'REVOKE_FAILED', message: revErr.message });
          }
        }

        const closeMatch = pathname.match(/^\/api\/rooms\/([^/]+)\/close$/);
        if (req.method === 'POST' && closeMatch) {
          const roomId = closeMatch[1];
          if (session.roomId !== roomId) {
            return sendJson(res, 403, { error: 'ROOM_ACCESS_DENIED', message: 'Not authorized for this room' });
          }

          try {
            db.closeRoom(roomId, session.participantId);
            broadcastToRoom(roomId, { type: 'ROOM_CLOSED' });
            closeRoomSockets(roomId, 4000, 'Room closed');
            return sendJson(res, 200, { success: true });
          } catch (cErr) {
            const status = cErr.statusCode || 400;
            return sendJson(res, status, { error: cErr.code || 'CLOSE_FAILED', message: cErr.message });
          }
        }

        const leaveMatch = pathname.match(/^\/api\/rooms\/([^/]+)\/leave$/);
        if (req.method === 'POST' && leaveMatch) {
          const roomId = leaveMatch[1];
          if (session.roomId !== roomId) {
            return sendJson(res, 403, { error: 'ROOM_ACCESS_DENIED', message: 'Not authorized for this room' });
          }

          try {
            const leaveResult = db.leaveRoom(roomId, session.participantId);
            broadcastToRoom(roomId, {
              type: 'PARTICIPANT_LEFT',
              participantId: session.participantId,
              role: leaveResult.role
            });
            closeParticipantSockets(session.participantId, 4001, 'Participant left room');
            return sendJson(res, 200, { success: true });
          } catch (lErr) {
            const status = lErr.statusCode || 400;
            return sendJson(res, status, { error: lErr.code || 'LEAVE_FAILED', message: lErr.message });
          }
        }

        const exportMatch = pathname.match(/^\/api\/rooms\/([^/]+)\/export$/);
        if (req.method === 'GET' && exportMatch) {
          const roomId = exportMatch[1];
          if (session.roomId !== roomId) {
            return sendJson(res, 403, { error: 'ROOM_ACCESS_DENIED', message: 'Not authorized for this room' });
          }

          try {
            const exportData = db.exportRoomData(roomId, session.participantId);
            const filename = `rasmalai_memories_${roomId.replace(/[^a-zA-Z0-9_-]/g, '')}_${Date.now()}.json`;
            res.writeHead(200, {
              'Content-Type': 'application/json; charset=utf-8',
              'Content-Disposition': `attachment; filename="${filename}"`,
              'Access-Control-Allow-Origin': '*'
            });
            res.end(JSON.stringify(exportData, null, 2));
            return;
          } catch (eErr) {
            const status = eErr.statusCode || 400;
            return sendJson(res, status, { error: eErr.code || 'EXPORT_FAILED', message: eErr.message });
          }
        }

        const detachMatch = pathname.match(/^\/api\/rooms\/([^/]+)\/detach$/);
        if (req.method === 'POST' && detachMatch) {
          const roomId = detachMatch[1];
          if (session.roomId !== roomId) {
            return sendJson(res, 403, { error: 'ROOM_ACCESS_DENIED', message: 'Not authorized for this room' });
          }

          try {
            const body = await readJson(req).catch(() => ({}));
            const wipeData = !!body.wipeData;
            const detachResult = db.detachRoom(roomId, session.participantId, { wipeData });

            broadcastToRoom(roomId, {
              type: 'ROOM_DETACHED',
              detachedBy: session.participantId,
              wiped: wipeData
            });

            closeRoomSockets(roomId, 4000, 'Room detached');

            return sendJson(res, 200, detachResult);
          } catch (dErr) {
            const status = dErr.statusCode || 400;
            return sendJson(res, status, { error: dErr.code || 'DETACH_FAILED', message: dErr.message });
          }
        }

        if (req.method === 'GET' && pathname === '/api/games/current') {
          return sendJson(res, 200, { snapshot: realtimeGames.current(session.roomId, session.participantId) });
        }
        const liveMatch = pathname.match(/^\/api\/games\/live\/([^/]+)(\/commands)?$/);
        if (liveMatch) {
          try {
            if (req.method === 'GET' && !liveMatch[2]) return sendJson(res, 200, realtimeGames.get(liveMatch[1], session.participantId));
            if (req.method === 'POST' && liveMatch[2]) {
              if (!checkRateLimit(`${session.participantId}:game`, 600)) return sendJson(res, 429, { error: 'RATE_LIMITED', message: 'Too many game actions. Please wait and retry.' });
              const result = realtimeGames.apply(liveMatch[1], session.participantId, await readJson(req));
              if (!result.duplicate) sendGameState(result.snapshot.roomId, liveMatch[1]);
              return sendJson(res, 200, result);
            }
          } catch (error) { return sendJson(res, error.statusCode || 400, { error: error.code, message: error.message }); }
        }

        if (req.method === 'POST' && pathname === '/api/games/sessions') {
          try {
            const body = await readJson(req);
            const { gameId, gameMode, rounds, totalRounds, metadata } = body;
            if (!gameId) {
              return sendJson(res, 400, { error: 'INVALID_GAME_ID', message: 'gameId is required' });
            }

            const snapshot = db.createGameSession(session.roomId, session.participantId, {
              gameId,
              gameMode,
              rounds,
              totalRounds,
              metadata
            });

            broadcastToRoom(session.roomId, {
              type: 'GAME_SESSION_STARTED',
              sessionId: snapshot.id,
              gameId: snapshot.gameId,
              gameMode: snapshot.gameMode,
              createdBy: session.participantId,
              createdByName: session.displayName
            });

            return sendJson(res, 201, snapshot);
          } catch (gErr) {
            const status = gErr.statusCode || 400;
            return sendJson(res, status, { error: gErr.code || 'CREATE_SESSION_FAILED', message: gErr.message });
          }
        }

        const sessionGetMatch = pathname.match(/^\/api\/games\/sessions\/([^/]+)$/);
        if (req.method === 'GET' && sessionGetMatch) {
          const targetSessionId = sessionGetMatch[1];
          try {
            const snapshot = db.getGameSessionSnapshot(targetSessionId, session.participantId);
            return sendJson(res, 200, snapshot);
          } catch (sErr) {
            const status = sErr.statusCode || 400;
            return sendJson(res, status, { error: sErr.code || 'GET_SESSION_FAILED', message: sErr.message });
          }
        }

        const submitMatch = pathname.match(/^\/api\/games\/sessions\/([^/]+)\/submit$/);
        if (req.method === 'POST' && submitMatch) {
          const targetSessionId = submitMatch[1];
          try {
            const body = await readJson(req);
            const { roundIndex, payload, idempotencyKey } = body;
            if (roundIndex === undefined || payload === undefined) {
              return sendJson(res, 400, { error: 'INVALID_SUBMISSION', message: 'roundIndex and payload are required' });
            }

            const result = db.submitGameRound(targetSessionId, parseInt(roundIndex, 10), session.participantId, payload, {
              idempotencyKey
            });

            if (result.isRevealed) {
              broadcastToRoom(result.roomId, {
                type: 'GAME_ROUND_REVEALED',
                sessionId: targetSessionId,
                roundIndex: result.roundIndex,
                roundId: result.roundId,
                submissions: result.submissions,
                isGameComplete: result.isGameComplete
              });

              if (result.isGameComplete) {
                broadcastToRoom(result.roomId, {
                  type: 'GAME_SESSION_COMPLETED',
                  sessionId: targetSessionId
                });
              }
            } else {

              broadcastToRoom(result.roomId, {
                type: 'GAME_ROUND_SUBMITTED',
                sessionId: targetSessionId,
                roundIndex: result.roundIndex,
                participantId: session.participantId,
                participantName: session.displayName
              });
            }

            return sendJson(res, 200, result);
          } catch (subErr) {
            const status = subErr.statusCode || 400;
            return sendJson(res, status, { error: subErr.code || 'SUBMIT_ROUND_FAILED', message: subErr.message });
          }
        }

        const skipMatch = pathname.match(/^\/api\/games\/sessions\/([^/]+)\/skip$/);
        if (req.method === 'POST' && skipMatch) {
          const targetSessionId = skipMatch[1];
          try {
            const body = await readJson(req);
            const { roundIndex, idempotencyKey } = body;

            const result = db.skipGameRound(targetSessionId, parseInt(roundIndex, 10) || 1, session.participantId, {
              idempotencyKey
            });

            if (result.isRevealed) {
              broadcastToRoom(result.roomId, {
                type: 'GAME_ROUND_REVEALED',
                sessionId: targetSessionId,
                roundIndex: result.roundIndex,
                roundId: result.roundId,
                submissions: result.submissions,
                isGameComplete: result.isGameComplete
              });
              if (result.isGameComplete) {
                broadcastToRoom(result.roomId, {
                  type: 'GAME_SESSION_COMPLETED',
                  sessionId: targetSessionId
                });
              }
            } else {
              broadcastToRoom(result.roomId, {
                type: 'GAME_ROUND_SUBMITTED',
                sessionId: targetSessionId,
                roundIndex: result.roundIndex,
                participantId: session.participantId,
                participantName: session.displayName
              });
            }

            return sendJson(res, 200, result);
          } catch (skipErr) {
            const status = skipErr.statusCode || 400;
            return sendJson(res, status, { error: skipErr.code || 'SKIP_ROUND_FAILED', message: skipErr.message });
          }
        }

        if (req.method === 'POST' && pathname === '/api/games/object-guess/rooms') {
          try {
            const body = await readJson(req).catch(() => ({}));
            const coupleRoomId = body.coupleRoomId || session.roomId;
            const snapshot = db.getOrCreateObjectGuessRoom(coupleRoomId, session.participantId);

            broadcastToRoom(session.roomId, {
              type: 'OBJECT_GUESS_ROOM_STATE',
              ogRoomId: snapshot.roomId,
              snapshot
            });

            return sendJson(res, 201, snapshot);
          } catch (ogErr) {
            const status = ogErr.statusCode || 400;
            return sendJson(res, status, { error: ogErr.code || 'OBJECT_GUESS_INIT_FAILED', message: ogErr.message });
          }
        }

        const ogRoomGetMatch = pathname.match(/^\/api\/games\/object-guess\/rooms\/([^/]+)$/);
        if (req.method === 'GET' && ogRoomGetMatch) {
          const ogRoomId = ogRoomGetMatch[1];
          try {
            const snapshot = db.getObjectGuessRoomSnapshot(ogRoomId, session.participantId);
            if (!snapshot) {
              return sendJson(res, 404, { error: 'ROOM_NOT_FOUND', message: 'Object guess room not found' });
            }
            return sendJson(res, 200, snapshot);
          } catch (ogErr) {
            const status = ogErr.statusCode || 400;
            return sendJson(res, status, { error: ogErr.code || 'GET_OG_ROOM_FAILED', message: ogErr.message });
          }
        }

        const ogReadyMatch = pathname.match(/^\/api\/games\/object-guess\/rooms\/([^/]+)\/ready$/);
        if (req.method === 'POST' && ogReadyMatch) {
          const ogRoomId = ogReadyMatch[1];
          try {
            const body = await readJson(req);
            const isReady = (body.isReady !== undefined) ? !!body.isReady : true;
            const snapshot = db.setObjectGuessReady(ogRoomId, session.participantId, isReady);

            broadcastToRoom(session.roomId, {
              type: 'OBJECT_GUESS_READY_CHANGED',
              ogRoomId,
              participantId: session.participantId,
              isReady,
              snapshot
            });

            if (snapshot.currentRound && snapshot.currentRound.status === 'active') {
              broadcastToRoom(session.roomId, {
                type: 'OBJECT_GUESS_ROUND_STARTED',
                ogRoomId,
                roundNumber: snapshot.currentRound.roundNumber
              });
            }

            return sendJson(res, 200, snapshot);
          } catch (ogErr) {
            const status = ogErr.statusCode || 400;
            return sendJson(res, status, { error: ogErr.code || 'SET_READY_FAILED', message: ogErr.message });
          }
        }

        const ogGuessMatch = pathname.match(/^\/api\/games\/object-guess\/rooms\/([^/]+)\/guess$/);
        if (req.method === 'POST' && ogGuessMatch) {
          const ogRoomId = ogGuessMatch[1];
          try {
            const body = await readJson(req);
            const { guess, requestId } = body;
            if (!guess || typeof guess !== 'string') {
              return sendJson(res, 400, { error: 'EMPTY_GUESS', message: 'Put your guess in first, cutie!' });
            }

            const result = db.submitObjectGuess(ogRoomId, session.participantId, guess, { requestId });

            broadcastToRoom(session.roomId, {
              type: 'OBJECT_GUESS_RESULT',
              ogRoomId,
              guesserId: session.participantId,
              guesserName: session.displayName,
              isCorrect: result.isCorrect,
              isWinner: !!result.isWinner,
              winnerParticipantId: result.winnerParticipantId,
              roundStatus: result.roundStatus
            });

            if (result.isWinner) {
              broadcastToRoom(session.roomId, {
                type: 'OBJECT_GUESS_ROUND_COMPLETED',
                ogRoomId,
                winnerParticipantId: result.winnerParticipantId,
                winnerName: session.displayName,
                revealedAssignments: result.snapshot ? result.snapshot.revealedAssignments : null
              });
            }

            return sendJson(res, 200, result);
          } catch (ogErr) {
            const status = ogErr.statusCode || 400;
            return sendJson(res, status, { error: ogErr.code || 'SUBMIT_GUESS_FAILED', message: ogErr.message });
          }
        }

        const ogDeclareMatch = pathname.match(/^\/api\/games\/object-guess\/rooms\/([^/]+)\/declare-winner$/);
        if (req.method === 'POST' && ogDeclareMatch) {
          const ogRoomId = ogDeclareMatch[1];
          try {
            const body = await readJson(req);
            const { winnerParticipantId } = body;

            const result = db.declareObjectGuessWinner(ogRoomId, session.participantId, winnerParticipantId);

            broadcastToRoom(session.roomId, {
              type: 'OBJECT_GUESS_ROUND_COMPLETED',
              ogRoomId,
              winnerParticipantId: result.winnerParticipantId,
              winnerName: result.winnerParticipantId ? (result.winnerParticipantId === session.participantId ? session.displayName : 'Partner') : null,
              isDraw: result.isDraw,
              revealedAssignments: result.snapshot ? result.snapshot.revealedAssignments : null
            });

            return sendJson(res, 200, result);
          } catch (ogErr) {
            const status = ogErr.statusCode || 400;
            return sendJson(res, status, { error: ogErr.code || 'DECLARE_WINNER_FAILED', message: ogErr.message });
          }
        }

        const ogChatMatch = pathname.match(/^\/api\/games\/object-guess\/rooms\/([^/]+)\/chat$/);
        if (req.method === 'POST' && ogChatMatch) {
          const ogRoomId = ogChatMatch[1];
          try {
            const body = await readJson(req);
            const { message } = body;
            if (!checkRateLimit(`${session.participantId}:game-chat`, 60)) return sendJson(res, 429, { error: 'RATE_LIMITED', message: 'Too many game messages. Please wait and retry.' });
            const chatMsg = db.sendObjectGuessChat(ogRoomId, session.participantId, message, body.clientMessageId);

            broadcastToRoom(session.roomId, {
              type: 'OBJECT_GUESS_CHAT_MESSAGE',
              ogRoomId,
              message: chatMsg
            });

            return sendJson(res, 201, chatMsg);
          } catch (ogErr) {
            const status = ogErr.statusCode || 400;
            return sendJson(res, status, { error: ogErr.code || 'CHAT_FAILED', message: ogErr.message });
          }
        }

        const ogRematchMatch = pathname.match(/^\/api\/games\/object-guess\/rooms\/([^/]+)\/rematch$/);
        if (req.method === 'POST' && ogRematchMatch) {
          const ogRoomId = ogRematchMatch[1];
          try {
            const snapshot = db.requestObjectGuessRematch(ogRoomId, session.participantId);

            broadcastToRoom(session.roomId, {
              type: 'OBJECT_GUESS_REMATCH_STARTED',
              ogRoomId,
              requestedBy: session.participantId,
              roundNumber: snapshot.currentRound.roundNumber,
              snapshot
            });

            return sendJson(res, 200, snapshot);
          } catch (ogErr) {
            const status = ogErr.statusCode || 400;
            return sendJson(res, status, { error: ogErr.code || 'REMATCH_FAILED', message: ogErr.message });
          }
        }

        if (req.method === 'POST' && pathname === '/api/games/guess-number/rooms') {
          try {
            const body = await readJson(req).catch(() => ({}));
            const coupleRoomId = body.coupleRoomId || session.roomId;
            const snapshot = db.getOrCreateGuessNumberRoom(coupleRoomId, session.participantId);

            broadcastToRoom(session.roomId, {
              type: 'GUESS_NUMBER_ROOM_STATE',
              gnRoomId: snapshot.roomId,
              snapshot
            });

            return sendJson(res, 201, snapshot);
          } catch (gnErr) {
            const status = gnErr.statusCode || 400;
            return sendJson(res, status, { error: gnErr.code || 'GUESS_NUMBER_INIT_FAILED', message: gnErr.message });
          }
        }

        const gnRoomGetMatch = pathname.match(/^\/api\/games\/guess-number\/rooms\/([^/]+)$/);
        if (req.method === 'GET' && gnRoomGetMatch) {
          const gnRoomId = gnRoomGetMatch[1];
          try {
            const snapshot = db.getGuessNumberRoomSnapshot(gnRoomId, session.participantId);
            if (!snapshot) {
              return sendJson(res, 404, { error: 'ROOM_NOT_FOUND', message: 'Guess number room not found' });
            }
            return sendJson(res, 200, snapshot);
          } catch (gnErr) {
            const status = gnErr.statusCode || 400;
            return sendJson(res, status, { error: gnErr.code || 'GET_GN_ROOM_FAILED', message: gnErr.message });
          }
        }

        const gnSecretMatch = pathname.match(/^\/api\/games\/guess-number\/rooms\/([^/]+)\/secret$/);
        if (req.method === 'POST' && gnSecretMatch) {
          const gnRoomId = gnSecretMatch[1];
          try {
            const body = await readJson(req);
            const { secret } = body;
            const result = db.lockGuessNumberSecret(gnRoomId, session.participantId, secret);

            broadcastToRoom(session.roomId, {
              type: 'GUESS_NUMBER_SECRET_LOCKED',
              gnRoomId,
              participantId: session.participantId,
              participantName: session.displayName,
              roundStarted: result.roundStarted,
              currentTurnParticipantId: result.snapshot?.currentRound?.currentTurnParticipantId
            });

            if (result.roundStarted) {
              broadcastToRoom(session.roomId, {
                type: 'GUESS_NUMBER_ROUND_STARTED',
                gnRoomId,
                roundNumber: result.snapshot?.currentRound?.roundNumber,
                currentTurnParticipantId: result.snapshot?.currentRound?.currentTurnParticipantId
              });
            }

            return sendJson(res, 200, result);
          } catch (gnErr) {
            const status = gnErr.statusCode || 400;
            return sendJson(res, status, { error: gnErr.code || 'LOCK_SECRET_FAILED', message: gnErr.message });
          }
        }

        const gnGuessMatch = pathname.match(/^\/api\/games\/guess-number\/rooms\/([^/]+)\/guess$/);
        if (req.method === 'POST' && gnGuessMatch) {
          const gnRoomId = gnGuessMatch[1];
          try {
            const body = await readJson(req);
            const { guess, requestId } = body;
            const result = db.submitGuessNumberGuess(gnRoomId, session.participantId, guess, requestId);

            broadcastToRoom(session.roomId, {
              type: 'GUESS_NUMBER_RESULT',
              gnRoomId,
              guesserId: session.participantId,
              guesserName: session.displayName,
              guess: result.guess,
              clue: result.clue,
              isClose: result.isClose,
              message: result.message,
              isWinner: !!result.isWinner,
              winnerParticipantId: result.snapshot?.currentRound?.winnerParticipantId,
              currentTurnParticipantId: result.snapshot?.currentRound?.currentTurnParticipantId
            });

            if (result.isWinner) {
              broadcastToRoom(session.roomId, {
                type: 'GUESS_NUMBER_ROUND_COMPLETED',
                gnRoomId,
                winnerParticipantId: session.participantId,
                winnerName: session.displayName,
                revealedSecrets: result.snapshot ? result.snapshot.revealedSecrets : null
              });
            }

            return sendJson(res, 200, result);
          } catch (gnErr) {
            const status = gnErr.statusCode || 400;
            return sendJson(res, status, { error: gnErr.code || 'SUBMIT_GUESS_FAILED', message: gnErr.message });
          }
        }

        const gnChatMatch = pathname.match(/^\/api\/games\/guess-number\/rooms\/([^/]+)\/chat$/);
        if (req.method === 'POST' && gnChatMatch) {
          const gnRoomId = gnChatMatch[1];
          try {
            const body = await readJson(req);
            const { message } = body;
            if (!checkRateLimit(`${session.participantId}:game-chat`, 60)) return sendJson(res, 429, { error: 'RATE_LIMITED', message: 'Too many game messages. Please wait and retry.' });
            const chatMsg = db.sendGuessNumberChat(gnRoomId, session.participantId, message, body.clientMessageId);

            broadcastToRoom(session.roomId, {
              type: 'GUESS_NUMBER_CHAT_MESSAGE',
              gnRoomId,
              message: chatMsg
            });

            return sendJson(res, 201, chatMsg);
          } catch (gnErr) {
            const status = gnErr.statusCode || 400;
            return sendJson(res, status, { error: gnErr.code || 'CHAT_FAILED', message: gnErr.message });
          }
        }

        const gnRematchMatch = pathname.match(/^\/api\/games\/guess-number\/rooms\/([^/]+)\/rematch$/);
        if (req.method === 'POST' && gnRematchMatch) {
          const gnRoomId = gnRematchMatch[1];
          try {
            const result = db.requestGuessNumberRematch(gnRoomId, session.participantId);

            broadcastToRoom(session.roomId, {
              type: 'GUESS_NUMBER_REMATCH_STARTED',
              gnRoomId,
              requestedBy: session.participantId,
              roundNumber: result.roundNumber
            });

            return sendJson(res, 200, result);
          } catch (gnErr) {
            const status = gnErr.statusCode || 400;
            return sendJson(res, status, { error: gnErr.code || 'REMATCH_FAILED', message: gnErr.message });
          }
        }

        if (req.method === 'POST' && pathname === '/api/games/mini-sudoku/rooms') {
          try {
            const body = await readJson(req).catch(() => ({}));
            const coupleRoomId = body.coupleRoomId || session.roomId;
            const snapshot = db.getOrCreateMiniSudokuRoom(coupleRoomId, session.participantId, {
              puzzleId: body.puzzleId || null,
              difficulty: body.difficulty || 'easy',
              mode: body.mode || 'solve_together'
            });

            broadcastToRoom(session.roomId, {
              type: 'MINI_SUDOKU_ROOM_STATE',
              msRoomId: snapshot.roomId,
              snapshot
            });

            return sendJson(res, 201, snapshot);
          } catch (msErr) {
            const status = msErr.statusCode || 400;
            return sendJson(res, status, { error: msErr.code || 'MINI_SUDOKU_INIT_FAILED', message: msErr.message });
          }
        }

        const msRoomGetMatch = pathname.match(/^\/api\/games\/mini-sudoku\/rooms\/([^/]+)$/);
        if (req.method === 'GET' && msRoomGetMatch) {
          const msRoomId = msRoomGetMatch[1];
          try {
            const snapshot = db.getMiniSudokuRoomSnapshot(msRoomId, session.participantId);
            if (!snapshot) {
              return sendJson(res, 404, { error: 'ROOM_NOT_FOUND', message: 'Mini Sudoku room not found' });
            }
            return sendJson(res, 200, snapshot);
          } catch (msErr) {
            const status = msErr.statusCode || 400;
            return sendJson(res, status, { error: msErr.code || 'GET_MS_ROOM_FAILED', message: msErr.message });
          }
        }

        const msMoveMatch = pathname.match(/^\/api\/games\/mini-sudoku\/rooms\/([^/]+)\/move$/);
        if (req.method === 'POST' && msMoveMatch) {
          const msRoomId = msMoveMatch[1];
          try {
            const body = await readJson(req);
            const { moveId, cellIndex, value, expectedRevision } = body;
            const result = db.submitMiniSudokuMove(msRoomId, session.participantId, {
              moveId,
              cellIndex,
              value: (value === null || value === undefined) ? null : parseInt(value, 10),
              expectedRevision
            });

            broadcastToRoom(session.roomId, {
              type: 'MINI_SUDOKU_MOVE_APPLIED',
              msRoomId,
              actorId: session.participantId,
              actorName: session.displayName,
              moveId: result.moveId,
              cellIndex: result.cellIndex,
              value: result.value,
              previousValue: result.previousValue,
              revision: result.revision,
              conflicts: result.conflicts,
              isComplete: result.isComplete,
              snapshot: result.snapshot
            });

            if (result.isComplete) {
              broadcastToRoom(session.roomId, {
                type: 'MINI_SUDOKU_COMPLETED',
                msRoomId,
                completedBy: session.participantId,
                completedByName: session.displayName,
                snapshot: result.snapshot
              });
            }

            return sendJson(res, 200, result);
          } catch (msErr) {
            const status = msErr.statusCode || 400;
            return sendJson(res, status, {
              error: msErr.code || 'SUBMIT_MOVE_FAILED',
              message: msErr.message,
              latestRevision: msErr.latestRevision,
              snapshot: msErr.snapshot
            });
          }
        }

        const msUndoMatch = pathname.match(/^\/api\/games\/mini-sudoku\/rooms\/([^/]+)\/undo$/);
        if (req.method === 'POST' && msUndoMatch) {
          const msRoomId = msUndoMatch[1];
          try {
            const result = db.undoMiniSudokuMove(msRoomId, session.participantId);

            if (result.success) {
              broadcastToRoom(session.roomId, {
                type: 'MINI_SUDOKU_MOVE_REVERTED',
                msRoomId,
                revertedBy: session.participantId,
                revertedByName: session.displayName,
                cellIndex: result.cellIndex,
                revertedValue: result.revertedValue,
                revision: result.revision,
                snapshot: result.snapshot
              });
            }

            return sendJson(res, 200, result);
          } catch (msErr) {
            const status = msErr.statusCode || 400;
            return sendJson(res, status, { error: msErr.code || 'UNDO_FAILED', message: msErr.message });
          }
        }

        const msHintMatch = pathname.match(/^\/api\/games\/mini-sudoku\/rooms\/([^/]+)\/hint$/);
        if (req.method === 'POST' && msHintMatch) {
          const msRoomId = msHintMatch[1];
          try {
            const body = await readJson(req).catch(() => ({}));
            const type = body.type || 'nudge';
            const result = db.requestMiniSudokuHint(msRoomId, session.participantId, { type });

            if (result.applied) {
              broadcastToRoom(session.roomId, {
                type: 'MINI_SUDOKU_MOVE_APPLIED',
                msRoomId,
                actorId: session.participantId,
                actorName: session.displayName,
                cellIndex: result.cellIndex,
                value: result.targetValue,
                revision: result.snapshot?.revision,
                isHint: true,
                isComplete: result.isComplete,
                snapshot: result.snapshot
              });

              if (result.isComplete) {
                broadcastToRoom(session.roomId, {
                  type: 'MINI_SUDOKU_COMPLETED',
                  msRoomId,
                  completedBy: session.participantId,
                  completedByName: session.displayName,
                  snapshot: result.snapshot
                });
              }
            }

            return sendJson(res, 200, result);
          } catch (msErr) {
            const status = msErr.statusCode || 400;
            return sendJson(res, status, { error: msErr.code || 'HINT_FAILED', message: msErr.message });
          }
        }

        const msResetMatch = pathname.match(/^\/api\/games\/mini-sudoku\/rooms\/([^/]+)\/reset$/);
        if (req.method === 'POST' && msResetMatch) {
          const msRoomId = msResetMatch[1];
          try {
            const body = await readJson(req).catch(() => ({}));
            const result = db.resetMiniSudokuRoom(msRoomId, session.participantId, {
              newPuzzleId: body.newPuzzleId || null,
              difficulty: body.difficulty || null
            });

            broadcastToRoom(session.roomId, {
              type: 'MINI_SUDOKU_RESET',
              msRoomId,
              resetBy: session.participantId,
              resetByName: session.displayName,
              snapshot: result.snapshot
            });

            return sendJson(res, 200, result);
          } catch (msErr) {
            const status = msErr.statusCode || 400;
            return sendJson(res, status, { error: msErr.code || 'RESET_FAILED', message: msErr.message });
          }
        }

        const msModeMatch = pathname.match(/^\/api\/games\/mini-sudoku\/rooms\/([^/]+)\/mode$/);
        if (req.method === 'POST' && msModeMatch) {
          const msRoomId = msModeMatch[1];
          try {
            const body = await readJson(req);
            const result = db.changeMiniSudokuMode(msRoomId, session.participantId, body.mode);

            broadcastToRoom(session.roomId, {
              type: 'MINI_SUDOKU_MODE_CHANGED',
              msRoomId,
              mode: body.mode,
              changedBy: session.participantId,
              changedByName: session.displayName,
              snapshot: result.snapshot
            });

            return sendJson(res, 200, result);
          } catch (msErr) {
            const status = msErr.statusCode || 400;
            return sendJson(res, status, { error: msErr.code || 'CHANGE_MODE_FAILED', message: msErr.message });
          }
        }

        const msPresenceMatch = pathname.match(/^\/api\/games\/mini-sudoku\/rooms\/([^/]+)\/presence$/);
        if (req.method === 'POST' && msPresenceMatch) {
          const msRoomId = msPresenceMatch[1];
          try {
            const body = await readJson(req).catch(() => ({}));
            broadcastToRoom(session.roomId, {
              type: 'MINI_SUDOKU_PRESENCE_UPDATED',
              msRoomId,
              participantId: session.participantId,
              participantName: session.displayName,
              selectedCellIndex: body.selectedCellIndex
            }, null);

            return sendJson(res, 200, { success: true });
          } catch (msErr) {
            return sendJson(res, 400, { error: 'PRESENCE_FAILED', message: msErr.message });
          }
        }

        const msChatMatch = pathname.match(/^\/api\/games\/mini-sudoku\/rooms\/([^/]+)\/chat$/);
        if (req.method === 'POST' && msChatMatch) {
          const msRoomId = msChatMatch[1];
          try {
            const body = await readJson(req);
            if (!checkRateLimit(`${session.participantId}:game-chat`, 60)) return sendJson(res, 429, { error: 'RATE_LIMITED', message: 'Too many game messages. Please wait and retry.' });
            const chatMsg = db.sendMiniSudokuChat(msRoomId, session.participantId, body.message, body.clientMessageId);

            broadcastToRoom(session.roomId, {
              type: 'MINI_SUDOKU_CHAT_MESSAGE',
              msRoomId,
              message: chatMsg
            });

            return sendJson(res, 201, chatMsg);
          } catch (msErr) {
            const status = msErr.statusCode || 400;
            return sendJson(res, status, { error: msErr.code || 'CHAT_FAILED', message: msErr.message });
          }
        }

        if (req.method === 'POST' && pathname === '/api/games/aloo-golf/matches') {
          try {
            const body = await readJson(req);
            const matchSnapshot = db.getOrCreateAlooGolfMatch(session.roomId, session.participantId, {
              mode: body.mode || 'couple_match',
              courseIds: body.courseIds || ['sunny_start', 'little_bridge', 'picnic_path']
            });

            broadcastToRoom(session.roomId, {
              type: 'ALOO_GOLF_MATCH_READY',
              matchId: matchSnapshot.matchId,
              snapshot: matchSnapshot
            });

            return sendJson(res, 201, matchSnapshot);
          } catch (agErr) {
            const status = agErr.statusCode || 400;
            return sendJson(res, status, { error: agErr.code || 'MATCH_INIT_FAILED', message: agErr.message });
          }
        }

        const agMatch = pathname.match(/^\/api\/games\/aloo-golf\/matches\/([^/]+)$/);
        if (req.method === 'GET' && agMatch) {
          const matchId = agMatch[1];
          try {
            const snapshot = db.getAlooGolfSnapshot(matchId, session.participantId);
            return sendJson(res, 200, snapshot);
          } catch (agErr) {
            const status = agErr.statusCode || 404;
            return sendJson(res, status, { error: agErr.code || 'MATCH_NOT_FOUND', message: agErr.message });
          }
        }

        const agShotMatch = pathname.match(/^\/api\/games\/aloo-golf\/matches\/([^/]+)\/shot$/);
        if (req.method === 'POST' && agShotMatch) {
          const matchId = agShotMatch[1];
          try {
            const body = await readJson(req);
            const shotResult = db.submitAlooGolfShot(matchId, session.participantId, {
              shotId: body.shotId,
              angle: body.angle,
              power: body.power,
              expectedRevision: body.expectedRevision
            });

            if (!shotResult.success) {
              return sendJson(res, 400, shotResult);
            }
            if (shotResult.idempotent) return sendJson(res, 200, shotResult);

            broadcastToRoom(session.roomId, {
              type: 'ALOO_GOLF_SHOT_RESOLVED',
              matchId,
              participantId: session.participantId,
              shotId: shotResult.shotId,
              angle: body.angle,
              power: body.power,
              trajectory: shotResult.trajectory,
              events: shotResult.events,
              isHoled: shotResult.isHoled,
              strokes: shotResult.strokes,
              revision: shotResult.revision,
              snapshot: shotResult.snapshot
            });

            if (shotResult.snapshot.phase === 'match_result' || shotResult.snapshot.status === 'completed') {
              broadcastToRoom(session.roomId, {
                type: 'ALOO_GOLF_MATCH_COMPLETED',
                matchId,
                matchResult: shotResult.snapshot.matchResult,
                snapshot: shotResult.snapshot
              });
            }

            return sendJson(res, 200, shotResult);
          } catch (agErr) {
            const status = agErr.statusCode || 400;
            return sendJson(res, status, { error: agErr.code || 'SHOT_FAILED', message: agErr.message });
          }
        }

        const agNextHoleMatch = pathname.match(/^\/api\/games\/aloo-golf\/matches\/([^/]+)\/next-hole$/);
        if (req.method === 'POST' && agNextHoleMatch) {
          const matchId = agNextHoleMatch[1];
          try {
            const result = db.advanceAlooGolfHole(matchId, session.participantId);
            broadcastToRoom(session.roomId, {
              type: 'ALOO_GOLF_HOLE_ADVANCED',
              matchId,
              snapshot: result.snapshot
            });
            return sendJson(res, 200, result);
          } catch (agErr) {
            const status = agErr.statusCode || 400;
            return sendJson(res, status, { error: agErr.code || 'NEXT_HOLE_FAILED', message: agErr.message });
          }
        }

        const agRematchMatch = pathname.match(/^\/api\/games\/aloo-golf\/matches\/([^/]+)\/rematch$/);
        if (req.method === 'POST' && agRematchMatch) {
          const matchId = agRematchMatch[1];
          try {
            const result = db.rematchAlooGolf(matchId, session.participantId);
            broadcastToRoom(session.roomId, {
              type: 'ALOO_GOLF_REMATCH',
              matchId,
              snapshot: result.snapshot
            });
            return sendJson(res, 200, result);
          } catch (agErr) {
            const status = agErr.statusCode || 400;
            return sendJson(res, status, { error: agErr.code || 'REMATCH_FAILED', message: agErr.message });
          }
        }

        const agChatMatch = pathname.match(/^\/api\/games\/aloo-golf\/matches\/([^/]+)\/chat$/);
        if (req.method === 'POST' && agChatMatch) {
          const matchId = agChatMatch[1];
          try {
            const body = await readJson(req);
            if (!checkRateLimit(`${session.participantId}:game-chat`, 60)) return sendJson(res, 429, { error: 'RATE_LIMITED', message: 'Too many game messages. Please wait and retry.' });
            const chatMsg = db.sendAlooGolfChat(matchId, session.participantId, body.message, body.clientMessageId);
            broadcastToRoom(session.roomId, {
              type: 'ALOO_GOLF_CHAT_MESSAGE',
              matchId,
              message: chatMsg
            });
            return sendJson(res, 201, chatMsg);
          } catch (agErr) {
            const status = agErr.statusCode || 400;
            return sendJson(res, status, { error: agErr.code || 'CHAT_FAILED', message: agErr.message });
          }
        }

        if (req.method === 'POST' && pathname === '/api/games/speed-chess/matches') {
          try {
            const body = await readJson(req).catch(() => ({}));
            const snapshot = db.getOrCreateSpeedChessMatch(session.roomId, session.participantId, {
              preset: body.preset,
              colorPreference: body.colorPreference
            });

            broadcastToRoom(session.roomId, {
              type: 'SPEED_CHESS_MATCH_READY',
              matchId: snapshot.matchId,
              snapshot
            });

            return sendJson(res, 200, snapshot);
          } catch (scErr) {
            const status = scErr.statusCode || 400;
            return sendJson(res, status, { error: scErr.code || 'MATCH_INIT_FAILED', message: scErr.message });
          }
        }

        const scGetMatch = pathname.match(/^\/api\/games\/speed-chess\/matches\/([^/]+)$/);
        if (req.method === 'GET' && scGetMatch) {
          const matchId = scGetMatch[1];
          try {
            const snapshot = db.getSpeedChessSnapshot(matchId, session.participantId);
            return sendJson(res, 200, snapshot);
          } catch (scErr) {
            const status = scErr.statusCode || 404;
            return sendJson(res, status, { error: scErr.code || 'MATCH_NOT_FOUND', message: scErr.message });
          }
        }

        const scMoveMatch = pathname.match(/^\/api\/games\/speed-chess\/matches\/([^/]+)\/move$/);
        if (req.method === 'POST' && scMoveMatch) {
          const matchId = scMoveMatch[1];
          try {
            const body = await readJson(req);
            const moveResult = db.submitSpeedChessMove(matchId, session.participantId, {
              clientMoveId: body.clientMoveId,
              expectedVersion: body.expectedVersion,
              from: body.from,
              to: body.to,
              promotion: body.promotion
            });

            broadcastToRoom(session.roomId, {
              type: 'SPEED_CHESS_MOVE_ACCEPTED',
              matchId,
              participantId: session.participantId,
              move: moveResult.move,
              snapshot: moveResult.snapshot
            });

            if (moveResult.snapshot.status === 'ended') {
              broadcastToRoom(session.roomId, {
                type: 'SPEED_CHESS_ENDED',
                matchId,
                winnerParticipantId: moveResult.snapshot.winnerParticipantId,
                winnerName: moveResult.snapshot.winnerName,
                resultReason: moveResult.snapshot.resultReason,
                snapshot: moveResult.snapshot
              });
            }

            return sendJson(res, 200, moveResult);
          } catch (scErr) {
            const status = scErr.statusCode || (scErr.code === 'STALE_REVISION' ? 409 : 400);
            return sendJson(res, status, { error: scErr.code || 'MOVE_FAILED', message: scErr.message });
          }
        }

        const scDrawOfferMatch = pathname.match(/^\/api\/games\/speed-chess\/matches\/([^/]+)\/draw-offer$/);
        if (req.method === 'POST' && scDrawOfferMatch) {
          const matchId = scDrawOfferMatch[1];
          try {
            const snapshot = db.offerSpeedChessDraw(matchId, session.participantId);
            broadcastToRoom(session.roomId, {
              type: 'SPEED_CHESS_DRAW_OFFERED',
              matchId,
              offeredBy: session.participantId,
              offeredByName: session.displayName,
              snapshot
            });
            return sendJson(res, 200, snapshot);
          } catch (scErr) {
            const status = scErr.statusCode || 400;
            return sendJson(res, status, { error: scErr.code || 'DRAW_OFFER_FAILED', message: scErr.message });
          }
        }

        const scDrawRespondMatch = pathname.match(/^\/api\/games\/speed-chess\/matches\/([^/]+)\/draw-respond$/);
        if (req.method === 'POST' && scDrawRespondMatch) {
          const matchId = scDrawRespondMatch[1];
          try {
            const body = await readJson(req);
            const snapshot = db.respondSpeedChessDraw(matchId, session.participantId, !!body.accept);
            broadcastToRoom(session.roomId, {
              type: 'SPEED_CHESS_DRAW_RESPONDED',
              matchId,
              accepted: !!body.accept,
              respondedBy: session.participantId,
              snapshot
            });
            if (snapshot.status === 'ended') {
              broadcastToRoom(session.roomId, {
                type: 'SPEED_CHESS_ENDED',
                matchId,
                winnerParticipantId: null,
                resultReason: 'draw_agreement',
                snapshot
              });
            }
            return sendJson(res, 200, snapshot);
          } catch (scErr) {
            const status = scErr.statusCode || 400;
            return sendJson(res, status, { error: scErr.code || 'DRAW_RESPONSE_FAILED', message: scErr.message });
          }
        }

        const scResignMatch = pathname.match(/^\/api\/games\/speed-chess\/matches\/([^/]+)\/resign$/);
        if (req.method === 'POST' && scResignMatch) {
          const matchId = scResignMatch[1];
          try {
            const snapshot = db.resignSpeedChess(matchId, session.participantId);
            broadcastToRoom(session.roomId, {
              type: 'SPEED_CHESS_ENDED',
              matchId,
              winnerParticipantId: snapshot.winnerParticipantId,
              winnerName: snapshot.winnerName,
              resultReason: 'resignation',
              snapshot
            });
            return sendJson(res, 200, snapshot);
          } catch (scErr) {
            const status = scErr.statusCode || 400;
            return sendJson(res, status, { error: scErr.code || 'RESIGN_FAILED', message: scErr.message });
          }
        }

        const scRematchMatch = pathname.match(/^\/api\/games\/speed-chess\/matches\/([^/]+)\/rematch$/);
        if (req.method === 'POST' && scRematchMatch) {
          const matchId = scRematchMatch[1];
          try {
            const snapshot = db.rematchSpeedChess(matchId, session.participantId);
            broadcastToRoom(session.roomId, {
              type: 'SPEED_CHESS_REMATCH_STARTED',
              matchId,
              snapshot
            });
            return sendJson(res, 200, snapshot);
          } catch (scErr) {
            const status = scErr.statusCode || 400;
            return sendJson(res, status, { error: scErr.code || 'REMATCH_FAILED', message: scErr.message });
          }
        }

        const scChatMatch = pathname.match(/^\/api\/games\/speed-chess\/matches\/([^/]+)\/chat$/);
        if (req.method === 'POST' && scChatMatch) {
          const matchId = scChatMatch[1];
          try {
            const body = await readJson(req);
            if (!checkRateLimit(`${session.participantId}:game-chat`, 60)) return sendJson(res, 429, { error: 'RATE_LIMITED', message: 'Too many game messages. Please wait and retry.' });
            const chatMsg = db.sendSpeedChessChat(matchId, session.participantId, body.message, body.clientMessageId);
            broadcastToRoom(session.roomId, {
              type: 'SPEED_CHESS_CHAT_MESSAGE',
              matchId,
              message: chatMsg
            });
            return sendJson(res, 201, chatMsg);
          } catch (scErr) {
            const status = scErr.statusCode || 400;
            return sendJson(res, status, { error: scErr.code || 'CHAT_FAILED', message: scErr.message });
          }
        }

        if (req.method === 'POST' && pathname === '/api/games/love-hangman/rounds') {
          try {
            const body = await readJson(req);
            const snapshot = db.getOrCreateLoveHangmanRound(session.roomId, session.participantId, body);
            broadcastToRoom(session.roomId, {
              type: 'HANGMAN_ROUND_STARTED',
              roundId: snapshot.round.roundId,
              snapshot
            });
            return sendJson(res, 200, snapshot);
          } catch (lhErr) {
            const status = lhErr.statusCode || 400;
            return sendJson(res, status, { error: lhErr.code || 'ROUND_INIT_FAILED', message: lhErr.message });
          }
        }

        const lhGetRound = pathname.match(/^\/api\/games\/love-hangman\/rounds\/([^/]+)$/);
        if (req.method === 'GET' && lhGetRound) {
          const roundId = lhGetRound[1];
          try {
            const snapshot = db.getLoveHangmanSnapshot(roundId, session.participantId);
            return sendJson(res, 200, snapshot);
          } catch (lhErr) {
            const status = lhErr.statusCode || 404;
            return sendJson(res, status, { error: lhErr.code || 'ROUND_NOT_FOUND', message: lhErr.message });
          }
        }

        const lhGuessMatch = pathname.match(/^\/api\/games\/love-hangman\/rounds\/([^/]+)\/guess$/);
        if (req.method === 'POST' && lhGuessMatch) {
          const roundId = lhGuessMatch[1];
          try {
            const body = await readJson(req);
            const result = db.submitLoveHangmanGuess(roundId, session.participantId, {
              letter: body.letter,
              commandId: body.commandId,
              expectedVersion: body.expectedVersion
            });
            broadcastToRoom(session.roomId, {
              type: 'HANGMAN_GUESS_ACCEPTED',
              roundId,
              senderParticipantId: session.participantId,
              result
            });
            return sendJson(res, 200, result);
          } catch (lhErr) {
            const status = lhErr.status || lhErr.statusCode || 400;
            return sendJson(res, status, { error: lhErr.code || 'GUESS_FAILED', message: lhErr.message });
          }
        }

        const lhHintMatch = pathname.match(/^\/api\/games\/love-hangman\/rounds\/([^/]+)\/hint$/);
        if (req.method === 'POST' && lhHintMatch) {
          const roundId = lhHintMatch[1];
          try {
            const body = await readJson(req);
            const result = db.useLoveHangmanHint(roundId, session.participantId, {
              commandId: body.commandId,
              expectedVersion: body.expectedVersion
            });
            broadcastToRoom(session.roomId, {
              type: 'HANGMAN_HINT_USED',
              roundId,
              senderParticipantId: session.participantId,
              result
            });
            return sendJson(res, 200, result);
          } catch (lhErr) {
            const status = lhErr.status || lhErr.statusCode || 400;
            return sendJson(res, status, { error: lhErr.code || 'HINT_FAILED', message: lhErr.message });
          }
        }

        const lhForfeitMatch = pathname.match(/^\/api\/games\/love-hangman\/rounds\/([^/]+)\/forfeit$/);
        if (req.method === 'POST' && lhForfeitMatch) {
          const roundId = lhForfeitMatch[1];
          try {
            const snapshot = db.forfeitLoveHangmanRound(roundId, session.participantId);
            broadcastToRoom(session.roomId, {
              type: 'HANGMAN_ROUND_FORFEITED',
              roundId,
              snapshot
            });
            return sendJson(res, 200, snapshot);
          } catch (lhErr) {
            const status = lhErr.status || lhErr.statusCode || 400;
            return sendJson(res, status, { error: lhErr.code || 'FORFEIT_FAILED', message: lhErr.message });
          }
        }

        const lhNextMatch = pathname.match(/^\/api\/games\/love-hangman\/rounds\/([^/]+)\/next$/);
        if (req.method === 'POST' && lhNextMatch) {
          try {
            const body = await readJson(req);
            const snapshot = db.nextLoveHangmanRound(session.roomId, session.participantId, body);
            broadcastToRoom(session.roomId, {
              type: 'HANGMAN_NEXT_ROUND',
              roundId: snapshot.round.roundId,
              snapshot
            });
            return sendJson(res, 201, snapshot);
          } catch (lhErr) {
            const status = lhErr.status || lhErr.statusCode || 400;
            return sendJson(res, status, { error: lhErr.code || 'NEXT_ROUND_FAILED', message: lhErr.message });
          }
        }

        const lhChatMatch = pathname.match(/^\/api\/games\/love-hangman\/rounds\/([^/]+)\/chat$/);
        if (req.method === 'POST' && lhChatMatch) {
          const roundId = lhChatMatch[1];
          try {
            const body = await readJson(req);
            if (!checkRateLimit(`${session.participantId}:game-chat`, 60)) return sendJson(res, 429, { error: 'RATE_LIMITED', message: 'Too many game messages. Please wait and retry.' });
            const chatMsg = db.sendLoveHangmanChat(roundId, session.participantId, body.message, body.clientMessageId);
            broadcastToRoom(session.roomId, {
              type: 'HANGMAN_CHAT_MESSAGE',
              roundId,
              message: chatMsg
            });
            return sendJson(res, 201, chatMsg);
          } catch (lhErr) {
            const status = lhErr.status || lhErr.statusCode || 400;
            return sendJson(res, status, { error: lhErr.code || 'CHAT_FAILED', message: lhErr.message });
          }
        }

        if (req.method === 'POST' && pathname === '/api/games/jigsaw/sessions') {
          try {
            const body = await readJson(req);
            const snapshot = db.getOrCreateJigsawSession(session.roomId, session.participantId, body);
            broadcastToRoom(session.roomId, {
              type: 'JIGSAW_SESSION_READY',
              sessionId: snapshot.sessionId,
              snapshot
            });
            return sendJson(res, 200, snapshot);
          } catch (err) {
            const status = err.statusCode || 400;
            return sendJson(res, status, { error: err.code || 'SESSION_FAILED', message: err.message });
          }
        }

        if (req.method === 'GET' && pathname.startsWith('/api/games/jigsaw/sessions/') && !pathname.endsWith('/moves') && !pathname.endsWith('/hints') && !pathname.endsWith('/chat') && !pathname.endsWith('/restart') && !pathname.endsWith('/next')) {
          try {
            const sessId = pathname.slice('/api/games/jigsaw/sessions/'.length);
            const snapshot = db.getJigsawSnapshot(sessId, session.participantId);
            return sendJson(res, 200, snapshot);
          } catch (err) {
            const status = err.statusCode || 404;
            return sendJson(res, status, { error: err.code || 'SESSION_NOT_FOUND', message: err.message });
          }
        }

        if (req.method === 'POST' && pathname.match(/^\/api\/games\/jigsaw\/sessions\/[^/]+\/moves$/)) {
          try {
            const sessId = pathname.split('/')[5];
            const body = await readJson(req);
            const result = db.commitJigsawMove(sessId, session.participantId, {
              pieceId: body.pieceId,
              toX: body.toX !== undefined ? body.toX : body.x,
              toY: body.toY !== undefined ? body.toY : body.y,
              placement: body.placement,
              operationId: body.operationId || body.commandId,
              expectedVersion: body.expectedVersion !== undefined ? body.expectedVersion : body.expectedStateVersion
            });

            broadcastToRoom(session.roomId, {
              type: 'JIGSAW_MOVE_ACCEPTED',
              sessionId: sessId,
              participantId: session.participantId,
              participantName: session.displayName,
              pieceId: result.pieceId,
              placement: result.placement,
              x: result.x,
              y: result.y,
              isLocked: result.isLocked,
              isCompleted: result.isCompleted,
              snapshot: result.snapshot
            });

            if (result.isCompleted) {
              broadcastToRoom(session.roomId, {
                type: 'JIGSAW_COMPLETED',
                sessionId: sessId,
                completedBy: session.displayName,
                elapsedMs: result.snapshot.elapsedMs,
                snapshot: result.snapshot
              });
            }

            return sendJson(res, 200, result);
          } catch (err) {
            const status = err.statusCode || (err.code === 'STALE_VERSION' ? 409 : 400);
            return sendJson(res, status, { error: err.code || 'MOVE_FAILED', message: err.message });
          }
        }

        if (req.method === 'POST' && pathname.match(/^\/api\/games\/jigsaw\/sessions\/[^/]+\/hints$/)) {
          try {
            const sessId = pathname.split('/')[5];
            const body = await readJson(req);
            const result = db.useJigsawHint(sessId, session.participantId, body);

            broadcastToRoom(session.roomId, {
              type: 'JIGSAW_HINT_USED',
              sessionId: sessId,
              participantId: session.participantId,
              hint: result
            });

            return sendJson(res, 200, result);
          } catch (err) {
            const status = err.statusCode || 400;
            return sendJson(res, status, { error: err.code || 'HINT_FAILED', message: err.message });
          }
        }

        if (req.method === 'POST' && pathname.match(/^\/api\/games\/jigsaw\/sessions\/[^/]+\/restart$/)) {
          try {
            const sessId = pathname.split('/')[5];
            const body = await readJson(req);
            const snapshot = db.restartJigsawSession(sessId, session.participantId, body);

            broadcastToRoom(session.roomId, {
              type: 'JIGSAW_SESSION_READY',
              sessionId: snapshot.sessionId,
              snapshot
            });

            return sendJson(res, 200, snapshot);
          } catch (err) {
            const status = err.statusCode || 400;
            return sendJson(res, status, { error: err.code || 'RESTART_FAILED', message: err.message });
          }
        }

        if (req.method === 'POST' && pathname.match(/^\/api\/games\/jigsaw\/sessions\/[^/]+\/next$/)) {
          try {
            const body = await readJson(req);
            const snapshot = db.nextJigsawSession(session.roomId, session.participantId, body);

            broadcastToRoom(session.roomId, {
              type: 'JIGSAW_SESSION_READY',
              sessionId: snapshot.sessionId,
              snapshot
            });

            return sendJson(res, 200, snapshot);
          } catch (err) {
            const status = err.statusCode || 400;
            return sendJson(res, status, { error: err.code || 'NEXT_PUZZLE_FAILED', message: err.message });
          }
        }

        if (req.method === 'POST' && pathname.match(/^\/api\/games\/jigsaw\/sessions\/[^/]+\/chat$/)) {
          try {
            const sessId = pathname.split('/')[5];
            const body = await readJson(req);
            if (!checkRateLimit(`${session.participantId}:game-chat`, 60)) return sendJson(res, 429, { error: 'RATE_LIMITED', message: 'Too many game messages. Please wait and retry.' });
            const chatMsg = db.sendJigsawChat(sessId, session.participantId, body.message, body.clientMessageId);

            broadcastToRoom(session.roomId, {
              type: 'JIGSAW_CHAT_MESSAGE',
              sessionId: sessId,
              message: chatMsg
            });

            return sendJson(res, 201, chatMsg);
          } catch (err) {
            const status = err.statusCode || 400;
            return sendJson(res, status, { error: err.code || 'CHAT_FAILED', message: err.message });
          }
        }

        if (req.method === 'POST' && pathname === '/api/games/ludo/matches') {
          try {
            const body = await readJson(req);
            const snapshot = db.getOrCreateLudoMatch(session.roomId, session.participantId, body);
            broadcastToRoom(session.roomId, {
              type: 'LUDO_MATCH_READY',
              matchId: snapshot.matchId,
              snapshot
            });
            return sendJson(res, 200, snapshot);
          } catch (err) {
            const status = err.statusCode || 400;
            return sendJson(res, status, { error: err.code || 'MATCH_FAILED', message: err.message });
          }
        }

        const ludoGetMatch = pathname.match(/^\/api\/games\/ludo\/matches\/([^/]+)$/);
        if (req.method === 'GET' && ludoGetMatch) {
          try {
            const matchId = ludoGetMatch[1];
            const snapshot = db.getLudoSnapshot(matchId, session.participantId);
            return sendJson(res, 200, snapshot);
          } catch (err) {
            const status = err.statusCode || 400;
            return sendJson(res, status, { error: err.code || 'MATCH_NOT_FOUND', message: err.message });
          }
        }

        const ludoRollMatch = pathname.match(/^\/api\/games\/ludo\/matches\/([^/]+)\/roll$/);
        if (req.method === 'POST' && ludoRollMatch) {
          try {
            const matchId = ludoRollMatch[1];
            const body = await readJson(req);
            const snapshot = db.rollLudoDice(matchId, session.participantId, body.clientCommandId, body.expectedVersion);
            broadcastToRoom(session.roomId, {
              type: 'LUDO_DICE_ROLLED',
              matchId,
              participantId: session.participantId,
              rollVal: snapshot.lastRoll,
              snapshot
            });
            return sendJson(res, 200, snapshot);
          } catch (err) {
            const status = err.statusCode || 400;
            return sendJson(res, status, { error: err.code || 'ROLL_FAILED', message: err.message });
          }
        }

        const ludoMoveMatch = pathname.match(/^\/api\/games\/ludo\/matches\/([^/]+)\/move$/);
        if (req.method === 'POST' && ludoMoveMatch) {
          try {
            const matchId = ludoMoveMatch[1];
            const body = await readJson(req);
            const snapshot = db.moveLudoToken(matchId, session.participantId, body.tokenId, body.clientCommandId, body.expectedVersion);
            broadcastToRoom(session.roomId, {
              type: snapshot.status === 'finished' ? 'LUDO_MATCH_FINISHED' : 'LUDO_TOKEN_MOVED',
              matchId,
              participantId: session.participantId,
              tokenId: body.tokenId,
              snapshot
            });
            return sendJson(res, 200, snapshot);
          } catch (err) {
            const status = err.statusCode || 400;
            return sendJson(res, status, { error: err.code || 'MOVE_FAILED', message: err.message });
          }
        }

        const ludoResignMatch = pathname.match(/^\/api\/games\/ludo\/matches\/([^/]+)\/resign$/);
        if (req.method === 'POST' && ludoResignMatch) {
          try {
            const matchId = ludoResignMatch[1];
            const body = await readJson(req);
            const snapshot = db.resignLudoMatch(matchId, session.participantId, body.clientCommandId, body.expectedVersion);
            broadcastToRoom(session.roomId, {
              type: 'LUDO_MATCH_FINISHED',
              matchId,
              resignedBy: session.participantId,
              snapshot
            });
            return sendJson(res, 200, snapshot);
          } catch (err) {
            const status = err.statusCode || 400;
            return sendJson(res, status, { error: err.code || 'RESIGN_FAILED', message: err.message });
          }
        }

        const ludoRematchMatch = pathname.match(/^\/api\/games\/ludo\/matches\/([^/]+)\/rematch$/);
        if (req.method === 'POST' && ludoRematchMatch) {
          try {
            const matchId = ludoRematchMatch[1];
            const body = await readJson(req);
            const snapshot = db.rematchLudoMatch(matchId, session.participantId, body.clientCommandId);
            broadcastToRoom(session.roomId, {
              type: 'LUDO_REMATCH_STARTED',
              matchId: snapshot.matchId,
              snapshot
            });
            return sendJson(res, 200, snapshot);
          } catch (err) {
            const status = err.statusCode || 400;
            return sendJson(res, status, { error: err.code || 'REMATCH_FAILED', message: err.message });
          }
        }

        const ludoChatMatch = pathname.match(/^\/api\/games\/ludo\/matches\/([^/]+)\/chat$/);
        if (req.method === 'POST' && ludoChatMatch) {
          try {
            const matchId = ludoChatMatch[1];
            const body = await readJson(req);
            if (!checkRateLimit(`${session.participantId}:game-chat`, 60)) return sendJson(res, 429, { error: 'RATE_LIMITED', message: 'Too many game messages. Please wait and retry.' });
            const chatMsg = db.sendLudoChat(matchId, session.participantId, body.message, body.clientMessageId);
            broadcastToRoom(session.roomId, {
              type: 'LUDO_CHAT_MESSAGE',
              matchId,
              message: chatMsg
            });
            return sendJson(res, 201, chatMsg);
          } catch (err) {
            const status = err.statusCode || 400;
            return sendJson(res, status, { error: err.code || 'CHAT_FAILED', message: err.message });
          }
        }

        if (req.method === 'POST' && pathname === '/api/games/penalty/matches') {
          try {
            const body = await readJson(req);
            const snapshot = db.getOrCreatePenaltyMatch(session.roomId, session.participantId, body);
            broadcastToRoom(session.roomId, {
              type: 'PENALTY_MATCH_READY',
              matchId: snapshot.matchId,
              snapshot
            });
            return sendJson(res, 200, snapshot);
          } catch (err) {
            const status = err.statusCode || 400;
            return sendJson(res, status, { error: err.code || 'MATCH_FAILED', message: err.message });
          }
        }

        const penGetMatch = pathname.match(/^\/api\/games\/penalty\/matches\/([^/]+)$/);
        if (req.method === 'GET' && penGetMatch) {
          try {
            const matchId = penGetMatch[1];
            const snapshot = db.getPenaltySnapshot(matchId, session.participantId);
            return sendJson(res, 200, snapshot);
          } catch (err) {
            const status = err.statusCode || 400;
            return sendJson(res, status, { error: err.code || 'NOT_FOUND', message: err.message });
          }
        }

        const penChoiceMatch = pathname.match(/^\/api\/games\/penalty\/matches\/([^/]+)\/choice$/);
        if (req.method === 'POST' && penChoiceMatch) {
          try {
            const matchId = penChoiceMatch[1];
            const body = await readJson(req);
            const priorKick = db.getPenaltySnapshot(matchId, session.participantId).currentKickNumber;
            const snapshot = db.commitPenaltyChoice(
              matchId,
              session.participantId,
              body.role,
              body.zone,
              body.clientCommandId || body.actionId,
              body.expectedVersion
            );

            if (snapshot.lastResolvedKick?.kickNumber === priorKick && (snapshot.currentKickNumber !== priorKick || snapshot.status === 'finished')) {
              broadcastToRoom(session.roomId, {
                type: snapshot.status === 'finished' ? 'PENALTY_MATCH_FINISHED' : 'PENALTY_KICK_RESOLVED',
                matchId,
                resolvedKick: snapshot.lastResolvedKick,
                snapshot
              });
            } else {
              broadcastToRoom(session.roomId, {
                type: 'PENALTY_CHOICE_LOCKED',
                matchId,
                participantId: session.participantId,
                role: body.role,
                snapshot
              }, null);
            }

            return sendJson(res, 200, {
              accepted: true,
              choiceLocked: true,
              revealed: snapshot.lastResolvedKick?.kickNumber === priorKick && (snapshot.currentKickNumber !== priorKick || snapshot.status === 'finished'),
              stateVersion: snapshot.stateVersion,
              snapshot
            });
          } catch (err) {
            const status = err.statusCode || 400;
            return sendJson(res, status, { error: err.code || 'CHOICE_FAILED', message: err.message });
          }
        }

        const penResignMatch = pathname.match(/^\/api\/games\/penalty\/matches\/([^/]+)\/resign$/);
        if (req.method === 'POST' && penResignMatch) {
          try {
            const matchId = penResignMatch[1];
            const body = await readJson(req);
            const snapshot = db.resignPenaltyMatch(matchId, session.participantId, body.clientCommandId, body.expectedVersion);
            broadcastToRoom(session.roomId, {
              type: 'PENALTY_MATCH_FINISHED',
              matchId,
              resignedBy: session.participantId,
              snapshot
            });
            return sendJson(res, 200, snapshot);
          } catch (err) {
            const status = err.statusCode || 400;
            return sendJson(res, status, { error: err.code || 'RESIGN_FAILED', message: err.message });
          }
        }

        const penRematchMatch = pathname.match(/^\/api\/games\/penalty\/matches\/([^/]+)\/rematch$/);
        if (req.method === 'POST' && penRematchMatch) {
          try {
            const matchId = penRematchMatch[1];
            const body = await readJson(req);
            const snapshot = db.rematchPenaltyMatch(matchId, session.participantId, body.clientCommandId);
            broadcastToRoom(session.roomId, {
              type: 'PENALTY_REMATCH_STARTED',
              matchId: snapshot.matchId,
              snapshot
            });
            return sendJson(res, 200, snapshot);
          } catch (err) {
            const status = err.statusCode || 400;
            return sendJson(res, status, { error: err.code || 'REMATCH_FAILED', message: err.message });
          }
        }

        const penChatMatch = pathname.match(/^\/api\/games\/penalty\/matches\/([^/]+)\/chat$/);
        if (req.method === 'POST' && penChatMatch) {
          try {
            const matchId = penChatMatch[1];
            const body = await readJson(req);
            if (!checkRateLimit(`${session.participantId}:game-chat`, 60)) return sendJson(res, 429, { error: 'RATE_LIMITED', message: 'Too many game messages. Please wait and retry.' });
            const chatMsg = db.sendPenaltyChat(matchId, session.participantId, body.message, body.clientMessageId);
            broadcastToRoom(session.roomId, {
              type: 'PENALTY_CHAT_MESSAGE',
              matchId,
              message: chatMsg
            });
            return sendJson(res, 201, chatMsg);
          } catch (err) {
            const status = err.statusCode || 400;
            return sendJson(res, status, { error: err.code || 'CHAT_FAILED', message: err.message });
          }
        }

        if (req.method === 'POST' && pathname === '/api/games/basketball/matches') {
          try {
            const body = await readJson(req);
            const snapshot = db.getOrCreateBasketballMatch(session.roomId, session.participantId, body);
            broadcastToRoom(session.roomId, {
              type: 'BASKETBALL_MATCH_READY',
              matchId: snapshot.matchId,
              snapshot
            });
            return sendJson(res, 200, snapshot);
          } catch (err) {
            const status = err.statusCode || 400;
            return sendJson(res, status, { error: err.code || 'MATCH_FAILED', message: err.message });
          }
        }

        const bballGetMatch = pathname.match(/^\/api\/games\/basketball\/matches\/([^/]+)$/);
        if (req.method === 'GET' && bballGetMatch) {
          try {
            const matchId = bballGetMatch[1];
            const snapshot = db.getBasketballSnapshot(matchId, session.participantId);
            return sendJson(res, 200, snapshot);
          } catch (err) {
            const status = err.statusCode || 400;
            return sendJson(res, status, { error: err.code || 'NOT_FOUND', message: err.message });
          }
        }

        const bballShotMatch = pathname.match(/^\/api\/games\/basketball\/matches\/([^/]+)\/shot$/);
        if (req.method === 'POST' && bballShotMatch) {
          try {
            const matchId = bballShotMatch[1];
            const body = await readJson(req);
            const aim = typeof body.normalizedAim === 'number' ? body.normalizedAim : (typeof body.aim === 'number' ? body.aim : 0.0);
            const release = typeof body.normalizedRelease === 'number' ? body.normalizedRelease : (typeof body.release === 'number' ? body.release : 0.5);
            const snapshot = db.submitBasketballShot(
              matchId,
              session.participantId,
              aim,
              release,
              body.idempotencyKey || body.actionId || body.clientCommandId,
              body.expectedVersion
            );

            broadcastToRoom(session.roomId, {
              type: snapshot.status === 'finished' ? 'BASKETBALL_MATCH_FINISHED' : 'BASKETBALL_SHOT_RESOLVED',
              matchId,
              shot: snapshot.lastResolvedShot,
              snapshot
            });

            return sendJson(res, 200, {
              accepted: true,
              shot: snapshot.lastResolvedShot,
              stateVersion: snapshot.stateVersion,
              snapshot
            });
          } catch (err) {
            const status = err.statusCode || 400;
            return sendJson(res, status, { error: err.code || 'SHOT_FAILED', message: err.message });
          }
        }

        const bballTimeoutMatch = pathname.match(/^\/api\/games\/basketball\/matches\/([^/]+)\/timeout$/);
        if (req.method === 'POST' && bballTimeoutMatch) {
          try {
            const matchId = bballTimeoutMatch[1];
            db.getBasketballSnapshot(matchId, session.participantId);
            const snapshot = db.timeoutBasketballTurn(matchId);
            if (snapshot) {
              broadcastToRoom(session.roomId, {
                type: snapshot.status === 'finished' ? 'BASKETBALL_MATCH_FINISHED' : 'BASKETBALL_SHOT_RESOLVED',
                matchId,
                shot: snapshot.lastResolvedShot,
                snapshot
              });
            }
            return sendJson(res, 200, db.getBasketballSnapshot(matchId, session.participantId));
          } catch (err) {
            const status = err.statusCode || 400;
            return sendJson(res, status, { error: err.code || 'TIMEOUT_FAILED', message: err.message });
          }
        }

        const bballResignMatch = pathname.match(/^\/api\/games\/basketball\/matches\/([^/]+)\/resign$/);
        if (req.method === 'POST' && bballResignMatch) {
          try {
            const matchId = bballResignMatch[1];
            const snapshot = db.resignBasketballMatch(matchId, session.participantId);
            broadcastToRoom(session.roomId, {
              type: 'BASKETBALL_MATCH_FINISHED',
              matchId,
              resignedBy: session.participantId,
              snapshot
            });
            return sendJson(res, 200, snapshot);
          } catch (err) {
            const status = err.statusCode || 400;
            return sendJson(res, status, { error: err.code || 'RESIGN_FAILED', message: err.message });
          }
        }

        const bballRematchMatch = pathname.match(/^\/api\/games\/basketball\/matches\/([^/]+)\/rematch$/);
        if (req.method === 'POST' && bballRematchMatch) {
          try {
            const matchId = bballRematchMatch[1];
            const snapshot = db.rematchBasketballMatch(matchId, session.participantId);
            broadcastToRoom(session.roomId, {
              type: 'BASKETBALL_REMATCH_STARTED',
              matchId: snapshot.matchId,
              snapshot
            });
            return sendJson(res, 200, snapshot);
          } catch (err) {
            const status = err.statusCode || 400;
            return sendJson(res, status, { error: err.code || 'REMATCH_FAILED', message: err.message });
          }
        }

        const bballChatMatch = pathname.match(/^\/api\/games\/basketball\/matches\/([^/]+)\/chat$/);
        if (req.method === 'POST' && bballChatMatch) {
          try {
            const matchId = bballChatMatch[1];
            const body = await readJson(req);
            if (!checkRateLimit(`${session.participantId}:game-chat`, 60)) return sendJson(res, 429, { error: 'RATE_LIMITED', message: 'Too many game messages. Please wait and retry.' });
            const chatMsg = db.sendBasketballChat(matchId, session.participantId, body.message, body.clientMessageId);
            broadcastToRoom(session.roomId, {
              type: 'BASKETBALL_CHAT_MESSAGE',
              matchId,
              message: chatMsg
            });
            return sendJson(res, 201, chatMsg);
          } catch (err) {
            const status = err.statusCode || 400;
            return sendJson(res, status, { error: err.code || 'CHAT_FAILED', message: err.message });
          }
        }

        if (req.method === 'GET' && pathname === '/api/moments') {
          try {
            const limit = urlObj.searchParams.get('limit') || 50;
            const moments = db.getSavedMoments(session.roomId, session.participantId, { limit });
            return sendJson(res, 200, { moments });
          } catch (mErr) {
            const status = mErr.statusCode || 400;
            return sendJson(res, status, { error: mErr.code || 'GET_MOMENTS_FAILED', message: mErr.message });
          }
        }

        if (req.method === 'POST' && pathname === '/api/moments') {
          try {
            const body = await readJson(req);
            const { sourceType, title, content, tags } = body;
            const moment = db.saveMoment(session.roomId, session.participantId, {
              sourceType,
              title,
              content,
              tags
            });

            broadcastToRoom(session.roomId, {
              type: 'MOMENT_SAVED',
              moment
            });

            return sendJson(res, 201, moment);
          } catch (smErr) {
            const status = smErr.statusCode || 400;
            return sendJson(res, status, { error: smErr.code || 'SAVE_MOMENT_FAILED', message: smErr.message });
          }
        }

        const delMomentMatch = pathname.match(/^\/api\/moments\/([^/]+)$/);
        if (req.method === 'DELETE' && delMomentMatch) {
          const momentId = delMomentMatch[1];
          try {
            const delResult = db.deleteMoment(session.roomId, session.participantId, momentId);
            broadcastToRoom(session.roomId, {
              type: 'MOMENT_DELETED',
              momentId
            });
            return sendJson(res, 200, delResult);
          } catch (dmErr) {
            const status = dmErr.statusCode || 400;
            return sendJson(res, status, { error: dmErr.code || 'DELETE_MOMENT_FAILED', message: dmErr.message });
          }
        }

        return sendJson(res, 404, { error: 'ENDPOINT_NOT_FOUND', message: 'Unknown API endpoint' });

      } catch (globalApiErr) {
        if (globalApiErr instanceof SyntaxError || globalApiErr?.statusCode === 400 || globalApiErr?.code === 'MALFORMED_JSON') {
          return sendJson(res, 400, { error: 'MALFORMED_JSON', message: 'Invalid or malformed JSON payload' });
        }
        if (globalApiErr?.statusCode === 413 || globalApiErr?.code === 'PAYLOAD_TOO_LARGE') {
          return sendJson(res, 413, { error: 'PAYLOAD_TOO_LARGE', message: 'Payload exceeds 64 KiB limit' });
        }
        if (globalApiErr?.statusCode) {
          return sendJson(res, globalApiErr.statusCode, { error: globalApiErr.code || 'REQUEST_FAILED', message: globalApiErr.message });
        }
        console.error('API Error:', globalApiErr);
        return sendJson(res, 500, { error: 'INTERNAL_ERROR', message: 'An unexpected server error occurred' });
      }
    }

    let reqPath;
    try {
      reqPath = decodeURI(pathname);
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain' });
      res.end('Bad Request');
      return;
    }

    if (reqPath === '/' || reqPath === '') reqPath = '/index.html';

    const normalizedReq = path.normalize(reqPath).replace(/\\/g, '/');
    const FORBIDDEN_DIRS = ['/data', '/node_modules', '/.git', '/security-audit', '/test', '/scripts', '/backend'];
    const FORBIDDEN_EXTS = ['.db', '.sqlite', '.sqlite3', '.env', '.json', '.bak', '.map', '.yaml', '.yml'];

    if (
      FORBIDDEN_DIRS.some(d => normalizedReq.startsWith(d)) ||
      FORBIDDEN_EXTS.some(e => normalizedReq.endsWith(e)) ||
      normalizedReq === '/server.js' ||
      normalizedReq === '/db.js' ||
      normalizedReq === '/render.yaml' ||
      normalizedReq === '/package.json' ||
      normalizedReq === '/package-lock.json'
    ) {
      res.writeHead(403, { 'Content-Type': 'text/plain' });
      res.end('Forbidden');
      return;
    }

    const staticDir = path.resolve(__dirname, '..', 'frontend');
    const filePath = path.join(staticDir, reqPath);
    const rootWithSep = staticDir.endsWith(path.sep) ? staticDir : staticDir + path.sep;

    if (filePath !== staticDir && !filePath.startsWith(rootWithSep)) {
      res.writeHead(403, { 'Content-Type': 'text/plain' });
      res.end('Forbidden');
      return;
    }

    fs.stat(filePath, (err, stats) => {
      if (err || !stats.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not Found');
        return;
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';

      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': 'no-cache, must-revalidate',
        'Pragma': 'no-cache',
        'Access-Control-Allow-Origin': '*',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: https: blob:; media-src 'self' blob: data:; connect-src 'self' ws: wss: https://rasmalai.metered.live;"
      });
      fs.createReadStream(filePath).pipe(res);
    });
  });

  const wss = new WebSocketServer({ server, maxPayload: 2 * 1024 * 1024 });
  const heartbeat = setInterval(() => {
    for (const socket of wss.clients) {
      if (socket.isAlive === false) { socket.terminate(); continue; }
      socket.isAlive = false;
      socket.ping();
    }
  }, 30000);
  heartbeat.unref?.();
  wss.on('close', () => {
    clearInterval(heartbeat);
    for (const call of activeCalls.values()) clearTimeout(call.timer);
    for (const invite of gameInvites.values()) clearTimeout(invite.timer);
  });

  wss.on('connection', (ws, req) => {
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });
    let authenticatedSession = null;
    let subscribedRoomId = null;

    const reqUrl = new URL(req.url, 'http://localhost');
    const tokenQuery = reqUrl.searchParams.get('token');
    if (tokenQuery) {
      const sess = db.authenticateSession(tokenQuery);
      if (sess && !sess.error) {
        sess.token = tokenQuery;
        authenticatedSession = sess;
        subscribedRoomId = sess.roomId;
        joinRoom(ws, subscribedRoomId, sess.participantId);
        const onlineIds = getRoomOnlineParticipantIds(subscribedRoomId);
        ws.send(JSON.stringify({
          type: 'READY',
          participantId: sess.participantId,
          roomId: sess.roomId,
          role: sess.role,
          displayName: sess.displayName,
          onlineParticipantIds: onlineIds
        }));
        broadcastPresence(subscribedRoomId);
      } else {
        ws.send(JSON.stringify({
          type: 'ERROR',
          code: sess?.error || 'AUTH_FAILED',
          message: 'Invalid or revoked session token'
        }));
        ws.close(4001, 'Unauthorized');
        return;
      }
    }

    function joinRoom(socket, roomId, participantId = null) {
      if (!roomSockets.has(roomId)) {
        roomSockets.set(roomId, new Set());
      }
      roomSockets.get(roomId).add(socket);
      socket.participantId = participantId;

      if (participantId) {
        if (!roomOnlineParticipants.has(roomId)) {
          roomOnlineParticipants.set(roomId, new Map());
        }
        const pMap = roomOnlineParticipants.get(roomId);
        if (!pMap.has(participantId)) {
          pMap.set(participantId, new Set());
        }
        pMap.get(participantId).add(socket);

        if (!participantSockets.has(participantId)) {
          participantSockets.set(participantId, new Set());
        }
        participantSockets.get(participantId).add(socket);
      }
    }

    function leaveRoom(socket, roomId, participantId = null) {
      if (roomId && roomSockets.has(roomId)) {
        const set = roomSockets.get(roomId);
        set.delete(socket);
        if (set.size === 0) roomSockets.delete(roomId);
      }

      if (participantId) {
        if (roomId && roomOnlineParticipants.has(roomId)) {
          const pMap = roomOnlineParticipants.get(roomId);
          if (pMap.has(participantId)) {
            const sSet = pMap.get(participantId);
            sSet.delete(socket);
            if (sSet.size === 0) pMap.delete(participantId);
          }
          if (pMap.size === 0) roomOnlineParticipants.delete(roomId);
        }
        if (participantSockets.has(participantId)) {
          const pSet = participantSockets.get(participantId);
          pSet.delete(socket);
          if (pSet.size === 0) participantSockets.delete(participantId);
        }
      }
    }

    ws.on('message', data => {
      try {
        const payload = JSON.parse(data.toString());

        if (payload.type === 'PING') {
          ws.send(JSON.stringify({ type: 'PONG', timestamp: Date.now() }));
          return;
        }

        if (payload.type === 'AUTH') {
          if (authenticatedSession) {
            ws.send(JSON.stringify({
              type: 'ERROR',
              code: 'ALREADY_AUTHENTICATED',
              message: 'Socket already has an established identity. Open a new connection to switch identity.'
            }));
            return;
          }
          const sess = db.authenticateSession(payload.token);
          if (!sess || sess.error) {
            ws.send(JSON.stringify({ type: 'ERROR', code: sess?.error || 'AUTH_FAILED', message: 'Authentication failed' }));
            ws.close(4001, 'Unauthorized');
            return;
          }
          sess.token = payload.token;
          authenticatedSession = sess;
          subscribedRoomId = sess.roomId;
          joinRoom(ws, subscribedRoomId, sess.participantId);
          const onlineIds = getRoomOnlineParticipantIds(subscribedRoomId);
          ws.send(JSON.stringify({
            type: 'READY',
            participantId: sess.participantId,
            roomId: sess.roomId,
            role: sess.role,
            displayName: sess.displayName,
            onlineParticipantIds: onlineIds
          }));
          broadcastPresence(subscribedRoomId);
          return;
        }

        if (!authenticatedSession) {
          ws.send(JSON.stringify({ type: 'ERROR', code: 'UNAUTHENTICATED', message: 'Auth required before sending events' }));
          return;
        }

        if (payload.type === 'CHECK_PRESENCE') {
          const onlineParticipantIds = getRoomOnlineParticipantIds(authenticatedSession.roomId);
          ws.send(JSON.stringify({
            type: 'PRESENCE_STATE',
            onlineParticipantIds,
            timestamp: Date.now()
          }));
          return;
        }

        if (authenticatedSession.token) {
          const activeCheck = db.authenticateSession(authenticatedSession.token);
          if (!activeCheck || activeCheck.error) {
            ws.send(JSON.stringify({ type: 'ERROR', code: activeCheck?.error || 'REVOKED', message: 'Session no longer valid' }));
            leaveRoom(ws, subscribedRoomId, authenticatedSession.participantId);
            ws.close(4001, 'Revoked');
            return;
          }
        }

        const rateClass = payload.type === 'CHAT' ? 'chat' : payload.type?.startsWith('CALL_') ? 'call' : 'event';
        if (!checkRateLimit(`${authenticatedSession.participantId}:${rateClass}`, rateClass === 'chat' ? 60 : 300)) {
          ws.send(JSON.stringify({ type: 'ERROR', code: 'RATE_LIMITED', action: payload.type,
            clientMessageId: payload.clientMessageId, message: 'Too many events. Please wait and retry.' }));
          return;
        }

        if (payload.type === 'CHAT') {
          const text = payload.text;
          const clientMessageId = payload.clientMessageId || ('cmsg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8));

          try {
            const saved = db.saveMessage(
              authenticatedSession.roomId,
              authenticatedSession.participantId,
              clientMessageId,
              text
            );

            ws.send(JSON.stringify({
              type: 'CHAT_ACK',
              clientMessageId,
              sequenceNo: saved.sequenceNo,
              messageId: saved.id,
              isDuplicate: saved.isDuplicate
            }));

            if (!saved.isDuplicate) {
              broadcastToRoom(authenticatedSession.roomId, {
                type: 'CHAT_MESSAGE',
                message: saved
              });
            }
          } catch (sendErr) {
            ws.send(JSON.stringify({
              type: 'ERROR',
              code: sendErr.code || 'SEND_FAILED',
              clientMessageId,
              action: 'CHAT',
              message: sendErr.message
            }));
          }
          return;
        }

        if (payload.type === 'TYPING') {
          broadcastToRoom(authenticatedSession.roomId, {
            type: 'TYPING',
            participantId: authenticatedSession.participantId,
            displayName: authenticatedSession.displayName,
            isTyping: !!payload.isTyping
          }, ws);
          return;
        }

        if (payload.type === 'PING') {
          ws.send(JSON.stringify({ type: 'PONG' }));
          return;
        }

        if (payload.type === 'GAME_SESSION_START') {
          const { gameId, gameMode, rounds, totalRounds, metadata } = payload;
          try {
            const snapshot = db.createGameSession(authenticatedSession.roomId, authenticatedSession.participantId, {
              gameId,
              gameMode,
              rounds,
              totalRounds,
              metadata
            });

            broadcastToRoom(authenticatedSession.roomId, {
              type: 'GAME_SESSION_STARTED',
              sessionId: snapshot.id,
              gameId: snapshot.gameId,
              gameMode: snapshot.gameMode,
              createdBy: authenticatedSession.participantId,
              createdByName: authenticatedSession.displayName,
              snapshot
            });
          } catch (gErr) {
            ws.send(JSON.stringify({ type: 'ERROR', code: gErr.code || 'GAME_START_FAILED', message: gErr.message }));
          }
          return;
        }

        if (payload.type === 'GAME_ROUND_SUBMIT') {
          const { sessionId, roundIndex, submissionPayload, idempotencyKey } = payload;
          try {
            const result = db.submitGameRound(sessionId, parseInt(roundIndex, 10), authenticatedSession.participantId, submissionPayload, {
              idempotencyKey
            });

            if (result.isRevealed) {
              broadcastToRoom(result.roomId, {
                type: 'GAME_ROUND_REVEALED',
                sessionId,
                roundIndex: result.roundIndex,
                roundId: result.roundId,
                submissions: result.submissions,
                isGameComplete: result.isGameComplete
              });
              if (result.isGameComplete) {
                broadcastToRoom(result.roomId, {
                  type: 'GAME_SESSION_COMPLETED',
                  sessionId
                });
              }
            } else {
              broadcastToRoom(result.roomId, {
                type: 'GAME_ROUND_SUBMITTED',
                sessionId,
                roundIndex: result.roundIndex,
                participantId: authenticatedSession.participantId,
                participantName: authenticatedSession.displayName
              });
            }
          } catch (subErr) {
            ws.send(JSON.stringify({ type: 'ERROR', code: subErr.code || 'SUBMIT_FAILED', message: subErr.message }));
          }
          return;
        }

        if (payload.type === 'GAME_ROUND_SKIP') {
          const { sessionId, roundIndex, idempotencyKey } = payload;
          try {
            const result = db.skipGameRound(sessionId, parseInt(roundIndex, 10) || 1, authenticatedSession.participantId, {
              idempotencyKey
            });

            if (result.isRevealed) {
              broadcastToRoom(result.roomId, {
                type: 'GAME_ROUND_REVEALED',
                sessionId,
                roundIndex: result.roundIndex,
                roundId: result.roundId,
                submissions: result.submissions,
                isGameComplete: result.isGameComplete
              });
              if (result.isGameComplete) {
                broadcastToRoom(result.roomId, {
                  type: 'GAME_SESSION_COMPLETED',
                  sessionId
                });
              }
            } else {
              broadcastToRoom(result.roomId, {
                type: 'GAME_ROUND_SUBMITTED',
                sessionId,
                roundIndex: result.roundIndex,
                participantId: authenticatedSession.participantId,
                participantName: authenticatedSession.displayName
              });
            }
          } catch (skipErr) {
            ws.send(JSON.stringify({ type: 'ERROR', code: skipErr.code || 'SKIP_FAILED', message: skipErr.message }));
          }
          return;
        }

        if (payload.type === 'DECODE_MOOD_SHARE') {
          broadcastToRoom(authenticatedSession.roomId, {
            type: 'PARTNER_MOOD_SHARED',
            fromParticipantId: authenticatedSession.participantId,
            displayName: authenticatedSession.displayName,
            mood: payload.mood,
            support: payload.support,
            note: payload.note,
            sharedAt: Date.now()
          }, ws);
          return;
        }

        if (payload.type === 'DECODE_MOOD_REACT') {
          broadcastToRoom(authenticatedSession.roomId, {
            type: 'PARTNER_MOOD_REACTION',
            fromParticipantId: authenticatedSession.participantId,
            displayName: authenticatedSession.displayName,
            reactionText: payload.reactionText,
            sentAt: Date.now()
          }, ws);
          return;
        }

        if (payload.type === 'CHECK_PRESENCE') {
          const onlineIds = getRoomOnlineParticipantIds(authenticatedSession.roomId);
          ws.send(JSON.stringify({
            type: 'PRESENCE_STATE',
            onlineParticipantIds: onlineIds,
            timestamp: Date.now()
          }));
          return;
        }

        if (payload.type === 'GAME_INVITE_SEND') {
          if (typeof payload.gameKey !== 'string' || !/^[a-z0-9_]{1,64}$/.test(payload.gameKey)) return;
          const previous = gameInvites.get(authenticatedSession.roomId);
          if (previous?.inviteId === payload.inviteId && previous.expiresAt > Date.now()) return;
          if (typeof payload.inviteId !== 'string' || !/^[\w-]{1,100}$/.test(payload.inviteId)) return;
          for (const [room, invite] of gameInvites) if (invite.expiresAt < Date.now()) { clearTimeout(invite.timer); gameInvites.delete(room); }
          clearTimeout(previous?.timer);
          const invite = { inviteId: payload.inviteId, gameKey: payload.gameKey,
            gameTitle: String(payload.gameTitle || payload.gameKey).slice(0, 100),
            inviterId: authenticatedSession.participantId, expiresAt: Date.now() + 300000 };
          invite.timer = setTimeout(() => {
            if (gameInvites.get(authenticatedSession.roomId) !== invite || invite.sessionId) return;
            gameInvites.delete(authenticatedSession.roomId);
            broadcastToRoom(authenticatedSession.roomId, { type: 'GAME_INVITE_EXPIRED', inviteId: invite.inviteId });
          }, 300000);
          invite.timer.unref?.();
          gameInvites.set(authenticatedSession.roomId, invite);

          broadcastToRoom(authenticatedSession.roomId, {
            type: 'GAME_INVITE_RECEIVED',
            inviteId: payload.inviteId || ('ginv_' + Date.now()),
            gameKey: payload.gameKey,
            gameTitle: payload.gameTitle,
            inviterId: authenticatedSession.participantId,
            inviterName: authenticatedSession.displayName,
            timestamp: Date.now()
          }, ws);
          return;
        }

        if (payload.type === 'GAME_INVITE_CANCEL') {
          const invite = gameInvites.get(authenticatedSession.roomId);
          if (!invite || invite.inviteId !== payload.inviteId || !(invite.inviterId === authenticatedSession.participantId)) return;
          clearTimeout(invite.timer);
          gameInvites.delete(authenticatedSession.roomId);

          broadcastToRoom(authenticatedSession.roomId, {
            type: 'GAME_INVITE_CANCELLED',
            inviteId: payload.inviteId,
            inviterId: authenticatedSession.participantId
          }, ws);
          return;
        }

        if (payload.type === 'GAME_INVITE_DECLINE') {
          const invite = gameInvites.get(authenticatedSession.roomId);
          if (!invite || invite.inviteId !== payload.inviteId || !(invite.inviterId !== authenticatedSession.participantId)) return;
          clearTimeout(invite.timer);
          gameInvites.delete(authenticatedSession.roomId);

          broadcastToRoom(authenticatedSession.roomId, {
            type: 'GAME_INVITE_DECLINED',
            inviteId: payload.inviteId,
            declinerId: authenticatedSession.participantId,
            declinerName: authenticatedSession.displayName
          }, ws);
          return;
        }

        if (payload.type === 'GAME_INVITE_ACCEPT') {
          const invite = gameInvites.get(authenticatedSession.roomId);
          if (!invite || invite.inviteId !== payload.inviteId || invite.inviterId === authenticatedSession.participantId || invite.expiresAt < Date.now()) {
            ws.send(JSON.stringify({ type: 'ERROR', code: 'INVITE_EXPIRED', message: 'This challenge is no longer available.' }));
            return;
          }
          if (invite.sessionId) { sendGameState(authenticatedSession.roomId, invite.sessionId); return; }
          clearTimeout(invite.timer);
          try {
            const snapshot = db.createGameSession(authenticatedSession.roomId, authenticatedSession.participantId, {
              gameId: invite.gameKey, gameMode: 'simultaneous_submit_reveal', totalRounds: 3
            });
            realtimeGames.start(authenticatedSession.roomId, authenticatedSession.participantId, invite.gameKey, snapshot.id);
            invite.sessionId = snapshot.id;
            for (const socket of roomSockets.get(authenticatedSession.roomId) || []) {
              if (socket.readyState !== WebSocket.OPEN) continue;
              socket.send(JSON.stringify({ type: 'GAME_START_SYNC', inviteId: invite.inviteId,
                gameKey: invite.gameKey, gameTitle: invite.gameTitle, sessionId: snapshot.id,
                acceptedBy: authenticatedSession.participantId, acceptedByName: authenticatedSession.displayName,
                liveSnapshot: realtimeGames.get(snapshot.id, socket.participantId) }));
            }
          } catch (error) { ws.send(JSON.stringify({ type: 'ERROR', code: 'GAME_START_FAILED', message: error.message })); }
          return;
        }

        if (payload.type === 'GAME_REALTIME_ACTION') {

          if (payload.action !== 'GAME_CLOSED' && payload.action !== 'PING_BENCHMARK') {
            ws.send(JSON.stringify({ type: 'ERROR', code: 'USE_GAME_COMMAND', message: 'Use the authenticated game command endpoint.' }));
            return;
          }

          if (payload.action === 'GAME_CLOSED') {
            const current = realtimeGames.current(authenticatedSession.roomId, authenticatedSession.participantId);
            if (!current || current.id !== payload.sessionId) return;
            realtimeGames.apply(current.id, authenticatedSession.participantId, {
              action: 'close', commandId: `close-${current.version}`, version: current.version
            });
            payload.data = { sender: authenticatedSession.displayName };
          }
          broadcastToRoom(authenticatedSession.roomId, {
            type: 'GAME_REALTIME_ACTION',
            gameKey: payload.gameKey,
            sessionId: payload.sessionId,
            action: payload.action,
            senderId: authenticatedSession.participantId,
            senderName: authenticatedSession.displayName,
            data: payload.data,
            timestamp: Date.now()
          }, ws);
          return;
        }

        if (payload.type === 'MINI_SUDOKU_PRESENCE') {
          broadcastToRoom(authenticatedSession.roomId, {
            type: 'MINI_SUDOKU_PRESENCE_UPDATED',
            participantId: authenticatedSession.participantId,
            displayName: authenticatedSession.displayName,
            selectedCellIndex: payload.selectedCellIndex,
            timestamp: Date.now()
          }, ws);
          return;
        }

        if (payload.type === 'ALOO_GOLF_AIMING') {
          broadcastToRoom(authenticatedSession.roomId, {
            type: 'ALOO_GOLF_AIMING_UPDATED',
            participantId: authenticatedSession.participantId,
            displayName: authenticatedSession.displayName,
            aimAngle: payload.aimAngle,
            aimPower: payload.aimPower,
            timestamp: Date.now()
          }, ws);
          return;
        }

        if (payload.type === 'SPEED_CHESS_HOVER_SQUARE') {
          broadcastToRoom(authenticatedSession.roomId, {
            type: 'SPEED_CHESS_PARTNER_SQUARE',
            participantId: authenticatedSession.participantId,
            displayName: authenticatedSession.displayName,
            square: payload.square,
            piece: payload.piece,
            timestamp: Date.now()
          }, ws);
          return;
        }

        if (payload.type === 'JIGSAW_PIECE_DRAG') {
          broadcastToRoom(authenticatedSession.roomId, {
            type: 'JIGSAW_PARTNER_DRAGGING',
            sessionId: payload.sessionId,
            participantId: authenticatedSession.participantId,
            displayName: authenticatedSession.displayName,
            pieceId: payload.pieceId,
            x: payload.x,
            y: payload.y,
            isDragging: payload.isDragging !== false,
            timestamp: Date.now()
          }, ws);
          return;
        }

        if (payload.type === 'JIGSAW_PLACE_PIECE' || payload.type === 'PLACE_PIECE') {
          broadcastToRoom(authenticatedSession.roomId, {
            type: 'JIGSAW_PARTNER_PLACED',
            sessionId: payload.sessionId,
            participantId: authenticatedSession.participantId,
            displayName: authenticatedSession.displayName,
            pieceId: payload.pieceId,
            x: payload.x,
            y: payload.y,
            timestamp: Date.now()
          }, ws);
          return;
        }

        if (payload.type === 'LUDO_ROLL_DICE' || (payload.type === 'ROLL_DICE' && payload.key === 'ludo_duel')) {
          try {
            const snapshot = db.rollLudoDice(payload.matchId, authenticatedSession.participantId, payload.commandId, payload.expectedVersion);
            broadcastToRoom(authenticatedSession.roomId, {
              type: 'LUDO_DICE_ROLLED',
              matchId: payload.matchId,
              participantId: authenticatedSession.participantId,
              rollVal: snapshot.lastRoll,
              snapshot
            });
          } catch (e) {
            try {
              const snap = db.getLudoSnapshot(payload.matchId, authenticatedSession.participantId);
              ws.send(JSON.stringify({ type: 'LUDO_STATE_UPDATE', snapshot: snap, error: e.message }));
            } catch (ignore) {}
          }
          return;
        }

        if (payload.type === 'LUDO_MOVE_TOKEN' || (payload.type === 'MOVE_TOKEN' && payload.key === 'ludo_duel')) {
          try {
            const snapshot = db.moveLudoToken(payload.matchId, authenticatedSession.participantId, payload.tokenId, payload.commandId, payload.expectedVersion);
            broadcastToRoom(authenticatedSession.roomId, {
              type: snapshot.status === 'finished' ? 'LUDO_MATCH_FINISHED' : 'LUDO_TOKEN_MOVED',
              matchId: payload.matchId,
              participantId: authenticatedSession.participantId,
              tokenId: payload.tokenId,
              snapshot
            });
          } catch (e) {
            try {
              const snap = db.getLudoSnapshot(payload.matchId, authenticatedSession.participantId);
              ws.send(JSON.stringify({ type: 'LUDO_STATE_UPDATE', snapshot: snap, error: e.message }));
            } catch (ignore) {}
          }
          return;
        }

        if (payload.type === 'PENALTY_COMMIT_CHOICE' || payload.type === 'SHOOT_BALL' || (payload.type === 'COMMIT_CHOICE' && payload.key === 'penalty')) {
          try {
            let matchId = payload.matchId;
            if (!matchId) {
              const currentMatch = db.getOrCreatePenaltyMatch(authenticatedSession.roomId, authenticatedSession.participantId);
              matchId = currentMatch.matchId;
            }
            const priorKick = db.getPenaltySnapshot(matchId, authenticatedSession.participantId).currentKickNumber;
            const snapshot = db.commitPenaltyChoice(
              matchId,
              authenticatedSession.participantId,
              payload.role,
              payload.zone,
              payload.clientCommandId || payload.actionId,
              payload.expectedVersion
            );

            if (snapshot.lastResolvedKick?.kickNumber === priorKick && (snapshot.currentKickNumber !== priorKick || snapshot.status === 'finished')) {
              broadcastToRoom(authenticatedSession.roomId, {
                type: snapshot.status === 'finished' ? 'PENALTY_MATCH_FINISHED' : 'PENALTY_KICK_RESOLVED',
                matchId,
                resolvedKick: snapshot.lastResolvedKick,
                snapshot
              });
            } else {
              broadcastToRoom(authenticatedSession.roomId, {
                type: 'PENALTY_CHOICE_LOCKED',
                matchId,
                participantId: authenticatedSession.participantId,
                role: payload.role,
                snapshot
              });
            }
          } catch (e) {
            try {
              if (payload.matchId) {
                const snap = db.getPenaltySnapshot(payload.matchId, authenticatedSession.participantId);
                ws.send(JSON.stringify({ type: 'PENALTY_STATE_UPDATE', snapshot: snap, error: e.message }));
              }
            } catch (ignore) {}
          }
          return;
        }

        if (payload.type === 'BASKETBALL_SUBMIT_SHOT' || payload.type === 'HOOP_SHOT' || (payload.type === 'SUBMIT_SHOT' && (payload.key === 'basketball_rivalry' || payload.key === 'basketball'))) {
          try {
            let matchId = payload.matchId;
            if (!matchId) {
              const currentMatch = db.getOrCreateBasketballMatch(authenticatedSession.roomId, authenticatedSession.participantId);
              matchId = currentMatch.matchId;
            }
            const aim = typeof payload.normalizedAim === 'number' ? payload.normalizedAim : (typeof payload.aim === 'number' ? payload.aim : 0.0);
            const release = typeof payload.normalizedRelease === 'number' ? payload.normalizedRelease : (typeof payload.release === 'number' ? payload.release : 0.5);
            const snapshot = db.submitBasketballShot(
              matchId,
              authenticatedSession.participantId,
              aim,
              release,
              payload.idempotencyKey || payload.clientCommandId || payload.actionId,
              payload.expectedVersion
            );

            broadcastToRoom(authenticatedSession.roomId, {
              type: snapshot.status === 'finished' ? 'BASKETBALL_MATCH_FINISHED' : 'BASKETBALL_SHOT_RESOLVED',
              matchId,
              shot: snapshot.lastResolvedShot,
              snapshot
            });
          } catch (e) {
            try {
              if (payload.matchId) {
                const snap = db.getBasketballSnapshot(payload.matchId, authenticatedSession.participantId);
                ws.send(JSON.stringify({ type: 'BASKETBALL_STATE_UPDATE', snapshot: snap, error: e.message }));
              }
            } catch (ignore) {}
          }
          return;
        }

        if (payload.type === 'BASKETBALL_AIM_MOVE') {
          broadcastToRoom(authenticatedSession.roomId, {
            type: 'BASKETBALL_PARTNER_AIMING',
            matchId: payload.matchId,
            participantId: authenticatedSession.participantId,
            aim: payload.aim,
            timestamp: Date.now()
          }, ws);
          return;
        }

        if (payload.type?.startsWith('CALL_')) {
          const roomId = authenticatedSession.roomId;
          const actor = authenticatedSession.participantId;
          let call = activeCalls.get(roomId);
          if (call && call.expiresAt < Date.now()) {
            clearTimeout(call.timer); activeCalls.delete(roomId); call = null;
          }
          if (payload.type === 'CALL_INITIATE') {
            if (typeof payload.callId !== 'string' || !/^[\w-]{1,100}$/.test(payload.callId)) { ws.send(JSON.stringify({ type: 'ERROR', code: 'INVALID_CALL_ID', message: 'A unique call ID is required' })); return; }
            if (call?.id === payload.callId && call.caller === actor) return;
            if (call) { ws.send(JSON.stringify({ type: 'CALL_DECLINED', callId: payload.callId, reason: 'busy' })); return; }
            const partner = getRoomOnlineParticipantIds(roomId).find(id => id !== actor);
            if (!partner) { ws.send(JSON.stringify({ type: 'CALL_DECLINED', callId: payload.callId, reason: 'offline' })); return; }
            call = { id: payload.callId, caller: actor, callee: partner, state: 'ringing', expiresAt: Date.now() + 45000 };
            call.timer = setTimeout(() => {
              if (activeCalls.get(roomId) !== call || call.state !== 'ringing') return;
              activeCalls.delete(roomId); broadcastToRoom(roomId, { type: 'CALL_ENDED', callId: payload.callId, reason: 'unanswered' });
            }, 45000);
            call.timer.unref?.(); activeCalls.set(roomId, call);
          } else {
            if (!call || payload.callId !== call.id || ![call.caller, call.callee].includes(actor)) {
              ws.send(JSON.stringify({ type: 'ERROR', code: 'INVALID_CALL_STATE', message: 'No active call for this participant' })); return;
            }
            if (payload.type === 'CALL_ACCEPT') {
              if (actor !== call.callee || call.state !== 'ringing') return;
              call.state = 'accepted'; clearTimeout(call.timer); call.expiresAt = Date.now() + 4 * 60 * 60 * 1000;
            } else if (payload.type === 'CALL_DECLINE' || payload.type === 'CALL_END') {
              if (payload.type === 'CALL_DECLINE' && (actor !== call.callee || call.state !== 'ringing')) return;
              clearTimeout(call.timer); activeCalls.delete(roomId);
            } else if (call.state !== 'accepted' || (payload.type === 'CALL_OFFER' && actor !== call.caller) || (payload.type === 'CALL_ANSWER' && actor !== call.callee)) {
              ws.send(JSON.stringify({ type: 'ERROR', code: 'INVALID_CALL_STATE', message: 'Call must be accepted before media signaling' })); return;
            }
          }
        }

        if (payload.type === 'CALL_INITIATE') {
          broadcastToRoom(authenticatedSession.roomId, {
            type: 'CALL_INCOMING', callId: payload.callId,
            callType: payload.callType || 'video',
            callerId: authenticatedSession.participantId,
            callerName: authenticatedSession.displayName,
            timestamp: Date.now()
          }, ws);
          return;
        }

        if (payload.type === 'CALL_ACCEPT') {
          broadcastToRoom(authenticatedSession.roomId, {
            type: 'CALL_ACCEPTED', callId: payload.callId,
            callType: payload.callType || 'video',
            acceptedBy: authenticatedSession.participantId,
            acceptedByName: authenticatedSession.displayName,
            timestamp: Date.now()
          }, ws);
          return;
        }

        if (payload.type === 'CALL_DECLINE') {
          broadcastToRoom(authenticatedSession.roomId, {
            type: 'CALL_DECLINED', callId: payload.callId,
            declinedBy: authenticatedSession.participantId,
            declinedByName: authenticatedSession.displayName,
            reason: payload.reason || 'declined',
            timestamp: Date.now()
          }, ws);
          return;
        }

        if (payload.type === 'CALL_OFFER') {
          broadcastToRoom(authenticatedSession.roomId, {
            type: 'CALL_OFFER', callId: payload.callId,
            callType: payload.callType || 'video',
            sdp: payload.sdp,
            senderId: authenticatedSession.participantId,
            senderName: authenticatedSession.displayName
          }, ws);
          return;
        }

        if (payload.type === 'CALL_ANSWER') {
          broadcastToRoom(authenticatedSession.roomId, {
            type: 'CALL_ANSWER', callId: payload.callId,
            sdp: payload.sdp,
            senderId: authenticatedSession.participantId,
            senderName: authenticatedSession.displayName
          }, ws);
          return;
        }

        if (payload.type === 'CALL_ICE_CANDIDATE') {
          broadcastToRoom(authenticatedSession.roomId, {
            type: 'CALL_ICE_CANDIDATE', callId: payload.callId,
            candidate: payload.candidate,
            senderId: authenticatedSession.participantId
          }, ws);
          return;
        }

        if (payload.type === 'CALL_END') {
          broadcastToRoom(authenticatedSession.roomId, {
            type: 'CALL_ENDED', callId: payload.callId,
            endedBy: authenticatedSession.participantId,
            endedByName: authenticatedSession.displayName,
            timestamp: Date.now()
          }, ws);
          return;
        }

        if (payload.type === 'CALL_MEDIA_STATE') {
          broadcastToRoom(authenticatedSession.roomId, {
            type: 'CALL_MEDIA_STATE', callId: payload.callId,
            isMicMuted: !!payload.isMicMuted,
            isCamMuted: !!payload.isCamMuted,
            isDeafened: !!payload.isDeafened,
            senderId: authenticatedSession.participantId,
            senderName: authenticatedSession.displayName
          }, ws);
          return;
        }

        if (payload.type === 'OBJECT_GUESS_READY') {
          try {
            const snapshot = db.setObjectGuessReady(payload.ogRoomId, authenticatedSession.participantId, !!payload.isReady);
            broadcastToRoom(authenticatedSession.roomId, {
              type: 'OBJECT_GUESS_READY_CHANGED',
              ogRoomId: payload.ogRoomId,
              participantId: authenticatedSession.participantId,
              isReady: !!payload.isReady,
              snapshot
            });
            if (snapshot.currentRound && snapshot.currentRound.status === 'active') {
              broadcastToRoom(authenticatedSession.roomId, {
                type: 'OBJECT_GUESS_ROUND_STARTED',
                ogRoomId: payload.ogRoomId,
                roundNumber: snapshot.currentRound.roundNumber
              });
            }
          } catch (e) {
            ws.send(JSON.stringify({ type: 'ERROR', message: e.message }));
          }
          return;
        }

        if (payload.type === 'OBJECT_GUESS_SUBMIT_GUESS') {
          try {
            const result = db.submitObjectGuess(payload.ogRoomId, authenticatedSession.participantId, payload.guess, { requestId: payload.requestId });
            broadcastToRoom(authenticatedSession.roomId, {
              type: 'OBJECT_GUESS_RESULT',
              ogRoomId: payload.ogRoomId,
              guesserId: authenticatedSession.participantId,
              guesserName: authenticatedSession.displayName,
              isCorrect: result.isCorrect,
              isWinner: !!result.isWinner,
              winnerParticipantId: result.winnerParticipantId,
              roundStatus: result.roundStatus
            });
            if (result.isWinner) {
              broadcastToRoom(authenticatedSession.roomId, {
                type: 'OBJECT_GUESS_ROUND_COMPLETED',
                ogRoomId: payload.ogRoomId,
                winnerParticipantId: result.winnerParticipantId,
                winnerName: authenticatedSession.displayName,
                revealedAssignments: result.snapshot ? result.snapshot.revealedAssignments : null
              });
            }
          } catch (e) {
            ws.send(JSON.stringify({ type: 'ERROR', message: e.message }));
          }
          return;
        }

        if (payload.type === 'OBJECT_GUESS_CHAT') {
          try {
            const chatMsg = db.sendObjectGuessChat(payload.ogRoomId, authenticatedSession.participantId, payload.message, payload.clientMessageId);
            broadcastToRoom(authenticatedSession.roomId, {
              type: 'OBJECT_GUESS_CHAT_MESSAGE',
              ogRoomId: payload.ogRoomId,
              message: chatMsg
            });
          } catch (e) {
            ws.send(JSON.stringify({ type: 'ERROR', message: e.message }));
          }
          return;
        }

        if (payload.type === 'OBJECT_GUESS_REMATCH') {
          try {
            const snapshot = db.requestObjectGuessRematch(payload.ogRoomId, authenticatedSession.participantId);
            broadcastToRoom(authenticatedSession.roomId, {
              type: 'OBJECT_GUESS_REMATCH_STARTED',
              ogRoomId: payload.ogRoomId,
              requestedBy: authenticatedSession.participantId,
              roundNumber: snapshot.currentRound.roundNumber,
              snapshot
            });
          } catch (e) {
            ws.send(JSON.stringify({ type: 'ERROR', message: e.message }));
          }
          return;
        }

        if (payload.type === 'GUESS_NUMBER_LOCK_SECRET') {
          try {
            const result = db.lockGuessNumberSecret(payload.gnRoomId, authenticatedSession.participantId, payload.secret);
            broadcastToRoom(authenticatedSession.roomId, {
              type: 'GUESS_NUMBER_SECRET_LOCKED',
              gnRoomId: payload.gnRoomId,
              participantId: authenticatedSession.participantId,
              participantName: authenticatedSession.displayName,
              roundStarted: result.roundStarted,
              currentTurnParticipantId: result.snapshot?.currentRound?.currentTurnParticipantId
            });
            if (result.roundStarted) {
              broadcastToRoom(authenticatedSession.roomId, {
                type: 'GUESS_NUMBER_ROUND_STARTED',
                gnRoomId: payload.gnRoomId,
                roundNumber: result.snapshot?.currentRound?.roundNumber,
                currentTurnParticipantId: result.snapshot?.currentRound?.currentTurnParticipantId
              });
            }
          } catch (e) {
            ws.send(JSON.stringify({ type: 'ERROR', message: e.message }));
          }
          return;
        }

        if (payload.type === 'GUESS_NUMBER_SUBMIT_GUESS') {
          try {
            const result = db.submitGuessNumberGuess(payload.gnRoomId, authenticatedSession.participantId, payload.guess, payload.requestId);
            broadcastToRoom(authenticatedSession.roomId, {
              type: 'GUESS_NUMBER_RESULT',
              gnRoomId: payload.gnRoomId,
              guesserId: authenticatedSession.participantId,
              guesserName: authenticatedSession.displayName,
              guess: result.guess,
              clue: result.clue,
              isClose: result.isClose,
              message: result.message,
              isWinner: !!result.isWinner,
              winnerParticipantId: result.snapshot?.currentRound?.winnerParticipantId,
              currentTurnParticipantId: result.snapshot?.currentRound?.currentTurnParticipantId
            });
            if (result.isWinner) {
              broadcastToRoom(authenticatedSession.roomId, {
                type: 'GUESS_NUMBER_ROUND_COMPLETED',
                gnRoomId: payload.gnRoomId,
                winnerParticipantId: authenticatedSession.participantId,
                winnerName: authenticatedSession.displayName,
                revealedSecrets: result.snapshot ? result.snapshot.revealedSecrets : null
              });
            }
          } catch (e) {
            ws.send(JSON.stringify({ type: 'ERROR', message: e.message }));
          }
          return;
        }

        if (payload.type === 'GUESS_NUMBER_CHAT') {
          try {
            const chatMsg = db.sendGuessNumberChat(payload.gnRoomId, authenticatedSession.participantId, payload.message, payload.clientMessageId);
            broadcastToRoom(authenticatedSession.roomId, {
              type: 'GUESS_NUMBER_CHAT_MESSAGE',
              gnRoomId: payload.gnRoomId,
              message: chatMsg
            });
          } catch (e) {
            ws.send(JSON.stringify({ type: 'ERROR', message: e.message }));
          }
          return;
        }

        if (payload.type === 'GUESS_NUMBER_REMATCH') {
          try {
            const result = db.requestGuessNumberRematch(payload.gnRoomId, authenticatedSession.participantId);
            broadcastToRoom(authenticatedSession.roomId, {
              type: 'GUESS_NUMBER_REMATCH_STARTED',
              gnRoomId: payload.gnRoomId,
              requestedBy: authenticatedSession.participantId,
              roundNumber: result.roundNumber
            });
          } catch (e) {
            ws.send(JSON.stringify({ type: 'ERROR', message: e.message }));
          }
          return;
        }
      } catch (err) {
        console.warn('WS message error:', err);
      }
    });

    ws.on('close', () => {
      if (subscribedRoomId) {
        leaveRoom(ws, subscribedRoomId, authenticatedSession?.participantId);
        const call = activeCalls.get(subscribedRoomId);
        if (call && !getRoomOnlineParticipantIds(subscribedRoomId).includes(authenticatedSession?.participantId)) {
          clearTimeout(call.timer); activeCalls.delete(subscribedRoomId);
          broadcastToRoom(subscribedRoomId, { type: 'CALL_ENDED', callId: call.id, reason: 'disconnected' });
        }

        broadcastToRoom(subscribedRoomId, {
          type: 'PARTICIPANT_DISCONNECTED',
          participantId: authenticatedSession?.participantId
        }, ws);
        broadcastPresence(subscribedRoomId);
      }
    });
  });

  return { server, wss, db };
}

if (process.argv[1] && /(?:^|[\\/])server\.js$/.test(process.argv[1]) && !process.argv[1].includes('live-server')) {
  const { server, db } = createServerInstance();
  server.listen(PORT, () => {
    console.log(`Rasmalai Web App running at http://localhost:${PORT}/`);
  });
}
