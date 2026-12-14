import { Icon } from './Icons';
import { LiveDot } from './bits';
import type { Snapshot } from '../lib/types';

const TITLES: Record<string, string> = {
  today: '今日驾驶舱',
  plan: '训练计划',
  write: '写作工作台',
  review: '批改',
  errors: '错误档案',
  corpus: '个人语料库',
  bank: '真题库',
};

export function TopBar({
  view,
  meta,
  live,
  streak,
}: {
  view: string;
  meta: Snapshot['meta'];
  live: Snapshot['live'];
  streak: number;
}) {
  const [, month, day] = meta.today.split('-').map(Number);
  return (
    <header className="topbar">
      <div className="crumb">
        <span className="crumb-root">作文训练台</span>
        <span className="crumb-sep">/</span>
        <span className="crumb-now">{TITLES[view] ?? ''}</span>
      </div>

      <div className="top-meta">
        <span className="today-date">
          {month} 月 {day} 日 · {meta.weekday}
        </span>
        <span className="pill pill-amber">
          <Icon name="clock" size={14} />
          距考试 <b>{meta.daysLeft}</b> 天
        </span>
        <span className="pill">
          <Icon name="flame" size={14} />
          连续 <b>{streak}</b> 天
        </span>
        <span className={`pill pill-live ${live.online ? 'is-on' : ''}`}>
          <LiveDot on={live.online} />
          {live.online ? '助教在线' : '会话空闲'}
        </span>
      </div>
    </header>
  );
}
