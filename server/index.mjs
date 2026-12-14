import path from 'node:path';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { buildSnapshot } from './data.mjs';
import { parseSession, parseSessionFile, watchSession } from './session.mjs';
import { CORPUS, ARCHIVE_SESSION, SESSION_FILE, CONFIG } from './lib.mjs';
import { extractAnnotation } from './annotation.mjs';
import { saveGrade } from './grades.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'web', 'dist');
const PORT = Number(process.env.PORT || CONFIG.port || 5180);

const app = express();
app.disable('x-powered-by');

/* ---------------------------------------------------------------- state -- */

let baseMessages = [];
let sessionStats = null;

// the previous tutor session stays readable as an archive so history is not lost
const archiveBoot = ARCHIVE_SESSION ? parseSessionFile(ARCHIVE_SESSION) : { messages: [], stats: null };
const archive = archiveBoot.messages.length
  ? {
      id: path.basename(path.dirname(ARCHIVE_SESSION)),
      messages: archiveBoot.messages,
      stats: archiveBoot.stats,
      trainingFrom:
        archiveBoot.messages.find(
          (m) => m.role === 'user' && /The left-hand picture vividly|开始训练/.test(m.text),
        )?.id ?? null,
      annotation: extractAnnotation(archiveBoot.messages),
    }
  : null;
let snapshotCache = { at: 0, data: null };
const clients = new Set();

const taskFile = path.join(ROOT, 'data', 'current-task.json');

function assignedTask(bank) {
  try {
    const questionId = JSON.parse(fs.readFileSync(taskFile, 'utf8'))?.questionId;
    const q = bank.find(item => item.id === questionId);
    if (q) return { id: q.id, year: q.year, paper: q.paper, part: q.part };
  } catch (err) {
    if (err.code !== 'ENOENT') console.warn('Cannot read current task:', err.message);
  }
  return null;
}

function snapshot(force = false) {
  if (!force && Date.now() - snapshotCache.at < 1500 && snapshotCache.data) {
    return snapshotCache.data;
  }
  const data = buildSnapshot(baseMessages, sessionStats, archive);
  data.currentTask = assignedTask(data.bank) ?? data.currentTask;
  snapshotCache = { at: Date.now(), data };
  return data;
}

function lightState() {
  const s = snapshot();
  return {
    generatedAt: s.generatedAt,
    meta: s.meta,
    today: s.today,
    current: s.current,
    live: s.live,
    errorTop: s.errors.top,
    errorTotal: s.errors.total,
    trained: s.plan.days.filter((d) => d.trained).length,
  };
}

function broadcast(event) {
  const payload = `data: ${JSON.stringify(event)}\n\n`;
  for (const res of clients) {
    try {
      res.write(payload);
    } catch {
      clients.delete(res);
    }
  }
}

/* -------------------------------------------------------------- session -- */

const boot = parseSession();
baseMessages = boot.messages;
sessionStats = boot.stats;

watchSession(({ messages, stats, initial }) => {
  sessionStats = stats;
  if (initial) return;
  if (!messages.length) return;
  baseMessages = [...baseMessages, ...messages].slice(-400);
  snapshotCache = { at: 0, data: null };
  broadcast({ type: 'conversation', messages });
});

/* ------------------------------------------------------------------ api -- */

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, up: process.uptime(), clients: clients.size });
});

app.get('/api/bootstrap', (_req, res) => {
  res.json(snapshot());
});

app.get('/api/state', (_req, res) => {
  res.json(lightState());
});

app.get('/api/conversation', (req, res) => {
  const limit = Number(req.query.limit || 200);
  const s = snapshot();
  res.json({
    messages: s.conversation.slice(-limit),
    stats: s.live,
  });
});

app.get('/api/events', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write(`retry: 2000\n\n`);
  res.write(`data: ${JSON.stringify({ type: 'hello', state: lightState() })}\n\n`);
  clients.add(res);
  req.on('close', () => clients.delete(res));
});

