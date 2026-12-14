import { motion } from 'framer-motion';
import { Icon } from '../components/Icons';
import { Chip, DayDial, SectionHead, Stat } from '../components/bits';
import type { Snapshot, ViewId } from '../lib/types';
import { clock, relativeTime } from '../lib/format';
import { stripMd } from '../lib/markdown';

const PHASE_COPY: Record<string, { title: string }> = {
  '0': { title: '先摸清底子，再谈方法' },
  '1': { title: '把骨架立起来' },
  '2': { title: '让中段有话说' },
  '3': { title: '小作文，一天一篇' },
  '4': { title: '限时，才是考场' },
  '5': { title: '只默写自己的东西' },
};

const SELF_CHECK = [
  ['number / amount / quantity', '后面接 of + 单数动词了吗？'],
  ['形容词位置的 -ed 词', '前面是副词吗？newly built / widely used'],
  ['trend of / rising trend', '出现了就改成 a steady rise in'],
  ['每个 -ing 短语', '这个动作是谁做的？逻辑主语对吗？'],
];

const ease = [0.16, 1, 0.3, 1] as const;

function dow(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function Today({
  snap,
  go,
  onChanged,
}: {
  snap: Snapshot;
  go: (v: ViewId) => void;
  onChanged: () => void;
}) {
  const { meta, plan, errors, live, conversation, current } = snap;
  const day = snap.today;
  const phase = plan.phases.find((p) => p.key === day.phaseKey);
  const copy = PHASE_COPY[day.phaseKey] || { title: day.content };
  const training = snap.training.find((t) => t.n === meta.dayNumber) || snap.training[0];
  const taskQ = snap.currentTask
    ? snap.bank.find((q) => q.id === snap.currentTask!.id) || null
    : null;
  const lastAssistant = [...conversation].reverse().find((m) => m.role === 'assistant');
  const trainedDays = plan.days.filter((d) => d.trained).length;

  const monOffset = (dow(meta.today) + 6) % 7;
  const todayIdx = Math.max(0, plan.days.findIndex((d) => d.date === meta.today));
  const weekStart = Math.max(0, Math.min(todayIdx - monOffset, plan.days.length - 7));
  const week = plan.days.slice(weekStart, weekStart + 7);

  return (
    <div className="view">
      <motion.section
        className="hero card"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease }}
      >
        <div className="hero-wash" aria-hidden />

        <div className="hero-left">
          <div className="eyebrow">
            DAY {String(day.n).padStart(2, '0')} · {phase?.name ?? day.phaseName}阶段
          </div>
          <h1 className="display">{copy.title}</h1>
          <p className="lede">
            {day.content}。今天的产出：{day.output || '完成当天训练'}。
          </p>

          <div className="hero-chips">
            <Chip tone="amber">
              <Icon name="clock" size={13} /> 45 分钟
            </Chip>
            {taskQ ? (
              <>
                <Chip>
                  {taskQ.partLabel} · {taskQ.modality}
                </Chip>
                <Chip>{taskQ.part === 'B' ? '160–200 词' : '约 100 词'}</Chip>
              </>
            ) : (
              <>
                <Chip>5 道病句</Chip>
                <Chip>不查词</Chip>
              </>
            )}
            <Chip tone="ghost">阶段 {phase?.range ?? ''}</Chip>
          </div>

          <div className="hero-actions">
            <button className="btn btn-primary" onClick={() => go('write')}>
              开始今日训练
              <Icon name="arrow" size={17} />
            </button>
            <button className="btn btn-ghost" onClick={() => go('review')}>
              回看上次批改
            </button>
            <button
              className="btn btn-ghost"
              onClick={async () => {
                await fetch(day.done ? '/api/progress/uncomplete' : '/api/progress/complete', {
                  method: 'POST',
                  headers: { 'content-type': 'application/json' },
                  body: JSON.stringify({ day: day.n }),
                });
                onChanged();
              }}
            >
              <Icon name={day.done ? 'refresh' : 'check'} size={16} />
              {day.done
                ? `撤销第 ${day.n} 天`
                : `完成今日 · 进入第 ${Math.min(day.n + 1, plan.days.length)} 天`}
            </button>
          </div>
        </div>

        <div className="hero-right">
          <DayDial total={plan.days.length} current={day.n} trained={trainedDays} />
        </div>
      </motion.section>

      <motion.div
        className="stat-row"
        initial="hidden"
        animate="show"
        variants={{ show: { transition: { staggerChildren: 0.07, delayChildren: 0.12 } } }}
      >
        {[
          {
            label: '已训练',
            value: (
              <>
                {trainedDays}
                <small>天</small>
              </>
            ),
            hint: `总计划 ${plan.days.length} 天`,
            icon: 'flame' as const,
          },
          {
            label: '已完成作文',
            value: (
              <>
                {current.essays}
                <small>篇</small>
              </>
            ),
            hint: `草稿 ${current.drafts} 份 · 目标 20+`,
            icon: 'pen' as const,
          },
          {
            label: '当前档位',
            value: (
              <>
                {current.score ?? '—'}
                <small>/{current.outOf}</small>
              </>
            ),
            hint: current.band || '待定档',
            icon: 'spark' as const,
          },
          {
            label: '错误累计',
            value: (
              <>
                {errors.total}
                <small>次</small>
              </>
            ),
            hint: errors.total ? `最高：${errors.top[0]?.name ?? '—'}` : '还没有记录',
            icon: 'bars' as const,
          },
        ].map((s) => (
          <motion.div
            key={s.label}
            className="card stat-card"
            variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }}
            transition={{ duration: 0.5, ease }}
          >
            <Stat label={s.label} value={s.value} hint={s.hint} icon={s.icon} />
          </motion.div>
        ))}
      </motion.div>

      <div className="today-cols">
        <div className="today-col">
          <motion.section
            className="card pad"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease, delay: 0.1 }}
          >
            <SectionHead
              eyebrow={taskQ ? 'CURRENT TASK' : "TODAY'S DRILL"}
              title={
                taskQ
                  ? `当前任务 · ${taskQ.year} ${taskQ.paperLabel} · ${taskQ.partLabel}`
                  : '今日训练 · 五道病句'
              }
              sub={
                taskQ
                  ? '从会话里的任务卡识别；细节以助教原话为准。'
                  : '每题：改对 + 一句话说明你改了什么、为什么。'
              }
              right={<Chip tone="amber">{taskQ ? (taskQ.part === 'B' ? '160–200 词' : '约 100 词') : '15 分钟'}</Chip>}
            />

            {taskQ ? (
              <div className="task-current">
                {taskQ.thumb && <img src={taskQ.thumb} alt={`${taskQ.year} 题图`} />}
                <div className="task-current-body">
                  <div className="task-line">
                    <span>题型</span>
                    <b>
                      {taskQ.partLabel} · {taskQ.modality}
                    </b>
                  </div>
                  <div className="task-line">
                    <span>考场</span>
                    <b>{taskQ.part === 'B' ? '25 分钟 · 三段' : '15 分钟 · 三段'}</b>
                  </div>
                  <div className="task-line">
                    <span>字数</span>
                    <b>{taskQ.part === 'B' ? '160–200 词' : '约 100 词'}</b>
                  </div>
                  <p className="muted sm">题图与题干在写作页左侧，可直接开写。</p>
                </div>
              </div>
            ) : (
            <ol className="drill-list">
              {(training?.questions ?? []).map((q) => (
                <li key={q.n} className="drill-item">
                  <span className="drill-n">{String(q.n).padStart(2, '0')}</span>
                  <div className="drill-body">
                    <div className="drill-topic">{q.topic}</div>
                    <p className="drill-sentence">{q.sentence}</p>
                  </div>
                  <Icon name="arrow" size={16} className="drill-go" />
                </li>
              ))}
              {!training?.questions.length && (
                <li className="drill-item">
                  <span className="drill-n">01</span>
                  <div className="drill-body">
                    <div className="drill-topic">今日任务尚未生成</div>
                    <p className="drill-sentence">助教会按你的错误档案出 5 道病句。</p>
                  </div>
                </li>
              )}
            </ol>
            )}

            <button className="btn btn-soft wide" onClick={() => go('write')}>
              进入写作工作台
              <Icon name="arrow" size={16} />
            </button>
          </motion.section>

          <motion.section
            className="card pad"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease, delay: 0.2 }}
          >
            <SectionHead
              eyebrow="ERROR RADAR"
              title="错得最多的三类"
              sub={`累计 ${errors.total} 次，按类计一次。`}
              right={
                <button className="link" onClick={() => go('errors')}>
                  全部档案 <Icon name="arrow" size={14} />
                </button>
              }
            />
            <div className="bars">
              {errors.top.map((c) => (
                <div className="bar-row" key={c.name}>
                  <div className="bar-head">
                    <span>{c.name}</span>
                    <b>{c.count}</b>
                  </div>
                  <div className="bar">
                    <motion.span
                      className="bar-fill"
                      initial={{ width: 0 }}
                      animate={{ width: `${(c.count / (errors.top[0]?.count || 1)) * 100}%` }}
                      transition={{ duration: 0.9, ease, delay: 0.3 }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </motion.section>
        </div>

        <div className="today-col">
          <motion.section
            className="card pad"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease, delay: 0.16 }}
          >
            <SectionHead
              eyebrow="CHECK BEFORE YOU SEND"
              title="动笔前扫这四行"
              sub="来自 11-06 批改，20 秒过一遍。"
            />
            <div className="check-list">
              {SELF_CHECK.map(([a, b], i) => (
                <div className="check-item" key={a}>
                  <span className="check-i">{i + 1}</span>
                  <div>
                    <code className="check-code">{a}</code>
                    <p className="check-text">{b}</p>
                  </div>
                </div>
              ))}
            </div>
          </motion.section>

          <motion.section
            className="card pad week-card"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease, delay: 0.22 }}
          >
            <SectionHead
              eyebrow="THIS WEEK"
              title="本周节奏"
              sub={`第 ${Math.floor((todayIdx + monOffset) / 7) + 1} 周 · 目标 5 道病句 + 1 篇整文`}
            />
            <div className="week-row">
              {week.map((d) => (
                <div
                  key={d.n}
                  className={`week-day state-${d.state} ${d.trained ? 'is-trained' : ''}`}
                >
                  <span className="wd-label">{d.weekday.replace('周', '')}</span>
                  <span className="wd-num">{String(d.n).padStart(2, '0')}</span>
                  <span className="wd-dot" />
                </div>
              ))}
            </div>
          </motion.section>

          <motion.section
            className="card pad live-card"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease, delay: 0.28 }}
          >
            <SectionHead
              eyebrow="TUTOR FEED"
              title="助教刚刚说"
              right={
                <span className={`live-tag ${live.online ? 'is-on' : ''}`}>
                  <span className="live-core" /> {live.online ? '进行中' : '已归档'}
                </span>
              }
            />
            {lastAssistant ? (
              <button className="feed" onClick={() => go('review')}>
                <div className="feed-top">
                  <span className="avatar sm">助</span>
                  <span className="feed-time">
                    {relativeTime(lastAssistant.time)} · {clock(lastAssistant.time)}
                  </span>
                </div>
                <p className="feed-text">{stripMd(lastAssistant.text).slice(0, 150)}…</p>
                <span className="feed-cta">
                  打开对话 <Icon name="arrow" size={14} />
                </span>
              </button>
            ) : (
              <p className="muted">还没有对话记录。</p>
            )}
            <div className="feed-stats">
              <span>
                共 <b>{live.count}</b> 条
              </span>
              <span>
                你 <b>{live.userCount}</b> · 助教 <b>{live.assistantCount}</b>
              </span>
            </div>
          </motion.section>
        </div>
      </div>
    </div>
  );
}
