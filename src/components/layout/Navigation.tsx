import { useEffect, useRef, useState } from 'react';
import { BookOpen, Compass, Menu, Satellite, X } from 'lucide-react';
import { GLOSSARY_TERMS } from '../../data/glossary';

export interface ChapterNavItem {
  id: string;
  number: string;
  title: string;
  shortTitle: string;
  labId: string;
  labAnchor: string;
  extraLabs?: ReadonlyArray<{ labId: string; labAnchor: string }>;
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
    extraLabs: [{ labId: 'LAB 05B', labAnchor: 'lab-05b' }],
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
  glossaryOpen: boolean;
  onOpenGlossary: () => void;
}

export function DesktopSidebar({ activeId, progress, glossaryOpen, onOpenGlossary }: SidebarProps) {
  return (
    <aside
      aria-label="章节导航目录"
      className="fixed top-0 left-0 z-30 hidden h-screen w-[264px] flex-col border-r border-[#1E293B] bg-[#070B14]/95 backdrop-blur lg:flex"
    >
      <div className="border-b border-[#1E293B] px-5 py-5">
        <a href="#top" className="group flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/10 text-[#38BDF8] transition group-hover:bg-[#38BDF8]/20">
            <Satellite className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-[#E2E8F0]">GNSS 工程交互指南</div>
            <div className="font-mono-num text-[11px] text-[#94A3B8]">WGS-84 · OFFLINE SIM</div>
          </div>
        </a>
        <div className="mt-4">
          <div className="mb-1 flex items-center justify-between text-[11px] text-[#94A3B8]">
            <span>阅读进度</span>
            <span className="font-mono-num text-[#38BDF8]" data-testid="desktop-progress">
              {Math.round(progress)}%
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1E293B]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#38BDF8] to-[#10B981] transition-[width] duration-150"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenGlossary}
          data-testid="glossary-open-desktop"
          aria-haspopup="dialog"
          aria-expanded={glossaryOpen}
          className="mt-3.5 flex w-full items-center justify-between gap-2 rounded-xl border border-[#38BDF8]/35 bg-[#162033] px-3 py-2 text-xs font-medium text-[#E2E8F0] transition hover:border-[#38BDF8]/70 hover:bg-[#38BDF8]/15 focus-visible:outline-2 focus-visible:outline-[#38BDF8]"
        >
          <span className="flex items-center gap-2">
            <BookOpen className="h-3.5 w-3.5 text-[#38BDF8]" />
            <span>中英术语速查</span>
          </span>
          <span className="font-mono-num rounded border border-[#1E293B] bg-[#070B14] px-1.5 py-0.5 text-[10px] text-[#94A3B8]">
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
                    ? 'border border-[#38BDF8]/40 bg-[#38BDF8]/12 font-semibold text-[#E2E8F0]'
                    : 'border border-transparent text-[#E2E8F0]/80 hover:bg-[#162033] hover:text-[#E2E8F0]'
                }`}
              >
                <span
                  className={`font-mono-num text-[11px] ${isActive ? 'text-[#38BDF8]' : 'text-[#94A3B8]'}`}
                >
                  {item.number}
                </span>
                <span className="truncate">{item.shortTitle}</span>
              </a>
              <a
                href={`#${item.labAnchor}`}
                className="font-mono-num ml-8 flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] text-[#94A3B8] transition hover:bg-[#162033] hover:text-[#38BDF8]"
              >
                <Compass className="h-3 w-3 text-[#94A3B8]/80" />
                {item.labId} 交互实验
              </a>
              {item.extraLabs?.map((extra) => (
                <a
                  key={extra.labAnchor}
                  href={`#${extra.labAnchor}`}
                  className="font-mono-num ml-8 flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] text-[#94A3B8] transition hover:bg-[#162033] hover:text-[#38BDF8]"
                >
                  <Compass className="h-3 w-3 text-[#94A3B8]/80" />
                  {extra.labId} 交互实验
                </a>
              ))}
            </div>
          );
        })}

        <div className="pt-3">
          <a
            href="#appendix-reference"
            className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs text-[#94A3B8] transition hover:bg-[#162033] hover:text-[#E2E8F0]"
          >
            <span className="font-mono-num text-[11px] text-[#94A3B8]/80">REF</span>
            物理常数与 ICD 标准附录
          </a>
        </div>
      </nav>

      <div className="border-t border-[#1E293B] px-5 py-3 text-[11px] text-[#94A3B8]">
        <div className="flex items-center justify-between">
          <span>GPS · BDS-3 · GLO · GAL</span>
          <span className="inline-flex items-center gap-1 text-[#10B981]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
            全离线仿真
          </span>
        </div>
      </div>
    </aside>
  );
}

