import fs from 'node:fs';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { SESSION_FILE, mtime } from './lib.mjs';

const NOISE = [
  /^<system-reminder>/,
  /^Current runtime context/,
  /^Time sampled/,
  /^\[model changed/,
  /^The following workspace instructions/,
];

function isNoise(text) {
  const t = text.trimStart();
  return NOISE.some((re) => re.test(t));
}

function decompress(file) {
  try {
    // session files are zstd streams appended frame-by-frame; the CLI walks
    // all frames while node's zstd binding stops after the first
    return execFileSync('zstd', ['-dc', file], { maxBuffer: 256 * 1024 * 1024 }).toString('utf8');
  } catch {
    try {
      return zlib.zstdDecompressSync(fs.readFileSync(file)).toString('utf8');
    } catch {
      return '';
    }
  }
}

function contentText(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .filter((p) => p && p.type === 'text' && typeof p.text === 'string')
    .map((p) => p.text)
    .join('\n');
}

function attachments(content) {
  if (!Array.isArray(content)) return [];
  return content
    .filter((p) => p && p.type === 'file' && p.attachment)
    .map((p) => p.attachment.name)
    .filter(Boolean);
}

export function parseSessionFile(file = SESSION_FILE) {
  const raw = decompress(file);
  if (!raw) return { messages: [], stats: null };

  const messages = [];
  let title = null;
  let createdAt = null;

  for (const line of raw.split('\n')) {
    if (!line.trim()) continue;
    let o;
    try {
      o = JSON.parse(line);
    } catch {
      continue;
    }
    if (o.type === 'session') {
      createdAt = o.createdAt;
      continue;
    }
    if (o.type === 'session/title' && o.data?.title) {
      title = o.data.title;
      continue;
    }
    if (o.type !== 'user/message' && o.type !== 'assistant/message') continue;

    const rawContent = o.type === 'user/message' ? o.data?.content : o.data?.message?.content;
    const text = contentText(rawContent).trim();
    const files = attachments(rawContent);
    if (!text && !files.length) continue;
    if (o.type === 'user/message' && isNoise(text)) continue;

    messages.push({
      id: o.seq,
      role: o.type === 'user/message' ? 'user' : 'assistant',
      text,
      time: o.time || 0,
      turn: o.data?.turn ?? null,
      step: o.data?.step ?? null,
      attachments: files,
    });
  }

  messages.sort((a, b) => a.id - b.id);

  // the inbox can splice the same human message twice (once with the file
  // attachments, once as plain text) — collapse adjacent duplicates
  const merged = [];
  for (const m of messages) {
    const prev = merged[merged.length - 1];
    if (prev && prev.role === m.role && prev.text === m.text) {
      prev.attachments = [...new Set([...(prev.attachments || []), ...(m.attachments || [])])];
      continue;
    }
    merged.push(m);
  }

  const last = merged[merged.length - 1] || null;
  const stats = {
    count: merged.length,
    userCount: merged.filter((m) => m.role === 'user').length,
    assistantCount: merged.filter((m) => m.role === 'assistant').length,
    lastActive: last?.time || 0,
    title,
    createdAt,
    turns: new Set(merged.map((m) => m.turn).filter((t) => t != null)).size,
  };
  return { messages: merged, stats };
}

export function parseSession() {
  return parseSessionFile(SESSION_FILE);
}

export function watchSession(onMessages, intervalMs = 1500) {
  let lastMtime = 0;
  let lastSeq = -1;
  let primed = false;

  const tick = () => {
    const m = mtime(SESSION_FILE);
    if (m === lastMtime) return;
    lastMtime = m;
    const { messages, stats } = parseSession();
    if (!primed) {
      primed = true;
      lastSeq = messages.length ? messages[messages.length - 1].id : -1;
      onMessages({ messages, stats, initial: true });
      return;
    }
    const fresh = messages.filter((x) => x.id > lastSeq);
    if (fresh.length) {
      lastSeq = fresh[fresh.length - 1].id;
      onMessages({ messages: fresh, stats, initial: false });
    }
  };

  tick();
  const timer = setInterval(tick, intervalMs);
  return () => clearInterval(timer);
}
