# GNSS 原理与工程交互指南

手机的时钟只快了 1 微秒，为什么每条测距就会多出近 300 米？同样能看到 6 颗卫星，为什么有时高度算不准？

这个中文交互教程用 **6 章讲解和 7 个实验** 帮你找出原因。你可以拖动卫星、改变接收机钟差、切换城市峡谷和开阔天空，观察定位方程、图形和误差读数如何一起变化。

GPS 是全球导航卫星系统（GNSS）的一员。第 3 章还可以在同一个三维地球仪上对比北斗三号、GLONASS 和 Galileo。

## 本地运行

准备好 Git、Node.js 和 npm。以下命令已在 Node.js 24 和 npm 11 环境下验证。

```bash
git clone https://github.com/TanGuilin520/gnss-explainer.git
cd gnss-explainer
npm ci
npm run dev
```

打开终端显示的本地地址，通常是 [http://localhost:5173](http://localhost:5173)。首次安装依赖通常需要联网。安装完成后，仿真、公式、字体和地图数据都在本地加载，无需后端服务或 API 密钥。

## 先做两个实验

### 手机的钟快了，会发生什么？

1. 按 `1` 跳到第一章，在 **LAB 01** 选择「无钟差理想交会」，观察三个圆的公共交点。
2. 切换到「石英钟差 +1.5 μs」。光在这段时间里约走了 450 米，三个伪距圆的半径也都多了约 450 米。看看它们还能不能交于同一点。
3. 先点击「回到初值」，再点击「单步迭代」，对照迭代记录，观察位置估计和钟差估计怎样一起收敛。

这个实验用二维平面展示交会。换到三维空间，接收机要同时估计三个坐标和一个钟差，通常需要至少四颗几何分布合适的卫星。

### 定位不准，先改善卫星分布还是信号质量？

按 `5` 找到 **LAB 05B**。先保持测距误差设置不变，把「8 星开阔覆盖」换成「天顶聚簇高 VDOP」，观察垂直误差。再恢复「8 星开阔覆盖」，只把「多径反射环境」从「开阔空地」切换到「城市峡谷」，比较两次的瓶颈诊断。

前一次改变了卫星的空间分布，后一次改变了测距质量。实验用精度衰减因子（DOP）和用户等效测距误差（UERE）估算两者对定位精度的共同影响。

## 实验索引

| 章节 | 实验 | 可以动手观察的现象 |
| --- | --- | --- |
| 1 · 伪距与定位 | [LAB 01](src/components/labs/Lab01Trilateration.tsx) | 拖动接收机初始位置，跟踪高斯–牛顿迭代轨迹 |
| 2 · 卫星几何 | [LAB 02](src/components/labs/Lab02DopCalculator.tsx) | 在天空图中移动或增添卫星，比较 DOP 和水平误差椭圆 |
| 3 · 全球星座 | [LAB 03](src/components/labs/Lab03OrbitGlobe.tsx) | 旋转三维地球仪，比较四大星座的轨道与测站可见星数 |
| 4 · 信号与频谱 | [LAB 04](src/components/labs/Lab04PrnSpectrum.tsx) | 改变伪随机码延迟，观察相关峰和多路径畸变 |
| 5 · 误差预算 | [LAB 05](src/components/labs/Lab05ErrorBudget.tsx) | 切换电离层、对流层、相对论修正和多路径条件 |
| 5 · 定位精度 | [LAB 05B](src/components/labs/Lab05bPositionAccuracy.tsx) | 组合卫星几何与测距误差，比较水平、垂直和三维误差 |
| 6 · 高精度定位 | [LAB 06](src/components/labs/Lab06RtkConvergence.tsx) | 调整基线长度和双频设置，观察 RTK 浮点解与固定解的变化 |

**快捷键**　`1` 至 `6` 跳转章节，`Ctrl + K` 或 `⌘ + K` 打开中英术语表，`?` 查看快捷键，`Esc` 关闭弹窗。

> 实验采用离线轨道模型和预设场景。卫星位置、可见星数和精度读数用于教学，不代表实时星历或现场实测结果。

## 开发与构建

界面使用 React、TypeScript 和 Tailwind CSS。Three.js 绘制轨道地球仪，Canvas 和 SVG 绘制实验图形，KaTeX 渲染公式。

| 命令 | 用途 |
| --- | --- |
| `npm test` | 运行 Vitest 测试 |
| `npm run test:watch` | 修改代码时自动重跑测试 |
| `npm run build` | 检查 TypeScript 类型并构建到 `dist/` |
| `npm run preview` | 在 [localhost:4173](http://localhost:4173) 预览构建结果 |

- [src/sim](src/sim) 包含独立于浏览器界面的定位、轨道、信号和误差模型，可从[仿真测试](src/sim/__tests__)查看输入与预期结果。
- [src/data/presets.ts](src/data/presets.ts) 定义实验预设，[src/data/glossary.ts](src/data/glossary.ts) 收录中英术语。
- [src/chapters](src/chapters) 编排章节正文，[src/components/labs](src/components/labs) 实现实验界面。
- [项目规格](spec.md)和[开发指南](AGENTS.md)说明仿真约定、视觉规范和提交前检查。
