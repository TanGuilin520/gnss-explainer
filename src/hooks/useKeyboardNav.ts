import { useEffect, useLayoutEffect, useRef } from 'react';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export const DEFAULT_CHAPTER_IDS = [
  'ch-1-trilateration',
  'ch-2-dop',
  'ch-3-constellations',
  'ch-4-signals',
  'ch-5-errors',
  'ch-6-rtk-ppp',
] as const;

const EDITABLE_TAG_NAMES = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
const MAX_ANCESTOR_DEPTH = 64;
const IME_PROCESS_KEY_CODE = 229;

export interface EditableTargetLike {
  tagName?: unknown;
  isContentEditable?: unknown;
  contentEditable?: unknown;
  getAttribute?: (name: string) => string | null;
  parentElement?: EditableTargetLike | null;
  parentNode?: EditableTargetLike | null;
}

export interface KeyboardNavEventLike {
  key: string;
  keyCode?: number;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  isComposing?: boolean;
  defaultPrevented?: boolean;
  repeat?: boolean;
  target?: unknown;
  activeElement?: unknown;
}

export type KeyboardNavAction =
  | { type: 'jump-chapter'; chapterIndex: number; chapterId: string }
  | { type: 'toggle-help' }
  | { type: 'close-help' }
  | { type: 'none' };

export interface ResolveKeyboardNavOptions {
  helpOpen: boolean;
  chapterIds?: readonly string[];
  enabled?: boolean;
}

function isObjectLike(value: unknown): value is EditableTargetLike {
  return typeof value === 'object' && value !== null;
}

function parseContentEditableState(node: EditableTargetLike): 'editable' | 'not-editable' | 'inherit' {
  if (typeof node.getAttribute === 'function') {
    const attr = node.getAttribute('contenteditable');
    if (attr !== null && attr !== undefined) {
      const normalized = attr.trim().toLowerCase();
      if (normalized === '' || normalized === 'true' || normalized === 'plaintext-only') {
        return 'editable';
      }
      if (normalized === 'false') {
        return 'not-editable';
      }
    }
  }

  if (typeof node.contentEditable === 'string') {
    const normalized = node.contentEditable.trim().toLowerCase();
    if (normalized === 'true' || normalized === 'plaintext-only') {
      return 'editable';
    }
    if (normalized === 'false') {
      return 'not-editable';
    }
  }

  if (typeof node.isContentEditable === 'boolean') {
    return node.isContentEditable ? 'editable' : 'inherit';
  }

  return 'inherit';
}

/**
 * 判断事件目标或当前聚焦元素是否位于输入控件或可编辑区域内（含后代节点）
 */
export function isEditableTarget(target: unknown): boolean {
  if (!isObjectLike(target)) {
    return false;
  }

  let current: EditableTargetLike | null | undefined = target;
  let depth = 0;
  let explicitNotEditable = false;

  while (current && depth < MAX_ANCESTOR_DEPTH) {
    if (typeof current.tagName === 'string') {
      const tag = current.tagName.toUpperCase();
      if (EDITABLE_TAG_NAMES.has(tag)) {
        return true;
      }
    }

    if (!explicitNotEditable) {
      const ceState = parseContentEditableState(current);
      if (ceState === 'editable') {
        return true;
      }
      if (ceState === 'not-editable') {
        explicitNotEditable = true;
      }
    }

    const nextParent: EditableTargetLike | null = isObjectLike(current.parentElement)
      ? current.parentElement
      : isObjectLike(current.parentNode)
        ? current.parentNode
        : null;

    if (nextParent === current) {
      break;
    }

    current = nextParent;
    depth += 1;
  }

  return false;
}

/**
 * 纯函数按键分发器：将键盘事件映射为确定性的导航/浮层动作，便于 Node 环境单测
 */
export function resolveKeyboardNavAction(
  event: KeyboardNavEventLike,
  options: ResolveKeyboardNavOptions,
): KeyboardNavAction {
  if (options.enabled === false) {
    return { type: 'none' };
  }

  if (
    event.defaultPrevented ||
    event.isComposing ||
    event.keyCode === IME_PROCESS_KEY_CODE ||
    event.key === 'Process' ||
    event.repeat
  ) {
    return { type: 'none' };
  }

  if (isEditableTarget(event.target) || isEditableTarget(event.activeElement)) {
    return { type: 'none' };
  }

  // 忽略带 Ctrl / Meta / Alt 修饰键的组合按键；仅 '?' 允许携带 Shift
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return { type: 'none' };
  }

  const { key } = event;

  if (key === 'Escape') {
    if (event.shiftKey) {
      return { type: 'none' };
    }
    return options.helpOpen ? { type: 'close-help' } : { type: 'none' };
  }

  if (key === '?') {
    return { type: 'toggle-help' };
  }

  if (!event.shiftKey && key.length === 1 && key >= '1' && key <= '6') {
    const chapterIds = options.chapterIds ?? DEFAULT_CHAPTER_IDS;
    const chapterIndex = Number(key) - 1;
    const chapterId = chapterIds[chapterIndex];
    if (chapterId) {
      return { type: 'jump-chapter', chapterIndex, chapterId };
    }
  }

  return { type: 'none' };
}

