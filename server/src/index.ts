import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import cors from 'cors';
import { Server } from 'socket.io';
import {
  PIXEL_AVATARS,
  type BotDifficulty,
  type PlayerProfile,
  type RoomSettings,
} from '../../shared/types.js';
import { GameManager } from './gameManager.js';
import {
  getDailyArchiveList,
  getDailyBeeByDateKey,
  getDailyBeePuzzle,
} from './dailyBee.js';
import { lookupPronunciation, synthesizeOpenAITts } from './pronouncer.js';
import { ratingStore } from './ratings.js';
import { pickWord } from './words.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3001;

const DEFAULT_ALLOWED_ORIGINS = [
  'https://razium1.github.io',
  'https://nectar-spelling-bee.netlify.app',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];

const EXTRA_ORIGINS = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const ALLOWED_ORIGINS = new Set([...DEFAULT_ALLOWED_ORIGINS, ...EXTRA_ORIGINS]);

function isOriginAllowed(origin: string | undefined): boolean {
  if (!origin) return true; // Same-origin or curl/healthchecks
  return ALLOWED_ORIGINS.has(origin);
}

const app = express();
app.use(
  cors({
    origin: (origin, cb) => cb(null, isOriginAllowed(origin)),
    methods: ['GET', 'POST'],
  }),
);
app.use(express.json({ limit: '16kb' }));

// Lightweight IP rate limiter for REST API endpoints (120 req/min per IP)
const ipHits = new Map<string, { count: number; resetAt: number }>();
app.use('/api', (req, res, next) => {
  const ip = req.ip || 'unknown';
  const now = Date.now();
  const entry = ipHits.get(ip);
  if (!entry || now > entry.resetAt) {
    ipHits.set(ip, { count: 1, resetAt: now + 60_000 });
    next();
    return;
  }
  entry.count += 1;
  if (entry.count > 120) {
    res.status(429).json({ error: 'Too many requests' });
    return;
  }
  next();
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: (origin, cb) => cb(null, isOriginAllowed(origin)),
    methods: ['GET', 'POST'],
  },
  maxHttpBufferSize: 16 * 1024, // 16KB max payload per WebSocket frame
});

const gameManager = new GameManager(io);

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', ...gameManager.getStats() });
});

app.get('/api/daily', (_req, res) => {
  res.json(getDailyBeePuzzle());
});

app.get('/api/daily/archive', (_req, res) => {
  res.json({ days: getDailyArchiveList(14) });
});

app.get('/api/daily/:dateKey', (req, res) => {
  const puzzle = getDailyBeeByDateKey(req.params.dateKey);
  if (!puzzle) {
    res.status(404).json({ error: 'Archive puzzle not found' });
    return;
  }
  res.json(puzzle);
});

app.get('/api/leaderboard', (req, res) => {
  const me = typeof req.query.me === 'string' ? req.query.me : undefined;
  res.json({ leaderboard: ratingStore.getLeaderboard(25, me) });
});

const VALID_AVATAR_IDS = new Set(PIXEL_AVATARS.map((a) => a.id));

app.get('/api/leaderboard/unlimited', (req, res) => {
  const me = typeof req.query.me === 'string' ? req.query.me : undefined;
  res.json({ leaderboard: ratingStore.getUnlimitedLeaderboard(25, me) });
});

app.post('/api/unlimited/score', (req, res) => {
  const body = req.body as Record<string, unknown>;
  const guestId =
    typeof body?.guestId === 'string' && /^[a-zA-Z0-9_-]{6,64}$/.test(body.guestId)
      ? body.guestId
      : null;
  if (!guestId) {
    res.status(400).json({ error: 'Invalid guestId' });
    return;
  }
  const name =
    typeof body?.name === 'string' && body.name.trim().length > 0
      ? body.name.trim().replace(/\s+/g, ' ').slice(0, 18)
      : 'Speller';
  const avatar =
    typeof body?.avatar === 'string' && VALID_AVATAR_IDS.has(body.avatar)
      ? body.avatar
      : 'worker';
  const words = Math.min(507, Math.max(0, Math.round(Number(body?.words) || 0)));
  const bestStreak = Math.min(words, Math.max(0, Math.round(Number(body?.bestStreak) || 0)));
  const tierReached = Math.min(5, Math.max(1, Math.round(Number(body?.tierReached) || 1)));

  ratingStore.recordUnlimitedRun({
    guestId,
    name,
    avatar,
    words,
    bestStreak,
    tierReached,
  });
  res.json({ ok: true });
});

