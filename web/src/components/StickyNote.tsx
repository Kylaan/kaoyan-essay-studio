import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icons';

const UI_KEY = 'essay-note-ui';
const CACHE_KEY = 'essay-note-cache';

type Ui = { x: number; y: number; w: number; h: number; open: boolean };

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

function loadUi(): Partial<Ui> {
  try {
    return JSON.parse(localStorage.getItem(UI_KEY) || '{}');
  } catch {
    return {};
  }
}

function clockOf(ts: number | null) {
  if (!ts) return '';
  return new Date(ts).toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Shanghai',
  });
}

export function StickyNote() {
  const saved = useRef(loadUi()).current;
  const [open, setOpen] = useState(saved.open ?? false);
  const [pos, setPos] = useState({
    x: saved.x ?? Math.max(16, window.innerWidth - 390),
    y: saved.y ?? Math.max(72, window.innerHeight - 540),
  });
  const [size, setSize] = useState({ w: saved.w ?? 330, h: saved.h ?? 400 });
  const [text, setText] = useState('');
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [mobile, setMobile] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const dragRef = useRef<{ dx: number; dy: number } | null>(null);
  const resizeRef = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const loadedRef = useRef(false);
  const lastSavedRef = useRef('');

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 860px)');
    const apply = () => setMobile(mq.matches);
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, []);

  useEffect(() => {
    fetch('/api/notes')
      .then((r) => r.json())
      .then((d) => {
        const value = String(d.text || '');
        setText(value);
        lastSavedRef.current = value;
        setSavedAt(d.updatedAt || null);
        if (d.updatedAt) setStatus('saved');
      })
      .catch(() => {
        const cached = localStorage.getItem(CACHE_KEY) || '';
        setText(cached);
        lastSavedRef.current = cached;
      })
      .finally(() => {
        loadedRef.current = true;
      });
  }, []);

  useEffect(() => {
    if (!loadedRef.current) return;
    if (text === lastSavedRef.current) return;
    setStatus('saving');
    const timer = setTimeout(() => {
      fetch('/api/notes', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text }),
      })
        .then((r) => {
          if (!r.ok) throw new Error('save failed');
          return r.json();
        })
        .then((d) => {
          lastSavedRef.current = text;
          setSavedAt(d.updatedAt || Date.now());
          setStatus('saved');
          localStorage.setItem(CACHE_KEY, text);
        })
        .catch(() => {
          localStorage.setItem(CACHE_KEY, text);
          setStatus('error');
        });
    }, 700);
    return () => clearTimeout(timer);
  }, [text]);

  useEffect(() => {
    localStorage.setItem(UI_KEY, JSON.stringify({ ...pos, ...size, open }));
  }, [pos, size, open]);

  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (dragRef.current) {
        const nx = e.clientX - dragRef.current.dx;
        const ny = e.clientY - dragRef.current.dy;
        setPos({
          x: clamp(nx, 8, window.innerWidth - size.w - 8),
          y: clamp(ny, 8, window.innerHeight - 72),
        });
      }
      if (resizeRef.current) {
        const r = resizeRef.current;
        setSize({
          w: clamp(r.w + (e.clientX - r.x), 268, 560),
          h: clamp(r.h + (e.clientY - r.y), 220, 700),
        });
      }
    };
    const up = () => {
      dragRef.current = null;
      resizeRef.current = null;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  }, [size.w]);

  const startDrag = (e: React.PointerEvent) => {
    if (mobile) return;
    const target = e.target as HTMLElement;
    if (target.closest('button')) return;
    dragRef.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y };
  };

  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    resizeRef.current = { x: e.clientX, y: e.clientY, w: size.w, h: size.h };
  };

  const chars = [...text].length;
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;

  if (!open) {
    return (
      <button
        className="note-pill"
        onClick={() => setOpen(true)}
        aria-label="打开便签"
        title="便签"
      >
        <Icon name="pen" size={17} />
        <span className="note-pill-label">便签</span>
        {!!text.trim() && <span className="note-pill-dot" />}
      </button>
    );
  }

  return (
    <section
      className={`sticky-note ${mobile ? 'is-mobile' : ''} ${
        status === 'saving' ? 'is-saving' : ''
      }`}
      style={mobile ? undefined : { left: pos.x, top: pos.y, width: size.w, height: size.h }}
      aria-label="便签"
    >
      <header className="sn-head" onPointerDown={startDrag}>
        <span className="sn-grip" aria-hidden />
        <span className="sn-title">便签</span>
        <span className={`sn-state sn-${status}`}>
          {status === 'saving' ? '保存中…' : status === 'error' ? '保存失败 · 已存本地' : savedAt ? `已保存 ${clockOf(savedAt)}` : '随手记'}
        </span>
        <button className="sn-icon" onClick={() => setOpen(false)} aria-label="收起">
          <Icon name="close" size={15} />
        </button>
      </header>

      <textarea
        className="sn-body"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setConfirmClear(false);
        }}
        placeholder={'随手记：这句写得别扭 / 下次问助教什么 / 语料候选…'}
        spellCheck={false}
        onKeyDown={(e) => {
          if (e.key === 'Escape') (e.target as HTMLTextAreaElement).blur();
        }}
      />

      <footer className="sn-foot">
        <span className="sn-count">
          {words ? `${words} 词 · ` : ''}
          {chars} 字
        </span>
        <div className="sn-actions">
          <button
            className="sn-act"
            onClick={() => navigator.clipboard?.writeText(text)}
            disabled={!text}
          >
            复制
          </button>
          <button
            className={`sn-act ${confirmClear ? 'is-danger' : ''}`}
            onClick={() => {
              if (!confirmClear) {
                setConfirmClear(true);
                return;
              }
              setText('');
              setConfirmClear(false);
            }}
            disabled={!text}
          >
            {confirmClear ? '确定清空' : '清空'}
          </button>
        </div>
      </footer>

      {!mobile && <span className="sn-resize" onPointerDown={startResize} aria-hidden />}
    </section>
  );
}
