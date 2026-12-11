import type { ConstellationId } from '../sim/constants';
import type { SkySatellite } from '../sim/dop';
import type { IonoMode, MultipathEnv } from '../sim/errorBudget';
import type { Sat2D } from '../sim/trilateration';

// ==================== LAB-01 预设 ====================
export interface Lab01Preset {
  id: string;
  label: string;
  description: string;
  satellites: Sat2D[];
  trueReceiver: { x: number; y: number };
  trueClockBiasNs: number;
  initialGuess: { x: number; y: number };
  noiseSigmaM: number;
  scaleMode: 'local' | 'orbital';
}

export const LAB01_PRESETS: Lab01Preset[] = [
  {
    id: 'ideal-zero-bias',
    label: '无钟差理想交会',
    description: '3 颗几何良好卫星，接收机钟差为 0，三条伪距圆严格相交于真值点。',
    satellites: [
      { id: 'S1', x: -2400, y: 1900 },
      { id: 'S2', x: 2600, y: 1500 },
      { id: 'S3', x: 150, y: -2650 },
    ],
    trueReceiver: { x: 220, y: -160 },
    trueClockBiasNs: 0,
    initialGuess: { x: -1100, y: -900 },
    noiseSigmaM: 0,
    scaleMode: 'local',
  },
  {
    id: 'clock-bias-1500ns',
    label: '石英钟差 +1.5 μs',
    description: '接收机晶振偏置 +1.5 μs（等效 +450 m），伪距圆等量扩张不再交于一点，由方程联立反推出钟差。',
    satellites: [
      { id: 'S1', x: -2400, y: 1900 },
      { id: 'S2', x: 2600, y: 1500 },
      { id: 'S3', x: 150, y: -2650 },
    ],
    trueReceiver: { x: 220, y: -160 },
    trueClockBiasNs: 1500,
    initialGuess: { x: -1200, y: 800 },
    noiseSigmaM: 0,
    scaleMode: 'local',
  },
  {
    id: 'large-initial-offset',
    label: '2000 km 初值偏差收敛',
    description: '真实轨道尺度下初值偏离真值整整 2000 km，观察高斯-牛顿法的二次快速收敛轨迹。',
    satellites: [
      { id: 'S1', x: -18_000_000, y: 15_000_000 },
      { id: 'S2', x: 20_000_000, y: 12_000_000 },
      { id: 'S3', x: -2_000_000, y: -21_000_000 },
      { id: 'S4', x: 17_000_000, y: -14_000_000 },
    ],
    trueReceiver: { x: 100_000, y: -50_000 },
    trueClockBiasNs: 1200,
    initialGuess: { x: 1_700_000, y: 1_150_000 },
    noiseSigmaM: 0,
    scaleMode: 'orbital',
  },
  {
    id: 'overdetermined-noisy',
    label: '5 星超定含噪最小二乘',
    description: '5 颗卫星叠加 σ = 15 m 伪距噪声，展示超定最小二乘对随机误差的平差抑制。',
    satellites: [
      { id: 'S1', x: -2500, y: 1800 },
      { id: 'S2', x: 2500, y: 1700 },
      { id: 'S3', x: 2700, y: -1400 },
      { id: 'S4', x: -100, y: -2750 },
      { id: 'S5', x: -2600, y: -1300 },
    ],
    trueReceiver: { x: 180, y: 90 },
    trueClockBiasNs: 800,
    initialGuess: { x: -1400, y: -1000 },
    noiseSigmaM: 15,
    scaleMode: 'local',
  },
];

// ==================== LAB-02 预设 ====================
export interface Lab02Preset {
  id: string;
  label: string;
  description: string;
  satellites: SkySatellite[];
  elevationMaskDeg: number;
  uereM: number;
}

