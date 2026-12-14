import { useState } from 'react';
import { motion } from 'framer-motion';
import { Icon } from '../components/Icons';
import { Chip, SectionHead } from '../components/bits';
import { Drawer } from '../components/Drawer';
import type { PlanDay, Snapshot, ViewId } from '../lib/types';
import { shortDate } from '../lib/format';

const PHASE_TONE = ['#F59E0B', '#F97316', '#F43F5E', '#E11D48', '#0F9488', '#A16207'];
const ease = [0.16, 1, 0.3, 1] as const;

export function Plan({
  snap,
  go,
  onChanged,
}: {
  snap: Snapshot;
  go: (v: ViewId) => void;
  onChanged: () => void;
}) {
  const { plan, meta } = snap;
  const [selected, setSelected] = useState<PlanDay | null>(null);
  const done = plan.days.filter((d) => d.trained).length;
  const training = plan.phases.filter((p) => !p.buffer);
  const buffer = plan.phases.find((p) => p.buffer);

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <div className="eyebrow">THE {plan.totalDays}-DAY ARC</div>
          <h1 className="display sm">
            {plan.totalDays} 天，{training.length} 个阶段
            {buffer ? ' + 缓冲' : ''}
          </h1>
          <p className="lede">{plan.target}</p>
        </div>
        <div className="head-stats">
          <div className="mini-stat">
            <b>{done}</b>
            <span>已练天数</span>
          </div>
          <div className="mini-stat">
            <b>{plan.days.length}</b>
            <span>总天数</span>
          </div>
          <div className="mini-stat">
            <b>{meta.daysLeft}</b>
            <span>距考试</span>
          </div>
        </div>
      </div>

      <motion.section
        className="card pad plan-card"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.65, ease }}
      >
        <div className="phase-ribbon">
          {plan.phases.map((p, i) => {
            const count = p.buffer ? p.days : plan.days.filter((d) => d.phaseKey === p.key).length;
            return (
              <div
                key={p.key}
                className={`phase-seg ${snap.today.phaseKey === p.key ? 'is-now' : ''} ${
                  p.buffer ? 'is-buffer' : ''
                }`}
                style={{ flexGrow: Math.max(count, 1), ['--tone' as string]: PHASE_TONE[i % 6] }}
              >
                <span className="phase-seg-bar" />
                <span className="phase-seg-name">
                  {p.buffer ? p.name : `${p.key} · ${p.name}`}
                </span>
                <span className="phase-seg-range">{p.range}</span>
              </div>
            );
          })}
        </div>

        <div className="phase-rows">
          {plan.phases.map((p, i) => {
            const days = plan.days.filter((d) => d.phaseKey === p.key);
            return (
              <div className="phase-row" key={p.key}>
                <div className="phase-meta">
                  <span className="phase-dot" style={{ background: PHASE_TONE[i % 6] }} />
                  <div>
                    <div className="phase-name">
                      {p.buffer ? '缓冲期' : `阶段 ${p.key} · ${p.name}`}
                    </div>
                    <div className="phase-sub">
                      {p.range} · {p.buffer ? p.days : days.length} 天 · 交付：{p.output}
                    </div>
                  </div>
                </div>
                <div className="phase-days">
                  {days.length ? (
                    days.map((d) => (
                      <button
                        key={d.n}
                        className={`day-pill state-${d.state} ${d.trained ? 'is-trained' : ''} ${d.done ? 'is-done' : ''}`}
                        onClick={() => setSelected(d)}
                        aria-label={`第 ${d.n} 天 ${d.date}`}
                      >
                        <span className="dp-n">{String(d.n).padStart(2, '0')}</span>
                        <span className="dp-d">{shortDate(d.date)}</span>
                        {d.state === 'today' && <span className="dp-pulse" />}
                      </button>
                    ))
                  ) : (
                    <span className="buffer-note">
                      两天一篇维持 + 默写语料库 · 不碰新东西
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </motion.section>

      <SectionHead
        eyebrow="THE LOOP"
        title="每篇作文的六步闭环"
        sub="你只负责写和改，找资料、出题、批改、记账都是助教的活。"
      />
      <motion.div
        className="stepper"
        initial="hidden"
        animate="show"
        variants={{ show: { transition: { staggerChildren: 0.06, delayChildren: 0.1 } } }}
      >
        {plan.steps.map((s) => (
          <motion.div
            key={s.step}
            className="step"
            variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }}
            transition={{ duration: 0.5, ease }}
          >
            <div className="step-n">{s.step}</div>
            <div className="step-who">{s.who}</div>
            <p className="step-what">{s.what}</p>
            <div className="step-time">{s.time === '0' ? '即时' : s.time}</div>
          </motion.div>
        ))}
      </motion.div>

      <SectionHead
        eyebrow="MATERIALS"
        title="九本资料，各管一段"
        sub="模板书是在需要时查的，不是从头读的。"
      />
      <div className="asset-grid">
        {plan.assets.map((a) => (
          <div className="card asset" key={a.name}>
            <div className="asset-name">{a.name}</div>
            <p className="asset-role">{a.role}</p>
            <div className="asset-when">{a.when}</div>
          </div>
        ))}
      </div>

      <Drawer
        open={!!selected}
        onClose={() => setSelected(null)}
        eyebrow={selected ? `DAY ${String(selected.n).padStart(2, '0')} · ${selected.phaseName}阶段` : ''}
        title={selected ? `${selected.date} · ${selected.weekday}` : ''}
        footer={
          selected ? (
            <div className="drawer-actions">
              <button
                className="btn btn-ghost wide"
                onClick={async () => {
                  await fetch(selected.done ? '/api/progress/uncomplete' : '/api/progress/complete', {
                    method: 'POST',
                    headers: { 'content-type': 'application/json' },
                    body: JSON.stringify({ day: selected.n }),
                  });
                  setSelected(null);
                  onChanged();
                }}
              >
                <Icon name={selected.done ? 'refresh' : 'check'} size={15} />
                {selected.done ? '取消完成' : '标记这一天完成'}
              </button>
              <button className="btn btn-primary wide" onClick={() => go('write')}>
                去写这一天的题 <Icon name="arrow" size={16} />
              </button>
            </div>
          ) : null
        }
      >
        {selected && (
          <div className="drawer-stack">
            <div className="kv">
              <span>阶段任务</span>
              <b>{selected.content}</b>
            </div>
            <div className="kv">
              <span>当天产出</span>
              <b>{selected.output || '—'}</b>
            </div>
            <div className="kv">
              <span>状态</span>
              <b>
                {selected.done
                  ? '已标记完成'
                  : selected.state === 'today'
                    ? '今天'
                    : selected.state === 'past'
                      ? '已过（未标记）'
                      : '未开始'}
              </b>
            </div>
            {selected.trainingFile && (
              <div className="note">
                <Icon name="book" size={15} />
                已生成训练文件：{selected.trainingFile}
              </div>
            )}
            <div className="note soft">
              提示：这一天按「{selected.phaseName}」阶段的方法走，别提前做后面阶段的事。
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