/* --------------------------------------------------------------- static -- */

const bankDir = path.join(CORPUS, '真题2005-2026', '题目');
const thumbDir = path.join(ROOT, 'data', 'thumbs');
const uploadDir = path.join(ROOT, 'uploads');
app.use(
  '/bank',
  express.static(bankDir, {
    maxAge: '7d',
    fallthrough: true,
    setHeaders(res, filePath) {
      if (filePath.endsWith('.png')) res.setHeader('Cache-Control', 'public, max-age=604800');
    },
  }),
);

app.use('/thumbs', express.static(thumbDir, { maxAge: '1h' }));
app.use('/uploads', express.static(uploadDir, { maxAge: '1h' }));

app.use(express.json({ limit: '2mb' }));

function bridgeToken() {
  try {
    return fs.readFileSync(path.join(os.homedir(), '.dsh', 'essay-bridge.token'), 'utf8').trim();
  } catch {
    return '';
  }
}

const NOTES_FILE = path.join(ROOT, 'data', 'notes.json');

const PROGRESS_FILE = path.join(ROOT, 'data', 'progress.json');
const TUTOR_TOKEN_FILE = path.join(ROOT, 'data', 'tutor.token');

function tutorToken() {
  try {
    const token = fs.readFileSync(TUTOR_TOKEN_FILE, 'utf8').trim();
    if (token) return token;
  } catch {
    /* first run */
  }
  const token = crypto.randomBytes(24).toString('hex');
  fs.mkdirSync(path.dirname(TUTOR_TOKEN_FILE), { recursive: true });
  fs.writeFileSync(TUTOR_TOKEN_FILE, `${token}\n`, { mode: 0o600 });
  return token;
}
tutorToken();

function tutorOk(req) {
  const expected = tutorToken();
  return (
    req.headers['x-tutor-token'] === expected || String(req.query.token || '') === expected
  );
}

const API_CATALOG = [
  { method: 'GET', path: '/api/health', desc: '存活检查，返回 uptime 与 SSE 连接数' },
  { method: 'GET', path: '/api/state', desc: '轻量状态：当前日、分数、错误 TOP、在线状态' },
  { method: 'GET', path: '/api/bootstrap', desc: '全量快照（计划/题库/档案/语料/对话/批注），体积大，别频繁拉' },
  { method: 'GET', path: '/api/conversation?limit=50', desc: '当前会话消息（role/text/time/id）' },
  { method: 'GET', path: '/api/articles', desc: '已入账的文章列表：id/title/分数/时间/批注数' },
  { method: 'GET', path: '/api/events', desc: 'SSE 实时流（浏览器用），事件 hello/state/conversation' },
  { method: 'GET', path: '/api/notes', desc: '用户的浮动便签内容 {text, updatedAt}' },
  { method: 'PUT', path: '/api/notes', body: '{text}', desc: '覆盖便签；这是用户自己的随手记，非用户要求不要动' },
  { method: 'POST', path: '/api/progress/complete', body: '{day}', desc: '标记某天完成，当前日推进到最大完成日+1' },
  { method: 'POST', path: '/api/progress/uncomplete', body: '{day}', desc: '撤销某天完成' },
  { method: 'POST', path: '/api/submit', body: '{questionId,title,words,checks,text}', desc: '记一条交稿到队列（工作台按钮用）' },
  { method: 'POST', path: '/api/upload?name=x.jpg', body: 'raw image bytes', desc: '存手写稿图片，返回绝对路径' },
  { method: 'GET', path: '/api/bridge', desc: '工作台→DSH 投递桥是否在线' },
  { method: 'POST', path: '/api/deliver', body: '{text, sessionId?}', desc: '把消息投进 DSH 会话；助教自己调用会形成回环，别用' },
  { method: 'GET', path: '/api/tutor/ping', auth: true, desc: '自检：当前日/总天数/已完成/最新分数' },
  { method: 'POST', path: '/api/tutor/task', auth: true, body: '{questionId}', desc: '指定题库题号，传 null 恢复会话选题' },
  { method: 'POST', path: '/api/tutor/grade', auth: true, body: '{day,score,outOf,band,version,essay,notes[],summary}', desc: '批改入账（分数+批注）' },
  { method: 'POST', path: '/api/tutor/complete-day', auth: true, body: '{day}', desc: '标记完成并推进（同 progress/complete）' },
  { method: 'POST', path: '/api/tutor/retitle', auth: true, body: '{id,title}', desc: '修改某条批改记录的展示标题' },
  { method: 'GET', path: '/api/tutor/endpoints', auth: true, desc: '本清单的机器可读版' },
  { method: 'GET', path: '/bank/<year>-<paper>/<A|B>.png', desc: '真题原图' },
  { method: 'GET', path: '/thumbs/<year>-<paper>-<A|B>.jpg', desc: '题图缩略图' },
  { method: 'GET', path: '/uploads/<date>/<file>', desc: '上传的手写稿' },
];

