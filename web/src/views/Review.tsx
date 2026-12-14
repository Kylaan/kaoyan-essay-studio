import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Icon } from '../components/Icons';
import { Chip } from '../components/bits';
import type { Message, Snapshot } from '../lib/types';
import { clock, relativeTime } from '../lib/format';
import { renderMarkdown } from '../lib/markdown';
import { AnnotationView } from './AnnotationView';

const ease = [0.16, 1, 0.3, 1] as const;
const LONG = 1100;
const shortId = (id: string) => id.replace(/^session-/, '').slice(0, 8);

function Bubble({ m, defaultOpen }: { m: Message; defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const long = m.text.length > LONG;
  const isUser = m.role === 'user';
  const essay = isUser && m.text.length > 240;

  return (
    <motion.div
      className={`msg ${isUser ? 'is-user' : 'is-tutor'}`}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease }}
    >
      {!isUser && <span className="avatar">助</span>}
      <div className="msg-main">
        <div className="msg-meta">
          <b>{isUser ? '你' : '助教'}</b>
          <span>{clock(m.time)}</span>
          {m.attachments?.length ? <span className="att">📎 {m.attachments.length}</span> : null}
          {essay && <Chip tone="amber">提交</Chip>}
        </div>
        <div className={`bubble ${essay ? 'is-essay' : ''} ${long && !open ? 'is-clipped' : ''}`}>
          {isUser ? (
            <div className="user-text">{m.text}</div>
          ) : (
            <div className="md" dangerouslySetInnerHTML={{ __html: renderMarkdown(m.text) }} />
          )}
        </div>
        {long && (
          <button className="more" onClick={() => setOpen((o) => !o)}>
            {open ? '收起' : `展开全文（${Math.round(m.text.length / 100) / 10}k 字）`}
            <Icon name="arrow" size={13} style={{ transform: open ? 'rotate(-90deg)' : 'rotate(90deg)' }} />
          </button>
        )}
      </div>
    </motion.div>
  );
}

function History({
  conversation,
  trainingFrom,
  live,
}: {
  conversation: Message[];
  trainingFrom: number | null;
  live: Snapshot['live'];
}) {
  const [filter, setFilter] = useState<'all' | 'tutor' | 'me'>('all');
  const [showAll, setShowAll] = useState(false);

  const scoped = useMemo(
    () => (showAll || !trainingFrom ? conversation : conversation.filter((m) => m.id >= trainingFrom)),
    [conversation, trainingFrom, showAll],
  );
  const hidden = conversation.length - scoped.length;

  const messages = useMemo(() => {
    const list = scoped.filter((m) =>
      filter === 'all' ? true : filter === 'tutor' ? m.role === 'assistant' : m.role === 'user',
    );
    return [...list].reverse();
  }, [scoped, filter]);

  let lastDate = '';

  return (
    <>
      <div className="history-bar">
        <div className="segmented">
          {(
            [
              ['all', '全部'],
              ['tutor', '只看批改'],
              ['me', '只看我的'],
            ] as const
          ).map(([k, label]) => (
            <button key={k} className={filter === k ? 'is-on' : ''} onClick={() => setFilter(k)}>
              {label}
            </button>
          ))}
        </div>
        <span className="history-hint">
          <Icon name="clock" size={13} /> 倒序 · 最新在上
        </span>
        {live.online && (
          <span className="live-tag is-on">
            <span className="live-core" /> 正在训练
          </span>
        )}
      </div>

      <div className="chat history-chat">
        {messages.map((m) => {
          const d = new Date(m.time).toLocaleDateString('zh-CN', {
            month: 'long',
            day: 'numeric',
            timeZone: 'Asia/Shanghai',
          });
          const showDate = d !== lastDate;
          lastDate = d;
          return (
            <div key={m.id}>
              {showDate && (
                <div className="date-sep">
                  <span>{d}</span>
                </div>
              )}
              <Bubble m={m} defaultOpen={m.text.length < 4000} />
            </div>
          );
        })}

        {!showAll && hidden > 0 && (
          <button className="more-earlier" onClick={() => setShowAll(true)}>
            更早还有 {hidden} 条资料整理对话 · 显示全部
          </button>
        )}
      </div>
    </>
  );
}

