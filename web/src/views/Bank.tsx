import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Icon } from '../components/Icons';
import { Chip, SectionHead } from '../components/bits';
import { Drawer } from '../components/Drawer';
import type { Question, Snapshot, ViewId } from '../lib/types';

const ease = [0.16, 1, 0.3, 1] as const;

function docPreview(text: string) {
  const body = String(text)
    .replace(/^Part A\s*\n?/i, '')
    .replace(/^\s*\d+\.\s*Directions:\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  return body.length > 130 ? `${body.slice(0, 130)}…` : body;
}

export function Bank({ snap, go }: { snap: Snapshot; go: (v: ViewId) => void }) {
  const [paper, setPaper] = useState<'all' | 'eng1' | 'eng2' | 'eng'>('all');
  const [part, setPart] = useState<'all' | 'A' | 'B'>('all');
  const [year, setYear] = useState<'all' | number>('all');
  const [open, setOpen] = useState<Question | null>(null);

  const items = useMemo(
    () =>
      snap.bank.filter(
        (q) =>
          (paper === 'all' || q.paper === paper) &&
          (part === 'all' || q.part === part) &&
          (year === 'all' || q.year === year),
      ),
    [snap.bank, paper, part, year],
  );
  const allYears = useMemo(
    () => [...new Set(snap.bank.map((q) => q.year))].sort((a, b) => b - a),
    [snap.bank],
  );

  const years = useMemo(() => new Set(items.map((q) => q.year)), [items]);

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <div className="eyebrow">QUESTION BANK 2005–2026</div>
          <h1 className="display sm">真题库</h1>
          <p className="lede">
            39 套试卷、78 道作文题，A/B 两题都带原始题图。唯一题库，所有练习从这里出。
          </p>
        </div>
        <div className="head-actions">
          <button
            className="btn btn-ghost sm"
            onClick={() => setOpen(items[Math.floor(Math.random() * items.length)] || snap.bank[0])}
          >
            <Icon name="refresh" size={14} /> 随机一题
          </button>
          <div className="mini-stat">
            <b>{items.length}</b>
            <span>道题</span>
          </div>
        </div>
      </div>

      <div className="filter-bar">
        <div className="filter-group">
          <span className="filter-label">卷别</span>
          {(
            [
              ['all', '全部'],
              ['eng1', '英语一'],
              ['eng2', '英语二'],
              ['eng', '合卷'],
            ] as const
          ).map(([k, l]) => (
            <button key={k} className={`fchip ${paper === k ? 'is-on' : ''}`} onClick={() => setPaper(k)}>
              {l}
            </button>
          ))}
        </div>
        <div className="filter-group">
          <span className="filter-label">题型</span>
          {(
            [
              ['all', '全部'],
              ['A', '小作文'],
              ['B', '大作文'],
            ] as const
          ).map(([k, l]) => (
            <button key={k} className={`fchip ${part === k ? 'is-on' : ''}`} onClick={() => setPart(k)}>
              {l}
            </button>
          ))}
        </div>
        <div className="filter-group">
          <span className="filter-label">年份</span>
          <select
            className="year-select"
            value={String(year)}
            onChange={(e) => setYear(e.target.value === 'all' ? 'all' : Number(e.target.value))}
          >
            <option value="all">全部年份</option>
            {allYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
        <span className="filter-count">{items.length} 道</span>
      </div>

      <div className="bank-grid">
        {items.map((q, i) => (
          <motion.button
            className="bank-card"
            key={q.id}
            onClick={() => setOpen(q)}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: Math.min(i, 12) * 0.025, ease }}
          >
            <div className={`bank-img ${q.part === 'A' ? 'is-doc' : ''}`}>
              {q.part === 'B' && (q.thumb || q.image) ? (
                <img src={q.thumb || q.image || ''} alt={`${q.year} 年题图`} loading="lazy" />
              ) : (
                <div className="bank-doc">
                  <span className="doc-kicker">Part A · 应用文</span>
                  <p>{docPreview(q.text)}</p>
                </div>
              )}
              <span className="bank-part">{q.part}</span>
            </div>
            <div className="bank-meta">
              <div className="bank-year">{q.year}</div>
              <div className="bank-sub">
                {q.paperLabel} · {q.partLabel}
              </div>
              <div className="bank-tags">
                <Chip tone="ghost">{q.modality}</Chip>
              </div>
            </div>
          </motion.button>
        ))}
      </div>

      <Drawer
        open={!!open}
        onClose={() => setOpen(null)}
        eyebrow={open ? `${open.year} · ${open.paperLabel} · Part ${open.part}` : ''}
        title={open ? `${open.partLabel} · ${open.modality}` : ''}
        footer={
          <button className="btn btn-primary wide" onClick={() => go('write')}>
            用这道题写作 <Icon name="arrow" size={16} />
          </button>
        }
      >
        {open && (
          <div className="drawer-stack">
            <div className="drawer-img">
              {open.image && <img src={open.image} alt="题图" />}
            </div>
            <div className="eyebrow">题干 · 原卷第 {open.page} 页</div>
            <pre className="qpre">{open.text}</pre>
            <div className="note soft">
              题图为原始试卷渲染，文字仅作检索辅助；图文冲突时以图为准。
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
