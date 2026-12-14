import express from 'express';
import http from 'http';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { COUNTRY_BY_CODE } from './src/data/countries.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const DATA_DIR = path.join(__dirname, 'data');
const STATE_FILE = path.join(DATA_DIR, 'season-state.json');
const SEASON_DURATION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const MAX_CHAT_HISTORY = 60;
const CHALLENGE_TTL_MS = 180_000;
const MIN_HUMAN_DELAY_MS = 100;

interface DailyVotesRecord {
  date: string; // YYYY-MM-DD (UTC)
  voters: Record<string, string>; // ipHash or deviceHash -> countryCode
}

interface ChatMessage {
  id: string;
  room: string;
  username: string;
  countryCode: string;
  text: string;
  ts: number;
}

interface SeasonState {
  seasonNumber: number;
  seasonStartsAt: number;
  seasonEndsAt: number;
  anonSalt: string;
  votes: Record<string, number>;
  dailyVotes: DailyVotesRecord;
  chatMessages: Record<string, ChatMessage[]>;
}

interface PulseEvent {
  countryCode: string;
  amount: number;
  ts: number;
}

interface ClientMeta {
  rooms: Set<string>;
  lastMsgTs: number;
  lastMsgText: string;
  msgBurstCount: number;
  msgBurstResetAt: number;
}

interface ChallengePayload {
  nonce: string;
  answerId: string;
  ipHash: string;
  iat: number;
  exp: number;
}

const PIXEL_ICONS = [
  { key: 'crown', label: 'Crown' },
  { key: 'rocket', label: 'Rocket' },
  { key: 'bolt', label: 'Lightning' },
  { key: 'gem', label: 'Diamond' },
  { key: 'star', label: 'Star' },
  { key: 'globe', label: 'Globe' },
  { key: 'flame', label: 'Flame' },
  { key: 'shield', label: 'Shield' },
] as const;

function getUtcDateString(ts = Date.now()): string {
  return new Date(ts).toISOString().slice(0, 10);
}

function getNextUtcMidnightTs(ts = Date.now()): number {
  const d = new Date(ts);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0, 0);
}

function isValidRoom(room: unknown): room is string {
  if (typeof room !== 'string') return false;
  if (room === 'global') return true;
  if (room.startsWith('country:')) {
    const code = room.slice('country:'.length);
    return Boolean(COUNTRY_BY_CODE[code]);
  }
  return false;
}

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function loadOrInitState(): SeasonState {
  const today = getUtcDateString();
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<SeasonState>;
      if (
        typeof parsed.seasonNumber === 'number' &&
        typeof parsed.seasonEndsAt === 'number' &&
        parsed.votes &&
        typeof parsed.votes === 'object'
      ) {
        const now = Date.now();
        const salt =
          typeof parsed.anonSalt === 'string' && parsed.anonSalt.length >= 32
            ? parsed.anonSalt
            : crypto.randomBytes(32).toString('hex');

        const dailyVotes: DailyVotesRecord =
          parsed.dailyVotes &&
          parsed.dailyVotes.date === today &&
          parsed.dailyVotes.voters &&
          typeof parsed.dailyVotes.voters === 'object'
            ? parsed.dailyVotes
            : { date: today, voters: {} };

        const chatMessages: Record<string, ChatMessage[]> =
          parsed.chatMessages && typeof parsed.chatMessages === 'object'
            ? parsed.chatMessages
            : {};

        if (now >= parsed.seasonEndsAt) {
          const nextState: SeasonState = {
            seasonNumber: parsed.seasonNumber + 1,
            seasonStartsAt: now,
            seasonEndsAt: now + SEASON_DURATION_MS,
            anonSalt: salt,
            votes: {},
            dailyVotes,
            chatMessages,
          };
          fs.writeFileSync(STATE_FILE, JSON.stringify(nextState, null, 2));
          return nextState;
        }

        return {
          seasonNumber: parsed.seasonNumber,
          seasonStartsAt: parsed.seasonStartsAt || now,
          seasonEndsAt: parsed.seasonEndsAt,
          anonSalt: salt,
          votes: parsed.votes,
          dailyVotes,
          chatMessages,
        };
      }
    }
  } catch (err) {
    console.error('Failed to load season state, initializing fresh state:', err);
  }

  const now = Date.now();
  const initial: SeasonState = {
    seasonNumber: 1,
    seasonStartsAt: now,
    seasonEndsAt: now + SEASON_DURATION_MS,
    anonSalt: crypto.randomBytes(32).toString('hex'),
    votes: {},
    dailyVotes: { date: today, voters: {} },
    chatMessages: {},
  };
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STATE_FILE, JSON.stringify(initial, null, 2));
  } catch (err) {
    console.error('Failed to persist initial state:', err);
  }
  return initial;
}