export function Review({ snap }: { snap: Snapshot }) {
  const archive = snap.archive;
  const [source, setSource] = useState<'current' | 'archive'>('current');
  const [tab, setTab] = useState<'annot' | 'history'>('annot');
  const [articleId, setArticleId] = useState('');

  const articles = useMemo(() => {
    const list = [...(snap.articles || [])];
    if (archive?.annotation) {
      list.push({
        id: `archive-${archive.id}`,
        title: `归档 · ${shortId(archive.id)}`,
        score: archive.annotation.score,
        outOf: archive.annotation.outOf,
        band: archive.annotation.band,
        at: archive.annotation.time,
        noteCount: archive.annotation.noteCount,
        source: 'archive',
        annotation: archive.annotation,
      });
    }
    return list;
  }, [snap.articles, archive]);

  const article = articles.find((a) => a.id === articleId) || articles[0] || null;
  const ann = article?.annotation ?? null;

  const isArchive = source === 'archive';
  const conversation = isArchive ? archive?.messages ?? [] : snap.conversation;
  const trainingFrom = isArchive ? archive?.trainingFrom ?? null : snap.trainingFrom;
  const live = isArchive ? archive?.stats ?? snap.live : snap.live;

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <div className="eyebrow">TUTOR TRANSCRIPT</div>
          <h1 className="display sm">批改</h1>
          <p className="lede">
            左边是你的原文，右边是助教的红笔批注；箭头指到哪一句，就改哪一句。
          </p>
        </div>
        <div className="head-actions">
          {articles.length > 0 && tab === 'annot' && (
            <select
              className="year-select source-select article-select"
              value={article?.id || ''}
              onChange={(e) => setArticleId(e.target.value)}
            >
              {articles.map((a) => (
                <option key={a.id} value={a.id}>
                  {`${a.title} · ${a.score ?? '—'}/${a.outOf} · ${new Date(a.at).toLocaleString('zh-CN', {
                    month: 'numeric',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false,
                    timeZone: 'Asia/Shanghai',
                  })}`}
                </option>
              ))}
            </select>
          )}
          <div className="segmented">
            <button className={tab === 'annot' ? 'is-on' : ''} onClick={() => setTab('annot')}>
              批注版
            </button>
            <button className={tab === 'history' ? 'is-on' : ''} onClick={() => setTab('history')}>
              对话记录
            </button>
          </div>
        </div>
      </div>

      {tab === 'history' && archive && (
        <div className="history-bar">
          <select
            className="year-select source-select"
            value={source}
            onChange={(e) => setSource(e.target.value as 'current' | 'archive')}
          >
            <option value="current">当前会话 · {shortId(snap.meta.sessionId)}</option>
            <option value="archive">归档 · {shortId(archive.id)}</option>
          </select>
        </div>
      )}

      {tab === 'annot' ? (
        ann ? (
          <AnnotationView
            ann={ann}
            latest={article?.source === 'tutor' || article?.source === 'session' ? snap.latestGrade : null}
          />
        ) : (
          <div className="card pad empty-annot">
            <div className="empty-icon">
              <Icon name="pen" size={22} />
            </div>
            <h3>还没有可看的批改</h3>
            <p className="muted">
              助教批完一篇并调用入账接口后，这里会多一篇文章；也可以直接看对话记录。
            </p>
          </div>
        )
      ) : (
        <History conversation={conversation} trainingFrom={trainingFrom} live={live} />
      )}

      <div className="review-foot muted">
        {ann && (
          <span>
            最近一次批注来自 {relativeTime(ann.time)} 的回复 · {ann.noteCount} 条
          </span>
        )}
      </div>
    </div>
  );
}
