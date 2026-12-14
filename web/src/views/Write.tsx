import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Icon } from '../components/Icons';
import { Chip, Ring, SectionHead } from '../components/bits';
import { Drawer } from '../components/Drawer';
import type { Question, Snapshot } from '../lib/types';
import { wordCount } from '../lib/format';

const ease = [0.16, 1, 0.3, 1] as const;

export function Write({ snap }: { snap: Snapshot }) {
  const [qid, setQid] = useState(snap.currentTask?.id || '2024-eng1-B');
  const [picker, setPicker] = useState(false);
  const [focus, setFocus] = useState(false);
  const [text, setText] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const [bridge, setBridge] = useState<boolean | null>(null);
  const [delivering, setDelivering] = useState(false);
  const [delivered, setDelivered] = useState(false);
  const CHECK_ITEMS = ['主谓一致', '单复数', '副词修饰', '分词逻辑主语', '一段一任务'];
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [uploading, setUploading] = useState(false);
  const [uploaded, setUploaded] = useState<{ url: string; path: string; bytes: number } | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<File | null>(null);

  const pickFile = (f: File) => {
    fileRef.current = f;
    setUploaded(null);
    setPreview(URL.createObjectURL(f));
  };

  const upload = async () => {
    const f = fileRef.current;
    if (!f) return;
    setUploading(true);
    try {
      const res = await fetch(`/api/upload?name=${encodeURIComponent(f.name || 'handwriting.jpg')}`, {
        method: 'POST',
        headers: { 'content-type': f.type || 'image/jpeg' },
        body: f,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '上传失败');
      setUploaded(data);
    } catch (err) {
      setToast(`上传失败：${String(err)}`);
    } finally {
      setUploading(false);
    }
  };

  const question: Question =
    snap.bank.find((q) => q.id === qid) || snap.bank.find((q) => q.id === '2024-eng1-B') || snap.bank[0];

  const isBig = question.part === 'B';
  const target = isBig ? [160, 200] : [100, 130];
  const total = (isBig ? 25 : 15) * 60;

  const [left, setLeft] = useState(total);
  const [running, setRunning] = useState(false);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    setLeft((isBig ? 25 : 15) * 60);
    setRunning(false);
  }, [question.id, isBig]);

  useEffect(() => {
    if (!running) return;
    tick.current = setInterval(() => {
      setLeft((v) => {
        if (v <= 1) {
          setRunning(false);
          return 0;
        }
        return v - 1;
      });
    }, 1000);
    return () => {
      if (tick.current) clearInterval(tick.current);
    };
  }, [running]);

  const draftKey = `essay-draft:${question.id}`;
  useEffect(() => {
    setText(localStorage.getItem(draftKey) || '');
  }, [draftKey]);
  useEffect(() => {
    const t = setTimeout(() => localStorage.setItem(draftKey, text), 400);
    return () => clearTimeout(t);
  }, [text, draftKey]);

  useEffect(() => {
    if (!submitOpen) return;
    setDelivered(false);
    fetch('/api/bridge')
      .then((r) => r.json())
      .then((d) => setBridge(!!d.ok))
      .catch(() => setBridge(false));
  }, [submitOpen]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const words = wordCount(text);
  const inBand = words >= target[0] && words <= target[1];
  const submitText = `${text.trim()}\n\n我检查了：${CHECK_ITEMS.map(
    (c) => `${c} ${checks[c] ? '✓' : '✗'}`,
  ).join(' / ')}`;
  const mm = String(Math.floor(left / 60)).padStart(2, '0');
  const ss = String(left % 60).padStart(2, '0');
  const pct = words / (target[1] * 1.25);

  const recent = useMemo(() => snap.bank.filter((q) => q.year >= 2020), []);

  return (
    <div className={`view write-view ${focus ? 'is-focus' : ''}`}>
      <div className="view-head tight">
        <div>
          <div className="eyebrow">WRITING DESK</div>
          <h1 className="display sm">写作工作台</h1>
        </div>
        <div className="head-actions">
          {snap.currentTask && (
            <Chip tone="amber">当前任务 · {snap.currentTask.year} {snap.currentTask.part}</Chip>
          )}
          {snap.queue[0] && (!snap.annotation || snap.queue[0].at > snap.annotation.time) && (
            <Chip tone="coral">已交稿 · 等待批改</Chip>
          )}
          <button className="btn btn-ghost sm" onClick={() => setUploadOpen(true)}>
            <Icon name="expand" size={14} /> 手写稿
          </button>
          <button className="btn btn-ghost sm" onClick={() => setPicker(true)}>
            换一道题
          </button>
          <button className="btn btn-ghost sm" onClick={() => setFocus((f) => !f)}>
            <Icon name="expand" size={15} /> {focus ? '退出专注' : '专注模式'}
          </button>
        </div>
      </div>

      <div className="write-grid">
        {!focus && (
          <motion.section
            className="card qcard"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease }}
          >
            <div className="qcard-head">
              <div>
                <div className="eyebrow">{question.year} · {question.paperLabel} · Part {question.part}</div>
                <h3 className="qcard-title">{question.partLabel} · {question.modality}</h3>
              </div>
              <Chip tone="amber">第 {question.page} 页</Chip>
            </div>

            <div className="qimg">
              {question.image ? (
                <img src={question.image} alt={`${question.year} ${question.paperLabel} ${question.partLabel}题图`} loading="lazy" />
              ) : (
                <div className="qimg-empty">文字题，无题图</div>
              )}
            </div>

            <details className="qdetails">
              <summary>题干文字</summary>
              <pre>{question.text}</pre>
            </details>

            <div className="qmeta">
              <span><Icon name="clock" size={14} /> 建议 {isBig ? 25 : 15} 分钟</span>
              <span>{target[0]}–{target[1]} 词</span>
              <span>{question.partLabel}</span>
            </div>
          </motion.section>
        )}

        <motion.section
          className="card paper-card"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease, delay: 0.06 }}
        >
          <div className="paper-bar">
            <div className="timer">
              <Ring progress={1 - left / total} size={72} stroke={5}>
                <span className="timer-time">{mm}:{ss}</span>
              </Ring>
              <div className="timer-actions">
                <button className="icon-btn solid" onClick={() => setRunning((r) => !r)} aria-label={running ? '暂停' : '开始'}>
                  <Icon name={running ? 'pause' : 'play'} size={16} />
                </button>
                <button className="icon-btn" onClick={() => { setLeft(total); setRunning(false); }} aria-label="重置">
                  <Icon name="refresh" size={15} />
                </button>
              </div>
            </div>

            <div className="counter">
              <div className={`counter-num ${inBand ? 'is-ok' : ''}`}>{words}</div>
              <div className="counter-meta">
                <span>词</span>
                <span className="counter-target">{target[0]}–{target[1]}</span>
              </div>
              <div className="counter-bar">
                <span className={`counter-fill ${inBand ? 'is-ok' : ''}`} style={{ width: `${Math.min(100, pct * 100)}%` }} />
                <span className="counter-band" style={{ left: `${(target[0] / (target[1] * 1.25)) * 100}%`, width: `${((target[1] - target[0]) / (target[1] * 1.25)) * 100}%` }} />
              </div>
            </div>
          </div>

          <textarea
            className="editor"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={isBig ? '先写首段也行：画面 → 图表 → 一句收口。' : '称呼、开头、目的、细节、收尾。'}
            spellCheck={false}
          />

          <div className="paper-foot">
            <span className="save-state">
              <span className="save-dot" /> 草稿自动保存在本机
            </span>
            <div className="paper-actions">
              <button className="btn btn-ghost sm" onClick={() => setToast('草稿已保存在本机')}>
                保存草稿
              </button>
              <button
                className="btn btn-primary sm"
                onClick={() => {
                  setCopied(false);
                  setSaved(false);
                  setSubmitOpen(true);
                }}
              >
                提交批改 <Icon name="arrow" size={15} />
              </button>
            </div>
          </div>
        </motion.section>
      </div>

      <Drawer
        open={submitOpen}
        onClose={() => setSubmitOpen(false)}
        eyebrow="SUBMIT FOR REVIEW"
        title="交稿给助教"
        footer={
          <div className="submit-foot">
            <button
              className="btn btn-primary wide"
              onClick={async () => {
                setDelivering(true);
                try {
                  const res = await fetch('/api/deliver', {
                    method: 'POST',
                    headers: { 'content-type': 'application/json' },
                    body: JSON.stringify({ text: submitText }),
                  });
                  const data = await res.json().catch(() => ({}));
                  if (res.ok && data.ok) {
                    setDelivered(true);
                    setToast('已送进 DSH 会话，助教开始批改');
                    fetch('/api/submit', {
                      method: 'POST',
                      headers: { 'content-type': 'application/json' },
                      body: JSON.stringify({
                        questionId: question.id,
                        title: `${question.year} ${question.paperLabel} · ${question.partLabel}`,
                        words,
                        checks: CHECK_ITEMS.filter((c) => checks[c]),
                        text,
                      }),
                    }).catch(() => {});
                  } else {
                    setBridge(false);
                    setToast(`没送出去：${data.code || data.error || res.status}，先复制粘贴`);
                  }
                } catch {
                  setBridge(false);
                  setToast('投递口没有响应，先复制粘贴');
                } finally {
                  setDelivering(false);
                }
              }}
              disabled={!text.trim() || delivering || bridge === false}
            >
              {delivering ? '送达中…' : delivered ? '已送达 · 再送一次' : '一键送达'}
            </button>
            <div className="submit-secondary">
              <button
                className="btn btn-ghost sm"
                onClick={() => {
                  navigator.clipboard?.writeText(submitText);
                  setCopied(true);
                  setToast('交稿文本已复制');
                }}
                disabled={!text.trim()}
              >
                {copied ? '已复制' : '复制交稿文本'}
              </button>
              <button
                className="btn btn-ghost sm"
                onClick={async () => {
                  await fetch('/api/submit', {
                    method: 'POST',
                    headers: { 'content-type': 'application/json' },
                    body: JSON.stringify({
                      questionId: question.id,
                      title: `${question.year} ${question.paperLabel} · ${question.partLabel}`,
                      words,
                      checks: CHECK_ITEMS.filter((c) => checks[c]),
                      text,
                    }),
                  });
                  setSaved(true);
                }}
                disabled={!text.trim() || saved}
              >
                {saved ? '已记录' : '记录交稿'}
              </button>
            </div>
          </div>
        }
      >
        <div className="drawer-stack">
          <div className="submit-meta">
            <span>{question.year} · {question.paperLabel} · {question.partLabel}</span>
            <span>{words} 词 / 目标 {target[0]}–{target[1]}</span>
            <Chip tone={inBand ? 'teal' : 'coral'}>{inBand ? '字数达标' : '字数待调'}</Chip>
          </div>

          <div>
            <div className="eyebrow">交稿前自检（助教会看这一行）</div>
            <div className="check-toggles">
              {CHECK_ITEMS.map((c) => (
                <button
                  key={c}
                  className={`check-toggle ${checks[c] ? 'is-on' : ''}`}
                  onClick={() => setChecks((v) => ({ ...v, [c]: !v[c] }))}
                >
                  {checks[c] ? '✓' : '○'} {c}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="eyebrow">将复制的文本</div>
            <pre className="submit-pre">{submitText}</pre>
          </div>

          {delivered && (
            <div className="note">
              <Icon name="check" size={15} />
              已送进 DSH 会话，助教正在批改；批完批注版会自动刷新。
            </div>
          )}
          {bridge === false && (
            <div className="note soft">
              投递口离线（插件还没装到线上或未重启）。先用「复制交稿文本」粘贴，功能不受影响。
            </div>
          )}
          {(copied || saved) && !delivered && (
            <div className="note">
              <Icon name="check" size={15} />
              {copied
                ? '已复制。切到 DSH 新会话粘贴，助教批改完这里会自动出现批注。'
                : '已记入交稿队列。'}
            </div>
          )}

          <div className="note soft">
            助教的交稿格式：正文 + 一行「我检查了：…」。没写自检行他会先要，不直接批。
          </div>
        </div>
      </Drawer>

      <Drawer
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        eyebrow="HANDWRITTEN DRAFT"
        title="拍照上传手写稿"
        footer={
          <div className="upload-actions">
            <button className="btn btn-ghost wide" onClick={() => setUploadOpen(false)}>
              关闭
            </button>
            <button className="btn btn-primary wide" onClick={upload} disabled={!preview || uploading}>
              {uploading ? '上传中…' : uploaded ? '重新上传' : '保存到工作区'}
            </button>
          </div>
        }
      >
        <div className="drawer-stack">
          <label
            className={`upload-drop ${dragging ? 'is-over' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const f = e.dataTransfer.files?.[0];
              if (f) pickFile(f);
            }}
          >
            <input
              type="file"
              accept="image/*"
              capture="environment"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) pickFile(f);
              }}
            />
            <Icon name="pen" size={26} />
            <p>点这里拍照或选图，也可以拖进来</p>
          </label>

          {preview && (
            <div className="upload-preview">
              <img src={preview} alt="手写稿预览" />
            </div>
          )}

          {uploaded && (
            <>
              <div className="note">
                <Icon name="check" size={15} />
                已保存到工作区。把这张图在 DSH 会话里发给助教，他转写完成后，批改页会出现文字稿。
              </div>
              <div>
                <div className="eyebrow">文件路径（可复制粘贴到 DSH）</div>
                <div className="upload-path">{uploaded.path}</div>
                <div className="upload-actions">
                  <button
                    className="btn btn-soft sm"
                    onClick={() => {
                      navigator.clipboard?.writeText(uploaded.path);
                      setToast('路径已复制');
                    }}
                  >
                    复制路径
                  </button>
                  <a className="btn btn-ghost sm" href={uploaded.url} target="_blank" rel="noreferrer">
                    打开图片
                  </a>
                </div>
              </div>
              <div className="note soft">
                工作台只负责存图；转写由 DSH 助教完成，辨认不清的地方他会标出来，不算你错。
              </div>
            </>
          )}
        </div>
      </Drawer>

      <Drawer
        open={picker}
        onClose={() => setPicker(false)}
        eyebrow="QUESTION BANK"
        title="挑一道真题"
        footer={<button className="btn btn-ghost wide" onClick={() => setPicker(false)}>收起</button>}
      >
        <SectionHead title="近五年" sub="其余 78 题在题库页。" />
        <div className="pick-grid">
          {recent.map((q) => (
            <button
              key={q.id}
              className={`pick ${q.id === question.id ? 'is-on' : ''}`}
              onClick={() => {
                setQid(q.id);
                setPicker(false);
              }}
            >
              <img src={q.image ?? ''} alt="" loading="lazy" />
              <span>{q.year} {q.paperLabel} · {q.part}</span>
            </button>
          ))}
        </div>
      </Drawer>

      {toast && (
        <motion.div className="toast" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
          {toast}
        </motion.div>
      )}
    </div>
  );
}