export const LAB02_PRESETS: Lab02Preset[] = [
  {
    id: 'optimal-4sat',
    label: '经典四星最优构型',
    description: '1 颗天顶 (90°) + 3 颗方位间隔 120° 的低仰角卫星 (10°)，四面体体积最大化，GDOP ≈ 1.96。',
    satellites: [
      { id: 'G01', azDeg: 0, elDeg: 90, constellation: 'GPS' },
      { id: 'G02', azDeg: 0, elDeg: 10, constellation: 'GPS' },
      { id: 'G03', azDeg: 120, elDeg: 10, constellation: 'GPS' },
      { id: 'G04', azDeg: 240, elDeg: 10, constellation: 'GPS' },
    ],
    elevationMaskDeg: 10,
    uereM: 2.0,
  },
  {
    id: 'zenith-cluster',
    label: '天顶聚簇（高 VDOP）',
    description: '4 颗卫星全部聚集在高仰角天顶附近，垂直分辨能力崩溃，VDOP 与 GDOP 急剧恶化。',
    satellites: [
      { id: 'G01', azDeg: 15, elDeg: 80, constellation: 'GPS' },
      { id: 'G02', azDeg: 105, elDeg: 72, constellation: 'GPS' },
      { id: 'G03', azDeg: 195, elDeg: 76, constellation: 'GPS' },
      { id: 'G04', azDeg: 285, elDeg: 68, constellation: 'GPS' },
    ],
    elevationMaskDeg: 10,
    uereM: 2.0,
  },
  {
    id: 'urban-canyon',
    label: '城市峡谷东西遮挡',
    description: '道路两侧高楼遮挡东西向低空，仅南北狭长走廊可见，水平 95% 误差椭圆沿东西方向剧烈拉长。',
    satellites: [
      { id: 'G01', azDeg: 5, elDeg: 22, constellation: 'GPS' },
      { id: 'C02', azDeg: 175, elDeg: 26, constellation: 'BDS' },
      { id: 'G03', azDeg: 352, elDeg: 58, constellation: 'GPS' },
      { id: 'E04', azDeg: 186, elDeg: 62, constellation: 'Galileo' },
      { id: 'C05', azDeg: 12, elDeg: 78, constellation: 'BDS' },
    ],
    elevationMaskDeg: 10,
    uereM: 2.5,
  },
  {
    id: 'multi-gnss-10sat',
    label: '多系统 10 星均匀分布',
    description: 'GPS + BDS-3 + Galileo + GLONASS 联合观测，全天空均匀分布使 HDOP 降至 0.8 以下。',
    satellites: [
      { id: 'G01', azDeg: 10, elDeg: 82, constellation: 'GPS' },
      { id: 'C02', azDeg: 40, elDeg: 52, constellation: 'BDS' },
      { id: 'E03', azDeg: 85, elDeg: 20, constellation: 'Galileo' },
      { id: 'R04', azDeg: 125, elDeg: 45, constellation: 'GLONASS' },
      { id: 'G05', azDeg: 165, elDeg: 15, constellation: 'GPS' },
      { id: 'C06', azDeg: 205, elDeg: 60, constellation: 'BDS' },
      { id: 'E07', azDeg: 245, elDeg: 25, constellation: 'Galileo' },
      { id: 'R08', azDeg: 285, elDeg: 50, constellation: 'GLONASS' },
      { id: 'G09', azDeg: 325, elDeg: 18, constellation: 'GPS' },
      { id: 'C10', azDeg: 355, elDeg: 38, constellation: 'BDS' },
    ],
    elevationMaskDeg: 10,
    uereM: 2.0,
  },
];

// ==================== LAB-03 预设 ====================
export interface Lab03Preset {
  id: string;
  label: string;
  description: string;
  enabled: Record<ConstellationId, boolean>;
  showOrbits: boolean;
  showIgsoTrack: boolean;
  showSightLines: boolean;
  stationLatDeg: number;
  stationLonDeg: number;
  elevationMaskDeg: number;
  speedMultiplier: number;
  cameraPreset: 'asia' | 'arctic' | 'equatorial' | 'global';
}

