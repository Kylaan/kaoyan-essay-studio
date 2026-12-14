import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Icon } from '../components/Icons';
import { Chip, Empty, SectionHead } from '../components/bits';
import type { Snapshot } from '../lib/types';

const ease = [0.16, 1, 0.3, 1] as const;

const HINTS: Record<string, string> = {
  首段: '画面 → 图表 → 收口，任一句都值得复用。',
  中段: '原因、影响、措施，一句承担一个功能。',
  尾段: '判断句比套话值钱，收口句尤其。',
  小作文: '目的句、细节句、收尾句，各攒两句。',
};

export function Corpus({ snap }: { snap: Snapshot }) {
  const { corpus, corpusSuggestions } = snap;
  const [toast, setToast] = useState<string | null>(null);
  const total = corpus.reduce((s, g) => s + g.blocks.length, 0);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <div className="eyebrow">PERSONAL PHRASE BANK</div>
          <h1 className="display sm">个人语料库</h1>
          <p className="lede">
            只收你自己写对、并且在别的题目里还能再用的句子块。考前默写的就这一份，不收模板原文。
          </p>
        </div>
        <div className="head-stats">
          <div className="mini-stat">
            <b>{total}</b>
            <span>已收语料</span>
          </div>
          <div className="mini-stat">
            <b>{corpusSuggestions.length}</b>
            <span>候补块</span>
          </div>
        </div>
      </div>

      <div className="corpus-grid">
        {corpus.map((g, i) => (
          <motion.section
            className="card pad corpus-group"
            key={g.title}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease, delay: i * 0.05 }}
          >
            <div className="corpus-head">
              <h3>{g.title}</h3>
              <span className="corpus-count">{g.blocks.length}</span>
            </div>
            {g.empty ? (
              <Empty
                icon="layers"
                title="还没有第一块"
                body={
                  Object.entries(HINTS).find(([k]) => g.title.startsWith(k))?.[1] ||
                  '等一篇批改里出现你能复用的句子，就收到这里。'
                }
              />
            ) : (
              <div className="flip-grid">
                {g.blocks.map((b) => (
                  <div className="flip" key={b.en}>
                    <div className="flip-inner">
                      <div className="flip-face">
                        <p className="flip-en">{b.en}</p>
                      </div>
                      <div className="flip-back">
                        <p>{b.note || '—'}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </motion.section>
        ))}
      </div>

      <SectionHead
        eyebrow="FROM YOUR GRADING"
        title="候补语料"
        sub="从批改里抽出的可复用块，等你确认后收进语料库。"
        right={<Chip tone="amber">只读原型</Chip>}
      />

      <div className="suggest-grid">
        {corpusSuggestions.map((b, i) => (
          <motion.div
            className="card suggest"
            key={b.en}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: Math.min(i, 9) * 0.04, ease }}
          >
            <div className="suggest-en">{b.en}</div>
            <p className="suggest-note">{b.note || '待归类'}</p>
            <button className="suggest-add" onClick={() => setToast('原型阶段只读：写回将在下一版开放')}>
              <Icon name="check" size={14} /> 收入语料库
            </button>
          </motion.div>
        ))}
        {!corpusSuggestions.length && (
          <div className="card pad">
            <Empty icon="spark" title="暂无候补" body="完成一篇批改后，助教会自动抽出可迁移的句子。" />
          </div>
        )}
      </div>

      <div className="note soft">
        <Icon name="book" size={15} />
        规则：句子 → 什么时候用 → 出自哪篇。三条缺一条，就不收。
      </div>

      {toast && (
        <motion.div className="toast" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
          {toast}
        </motion.div>
      )}
    </div>
  );
}
