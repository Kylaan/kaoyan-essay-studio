export function relativeTime(ts: number): string {
  if (!ts) return '—';
  const diff = Date.now() - ts;
  const min = Math.round(diff / 60000);
  if (min < 1) return '刚刚';
  if (min < 60) return `${min} 分钟前`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} 小时前`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d} 天前`;
  return new Date(ts).toLocaleDateString('zh-CN');
}

export function clock(ts: number): string {
  return new Date(ts).toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Shanghai',
  });
}

export function dateCn(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  return `${m} 月 ${d} 日`;
}

export function shortDate(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  return `${String(m).padStart(2, '0')}/${String(d).padStart(2, '0')}`;
}

export function wordCount(text: string): number {
  const t = text.trim();
  if (!t) return 0;
  return t.replace(/[—–]/g, ' ').split(/\s+/).filter(Boolean).length;
}

export function initials(n: number): string {
  return String(n).padStart(2, '0');
}

export function clamp(v: number, a: number, b: number): number {
  return Math.min(b, Math.max(a, v));
}