export const LAB03_PRESETS: Lab03Preset[] = [
  {
    id: 'all-constellations',
    label: '四大星座全景（102 颗）',
    description: '完整开启 GPS / BDS-3 / GLONASS / Galileo 102 颗标称星，实时统计北京测站多系统可见星与 PDOP。',
    enabled: { GPS: true, BDS: true, GLONASS: true, Galileo: true },
    showOrbits: true,
    showIgsoTrack: true,
    showSightLines: true,
    stationLatDeg: 39.9,
    stationLonDeg: 116.4,
    elevationMaskDeg: 10,
    speedMultiplier: 600,
    cameraPreset: 'asia',
  },
  {
    id: 'bds-hybrid',
    label: '北斗 BDS-3 与亚太 8 字轨',
    description: '聚焦北斗三号独有的 24 MEO + 3 IGSO + 3 GEO 混合星座，清晰呈现亚太 118°E 中心 8 字形星下点轨迹。',
    enabled: { GPS: false, BDS: true, GLONASS: false, Galileo: false },
    showOrbits: true,
    showIgsoTrack: true,
    showSightLines: true,
    stationLatDeg: 39.9,
    stationLonDeg: 116.4,
    elevationMaskDeg: 10,
    speedMultiplier: 1800,
    cameraPreset: 'asia',
  },
  {
    id: 'arctic-glonass-vs-gps',
    label: '高纬对比：GLONASS vs GPS',
    description: '切换测站至北极圈朗伊尔城（78.2°N），对比 GLONASS 64.8° 大倾角与 GPS 55° 倾角的高仰角覆盖优势。',
    enabled: { GPS: true, BDS: false, GLONASS: true, Galileo: false },
    showOrbits: true,
    showIgsoTrack: false,
    showSightLines: true,
    stationLatDeg: 78.2,
    stationLonDeg: 15.6,
    elevationMaskDeg: 10,
    speedMultiplier: 600,
    cameraPreset: 'arctic',
  },
  {
    id: 'altitude-shells',
    label: '轨道高度层剖面视角',
    description: '赤道侧视视角直观对比 GLONASS (19,130 km)、GPS (20,182 km)、BDS MEO (21,528 km)、Galileo (23,222 km) 与同步轨 (35,786 km)。',
    enabled: { GPS: true, BDS: true, GLONASS: true, Galileo: true },
    showOrbits: true,
    showIgsoTrack: false,
    showSightLines: false,
    stationLatDeg: 1.3,
    stationLonDeg: 103.8,
    elevationMaskDeg: 10,
    speedMultiplier: 600,
    cameraPreset: 'equatorial',
  },
];

// ==================== LAB-04 预设 ====================
export interface Lab04Preset {
  id: string;
  label: string;
  description: string;
  tab: 'correlator' | 'spectrum';
  satPrn: number;
  localPrn: number;
  localDelayChips: number;
  multipathAmp: number;
  multipathDelayChips: number;
  noiseEnabled: boolean;
  spectrumZoomL1: boolean;
  activeSignals: string[];
}

export const LAB04_PRESETS: Lab04Preset[] = [
  {
    id: 'aligned-peak',
    label: '精确对齐相关峰',
    description: '同编号 PRN #1 零偏移对齐，呈现 R(0) = 1.00 尖锐三角相关峰与极低旁瓣。',
    tab: 'correlator',
    satPrn: 1,
    localPrn: 1,
    localDelayChips: 0,
    multipathAmp: 0,
    multipathDelayChips: 0.5,
    noiseEnabled: false,
    spectrumZoomL1: false,
    activeSignals: ['gps-l1-ca', 'gal-e1-b1c', 'bds-b1i', 'glo-g1', 'l5-b2a-e5a'],
  },
  {
    id: 'cdma-cross-corr',
    label: '异码互相关（CDMA 隔离）',
    description: '卫星 PRN #1 与本地 PRN #2 不匹配时，全偏移范围内相关值均压低在低噪旁瓣区，验证 CDMA 抗同频干扰。',
    tab: 'correlator',
    satPrn: 1,
    localPrn: 2,
    localDelayChips: 0,
    multipathAmp: 0,
    multipathDelayChips: 0.5,
    noiseEnabled: false,
    spectrumZoomL1: false,
    activeSignals: ['gps-l1-ca', 'gal-e1-b1c', 'bds-b1i', 'glo-g1', 'l5-b2a-e5a'],
  },
  {
    id: 'multipath-distortion',
    label: '多径反射畸变（+0.5 码片）',
    description: '叠加幅度 0.5、延迟 +0.5 码片的反射信号，复合相关峰右偏拉坏 Early-Late 鉴相器，导致约 +48 m 测距误差。',
    tab: 'correlator',
    satPrn: 1,
    localPrn: 1,
    localDelayChips: 0,
    multipathAmp: 0.5,
    multipathDelayChips: 0.5,
    noiseEnabled: false,
    spectrumZoomL1: false,
    activeSignals: ['gps-l1-ca', 'gal-e1-b1c', 'bds-b1i', 'glo-g1', 'l5-b2a-e5a'],
  },
  {
    id: 'l1-spectrum-boc',
    label: 'L1 频段 BPSK vs BOC 共存',
    description: '切换至频谱视图并放大 1555–1615 MHz，对比 GPS C/A 单峰、E1/B1C 的 BOC(1,1) 双峰裂谱及 GLONASS FDMA 14 信道。',
    tab: 'spectrum',
    satPrn: 1,
    localPrn: 1,
    localDelayChips: 0,
    multipathAmp: 0,
    multipathDelayChips: 0.5,
    noiseEnabled: false,
    spectrumZoomL1: true,
    activeSignals: ['gps-l1-ca', 'gal-e1-b1c', 'bds-b1i', 'glo-g1'],
  },
];

