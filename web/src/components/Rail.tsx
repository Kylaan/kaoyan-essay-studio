import { Icon, type IconName } from './Icons';
import type { ViewId } from '../lib/types';

const items: { id: ViewId; label: string; icon: IconName }[] = [
  { id: 'today', label: '今日', icon: 'sun' },
  { id: 'plan', label: '计划', icon: 'route' },
  { id: 'write', label: '写作', icon: 'pen' },
  { id: 'review', label: '批改', icon: 'chat' },
  { id: 'errors', label: '档案', icon: 'bars' },
  { id: 'corpus', label: '语料', icon: 'layers' },
  { id: 'bank', label: '题库', icon: 'grid' },
];

export function Rail({
  view,
  onChange,
  live,
}: {
  view: ViewId;
  onChange: (v: ViewId) => void;
  live: boolean;
}) {
  return (
    <aside className="rail">
      <button className="brand" onClick={() => onChange('today')} aria-label="回到今日">
        研
      </button>

      <nav className="rail-nav">
        {items.map((it) => (
          <button
            key={it.id}
            className={`rail-item ${view === it.id ? 'is-active' : ''}`}
            onClick={() => onChange(it.id)}
            aria-current={view === it.id ? 'page' : undefined}
          >
            <span className="rail-ico">
              <Icon name={it.icon} size={20} />
            </span>
            <span className="rail-label">{it.label}</span>
          </button>
        ))}
      </nav>

      <div className="rail-foot">
        <span className={`live-mini ${live ? 'is-on' : ''}`} title={live ? '助教在线' : '暂无会话活动'} />
        <span className="rail-foot-text">{live ? 'LIVE' : 'IDLE'}</span>
      </div>
    </aside>
  );
}
