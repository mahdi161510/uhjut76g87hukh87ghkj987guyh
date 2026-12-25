import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { WebSocketServer, WebSocket } from 'ws';

const ROOT_DIR = path.resolve(import.meta.dirname, '../..');
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '0.0.0.0';
const SERVE_CLIENT = process.env.SERVE_CLIENT === 'true' || process.env.SERVE_CLIENT === '1';
const CLIENT_DIST_DIR = path.join(ROOT_DIR, 'client/dist');
const DATA_DIR = path.join(ROOT_DIR, 'preview-server/data');
const GAMES_FILES_DIR = path.join(DATA_DIR, 'games');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const SAMPLE_EXES_DIR = path.join(ROOT_DIR, 'preview-server/sample-exes');
const JWT_SECRET = process.env.JWT_SECRET || 'ariaplay-preview-secret-key-2026';

fs.mkdirSync(GAMES_FILES_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, 'ariaplay-preview.db'));
db.exec(`
  PRAGMA journal_mode=WAL;
  PRAGMA foreign_keys=ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    phone TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    avatar_url TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'offline',
    current_game_id TEXT,
    current_game_title TEXT,
    playing_since TEXT,
    email_verified INTEGER NOT NULL DEFAULT 0,
    phone_verified INTEGER NOT NULL DEFAULT 0,
    banned INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    last_seen TEXT NOT NULL,
    is_bot INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS otp_codes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    channel TEXT NOT NULL,
    target TEXT NOT NULL COLLATE NOCASE,
    code TEXT NOT NULL,
    purpose TEXT NOT NULL DEFAULT 'register',
    expires_at INTEGER NOT NULL,
    used INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS games (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    title_fa TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL,
    description_fa TEXT NOT NULL DEFAULT '',
    genre TEXT NOT NULL,
    developer TEXT NOT NULL DEFAULT 'AriaPlay Studio',
    version TEXT NOT NULL DEFAULT '1.0.0',
    exe_filename TEXT NOT NULL DEFAULT 'game.exe',
    cover_url TEXT NOT NULL DEFAULT '/covers/neon-drift.jpg',
    file_path TEXT NOT NULL DEFAULT '',
    file_size_bytes INTEGER NOT NULL DEFAULT 0,
    file_type TEXT NOT NULL DEFAULT 'exe',
    is_free INTEGER NOT NULL DEFAULT 1,
    featured INTEGER NOT NULL DEFAULT 0,
    rating REAL NOT NULL DEFAULT 4.8,
    download_count INTEGER NOT NULL DEFAULT 0,
    tags_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS friendships (
    id TEXT PRIMARY KEY,
    requester_id TEXT NOT NULL,
    addressee_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL,
    UNIQUE(requester_id, addressee_id)
  );
`);

// ==================== CRYPTO & JWT HELPERS ====================
function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, key] = parts;
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(key, 'hex'), Buffer.from(derived, 'hex'));
}

function base64url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function signJwt(payload: { sub: string; username: string; role: string }): string {
  const header = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64url(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + 86400 * 30 }));
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

function verifyJwt(token: string): { sub: string; username: string; role: string } | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expected = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest('base64url');
    if (sig !== expected) return null;
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (decoded.exp && decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return decoded;
  } catch {
    return null;
  }
}