/**
 * 根据系统减弱动态偏好返回滚动行为
 */
export function getScrollBehavior(prefersReducedMotion: boolean): ScrollBehavior {
  return prefersReducedMotion ? 'auto' : 'smooth';
}

export interface ScrollToChapterDeps {
  doc?: Pick<Document, 'getElementById'>;
  win?: {
    matchMedia?: (query: string) => { matches: boolean };
  };
}

/**
 * 按章节 DOM id 定位滚动，尊重 prefers-reduced-motion
 */
export function scrollToChapter(chapterId: string, deps?: ScrollToChapterDeps): boolean {
  const doc = deps?.doc ?? (typeof document !== 'undefined' ? document : undefined);
  if (!doc) {
    return false;
  }

  const element = doc.getElementById(chapterId);
  if (!element) {
    return false;
  }

  const win = deps?.win ?? (typeof window !== 'undefined' ? window : undefined);
  const prefersReducedMotion = Boolean(
    win?.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );

  element.scrollIntoView({
    behavior: getScrollBehavior(prefersReducedMotion),
    block: 'start',
  });

  return true;
}

export interface KeyboardNavEventSource {
  addEventListener: (type: 'keydown', listener: (event: KeyboardEvent) => void) => void;
  removeEventListener: (type: 'keydown', listener: (event: KeyboardEvent) => void) => void;
}

export interface KeyboardNavHandlers {
  helpOpen: boolean;
  enabled?: boolean;
  chapterIds?: readonly string[];
  onToggleHelp: () => void;
  onCloseHelp: () => void;
  onJumpChapter: (chapterId: string, chapterIndex: number) => void;
  getActiveElement?: () => unknown;
}

/**
 * 绑定全局 keydown 监听并返回卸载清理函数（无闭包过期问题）
 */
export function attachKeyboardNavListener(
  eventSource: KeyboardNavEventSource,
  getHandlers: () => KeyboardNavHandlers,
): () => void {
  const handleKeyDown = (event: KeyboardEvent) => {
    const handlers = getHandlers();
    const activeElement = handlers.getActiveElement
      ? handlers.getActiveElement()
      : typeof document !== 'undefined'
        ? document.activeElement
        : null;

    const action = resolveKeyboardNavAction(
      {
        key: event.key,
        keyCode: event.keyCode,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        altKey: event.altKey,
        shiftKey: event.shiftKey,
        isComposing: event.isComposing,
        defaultPrevented: event.defaultPrevented,
        repeat: event.repeat,
        target: event.target,
        activeElement,
      },
      {
        helpOpen: handlers.helpOpen,
        chapterIds: handlers.chapterIds,
        enabled: handlers.enabled,
      },
    );

    if (action.type === 'none') {
      return;
    }

    event.preventDefault();

    if (action.type === 'toggle-help') {
      handlers.onToggleHelp();
      return;
    }

    if (action.type === 'close-help') {
      handlers.onCloseHelp();
      return;
    }

    if (action.type === 'jump-chapter') {
      handlers.onJumpChapter(action.chapterId, action.chapterIndex);
    }
  };

  eventSource.addEventListener('keydown', handleKeyDown);
  return () => {
    eventSource.removeEventListener('keydown', handleKeyDown);
  };
}

export interface UseKeyboardNavOptions {
  helpOpen: boolean;
  onToggleHelp: () => void;
  onCloseHelp: () => void;
  onJumpChapter?: (chapterId: string, chapterIndex: number) => void;
  chapterIds?: readonly string[];
  enabled?: boolean;
}

/**
 * 全局键盘快捷导航 Hook：
 * - 1~6 跳转至第 1~6 章（尊重 prefers-reduced-motion）
 * - ? 开关快捷键帮助浮层
 * - Esc 关闭快捷键帮助浮层
 * - 输入/可编辑控件聚焦、IME 组合态或 enabled=false 时自动屏蔽
 */
export function useKeyboardNav(options: UseKeyboardNavOptions): void {
  const optionsRef = useRef(options);

  useIsomorphicLayoutEffect(() => {
    optionsRef.current = options;
  });

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    return attachKeyboardNavListener(window, () => {
      const current = optionsRef.current;
      return {
        helpOpen: current.helpOpen,
        enabled: current.enabled,
        chapterIds: current.chapterIds,
        onToggleHelp: current.onToggleHelp,
        onCloseHelp: current.onCloseHelp,
        onJumpChapter: (chapterId, chapterIndex) => {
          if (current.onJumpChapter) {
            current.onJumpChapter(chapterId, chapterIndex);
          } else {
            if (current.helpOpen) {
              current.onCloseHelp();
            }
            scrollToChapter(chapterId);
          }
        },
      };
    });
  }, []);
}