app.get('/api/tutor/endpoints', (req, res) => {
  if (!tutorOk(req)) {
    res.status(401).json({ ok: false, error: 'unauthorized' });
    return;
  }
  res.json({
    base: `http://127.0.0.1:${PORT}`,
    auth: 'x-tutor-token',
    tokenFile: TUTOR_TOKEN_FILE,
    endpoints: API_CATALOG,
  });
});

app.get('/api/tutor/ping', (req, res) => {
  if (!tutorOk(req)) {
    res.status(401).json({ ok: false, error: 'unauthorized' });
    return;
  }
  const s = snapshot();
  res.json({
    ok: true,
    service: 'essay-studio',
    day: s.today.n,
    totalDays: s.plan.totalDays,
    completed: s.meta.completedDays,
    latestScore: s.latestGrade ? s.latestGrade.score : null,
  });
});

app.post('/api/tutor/task', (req, res) => {
  if (!tutorOk(req)) return res.status(401).json({ ok: false, error: 'unauthorized' });
  const questionId = req.body?.questionId;
  if (questionId !== null && !snapshot().bank.some(q => q.id === questionId)) {
    return res.status(400).json({ ok: false, error: 'unknown questionId' });
  }
  const tmp = taskFile + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify({ questionId }), { mode: 0o600 });
  fs.renameSync(tmp, taskFile);
  res.json({ ok: true, currentTask: snapshot(true).currentTask });
});

app.post('/api/tutor/grade', (req, res) => {
  if (!tutorOk(req)) {
    res.status(401).json({ ok: false, error: 'unauthorized' });
    return;
  }
  const body = req.body || {};
  const score = Number(body.score);
  if (!Number.isFinite(score)) {
    res.status(400).json({ ok: false, error: 'score required' });
    return;
  }
  const notes = Array.isArray(body.notes)
    ? body.notes
        .slice(0, 80)
        .map((n) => ({
          quote: String(n.quote || '').slice(0, 300),
          problem: String(n.problem || '').slice(0, 600),
          fix: String(n.fix || '').slice(0, 400),
          severity: ['must', 'opt', 'keep'].includes(n.severity) ? n.severity : 'must',
          type: String(n.type || ''),
        }))
        .filter((n) => n.quote)
    : [];

  const rec = saveGrade({
    day: body.day ? Number(body.day) : null,
    score,
    outOf: Number(body.outOf) || 20,
    band: String(body.band || ''),
    version: String(body.version || ''),
    title: String(body.title || '').slice(0, 100),
    essay: String(body.essay || ''),
    notes,
    summary: String(body.summary || ''),
  });
  snapshotCache = { at: 0, data: null };
  res.json({ ok: true, id: rec.id, at: rec.at, notes: notes.length });
});

