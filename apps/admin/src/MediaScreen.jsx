import { useEffect, useRef, useState } from 'react';
import { SectionTabs } from './App.jsx';
import { Header } from './ListScreen.jsx';
import { listMedia, deleteMedia, uploadFile } from './api.js';

const DIRS = [
  ['posts', '內文圖片'],
  ['covers', '封面'],
  ['files', '檔案'],
];

const isImage = (path) => /\.(png|jpe?g|webp|gif|avif)$/i.test(path);

const formatSize = (bytes) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Media library: everything uploaded to R2, grouped by folder. */
export default function MediaScreen() {
  const [dir, setDir] = useState('posts');
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);
  const toastTimer = useRef(null);

  const showToast = (msg) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2200);
  };
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const load = (d) => {
    setItems(null);
    setError('');
    listMedia(d)
      .then(setItems)
      .catch((e) => setError(String(e.message || e)));
  };
  useEffect(() => load(dir), [dir]);

  const onUpload = async (files) => {
    if (!files.length) return;
    setBusy(true);
    let ok = 0;
    for (const f of files) {
      try {
        await uploadFile(f, dir);
        ok++;
      } catch (e) {
        showToast(`「${f.name}」上傳失敗：${e.message || e}`);
      }
    }
    setBusy(false);
    if (ok) showToast(`已上傳 ${ok} 個檔案`);
    load(dir);
  };

  const onCopy = async (it) => {
    const text = isImage(it.path) ? `![](${it.path})` : it.path;
    showToast((await copy(text)) ? `已複製 ${text}` : '複製失敗');
  };

  const onDelete = async (it) => {
    if (!confirm(`確定要刪除「${it.path}」嗎？\n仍在文章中引用的話，圖片會變成破圖。`)) return;
    try {
      await deleteMedia(it.key);
      setItems((list) => list.filter((x) => x.key !== it.key));
      showToast('已刪除');
    } catch (e) {
      showToast(`刪除失敗：${e.message || e}`);
    }
  };

  return (
    <div className="mx-auto w-full max-w-250 px-4 sm:px-6 py-5 sm:py-8 flex flex-col gap-4 sm:gap-5 pb-[calc(2rem+env(safe-area-inset-bottom))] screen-enter">
      <Header />

      <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center">
        <SectionTabs active="media" />
        <div className="seg flex-1">
          {DIRS.map(([d, label]) => (
            <button key={d} type="button" className={`seg-item ${dir === d ? 'active' : ''}`} onClick={() => setDir(d)}>
              {label}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-primary shrink-0" disabled={busy} onClick={() => inputRef.current?.click()}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V4m0 0-4 4m4-4 4 4M5 20h14" /></svg>
          {busy ? '上傳中…' : '上傳'}
        </button>
        <input ref={inputRef} type="file" multiple className="hidden"
          accept={dir === 'files' ? '.pdf,.zip,.txt,.md,.csv,.mp3,.m4a,.aac,.wav,.ogg,.flac,.mp4,.webm,.mov' : 'image/*'}
          onChange={(e) => {
            const files = [...(e.target.files || [])];
            e.target.value = '';
            onUpload(files);
          }} />
      </div>

      {error && <div className="card p-5 text-sm" style={{ color: 'var(--ink-75)' }}>載入失敗：{error}</div>}
      {!error && items === null && (
        <div className="card p-5 text-sm" style={{ color: 'var(--ink-60)' }}>載入中…</div>
      )}
      {items && items.length === 0 && (
        <div className="card p-8 text-center text-sm" style={{ color: 'var(--ink-60)' }}>這個資料夾還沒有檔案。</div>
      )}

      <div key={dir} className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 stagger">
        {items?.map((it) => (
          <div key={it.key} className="card p-2.5 flex flex-col gap-2 min-w-0">
            {isImage(it.path) ? (
              <a href={it.path} target="_blank" rel="noopener noreferrer">
                <img src={it.path} alt="" loading="lazy" className="w-full aspect-video object-cover rounded-lg"
                  style={{ boxShadow: 'var(--inset)' }} />
              </a>
            ) : (
              <a href={it.path} target="_blank" rel="noopener noreferrer"
                className="w-full aspect-video rounded-lg flex items-center justify-center text-sm font-semibold uppercase"
                style={{ background: 'var(--card-2)', boxShadow: 'var(--inset)', color: 'var(--accent)' }}>
                {it.path.split('.').pop()}
              </a>
            )}
            <p className="text-xs truncate" title={it.path}>{it.path.split('/').pop()}</p>
            <p className="text-[11px]" style={{ color: 'var(--ink-60)' }}>
              {formatSize(it.size)} · {it.uploaded.slice(0, 10)}
            </p>
            <div className="flex gap-1.5">
              <button type="button" className="btn flex-1 justify-center" style={{ padding: '0.3rem 0.5rem', fontSize: '0.78rem' }}
                onClick={() => onCopy(it)}>
                複製
              </button>
              <button type="button" className="btn btn-icon" style={{ padding: '0.3rem 0.5rem' }} title="刪除" aria-label="刪除"
                onClick={() => onDelete(it)}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m3 0v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V7M10 11v6M14 11v6" /></svg>
              </button>
            </div>
          </div>
        ))}
      </div>

      {toast && (
        <div className="toast fixed bottom-5 inset-x-0 z-50 flex justify-center px-4 pointer-events-none">
          <div className="card px-4 py-2.5 text-sm font-medium">{toast}</div>
        </div>
      )}
    </div>
  );
}
