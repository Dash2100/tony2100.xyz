/** Loading / error placeholder shown while page data is on its way. */
export default function Status({ error, onRetry, children = '載入中…' }) {
  return (
    <div className="w-full py-16 flex flex-col items-center gap-3 text-[var(--ink)]/70 noto-font text-center" role="status">
      {error ? (
        <>
          <p>內容載入失敗，請檢查網路連線。</p>
          {onRetry && (
            <button type="button" onClick={onRetry}
              className="text-[var(--ink)] text-sm font-semibold border border-[var(--ink)]/20 px-4 h-8 rounded-[10px] shadow-inner hover:bg-[var(--card-2)] transition-all duration-200 cursor-pointer">
              重試
            </button>
          )}
        </>
      ) : (
        <p>{children}</p>
      )}
    </div>
  );
}
