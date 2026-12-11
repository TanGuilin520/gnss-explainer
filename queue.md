# 任务队列（queue.md）

- [x] **T1｜LAB-02 遥测复制与 DOP 边界单测**（PR: https://github.com/TanGuilin520/gnss-explainer/pull/1）
  - 分支：`feat/lab02-dop-copy`
  - 改动范围：仅允许改动 `src/components/labs/Lab02DopCalculator.tsx` 和 `src/sim/__tests__/sim.test.ts`
  - 需求：
    1. 参考 LAB-01 交互，在 LAB-02 遥测区增加「复制 DOP 遥测摘要」按钮（含“已复制”提示与清理逻辑）；
    2. 在 `sim.test.ts` 补充至少 3 个 DOP 极端几何单元测试（如卫星共线/奇异矩阵、卫星数 < 4、低仰角高 DOP 告警）。
  - 验收：`npm test`、`npm run build` 全过；浏览器验证复制按钮正常且无控制台报错。

- [x] **T2｜全局键盘快捷导航与快捷键帮助浮层**（PR: https://github.com/TanGuilin520/gnss-explainer/pull/2）
  - 分支：`feat/keyboard-nav`
  - 改动范围：新增 `src/hooks/useKeyboardNav.ts`、对应单元测试及 `src/components/common/ShortcutHelpModal.tsx`，仅在 `src/App.tsx` 挂载（禁止修改 `Lab02DopCalculator.tsx` 和 `sim.test.ts`）
  - 需求：
    1. 支持按 `1`~`6` 跳转到第 1~6 章，按 `?` 开关快捷键说明浮层，按 `Esc` 关闭浮层；
    2. 在输入框/文本域聚焦时严禁误触发快捷键，遵循 `AGENTS.md` 深空暗色风规范。
  - 验收：`npm test`、`npm run build` 全过；浏览器验证按键跳转与浮层开关正常且无控制台报错。
