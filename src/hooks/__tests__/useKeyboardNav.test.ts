import { describe, expect, it, vi } from 'vitest';
import { CHAPTER_NAV_ITEMS } from '../../components/layout/Navigation';
import {
  DEFAULT_CHAPTER_IDS,
  attachKeyboardNavListener,
  getScrollBehavior,
  isEditableTarget,
  resolveKeyboardNavAction,
  scrollToChapter,
  type EditableTargetLike,
} from '../useKeyboardNav';

describe('useKeyboardNav — 核心纯函数与事件分发', () => {
  it('默认章节 ID 列表应与 Navigation 中的第 1~6 章完全一致', () => {
    expect(DEFAULT_CHAPTER_IDS).toEqual(CHAPTER_NAV_ITEMS.map((item) => item.id));
    expect(DEFAULT_CHAPTER_IDS).toHaveLength(6);
  });

  describe('1~6 章节快捷跳转', () => {
    it.each([
      ['1', 0, 'ch-1-trilateration'],
      ['2', 1, 'ch-2-dop'],
      ['3', 2, 'ch-3-constellations'],
      ['4', 3, 'ch-4-signals'],
      ['5', 4, 'ch-5-errors'],
      ['6', 5, 'ch-6-rtk-ppp'],
    ])('按下数字键 %s 应映射到第 %d 索引章节 %s', (key, expectedIndex, expectedId) => {
      const action = resolveKeyboardNavAction({ key }, { helpOpen: false });
      expect(action).toEqual({
        type: 'jump-chapter',
        chapterIndex: expectedIndex,
        chapterId: expectedId,
      });
    });

    it('支持自定义 chapterIds 映射表', () => {
      const action = resolveKeyboardNavAction(
        { key: '2' },
        { helpOpen: false, chapterIds: ['a', 'b', 'c'] },
      );
      expect(action).toEqual({ type: 'jump-chapter', chapterIndex: 1, chapterId: 'b' });

      const outOfRange = resolveKeyboardNavAction(
        { key: '4' },
        { helpOpen: false, chapterIds: ['a', 'b', 'c'] },
      );
      expect(outOfRange).toEqual({ type: 'none' });
    });
  });

  describe('? 开关帮助浮层与 Esc 关闭浮层', () => {
    it('按 ?（含 Shift+/ 产生的 shiftKey: true）应返回 toggle-help', () => {
      expect(resolveKeyboardNavAction({ key: '?', shiftKey: true }, { helpOpen: false })).toEqual({
        type: 'toggle-help',
      });
      expect(resolveKeyboardNavAction({ key: '?', shiftKey: true }, { helpOpen: true })).toEqual({
        type: 'toggle-help',
      });
      expect(resolveKeyboardNavAction({ key: '?', shiftKey: false }, { helpOpen: false })).toEqual({
        type: 'toggle-help',
      });
    });

    it('按 Escape 在浮层打开时返回 close-help，在浮层关闭时无副作用（none）', () => {
      expect(resolveKeyboardNavAction({ key: 'Escape' }, { helpOpen: true })).toEqual({
        type: 'close-help',
      });
      expect(resolveKeyboardNavAction({ key: 'Escape' }, { helpOpen: false })).toEqual({
        type: 'none',
      });
    });
  });

  describe('输入聚焦防护（isEditableTarget 与按键拦截）', () => {
    it('识别 input / textarea / select（大小写无关）与 select 后代 option', () => {
      expect(isEditableTarget({ tagName: 'INPUT' })).toBe(true);
      expect(isEditableTarget({ tagName: 'input' })).toBe(true);
      expect(isEditableTarget({ tagName: 'TEXTAREA' })).toBe(true);
      expect(isEditableTarget({ tagName: 'SELECT' })).toBe(true);
      expect(
        isEditableTarget({
          tagName: 'OPTION',
          parentElement: { tagName: 'SELECT' },
        }),
      ).toBe(true);
    });

    it('识别 contenteditable 自身及其任意深层后代节点', () => {
      expect(isEditableTarget({ tagName: 'DIV', isContentEditable: true })).toBe(true);
      expect(
        isEditableTarget({
          tagName: 'DIV',
          getAttribute: (name: string) => (name === 'contenteditable' ? '' : null),
        }),
      ).toBe(true);
      expect(
        isEditableTarget({
          tagName: 'DIV',
          getAttribute: (name: string) => (name === 'contenteditable' ? 'true' : null),
        }),
      ).toBe(true);
      expect(
        isEditableTarget({
          tagName: 'DIV',
          getAttribute: (name: string) => (name === 'contenteditable' ? 'plaintext-only' : null),
        }),
      ).toBe(true);
      expect(isEditableTarget({ tagName: 'DIV', contentEditable: 'true' })).toBe(true);

      // 后代文本节点 / 内联元素位于 contenteditable 祖先内部
      const editableHost: EditableTargetLike = {
        tagName: 'DIV',
        getAttribute: (name) => (name === 'contenteditable' ? 'true' : null),
      };
      const innerSpan: EditableTargetLike = {
        tagName: 'SPAN',
        parentElement: editableHost,
      };
      const textNodeLike: EditableTargetLike = {
        parentNode: innerSpan,
      };
      expect(isEditableTarget(innerSpan)).toBe(true);
      expect(isEditableTarget(textNodeLike)).toBe(true);

      // contenteditable="false" 显式覆盖祖先可编辑态时不应误判为可编辑
      const readonlyChild: EditableTargetLike = {
        tagName: 'SPAN',
        getAttribute: (name) => (name === 'contenteditable' ? 'false' : null),
        parentElement: editableHost,
      };
      expect(isEditableTarget(readonlyChild)).toBe(false);
    });

    it('普通非输入元素、空值及循环引用安全返回 false', () => {
      expect(isEditableTarget(null)).toBe(false);
      expect(isEditableTarget(undefined)).toBe(false);
      expect(isEditableTarget({ tagName: 'DIV' })).toBe(false);
      expect(isEditableTarget({ tagName: 'BUTTON' })).toBe(false);
      expect(isEditableTarget({ tagName: 'A' })).toBe(false);
      expect(isEditableTarget({ tagName: 'BODY' })).toBe(false);

      const cyclic: EditableTargetLike = { tagName: 'DIV' };
      cyclic.parentElement = cyclic;
      expect(isEditableTarget(cyclic)).toBe(false);
    });

    it('焦点位于输入控件或可编辑区时严禁触发 1~6、? 或 Escape', () => {
      const targets: EditableTargetLike[] = [
        { tagName: 'INPUT' },
        { tagName: 'TEXTAREA' },
        { tagName: 'SELECT' },
        { tagName: 'SPAN', parentElement: { tagName: 'DIV', isContentEditable: true } },
      ];

      for (const target of targets) {
        expect(resolveKeyboardNavAction({ key: '1', target }, { helpOpen: false })).toEqual({
          type: 'none',
        });
        expect(
          resolveKeyboardNavAction({ key: '?', shiftKey: true, target }, { helpOpen: false }),
        ).toEqual({
          type: 'none',
        });
        expect(resolveKeyboardNavAction({ key: 'Escape', target }, { helpOpen: true })).toEqual({
          type: 'none',
        });
      }

      // 即使 event.target 不是输入控件（例如 window 派发），只要 activeElement 聚焦输入控件也应拦截
      expect(
        resolveKeyboardNavAction(
          { key: '3', target: { tagName: 'BODY' }, activeElement: { tagName: 'INPUT' } },
          { helpOpen: false },
        ),
      ).toEqual({ type: 'none' });
    });
  });

  describe('修饰键、输入法组合态、已拦截事件与无关按键防护', () => {
    it('带 Ctrl / Meta / Alt 修饰键时严禁触发任何快捷键', () => {
      for (const key of ['1', '3', '6', '?', 'Escape']) {
        expect(resolveKeyboardNavAction({ key, ctrlKey: true }, { helpOpen: true })).toEqual({
          type: 'none',
        });
        expect(resolveKeyboardNavAction({ key, metaKey: true }, { helpOpen: true })).toEqual({
          type: 'none',
        });
        expect(resolveKeyboardNavAction({ key, altKey: true }, { helpOpen: true })).toEqual({
          type: 'none',
        });
      }
    });

    it('isComposing、IME keyCode 229 / Process、defaultPrevented、repeat 或 enabled=false 时均忽略', () => {
      expect(resolveKeyboardNavAction({ key: '2', isComposing: true }, { helpOpen: false })).toEqual(
        { type: 'none' },
      );
      expect(
        resolveKeyboardNavAction({ key: '?', shiftKey: true, isComposing: true }, { helpOpen: false }),
      ).toEqual({ type: 'none' });

      // 兼容 Safari/旧版 IME：isComposing 为 false 但 keyCode === 229 或 key === 'Process'
      expect(
        resolveKeyboardNavAction({ key: '1', keyCode: 229, isComposing: false }, { helpOpen: false }),
      ).toEqual({ type: 'none' });
      expect(
        resolveKeyboardNavAction(
          { key: '?', shiftKey: true, keyCode: 229, isComposing: false },
          { helpOpen: false },
        ),
      ).toEqual({ type: 'none' });
      expect(
        resolveKeyboardNavAction(
          { key: 'Escape', keyCode: 229, isComposing: false },
          { helpOpen: true },
        ),
      ).toEqual({ type: 'none' });
      expect(
        resolveKeyboardNavAction({ key: 'Process', isComposing: false }, { helpOpen: true }),
      ).toEqual({ type: 'none' });

      expect(
        resolveKeyboardNavAction({ key: '4', defaultPrevented: true }, { helpOpen: false }),
      ).toEqual({ type: 'none' });
      expect(
        resolveKeyboardNavAction({ key: 'Escape', defaultPrevented: true }, { helpOpen: true }),
      ).toEqual({ type: 'none' });
      expect(
        resolveKeyboardNavAction({ key: '?', shiftKey: true, repeat: true }, { helpOpen: false }),
      ).toEqual({ type: 'none' });
      expect(
        resolveKeyboardNavAction({ key: '1' }, { helpOpen: false, enabled: false }),
      ).toEqual({ type: 'none' });
    });

    it('Shift + Escape 与 Shift + 1~6（含 ! 等符号）严格拦截，仅 ? 允许 shiftKey', () => {
      expect(
        resolveKeyboardNavAction({ key: 'Escape', shiftKey: true }, { helpOpen: true }),
      ).toEqual({ type: 'none' });

      for (const digit of ['1', '2', '3', '4', '5', '6']) {
        expect(
          resolveKeyboardNavAction({ key: digit, shiftKey: true }, { helpOpen: false }),
        ).toEqual({ type: 'none' });
      }
      expect(resolveKeyboardNavAction({ key: '!', shiftKey: true }, { helpOpen: false })).toEqual({
        type: 'none',
      });
      expect(resolveKeyboardNavAction({ key: '?', shiftKey: true }, { helpOpen: false })).toEqual({
        type: 'toggle-help',
      });
    });

    it('无关按键（0、7~9、字母、斜杠、方向键等）返回 none', () => {
      for (const key of ['0', '7', '8', '9', '/', '!', 'a', 'k', 'Enter', ' ', 'ArrowDown', 'F1']) {
        expect(resolveKeyboardNavAction({ key }, { helpOpen: false })).toEqual({ type: 'none' });
      }
    });
  });

  describe('滚动定位与 prefers-reduced-motion 支持', () => {
    it('getScrollBehavior 正确映射减弱动态偏好', () => {
      expect(getScrollBehavior(false)).toBe('smooth');
      expect(getScrollBehavior(true)).toBe('auto');
    });

    it('scrollToChapter 根据 prefers-reduced-motion 调用 scrollIntoView', () => {
      const scrollIntoView = vi.fn();
      const mockDoc = {
        getElementById: vi.fn((id: string) =>
          id === 'ch-3-constellations' ? ({ scrollIntoView } as unknown as HTMLElement) : null,
        ),
      };

      const okSmooth = scrollToChapter('ch-3-constellations', {
        doc: mockDoc,
        win: { matchMedia: () => ({ matches: false }) },
      });
      expect(okSmooth).toBe(true);
      expect(scrollIntoView).toHaveBeenLastCalledWith({ behavior: 'smooth', block: 'start' });

      const okReduced = scrollToChapter('ch-3-constellations', {
        doc: mockDoc,
        win: { matchMedia: () => ({ matches: true }) },
      });
      expect(okReduced).toBe(true);
      expect(scrollIntoView).toHaveBeenLastCalledWith({ behavior: 'auto', block: 'start' });

      const missing = scrollToChapter('non-existent', {
        doc: mockDoc,
        win: { matchMedia: () => ({ matches: false }) },
      });
      expect(missing).toBe(false);
    });
  });

  describe('事件监听生命周期与无闭包过期验证', () => {
    it('动态读取最新 helpOpen 状态，并在卸载后彻底解绑监听', () => {
      const listeners = new Set<(event: KeyboardEvent) => void>();
      const mockWindow = {
        addEventListener: vi.fn((_type: 'keydown', fn: (event: KeyboardEvent) => void) => {
          listeners.add(fn);
        }),
        removeEventListener: vi.fn((_type: 'keydown', fn: (event: KeyboardEvent) => void) => {
          listeners.delete(fn);
        }),
      };

      let helpOpen = false;
      const onToggleHelp = vi.fn(() => {
        helpOpen = !helpOpen;
      });
      const onCloseHelp = vi.fn(() => {
        helpOpen = false;
      });
      const onJumpChapter = vi.fn();

      const detach = attachKeyboardNavListener(mockWindow, () => ({
        helpOpen,
        onToggleHelp,
        onCloseHelp,
        onJumpChapter,
        getActiveElement: () => ({ tagName: 'BODY' }),
      }));

      const dispatch = (init: Partial<KeyboardEvent>) => {
        const preventDefault = vi.fn();
        const evt = {
          key: '',
          keyCode: 0,
          ctrlKey: false,
          metaKey: false,
          altKey: false,
          shiftKey: false,
          isComposing: false,
          defaultPrevented: false,
          repeat: false,
          target: { tagName: 'BODY' },
          preventDefault,
          ...init,
        } as unknown as KeyboardEvent;
        for (const fn of listeners) {
          fn(evt);
        }
        return { preventDefault };
      };

      // 初始浮层关闭时按 Esc 不触发关闭也不拦截默认行为
      const escWhileClosed = dispatch({ key: 'Escape' });
      expect(onCloseHelp).not.toHaveBeenCalled();
      expect(escWhileClosed.preventDefault).not.toHaveBeenCalled();

      // 按 ? 打开浮层
      const openHelp = dispatch({ key: '?', shiftKey: true });
      expect(onToggleHelp).toHaveBeenCalledTimes(1);
      expect(openHelp.preventDefault).toHaveBeenCalledTimes(1);
      expect(helpOpen).toBe(true);

      // 浮层打开后按 Esc 应感知最新 helpOpen 状态并关闭
      const escWhileOpen = dispatch({ key: 'Escape' });
      expect(onCloseHelp).toHaveBeenCalledTimes(1);
      expect(escWhileOpen.preventDefault).toHaveBeenCalledTimes(1);
      expect(helpOpen).toBe(false);

      // 按 5 跳转到第 5 章
      const jump5 = dispatch({ key: '5' });
      expect(onJumpChapter).toHaveBeenCalledWith('ch-5-errors', 4);
      expect(jump5.preventDefault).toHaveBeenCalledTimes(1);

      // 透传 keyCode === 229 时不触发也不阻止默认行为
      const imeEvt = dispatch({ key: '2', keyCode: 229, isComposing: false });
      expect(onJumpChapter).toHaveBeenCalledTimes(1);
      expect(imeEvt.preventDefault).not.toHaveBeenCalled();

      // 卸载清理后不再响应任何按键
      detach();
      expect(mockWindow.removeEventListener).toHaveBeenCalledTimes(1);
      expect(listeners.size).toBe(0);

      dispatch({ key: '1' });
      dispatch({ key: '?', shiftKey: true });
      expect(onJumpChapter).toHaveBeenCalledTimes(1);
      expect(onToggleHelp).toHaveBeenCalledTimes(1);
    });

    it('enabled 动态切换（true -> false -> true）正确屏蔽与恢复，且非 HTMLElement 目标不报错', () => {
      const listeners = new Set<(event: KeyboardEvent) => void>();
      const mockWindow = {
        addEventListener: vi.fn((_type: 'keydown', fn: (event: KeyboardEvent) => void) => {
          listeners.add(fn);
        }),
        removeEventListener: vi.fn((_type: 'keydown', fn: (event: KeyboardEvent) => void) => {
          listeners.delete(fn);
        }),
      };

      let enabled = true;
      let helpOpen = true;
      let activeElement: unknown = null;
      const onToggleHelp = vi.fn(() => {
        helpOpen = !helpOpen;
      });
      const onCloseHelp = vi.fn(() => {
        helpOpen = false;
      });
      const onJumpChapter = vi.fn();

      const detach = attachKeyboardNavListener(mockWindow, () => ({
        enabled,
        helpOpen,
        onToggleHelp,
        onCloseHelp,
        onJumpChapter,
        getActiveElement: () => activeElement,
      }));

      const dispatch = (init: Omit<Partial<KeyboardEvent>, 'target'> & { target?: unknown }) => {
        const preventDefault = vi.fn();
        const evt = {
          key: '',
          keyCode: 0,
          ctrlKey: false,
          metaKey: false,
          altKey: false,
          shiftKey: false,
          isComposing: false,
          defaultPrevented: false,
          repeat: false,
          target: {},
          preventDefault,
          ...init,
        } as unknown as KeyboardEvent;
        for (const fn of listeners) {
          fn(evt);
        }
        return { preventDefault };
      };

      // enabled=true 且非 HTMLElement 目标（window/document/纯文本节点对象，无 tagName）应正常工作且不抛错
      const nonElementTargets: unknown[] = [
        {}, // 模拟 window / document（无 tagName）
        { nodeType: 3, parentNode: { nodeType: 9 } }, // 模拟普通文本节点
        null,
      ];
      activeElement = {};
      for (const target of nonElementTargets) {
        expect(() => dispatch({ key: '2', target })).not.toThrow();
      }
      expect(onJumpChapter).toHaveBeenCalledTimes(3);

      // 切换 enabled=false（如 GlossaryModal 打开）后，1~6、?、Escape 全部静默且不调用 preventDefault
      enabled = false;
      helpOpen = true;
      const blocked1 = dispatch({ key: '3', target: {} });
      const blockedHelp = dispatch({ key: '?', shiftKey: true, target: {} });
      const blockedEsc = dispatch({ key: 'Escape', target: {} });
      expect(onJumpChapter).toHaveBeenCalledTimes(3);
      expect(onToggleHelp).not.toHaveBeenCalled();
      expect(onCloseHelp).not.toHaveBeenCalled();
      expect(blocked1.preventDefault).not.toHaveBeenCalled();
      expect(blockedHelp.preventDefault).not.toHaveBeenCalled();
      expect(blockedEsc.preventDefault).not.toHaveBeenCalled();

      // 切回 enabled=true 后立即恢复响应
      enabled = true;
      const resumedJump = dispatch({ key: '4', target: { nodeType: 9 } });
      expect(onJumpChapter).toHaveBeenLastCalledWith('ch-4-signals', 3);
      expect(resumedJump.preventDefault).toHaveBeenCalledTimes(1);

      const resumedEsc = dispatch({ key: 'Escape', target: {} });
      expect(onCloseHelp).toHaveBeenCalledTimes(1);
      expect(resumedEsc.preventDefault).toHaveBeenCalledTimes(1);

      const resumedToggle = dispatch({ key: '?', shiftKey: true, target: {} });
      expect(onToggleHelp).toHaveBeenCalledTimes(1);
      expect(resumedToggle.preventDefault).toHaveBeenCalledTimes(1);

      detach();
    });
  });
});