// ==================== SEED INITIAL DATA ====================
function seedInitialData() {
  const userCount = (db.prepare('SELECT COUNT(*) as c FROM users').get() as any).c;
  const now = new Date().toISOString();

  if (userCount === 0) {
    const adminId = 'usr-admin-001';
    const playerId = 'usr-player-001';
    const bot1Id = 'usr-bot-arshia';
    const bot2Id = 'usr-bot-nima';
    const bot3Id = 'usr-bot-kian';
    const bot4Id = 'usr-bot-sara';

    const insertUser = db.prepare(`
      INSERT INTO users (id, username, email, phone, password_hash, role, avatar_url, status, current_game_id, current_game_title, playing_since, email_verified, phone_verified, banned, created_at, last_seen, is_bot)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, 0, ?, ?, ?)
    `);

    insertUser.run(adminId, 'admin', 'admin@ariaplay.local', '+15550190000', hashPassword('Admin1234!'), 'admin', '/logo.png', 'online', null, null, null, now, now, 0);
    insertUser.run(playerId, 'sara_gamer', 'sara@ariaplay.local', '+15550191122', hashPassword('Player1234!'), 'user', 'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Sara', 'online', null, null, null, now, now, 0);

    // Seed games first so bots can reference real game titles
    const seedGames = [
      {
        id: 'game-neon-drift',
        title: 'Neon Drift',
        title_fa: 'Neon Drift',
        description: 'High-speed cyberpunk street racing across rain-soaked midnight highways with neon boosts, drift physics and free multiplayer lobbies.',
        description_fa: 'High-speed cyberpunk street racing across rain-soaked midnight highways with neon boosts and free multiplayer lobbies.',
        genre: 'Racing',
        developer: 'AriaPlay Labs',
        version: '1.2.0',
        exe_filename: 'NeonDrift.exe',
        cover_url: '/covers/neon-drift.jpg',
        sampleExe: 'NeonDrift.exe',
        featured: 1,
        rating: 4.9,
        downloads: 142,
        tags: ['Racing', 'Cyberpunk', 'Multiplayer', 'Free'],
      },
      {
        id: 'game-shadow-realms',
        title: 'Shadow Realms',
        title_fa: 'Shadow Realms',
        description: 'Dark fantasy action RPG in a forgotten kingdom of misty citadels, glowing rune blades, and epic boss battles.',
        description_fa: 'Dark fantasy action RPG in a forgotten kingdom of misty citadels, glowing rune blades, and epic boss battles.',
        genre: 'RPG',
        developer: 'Obsidian Forge',
        version: '2.0.4',
        exe_filename: 'ShadowRealms.exe',
        cover_url: '/covers/shadow-realms.jpg',
        sampleExe: 'ShadowRealms.exe',
        featured: 1,
        rating: 4.8,
        downloads: 98,
        tags: ['Action', 'RPG', 'Fantasy', 'Free'],
      },
      {
        id: 'game-orbital-strike',
        title: 'Orbital Strike',
        title_fa: 'Orbital Strike',
        description: 'Tactical space dogfighter through colossal orbital stations above Earth with precision plasma combat.',
        description_fa: 'Tactical space dogfighter through colossal orbital stations above Earth with precision plasma combat.',
        genre: 'Action',
        developer: 'Nova Interactive',
        version: '1.5.1',
        exe_filename: 'OrbitalStrike.exe',
        cover_url: '/covers/orbital-strike.jpg',
        sampleExe: 'OrbitalStrike.exe',
        featured: 1,
        rating: 4.7,
        downloads: 87,
        tags: ['Sci-Fi', 'Shooter', 'Tactical', 'Free'],
      },
      {
        id: 'game-crimson-protocol',
        title: 'Crimson Protocol',
        title_fa: 'Crimson Protocol',
        description: 'Atmospheric stealth espionage in a neon metropolis. Infiltrate high-security towers and outsmart AI guards.',
        description_fa: 'Atmospheric stealth espionage in a neon metropolis. Infiltrate high-security towers and outsmart AI guards.',
        genre: 'Tactical',
        developer: 'Cipher Works',
        version: '1.0.8',
        exe_filename: 'CrimsonProtocol.exe',
        cover_url: '/covers/crimson-protocol.jpg',
        sampleExe: 'CrimsonProtocol.exe',
        featured: 0,
        rating: 4.8,
        downloads: 64,
        tags: ['Stealth', 'Tactical', 'Story-Rich', 'Free'],
      },
      {
        id: 'game-aether-valley',
        title: 'Aether Valley',
        title_fa: 'Aether Valley',
        description: 'Cozy glowing exploration adventure across floating islands, ancient waterfalls, and twilight secrets.',
        description_fa: 'Cozy glowing exploration adventure across floating islands, ancient waterfalls, and twilight secrets.',
        genre: 'Indie',
        developer: 'Lumen Studio',
        version: '1.3.2',
        exe_filename: 'AetherValley.exe',
        cover_url: '/covers/aether-valley.jpg',
        sampleExe: 'AetherValley.exe',
        featured: 0,
        rating: 4.9,
        downloads: 115,
        tags: ['Indie', 'Adventure', 'Cozy', 'Free'],
      },
    ];

    const insertGame = db.prepare(`
      INSERT INTO games (id, title, title_fa, description, description_fa, genre, developer, version, exe_filename, cover_url, file_path, file_size_bytes, file_type, is_free, featured, rating, download_count, tags_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'exe', 1, ?, ?, ?, ?, ?)
    `);

    for (const g of seedGames) {
      const srcSample = path.join(SAMPLE_EXES_DIR, g.sampleExe);
      const destFile = path.join(GAMES_FILES_DIR, `${g.id}.exe`);
      let size = 0;
      if (fs.existsSync(srcSample)) {
        fs.copyFileSync(srcSample, destFile);
        size = fs.statSync(destFile).size;
      }
      insertGame.run(
        g.id, g.title, g.title_fa, g.description, g.description_fa,
        g.genre, g.developer, g.version, g.exe_filename, g.cover_url,
        destFile, size, g.featured, g.rating, g.downloads, JSON.stringify(g.tags), now
      );
    }

    // Seed realistic online gamer friends!
    const minsAgo = (m: number) => new Date(Date.now() - m * 60000).toISOString();
    insertUser.run(bot1Id, 'ArshiaPro', 'arshia@ariaplay.local', '+15550192233', hashPassword('Player1234!'), 'user', 'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Arshia', 'online', 'game-neon-drift', 'Neon Drift', minsAgo(24), now, now, 1);
    insertUser.run(bot2Id, 'NimaShadow', 'nima@ariaplay.local', '+15550193344', hashPassword('Player1234!'), 'user', 'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Nima', 'online', 'game-shadow-realms', 'Shadow Realms', minsAgo(51), now, now, 1);
    insertUser.run(bot3Id, 'KianWolf', 'kian@ariaplay.local', '+15550194455', hashPassword('Player1234!'), 'user', 'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Kian', 'online', null, null, null, now, now, 1);
    insertUser.run(bot4Id, 'SaraNova', 'saranova@ariaplay.local', '+15550195566', hashPassword('Player1234!'), 'user', 'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Nova', 'online', 'game-orbital-strike', 'Orbital Strike', minsAgo(12), now, now, 1);

    // Pre-connect friends for both demo admin and demo player so Friends & Now Playing immediately shine!
    const insertFriend = db.prepare('INSERT INTO friendships (id, requester_id, addressee_id, status, created_at) VALUES (?, ?, ?, ?, ?)');
    insertFriend.run('fr-admin-1', adminId, bot1Id, 'accepted', now);
    insertFriend.run('fr-admin-2', adminId, bot2Id, 'accepted', now);
    insertFriend.run('fr-admin-3', adminId, bot3Id, 'accepted', now);
    insertFriend.run('fr-admin-4', bot4Id, adminId, 'pending', now);

    insertFriend.run('fr-player-1', playerId, bot1Id, 'accepted', now);
    insertFriend.run('fr-player-2', playerId, bot2Id, 'accepted', now);
    insertFriend.run('fr-player-3', playerId, bot4Id, 'accepted', now);
    insertFriend.run('fr-player-4', bot3Id, playerId, 'pending', now);
  }
}

seedInitialData();

