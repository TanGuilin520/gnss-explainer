# AGENTS.md — GNSS Explainer 开发指南

面向本仓库（全离线 GNSS 原理交互式长文）的协作与改动约定，详细规格与验收标准见 `spec.md`。

## 1. 技术栈与目录结构
- **技术栈**：React 19 + TypeScript 5（`strict`）、Vite 6、Tailwind CSS 4、原生 `three`（`Lab03` 独立拆包）、Canvas 2D / SVG、`katex`（本地离线字体）、`lucide-react`、Vitest。
- **架构约束**：纯前端静态 SPA，100% 离线运行（严禁外部 CDN、在线星历或外网资源请求）。
- **目录结构**：
  - `spec.md`：产品规格、视觉 Design Tokens 与验收标准（`AC-*`）。
  - `src/sim/`：无 DOM 依赖的纯 TS 解析仿真引擎（`constants`/`matrix`/`trilateration`/`dop`/`orbits`/`prnCode`/`errorBudget`/`rtk`）与 `__tests__/sim.test.ts`。
  - `src/data/`：四大星座元数据（`constellations.ts`）、离线海岸线（`coastline.ts`）、工况预设（`presets.ts`）。
  - `src/components/`：`layout/`（目录与进度）、`common/`（`LabShell`/`MathFormula`/`Controls`）、`labs/`（`Lab01`–`Lab06`）。
  - `src/chapters/`：六大章节科普长文与实验编排（`ChaptersPart1.tsx`、`ChaptersPart2.tsx`）。
  - `src/hooks/`（`useCanvasSize.ts`）与 `src/styles/theme.css`（暗色 Tokens、KaTeX 与控件样式）。

## 2. 必过验证命令
每次改动完成后，提交前必须依次运行并全部通过：
```bash
npm test       # vitest run：校验 src/sim/ 全部数值仿真单元测试
npm run build  # tsc --noEmit && vite build：校验零类型错误并构建静态 dist/
```

## 3. 视觉与规范约束（遵守 `spec.md` 深空暗色风）
- **单一深空暗色主题**：严格遵循 `spec.md` 第 3 节与 `src/styles/theme.css` 的「精密航天仪器暗色风」，不做亮色主题或主题切换。
- **核心色板**：主背景 `#070B14`、面板 `#0F172A`、控件槽 `#162033`、网格/边框 `#1E293B`、正文 `#E2E8F0`、次级文字 `#94A3B8`、主强调 `#38BDF8`、告警 `#F59E0B`/`#EF4444`、收敛 `#10B981`。
- **四大星座统一色**：GPS `#38BDF8 [G]`、BDS-3 `#F59E0B [C]`、GLONASS `#F43F5E [R]`、Galileo `#10B981 [E]`（全站图表、表格与 3D 视图保持一致）。
- **排版与容器规范**：
  - 遥测读数、坐标与矩阵数值强制等宽 + `tabular-nums`（`.font-mono-num`）；长公式仅容器内横向滚动，禁止全局横向溢出。
  - 所有实验室复用 `LabShell`（含预设与重置），兼容高 DPR、移动端纵向布局与 `prefers-reduced-motion`。
