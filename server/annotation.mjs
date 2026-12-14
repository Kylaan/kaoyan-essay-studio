import { tables, plain } from './lib.mjs';

const SEVERITY = ['必须修改', '表达优化', '内容逻辑', '可选提升', '保留'];

const TYPE = {
  时态: 'grammar',
  一致: 'grammar',
  单复数: 'grammar',
  冠词: 'grammar',
  搭配: 'colloc',
  句式: 'syntax',
  中式: 'chinglish',
  格式: 'format',
  内容逻辑: 'logic',
  可选提升: 'opt',
  表达优化: 'opt',
  保留: 'keep',
};

const CJK_LEAD = /^[\s\u4e00-\u9fff，。！？、；：""''（）()…—]+/;

function essayFrom(text) {
  let t = String(text || '').trim();
  const colon = t.match(/^[\s\S]{0,40}?[：:]\s*/);
  if (colon && /[\u4e00-\u9fff]/.test(colon[0])) t = t.slice(colon[0].length);
  else t = t.replace(CJK_LEAD, '');
  return t.trim();
}

function wordish(text) {
  return (String(text).match(/[A-Za-z][A-Za-z'’-]*/g) || []).length;
}

function looksLikeEssay(text) {
  if (!text || text.length < 200) return false;
  if (/^#/.test(text.trim())) return false; // a prompt, not an essay
  if (/你是我的|角色|系统提示|handoff/i.test(text)) return false;
  const cjk = (text.match(/[\u4e00-\u9fff]/g) || []).length;
  if (cjk / text.length > 0.08) return false;
  return wordish(text) > 60;
}

function findEssayBefore(messages, index) {
  for (let i = index - 1; i >= 0; i -= 1) {
    const m = messages[i];
    if (m.role !== 'user') continue;
    const essay = essayFrom(m.text);
    if (looksLikeEssay(essay)) return { essay, message: m };
  }
  return null;
}

function noteFrom(tag, content, sentence, sev) {
  const cleaned = content.replace(/\*\*/g, '').replace(/`/g, '').replace(/\s+/g, ' ').trim();
  const pairs = [...cleaned.matchAll(/([^\n，。；：→]{1,60}?)\s*→\s*\*\*([^*]+)\*\*/g)];
  const out = [];
  for (const p of pairs) {
    const quote = p[1]
      .replace(/^[`【\s]+/, '')
      .replace(/[`】\s]+$/, '')
      .trim();
    const to = p[2].trim();
    const tail = cleaned.slice(p.index + p[0].length).replace(/^[（(]/, '').split(/[）)]/)[0];
    if (!quote) continue;
    out.push({
      quote,
      sentence,
      severity: sev,
      type: TYPE[tag] || 'general',
      tag,
      note: tail ? `${tail}：${quote} → ${to}` : `${quote} → ${to}`,
      suggestion: to,
    });
  }
  if (out.length) return out;
  return [
    {
      quote: sentence,
      sentence,
      severity: sev,
      type: TYPE[tag] || 'general',
      tag,
      note: cleaned.slice(0, 220),
      suggestion: '',
    },
  ];
}

function parseSentenceBlocks(md) {
  const notes = [];
  const re = /\*\*S(\d+)\*\*\s*`([^`]+)`([\s\S]*?)(?=\n\s*\*\*S\d+\*\*|\n##\s|$)/g;
  let m;
  while ((m = re.exec(md))) {
    const sentence = m[2].trim();
    const body = m[3];
    const parts = [...body.matchAll(/【([^】]+)】([\s\S]*?)(?=【[^】]+】|$)/g)];
    if (!parts.length) {
      notes.push({
        quote: sentence,
        sentence,
        severity: 'opt',
        type: 'general',
        tag: '批注',
        note: plain(body).slice(0, 220),
        suggestion: '',
      });
      continue;
    }
    let sev = 'opt';
    for (const p of parts) {
      const tag = p[1].trim();
      if (SEVERITY.includes(tag)) {
        sev = tag === '必须修改' ? 'must' : tag === '保留' ? 'keep' : 'opt';
        continue;
      }
      notes.push(...noteFrom(tag, p[2], sentence, sev));
    }
  }
  return notes;
}

function parseFixTables(md) {
  const notes = [];
  for (const t of tables(md)) {
    const iPos = t.header.findIndex((h) => h.includes('位置'));
    const iProb = t.header.findIndex((h) => h.includes('问题'));
    const iFix = t.header.findIndex((h) => h.includes('改法') || h.includes('建议'));
    if (iPos < 0 || iProb < 0) continue;
    for (const r of t.rows) {
      const cell = r[iPos] || '';
      const quote = (cell.match(/`([^`]+)`/) || [])[1] || cell;
      const problem = plain(r[iProb] || '');
      const fix = plain(iFix >= 0 ? r[iFix] || '' : '');
      if (!quote || !problem) continue;
      notes.push({
        quote: quote.replace(/[.。]$/, ''),
        sentence: quote,
        severity: 'must',
        type: 'fix',
        tag: '扣分项',
        note: fix ? `${problem} → ${fix}` : problem,
        suggestion: fix,
      });
    }
  }
  return notes;
}

export function placeNotes(essay, notes) {
  const placed = [];
  for (const n of notes) {
    const candidates = [n.quote, n.quote.replace(/[.。]$/, ''), n.sentence].filter(Boolean);
    for (const c of candidates) {
      const idx = essay.indexOf(c);
      if (idx >= 0) {
        placed.push({ ...n, start: idx, end: idx + c.length, matched: c });
        break;
      }
    }
  }
  placed.sort((a, b) => a.start - b.start || a.end - b.end);

  const marks = [];
  for (const n of placed) {
    let mark = marks.find((m) => n.start < m.end && n.end > m.start);
    if (!mark) {
      mark = { id: marks.length, start: n.start, end: n.end, severity: n.severity };
      marks.push(mark);
    } else {
      mark.start = Math.min(mark.start, n.start);
      mark.end = Math.max(mark.end, n.end);
      if (n.severity === 'must') mark.severity = 'must';
    }
    n.markId = mark.id;
  }
  return { notes: placed, marks };
}

export function extractAnnotation(messages) {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i];
    if (m.role !== 'assistant') continue;
    const hasS = /\*\*S\d+\*\*\s*`/.test(m.text);
    const hasTable = tables(m.text).some(
      (t) => t.header.some((h) => h.includes('位置')) && t.header.some((h) => h.includes('问题')),
    );
    if (!hasS && !hasTable) continue;

    const found = findEssayBefore(messages, i);
    if (!found) continue;

    const boldScore = /\*\*\s*\d+(?:\.\d+)?\s*\/\s*\d+/.test(m.text);
    const markedUp = /逐句分析|扣分项|定档|必须修改/.test(m.text);
    if (!boldScore || !markedUp) continue;

    const raw = [...parseSentenceBlocks(m.text), ...parseFixTables(m.text)];
    if (raw.length < 2) continue;

    const { notes, marks } = placeNotes(found.essay, raw);
    if (!notes.length) continue;

    let head = null;
    let band = '';
    for (const seg of m.text.matchAll(/\*\*([^*]+)\*\*/g)) {
      const hit = seg[1].match(/(\d+(?:\.\d+)?)\s*\/\s*(\d+)/);
      if (!hit) continue;
      head = [hit[0], hit[1], hit[2]];
      const rest = seg[1].slice(hit.index + hit[0].length);
      band =
        (rest.match(/([一二三四五]档[^，,。\n]*)/) || [])[1] ||
        (m.text.slice(0, 240).match(/([一二三四五]档[^，,。\n]*)/) || [])[1] ||
        '';
      break;
    }
    return {
      messageId: m.id,
      time: m.time,
      essay: found.essay,
      essayMessageId: found.message.id,
      score: head ? Number(head[1]) : null,
      outOf: head ? Number(head[2]) : 20,
      band,
      notes,
      marks,
      noteCount: notes.length,
    };
  }
  return null;
}


/** Build the red-pen view from a structured grade posted by the tutor. */
export function annotationFromGrade(g) {
  if (!g || !g.essay || !Array.isArray(g.notes) || !g.notes.length) return null;
  const raw = g.notes
    .map((n) => {
      const quote = String(n.quote || '').trim();
      if (!quote) return null;
      const severity = n.severity === 'opt' || n.severity === 'keep' ? n.severity : 'must';
      return {
        quote,
        sentence: quote,
        severity,
        type: n.type || 'fix',
        tag: severity === 'must' ? '必须改' : severity === 'opt' ? '可优化' : '保留',
        note: [String(n.problem || '').trim(), n.fix ? `→ ${n.fix}` : '']
          .filter(Boolean)
          .join(' ')
          .slice(0, 400),
        suggestion: String(n.fix || ''),
      };
    })
    .filter(Boolean);

  const { notes, marks } = placeNotes(String(g.essay), raw);
  if (!notes.length) return null;
  return {
    messageId: g.id ? -1 : -1,
    time: g.at || Date.now(),
    essay: String(g.essay),
    essayMessageId: -1,
    score: g.score ?? null,
    outOf: g.outOf ?? 20,
    band: g.band || '',
    notes,
    marks,
    noteCount: notes.length,
    source: 'tutor',
  };
}
