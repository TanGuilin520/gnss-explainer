import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Compass, Cpu, Globe2, Radio, Satellite, ShieldCheck } from 'lucide-react';
import { ChaptersPart1 } from './chapters/ChaptersPart1';
import { ChaptersPart2 } from './chapters/ChaptersPart2';
import { GlossaryModal } from './components/common/GlossaryModal';
import { ShortcutHelpModal } from './components/common/ShortcutHelpModal';
import {
  CHAPTER_NAV_ITEMS,
  DesktopSidebar,
  MobileTopBar,
  useScrollNavigation,
} from './components/layout/Navigation';
import { scrollToChapter, useKeyboardNav } from './hooks/useKeyboardNav';
import { CONSTELLATION_META } from './sim/constants';

const CHAPTER_ICONS = [Compass, Cpu, Globe2, Radio, ShieldCheck, Satellite];
const CHAPTER_IDS = CHAPTER_NAV_ITEMS.map((item) => item.id);

export function App() {
  const { activeId, progress } = useScrollNavigation();
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [shortcutHelpOpen, setShortcutHelpOpen] = useState(false);
  const skipShortcutFocusRestoreRef = useRef(false);
  const pendingScrollRafRef = useRef<number | null>(null);

  const cancelPendingChapterScroll = useCallback(() => {
    if (
      pendingScrollRafRef.current !== null &&
      typeof window !== 'undefined' &&
      typeof window.cancelAnimationFrame === 'function'
    ) {
      window.cancelAnimationFrame(pendingScrollRafRef.current);
      pendingScrollRafRef.current = null;
    }
  }, []);

  useEffect(() => cancelPendingChapterScroll, [cancelPendingChapterScroll]);

  const scheduleChapterScroll = useCallback(
    (chapterId: string) => {
      cancelPendingChapterScroll();
      if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
        pendingScrollRafRef.current = window.requestAnimationFrame(() => {
          pendingScrollRafRef.current = null;
          scrollToChapter(chapterId);
        });
      } else {
        scrollToChapter(chapterId);
      }
    },
    [cancelPendingChapterScroll],
  );

  const handleOpenGlossary = useCallback(() => {
    setShortcutHelpOpen(false);
    setGlossaryOpen(true);
  }, []);
  const handleCloseGlossary = useCallback(() => setGlossaryOpen(false), []);

  const handleToggleShortcutHelp = useCallback(() => {
    setGlossaryOpen(false);
    setShortcutHelpOpen((prev) => !prev);
  }, []);
  const handleCloseShortcutHelp = useCallback(() => setShortcutHelpOpen(false), []);

  const handleSelectChapterFromModal = useCallback(
    (chapterId: string) => {
      scheduleChapterScroll(chapterId);
    },
    [scheduleChapterScroll],
  );

  const handleKeyboardJumpChapter = useCallback(
    (chapterId: string) => {
      if (shortcutHelpOpen) {
        skipShortcutFocusRestoreRef.current = true;
        setShortcutHelpOpen(false);
        scheduleChapterScroll(chapterId);
      } else {
        cancelPendingChapterScroll();
        scrollToChapter(chapterId);
      }
    },
    [shortcutHelpOpen, scheduleChapterScroll, cancelPendingChapterScroll],
  );

  useKeyboardNav({
    helpOpen: shortcutHelpOpen,
    enabled: !glossaryOpen,
    onToggleHelp: handleToggleShortcutHelp,
    onCloseHelp: handleCloseShortcutHelp,
    chapterIds: CHAPTER_IDS,
    onJumpChapter: handleKeyboardJumpChapter,
  });

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !event.isComposing) {
        event.preventDefault();
        setShortcutHelpOpen(false);
        setGlossaryOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);

  return (
    <div id="top" className="min-h-screen bg-[#070B14] text-[#E2E8F0]">
      {/* 桌面端固定左侧导航目录 */}
      <DesktopSidebar
        activeId={activeId}
        progress={progress}
        glossaryOpen={glossaryOpen}
        onOpenGlossary={handleOpenGlossary}
      />

      {/* 移动端吸顶栏与抽屉目录 */}
      <MobileTopBar
        activeId={activeId}
        progress={progress}
        glossaryOpen={glossaryOpen}
        onOpenGlossary={handleOpenGlossary}
      />

      {/* 独立挂载的离线中英术语速查弹窗 */}
      <GlossaryModal open={glossaryOpen} onClose={handleCloseGlossary} />

      {/* 独立挂载的全局键盘快捷键帮助浮层 */}
      <ShortcutHelpModal
        open={shortcutHelpOpen}
        onClose={handleCloseShortcutHelp}
        onSelectChapter={handleSelectChapterFromModal}
        skipRestoreFocusRef={skipShortcutFocusRestoreRef}
      />

      {/* 主内容流 */}
      <main className="lg:pl-[264px]">
        <div className="mx-auto max-w-[1060px] px-4 py-8 sm:px-8 lg:px-12 lg:py-12">
          {/* 首屏 Hero 导言区 */}
          <section className="relative overflow-hidden rounded-3xl border border-slate-800/90 bg-gradient-to-br from-[#0B1325] via-[#0F172A] to-[#08101E] p-6 shadow-2xl sm:p-10">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono-num inline-flex items-center gap-1.5 rounded-full border border-sky-500/40 bg-sky-500/10 px-3 py-1 font-semibold text-sky-300">
                <Satellite className="h-3.5 w-3.5" /> GNSS INTERACTIVE ENGINEERING MONOGRAPH
              </span>
              <span className="font-mono-num rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 text-emerald-300">
                6 大全离线解析交互实验室 · WGS-84
              </span>
            </div>

            <h1 className="mt-5 text-3xl font-extrabold tracking-tight text-slate-50 sm:text-4xl lg:text-5xl">
              GNSS 全球导航卫星系统
              <span className="mt-1 block bg-gradient-to-r from-sky-300 via-cyan-200 to-emerald-300 bg-clip-text text-transparent">
                原理与工程交互指南
              </span>
            </h1>

            <p className="mt-4 max-w-3xl text-sm leading-7 text-slate-300 sm:text-base">
              面向理工科与测绘/定位工程学习者的深度交互式长文。从非线性伪距方程的高斯-牛顿求解出发，依次拆解
              <strong className="text-slate-100"> DOP 空间几何矩阵</strong>、
              <strong className="text-slate-100">四大全球星座 102 颗标称星 3D 开普勒轨道</strong>、
              <strong className="text-slate-100">Gold 码自相关与 BOC 裂谱调制</strong>、
              <strong className="text-slate-100">相对论频偏与双频无电离层消除</strong>，直至
              <strong className="text-slate-100"> RTK 双差整周模糊度固定与 PPP 厘米级定位</strong>。
            </p>

            {/* 四大星座配色图例条 */}
            <div className="mt-6 flex flex-wrap items-center gap-2.5 text-xs">
              {Object.values(CONSTELLATION_META).map((c) => (
                <span
                  key={c.short}
                  className="font-mono-num inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0A1120] px-2.5 py-1 text-slate-300"
                >
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                  [{c.badge}] {c.name}
                </span>
              ))}
            </div>

            {/* 6 大章节快捷导航卡片 */}
            <div className="mt-7 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {CHAPTER_NAV_ITEMS.map((item, idx) => {
                const Icon = CHAPTER_ICONS[idx % CHAPTER_ICONS.length];
                return (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    className="group flex items-start justify-between gap-3 rounded-xl border border-slate-800/90 bg-[#0A1223]/90 p-3.5 transition hover:border-sky-500/50 hover:bg-[#101C33]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Icon className="h-3.5 w-3.5 text-sky-400" />
                        <span className="font-mono-num text-[11px] font-semibold text-sky-300">
                          CH {item.number} · {item.labId}
                        </span>
                      </div>
                      <div className="mt-1 text-xs font-semibold text-slate-100 group-hover:text-sky-200">
                        {item.shortTitle}
                      </div>
                    </div>
                    <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-sky-300" />
                  </a>
                );
              })}
            </div>
          </section>

          {/* 六大章节主体内容 */}
          <ChaptersPart1 />
          <ChaptersPart2 />
        </div>
      </main>
    </div>
  );
}

export default App;
