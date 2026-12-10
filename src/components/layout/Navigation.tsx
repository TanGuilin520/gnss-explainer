import { useEffect, useState } from 'react';
import { BookOpen, Compass, Menu, Satellite, X } from 'lucide-react';
import { GLOSSARY_TERMS, GlossaryModal } from '../common/GlossaryModal';

// 桌面侧边栏与移动端顶栏共享同一份术语弹窗开关状态，避免重复挂载双弹窗
let glossaryOpenState = false;
const glossaryListeners = new Set<(open: boolean) => void>();

function setGlossaryOpen(next: boolean | ((prev: boolean) => boolean)) {
  const resolved = typeof next === 'function' ? next(glossaryOpenState) : next;
  if (resolved === glossaryOpenState) return;
  glossaryOpenState = resolved;
  glossaryListeners.forEach((listener) => listener(glossaryOpenState));
}

const openGlossary = () => setGlossaryOpen(true);
const closeGlossary = () => setGlossaryOpen(false);
const toggleGlossary = () => setGlossaryOpen((prev) => !prev);

function useGlossaryModalState() {
  const [open, setOpen] = useState<boolean>(glossaryOpenState);

  useEffect(() => {
    glossaryListeners.add(setOpen);
    setOpen(glossaryOpenState);
    return () => {
      glossaryListeners.delete(setOpen);
    };
  }, []);

  return {
    glossaryOpen: open,
    openGlossary,
    closeGlossary,
    toggleGlossary,
  };
}

export interface ChapterNavItem {
  id: string;
  number: string;
  title: string;
  shortTitle: string;
  labId: string;
  labAnchor: string;
}

export const CHAPTER_NAV_ITEMS: ChapterNavItem[] = [
  {
    id: 'ch-1-trilateration',
    number: '01',
    title: '定位数学原理：伪距、钟差与最小二乘',
    shortTitle: '伪距观测与迭代解算',
    labId: 'LAB 01',
    labAnchor: 'lab-01',
  },
  {
    id: 'ch-2-dop',
    number: '02',
    title: '空间几何与精度评估：设计矩阵与 DOP',
    shortTitle: '空间几何与 DOP',
    labId: 'LAB 02',
    labAnchor: 'lab-02',
  },
  {
    id: 'ch-3-constellations',
    number: '03',
    title: '四大全球星座深度对比与 3D 轨道',
    shortTitle: '四大全球星座',
    labId: 'LAB 03',
    labAnchor: 'lab-03',
  },
  {
    id: 'ch-4-signals',
    number: '04',
    title: '信号体制与测距机制：PRN 与调制',
    shortTitle: '信号体制与测距',
    labId: 'LAB 04',
    labAnchor: 'lab-04',
  },
  {
    id: 'ch-5-errors',
    number: '05',
    title: '误差源与物理修正：相对论与大气',
    shortTitle: '误差与物理修正',
    labId: 'LAB 05',
    labAnchor: 'lab-05',
  },
  {
    id: 'ch-6-rtk-ppp',
    number: '06',
    title: '高精度定位进阶：DGNSS、RTK 与 PPP',
    shortTitle: 'RTK 与 PPP 进阶',
    labId: 'LAB 06',
    labAnchor: 'lab-06',
  },
];

export function useScrollNavigation() {
  const [activeId, setActiveId] = useState<string>(CHAPTER_NAV_ITEMS[0].id);
  const [progress, setProgress] = useState<number>(0);

  useEffect(() => {
    const updateScroll = () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const pct = docHeight > 0 ? Math.max(0, Math.min(100, (scrollTop / docHeight) * 100)) : 0;
      setProgress(pct);

      const offset = 140;
      let current = CHAPTER_NAV_ITEMS[0].id;
      for (const item of CHAPTER_NAV_ITEMS) {
        const el = document.getElementById(item.id);
        if (el) {
          const top = el.getBoundingClientRect().top;
          if (top <= offset) {
            current = item.id;
          }
        }
      }
      setActiveId(current);
    };

    updateScroll();
    window.addEventListener('scroll', updateScroll, { passive: true });
    window.addEventListener('resize', updateScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateScroll);
      window.removeEventListener('resize', updateScroll);
    };
  }, []);

  return { activeId, progress };
}