// ==================== LIVE PRESENCE & WEBSOCKET HUB ====================
const onlineConnections = new Map<string, number>();
const userSockets = new Map<string, Set<WebSocket>>();
const allSockets = new Set<WebSocket>();

function sendJson(res: http.ServerResponse, status: number, data: unknown) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  });
  res.end(JSON.stringify(data));
}

function broadcastWs(msg: unknown) {
  const raw = JSON.stringify(msg);
  for (const ws of allSockets) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(raw);
    }
  }
}

function rowToUser(r: any) {
  if (!r) return null;
  const isOnline = r.is_bot ? r.status !== 'offline' : onlineConnections.has(r.id);
  return {
    id: r.id,
    username: r.username,
    email: r.email,
    phone: r.phone,
    role: r.role,
    avatar_url: r.avatar_url,
    status: isOnline ? r.status || 'online' : 'offline',
    current_game_id: isOnline ? r.current_game_id : null,
    current_game_title: isOnline ? r.current_game_title : null,
    playing_since: isOnline ? r.playing_since : null,
    email_verified: Boolean(r.email_verified),
    phone_verified: Boolean(r.phone_verified),
    banned: Boolean(r.banned),
    created_at: r.created_at,
    last_seen: r.last_seen,
  };
}

function rowToGame(r: any) {
  if (!r) return null;
  let tags: string[] = [];
  try {
    tags = JSON.parse(r.tags_json || '[]');
  } catch {
    tags = [];
  }
  return {
    id: r.id,
    title: r.title,
    title_fa: r.title_fa,
    description: r.description,
    description_fa: r.description_fa,
    genre: r.genre,
    developer: r.developer,
    version: r.version,
    exe_filename: r.exe_filename,
    cover_url: r.cover_url,
    download_url: r.file_path ? `/api/games/${r.id}/download` : '',
    file_size_bytes: Number(r.file_size_bytes || 0),
    file_type: r.file_type || 'exe',
    is_free: Boolean(r.is_free),
    featured: Boolean(r.featured),
    rating: Number(r.rating || 4.8),
    download_count: Number(r.download_count || 0),
    tags,
    created_at: r.created_at,
  };
}

function getUserById(id: string) {
  return rowToUser(db.prepare('SELECT * FROM users WHERE id = ?').get(id));
}

function getAuthUser(req: http.IncomingMessage) {
  const auth = req.headers.authorization || '';
  const token = auth.replace(/^Bearer\s+/i, '').trim();
  if (!token) return null;
  const claims = verifyJwt(token);
  if (!claims) return null;
  const user = getUserById(claims.sub);
  if (!user || user.banned) return null;
  return user;
}

function readJsonBody(req: http.IncomingMessage): Promise<any> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