// ==================== LAB-05 预设 ====================
export interface Lab05Preset {
  id: string;
  label: string;
  description: string;
  relativityCorrected: boolean;
  operationHours: number;
  ionoMode: IonoMode;
  vtecTecu: number;
  troposphereCorrected: boolean;
  elevationDeg: number;
  multipathEnv: MultipathEnv;
  logScale: boolean;
}

export const LAB05_PRESETS: Lab05Preset[] = [
  {
    id: 'nominal-dual-open',
    label: '标准双频开阔地',
    description: '开启相对论与对流层修正、使用 L1+L5 双频组合，UERE 控制在 ~2 m 级别。',
    relativityCorrected: true,
    operationHours: 1,
    ionoMode: 'dual_if',
    vtecTecu: 25,
    troposphereCorrected: true,
    elevationDeg: 45,
    multipathEnv: 'open',
    logScale: false,
  },
  {
    id: 'relativity-off-1h',
    label: '关闭相对论运行 1 小时',
    description: '仅关闭相对论频偏修正 1 小时，星钟净快 +1.61 μs 即累积 ~482 m 误差（24 小时达 ~11.57 km）。',
    relativityCorrected: false,
    operationHours: 1,
    ionoMode: 'single_klobuchar',
    vtecTecu: 25,
    troposphereCorrected: true,
    elevationDeg: 45,
    multipathEnv: 'open',
    logScale: true,
  },
  {
    id: 'solar-storm-single',
    label: '强电离层暴 + 低仰角单频',
    description: '太阳风暴 VTEC=100 TECU 且卫星低仰角 El=10°，单频无修正时斜路径电离层延迟飙升超过 45 m。',
    relativityCorrected: true,
    operationHours: 1,
    ionoMode: 'single_raw',
    vtecTecu: 100,
    troposphereCorrected: true,
    elevationDeg: 10,
    multipathEnv: 'suburban',
    logScale: false,
  },
  {
    id: 'dual-if-vs-storm',
    label: '双频 L1+L5 对抗强电离层',
    description: '同样强电离层暴与 10° 低仰角下切换至 L1+L5 双频无电离层组合：一阶电离层归零，但噪声/多径放大 2.59×。',
    relativityCorrected: true,
    operationHours: 1,
    ionoMode: 'dual_if',
    vtecTecu: 100,
    troposphereCorrected: true,
    elevationDeg: 10,
    multipathEnv: 'suburban',
    logScale: false,
  },
];

// ==================== LAB-06 预设 ====================
export interface Lab06Preset {
  id: string;
  label: string;
  description: string;
  baselineKm: number;
  dualFrequency: boolean;
  epochSec: number;
  showComparisonCurves: boolean;
}