interface SidebarProps {
  activeId: string;
  progress: number;
}

export function DesktopSidebar({ activeId, progress }: SidebarProps) {
  const { glossaryOpen, openGlossary, closeGlossary, toggleGlossary } = useGlossaryModalState();

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !event.isComposing) {
        event.preventDefault();
        toggleGlossary();
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [toggleGlossary]);

  return (
    <>
      <aside
        aria-label="章节导航目录"
        className="fixed top-0 left-0 z-30 hidden h-screen w-[264px] flex-col border-r border-slate-800/90 bg-[#080D19]/95 backdrop-blur lg:flex"
      >
        <div className="border-b border-slate-800/90 px-5 py-5">
          <a href="#top" className="group flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-500/40 bg-sky-500/10 text-sky-300 transition group-hover:bg-sky-500/20">
              <Satellite className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-slate-100">GNSS 工程交互指南</div>
              <div className="font-mono-num text-[11px] text-slate-400">WGS-84 · OFFLINE SIM</div>
            </div>
          </a>
          <div className="mt-4">
            <div className="mb-1 flex items-center justify-between text-[11px] text-slate-400">
              <span>阅读进度</span>
              <span className="font-mono-num text-sky-300" data-testid="desktop-progress">
                {Math.round(progress)}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-[width] duration-150"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={openGlossary}
            data-testid="glossary-open-desktop"
            aria-haspopup="dialog"
            aria-expanded={glossaryOpen}
            className="mt-3.5 flex w-full items-center justify-between gap-2 rounded-xl border border-sky-500/35 bg-[#111C33] px-3 py-2 text-xs font-medium text-sky-200 transition hover:border-sky-400/70 hover:bg-sky-500/15 focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            <span className="flex items-center gap-2">
              <BookOpen className="h-3.5 w-3.5 text-sky-400" />
              <span>中英术语速查</span>
            </span>
            <span className="font-mono-num rounded border border-slate-700 bg-[#0B1222] px-1.5 py-0.5 text-[10px] text-slate-400">
              Ctrl K
            </span>
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {CHAPTER_NAV_ITEMS.map((item) => {
            const isActive = item.id === activeId;
            return (
              <div key={item.id} className="space-y-0.5">
                <a
                  href={`#${item.id}`}
                  aria-current={isActive ? 'location' : undefined}
                  className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs transition ${
                    isActive
                      ? 'border border-sky-500/40 bg-sky-500/12 font-semibold text-sky-200'
                      : 'border border-transparent text-slate-300 hover:bg-slate-800/60 hover:text-slate-100'
                  }`}
                >
                  <span
                    className={`font-mono-num text-[11px] ${isActive ? 'text-sky-400' : 'text-slate-500'}`}
                  >
                    {item.number}
                  </span>
                  <span className="truncate">{item.shortTitle}</span>
                </a>
                <a
                  href={`#${item.labAnchor}`}
                  className="font-mono-num ml-8 flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] text-slate-400 transition hover:bg-slate-800/50 hover:text-sky-300"
                >
                  <Compass className="h-3 w-3 text-slate-500" />
                  {item.labId} 交互实验
                </a>
              </div>
            );
          })}

          <div className="pt-3">
            <a
              href="#appendix-reference"
              className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs text-slate-400 transition hover:bg-slate-800/60 hover:text-slate-200"
            >
              <span className="font-mono-num text-[11px] text-slate-500">REF</span>
              物理常数与 ICD 标准附录
            </a>
          </div>
        </nav>

        <div className="border-t border-slate-800/80 px-5 py-3 text-[11px] text-slate-500">
          <div className="flex items-center justify-between">
            <span>GPS · BDS-3 · GLO · GAL</span>
            <span className="inline-flex items-center gap-1 text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              全离线仿真
            </span>
          </div>
        </div>
      </aside>

      <GlossaryModal open={glossaryOpen} onClose={closeGlossary} />
    </>
  );
}

