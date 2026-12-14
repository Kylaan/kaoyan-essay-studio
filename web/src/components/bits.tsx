import { motion } from 'framer-motion';
import type { ReactNode } from 'react';
import { Icon } from './Icons';

export function Chip({
  children,
  tone = 'neutral',
  className = '',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'amber' | 'coral' | 'teal' | 'ghost';
  className?: string;
}) {
  return <span className={`chip chip-${tone} ${className}`}>{children}</span>;
}

export function SectionHead({
  eyebrow,
  title,
  sub,
  right,
}: {
  eyebrow?: string;
  title: ReactNode;
  sub?: ReactNode;
  right?: ReactNode;
}) {
  return (
    <div className="section-head">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h2 className="section-title">{title}</h2>
        {sub && <p className="section-sub">{sub}</p>}
      </div>
      {right && <div className="section-right">{right}</div>}
    </div>
  );
}

export function Empty({
  icon = 'spark',
  title,
  body,
  action,
}: {
  icon?: Parameters<typeof Icon>[0]['name'];
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Icon name={icon} size={22} />
      </div>
      <div className="empty-title">{title}</div>
      <p className="empty-body">{body}</p>
      {action}
    </div>
  );
}

export function LiveDot({ on }: { on: boolean }) {
  return (
    <span className={`live ${on ? 'is-on' : ''}`}>
      <span className="live-core" />
      <span className="live-ring" />
    </span>
  );
}

export function DayDial({
  total,
  current,
  trained,
}: {
  total: number;
  current: number;
  trained: number;
}) {
  const cx = 100;
  const cy = 100;
  const step = 360 / total;
  return (
    <div className="dial">
      <svg viewBox="0 0 200 200" role="img" aria-label={`第 ${current} 天，共 ${total} 天`}>
        <circle cx={cx} cy={cy} r={94} className="dial-halo" />
        {Array.from({ length: total }).map((_, i) => {
          const idx = i + 1;
          const a = ((-90 + step * i) * Math.PI) / 180;
          const today = idx === current;
          const done = idx <= current;
          const r1 = today ? 64 : 74;
          const r2 = today ? 92 : 86;
          return (
            <line
              key={idx}
              x1={cx + Math.cos(a) * r1}
              y1={cy + Math.sin(a) * r1}
              x2={cx + Math.cos(a) * r2}
              y2={cy + Math.sin(a) * r2}
              stroke={today ? 'var(--orange)' : done ? 'var(--amber)' : 'var(--line-strong)'}
              strokeWidth={today ? 4.5 : 2.6}
              strokeLinecap="round"
              opacity={today ? 1 : done ? 0.9 : 0.45}
            />
          );
        })}
        <text x={cx} y={cy - 6} textAnchor="middle" className="dial-num">
          {String(current).padStart(2, '0')}
        </text>
        <text x={cx} y={cy + 18} textAnchor="middle" className="dial-total">
          / {total} 天
        </text>
        <text x={cx} y={cy + 40} textAnchor="middle" className="dial-label">
          已练 {trained} 天
        </text>
      </svg>
    </div>
  );
}

export function Ring({
  progress,
  size = 84,
  stroke = 6,
  children,
}: {
  progress: number;
  size?: number;
  stroke?: number;
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} className="ring-bg" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          className="ring-fg"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - Math.min(1, Math.max(0, progress))) }}
          transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
        />
      </svg>
      <div className="ring-label">{children}</div>
    </div>
  );
}

export function Stat({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: Parameters<typeof Icon>[0]['name'];
}) {
  return (
    <div className="stat">
      <div className="stat-top">
        <span className="stat-label">{label}</span>
        {icon && <Icon name={icon} size={16} className="stat-icon" />}
      </div>
      <div className="stat-value">{value}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  );
}
