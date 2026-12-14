import fs from 'node:fs';
import path from 'node:path';
import { APP_ROOT } from './lib.mjs';

const DIR = path.join(APP_ROOT, 'data', 'grades');

export function readGrades(limit = 50) {
  try {
    return fs
      .readdirSync(DIR)
      .filter((f) => f.endsWith('.json'))
      .map((f) => {
        try {
          return JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
        } catch {
          return null;
        }
      })
      .filter(Boolean)
      .sort((a, b) => (b.at || 0) - (a.at || 0))
      .slice(0, limit);
  } catch {
    return [];
  }
}

export function saveGrade(input) {
  const at = Date.now();
  const rec = { id: `g-${at}`, at, ...input };
  fs.mkdirSync(DIR, { recursive: true });
  const file = path.join(DIR, `${rec.id}.json`);
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(rec, null, 1));
  fs.renameSync(tmp, file);
  return rec;
}