app.post('/api/tutor/retitle', (req, res) => {
  if (!tutorOk(req)) {
    res.status(401).json({ ok: false, error: 'unauthorized' });
    return;
  }
  const id = String((req.body && req.body.id) || '');
  const title = String((req.body && req.body.title) || '').slice(0, 100);
  if (!/^g-\d+$/.test(id) || !title) {
    res.status(400).json({ ok: false, error: 'id and title required' });
    return;
  }
  const file = path.join(ROOT, 'data', 'grades', `${id}.json`);
  try {
    const rec = JSON.parse(fs.readFileSync(file, 'utf8'));
    rec.title = title;
    fs.writeFileSync(file, JSON.stringify(rec, null, 1));
    snapshotCache = { at: 0, data: null };
    res.json({ ok: true, id, title });
  } catch {
    res.status(404).json({ ok: false, error: 'grade not found' });
  }
});

app.post('/api/tutor/complete-day', (req, res) => {
  if (!tutorOk(req)) {
    res.status(401).json({ ok: false, error: 'unauthorized' });
    return;
  }
  const day = Number((req.body && req.body.day) || 0);
  if (!day || day < 1) {
    res.status(400).json({ ok: false, error: 'day required' });
    return;
  }
  const data = readProgress();
  const set = new Set((data.completed || []).map(Number));
  set.add(day);
  const next = { completed: [...set].sort((a, b) => a - b), updatedAt: Date.now() };
  writeProgress(next);
  snapshotCache = { at: 0, data: null };
  res.json({ ok: true, completed: next.completed, nextDay: set.size ? Math.max(...set) + 1 : day });
});

function readProgress() {
  try {
    return JSON.parse(fs.readFileSync(PROGRESS_FILE, 'utf8'));
  } catch {
    return { completed: [] };
  }
}

function writeProgress(data) {
  fs.mkdirSync(path.dirname(PROGRESS_FILE), { recursive: true });
  const tmp = `${PROGRESS_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 1));
  fs.renameSync(tmp, PROGRESS_FILE);
}

app.post('/api/progress/complete', (req, res) => {
  const day = Number((req.body && req.body.day) || 0);
  if (!day || day < 1) {
    res.status(400).json({ ok: false, error: 'day required' });
    return;
  }
  const data = readProgress();
  const set = new Set((data.completed || []).map(Number));
  set.add(day);
  const next = { completed: [...set].sort((a, b) => a - b), updatedAt: Date.now() };
  writeProgress(next);
  res.json({ ok: true, ...next });
});

app.post('/api/progress/uncomplete', (req, res) => {
  const day = Number((req.body && req.body.day) || 0);
  const data = readProgress();
  const next = {
    completed: (data.completed || []).map(Number).filter((d) => d !== day),
    updatedAt: Date.now(),
  };
  writeProgress(next);
  res.json({ ok: true, ...next });
});

app.get('/api/articles', (_req, res) => {
  const s = snapshot();
  res.json(
    s.articles.map((a) => ({
      id: a.id,
      title: a.title,
      score: a.score,
      outOf: a.outOf,
      band: a.band,
      at: a.at,
      noteCount: a.noteCount,
      source: a.source,
    })),
  );
});

app.get('/api/notes', (_req, res) => {
  try {
    res.json(JSON.parse(fs.readFileSync(NOTES_FILE, 'utf8')));
  } catch {
    res.json({ text: '', updatedAt: 0 });
  }
});

app.put('/api/notes', (req, res) => {
  const text = String((req.body && req.body.text) || '');
  const payload = { text, updatedAt: Date.now() };
  try {
    fs.mkdirSync(path.dirname(NOTES_FILE), { recursive: true });
    const tmp = `${NOTES_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload, null, 1));
    fs.renameSync(tmp, NOTES_FILE);
    res.json({ ok: true, updatedAt: payload.updatedAt });
  } catch (err) {
    res.status(500).json({ ok: false, error: String(err) });
  }
});

