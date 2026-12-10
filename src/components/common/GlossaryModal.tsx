import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpRight, BookOpen, RotateCcw, Search, X } from 'lucide-react';
import {
  GLOSSARY_CATEGORIES,
  GLOSSARY_TERMS,
  buildHighlightRegex,
  filterGlossaryTerms,
  splitHighlightSegments,
  tokenizeQuery,
  type GlossaryCategory,
} from '../../data/glossary';
import { CONSTELLATION_META } from '../../sim/constants';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function HighlightText({ text, pattern }: { text: string; pattern: RegExp | null }) {
  const segments = splitHighlightSegments(text, pattern);
  return (
    <>
      {segments.map((seg, idx) =>
        seg.matched ? (
          <mark key={idx} className="rounded bg-[#38BDF8]/25 px-0.5 text-[#E2E8F0]">
            {seg.text}
          </mark>
        ) : (
          <Fragment key={idx}>{seg.text}</Fragment>
        ),
      )}
    </>
  );
}

interface GlossaryModalProps {
  open: boolean;
  onClose: () => void;
}

export function GlossaryModal({ open, onClose }: GlossaryModalProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<GlossaryCategory>('all');
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const skipRestoreFocusRef = useRef(false);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const queryTokens = useMemo(() => tokenizeQuery(query), [query]);
  const highlightPattern = useMemo(() => buildHighlightRegex(queryTokens), [queryTokens]);

  const filteredTerms = useMemo(
    () => filterGlossaryTerms(GLOSSARY_TERMS, query, category),
    [query, category],
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<GlossaryCategory, number> = {
      all: 0,
      positioning: 0,
      geometry: 0,
      constellation: 0,
      signal: 0,
      error: 0,
      'high-precision': 0,
    };
    const matchingQuery = filterGlossaryTerms(GLOSSARY_TERMS, query, 'all');
    counts.all = matchingQuery.length;
    for (const term of matchingQuery) {
      counts[term.category] += 1;
    }
    return counts;
  }, [query]);

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    skipRestoreFocusRef.current = false;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    inputRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
        ).filter((el) => el.offsetParent !== null);

        if (focusables.length === 0) {
          event.preventDefault();
          dialogRef.current.focus();
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;
        const isInside = active ? dialogRef.current.contains(active) : false;

        if (event.shiftKey) {
          if (!isInside || active === first || active === dialogRef.current) {
            event.preventDefault();
            last.focus();
          }
        } else if (!isInside || active === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;

      const restoreTarget = previousFocusRef.current;
      previousFocusRef.current = null;
      if (!skipRestoreFocusRef.current && restoreTarget?.isConnected) {
        restoreTarget.focus({ preventScroll: true });
      }
    };
  }, [open]);

  if (!open || typeof document === 'undefined') {
    return null;
  }

  const handleResetFilters = () => {
    setQuery('');
    setCategory('all');
    inputRef.current?.focus();
  };

  const handleChapterJump = () => {
    skipRestoreFocusRef.current = true;
    onCloseRef.current();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="glossary-modal-title"
      data-testid="glossary-modal"
    >
      {/* 遮罩背景 */}
      <div
        className="fixed inset-0 bg-[#070B14]/80 backdrop-blur-sm"
        onClick={() => onCloseRef.current()}
        data-testid="glossary-backdrop"
      />

      {/* 弹窗主体 */}
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="relative z-10 flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#1E293B] bg-[#0F172A] text-[#E2E8F0] shadow-[0_24px_80px_rgba(0,0,0,0.78)] focus:outline-none"
      >
        {/* 顶栏 */}
        <div className="flex items-start justify-between gap-3 border-b border-[#1E293B] bg-[#070B14]/65 px-4 py-4 sm:px-6">
          <div className="flex min-w-0 items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/12 text-[#38BDF8]">
              <BookOpen className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="glossary-modal-title"
                  className="text-base font-bold tracking-tight text-[#E2E8F0] sm:text-lg"
                >
                  GNSS 中英术语速查
                </h2>
                <span className="font-mono-num rounded-md border border-[#10B981]/35 bg-[#10B981]/10 px-2 py-0.5 text-[11px] font-medium text-[#10B981]">
                  OFFLINE · {GLOSSARY_TERMS.length} TERMS
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#94A3B8]">
                支持缩写、英文全称、中文释义及多关键词空格组合检索（按{' '}
                <kbd className="font-mono-num rounded border border-[#1E293B] bg-[#162033] px-1 py-0.5 text-[10px] text-[#E2E8F0]">
                  Esc
                </kbd>{' '}
                关闭）
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onCloseRef.current()}
            aria-label="关闭术语速查弹窗"
            data-testid="glossary-close"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#1E293B] bg-[#162033] text-[#94A3B8] transition hover:border-[#38BDF8]/60 hover:text-[#38BDF8] focus-visible:outline-2 focus-visible:outline-[#38BDF8]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 搜索与分类过滤区 */}
        <div className="space-y-3 border-b border-[#1E293B] bg-[#0F172A] px-4 py-3.5 sm:px-6">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
            <input
              ref={inputRef}
              type="text"
              role="searchbox"
              autoComplete="off"
              spellCheck={false}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="输入术语缩写、英文或中文，如 DOP、伪距、RTK、BOC、电离层、CGCS2000..."
              aria-label="搜索 GNSS 中英术语"
              data-testid="glossary-search-input"
              className="w-full rounded-xl border border-[#1E293B] bg-[#162033] py-2.5 pr-10 pl-10 text-sm text-[#E2E8F0] placeholder:text-[#94A3B8]/70 transition focus:border-[#38BDF8] focus:ring-2 focus:ring-[#38BDF8]/25 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  inputRef.current?.focus();
                }}
                aria-label="清空搜索关键词"
                data-testid="glossary-search-clear"
                className="absolute top-1/2 right-2.5 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-[#94A3B8] transition hover:bg-[#1E293B] hover:text-[#E2E8F0] focus-visible:outline-2 focus-visible:outline-[#38BDF8]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="术语章节分类筛选"
            >
              {GLOSSARY_CATEGORIES.map((cat) => {
                const isActive = category === cat.id;
                const count = categoryCounts[cat.id];
                return (
                  <button
                    key={cat.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setCategory(cat.id)}
                    data-testid={`glossary-category-${cat.id}`}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-[#38BDF8] ${
                      isActive
                        ? 'border-[#38BDF8] bg-[#38BDF8]/18 text-[#E2E8F0] shadow-[0_0_12px_rgba(56,189,248,0.18)]'
                        : 'border-[#1E293B] bg-[#162033] text-[#94A3B8] hover:border-[#38BDF8]/40 hover:text-[#E2E8F0]'
                    }`}
                  >
                    <span>{cat.shortLabel}</span>
                    <span
                      className={`font-mono-num text-[10px] ${
                        isActive ? 'text-[#38BDF8]' : 'text-[#94A3B8]/80'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="font-mono-num text-xs text-[#94A3B8]" data-testid="glossary-count">
              匹配 <span className="font-semibold text-[#38BDF8]">{filteredTerms.length}</span> /{' '}
              {GLOSSARY_TERMS.length} 条
            </div>
          </div>
        </div>

        {/* 术语列表滚动区 */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
          {filteredTerms.length === 0 ? (
            <div
              className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#1E293B] bg-[#070B14]/45 px-6 py-12 text-center"
              data-testid="glossary-empty"
            >
              <Search className="h-8 w-8 text-[#94A3B8]" />
              <p className="mt-3 text-sm font-semibold text-[#E2E8F0]">未找到匹配的 GNSS 术语</p>
              <p className="mt-1 text-xs text-[#94A3B8]">
                可尝试搜索英文缩写（如 DOP、RTK、PRN、STEC）或切换回「全部」分类。
              </p>
              <button
                type="button"
                onClick={handleResetFilters}
                data-testid="glossary-reset-filters"
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-[#38BDF8]/40 bg-[#38BDF8]/15 px-3.5 py-1.5 text-xs font-medium text-[#E2E8F0] transition hover:bg-[#38BDF8]/25 focus-visible:outline-2 focus-visible:outline-[#38BDF8]"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#38BDF8]" />
                重置搜索与分类
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2" data-testid="glossary-list">
              {filteredTerms.map((term) => (
                <article
                  key={term.id}
                  data-testid={`glossary-term-${term.id}`}
                  className="flex flex-col justify-between rounded-xl border border-[#1E293B] bg-[#162033]/55 p-4 transition hover:border-[#38BDF8]/50"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono-num rounded-md border border-[#38BDF8]/35 bg-[#38BDF8]/12 px-2 py-0.5 text-xs font-bold text-[#38BDF8]">
                          <HighlightText text={term.abbr} pattern={highlightPattern} />
                        </span>
                        {term.constellations?.map((cid) => {
                          const meta = CONSTELLATION_META[cid];
                          return (
                            <span
                              key={cid}
                              className="font-mono-num inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold"
                              style={{
                                borderColor: `${meta.color}55`,
                                backgroundColor: `${meta.color}18`,
                                color: meta.color,
                              }}
                            >
                              [{meta.badge}] {meta.short}
                            </span>
                          );
                        })}
                      </div>
                      <a
                        href={term.chapterAnchor}
                        onClick={handleChapterJump}
                        className="font-mono-num inline-flex shrink-0 items-center gap-0.5 rounded-md border border-[#1E293B] bg-[#162033] px-2 py-0.5 text-[11px] text-[#94A3B8] transition hover:border-[#38BDF8]/50 hover:text-[#38BDF8] focus-visible:outline-2 focus-visible:outline-[#38BDF8]"
                        title={`跳转至 ${term.chapterLabel}`}
                      >
                        {term.chapterLabel}
                        <ArrowUpRight className="h-3 w-3" />
                      </a>
                    </div>

                    <h3 className="mt-2.5 text-sm font-semibold text-[#E2E8F0]">
                      <HighlightText text={term.zh} pattern={highlightPattern} />
                    </h3>
                    <div className="mt-0.5 text-xs text-[#94A3B8]">
                      <HighlightText text={term.en} pattern={highlightPattern} />
                    </div>

                    <p className="mt-2.5 text-xs leading-relaxed text-[#E2E8F0]/90">
                      <HighlightText text={term.definition} pattern={highlightPattern} />
                    </p>
                  </div>

                  {term.formulaOrMetric && (
                    <div className="font-mono-num mt-3 rounded-lg border border-[#1E293B] bg-[#070B14] px-2.5 py-1.5 text-[11px] text-[#10B981]">
                      <HighlightText text={term.formulaOrMetric} pattern={highlightPattern} />
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>

        {/* 底部状态栏 */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1E293B] bg-[#070B14]/80 px-4 py-2.5 text-[11px] text-[#94A3B8] sm:px-6">
          <span>覆盖第 01–06 章核心工程术语 · 点击右上角章节标签可快速定位正文</span>
          <span className="font-mono-num inline-flex items-center gap-1.5 text-[#10B981]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
            100% 本地离线词库
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
