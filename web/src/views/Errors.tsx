import { motion } from 'framer-motion';
import { Icon } from '../components/Icons';
import { Chip, SectionHead } from '../components/bits';
import type { Snapshot } from '../lib/types';

const ease = [0.16, 1, 0.3, 1] as const;

export function Errors({ snap }: { snap: Snapshot }) {
  const { errors, meta } = snap;
  const sorted = [...errors.categories].sort((a, b) => b.count - a.count);
  const max = sorted[0]?.count || 1;

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <div className="eyebrow">ERROR LEDGER</div>
          <h1 className="display sm">错误档案</h1>
          <p className="lede">
            每篇文章批改后，把错误按类计一次。目的不是知道「我有很多错」，而是找出「反复犯的那一个」。
          </p>
        </div>
        <div className="head-stats">
          <div className="mini-stat">
            <b>{errors.total}</b>
            <span>累计错误</span>
          </div>
          <div className="mini-stat">
            <b>{errors.entries.length}</b>
            <span>已批改</span>
          </div>
          <div className="mini-stat">
            <b>{errors.recurrences.length}</b>
            <span>复发项</span>
          </div>
        </div>
      </div>

      <div className="err-layout">
        <section className="card pad">
          <SectionHead
            eyebrow="BY CATEGORY"
            title="八类错误分布"
            sub="条形长度按累计次数，数字是硬计数，不按错误数量机械扣分。"
            right={<Chip tone="amber">共 {errors.total} 次</Chip>}
          />
          <div className="err-bars">
            {sorted.map((c, i) => (
              <motion.div
                className="err-bar"
                key={c.name}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.45, delay: i * 0.04, ease }}
              >
                <div className="err-bar-top">
                  <div>
                    <span className="err-name">{c.name}</span>
                    <span className="err-meaning">{c.meaning}</span>
                  </div>
                  <b className="err-count">{c.count}</b>
                </div>
                <div className="err-track">
                  <motion.span
                    className={`err-fill ${i < 3 ? 'is-hot' : ''}`}
                    initial={{ width: 0 }}
                    animate={{ width: `${(c.count / max) * 100}%` }}
                    transition={{ duration: 1, delay: 0.1 + i * 0.05, ease }}
                  />
                </div>
              </motion.div>
            ))}
          </div>
        </section>

        <section className="card pad">
          <SectionHead
            eyebrow="RELAPSE"
            title="复发记录"
            sub="已讲过仍然再犯的，才是真正要盯的。"
          />
          <div className="rec-list">
            {errors.recurrences.map((r) => (
              <div className="rec" key={r.error}>
                <div className="rec-head">
                  <span className="rec-badge">复发</span>
                  <span className="rec-first">首次 {r.first}</span>
                </div>
                <div className="rec-err">{r.error}</div>
                <div className="rec-again">↳ {r.again}</div>
                <p className="rec-note">{r.note}</p>
              </div>
            ))}
            {!errors.recurrences.length && <p className="muted">还没有复发记录。</p>}
          </div>

          <div className="note soft">
            <Icon name="spark" size={15} />
            动笔前扫四行：number 后接单数动词 · 形容词位置用副词 · 不写 trend of · 每个 -ing 找主语。
          </div>
        </section>
      </div>

      <section className="card pad">
        <SectionHead
          eyebrow="LOG"
          title="逐篇记录"
          sub={`从 ${meta.startDate} 起，每篇一行。`}
        />
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>日期</th>
                <th>题目</th>
                <th>类型</th>
                <th>定档</th>
                <th>分数</th>
                <th>主要错误</th>
                <th>下次重点</th>
              </tr>
            </thead>
            <tbody>
              {errors.entries.map((e, i) => (
                <tr key={i}>
                  <td className="mono">{e.date}</td>
                  <td>{e.title}</td>
                  <td>{e.type}</td>
                  <td>
                    <Chip tone={e.band.includes('三') ? 'amber' : 'neutral'}>{e.band}</Chip>
                  </td>
                  <td className="mono">{e.score}</td>
                  <td className="muted">{e.errors}</td>
                  <td>{e.next}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
