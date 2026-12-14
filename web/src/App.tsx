import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Rail } from './components/Rail';
import { StickyNote } from './components/StickyNote';
import { TopBar } from './components/TopBar';
import { Today } from './views/Today';
import { Plan } from './views/Plan';
import { Write } from './views/Write';
import { Review } from './views/Review';
import { Errors } from './views/Errors';
import { Corpus } from './views/Corpus';
import { Bank } from './views/Bank';
import { fetchSnapshot, useLive } from './lib/api';
import type { Message, Snapshot, ViewId } from './lib/types';
import { Icon } from './components/Icons';

const TITLES: Record<ViewId, string> = {
  today: '今日驾驶舱',
  plan: '43 天训练计划',
  write: '写作工作台',
  review: '批改对话',
  errors: '错误档案',
  corpus: '个人语料库',
  bank: '真题库',
};

const VALID = new Set<ViewId>(['today', 'plan', 'write', 'review', 'errors', 'corpus', 'bank']);

function readHash(): ViewId {
  const h = window.location.hash.replace(/^#\/?/, '') as ViewId;
  return VALID.has(h) ? h : 'today';
}

function Dedupe(list: Message[]): Message[] {
  const seen = new Set<number>();
  const out: Message[] = [];
  for (const m of list) {
    if (seen.has(m.id)) continue;
    seen.add(m.id);
    out.push(m);
  }
  return out.sort((a, b) => a.id - b.id);
}

export default function App() {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<ViewId>(readHash());
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    fetchSnapshot()
      .then(setSnap)
      .catch((e) => setError(String(e)));
  }, []);

  useEffect(() => {
    const refresh = () => {
      fetchSnapshot()
        .then(setSnap)
        .catch(() => {});
    };
    const t = setInterval(refresh, 45000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const onHash = () => setView(readHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    document.title = `${TITLES[view]} · 作文训练台`;
  }, [view]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const refresh = useCallback(() => {
    fetchSnapshot()
      .then(setSnap)
      .catch(() => {});
  }, []);

  const go = useCallback((v: ViewId) => {
    window.location.hash = `/${v}`;
    setView(v);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useLive(({ messages, stats }) => {
    setSnap((s) => {
      if (!s) return s;
      const next = { ...s };
      if (stats) next.live = { ...s.live, ...stats };
      if (messages?.length) {
        next.conversation = Dedupe([...s.conversation, ...messages]);
        next.live = {
          ...next.live,
          count: next.conversation.length,
          assistantCount: next.conversation.filter((m) => m.role === 'assistant').length,
          userCount: next.conversation.filter((m) => m.role === 'user').length,
          lastActive: Date.now(),
          online: true,
        };
      }
      return next;
    });
    if (messages?.length) {
      const role = messages[messages.length - 1].role;
      setToast(role === 'assistant' ? '助教回了新消息，点击查看' : '收到新稿，批改进行中');
    }
  });

  if (error) {
    return (
      <div className="boot">
        <div className="boot-inner">
          <div className="brand big">研</div>
          <h1>打不开训练台</h1>
          <p className="muted">{error}</p>
          <button className="btn btn-primary" onClick={() => location.reload()}>
            重试
          </button>
        </div>
      </div>
    );
  }

  if (!snap) {
    return (
      <div className="boot">
        <div className="boot-inner">
          <div className="brand big">研</div>
          <p className="boot-label">正在打开训练台</p>
          <div className="shimmer" />
          <div className="shimmer short" />
        </div>
      </div>
    );
  }

  const views: Record<ViewId, JSX.Element> = {
    today: <Today snap={snap} go={go} onChanged={refresh} />,
    plan: <Plan snap={snap} go={go} onChanged={refresh} />,
    write: <Write snap={snap} />,
    review: <Review snap={snap} />,
    errors: <Errors snap={snap} />,
    corpus: <Corpus snap={snap} />,
    bank: <Bank snap={snap} go={go} />,
  };

  return (
    <div className="shell">
      <div className="ambient" aria-hidden>
        <span className="blob b1" />
        <span className="blob b2" />
        <span className="blob b3" />
      </div>

      <Rail view={view} onChange={go} live={snap.live.online} />

      <main className="main">
        <TopBar view={view} meta={snap.meta} live={snap.live} streak={snap.meta.streak} />
        <AnimatePresence mode="wait">
          <motion.div
            key={view}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
          >
            {views[view]}
          </motion.div>
        </AnimatePresence>
      </main>

      <StickyNote />

      <AnimatePresence>
        {toast && (
          <motion.button
            className="toast live-toast"
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12 }}
            onClick={() => {
              go('review');
              setToast(null);
            }}
          >
            <span className="toast-dot" />
            {toast}
            <Icon name="arrow" size={14} />
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
