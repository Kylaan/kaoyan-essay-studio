import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { fileURLToPath } from 'node:url';

export const APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function readConfig() {
  try {
    return JSON.parse(fs.readFileSync(path.join(APP_ROOT, 'config.json'), 'utf8'));
  } catch {
    return {};
  }
}

export const CONFIG = readConfig();

const expand = (value) => {
  if (!value) return null;
  const raw = String(value);
  const abs = raw.startsWith('~') ? path.join(os.homedir(), raw.slice(1)) : raw;
  return path.resolve(APP_ROOT, abs);
};

export const WORKSPACE = process.env.ESSAY_WORKSPACE || path.dirname(APP_ROOT);
export const CORPUS =
  (process.env.ESSAY_CORPUS && path.resolve(process.env.ESSAY_CORPUS)) ||
  expand(CONFIG.corpus) ||
  path.join(APP_ROOT, 'knowledge');

export const SESSION_FILE =
  (process.env.ESSAY_SESSION && path.resolve(process.env.ESSAY_SESSION)) ||
  expand(CONFIG.sessionFile) ||
  path.join(APP_ROOT, 'demo', 'session.v4.jsonl.zstd');

export const ARCHIVE_SESSION =
  (process.env.ESSAY_SESSION_ARCHIVE && path.resolve(process.env.ESSAY_SESSION_ARCHIVE)) ||
  expand(CONFIG.archiveSession) ||
  null;

export const START_DATE = '2026-11-06';
export const EXAM_DATE = '2026-12-19';
export const TOTAL_DAYS = 43;

export function read(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

export function mtime(file) {
  try {
    return fs.statSync(file).mtimeMs;
  } catch {
    return 0;
  }
}

export function walk(dir, ext) {
  const out = [];
  const stack = [dir];
  while (stack.length) {
    const cur = stack.pop();
    let entries = [];
    try {
      entries = fs.readdirSync(cur, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      const p = path.join(cur, e.name);
      if (e.isDirectory()) stack.push(p);
      else if (!ext || p.endsWith(ext)) out.push(p);
    }
  }
  return out.sort();
}

const DAY = 86400000;
export const iso = (d) =>
  new Date(d).toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' });
export const parseDay = (s) => new Date(`${s}T00:00:00+08:00`);
export const addDays = (s, n) => iso(parseDay(s).getTime() + n * DAY);
export const dayDiff = (a, b) => Math.round((parseDay(b) - parseDay(a)) / DAY);

/** Markdown table parser: returns [{header:[], rows:[[]]}] in document order. */
export function tables(md) {
  const lines = (md || '').split('\n');
  const out = [];
  let i = 0;
  const cells = (line) =>
    line
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((c) => c.trim());
  while (i < lines.length) {
    const isRow = /^\s*\|.*\|\s*$/.test(lines[i]);
    const isSep = i + 1 < lines.length && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1]);
    if (isRow && isSep) {
      const header = cells(lines[i]);
      const rows = [];
      i += 2;
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
        rows.push(cells(lines[i]));
        i += 1;
      }
      out.push({ header, rows });
    } else i += 1;
  }
  return out;
}

export function section(md, heading) {
  const lines = (md || '').split('\n');
  const start = lines.findIndex((l) => l.trim().startsWith('#') && l.includes(heading));
  if (start < 0) return '';
  const level = (lines[start].match(/^#+/) || ['#'])[0].length;
  const body = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    const m = lines[i].match(/^(#+)\s/);
    if (m && m[1].length <= level) break;
    body.push(lines[i]);
  }
  return body.join('\n');
}

/** strip markdown emphasis for plain-text previews */
export function plain(s) {
  return (s || '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[`*_>#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function hoursLabel(ts) {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
