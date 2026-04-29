const http = require('http');
const { mkdir, readFile, readdir, unlink, writeFile } = require('fs/promises');
const path = require('path');

const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || '0.0.0.0';
const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'store.json');
const ASSETS_PROFILE_DIR = path.join(__dirname, '..', 'assets', 'profile');

const DEFAULT_STORE = {
  balances: [
    { currency: 'RUB', amount: 0 },
    { currency: 'USD', amount: 0 },
    { currency: 'USDT', amount: 10 },
    { currency: 'TJS', amount: 0 },
    { currency: 'BTC', amount: 0 },
    { currency: 'ETH', amount: 0 },
    { currency: 'XRP', amount: 0 },
  ],
  notifications: [
    {
      id: 1,
      title: 'Добро пожаловать',
      message: 'Backend синхронизация подключена',
      date: new Date().toISOString(),
    },
  ],
};

async function ensureStore() {
  await mkdir(DATA_DIR, { recursive: true });

  try {
    const raw = await readFile(DATA_FILE, 'utf8');
    return JSON.parse(raw);
  } catch (error) {
    await saveStore(DEFAULT_STORE);
    return structuredClone(DEFAULT_STORE);
  }
}

async function saveStore(store) {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(DATA_FILE, `${JSON.stringify(store, null, 2)}\n`, 'utf8');
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);

  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  });
  res.end(body);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = '';

    req.on('data', chunk => {
      body += chunk;
      if (body.length > 12_000_000) {
        req.destroy(new Error('Request body is too large'));
      }
    });

    req.on('end', () => {
      if (!body) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(body));
      } catch (error) {
        reject(new Error('Invalid JSON body'));
      }
    });

    req.on('error', reject);
  });
}

function requireAuth(req, res) {
  const auth = req.headers.authorization;

  if (!auth?.startsWith('Bearer ')) {
    sendJson(res, 401, { error: 'Missing bearer token' });
    return false;
  }

  return true;
}

function normalizePath(url) {
  return new URL(url, `http://localhost:${PORT}`).pathname.replace(/\/+$/, '') || '/';
}

async function handleRequest(req, res) {
  const route = normalizePath(req.url);

  if (req.method === 'OPTIONS') {
    sendJson(res, 204, {});
    return;
  }

  if (req.method === 'GET' && route === '/health') {
    sendJson(res, 200, { status: 'ok' });
    return;
  }

  if (!requireAuth(req, res)) return;

  const store = await ensureStore();

  if (req.method === 'POST' && route === '/profile/avatar') {
    const body = await readJson(req);
    const base64 = String(body.base64 || '');
    const extension = String(body.extension || 'jpg').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'jpg';
    const profile = body.profile && typeof body.profile === 'object' ? body.profile : {};

    if (!base64) {
      sendJson(res, 400, { error: 'base64 is required' });
      return;
    }

    await mkdir(ASSETS_PROFILE_DIR, { recursive: true });

    const files = await readdir(ASSETS_PROFILE_DIR).catch(() => []);
    await Promise.all(
      files
        .filter(file => file.startsWith('avatar.'))
        .map(file => unlink(path.join(ASSETS_PROFILE_DIR, file)).catch(() => {}))
    );

    const avatarPath = path.join(ASSETS_PROFILE_DIR, `avatar.${extension}`);
    const profilePath = path.join(ASSETS_PROFILE_DIR, 'profile.json');

    await writeFile(avatarPath, Buffer.from(base64, 'base64'));
    await writeFile(
      profilePath,
      `${JSON.stringify({ ...profile, avatar: `assets/profile/avatar.${extension}`, saved_at: new Date().toISOString() }, null, 2)}\n`,
      'utf8'
    );

    sendJson(res, 200, {
      avatar: `assets/profile/avatar.${extension}`,
      profile: 'assets/profile/profile.json',
    });
    return;
  }

  if (req.method === 'GET' && route === '/balances') {
    sendJson(res, 200, store.balances);
    return;
  }

  if (req.method === 'POST' && route === '/balances') {
    const body = await readJson(req);
    const currency = String(body.currency || '').trim().toUpperCase();
    const amount = Number(body.amount);

    if (!currency || !Number.isFinite(amount)) {
      sendJson(res, 400, { error: 'currency and numeric amount are required' });
      return;
    }

    const existing = store.balances.find(item => item.currency === currency);
    if (existing) {
      existing.amount = amount;
    } else {
      store.balances.push({ currency, amount });
    }

    await saveStore(store);
    sendJson(res, 200, { currency, amount });
    return;
  }

  if (req.method === 'GET' && route === '/notifications') {
    sendJson(res, 200, store.notifications);
    return;
  }

  if (req.method === 'POST' && route === '/notifications') {
    const body = await readJson(req);
    const title = String(body.title || '').trim();
    const message = String(body.message || '').trim();
    const date = String(body.date || new Date().toISOString());

    if (!title || !message) {
      sendJson(res, 400, { error: 'title and message are required' });
      return;
    }

    const notification = {
      id: Date.now(),
      title,
      message,
      date,
    };

    store.notifications.unshift(notification);
    await saveStore(store);
    sendJson(res, 201, notification);
    return;
  }

  sendJson(res, 404, { error: 'Not found' });
}

const server = http.createServer((req, res) => {
  handleRequest(req, res).catch(error => {
    console.error(error);
    sendJson(res, 500, { error: 'Internal server error' });
  });
});

server.listen(PORT, HOST, () => {
  console.log(`Backend API listening on http://${HOST}:${PORT}`);
  console.log(`Local URL: http://localhost:${PORT}`);
});