app.get('/api/player/:guestId', (req, res) => {
  const rec = ratingStore.getByGuestId(req.params.guestId);
  res.json({
    record: rec ?? {
      guestId: req.params.guestId,
      name: 'Speller',
      avatar: 'worker',
      elo: 1000,
      wins: 0,
      losses: 0,
      updatedAt: Date.now(),
    },
  });
});

app.get('/api/words/random', (req, res) => {
  const tierNum = Math.min(5, Math.max(1, Number(req.query.tier) || 1)) as
    | 1
    | 2
    | 3
    | 4
    | 5;
  const excludeRaw = typeof req.query.exclude === 'string' ? req.query.exclude : '';
  const used = new Set(
    excludeRaw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
  const entry = pickWord(tierNum, used);
  res.json({
    ...entry,
    letterCount: entry.word.length,
  });
});

app.get('/api/pronounce/:word', async (req, res) => {
  const result = await lookupPronunciation(req.params.word);
  res.json({
    ...result,
    hasStudioTts: Boolean(process.env.OPENAI_API_KEY),
  });
});

app.get('/api/tts', async (req, res) => {
  const text = typeof req.query.text === 'string' ? req.query.text.slice(0, 160) : '';
  if (!text) {
    res.status(400).json({ error: 'Missing text' });
    return;
  }
  const buf = await synthesizeOpenAITts(text);
  if (!buf) {
    res.status(404).json({ error: 'Studio TTS not configured' });
    return;
  }
  res.setHeader('Content-Type', 'audio/mpeg');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(buf);
});

// Serve built client in production if present
const clientDist = path.resolve(__dirname, '../../../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

io.on('connection', (socket) => {
  // Send initial room directory & online count
  socket.emit('rooms:list', {
    rooms: gameManager.getPublicRooms(),
    playersOnline: io.engine.clientsCount,
  });
  gameManager.broadcastRoomDirectory();

  socket.on('rooms:get', () => {
    socket.emit('rooms:list', {
      rooms: gameManager.getPublicRooms(),
      playersOnline: io.engine.clientsCount,
    });
  });

  socket.on('queue:join', (payload: PlayerProfile | { profile: PlayerProfile; rated?: boolean }) => {
    if ('profile' in payload) {
      gameManager.joinQuickMatch(socket, payload.profile, Boolean(payload.rated));
    } else {
      gameManager.joinQuickMatch(socket, payload, false);
    }
  });

  socket.on('queue:leave', () => {
    gameManager.leaveQuickMatch(socket);
  });

  socket.on(
    'solo:start',
    (payload: { profile: PlayerProfile; difficulty?: BotDifficulty }) => {
      gameManager.startSoloVsBot(socket, payload.profile, payload.difficulty ?? 'sharp');
    },
  );

  socket.on(
    'room:create',
    (
      payload: { profile: PlayerProfile; settings?: Partial<RoomSettings> },
      cb?: (res: { ok: boolean; code?: string; error?: string }) => void,
    ) => {
      const res = gameManager.createRoom(socket, payload.profile, payload.settings);
      cb?.(res);
    },
  );

  socket.on(
    'room:join',
    (
      payload: { code: string; profile: PlayerProfile },
      cb?: (res: { ok: boolean; code?: string; error?: string }) => void,
    ) => {
      const res = gameManager.joinRoom(socket, payload.code, payload.profile);
      cb?.(res);
    },
  );

  socket.on('room:leave', () => {
    gameManager.leaveCurrentRoom(socket);
  });

  socket.on('room:settings', (partial: Partial<RoomSettings>) => {
    gameManager.updateSettings(socket, partial);
  });

  socket.on('room:addBot', (payload: { difficulty?: BotDifficulty }) => {
    gameManager.addBot(socket, payload?.difficulty ?? 'sharp');
  });

  socket.on('room:removeBot', (payload: { botId: string }) => {
    gameManager.removeBot(socket, payload.botId);
  });

  socket.on(
    'room:start',
    (cb?: (res: { ok: boolean; error?: string }) => void) => {
      const res = gameManager.startGame(socket);
      cb?.(res);
    },
  );

  socket.on('room:rematch', () => {
    gameManager.rematch(socket);
  });

  socket.on('room:returnLobby', () => {
    gameManager.returnToLobby(socket);
  });

  socket.on('turn:typing', (input: string) => {
    gameManager.handleTyping(socket, input);
  });

  socket.on('turn:submit', (submission: string) => {
    gameManager.handleSubmit(socket, submission);
  });

  socket.on('room:reaction', (emoji: string) => {
    gameManager.sendReaction(socket, emoji);
  });

  socket.on('disconnect', () => {
    gameManager.handleDisconnect(socket);
    gameManager.broadcastRoomDirectory();
  });
});

server.listen(PORT, () => {
  console.log(`🐝 NECTAR server listening on http://localhost:${PORT}`);
});
