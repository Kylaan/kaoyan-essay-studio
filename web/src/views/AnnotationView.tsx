import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Annotation } from '../lib/types';
import { Chip } from '../components/bits';
import { Icon } from '../components/Icons';
import { clock, relativeTime, wordCount } from '../lib/format';

type Path = { id: number; d: string; severity: string };

const SEV_LABEL: Record<string, string> = { must: '必须改', opt: '可优化', keep: '保留' };

export function AnnotationView({
  ann,
  latest,
}: {
  ann: Annotation;
  latest?: { score: number; outOf: number; band: string; time: number } | null;
}) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const essayRef = useRef<HTMLDivElement>(null);
  const notesRef = useRef<HTMLDivElement>(null);
  const markRefs = useRef<Record<number, HTMLElement | null>>({});
  const noteRefs = useRef<Record<number, HTMLElement | null>>({});
  const [paths, setPaths] = useState<Path[]>([]);
  const [height, setHeight] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const [accepted, setAccepted] = useState<Set<number>>(new Set());

  const segments = useMemo(() => {
    const marks = [...ann.marks].sort((a, b) => a.start - b.start);
    const out: { text: string; mark?: Annotation['marks'][number] }[] = [];
    let cursor = 0;
    for (const m of marks) {
      if (m.start > cursor) out.push({ text: ann.essay.slice(cursor, m.start) });
      out.push({ text: ann.essay.slice(m.start, m.end), mark: m });
      cursor = m.end;
    }
    if (cursor < ann.essay.length) out.push({ text: ann.essay.slice(cursor) });
    return out;
  }, [ann]);

  useLayoutEffect(() => {
    const measure = () => {
      const body = bodyRef.current;
      const notes = notesRef.current;
      if (!body || !notes) return;
      const bodyRect = body.getBoundingClientRect();
      const notesLeft = notes.getBoundingClientRect().left - bodyRect.left;

      const items = ann.notes.map((n, idx) => {
        const el = markRefs.current[n.markId];
        const r = el?.getBoundingClientRect();
        return {
          idx,
          note: n,
          anchorTop: r ? r.top - bodyRect.top + r.height / 2 : 0,
          anchorRight: r ? r.right - bodyRect.left : 0,
        };
      });

      items.sort((a, b) => a.anchorTop - b.anchorTop);

      let cursor = 0;
      const next: Path[] = [];
      for (const it of items) {
        const el = noteRefs.current[it.idx];
        const h = el?.offsetHeight || 96;
        const top = Math.max(it.anchorTop - 22, cursor);
        cursor = top + h + 10;
        if (el) el.style.top = `${top}px`;

        // the svg lives inside the notes column, so x is relative to it
        const x1 = -16;
        const y1 = top + 24;
        const x2 = it.anchorRight - notesLeft + 8;
        const y2 = it.anchorTop;
        const dx = Math.max(28, Math.abs(x1 - x2) * 0.45);
        next.push({
          id: it.idx,
          severity: it.note.severity,
          d: `M ${x1} ${y1} C ${x1 - dx} ${y1}, ${x2 + dx} ${y2}, ${x2} ${y2}`,
        });
      }
      setHeight(cursor);
      setPaths(next);
    };

    measure();
    const ro = new ResizeObserver(measure);
    if (essayRef.current) ro.observe(essayRef.current);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [ann, accepted]);

  const markNum = new Map<number, number>();
  ann.notes.forEach((n, i) => {
    if (!markNum.has(n.markId)) markNum.set(n.markId, i + 1);
  });

  const resolvedMarks = new Set(
    ann.notes.filter((_, i) => accepted.has(i)).map((n) => n.markId),
  );

  const toggleAccept = (idx: number) => {
    setAccepted((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  return (
    <div className="annot">
      <div className="card annot-head">
        <div className="annot-score">
          <span className="score-num">{ann.score ?? '—'}</span>
          <span className="score-of">/ {ann.outOf}</span>
        </div>
        <div className="annot-meta">
          <div className="annot-band">{ann.band || '批改'}</div>
          <div className="annot-sub">
            {wordCount(ann.essay)} 词 · {ann.noteCount} 条批注 ·{' '}
            {ann.source === 'tutor'
              ? `来源：助教接口 ${clock(ann.time)}（${relativeTime(ann.time)}）`
              : `来源：DSH 会话 ${clock(ann.time)}（${relativeTime(ann.time)}）`}
          </div>
        </div>
        <div className="annot-legend">
          <span className="lg lg-must">必须改</span>
          <span className="lg lg-opt">可优化</span>
          <span className="lg lg-keep">保留</span>
        </div>
      </div>

      {latest && latest.time > ann.time + 60000 && latest.score !== ann.score && (
        <div className="annot-latest">
          最新一次批改：<b>{latest.score} / {latest.outOf}</b>
          {latest.band ? ` · ${latest.band}` : ''}（{clock(latest.time)}）。
          那一版没有逐句标记，本页展示的是有标记的 {ann.score} / {ann.outOf} 版本。
        </div>
      )}

      <div className="annot-body" ref={bodyRef}>
        <div className="annot-essay" ref={essayRef}>
          {segments.map((s, i) =>
            s.mark ? (
              <mark
                key={i}
                ref={(el) => {
                  markRefs.current[s.mark!.id] = el;
                }}
                className={`am am-${s.mark.severity} ${
                  active === s.mark.id ? 'is-active' : ''
                } ${resolvedMarks.has(s.mark.id) ? 'is-resolved' : ''}`}
                onMouseEnter={() => setActive(s.mark!.id)}
                onMouseLeave={() => setActive(null)}
              >
                {s.text}
                <sup className="am-sup">{String(markNum.get(s.mark.id) ?? '').padStart(2, '0')}</sup>
              </mark>
            ) : (
              <span key={i}>{s.text}</span>
            ),
          )}
        </div>

        <aside className="annot-notes" ref={notesRef} style={{ minHeight: height }}>
          <svg className="annot-links" aria-hidden>
            <defs>
              {['must', 'opt', 'keep'].map((sev) => (
                <marker
                  key={sev}
                  id={`arrow-${sev}`}
                  viewBox="0 0 10 10"
                  refX="7"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 10 5 L 0 10 z" className={`arrow-${sev}`} />
                </marker>
              ))}
            </defs>
            {paths.map((p) => (
              <path
                key={p.id}
                d={p.d}
                className={`link link-${p.severity} ${
                  active === ann.notes[p.id]?.markId ? 'is-active' : ''
                }`}
                markerEnd={`url(#arrow-${p.severity})`}
              />
            ))}
          </svg>

          {ann.notes.map((n, idx) => {
            const done = accepted.has(idx);
            return (
              <div
                key={idx}
                ref={(el) => {
                  noteRefs.current[idx] = el;
                }}
                className={`note-card sev-${n.severity} ${
                  active === n.markId ? 'is-active' : ''
                } ${done ? 'is-done' : ''}`}
                onMouseEnter={() => setActive(n.markId)}
                onMouseLeave={() => setActive(null)}
              >
                <div className="note-top">
                  <span className="note-num">{String(idx + 1).padStart(2, '0')}</span>
                  <span className={`note-tag tag-${n.severity}`}>{SEV_LABEL[n.severity] || '批注'}</span>
                  <span className="note-quote">{n.quote}</span>
                </div>
                <p className="note-body">{n.note}</p>
                <div className="note-foot">
                  {n.suggestion ? (
                    <span className="note-fix">
                      <span className="fix-label">改为</span>
                      {n.suggestion}
                    </span>
                  ) : (
                    <span className="note-fix muted">无替换词</span>
                  )}
                  <button className={`note-accept ${done ? 'is-done' : ''}`} onClick={() => toggleAccept(idx)}>
                    {done ? <Icon name="check" size={12} /> : null}
                    {done ? '已接受' : '接受'}
                  </button>
                </div>
              </div>
            );
          })}
        </aside>
      </div>

      <div className="annot-foot">
        批注来自助教在 DSH 主会话里的回复；「接受」只在本页预览，不改写原文。
      </div>
    </div>
  );
}