const state: SeasonState = loadOrInitState();
const SIGNING_SECRET = process.env.VOTE_SIGNING_SECRET || state.anonSalt;
const recentPulse: PulseEvent[] = [];
const wsClients = new Map<WebSocket, ClientMeta>();

// Anti-spam runtime stores
const usedChallengeNonces = new Map<string, number>(); // nonce -> exp timestamp
const challengeRateBuckets = new Map<string, { count: number; resetAt: number }>();
const abusePenaltyBuckets = new Map<string, { strikes: number; blockedUntil: number }>();

function signData(payloadB64: string): string {
  return crypto.createHmac('sha256', SIGNING_SECRET).update(payloadB64).digest('base64url');
}

function createSignedToken(payload: object): string {
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = signData(payloadB64);
  return `${payloadB64}.${sig}`;
}

function verifySignedToken<T>(token: string): T | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const expectedSig = signData(payloadB64);
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    return JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as T;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    result[key] = decodeURIComponent(val);
  }
  return result;
}

function ensureTodayBucket() {
  const today = getUtcDateString();
  if (state.dailyVotes.date !== today) {
    state.dailyVotes = { date: today, voters: {} };
    scheduleSave();
  }
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      const tmpFile = `${STATE_FILE}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2));
      fs.renameSync(tmpFile, STATE_FILE);
    } catch (err) {
      console.error('Error saving state:', err);
    }
  }, 300);
}

// Trust only the immediate proxy hop (req.ip) so spoofed X-Forwarded-For prefixes are ignored
function getClientIp(req: express.Request): string {
  return req.ip || req.socket.remoteAddress || '127.0.0.1';
}

function getAnonIpHash(req: express.Request): string {
  const ip = getClientIp(req);
  const today = getUtcDateString();
  return crypto
    .createHash('sha256')
    .update(`ip:${ip}:${today}:${state.anonSalt}`)
    .digest('hex');
}

function getOrIssueDeviceId(req: express.Request, res: express.Response): string {
  const cookies = parseCookies(req.headers.cookie);
  const existingCookie = cookies['pe_did'];
  if (existingCookie) {
    const dotIdx = existingCookie.indexOf('.');
    if (dotIdx > 0) {
      const id = existingCookie.slice(0, dotIdx);
      const sig = existingCookie.slice(dotIdx + 1);
      const expected = signData(id);
      const a = Buffer.from(sig);
      const b = Buffer.from(expected);
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        return id;
      }
    }
  }

  const newId = crypto.randomBytes(16).toString('hex');
  const signedVal = `${newId}.${signData(newId)}`;
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';

  const cookieParts = [
    `pe_did=${encodeURIComponent(signedVal)}`,
    'Path=/',
    'HttpOnly',
    'Max-Age=2592000',
  ];
  if (isHttps) {
    cookieParts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    cookieParts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', cookieParts.join('; '));
  return newId;
}

function getExistingDeviceId(req: express.Request): string | null {
  const cookies = parseCookies(req.headers.cookie);
  const existingCookie = cookies['pe_did'];
  if (!existingCookie) return null;
  const dotIdx = existingCookie.indexOf('.');
  if (dotIdx <= 0) return null;
  const id = existingCookie.slice(0, dotIdx);
  const sig = existingCookie.slice(dotIdx + 1);
  const expected = signData(id);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
    return id;
  }
  return null;
}

function getAnonDeviceHash(deviceId: string): string {
  const today = getUtcDateString();
  return crypto
    .createHash('sha256')
    .update(`dev:${deviceId}:${today}:${state.anonSalt}`)
    .digest('hex');
}

function verifySameOrigin(req: express.Request): boolean {
  if (req.headers['x-requested-with'] !== 'PixelEarth') {
    return false;
  }
  const origin = req.headers['origin'];
  if (!origin) return true;
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers['host'];
  if (!host) return true;
  try {
    const parsedOrigin = new URL(origin);
    const primaryHost = host.split(',')[0].trim();
    return parsedOrigin.host === primaryHost;
  } catch {
    return false;
  }
}

function recordAbuseStrike(ipHash: string): number {
  const now = Date.now();
  const entry = abusePenaltyBuckets.get(ipHash);
  if (!entry || now > entry.blockedUntil + 300_000) {
    const next = { strikes: 1, blockedUntil: 0 };
    abusePenaltyBuckets.set(ipHash, next);
    return next.strikes;
  }
  entry.strikes += 1;
  if (entry.strikes >= 5) {
    entry.blockedUntil = now + 300_000; // 5-minute cooldown
  }
  return entry.strikes;
}

function cleanupAntiSpamMaps() {
  const now = Date.now();
  if (usedChallengeNonces.size > 2000) {
    for (const [nonce, exp] of usedChallengeNonces.entries()) {
      if (now > exp) usedChallengeNonces.delete(nonce);
    }
  }
  if (challengeRateBuckets.size > 2000) {
    for (const [k, v] of challengeRateBuckets.entries()) {
      if (now > v.resetAt) challengeRateBuckets.delete(k);
    }
  }
  if (abusePenaltyBuckets.size > 2000) {
    for (const [k, v] of abusePenaltyBuckets.entries()) {
      if (now > v.blockedUntil + 300_000) abusePenaltyBuckets.delete(k);
    }
  }
}

function isPrivateIp(ip: string): boolean {
  const clean = ip.replace(/^::ffff:/, '');
  if (
    clean === '127.0.0.1' ||
    clean === '::1' ||
    clean === 'localhost' ||
    clean.startsWith('10.') ||
    clean.startsWith('192.168.') ||
    clean.startsWith('fc') ||
    clean.startsWith('fd')
  ) {
    return true;
  }
  if (clean.startsWith('172.')) {
    const second = Number(clean.split('.')[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

function detectCountryFromAcceptLanguage(header?: string): string {
  if (!header) return 'US';
  const lower = header.toLowerCase();
  const localeMap: Array<[string, string]> = [
    ['en-us', 'US'],
    ['en-gb', 'GB'],
    ['ru', 'RU'],
    ['kk', 'KZ'],
    ['be', 'BY'],
    ['uk', 'UA'],
    ['uz', 'UZ'],
    ['ka', 'GE'],
    ['hy', 'AM'],
    ['az', 'AZ'],
    ['ky', 'KG'],
    ['de', 'DE'],
    ['fr', 'FR'],
    ['es', 'ES'],
    ['it', 'IT'],
    ['ja', 'JP'],
    ['ko', 'KR'],
    ['zh', 'CN'],
    ['pt-br', 'BR'],
    ['tr', 'TR'],
    ['pl', 'PL'],
  ];
  for (const [prefix, code] of localeMap) {
    if (lower.includes(prefix)) return code;
  }
  return 'US';
}

async function lookupCountryByIp(ip: string): Promise<{ countryCode: string; source: 'header' | 'ip' } | null> {
  const cleanIp = ip.replace(/^::ffff:/, '');
  if (isPrivateIp(cleanIp)) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(`https://get.geojs.io/v1/ip/country/${encodeURIComponent(cleanIp)}.json`, {
      signal: controller.signal,
    });
    if (res.ok) {
      const data = (await res.json()) as { country?: string };
      if (data.country && COUNTRY_BY_CODE[data.country.toUpperCase()]) {
        return { countryCode: data.country.toUpperCase(), source: 'ip' };
      }
    }
  } catch {
    // try secondary lookup
  } finally {
    clearTimeout(timer);
  }

  const controller2 = new AbortController();
  const timer2 = setTimeout(() => controller2.abort(), 2500);
  try {
    const res2 = await fetch(`https://ipwho.is/${encodeURIComponent(cleanIp)}`, {
      signal: controller2.signal,
    });
    if (res2.ok) {
      const data2 = (await res2.json()) as { success?: boolean; country_code?: string };
      if (data2.success && data2.country_code && COUNTRY_BY_CODE[data2.country_code.toUpperCase()]) {
        return { countryCode: data2.country_code.toUpperCase(), source: 'ip' };
      }
    }
  } catch {
    // ignore timeout
  } finally {
    clearTimeout(timer2);
  }
  return null;
}