app.get('/api/bridge', async (_req, res) => {
  const token = bridgeToken();
  if (!token) {
    res.json({ ok: false, reason: 'no-token' });
    return;
  }
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 800);
    const r = await fetch('http://127.0.0.1:5190/health', { signal: ctrl.signal });
    clearTimeout(timer);
    res.json({ ok: r.ok, reason: r.ok ? null : `status ${r.status}` });
  } catch {
    res.json({ ok: false, reason: 'offline' });
  }
});

app.post('/api/deliver', async (req, res) => {
  const body = req.body || {};
  const text = String(body.text || '').trim();
  if (!text) {
    res.status(400).json({ ok: false, error: 'empty text' });
    return;
  }
  const token = bridgeToken();
  if (!token) {
    res.status(503).json({ ok: false, error: 'bridge token missing' });
    return;
  }
  const sessionId =
    String(body.sessionId || '').trim() || path.basename(path.dirname(SESSION_FILE));
  try {
    const r = await fetch('http://127.0.0.1:5190/submit', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-essay-token': token },
      body: JSON.stringify({ sessionId, text }),
    });
    const data = await r.json().catch(() => ({}));
    res.status(r.status).json(data);
  } catch (err) {
    res.status(503).json({ ok: false, error: 'bridge offline', detail: String(err) });
  }
});

app.post('/api/submit', (req, res) => {
  const body = req.body || {};
  if (!body.text || String(body.text).trim().length < 20) {
    res.status(400).json({ error: 'empty submission' });
    return;
  }
  const dir = path.join(ROOT, 'data');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'queue.json');
  let queue = [];
  try {
    queue = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    queue = [];
  }
  const item = {
    id: `${Date.now()}`,
    at: Date.now(),
    questionId: body.questionId || null,
    title: body.title || '',
    words: body.words || 0,
    checks: body.checks || [],
    text: String(body.text),
  };
  queue = [item, ...queue].slice(0, 50);
  fs.writeFileSync(file, JSON.stringify(queue, null, 1));
  res.json({ ok: true, item });
});

app.post('/api/upload', express.raw({ type: () => true, limit: '30mb' }), (req, res) => {
  const name = String(req.query.name || 'handwriting.jpg');
  const ext = path.extname(name).toLowerCase() || '.jpg';
  if (!['.jpg', '.jpeg', '.png', '.webp', '.heic'].includes(ext)) {
    res.status(400).json({ error: 'unsupported extension' });
    return;
  }
  if (!req.body || !req.body.length) {
    res.status(400).json({ error: 'empty body' });
    return;
  }
  const day = new Date().toISOString().slice(0, 10);
  const dir = path.join(uploadDir, day);
  fs.mkdirSync(dir, { recursive: true });
  const file = `${Date.now()}${ext}`;
  const abs = path.join(dir, file);
  fs.writeFileSync(abs, req.body);
  res.json({ ok: true, url: `/uploads/${day}/${file}`, path: abs, bytes: req.body.length });
});

app.use(express.static(DIST, { index: 'index.html', maxAge: '1h' }));
app.get(/^\/(?!api|bank).*/, (_req, res) => {
  const index = path.join(DIST, 'index.html');
  if (fs.existsSync(index)) res.sendFile(index);
  else res.status(503).send('frontend not built yet — run npm run build');
});

setInterval(() => {
  for (const res of clients) {
    try {
      res.write(`: ping\n\n`);
    } catch {
      clients.delete(res);
    }
  }
}, 25000);

const HOSTS = (process.env.BIND || (CONFIG.bind || []).join(',') || '127.0.0.1')
  .split(',')
  .map((h) => h.trim())
  .filter(Boolean);

for (const host of HOSTS) {
  const server = http.createServer(app);
  server.listen(PORT, host, () => {
    console.log(
      `[essay-studio] http://${host}:${PORT}  (dist: ${fs.existsSync(DIST) ? 'ok' : 'missing'})`,
    );
  });
}