export function MobileTopBar({ activeId, progress }: SidebarProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { openGlossary } = useGlossaryModalState();

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-800/90 bg-[#080D19]/95 backdrop-blur lg:hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <a href="#top" className="flex items-center gap-2">
            <Satellite className="h-5 w-5 text-sky-400" />
            <span className="text-sm font-bold text-slate-100">GNSS 工程交互指南</span>
          </a>
          <div className="flex items-center gap-2">
            <span className="font-mono-num text-xs text-sky-300">{Math.round(progress)}%</span>
            <button
              type="button"
              onClick={openGlossary}
              aria-label="打开 GNSS 中英术语速查"
              data-testid="glossary-open-mobile"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-sky-500/40 bg-[#111C33] px-2.5 text-xs font-medium text-sky-200 transition hover:bg-sky-500/20"
            >
              <BookOpen className="h-3.5 w-3.5 text-sky-400" />
              <span>术语</span>
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="打开章节目录"
              data-testid="mobile-menu-open"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-800/80 text-slate-200"
            >
              <Menu className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="h-0.5 w-full bg-slate-800">
          <div
            className="h-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-[width] duration-150"
            style={{ width: `${progress}%` }}
          />
        </div>
      </header>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="章节导航抽屉">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-slate-800 bg-[#080D19] p-4 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-800 pb-3">
              <span className="text-sm font-semibold text-slate-100">章节目录</span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="关闭目录"
                className="rounded-lg border border-slate-700 p-1.5 text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 space-y-1.5 overflow-y-auto">
              {CHAPTER_NAV_ITEMS.map((item) => {
                const isActive = item.id === activeId;
                return (
                  <div key={item.id}>
                    <a
                      href={`#${item.id}`}
                      onClick={() => setDrawerOpen(false)}
                      className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm ${
                        isActive
                          ? 'border border-sky-500/40 bg-sky-500/15 font-semibold text-sky-200'
                          : 'text-slate-300 hover:bg-slate-800/70'
                      }`}
                    >
                      <span className="font-mono-num text-xs text-sky-400">{item.number}</span>
                      <span>{item.shortTitle}</span>
                    </a>
                    <a
                      href={`#${item.labAnchor}`}
                      onClick={() => setDrawerOpen(false)}
                      className="font-mono-num ml-8 block py-1 text-xs text-slate-400 hover:text-sky-300"
                    >
                      ↳ {item.labId} 交互实验
                    </a>
                  </div>
                );
              })}
              <div className="mt-3 border-t border-slate-800/90 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    openGlossary();
                  }}
                  data-testid="glossary-open-drawer"
                  className="flex w-full items-center justify-between rounded-xl border border-sky-500/35 bg-[#111C33] px-3 py-2.5 text-xs font-medium text-sky-200 transition hover:bg-sky-500/15"
                >
                  <span className="flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-sky-400" />
                    <span>GNSS 中英术语速查</span>
                  </span>
                  <span className="font-mono-num text-[11px] text-sky-300">{GLOSSARY_TERMS.length} 条</span>
                </button>
              </div>
            </nav>
          </div>
        </div>
      )}
    </>
  );
}

interface SectionHeaderProps {
  id: string;
  chapterNumber: string;
  englishTag: string;
  title: string;
  lead: string;
}

export function SectionHeader({ id, chapterNumber, englishTag, title, lead }: SectionHeaderProps) {
  return (
    <header id={id} className="scroll-mt-20 border-t border-slate-800/80 pt-14 pb-5 lg:scroll-mt-8">
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="font-mono-num rounded-md border border-sky-500/35 bg-sky-500/10 px-2.5 py-0.5 text-xs font-semibold text-sky-300">
          CHAPTER {chapterNumber}
        </span>
        <span className="font-mono-num text-xs tracking-wider text-slate-400 uppercase">{englishTag}</span>
      </div>
      <h2 className="mt-3 text-2xl font-bold tracking-tight text-slate-50 sm:text-3xl">{title}</h2>
      <p className="mt-2.5 text-sm leading-relaxed text-slate-300 sm:text-base">{lead}</p>
    </header>
  );
}