function getTotalVotes(): number {
  let sum = 0;
  for (const count of Object.values(state.votes)) {
    sum += count;
  }
  return sum;
}

function sendWs(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastAllWs(payload: Record<string, unknown>) {
  const serialized = JSON.stringify(payload);
  for (const [ws] of wsClients.entries()) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(serialized);
    }
  }
}

function broadcastRoomWs(room: string, payload: Record<string, unknown>) {
  const serialized = JSON.stringify(payload);
  for (const [ws, meta] of wsClients.entries()) {
    if (ws.readyState === WebSocket.OPEN && meta.rooms.has(room)) {
      ws.send(serialized);
    }
  }
}

function broadcastPresence() {
  const onlineTotal = wsClients.size;
  broadcastAllWs({ type: 'presence:update', onlineTotal });
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const meta: ClientMeta = {
      rooms: new Set(['global']),
      lastMsgTs: 0,
      lastMsgText: '',
      msgBurstCount: 0,
      msgBurstResetAt: Date.now() + 30_000,
    };
    wsClients.set(ws, meta);
    broadcastPresence();

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: unknown;
          rooms?: unknown;
          room?: unknown;
          username?: unknown;
          countryCode?: unknown;
          text?: unknown;
        };

        if (msg.type === 'chat:join' && Array.isArray(msg.rooms)) {
          const validRooms = msg.rooms.filter(isValidRoom);
          meta.rooms = new Set(validRooms.length > 0 ? validRooms : ['global']);
          for (const room of meta.rooms) {
            sendWs(ws, {
              type: 'chat:history',
              room,
              messages: state.chatMessages[room] || [],
            });
          }
          sendWs(ws, { type: 'presence:update', onlineTotal: wsClients.size });
          return;
        }

        if (msg.type === 'chat:send') {
          if (!isValidRoom(msg.room)) {
            sendWs(ws, { type: 'chat:error', error: 'Invalid chat room.' });
            return;
          }
          const username = sanitizeText(msg.username, 20);
          if (username.length < 2) {
            sendWs(ws, { type: 'chat:error', error: 'Please enter a username (at least 2 characters).' });
            return;
          }
          const text = sanitizeText(msg.text, 280);
          if (text.length < 1) {
            return;
          }
          const rawCountry = typeof msg.countryCode === 'string' ? msg.countryCode.trim().toUpperCase() : 'US';
          const countryCode = COUNTRY_BY_CODE[rawCountry] ? rawCountry : 'US';

          const now = Date.now();
          if (now - meta.lastMsgTs < 750) {
            sendWs(ws, { type: 'chat:error', error: 'Slow down a little before sending another message.' });
            return;
          }
          if (text.toLowerCase() === meta.lastMsgText.toLowerCase() && now - meta.lastMsgTs < 15_000) {
            sendWs(ws, { type: 'chat:error', error: 'Please do not repeat the same message.' });
            return;
          }
          if (now > meta.msgBurstResetAt) {
            meta.msgBurstCount = 0;
            meta.msgBurstResetAt = now + 30_000;
          }
          if (meta.msgBurstCount >= 12) {
            sendWs(ws, { type: 'chat:error', error: 'Message limit reached. Wait a few seconds.' });
            return;
          }

          meta.lastMsgTs = now;
          meta.lastMsgText = text;
          meta.msgBurstCount += 1;

          const chatEntry: ChatMessage = {
            id: crypto.randomUUID(),
            room: msg.room,
            username,
            countryCode,
            text,
            ts: now,
          };

          if (!state.chatMessages[msg.room]) {
            state.chatMessages[msg.room] = [];
          }
          state.chatMessages[msg.room].push(chatEntry);
          if (state.chatMessages[msg.room].length > MAX_CHAT_HISTORY) {
            state.chatMessages[msg.room] = state.chatMessages[msg.room].slice(-MAX_CHAT_HISTORY);
          }

          scheduleSave();
          broadcastRoomWs(msg.room, {
            type: 'chat:message',
            room: msg.room,
            message: chatEntry,
          });
        }
      } catch {
        // ignore invalid json frames
      }
    });

    ws.on('close', () => {
      wsClients.delete(ws);
      broadcastPresence();
    });
  });

  app.get('/api/geo', async (req, res) => {
    const headerCountry =
      (req.headers['cf-ipcountry'] as string | undefined) ||
      (req.headers['x-appengine-country'] as string | undefined) ||
      (req.headers['x-vercel-ip-country'] as string | undefined);

    if (headerCountry && headerCountry !== 'XX' && headerCountry !== 'ZZ') {
      const upper = headerCountry.toUpperCase();
      if (COUNTRY_BY_CODE[upper]) {
        res.json({ countryCode: upper, source: 'header' });
        return;
      }
    }

    const ip = getClientIp(req);
    const ipMatch = await lookupCountryByIp(ip);
    if (ipMatch) {
      res.json(ipMatch);
      return;
    }

    const fallbackCode = detectCountryFromAcceptLanguage(req.headers['accept-language']);
    res.json({
      countryCode: fallbackCode,
      source: 'locale',
    });
  });

  app.get('/api/vote-status', (req, res) => {
    ensureTodayBucket();
    const ipHash = getAnonIpHash(req);
    const deviceId = getOrIssueDeviceId(req, res);
    const deviceHash = getAnonDeviceHash(deviceId);

    const votedCountryCode =
      state.dailyVotes.voters[ipHash] || state.dailyVotes.voters[deviceHash] || null;

    res.json({
      canVoteToday: !votedCountryCode,
      votedCountryCode,
      todayDate: state.dailyVotes.date,
      nextVoteAt: getNextUtcMidnightTs(),
    });
  });

  app.get('/api/vote-challenge', (req, res) => {
    ensureTodayBucket();
    cleanupAntiSpamMaps();

    const ipHash = getAnonIpHash(req);
    const now = Date.now();

    // Check abuse cooldown
    const penalty = abusePenaltyBuckets.get(ipHash);
    if (penalty && now < penalty.blockedUntil) {
      res.status(429).json({
        error: 'Too many failed attempts. Please wait a few minutes.',
      });
      return;
    }

    // Rate-limit challenge requests (max 15 / min)
    const rate = challengeRateBuckets.get(ipHash);
    if (!rate || now > rate.resetAt) {
      challengeRateBuckets.set(ipHash, { count: 1, resetAt: now + 60_000 });
    } else {
      if (rate.count >= 15) {
        res.status(429).json({
          error: 'Too many verification requests. Please wait a moment.',
        });
        return;
      }
      rate.count += 1;
    }

    const deviceId = getOrIssueDeviceId(req, res);
    const deviceHash = getAnonDeviceHash(deviceId);
    const alreadyVoted = state.dailyVotes.voters[ipHash] || state.dailyVotes.voters[deviceHash];
    if (alreadyVoted) {
      res.status(429).json({
        error: 'You have already used your daily vote. Come back tomorrow!',
        canVoteToday: false,
        votedCountryCode: alreadyVoted,
        nextVoteAt: getNextUtcMidnightTs(),
      });
      return;
    }

    // Pick 4 random pixel icons and choose 1 as target
    const shuffled = [...PIXEL_ICONS].sort(() => crypto.randomInt(-1, 2));
    const chosenFour = shuffled.slice(0, 4);
    const target = chosenFour[crypto.randomInt(0, chosenFour.length)];

    const options = chosenFour.map((item) => ({
      id: crypto.randomBytes(6).toString('hex'),
      key: item.key,
    }));
    const answerOption = options.find((o) => o.key === target.key)!;

    const payload: ChallengePayload = {
      nonce: crypto.randomBytes(12).toString('hex'),
      answerId: answerOption.id,
      ipHash,
      iat: now,
      exp: now + CHALLENGE_TTL_MS,
    };

    const challengeToken = createSignedToken(payload);

    res.json({
      challengeToken,
      targetLabel: target.label,
      options,
      minDelayMs: MIN_HUMAN_DELAY_MS,
    });
  });

  app.get('/api/state', (_req, res) => {
    res.json({
      seasonNumber: state.seasonNumber,
      seasonStartsAt: state.seasonStartsAt,
      seasonEndsAt: state.seasonEndsAt,
      totalVotes: getTotalVotes(),
      votes: state.votes,
      recentPulse: recentPulse.slice(0, 10),
    });
  });

  app.post('/api/vote', (req, res) => {
    ensureTodayBucket();
    cleanupAntiSpamMaps();

    if (!verifySameOrigin(req)) {
      res.status(403).json({ error: 'Blocked cross-origin or automated request.' });
      return;
    }

    const ipHash = getAnonIpHash(req);
    const now = Date.now();

    const penalty = abusePenaltyBuckets.get(ipHash);
    if (penalty && now < penalty.blockedUntil) {
      res.status(429).json({
        error: 'Too many invalid attempts. Please wait 5 minutes before trying again.',
      });
      return;
    }

    const body = req.body as {
      countryCode?: unknown;
      challengeToken?: unknown;
      selectedOptionId?: unknown;
    };

    const rawCode = typeof body?.countryCode === 'string' ? body.countryCode.trim().toUpperCase() : '';
    if (!rawCode || !COUNTRY_BY_CODE[rawCode]) {
      res.status(400).json({ error: 'Unknown country code.' });
      return;
    }

    if (typeof body?.challengeToken !== 'string' || typeof body?.selectedOptionId !== 'string') {
      recordAbuseStrike(ipHash);
      res.status(400).json({ error: 'Anti-spam verification is required.' });
      return;
    }

    const verified = verifySignedToken<ChallengePayload>(body.challengeToken);
    if (!verified) {
      recordAbuseStrike(ipHash);
      res.status(403).json({ error: 'Invalid verification token.' });
      return;
    }

    if (verified.ipHash !== ipHash) {
      recordAbuseStrike(ipHash);
      res.status(403).json({ error: 'Verification session mismatch.' });
      return;
    }

    if (now > verified.exp) {
      res.status(400).json({ error: 'Verification expired. Please tap the icon again.' });
      return;
    }

    if (now - verified.iat < MIN_HUMAN_DELAY_MS) {
      recordAbuseStrike(ipHash);
      res.status(429).json({ error: 'Submitted too fast. Please tap the icon naturally.' });
      return;
    }

    if (usedChallengeNonces.has(verified.nonce)) {
      recordAbuseStrike(ipHash);
      res.status(409).json({ error: 'Verification already used.' });
      return;
    }

    // Burn nonce immediately before checking answer so brute-force replay fails
    usedChallengeNonces.set(verified.nonce, verified.exp);

    if (body.selectedOptionId !== verified.answerId) {
      recordAbuseStrike(ipHash);
      res.status(400).json({ error: 'Wrong pixel icon! Try the new check.' });
      return;
    }

    const deviceId = getExistingDeviceId(req) || getOrIssueDeviceId(req, res);
    const deviceHash = getAnonDeviceHash(deviceId);
    const alreadyVotedCode = state.dailyVotes.voters[ipHash] || state.dailyVotes.voters[deviceHash];
    const nextVoteAt = getNextUtcMidnightTs();

    if (alreadyVotedCode) {
      res.status(429).json({
        error: 'You have already used your daily vote. Come back tomorrow!',
        canVoteToday: false,
        votedCountryCode: alreadyVotedCode,
        nextVoteAt,
      });
      return;
    }

    // Record vote against BOTH anonymized IP hash and device cookie hash
    state.dailyVotes.voters[ipHash] = rawCode;
    state.dailyVotes.voters[deviceHash] = rawCode;
    state.votes[rawCode] = (state.votes[rawCode] || 0) + 1;
    const newCount = state.votes[rawCode];
    const totalVotes = getTotalVotes();

    const pulse: PulseEvent = { countryCode: rawCode, amount: 1, ts: now };
    recentPulse.unshift(pulse);
    if (recentPulse.length > 12) recentPulse.pop();

    scheduleSave();
    broadcastAllWs({
      type: 'vote:update',
      countryCode: rawCode,
      newCount,
      totalVotes,
      amount: 1,
      ts: now,
    });

    res.json({
      ok: true,
      countryCode: rawCode,
      newCount,
      totalVotes,
      canVoteToday: false,
      votedCountryCode: rawCode,
      todayDate: state.dailyVotes.date,
      nextVoteAt,
    });
  });

  if (IS_PROD) {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`PixelEarth server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