function readRawBody(req: http.IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

// Periodically simulate subtle realistic activity on demo friends so "Now Playing" feels alive!
const DEMO_ROTATION = [
  { id: 'game-neon-drift', title: 'Neon Drift' },
  { id: 'game-shadow-realms', title: 'Shadow Realms' },
  { id: 'game-orbital-strike', title: 'Orbital Strike' },
  { id: 'game-crimson-protocol', title: 'Crimson Protocol' },
  { id: 'game-aether-valley', title: 'Aether Valley' },
];
let botStep = 0;
setInterval(() => {
  botStep += 1;
  // Every 45s, KianWolf joins a game or Arshia switches game slightly
  const kian = getUserById('usr-bot-kian');
  if (!kian) return;
  if (botStep % 2 === 1) {
    const g = DEMO_ROTATION[(botStep / 2) % DEMO_ROTATION.length | 0];
    db.prepare('UPDATE users SET current_game_id = ?, current_game_title = ?, playing_since = ?, status = ? WHERE id = ?')
      .run(g.id, g.title, new Date().toISOString(), 'online', 'usr-bot-kian');
  } else {
    db.prepare('UPDATE users SET current_game_id = NULL, current_game_title = NULL, playing_since = NULL, status = ? WHERE id = ?')
      .run('online', 'usr-bot-kian');
  }
  const updatedKian = getUserById('usr-bot-kian');
  if (updatedKian) {
    broadcastWs({
      type: 'presence_update',
      user_id: updatedKian.id,
      username: updatedKian.username,
      status: updatedKian.status,
      current_game_id: updatedKian.current_game_id,
      current_game_title: updatedKian.current_game_title,
      playing_since: updatedKian.playing_since,
    });
  }
}, 45000);

// Generate a valid minimal Windows PE32 executable buffer for auto-generated EXEs
function createSampleExeBuffer(label: string): Buffer {
  const samplePath = path.join(SAMPLE_EXES_DIR, 'NeonDrift.exe');
  const base = fs.existsSync(samplePath) ? fs.readFileSync(samplePath) : Buffer.from('MZ');
  return Buffer.concat([base, Buffer.from(`\n[AriaPlay Custom Game Package: ${label} @ ${new Date().toISOString()}]\n`)]);
}

// ==================== HTTP SERVER & ROUTES ====================
const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    });
    res.end();
    return;
  }

  const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = urlObj.pathname;

  try {
    // Server info
    if (req.method === 'GET' && pathname === '/api/info') {
      const botOnline = (db.prepare('SELECT COUNT(*) as c FROM users WHERE is_bot = 1 AND status != ?').get('offline') as any).c;
      return sendJson(res, 200, {
        name: 'AriaPlay VPS Server (Live Preview)',
        version: '0.1.0',
        online_users: onlineConnections.size + botOnline,
        dev_mode: true,
        smtp_enabled: false,
        sms_provider: 'dev (kavenegar / sms.ir / ghasedak ready)',
        demo_accounts: {
          admin: { identifier: 'admin', password: 'Admin1234!' },
          player: { identifier: 'sara_gamer', password: 'Player1234!' },
        },
      });
    }

    // Send OTP (Email or Phone)
    if (req.method === 'POST' && pathname === '/api/auth/send-otp') {
      const body = await readJsonBody(req);
      const channel = String(body.channel || '').trim().toLowerCase();
      const target = String(body.target || '').trim();
      const purpose = String(body.purpose || 'register').trim();

      if (!target) return sendJson(res, 400, { error: 'Please enter an email address or phone number.' });
      if (channel !== 'email' && channel !== 'phone') {
        return sendJson(res, 400, { error: "Invalid OTP channel. Expected 'email' or 'phone'." });
      }
      if (channel === 'email' && !target.includes('@')) {
        return sendJson(res, 400, { error: 'Please enter a valid email address.' });
      }
      if (channel === 'phone' && target.replace(/\D/g, '').length < 8) {
        return sendJson(res, 400, { error: 'Please enter a valid phone number.' });
      }

      if (purpose === 'register') {
        const col = channel === 'email' ? 'email' : 'phone';
        const exists = db.prepare(`SELECT id FROM users WHERE ${col} = ?`).get(target);
        if (exists) {
          return sendJson(res, 409, { error: 'This email address or phone number is already registered.' });
        }
      }

      const code = String(crypto.randomInt(100000, 999999));
      const expiresAt = Date.now() + 5 * 60 * 1000;
      db.prepare('UPDATE otp_codes SET used = 1 WHERE channel = ? AND target = ? AND purpose = ?').run(channel, target, purpose);
      db.prepare('INSERT INTO otp_codes (channel, target, code, purpose, expires_at, used) VALUES (?, ?, ?, ?, ?, 0)')
        .run(channel, target, code, purpose, expiresAt);

      console.log(`[OTP ${channel.toUpperCase()}] target=${target} purpose=${purpose} code=${code}`);
      return sendJson(res, 200, {
        ok: true,
        message:
          channel === 'email'
            ? `Verification code sent to ${target}`
            : `SMS verification code sent to ${target}`,
        expires_in_secs: 300,
        dev_otp: code,
      });
    }

    // Register with Email + Phone OTP
    if (req.method === 'POST' && pathname === '/api/auth/register') {
      const body = await readJsonBody(req);
      const username = String(body.username || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const phone = String(body.phone || '').trim();
      const password = String(body.password || '');
      const emailCode = String(body.email_code || '').trim();
      const phoneCode = String(body.phone_code || '').trim();

      if (username.length < 3) return sendJson(res, 400, { error: 'Username must be at least 3 characters long.' });
      if (password.length < 6) return sendJson(res, 400, { error: 'Password must be at least 6 characters long.' });

      const now = Date.now();
      const eOtp = db.prepare(
        'SELECT id FROM otp_codes WHERE channel = ? AND target = ? AND code = ? AND purpose = ? AND used = 0 AND expires_at >= ? ORDER BY id DESC LIMIT 1'
      ).get('email', email, emailCode, 'register', now) as any;
      if (!eOtp) return sendJson(res, 400, { error: 'Email verification code is invalid or expired.' });

      const pOtp = db.prepare(
        'SELECT id FROM otp_codes WHERE channel = ? AND target = ? AND code = ? AND purpose = ? AND used = 0 AND expires_at >= ? ORDER BY id DESC LIMIT 1'
      ).get('phone', phone, phoneCode, 'register', now) as any;
      if (!pOtp) return sendJson(res, 400, { error: 'SMS verification code is invalid or expired.' });

      db.prepare('UPDATE otp_codes SET used = 1 WHERE id = ?').run(eOtp.id);
      db.prepare('UPDATE otp_codes SET used = 1 WHERE id = ?').run(pOtp.id);

      const id = `usr-${crypto.randomUUID().slice(0, 8)}`;
      const iso = new Date().toISOString();
      const avatar = `https://api.dicebear.com/7.x/bottts-neutral/svg?seed=${encodeURIComponent(username)}`;
      try {
        db.prepare(`
          INSERT INTO users (id, username, email, phone, password_hash, role, avatar_url, status, email_verified, phone_verified, banned, created_at, last_seen, is_bot)
          VALUES (?, ?, ?, ?, ?, 'user', ?, 'online', 1, 1, 0, ?, ?, 0)
        `).run(id, username, email, phone, hashPassword(password), avatar, iso, iso);
      } catch {
        return sendJson(res, 409, { error: 'Username, email, or phone number is already registered.' });
      }

      const token = signJwt({ sub: id, username, role: 'user' });
      const user = getUserById(id);
      return sendJson(res, 200, { token, user });
    }

    // Login
    if (req.method === 'POST' && pathname === '/api/auth/login') {
      const body = await readJsonBody(req);
      const identifier = String(body.identifier || '').trim();
      const password = String(body.password || '');

      const row = db.prepare(
        'SELECT * FROM users WHERE username = ? OR email = ? OR phone = ? LIMIT 1'
      ).get(identifier, identifier, identifier) as any;

      if (!row || !verifyPassword(password, row.password_hash)) {
        return sendJson(res, 401, { error: 'Invalid username or password.' });
      }
      if (row.banned) {
        return sendJson(res, 403, { error: 'Your account has been suspended by an administrator.' });
      }

      const iso = new Date().toISOString();
      db.prepare('UPDATE users SET status = ?, last_seen = ? WHERE id = ?').run('online', iso, row.id);
      const token = signJwt({ sub: row.id, username: row.username, role: row.role });
      const user = getUserById(row.id);
      if (user) {
        broadcastWs({
          type: 'presence_update',
          user_id: user.id,
          username: user.username,
          status: 'online',
          current_game_id: user.current_game_id,
          current_game_title: user.current_game_title,
          playing_since: user.playing_since,
        });
      }
      return sendJson(res, 200, { token, user });
    }

    // Reset password via OTP
    if (req.method === 'POST' && pathname === '/api/auth/reset-password') {
      const body = await readJsonBody(req);
      const channel = String(body.channel || '').trim().toLowerCase();
      const target = String(body.target || '').trim();
      const code = String(body.code || '').trim();
      const newPassword = String(body.new_password || '');

      if (newPassword.length < 6) return sendJson(res, 400, { error: 'New password must be at least 6 characters long.' });
      const now = Date.now();
      const otp = db.prepare(
        'SELECT id FROM otp_codes WHERE channel = ? AND target = ? AND code = ? AND purpose = ? AND used = 0 AND expires_at >= ? ORDER BY id DESC LIMIT 1'
      ).get(channel, target, code, 'reset', now) as any;
      if (!otp) return sendJson(res, 400, { error: 'Verification code is invalid or expired.' });

      db.prepare('UPDATE otp_codes SET used = 1 WHERE id = ?').run(otp.id);
      const col = channel === 'email' ? 'email' : 'phone';
      const resUpd = db.prepare(`UPDATE users SET password_hash = ? WHERE ${col} = ?`).run(hashPassword(newPassword), target);
      if (resUpd.changes === 0) return sendJson(res, 404, { error: 'No user found matching those details.' });
      return sendJson(res, 200, { ok: true, message: 'Password updated successfully.' });
    }

    // Me
    if (req.method === 'GET' && pathname === '/api/auth/me') {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Session expired. Please sign in again.' });
      return sendJson(res, 200, user);
    }

    // Update status
    if (req.method === 'PUT' && pathname === '/api/presence/status') {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Authentication required.' });
      const body = await readJsonBody(req);
      const status = ['online', 'away', 'busy', 'offline'].includes(body.status) ? body.status : 'online';
      db.prepare('UPDATE users SET status = ?, last_seen = ? WHERE id = ?').run(status, new Date().toISOString(), user.id);
      const updated = getUserById(user.id);
      if (updated) {
        broadcastWs({
          type: 'presence_update',
          user_id: updated.id,
          username: updated.username,
          status: updated.status,
          current_game_id: updated.current_game_id,
          current_game_title: updated.current_game_title,
          playing_since: updated.playing_since,
        });
      }
      return sendJson(res, 200, updated);
    }

    // Update currently playing game!
    if (req.method === 'PUT' && pathname === '/api/presence/playing') {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Authentication required.' });
      const body = await readJsonBody(req);
      const gameId = body.game_id || null;
      const gameTitle = body.game_title || null;
      const since = gameId ? new Date().toISOString() : null;
      db.prepare('UPDATE users SET current_game_id = ?, current_game_title = ?, playing_since = ?, last_seen = ? WHERE id = ?')
        .run(gameId, gameTitle, since, new Date().toISOString(), user.id);
      const updated = getUserById(user.id);
      if (updated) {
        broadcastWs({
          type: 'presence_update',
          user_id: updated.id,
          username: updated.username,
          status: updated.status,
          current_game_id: updated.current_game_id,
          current_game_title: updated.current_game_title,
          playing_since: updated.playing_since,
        });
      }
      return sendJson(res, 200, updated);
    }

    // List games (all free!)
    if (req.method === 'GET' && pathname === '/api/games') {
      const rows = db.prepare('SELECT * FROM games ORDER BY featured DESC, created_at DESC').all();
      return sendJson(res, 200, rows.map(rowToGame));
    }

    // Download game EXE / ZIP
    const dlMatch = pathname.match(/^\/api\/games\/([^/]+)\/download$/);
    if (req.method === 'GET' && dlMatch) {
      const gameId = decodeURIComponent(dlMatch[1]);
      const row = db.prepare('SELECT * FROM games WHERE id = ?').get(gameId) as any;
      if (!row || !row.file_path || !fs.existsSync(row.file_path)) {
        return sendJson(res, 404, { error: 'Executable package has not been uploaded for this game yet.' });
      }
      db.prepare('UPDATE games SET download_count = download_count + 1 WHERE id = ?').run(gameId);
      const data = fs.readFileSync(row.file_path);
      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${row.exe_filename || 'game.exe'}"`,
        'Content-Length': data.length,
        'Access-Control-Allow-Origin': '*',
      });
      res.end(data);
      return;
    }

    // Friends list
    if (req.method === 'GET' && pathname === '/api/friends') {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Authentication required.' });

      // Auto-add demo gamer friends to newly registered users so they can immediately see live presence!
      const count = (db.prepare('SELECT COUNT(*) as c FROM friendships WHERE requester_id = ? OR addressee_id = ?').get(user.id, user.id) as any).c;
      if (count === 0 && !user.id.startsWith('usr-bot-')) {
        const iso = new Date().toISOString();
        db.prepare('INSERT OR IGNORE INTO friendships (id, requester_id, addressee_id, status, created_at) VALUES (?, ?, ?, ?, ?)')
          .run(`fr-${user.id}-arshia`, user.id, 'usr-bot-arshia', 'accepted', iso);
        db.prepare('INSERT OR IGNORE INTO friendships (id, requester_id, addressee_id, status, created_at) VALUES (?, ?, ?, ?, ?)')
          .run(`fr-${user.id}-nima`, user.id, 'usr-bot-nima', 'accepted', iso);
        db.prepare('INSERT OR IGNORE INTO friendships (id, requester_id, addressee_id, status, created_at) VALUES (?, ?, ?, ?, ?)')
          .run(`fr-${user.id}-kian`, user.id, 'usr-bot-kian', 'accepted', iso);
      }

      const rows = db.prepare(`
        SELECT f.id as fid, f.requester_id, f.addressee_id, f.status as fstatus
        FROM friendships f
        WHERE f.requester_id = ? OR f.addressee_id = ?
        ORDER BY f.created_at DESC
      `).all(user.id, user.id) as any[];

      const result = rows.map((r) => {
        const otherId = r.requester_id === user.id ? r.addressee_id : r.requester_id;
        const otherUser = getUserById(otherId);
        const entryStatus = r.fstatus === 'accepted' ? 'accepted' : r.requester_id === user.id ? 'pending_out' : 'pending_in';
        return {
          friendship_id: r.fid,
          status: entryStatus,
          user: otherUser,
        };
      }).filter((e) => e.user);

      return sendJson(res, 200, result);
    }

    // Send friend request
    if (req.method === 'POST' && pathname === '/api/friends/request') {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Authentication required.' });
      const body = await readJsonBody(req);
      const target = String(body.target || '').trim();
      if (!target) return sendJson(res, 400, { error: "Please enter a friend's username or email." });

      const targetRow = db.prepare(
        'SELECT * FROM users WHERE username = ? OR email = ? OR phone = ? OR id = ? LIMIT 1'
      ).get(target, target, target, target) as any;
      if (!targetRow) return sendJson(res, 404, { error: 'No player found. Try: ArshiaPro, NimaShadow, KianWolf, or sara_gamer.' });
      if (targetRow.id === user.id) return sendJson(res, 400, { error: 'You cannot add yourself as a friend.' });

      const existing = db.prepare(
        'SELECT * FROM friendships WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)'
      ).get(user.id, targetRow.id, targetRow.id, user.id) as any;

      if (existing) {
        if (existing.status === 'accepted') return sendJson(res, 409, { error: 'This player is already in your friends list.' });
        if (existing.requester_id !== user.id) {
          db.prepare('UPDATE friendships SET status = ? WHERE id = ?').run('accepted', existing.id);
          return sendJson(res, 200, { ok: true, message: `${targetRow.username} added to your friends list!` });
        }
        return sendJson(res, 409, { error: 'Friend request already sent.' });
      }

      const fid = `fr-${crypto.randomUUID().slice(0, 8)}`;
      const iso = new Date().toISOString();
      const status = targetRow.is_bot ? 'accepted' : 'pending';
      db.prepare('INSERT INTO friendships (id, requester_id, addressee_id, status, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(fid, user.id, targetRow.id, status, iso);

      if (!targetRow.is_bot) {
        const targetSet = userSockets.get(targetRow.id);
        if (targetSet) {
          const payload = JSON.stringify({ type: 'friend_request', from_user: user });
          for (const ws of targetSet) {
            if (ws.readyState === WebSocket.OPEN) ws.send(payload);
          }
        }
      }

      return sendJson(res, 200, {
        ok: true,
        message: targetRow.is_bot
          ? `${targetRow.username} added to your friends list!`
          : `Friend request sent to ${targetRow.username}.`,
      });
    }

    // Accept friend request
    const acceptMatch = pathname.match(/^\/api\/friends\/([^/]+)\/accept$/);
    if (req.method === 'POST' && acceptMatch) {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Authentication required.' });
      const fid = decodeURIComponent(acceptMatch[1]);
      const resUpd = db.prepare('UPDATE friendships SET status = ? WHERE id = ? AND (addressee_id = ? OR requester_id = ?)')
        .run('accepted', fid, user.id, user.id);
      if (resUpd.changes === 0) return sendJson(res, 404, { error: 'Friend request not found.' });
      return sendJson(res, 200, { ok: true });
    }

    // Delete / decline friendship
    const delFrMatch = pathname.match(/^\/api\/friends\/([^/]+)$/);
    if (req.method === 'DELETE' && delFrMatch) {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Authentication required.' });
      const fid = decodeURIComponent(delFrMatch[1]);
      db.prepare('DELETE FROM friendships WHERE id = ? AND (requester_id = ? OR addressee_id = ?)').run(fid, user.id, user.id);
      return sendJson(res, 200, { ok: true });
    }

    // Invite friend to game
    if (req.method === 'POST' && pathname === '/api/friends/invite') {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Authentication required.' });
      const body = await readJsonBody(req);
      const friendId = String(body.friend_id || '');
      const gameTitle = String(body.game_title || 'Game');

      const targetSet = userSockets.get(friendId);
      if (targetSet) {
        const payload = JSON.stringify({
          type: 'game_invite',
          from_user_id: user.id,
          from_username: user.username,
          game_id: body.game_id,
          game_title: gameTitle,
        });
        for (const ws of targetSet) {
          if (ws.readyState === WebSocket.OPEN) ws.send(payload);
        }
      } else {
        // Friendly simulated reply from demo bot friend!
        setTimeout(() => {
          const mySockets = userSockets.get(user.id);
          if (mySockets) {
            const reply = JSON.stringify({
              type: 'game_invite',
              from_user_id: friendId,
              from_username: getUserById(friendId)?.username || 'Friend',
              game_id: body.game_id,
              game_title: `${gameTitle} (Accepted invite!)`,
            });
            for (const ws of mySockets) {
              if (ws.readyState === WebSocket.OPEN) ws.send(reply);
            }
          }
        }, 1200);
      }
      return sendJson(res, 200, { ok: true, message: 'Game invite sent.' });
    }

    // ==================== ADMIN ONLY ENDPOINTS ====================
    if (pathname.startsWith('/api/admin/')) {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Authentication required.' });
      if (user.role !== 'admin') {
        return sendJson(res, 403, { error: 'Administrator privileges required.' });
      }

      if (req.method === 'GET' && pathname === '/api/admin/stats') {
        const totalUsers = (db.prepare('SELECT COUNT(*) as c FROM users').get() as any).c;
        const verifiedUsers = (db.prepare('SELECT COUNT(*) as c FROM users WHERE email_verified = 1 AND phone_verified = 1').get() as any).c;
        const totalGames = (db.prepare('SELECT COUNT(*) as c FROM games').get() as any).c;
        const totalDownloads = (db.prepare('SELECT COALESCE(SUM(download_count), 0) as s FROM games').get() as any).s;
        const totalFriends = (db.prepare("SELECT COUNT(*) as c FROM friendships WHERE status = 'accepted'").get() as any).c;
        const botOnline = (db.prepare("SELECT COUNT(*) as c FROM users WHERE is_bot = 1 AND status != 'offline'").get() as any).c;
        return sendJson(res, 200, {
          total_users: totalUsers,
          verified_users: verifiedUsers,
          online_users: onlineConnections.size + botOnline,
          total_games: totalGames,
          total_downloads: totalDownloads,
          total_friends_links: totalFriends,
        });
      }

      if (req.method === 'GET' && pathname === '/api/admin/users') {
        const rows = db.prepare('SELECT * FROM users ORDER BY created_at DESC').all();
        return sendJson(res, 200, rows.map(rowToUser));
      }

      if (req.method === 'POST' && pathname === '/api/admin/games') {
        const body = await readJsonBody(req);
        const title = String(body.title || '').trim();
        if (!title) return sendJson(res, 400, { error: 'Game title is required.' });
        const id = `game-${crypto.randomUUID().slice(0, 8)}`;
        const iso = new Date().toISOString();
        const titleFa = String(body.title_fa || title).trim();
        const desc = String(body.description || 'Free game on AriaPlay.').trim();
        const descFa = String(body.description_fa || desc).trim();
        const genre = String(body.genre || 'Action').trim();
        const developer = String(body.developer || 'AriaPlay Studio').trim();
        const version = String(body.version || '1.0.0').trim();
        const exeFilename = String(body.exe_filename || `${title.replace(/[^a-zA-Z0-9]/g, '') || 'Game'}.exe`).trim();
        const coverUrl = String(body.cover_url || '/covers/neon-drift.jpg').trim();
        const featured = body.featured ? 1 : 0;
        const tags = Array.isArray(body.tags) ? body.tags : [genre, 'Free'];

        db.prepare(`
          INSERT INTO games (id, title, title_fa, description, description_fa, genre, developer, version, exe_filename, cover_url, file_path, file_size_bytes, file_type, is_free, featured, rating, download_count, tags_json, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 0, 'exe', 1, ?, 5.0, 0, ?, ?)
        `).run(id, title, titleFa, desc, descFa, genre, developer, version, exeFilename, coverUrl, featured, JSON.stringify(tags), iso);

        const created = rowToGame(db.prepare('SELECT * FROM games WHERE id = ?').get(id));
        broadcastWs({ type: 'game_updated', game_id: id, action: 'created' });
        return sendJson(res, 200, created);
      }

      const delGameMatch = pathname.match(/^\/api\/admin\/games\/([^/]+)$/);
      if (req.method === 'DELETE' && delGameMatch) {
        const gameId = decodeURIComponent(delGameMatch[1]);
        const row = db.prepare('SELECT file_path FROM games WHERE id = ?').get(gameId) as any;
        if (row?.file_path && fs.existsSync(row.file_path)) {
          try { fs.unlinkSync(row.file_path); } catch {}
        }
        db.prepare('DELETE FROM games WHERE id = ?').run(gameId);
        broadcastWs({ type: 'game_updated', game_id: gameId, action: 'deleted' });
        return sendJson(res, 200, { ok: true });
      }

      // Upload real EXE/ZIP file (multipart/form-data)
      const uploadMatch = pathname.match(/^\/api\/admin\/games\/([^/]+)\/upload$/);
      if (req.method === 'POST' && uploadMatch) {
        const gameId = decodeURIComponent(uploadMatch[1]);
        const contentType = req.headers['content-type'] || '';
        const raw = await readRawBody(req);

        let fileBytes = raw;
        let origFilename = 'game.exe';

        if (contentType.includes('multipart/form-data')) {
          const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;\s]+))/);
          const boundary = boundaryMatch ? (boundaryMatch[1] || boundaryMatch[2]) : '';
          if (boundary) {
            const sep = Buffer.from(`--${boundary}`);
            const parts: Buffer[] = [];
            let start = 0;
            while (true) {
              const idx = raw.indexOf(sep, start);
              if (idx === -1) break;
              if (start > 0) parts.push(raw.subarray(start, idx));
              start = idx + sep.length + 2; // skip \r\n
            }
            for (const part of parts) {
              const headerEnd = part.indexOf('\r\n\r\n');
              if (headerEnd === -1) continue;
              const headerStr = part.subarray(0, headerEnd).toString('utf8');
              const fnMatch = headerStr.match(/filename="([^"]+)"/);
              if (fnMatch) {
                origFilename = path.basename(fnMatch[1]);
                let bodyBuf = part.subarray(headerEnd + 4);
                if (bodyBuf.subarray(-2).toString() === '\r\n') {
                  bodyBuf = bodyBuf.subarray(0, bodyBuf.length - 2);
                }
                fileBytes = bodyBuf;
                break;
              }
            }
          }
        }

        const ext = origFilename.split('.').pop()?.toLowerCase() || 'exe';
        if (!['exe', 'zip', 'msi'].includes(ext)) {
          return sendJson(res, 400, { error: 'Only .exe, .zip, or .msi packages are allowed.' });
        }
        const dest = path.join(UPLOADS_DIR, `${gameId}.${ext}`);
        fs.writeFileSync(dest, fileBytes);
        db.prepare('UPDATE games SET file_path = ?, file_size_bytes = ?, file_type = ? WHERE id = ?')
          .run(dest, fileBytes.length, ext, gameId);

        broadcastWs({ type: 'game_updated', game_id: gameId, action: 'uploaded' });
        return sendJson(res, 200, rowToGame(db.prepare('SELECT * FROM games WHERE id = ?').get(gameId)));
      }

      // Generate sample EXE for a game
      const sampleMatch = pathname.match(/^\/api\/admin\/games\/([^/]+)\/sample-exe$/);
      if (req.method === 'POST' && sampleMatch) {
        const gameId = decodeURIComponent(sampleMatch[1]);
        const gameRow = db.prepare('SELECT * FROM games WHERE id = ?').get(gameId) as any;
        if (!gameRow) return sendJson(res, 404, { error: 'Game not found.' });
        const dest = path.join(UPLOADS_DIR, `${gameId}.exe`);
        const buf = createSampleExeBuffer(`${gameRow.title} v${gameRow.version}`);
        fs.writeFileSync(dest, buf);
        db.prepare('UPDATE games SET file_path = ?, file_size_bytes = ?, file_type = ? WHERE id = ?')
          .run(dest, buf.length, 'exe', gameId);
        broadcastWs({ type: 'game_updated', game_id: gameId, action: 'uploaded' });
        return sendJson(res, 200, rowToGame(db.prepare('SELECT * FROM games WHERE id = ?').get(gameId)));
      }

      // Change user role
      const roleMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)\/role$/);
      if (req.method === 'PUT' && roleMatch) {
        const targetId = decodeURIComponent(roleMatch[1]);
        if (targetId === user.id) return sendJson(res, 400, { error: 'You cannot change your own administrator role.' });
        const body = await readJsonBody(req);
        const role = body.role === 'admin' ? 'admin' : 'user';
        db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, targetId);
        return sendJson(res, 200, { ok: true });
      }
    }

    if (SERVE_CLIENT && (req.method === 'GET' || req.method === 'HEAD') && !pathname.startsWith('/api/') && !pathname.startsWith('/ws')) {
      const mimeTypes: Record<string, string> = {
        '.html': 'text/html; charset=utf-8',
        '.js': 'application/javascript; charset=utf-8',
        '.css': 'text/css; charset=utf-8',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.svg': 'image/svg+xml',
        '.ico': 'image/x-icon',
        '.woff': 'font/woff',
        '.woff2': 'font/woff2',
        '.json': 'application/json',
      };
      const safeRel = path.normalize(pathname).replace(/^(\.\.(\/|\\|$))+/, '');
      let filePath = path.join(CLIENT_DIST_DIR, safeRel === '/' ? 'index.html' : safeRel);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(CLIENT_DIST_DIR, 'index.html');
      }
      if (fs.existsSync(filePath)) {
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
        res.end(fs.readFileSync(filePath));
        return;
      }
    }

    return sendJson(res, 404, { error: 'Endpoint not found' });
  } catch (err: any) {
    console.error('API error:', err);
    return sendJson(res, 500, { error: err?.message || 'Internal Server Error' });
  }
});