export function MobileTopBar({ activeId, progress, glossaryOpen, onOpenGlossary }: SidebarProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const closeDrawerButtonRef = useRef<HTMLButtonElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const skipDrawerRestoreRef = useRef(false);

  // 术语弹窗打开（含 Ctrl+K 触发）时自动收起移动抽屉，避免双浮层叠层
  useEffect(() => {
    if (glossaryOpen && drawerOpen) {
      skipDrawerRestoreRef.current = true;
      setDrawerOpen(false);
    }
  }, [glossaryOpen, drawerOpen]);

  useEffect(() => {
    if (!drawerOpen) return;

    skipDrawerRestoreRef.current = false;
    closeDrawerButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (!skipDrawerRestoreRef.current && menuButtonRef.current?.isConnected) {
        menuButtonRef.current.focus({ preventScroll: true });
      }
    };
  }, [drawerOpen]);

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[#1E293B] bg-[#070B14]/95 backdrop-blur lg:hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <a href="#top" className="flex items-center gap-2">
            <Satellite className="h-5 w-5 text-[#38BDF8]" />
            <span className="text-sm font-bold text-[#E2E8F0]">GNSS 工程交互指南</span>
          </a>
          <div className="flex items-center gap-2">
            <span className="font-mono-num text-xs text-[#38BDF8]">{Math.round(progress)}%</span>
            <button
              type="button"
              onClick={onOpenGlossary}
              aria-label="打开 GNSS 中英术语速查"
              aria-haspopup="dialog"
              aria-expanded={glossaryOpen}
              data-testid="glossary-open-mobile"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#38BDF8]/35 bg-[#162033] px-2.5 text-xs font-medium text-[#E2E8F0] transition hover:border-[#38BDF8]/70 hover:bg-[#38BDF8]/15 focus-visible:outline-2 focus-visible:outline-[#38BDF8]"
            >
              <BookOpen className="h-3.5 w-3.5 text-[#38BDF8]" />
              <span>术语</span>
            </button>
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="打开章节目录"
              aria-expanded={drawerOpen}
              data-testid="mobile-menu-open"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#1E293B] bg-[#162033] text-[#E2E8F0] focus-visible:outline-2 focus-visible:outline-[#38BDF8]"
            >
              <Menu className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="h-0.5 w-full bg-[#1E293B]">
          <div
            className="h-full bg-gradient-to-r from-[#38BDF8] to-[#10B981] transition-[width] duration-150"
            style={{ width: `${progress}%` }}
          />
        </div>
      </header>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="章节导航抽屉">
          <div
            className="fixed inset-0 bg-[#070B14]/80 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-[#1E293B] bg-[#0F172A] p-4 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#1E293B] pb-3">
              <span className="text-sm font-semibold text-[#E2E8F0]">章节目录</span>
              <button
                ref={closeDrawerButtonRef}
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="关闭目录"
                className="rounded-lg border border-[#1E293B] bg-[#162033] p-1.5 text-[#94A3B8] hover:text-[#E2E8F0] focus-visible:outline-2 focus-visible:outline-[#38BDF8]"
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
                      onClick={() => {
                        skipDrawerRestoreRef.current = true;
                        setDrawerOpen(false);
                      }}
                      className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm ${
                        isActive
                          ? 'border border-[#38BDF8]/40 bg-[#38BDF8]/15 font-semibold text-[#E2E8F0]'
                          : 'text-[#E2E8F0]/80 hover:bg-[#162033]'
                      }`}
                    >
                      <span className="font-mono-num text-xs text-[#38BDF8]">{item.number}</span>
                      <span>{item.shortTitle}</span>
                    </a>
                    <a
                      href={`#${item.labAnchor}`}
                      onClick={() => {
                        skipDrawerRestoreRef.current = true;
                        setDrawerOpen(false);
                      }}
                      className="font-mono-num ml-8 block py-1 text-xs text-[#94A3B8] hover:text-[#38BDF8]"
                    >
                      ↳ {item.labId} 交互实验
                    </a>
                    {item.extraLabs?.map((extra) => (
                      <a
                        key={extra.labAnchor}
                        href={`#${extra.labAnchor}`}
                        onClick={() => {
                          skipDrawerRestoreRef.current = true;
                          setDrawerOpen(false);
                        }}
                        className="font-mono-num ml-8 block py-1 text-xs text-[#94A3B8] hover:text-[#38BDF8]"
                      >
                        ↳ {extra.labId} 交互实验
                      </a>
                    ))}
                  </div>
                );
              })}
              <div className="mt-3 border-t border-[#1E293B] pt-3">
                <button
                  type="button"
                  onClick={() => {
                    skipDrawerRestoreRef.current = true;
                    setDrawerOpen(false);
                    onOpenGlossary();
                  }}
                  data-testid="glossary-open-drawer"
                  className="flex w-full items-center justify-between rounded-xl border border-[#38BDF8]/35 bg-[#162033] px-3 py-2.5 text-xs font-medium text-[#E2E8F0] transition hover:border-[#38BDF8]/70 hover:bg-[#38BDF8]/15 focus-visible:outline-2 focus-visible:outline-[#38BDF8]"
                >
                  <span className="flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-[#38BDF8]" />
                    <span>GNSS 中英术语速查</span>
                  </span>
                  <span className="font-mono-num text-[11px] text-[#38BDF8]">{GLOSSARY_TERMS.length} 条</span>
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