export const LAB06_PRESETS: Lab06Preset[] = [
  {
    id: 'short-baseline-fix',
    label: '短基线双频 RTK（5 km）',
    description: '基站与流动站相距 5 km，大气高度相关被双差抵消，约 20 s 内 Ratio 突破 3.0 进入 1–2 cm 固定解（Fix）。',
    baselineKm: 5,
    dualFrequency: true,
    epochSec: 60,
    showComparisonCurves: true,
  },
  {
    id: 'long-baseline-decorr',
    label: '超长基线去相关（60 km）',
    description: '基线拉长至 60 km 后大气空间相关性衰减，残余双差延迟偏置浮点解，Ratio 始终不足 3.0 维持 Float 解。',
    baselineKm: 60,
    dualFrequency: true,
    epochSec: 120,
    showComparisonCurves: true,
  },
  {
    id: 'single-freq-slow',
    label: '单频短基线缓慢收敛（10 km）',
    description: '关闭双频辅助后模糊度椭球收缩明显变慢且电离层残差增大，直观对比单频与双频固定效率差距。',
    baselineKm: 10,
    dualFrequency: false,
    epochSec: 80,
    showComparisonCurves: false,
  },
  {
    id: 'all-modes-compare',
    label: 'SPP / DGNSS / RTK 同屏对比',
    description: '3 km 基准场景下同时绘制三种模式误差曲线，定量对比米级 → 亚米级 → 厘米级的数量级跨越。',
    baselineKm: 3,
    dualFrequency: true,
    epochSec: 90,
    showComparisonCurves: true,
  },
];

// ==================== LAB-05B 预设 ====================
export type Lab05bSkyPresetId =
  | 'open-8'
  | 'open-6'
  | 'urban-canyon'
  | 'zenith-cluster'
  | 'underdetermined-3'
  | 'singular-coplanar';

export interface Lab05bSkyGeometryOption {
  id: Lab05bSkyPresetId;
  label: string;
  description: string;
  satellites: SkySatellite[];
  recommendedMaskDeg: number;
}

export const LAB05B_SKY_PRESETS: Record<Lab05bSkyPresetId, Lab05bSkyGeometryOption> = {
  'open-8': {
    id: 'open-8',
    label: '8 星开阔覆盖',
    description: '四大星座 8 颗卫星全天空均匀覆盖，PDOP ≈ 1.5。',
    recommendedMaskDeg: 10,
    satellites: [
      { id: 'G01', azDeg: 15, elDeg: 80, constellation: 'GPS' },
      { id: 'C02', azDeg: 55, elDeg: 38, constellation: 'BDS' },
      { id: 'E03', azDeg: 105, elDeg: 20, constellation: 'Galileo' },
      { id: 'R04', azDeg: 150, elDeg: 48, constellation: 'GLONASS' },
      { id: 'G05', azDeg: 195, elDeg: 18, constellation: 'GPS' },
      { id: 'C06', azDeg: 245, elDeg: 56, constellation: 'BDS' },
      { id: 'E07', azDeg: 290, elDeg: 22, constellation: 'Galileo' },
      { id: 'R08', azDeg: 335, elDeg: 42, constellation: 'GLONASS' },
    ],
  },
  'open-6': {
    id: 'open-6',
    label: '6 星标准覆盖',
    description: '6 颗均匀分布可见星，PDOP ≈ 1.9–2.1。',
    recommendedMaskDeg: 10,
    satellites: [
      { id: 'G01', azDeg: 20, elDeg: 75, constellation: 'GPS' },
      { id: 'C02', azDeg: 75, elDeg: 28, constellation: 'BDS' },
      { id: 'E03', azDeg: 140, elDeg: 45, constellation: 'Galileo' },
      { id: 'R04', azDeg: 205, elDeg: 22, constellation: 'GLONASS' },
      { id: 'G05', azDeg: 265, elDeg: 52, constellation: 'GPS' },
      { id: 'C06', azDeg: 325, elDeg: 26, constellation: 'BDS' },
    ],
  },
  'urban-canyon': {
    id: 'urban-canyon',
    label: '城市南北峡谷',
    description: '仅南北 ±15° 狭长走廊可见（5 颗星），东西向几何约束崩塌、PDOP 升高。',
    recommendedMaskDeg: 15,
    satellites: [
      { id: 'G01', azDeg: 6, elDeg: 22, constellation: 'GPS' },
      { id: 'C02', azDeg: 174, elDeg: 26, constellation: 'BDS' },
      { id: 'G03', azDeg: 352, elDeg: 54, constellation: 'GPS' },
      { id: 'E04', azDeg: 187, elDeg: 60, constellation: 'Galileo' },
      { id: 'C05', azDeg: 11, elDeg: 76, constellation: 'BDS' },
    ],
  },
  'zenith-cluster': {
    id: 'zenith-cluster',
    label: '天顶聚簇高 VDOP',
    description: '4 颗卫星聚集在 68°–80° 高仰角天顶，VDOP 与 PDOP 剧烈恶化。',
    recommendedMaskDeg: 10,
    satellites: [
      { id: 'G01', azDeg: 15, elDeg: 80, constellation: 'GPS' },
      { id: 'C02', azDeg: 105, elDeg: 72, constellation: 'BDS' },
      { id: 'E03', azDeg: 195, elDeg: 76, constellation: 'Galileo' },
      { id: 'R04', azDeg: 285, elDeg: 68, constellation: 'GLONASS' },
    ],
  },
  'underdetermined-3': {
    id: 'underdetermined-3',
    label: '3 星欠定测试',
    description: '仅 3 颗可见星，少于 4 个未知数（E, N, U, δtᵣ），方程组欠定无法解算。',
    recommendedMaskDeg: 10,
    satellites: [
      { id: 'G01', azDeg: 30, elDeg: 55, constellation: 'GPS' },
      { id: 'C02', azDeg: 150, elDeg: 40, constellation: 'BDS' },
      { id: 'E03', azDeg: 270, elDeg: 45, constellation: 'Galileo' },
    ],
  },
  'singular-coplanar': {
    id: 'singular-coplanar',
    label: '同仰角奇异测试',
    description: '4 颗卫星仰角完全相同（35°），视线矢量与钟差列线性相关，HᵀH 奇异不可逆。',
    recommendedMaskDeg: 10,
    satellites: [
      { id: 'G01', azDeg: 0, elDeg: 35, constellation: 'GPS' },
      { id: 'C02', azDeg: 90, elDeg: 35, constellation: 'BDS' },
      { id: 'E03', azDeg: 180, elDeg: 35, constellation: 'Galileo' },
      { id: 'R04', azDeg: 270, elDeg: 35, constellation: 'GLONASS' },
    ],
  },
};