// ==================== WEBSOCKET SERVER ====================
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws, req) => {
  const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const token = urlObj.searchParams.get('token') || '';
  const claims = verifyJwt(token);

  if (!claims) {
    ws.close(1008, 'Unauthorized');
    return;
  }

  const userId = claims.sub;
  allSockets.add(ws);
  if (!userSockets.has(userId)) userSockets.set(userId, new Set());
  userSockets.get(userId)!.add(ws);

  const prevCount = onlineConnections.get(userId) || 0;
  onlineConnections.set(userId, prevCount + 1);

  db.prepare('UPDATE users SET status = ?, last_seen = ? WHERE id = ?').run('online', new Date().toISOString(), userId);
  if (prevCount === 0) {
    const u = getUserById(userId);
    if (u) {
      broadcastWs({
        type: 'presence_update',
        user_id: u.id,
        username: u.username,
        status: u.status,
        current_game_id: u.current_game_id,
        current_game_title: u.current_game_title,
        playing_since: u.playing_since,
      });
    }
  }

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString('utf8'));
      if (msg.type === 'set_playing') {
        const gid = msg.game_id || null;
        const gtitle = msg.game_title || null;
        const since = gid ? new Date().toISOString() : null;
        db.prepare('UPDATE users SET current_game_id = ?, current_game_title = ?, playing_since = ? WHERE id = ?')
          .run(gid, gtitle, since, userId);
        const u = getUserById(userId);
        if (u) {
          broadcastWs({
            type: 'presence_update',
            user_id: u.id,
            username: u.username,
            status: u.status,
            current_game_id: u.current_game_id,
            current_game_title: u.current_game_title,
            playing_since: u.playing_since,
          });
        }
      } else if (msg.type === 'set_status') {
        const st = ['online', 'away', 'busy', 'offline'].includes(msg.status) ? msg.status : 'online';
        db.prepare('UPDATE users SET status = ? WHERE id = ?').run(st, userId);
        const u = getUserById(userId);
        if (u) {
          broadcastWs({
            type: 'presence_update',
            user_id: u.id,
            username: u.username,
            status: u.status,
            current_game_id: u.current_game_id,
            current_game_title: u.current_game_title,
            playing_since: u.playing_since,
          });
        }
      }
    } catch {
      // ignore
    }
  });

  ws.on('close', () => {
    allSockets.delete(ws);
    userSockets.get(userId)?.delete(ws);
    const cur = onlineConnections.get(userId) || 1;
    if (cur <= 1) {
      onlineConnections.delete(userId);
      db.prepare('UPDATE users SET status = ?, current_game_id = NULL, current_game_title = NULL, playing_since = NULL, last_seen = ? WHERE id = ?')
        .run('offline', new Date().toISOString(), userId);
      const u = getUserById(userId);
      if (u) {
        broadcastWs({
          type: 'presence_update',
          user_id: u.id,
          username: u.username,
          status: 'offline',
          current_game_id: null,
          current_game_title: null,
          playing_since: null,
        });
      }
    } else {
      onlineConnections.set(userId, cur - 1);
    }
  });
});

server.listen(PORT, HOST, () => {
  console.log(`AriaPlay Preview API + WebSocket server listening on http://${HOST}:${PORT}`);
});
