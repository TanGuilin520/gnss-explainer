import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpRight, Keyboard, X } from 'lucide-react';
import { CHAPTER_NAV_ITEMS } from '../layout/Navigation';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export interface ShortcutHelpModalProps {
  open: boolean;
  onClose: () => void;
  onSelectChapter?: (chapterId: string) => void;
  skipRestoreFocusRef?: RefObject<boolean>;
}

export function ShortcutHelpModal({
  open,
  onClose,
  onSelectChapter,
  skipRestoreFocusRef,
}: ShortcutHelpModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const internalSkipRestoreFocusRef = useRef(false);
  const onCloseRef = useRef(onClose);

  useIsomorphicLayoutEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useIsomorphicLayoutEffect(() => {
    if (!open) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    internalSkipRestoreFocusRef.current = false;
    if (skipRestoreFocusRef) {
      skipRestoreFocusRef.current = false;
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    closeButtonRef.current?.focus();

    const handleTabTrap = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || !dialogRef.current) {
        return;
      }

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
    };

    window.addEventListener('keydown', handleTabTrap);
    return () => {
      window.removeEventListener('keydown', handleTabTrap);
      document.body.style.overflow = prevOverflow;

      const shouldSkipRestore =
        internalSkipRestoreFocusRef.current || Boolean(skipRestoreFocusRef?.current);
      internalSkipRestoreFocusRef.current = false;
      if (skipRestoreFocusRef) {
        skipRestoreFocusRef.current = false;
      }

      const restoreTarget = previousFocusRef.current;
      previousFocusRef.current = null;
      if (!shouldSkipRestore && restoreTarget?.isConnected) {
        restoreTarget.focus({ preventScroll: true });
      }
    };
  }, [open, skipRestoreFocusRef]);

  if (!open || typeof document === 'undefined') {
    return null;
  }

  const handleChapterClick = (chapterId: string) => {
    internalSkipRestoreFocusRef.current = true;
    onCloseRef.current();
    onSelectChapter?.(chapterId);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcut-help-modal-title"
      aria-describedby="shortcut-help-modal-desc"
      data-testid="shortcut-help-modal"
    >
      {/* 遮罩背景 */}
      <div
        className="fixed inset-0 bg-[#070B14]/80 backdrop-blur-sm"
        onClick={() => onCloseRef.current()}
        data-testid="shortcut-help-backdrop"
      />

      {/* 浮层面板主体 */}
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="relative z-10 flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#1E293B] bg-[#0F172A] text-[#E2E8F0] shadow-[0_24px_80px_rgba(0,0,0,0.78)] focus:outline-none"
      >
        {/* 顶栏 */}
        <div className="flex items-start justify-between gap-3 border-b border-[#1E293B] bg-[#070B14]/65 px-4 py-4 sm:px-6">
          <div className="flex min-w-0 items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/12 text-[#38BDF8]">
              <Keyboard className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="shortcut-help-modal-title"
                  className="text-base font-bold tracking-tight text-[#E2E8F0] sm:text-lg"
                >
                  全局键盘快捷导航
                </h2>
                <span className="font-mono-num rounded-md border border-[#38BDF8]/35 bg-[#38BDF8]/10 px-2 py-0.5 text-[11px] font-medium text-[#38BDF8]">
                  KEYBOARD NAV
                </span>
              </div>
              <p id="shortcut-help-modal-desc" className="mt-0.5 text-xs text-[#94A3B8]">
                使用单键在六大章节间快速定位；聚焦输入框、文本域、下拉框或滑块时自动屏蔽以防误触。
              </p>
            </div>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={() => onCloseRef.current()}
            aria-label="关闭快捷键帮助浮层"
            data-testid="shortcut-help-close"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#1E293B] bg-[#162033] text-[#94A3B8] transition hover:border-[#38BDF8]/60 hover:text-[#38BDF8] focus-visible:outline-2 focus-visible:outline-[#38BDF8]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 内容滚动区 */}
        <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-6">
          {/* 1~6 章节快捷跳转 */}
          <section aria-labelledby="shortcut-section-chapters">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h3
                id="shortcut-section-chapters"
                className="text-xs font-semibold tracking-wider text-[#94A3B8] uppercase"
              >
                章节快速跳转
              </h3>
              <span className="font-mono-num text-[11px] text-[#94A3B8]">KEYS 1 – 6</span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {CHAPTER_NAV_ITEMS.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleChapterClick(item.id)}
                  data-testid={`shortcut-chapter-${idx + 1}`}
                  className="group flex items-center justify-between gap-3 rounded-xl border border-[#1E293B] bg-[#162033]/75 px-3.5 py-2.5 text-left transition hover:border-[#38BDF8]/55 hover:bg-[#162033] focus-visible:outline-2 focus-visible:outline-[#38BDF8]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <kbd className="font-mono-num inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#38BDF8]/40 bg-[#070B14] text-xs font-bold text-[#38BDF8] shadow-[inset_0_-1px_0_rgba(30,41,59,0.9)]">
                      {idx + 1}
                    </kbd>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono-num text-[10px] font-semibold text-[#38BDF8]">
                          CH {item.number}
                        </span>
                        <span className="font-mono-num text-[10px] text-[#94A3B8]">
                          · {item.labId}
                        </span>
                      </div>
                      <div className="truncate text-xs font-medium text-[#E2E8F0] group-hover:text-[#38BDF8]">
                        {item.shortTitle}
                      </div>
                    </div>
                  </div>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#94A3B8] transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#38BDF8]" />
                </button>
              ))}
            </div>
          </section>

          {/* 全局浮层与辅助操作 */}
          <section aria-labelledby="shortcut-section-controls">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h3
                id="shortcut-section-controls"
                className="text-xs font-semibold tracking-wider text-[#94A3B8] uppercase"
              >
                浮层与全局控制
              </h3>
              <span className="font-mono-num text-[11px] text-[#94A3B8]">GLOBAL CONTROLS</span>
            </div>

            <div className="divide-y divide-[#1E293B] overflow-hidden rounded-xl border border-[#1E293B] bg-[#162033]/55">
              <div className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[#E2E8F0]">开关快捷键帮助浮层</div>
                  <div className="mt-0.5 text-[11px] text-[#94A3B8]">
                    随时查看或隐藏全部章节导航与全局控制快捷键
                  </div>
                </div>
                <kbd className="font-mono-num inline-flex h-7 min-w-[2rem] shrink-0 items-center justify-center rounded-lg border border-[#38BDF8]/40 bg-[#070B14] px-2 text-xs font-bold text-[#38BDF8]">
                  ?
                </kbd>
              </div>

              <div className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[#E2E8F0]">关闭当前帮助浮层</div>
                  <div className="mt-0.5 text-[11px] text-[#94A3B8]">
                    亦可点击浮层外暗色遮罩区域或右上角关闭按钮
                  </div>
                </div>
                <kbd className="font-mono-num inline-flex h-7 shrink-0 items-center justify-center rounded-lg border border-[#1E293B] bg-[#070B14] px-2.5 text-xs font-semibold text-[#E2E8F0]">
                  Esc
                </kbd>
              </div>

              <div className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[#E2E8F0]">开关 GNSS 中英术语速查</div>
                  <div className="mt-0.5 text-[11px] text-[#94A3B8]">
                    支持中英文缩写与多关键词离线检索
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <kbd className="font-mono-num inline-flex h-7 items-center justify-center rounded-lg border border-[#1E293B] bg-[#070B14] px-2 text-[11px] font-semibold text-[#E2E8F0]">
                    Ctrl
                  </kbd>
                  <span className="font-mono-num text-[10px] text-[#94A3B8]">+</span>
                  <kbd className="font-mono-num inline-flex h-7 min-w-[1.75rem] items-center justify-center rounded-lg border border-[#1E293B] bg-[#070B14] px-2 text-xs font-semibold text-[#E2E8F0]">
                    K
                  </kbd>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* 底部说明栏 */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1E293B] bg-[#070B14]/80 px-4 py-2.5 text-[11px] text-[#94A3B8] sm:px-6">
          <span>自动遵循系统 prefers-reduced-motion 减弱动态偏好</span>
          <span className="font-mono-num inline-flex items-center gap-1.5 text-[#10B981]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
            输入聚焦防护已启用
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
