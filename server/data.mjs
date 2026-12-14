import fs from 'node:fs';
import path from 'node:path';
import { extractAnnotation, annotationFromGrade } from './annotation.mjs';
import { readGrades } from './grades.mjs';
import {
  APP_ROOT,
  CONFIG,
  CORPUS,
  SESSION_FILE,
  WORKSPACE,
  START_DATE,
  EXAM_DATE,
  TOTAL_DAYS,
  read,
  walk,
  tables,
  section,
  addDays,
  dayDiff,
  iso,
} from './lib.mjs';

const WD = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const clean = (v) =>
  String(v ?? '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*/g, '')
    .replace(/`/g, '')
    .trim();
const weekdayOf = (d) => WD[new Date(`${d}T00:00:00Z`).getUTCDay()];

const pad2 = (v) => String(v).padStart(2, '0');

function parseRange(text) {
  const m = String(text).match(
    /(\d{1,2})\/(\d{1,2})(?:\s*[–—\-~至]\s*(\d{1,2})\/(\d{1,2}))?/,
  );
  if (!m) return null;
  const y = 2026;
  const a = `${y}-${pad2(m[1])}-${pad2(m[2])}`;
  const b = m[3] ? `${y}-${pad2(m[3])}-${pad2(m[4])}` : a;
  return { start: a, end: b };
}

/* ---------------------------------- plan --------------------------------- */

function parsePlan() {
  const md = read(path.join(CORPUS, 'progress', '助教工作流.md')) || '';
  const all = tables(md);

  const scheduleT = all.find((t) => t.header[0] === '阶段' && t.header.includes('日期'));
  const stepsT = all.find((t) => t.header[0] === '步');
  const assetsT = all.find((t) => t.header[0] === '资产');

  const phases = (scheduleT?.rows || []).map((r, i) => {
    const [rawName, rangeText, content, output] = r;
    const m = rawName.match(/^(\d+)\s*(.*)$/);
    const range = parseRange(rangeText) || { start: START_DATE, end: START_DATE };
    const name = m ? m[2] : rawName;
    return {
      key: m ? m[1] : name.includes('缓冲') ? 'buffer' : String(i),
      name,
      range: rangeText.replace(/（[^）]*天）/g, '').replace('✅', '').trim(),
      start: range.start,
      end: range.end,
      content,
      output,
      buffer: name.includes('缓冲'),
      days: Math.max(1, dayDiff(range.start, range.end) + 1),
    };
  });

  const steps = (stepsT?.rows || []).map((r) => ({
    step: clean(r[0]),
    who: clean(r[1]),
    what: clean(r[2]),
    time: clean(r[3]),
  }));
  const assets = (assetsT?.rows || []).map((r) => ({
    name: clean(r[0]),
    role: clean(r[1]),
    when: clean(r[2]),
  }));

  const shift = CONFIG.startDate ? dayDiff(phases[0].start, CONFIG.startDate) : 0;
  if (shift !== 0) {
    for (const p of phases) {
      p.start = addDays(p.start, shift);
      p.end = addDays(p.end, shift);
      const short = (d) => d.slice(5).replace('-', '/');
      p.range = p.start === p.end ? short(p.start) : `${short(p.start)}–${short(p.end)}`;
    }
  }

  const trainingPhases = phases.filter((p) => !p.buffer);
  const start = trainingPhases[0]?.start || START_DATE;
  const end = trainingPhases[trainingPhases.length - 1]?.end || START_DATE;
  const total = Math.max(1, dayDiff(start, end) + 1);

  const days = [];
  for (let i = 0; i < total; i += 1) {
    const date = addDays(start, i);
    const phase = trainingPhases.find((p) => date >= p.start && date <= p.end) || trainingPhases[0];
    days.push({
      n: i + 1,
      date,
      weekday: weekdayOf(date),
      phaseKey: phase?.key ?? '0',
      phaseName: phase?.name ?? '',
      content: phase?.content ?? '',
      output: phase?.output ?? '',
    });
  }

  const principle = (md.match(/>\s*原则：([^\n]+)/) || [])[1] || '';
  const buffer = phases.find((p) => p.buffer) || null;
  const target = `${total} 天冲刺（${start.replace(/-/g, '/')} → ${end.replace(/-/g, '/')}）${
    buffer ? `，之后 ${buffer.days} 天缓冲到考前` : ''
  }，每天 45 分钟。`;

  return { phases, steps, assets, days, target, principle, totalDays: total, start, end, buffer };
}

/* --------------------------------- errors -------------------------------- */

function parseErrors() {
  const md = read(path.join(CORPUS, 'progress', '错误档案.md')) || '';
  const all = tables(md);
  const countsT = all.find((t) => t.header.includes('类别') && t.header.includes('累计'));
  const logT = all.find((t) => t.header.includes('日期') && t.header.includes('定档'));
  const recT = all.find((t) => t.header.includes('首次'));

  const categories = (countsT?.rows || []).map((r) => ({
    name: clean(r[0]),
    meaning: clean(r[1]),
    count: Number(r[2]) || 0,
  }));

  const entries = (logT?.rows || []).map((r) => ({
    date: clean(r[0]),
    title: clean(r[1]),
    type: clean(r[2]),
    band: clean(r[3]),
    score: clean(r[4]),
    errors: clean(r[5]),
    next: clean(r[6]),
  }));

  const recurrences = (recT?.rows || []).map((r) => ({
    error: clean(r[0]),
    first: clean(r[1]),
    again: clean(r[2]),
    note: clean(r[3]),
  }));

  const total = categories.reduce((s, c) => s + c.count, 0);
  const top = [...categories].sort((a, b) => b.count - a.count).slice(0, 3);
  return { categories, entries, recurrences, total, top };
}

/* ------------------------------- submissions ----------------------------- */

function parseSubmission(file) {
  const md = read(file);
  if (!md) return null;
  const base = path.basename(file, '.md');
  const title = (md.match(/^#\s+(.+)$/m) || [])[1] || base;
  const date = (md.match(/-\s*日期：\s*([\d-]+)/) || [])[1] || '';
  const timeLimit = (md.match(/-\s*限时：\s*(.+)/) || [])[1] || '';
  // "词数：**214** → 定稿 **194**" means the final version is 194; take the
  // last bolded number on that line so the card matches the latest score
  const wordsLine = (md.match(/^-\s*(?:原文)?词数：(.+)$/m) || [])[1] || '';
  const wordNums = [...wordsLine.matchAll(/\*\*(\d+)\s*词?\*\*/g)].map((m) => Number(m[1]));
  const words = wordNums.length ? wordNums[wordNums.length - 1] : 0;
  const scoreLine = (md.match(/^-\s*参考分数：(.+)$/m) || [])[1] || '';
  const scoreMatches = [...scoreLine.matchAll(/(\d+(?:\.\d+)?)\s*\/\s*(\d+)/g)];
  const lastScore = scoreMatches[scoreMatches.length - 1];
  const score = lastScore ? Number(lastScore[1]) : null;
  const outOf = lastScore ? Number(lastScore[2]) : null;
  const scoreText = lastScore ? `${score} / ${outOf}` : '';
  const bandMatch = scoreLine.match(/(第[一二三四五]档[^*，,。\n]*)/);
  const band = bandMatch ? bandMatch[1].trim() : '';
  const essay = section(md, '原文')
    .split('\n')
    .map((l) => l.replace(/^>\s?/, '').trimEnd())
    .filter((l) => l.trim() && l !== '')
    .join('\n\n');
  const errorT = tables(section(md, '错误分类计数'))[0];
  const errorTable = (errorT?.rows || []).map((r) => ({ type: r[0], count: r[1], where: r[2] }));
  const keep = section(md, '保留下来的好东西')
    .split('\n')
    .filter((l) => l.startsWith('- '))
    .map((l) => l.slice(2).trim());
  const next = section(md, '下一步')
    .split('\n')
    .filter((l) => /^\d+\./.test(l))
    .map((l) => l.replace(/^\d+\.\s*/, '').trim());

  return {
    id: base,
    title,
    date,
    timeLimit,
    words,
    scoreText,
    score,
    outOf,
    band,
    essay,
    errorTable,
    keep,
    next,
    file: path.relative(WORKSPACE, file),
  };
}

function parseSubmissions() {
  const dir = path.join(CORPUS, 'submissions');
  const files = walk(dir, '.md').filter((f) => !/README\.md$/i.test(f));
  return files.map(parseSubmission).filter(Boolean).sort((a, b) => (a.date < b.date ? 1 : -1));
}

/* --------------------------------- corpus -------------------------------- */

function parseLatestGrade(messages) {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i];
    if (m.role !== 'assistant') continue;
    const text = String(m.text);
    for (const seg of text.matchAll(/\*\*([^*]+)\*\*/g)) {
      const body = seg[1];
      const hit = body.match(/(\d+(?:\.\d+)?)\s*\/\s*(\d+)/);
      if (!hit) continue;
      const rest = body.slice(hit.index + hit[0].length);
      const band =
        (rest.match(/([一二三四五]档[^，,。\n]*)/) || [])[1] ||
        (text.slice(0, 240).match(/([一二三四五]档[^，,。\n]*)/) || [])[1] ||
        '';
      const words = Number((text.match(/(\d+)\s*词/) || [])[1] || 0) || null;
      return {
        id: m.id,
        time: m.time,
        score: Number(hit[1]),
        outOf: Number(hit[2]),
        band,
        words,
      };
    }
  }
  return null;
}

function parseCurrentTask(messages) {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i];
    if (m.role !== 'assistant') continue;
    const hit = String(m.text).match(/题目\/(\d{4})-(eng\d?)\/([AB])\.png/);
    if (hit) {
      return { id: `${hit[1]}-${hit[2]}-${hit[3]}`, year: Number(hit[1]), paper: hit[2], part: hit[3] };
    }
  }
  return null;
}

function parseProgress() {
  try {
    return JSON.parse(read(path.join(APP_ROOT, 'data', 'progress.json')) || '{}');
  } catch {
    return {};
  }
}

function parseQueue() {
  try {
    return JSON.parse(read(path.join(APP_ROOT, 'data', 'queue.json')) || '[]');
  } catch {
    return [];
  }
}

function parseCorpus() {
  const md = read(path.join(CORPUS, 'corpus', '个人语料库.md')) || '';
  const groups = [];
  const parts = md.split(/^##\s+/m).slice(1);
  for (const part of parts) {
    const [head, ...rest] = part.split('\n');
    const body = rest.join('\n').trim();
    const blocks = body
      .split('\n')
      .filter((l) => l.startsWith('- '))
      .map((l) => {
        const t = l.slice(2).trim();
        const m = t.match(/^\*\*(.+?)\*\*\s*[｜|]\s*(.+)$/);
        return m ? { en: m[1], note: m[2] } : { en: t, note: '' };
      });
    groups.push({
      title: head.trim(),
      blocks,
      empty: blocks.length === 0 || /^_（空）_$/.test(body),
    });
  }
  return groups;
}

/* ---------------------------------- bank --------------------------------- */

function parseBank() {
  const dir = path.join(CORPUS, '真题2005-2026');
  let items = [];
  try {
    items = JSON.parse(read(path.join(dir, '题目数据.json')) || '[]');
  } catch {
    items = [];
  }
  const paperLabel = (p) => ({ eng: '合卷', eng1: '英语一', eng2: '英语二' }[p] || p);
  return items.map((it, i) => {
    const image = String(it.image || '').replace(/^题目\//, '');
    const text = String(it.text || '');
    const hasTable = /\btable\b|表格/i.test(text);
    const hasChart = /chart|graph|bar\b|line graph/i.test(text);
    const hasPic = /picture|photo|cartoon|drawing|image/i.test(text);
    const modality = hasTable
      ? '表格'
      : hasChart && hasPic
        ? '图画+图表'
        : hasChart
          ? '图表'
          : hasPic
            ? '图画'
            : '文字';
    return {
      id: `${it.year}-${it.paper}-${it.part}`,
      year: it.year,
      paper: it.paper,
      paperLabel: paperLabel(it.paper),
      part: it.part,
      partLabel: it.part === 'A' ? '小作文' : '大作文',
      modality,
      page: it.page,
      text,
      image: image ? `/bank/${image}` : null,
      thumb: image ? `/thumbs/${it.year}-${it.paper}-${it.part}.jpg?v=2` : null,
      folder: `${it.year}-${it.paper}`,
      index: i,
    };
  });
}

/* ------------------------------ training day ----------------------------- */

function parseTrainingDays() {
  const dir = path.join(CORPUS, 'progress');
  const files = walk(dir, '.md').filter((f) => /训练-第\d+天/.test(f));
  return files.map((f) => {
    const md = read(f) || '';
    const title = (md.match(/^#\s+(.+)$/m) || [])[1] || path.basename(f);
    const n = Number((title.match(/第\s*(\d+)\s*天/) || [])[1] || 0);
    const date = (title.match(/(\d{4}-\d{2}-\d{2})/) || [])[1] || '';
    const questions = [];
    const re = /^##\s+(\d+)\.\s*(.+)$/gm;
    let m;
    while ((m = re.exec(md))) {
      const rest = md.slice(m.index + m[0].length);
      const stop = rest.search(/^##\s/m);
      const body = (stop >= 0 ? rest.slice(0, stop) : rest).trim();
      const quote = body
        .split('\n')
        .filter((l) => l.startsWith('>'))
        .map((l) => l.replace(/^>\s?/, ''))
        .join(' ');
      questions.push({ n: Number(m[1]), topic: m[2].trim(), sentence: quote, raw: body });
    }
    const detail = md.split('<details>')[1]?.split('</details>')[0] || '';
    return { n, date, title, file: path.relative(WORKSPACE, f), questions, answers: detail.trim() };
  });
}

/* ---------------------------- corpus suggestions ------------------------- */

function parseBlockLine(line) {
  const t = line.replace(/^\s*[-*\d.]+\s*/, '').trim();
  const m = t.match(/^`([^`]+)`\s*[—–-]{1,2}\s*(.*)$/);
  if (m) return { en: m[1].trim(), note: m[2].trim() };
  const n = t.match(/^\*\*(.+?)\*\*\s*[—–-]{1,2}\s*(.*)$/);
  if (n) return { en: n[1].trim(), note: n[2].trim() };
  return null;
}

function corpusSuggestions(messages = [], submissions = []) {
  const blocks = [];
  const push = (b) => {
    if (!b || !b.en || b.en.length < 12) return;
    const key = b.en.toLowerCase().replace(/\s+/g, ' ').slice(0, 26);
    if (blocks.some((x) => x.en.toLowerCase().replace(/\s+/g, ' ').slice(0, 26) === key)) return;
    if (blocks.some((x) => x.en.includes(b.en) || b.en.includes(x.en))) return;
    blocks.push(b);
  };

  for (const m of messages.filter((x) => x.role === 'assistant')) {
    const sec = section(m.text, '可迁移的块');
    if (!sec) continue;
    for (const line of sec.split('\n')) push(parseBlockLine(line));
  }
  for (const s of submissions) {
    for (const line of s.keep || []) push(parseBlockLine(line));
  }
  return blocks.slice(0, 9);
}

/* ---------------------------------- state -------------------------------- */

export function buildSnapshot(messages = [], sessionStats = null, archive = null) {
  // 演示包：把“今天”锚在示例会话的最后一条消息上，示例永远停在计划第 1 天
  const today = CONFIG.demo && messages.length
    ? iso(messages[messages.length - 1].time)
    : iso(Date.now());
  const plan = parsePlan();
  const errors = parseErrors();
  const submissions = parseSubmissions();
  const corpus = parseCorpus();
  const bank = parseBank();
  const training = parseTrainingDays();
  const suggestions = corpusSuggestions(messages, submissions);
  const grades = readGrades();
  const gradeRec = grades[0] || null;
  const msgGrade = parseLatestGrade(messages);
  const msgAnnotation = extractAnnotation(messages);
  const useRecord = !!(gradeRec && (!msgGrade || (gradeRec.at || 0) >= msgGrade.time));
  const annotation = useRecord
    ? annotationFromGrade(gradeRec) || msgAnnotation
    : msgAnnotation;
  const latestGrade = useRecord
    ? {
        id: gradeRec.id,
        time: gradeRec.at,
        score: gradeRec.score,
        outOf: gradeRec.outOf || 20,
        band: gradeRec.band || '',
      }
    : msgGrade;
  const articles = [];
  for (const g of grades) {
    const ann = annotationFromGrade(g);
    articles.push({
      id: g.id,
      title: g.title || g.version || '批改',
      score: g.score ?? null,
      outOf: g.outOf ?? 20,
      band: g.band || '',
      at: g.at || 0,
      noteCount: ann ? ann.noteCount : 0,
      source: 'tutor',
      annotation: ann,
    });
  }
  if (msgAnnotation) {
    const norm = (v) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, 160);
    const dup = articles.some(
      (a) => a.annotation && norm(a.annotation.essay) === norm(msgAnnotation.essay),
    );
    if (!dup) {
      articles.push({
        id: 'session-latest',
        title: '会话里最近一份（有逐句标记）',
        score: msgAnnotation.score,
        outOf: msgAnnotation.outOf,
        band: msgAnnotation.band,
        at: msgAnnotation.time,
        noteCount: msgAnnotation.noteCount,
        source: 'session',
        annotation: msgAnnotation,
      });
    }
  }
  articles.sort((a, b) => b.at - a.at);

  const queue = parseQueue();
  const progress = parseProgress();
  const completed = new Set(
    (Array.isArray(progress.completed) ? progress.completed : []).map(Number).filter(Boolean),
  );
  const currentTask = parseCurrentTask(messages);
  const trainingFrom =
    messages.find(
      (m) => m.role === 'user' && /The left-hand picture vividly|开始训练/.test(m.text),
    )?.id ?? null;

  const examDate = CONFIG.examDate || EXAM_DATE;
  const dateDay = dayDiff(plan.start, today) + 1;
  const maxDone = completed.size ? Math.max(...completed) : 0;
  const dayNumber = Math.min(
    plan.totalDays,
    Math.max(1, completed.size ? maxDone + 1 : dateDay),
  );
  const daysLeft = Math.max(0, dayDiff(today, examDate));

  const activeDates = new Set(
    [...submissions.map((s) => s.date), ...training.map((t) => t.date)].filter(Boolean),
  );

  const days = plan.days.map((d) => ({
    ...d,
    state: completed.has(d.n) ? 'done' : d.n < dayNumber ? 'past' : d.n === dayNumber ? 'today' : 'future',
    done: completed.has(d.n),
    trained: d.n <= dayNumber && activeDates.has(d.date),
    trainingFile: training.find((t) => t.n === d.n)?.file || null,
  }));

  let streak = 0;
  for (let i = 0; i < plan.totalDays; i += 1) {
    const d = addDays(today, -i);
    if (activeDates.has(d)) streak += 1;
    else if (i > 0) break;
  }

  const scored = submissions.filter((s) => s.score != null);
  const latest = scored[0] || null;
  const current = {
    id: latest?.id || null,
    score: latestGrade?.score ?? latest?.score ?? null,
    outOf: latestGrade?.outOf ?? latest?.outOf ?? 20,
    band: latestGrade?.band || latest?.band || '',
    // 分数跟最新批改走时，不要挂旧文件的标题
    title: latestGrade ? (useRecord ? gradeRec?.version || '' : '最新批改') : latest?.title || '',
    words: latestGrade?.words ?? latest?.words ?? 0,
    essays: scored.length,
    drafts: submissions.length,
  };

  const live = {
    ...(sessionStats || {}),
    online: sessionStats ? Date.now() - sessionStats.lastActive < 1000 * 60 * 10 : false,
  };

  return {
    generatedAt: Date.now(),
    meta: {
      today,
      startDate: plan.start,
      examDate,
      totalDays: plan.totalDays,
      dayNumber,
      daysLeft,
      streak,
      weekday: weekdayOf(today),
      completedDays: completed.size,
      sessionId: path.basename(path.dirname(SESSION_FILE)),
    },
    plan: { ...plan, days },
    today: days.find((d) => d.n === dayNumber) || days[0],
    errors,
    submissions,
    corpus,
    corpusSuggestions: suggestions,
    annotation,
    articles,
    bank,
    training,
    current,
    live,
    trainingFrom,
    conversation: messages,
    queue,
    latestGrade,
    progress: { completed: [...completed].sort((a, b) => a - b), updatedAt: progress.updatedAt || 0 },
    currentTask,
    archive,
  };
}