export interface Lab05bPreset {
  id: string;
  label: string;
  description: string;
  skyPresetId: Lab05bSkyPresetId;
  satellites: SkySatellite[];
  elevationMaskDeg: number;
  relativityCorrected: boolean;
  operationHours: number;
  ionoMode: IonoMode;
  vtecTecu: number;
  troposphereCorrected: boolean;
  multipathEnv: MultipathEnv;
}

export const LAB05B_PRESETS: Lab05bPreset[] = [
  {
    id: 'open-sky-dual-freq',
    label: '开阔天空双频',
    description: '8 星多系统全空域均匀覆盖搭配 L1+L5 双频无电离层组合与开阔低多径环境，3D RMS 约 2.5–3.0 m，几何与测距均衡。',
    skyPresetId: 'open-8',
    satellites: LAB05B_SKY_PRESETS['open-8'].satellites,
    elevationMaskDeg: 10,
    relativityCorrected: true,
    operationHours: 1,
    ionoMode: 'dual_if',
    vtecTecu: 25,
    troposphereCorrected: true,
    multipathEnv: 'open',
  },
  {
    id: 'urban-canyon-multipath',
    label: '城市峡谷强多路径',
    description: '南北狭长走廊 5 星几何叠加高楼强多径反射与单频 Klobuchar 残差，水平误差椭圆沿东西方向剧烈拉长。',
    skyPresetId: 'urban-canyon',
    satellites: LAB05B_SKY_PRESETS['urban-canyon'].satellites,
    elevationMaskDeg: 15,
    relativityCorrected: true,
    operationHours: 1,
    ionoMode: 'single_klobuchar',
    vtecTecu: 30,
    troposphereCorrected: true,
    multipathEnv: 'urban',
  },
  {
    id: 'active-iono-single-freq',
    label: '电离层活跃单频',
    description: '6 星标准良好几何下遭遇 100 TECU 强电离层活跃且无模型改正，斜路径群延迟飙升，形成典型伪距误差源主导瓶颈。',
    skyPresetId: 'open-6',
    satellites: LAB05B_SKY_PRESETS['open-6'].satellites,
    elevationMaskDeg: 10,
    relativityCorrected: true,
    operationHours: 1,
    ionoMode: 'single_raw',
    vtecTecu: 100,
    troposphereCorrected: true,
    multipathEnv: 'open',
  },
];
