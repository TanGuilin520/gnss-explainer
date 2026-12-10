import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpRight, BookOpen, RotateCcw, Search, X } from 'lucide-react';
import { CONSTELLATION_META, type ConstellationId } from '../../sim/constants';

export type GlossaryCategory =
  | 'all'
  | 'positioning'
  | 'geometry'
  | 'constellation'
  | 'signal'
  | 'error'
  | 'high-precision';

export interface GlossaryTerm {
  id: string;
  abbr: string;
  en: string;
  zh: string;
  category: Exclude<GlossaryCategory, 'all'>;
  chapterLabel: string;
  chapterAnchor: string;
  definition: string;
  formulaOrMetric?: string;
  constellation?: ConstellationId;
  keywords?: string[];
}

export interface GlossaryCategoryOption {
  id: GlossaryCategory;
  label: string;
  shortLabel: string;
}

export const GLOSSARY_CATEGORIES: GlossaryCategoryOption[] = [
  { id: 'all', label: '全部术语', shortLabel: '全部' },
  { id: 'positioning', label: 'CH01 定位与时空', shortLabel: '定位原理' },
  { id: 'geometry', label: 'CH02 几何与 DOP', shortLabel: '空间几何' },
  { id: 'constellation', label: 'CH03 星座与轨道', shortLabel: '四大星座' },
  { id: 'signal', label: 'CH04 信号与调制', shortLabel: '信号体制' },
  { id: 'error', label: 'CH05 误差与物理', shortLabel: '误差修正' },
  { id: 'high-precision', label: 'CH06 差分与高精度', shortLabel: 'RTK / PPP' },
];

export const GLOSSARY_TERMS: GlossaryTerm[] = [
  // ==================== CH01 定位与时空 ====================
  {
    id: 'gnss',
    abbr: 'GNSS',
    en: 'Global Navigation Satellite System',
    zh: '全球导航卫星系统',
    category: 'positioning',
    chapterLabel: 'CH 01',
    chapterAnchor: '#ch-1-trilateration',
    definition:
      '所有具备全球覆盖能力的卫星无线电导航系统统称，涵盖美国 GPS、中国北斗三号（BDS-3）、俄罗斯 GLONASS 与欧盟 Galileo 四大核心星座。',
    keywords: ['卫星导航', '全球定位', '四大系统'],
  },
  {
    id: 'pseudorange',
    abbr: 'PR / P',
    en: 'Pseudorange',
    zh: '伪距',
    category: 'positioning',
    chapterLabel: 'CH 01',
    chapterAnchor: '#ch-1-trilateration',
    definition:
      '接收机通过测量测距码传播时延乘以光速得到的表观距离。因包含未知的接收机钟差偏移 c·δtᵣ 及大气延迟残差，并非真实几何距离，故称「伪距」。',
    formulaOrMetric: 'Pᵢ = ρᵢ + c·δtᵣ + εᵢ',
    keywords: ['测距', '伪距观测方程', '码伪距'],
  },
  {
    id: 'trilateration',
    abbr: 'Trilateration',
    en: 'Pseudorange Multilateration / Trilateration',
    zh: '三边测量 / 伪距多边交会',
    category: 'positioning',
    chapterLabel: 'CH 01',
    chapterAnchor: '#ch-1-trilateration',
    definition:
      '利用测站到多颗已知坐标卫星的距离球面交会求解用户位置的方法（区别于测角交会的三角测量）。因含未知接收机钟差，三维定位至少需同步观测 4 颗卫星。',
    formulaOrMetric: '未知数 x = [x, y, z, c·δtᵣ]ᵀ',
    keywords: ['三球交会', '三角定位', '最小二乘', '高斯牛顿'],
  },
  {
    id: 'clock-bias',
    abbr: 'δtᵣ',
    en: 'Receiver Clock Bias',
    zh: '接收机钟差',
    category: 'positioning',
    chapterLabel: 'CH 01',
    chapterAnchor: '#ch-1-trilateration',
    definition:
      '用户接收机石英晶振时钟与 GNSS 系统原子时基准之间的同步偏差。1 μs 钟差即对应约 299.8 m 测距偏差，必须作为第 4 个未知数与三维坐标联立求解。',
    formulaOrMetric: '1 μs ≈ 299.79 m',
    keywords: ['原子钟', '授时', '晶振', '钟偏'],
  },
  {
    id: 'ecef',
    abbr: 'ECEF',
    en: 'Earth-Centered, Earth-Fixed',
    zh: '地心地固直角坐标系',
    category: 'positioning',
    chapterLabel: 'CH 01',
    chapterAnchor: '#ch-1-trilateration',
    definition:
      '原点位于地球质心、随地球一同自转的三维笛卡尔坐标系：Z 轴指向协议北极，X 轴指向本初子午面与赤道交点，Y 轴构成右手系。卫星星历与最小二乘解算均在此系进行。',
    keywords: ['地固系', '笛卡尔坐标', 'XYZ'],
  },
  {
    id: 'ephemeris',
    abbr: 'Ephemeris',
    en: 'Broadcast / Precise Ephemeris',
    zh: '广播星历 / 精密星历',
    category: 'positioning',
    chapterLabel: 'CH 01',
    chapterAnchor: '#ch-1-trilateration',
    definition:
      '描述卫星精确轨道参数与钟差模型的导航数据。广播星历随导航电文实时播发（轨道精度约 1 m）；精密星历由 IGS 等机构事后或实时播发（厘米级，用于 PPP）。',
    formulaOrMetric: '广播 ~1 m · 精密 1–2 cm',
    keywords: ['轨道参数', '导航电文', 'IGS', '开普勒'],
  },
  {
    id: 'almanac',
    abbr: 'Almanac',
    en: 'Almanac',
    zh: '历书',
    category: 'positioning',
    chapterLabel: 'CH 01',
    chapterAnchor: '#ch-1-trilateration',
    definition:
      '全星座所有卫星的粗略轨道参数与健康状态表（精度数公里，有效期数月），供接收机开机冷启动时快速预测可见星与多普勒频移，缩短首次定位时间（TTFF）。',
    keywords: ['冷启动', 'TTFF', '可见星预测'],
  },

  // ==================== CH02 几何与 DOP ====================
  {
    id: 'enu',
    abbr: 'ENU',
    en: 'East-North-Up Local Coordinate Frame',
    zh: '东北天局部坐标系',
    category: 'geometry',
    chapterLabel: 'CH 02',
    chapterAnchor: '#ch-2-dop',
    definition:
      '以测站为原点的局部切平面坐标系：E 指向正东、N 指向正北、U 指向天顶。用于将 ECEF 协方差阵投影为直观的水平误差（E/N）与高程误差（U）。',
    keywords: ['站心系', '水平', '高程', '方位角', '仰角'],
  },
  {
    id: 'dop',
    abbr: 'DOP',
    en: 'Dilution of Precision',
    zh: '精度衰减因子',
    category: 'geometry',
    chapterLabel: 'CH 02',
    chapterAnchor: '#ch-2-dop',
    definition:
      '衡量卫星空间几何构型对测距误差放大程度的无量纲系数，由协因数矩阵 Q = (HᵀH)⁻¹ 对角元素开方得出。数值越小代表卫星分布越开阔、几何强度越高。',
    formulaOrMetric: 'σ_pos = DOP · UERE',
    keywords: ['GDOP', 'PDOP', 'HDOP', 'VDOP', 'TDOP', '几何精度'],
  },
  {
    id: 'pdop-gdop',
    abbr: 'GDOP / PDOP',
    en: 'Geometric / Position Dilution of Precision',
    zh: '几何 / 位置精度衰减因子',
    category: 'geometry',
    chapterLabel: 'CH 02',
    chapterAnchor: '#ch-2-dop',
    definition:
      'PDOP 综合水平与高程三维位置几何（√(HDOP² + VDOP²)）；GDOP 进一步并入时间精度因子 TDOP。四星构型下 GDOP 反比于四颗卫星视线矢量张成的四面体体积。',
    formulaOrMetric: '测绘作业通常要求 PDOP < 4',
    keywords: ['TDOP', '四面体', '几何强度'],
  },
  {
    id: 'hdop-vdop',
    abbr: 'HDOP / VDOP',
    en: 'Horizontal / Vertical Dilution of Precision',
    zh: '水平 / 垂直精度衰减因子',
    category: 'geometry',
    chapterLabel: 'CH 02',
    chapterAnchor: '#ch-2-dop',
    definition:
      '分别描述水平面与高程方向的几何放大倍数。由于地球遮挡下半球、可见星仅位于测站上方且天顶分量与钟差耦合，VDOP 通常为 HDOP 的 1.4–2.0 倍。',
    formulaOrMetric: 'VDOP ≈ 1.4–2.0 × HDOP',
    keywords: ['高程误差', '平面精度', '下半球遮挡'],
  },
  {
    id: 'elevation-mask',
    abbr: 'El Mask',
    en: 'Elevation Mask / Cutoff Angle',
    zh: '截止高度角',
    category: 'geometry',
    chapterLabel: 'CH 02',
    chapterAnchor: '#ch-2-dop',
    definition:
      '接收机剔除低仰角卫星的仰角阈值（工程常用 10°–15°）。低仰角信号穿越更厚大气层且易受地面建筑物多径反射，但盲目调高截止角会损失几何构型导致 DOP 恶化。',
    formulaOrMetric: '工程常用 10°–15°',
    keywords: ['仰角阈值', '高度角', '遮挡', '城市峡谷'],
  },
  {
    id: 'uere',
    abbr: 'UERE',
    en: 'User Equivalent Range Error',
    zh: '等效用户测距误差',
    category: 'geometry',
    chapterLabel: 'CH 02',
    chapterAnchor: '#ch-2-dop',
    definition:
      '将卫星轨道/钟差（空间段 URE）与电离层、对流层、多径、热噪声（用户段 UEE）按均方根（RSS）合成的单星总测距标准差，与 DOP 相乘即得定位精度估计。',
    formulaOrMetric: 'UERE = √(URE² + UEE²)',
    keywords: ['URE', 'UEE', '误差预算', '测距精度'],
  },

  // ==================== CH03 星座与轨道 ====================
  {
    id: 'meo-igso-geo',
    abbr: 'MEO / IGSO / GEO',
    en: 'Medium Earth / Inclined Geosynchronous / Geostationary Orbit',
    zh: '中圆轨道 / 倾斜地球同步轨道 / 地球静止轨道',
    category: 'constellation',
    chapterLabel: 'CH 03',
    chapterAnchor: '#ch-3-constellations',
    constellation: 'BDS',
    definition:
      'GNSS 采用的三类核心轨道：MEO（约 2 万公里）实现全球覆盖；北斗三号独创性地叠加热点区 3 颗 IGSO（55° 倾角「8 字」星下点）与 3 颗 GEO，显著增强亚太高仰角可见星。',
    formulaOrMetric: 'MEO ~21,528 km · IGSO/GEO 35,786 km',
    keywords: ['混合星座', '北斗', '8字形轨迹', '同步轨道'],
  },
  {
    id: 'wgs84',
    abbr: 'WGS-84',
    en: 'World Geodetic System 1984',
    zh: '1984 世界大地坐标系',
    category: 'constellation',
    chapterLabel: 'CH 03',
    chapterAnchor: '#ch-3-constellations',
    constellation: 'GPS',
    definition:
      'GPS 采用的全球地心大地参考基准，最新版本（G2139）与国际地球参考框架 ITRF 对齐至厘米以内，定义了地球赤道半径 R_E = 6,378,137 m 等核心基准常数。',
    formulaOrMetric: 'R_E = 6,378,137 m · 1/f = 298.257223563',
    keywords: ['大地坐标', '参考椭球', 'ITRF', 'GPS'],
  },
  {
    id: 'cgcs2000',
    abbr: 'CGCS2000',
    en: 'China Geodetic Coordinate System 2000',
    zh: '2000 国家大地坐标系',
    category: 'constellation',
    chapterLabel: 'CH 03',
    chapterAnchor: '#ch-3-constellations',
    constellation: 'BDS',
    definition:
      '中国北斗卫星导航系统（BDS）采用的地心大地坐标系，以 ITRF97（2000.0 历元）为基准。其椭球长半轴与 WGS-84 相同，扁率差异极微，标准导航下二者可厘米级兼容。',
    formulaOrMetric: 'BDT 起始 2006-01-01（无闰秒）',
    keywords: ['北斗坐标', 'BDT', '国家大地坐标系'],
  },
  {
    id: 'pz90-gtrf',
    abbr: 'PZ-90.11 / GTRF',
    en: 'Parametry Zemli 1990 / Galileo Terrestrial Reference Frame',
    zh: '俄罗斯地球参数系 / 伽利略地球参考框架',
    category: 'constellation',
    chapterLabel: 'CH 03',
    chapterAnchor: '#ch-3-constellations',
    constellation: 'Galileo',
    definition:
      '分别为 GLONASS（PZ-90.11，伴随 64.8° 大倾角极区优化星座）与 Galileo（GTRF，与 ITRF 对齐至 3 cm 以内）采用的空间坐标基准。',
    keywords: ['GLONASS', 'Galileo', '坐标基准', '大倾角'],
  },
  {
    id: 'isb',
    abbr: 'ISB',
    en: 'Inter-System Bias',
    zh: '系统间时间偏差',
    category: 'constellation',
    chapterLabel: 'CH 03',
    chapterAnchor: '#ch-3-constellations',
    definition:
      '多星座联合解算时，不同导航系统时间基准（GPST / BDT / GLONASST / GST）及接收机硬件通道延时导致的纳秒级公共偏差，需增加未知参数估计或使用 GGTO/BGTO 改正。',
    formulaOrMetric: 'GPST − BDT = 14 s（整数秒）+ 纳秒偏置',
    keywords: ['GGTO', 'BGTO', '多系统融合', '时间系统', '闰秒'],
  },
  {
    id: 'icd',
    abbr: 'ICD',
    en: 'Interface Control Document',
    zh: '空间信号接口控制文件',
    category: 'constellation',
    chapterLabel: 'CH 03',
    chapterAnchor: '#appendix-reference',
    definition:
      '各 GNSS 运营方公开发布的官方技术规范文档（如 IS-GPS-200N、BDS-SIS-ICD、Galileo OS-SIS-ICD），严格规定信号频点、扩频码、电文格式与轨道算法。',
    keywords: ['规范', '标准', 'IS-GPS-200', 'SIS'],
  },

  // ==================== CH04 信号与调制 ====================
  {
    id: 'dsss',
    abbr: 'DSSS',
    en: 'Direct-Sequence Spread Spectrum',
    zh: '直接序列扩频',
    category: 'signal',
    chapterLabel: 'CH 04',
    chapterAnchor: '#ch-4-signals',
    definition:
      '将低速导航电文（如 50 bps）与高速伪随机测距码（如 1.023 Mcps）模二相加展宽频谱的技术。通过相关解扩获得数十 dB 处理增益，使 −130 dBm 微弱星号浮出热噪声海底。',
    formulaOrMetric: '地面到达功率约 −130 dBm',
    keywords: ['扩频', '处理增益', '微弱信号'],
  },
  {
    id: 'prn-gold',
    abbr: 'PRN / Gold Code',
    en: 'Pseudo-Random Noise Code',
    zh: '伪随机噪声测距码 / Gold 码',
    category: 'signal',
    chapterLabel: 'CH 04',
    chapterAnchor: '#ch-4-signals',
    constellation: 'GPS',
    definition:
      '由线性反馈移位寄存器（LFSR）生成的确定性周期二值序列（如 GPS L1 C/A 码长 1023 chips、周期 1 ms），具有尖锐自相关峰与极低异码互相关，兼具星号识别与精密测距双重作用。',
    formulaOrMetric: 'L = 1023 chips · 1 chip ≈ 293.05 m',
    keywords: ['C/A码', '自相关', '互相关', 'LFSR', '码片'],
  },
  {
    id: 'cdma-fdma',
    abbr: 'CDMA / FDMA',
    en: 'Code / Frequency Division Multiple Access',
    zh: '码分多址 / 频分多址',
    category: 'signal',
    chapterLabel: 'CH 04',
    chapterAnchor: '#ch-4-signals',
    constellation: 'GLONASS',
    definition:
      '多颗卫星共享空口信道的两种体制：GPS、BDS-3 与 Galileo 采用 CDMA（同频异码）；传统 GLONASS G1/G2 采用 FDMA（同码异频，通道号 k∈[-7,+6]），新一代 GLONASS-K 已逐步兼容 CDMA。',
    formulaOrMetric: 'GLO G1 = 1602 + 0.5625k MHz',
    keywords: ['多址接入', '频道号', 'IFB', 'GLONASS'],
  },
  {
    id: 'boc',
    abbr: 'BOC / AltBOC',
    en: 'Binary Offset Carrier Modulation',
    zh: '二进制偏移载波调制',
    category: 'signal',
    chapterLabel: 'CH 04',
    chapterAnchor: '#ch-4-signals',
    constellation: 'Galileo',
    definition:
      '在 PRN 码上叠加方波副载波的裂谱调制技术（用于 GPS L1C、BDS-3 B1C、Galileo E1/E5），将能量分裂至中心频点两侧，实现与旧 BPSK 信号兼容并提供更陡相关峰与强抗多径能力。',
    formulaOrMetric: 'BOC(1,1) 主瓣裂谱 ±1.023 MHz',
    keywords: ['BPSK', '裂谱', '副载波', 'E5宽带', '抗多径'],
  },
  {
    id: 'dll-pll',
    abbr: 'DLL / PLL',
    en: 'Delay Lock Loop / Phase Lock Loop',
    zh: '延迟锁定环（码环）/ 锁相环（载波环）',
    category: 'signal',
    chapterLabel: 'CH 04',
    chapterAnchor: '#ch-4-signals',
    definition:
      '接收机基带跟踪核心环路：DLL 利用超前（Early）、即时（Prompt）、滞后（Late）相关器锁定 PRN 码相位以输出伪距；PLL 跟踪高频正弦载波相位以提取毫米级载波观测量。',
    formulaOrMetric: 'E − L = 0 鉴相锁定',
    keywords: ['相关器', '基带跟踪', 'Early-Late', '锁相'],
  },
  {
    id: 'carrier-phase',
    abbr: 'Φ (Carrier Phase)',
    en: 'Carrier Phase Observable',
    zh: '载波相位观测量',
    category: 'signal',
    chapterLabel: 'CH 04',
    chapterAnchor: '#ch-4-signals',
    definition:
      '直接测量高频载波正弦波相位变化得到的超精细观测量。L1 波长仅约 19.03 cm，1% 周噪声即达 ~2 mm 精度，是 RTK 与 PPP 厘米级定位的物理基础，但伴随未知整周模糊度 N。',
    formulaOrMetric: 'λ_L1 ≈ 19.03 cm · 噪声 ~2 mm',
    keywords: ['相位测距', '波长', '毫米级'],
  },
  {
    id: 'cn0',
    abbr: 'C/N₀',
    en: 'Carrier-to-Noise Density Ratio',
    zh: '载噪比',
    category: 'signal',
    chapterLabel: 'CH 04',
    chapterAnchor: '#ch-4-signals',
    definition:
      '接收机处载波信号功率与单位 1 Hz 带宽热噪声功率谱密度的比值（单位 dB-Hz），直接反映星地链路质量。开阔天空典型值 40–50 dB-Hz，低于 25 dB-Hz 时跟踪环易失锁。',
    formulaOrMetric: '开阔天空典型 40–50 dB-Hz',
    keywords: ['信噪比', 'SNR', '信号强度', 'dB-Hz'],
  },

  // ==================== CH05 误差与物理 ====================
  {
    id: 'relativity',
    abbr: 'Relativity Shift',
    en: 'Special & General Relativistic Clock Shift',
    zh: '相对论时钟频偏',
    category: 'error',
    chapterLabel: 'CH 05',
    chapterAnchor: '#ch-5-errors',
    definition:
      '卫星高速运动（狭义相对论 −7.2 μs/天）与高轨弱引力势（广义相对论 +45.7 μs/天）叠加导致星载原子钟每日净快约 +38.6 μs，若不预先调频将每日累积 ~11.57 km 测距漂移。',
    formulaOrMetric: 'Δf/f₀ ≈ +4.465×10⁻¹⁰ (+38.6 μs/天)',
    keywords: ['爱因斯坦', '引力蓝移', '时间膨胀', '10.23 MHz'],
  },
  {
    id: 'ionosphere-stec',
    abbr: 'STEC / Iono',
    en: 'Slant Total Electron Content & Ionospheric Delay',
    zh: '斜路径总电子含量与电离层延迟',
    category: 'error',
    chapterLabel: 'CH 05',
    chapterAnchor: '#ch-5-errors',
    definition:
      '60–1000 km 高度电离层自由电子对微波产生色散折射：使码伪距滞后、载波相位超前，延迟量严格反比于频率平方 f²，是单频消费级接收机的最大误差源（可达数米至数十米）。',
    formulaOrMetric: 'I_f = 40.3 · STEC / f² (1 TECU = 10¹⁶ e⁻/m²)',
    keywords: ['色散', 'TECU', 'Klobuchar', '大气延迟'],
  },
  {
    id: 'iono-free',
    abbr: 'IF (L1+L5 / L1+L2)',
    en: 'Ionosphere-Free Linear Combination',
    zh: '双频无电离层线性组合',
    category: 'error',
    chapterLabel: 'CH 05',
    chapterAnchor: '#ch-5-errors',
    definition:
      '利用两个不同频点（如 L1 1575.42 MHz 与 L5 1176.45 MHz）的电离层 f⁻² 色散律加权相减，可消除 99.9% 以上一阶电离层延迟，代价是将热噪声与多径误差放大约 2.59–2.98 倍。',
    formulaOrMetric: 'γ_IF(L1+L5) ≈ 2.59 · γ_IF(L1+L2) ≈ 2.98',
    keywords: ['双频', '消电离层', '噪声放大'],
  },
  {
    id: 'troposphere',
    abbr: 'ZHD / ZWD',
    en: 'Tropospheric Zenith Hydrostatic / Wet Delay',
    zh: '对流层天顶干 / 湿延迟',
    category: 'error',
    chapterLabel: 'CH 05',
    chapterAnchor: '#ch-5-errors',
    definition:
      '近地中性大气（0–15 km）引起的非色散折射延迟，无法用双频组合消除。干延迟 ZHD（~2.3 m）可用 Saastamoinen 模型精确改正；湿延迟 ZWD（0.1–0.4 m）随水汽剧变且在低仰角被映射函数剧烈放大。',
    formulaOrMetric: 'ZHD ≈ 2.3 m · 映射 M(El) ≈ 1/sin(El)',
    keywords: ['Saastamoinen', '水汽', '中性大气', '对流层'],
  },
  {
    id: 'multipath',
    abbr: 'Multipath',
    en: 'Multipath Interference',
    zh: '多径效应',
    category: 'error',
    chapterLabel: 'CH 05',
    chapterAnchor: '#ch-5-errors',
    definition:
      '卫星信号经高楼玻璃幕墙、水面或地面反射后滞后到达天线并与直射波叠加，导致相关峰畸变与鉴相偏差。因具有局部环境依赖性，无法通过站间差分完全消除。',
    formulaOrMetric: '城市峡谷码多径可达 5–50 m',
    keywords: ['反射', 'NLOS', '城市峡谷', '扼流圈天线'],
  },

  // ==================== CH06 差分与高精度 ====================
  {
    id: 'spp-dgnss',
    abbr: 'SPP / DGNSS',
    en: 'Standard Point Positioning / Differential GNSS',
    zh: '标准单点定位 / 码差分定位',
    category: 'high-precision',
    chapterLabel: 'CH 06',
    chapterAnchor: '#ch-6-rtk-ppp',
    definition:
      'SPP 仅凭单机伪距与广播星历解算（精度 2–10 m）；DGNSS 引入已知坐标基准站播发伪距改正数以消除共模星钟与大气误差，可将实时精度提升至亚米级（0.3–1.5 m）。',
    formulaOrMetric: 'SPP 2–10 m · DGNSS 0.3–1.5 m',
    keywords: ['单点定位', '伪距差分', 'SBAS', '亚米级'],
  },
  {
    id: 'rtk',
    abbr: 'RTK',
    en: 'Real-Time Kinematic',
    zh: '实时动态载波相位差分',
    category: 'high-precision',
    chapterLabel: 'CH 06',
    chapterAnchor: '#ch-6-rtk-ppp',
    definition:
      '在基准站与流动站间对同步观测的两颗卫星构建「站间-星间双差（∇Δ）」载波相位方程，抵消星钟、接收机钟差与绝大部分大气残差，固定整周模糊度后实时实现 1–2 cm 精度。',
    formulaOrMetric: '短基线 ≤ 20–30 km · 精度 1–2 cm',
    keywords: ['双差', '基站', '流动站', '厘米级', 'CORS'],
  },
  {
    id: 'ambiguity-lambda',
    abbr: 'N / LAMBDA',
    en: 'Integer Ambiguity & LAMBDA Method',
    zh: '整周模糊度与最小二乘模糊度降相关平差',
    category: 'high-precision',
    chapterLabel: 'CH 06',
    chapterAnchor: '#ch-6-rtk-ppp',
    definition:
      '接收机锁定载波时未知的完整周期整数 N。RTK 先解算实数浮点解（Float），再经 LAMBDA Z 变换对搜索椭球降相关并搜索最优整数格点，Ratio ≥ 3.0 时锁定为固定解（Fix）。',
    formulaOrMetric: 'Ratio = R(n₂) / R(n₁) ≥ 3.0 → Fix',
    keywords: ['Float', 'Fix', '浮点解', '固定解', 'Ratio检验', 'AR'],
  },
  {
    id: 'cycle-slip',
    abbr: 'Cycle Slip',
    en: 'Carrier Phase Cycle Slip',
    zh: '周跳',
    category: 'high-precision',
    chapterLabel: 'CH 06',
    chapterAnchor: '#ch-6-rtk-ppp',
    definition:
      '因树荫、立交桥短暂遮挡或强电离层闪烁导致载波锁相环瞬时失锁，重捕后整周计数器发生未知整数跳变。周跳探测与修复（或重新初始化模糊度）是维持 RTK/PPP 连续厘米级精度的关键。',
    keywords: ['失锁', '整数跳变', '载波中断'],
  },
  {
    id: 'ppp',
    abbr: 'PPP / PPP-RTK',
    en: 'Precise Point Positioning',
    zh: '精密单点定位',
    category: 'high-precision',
    chapterLabel: 'CH 06',
    chapterAnchor: '#ch-6-rtk-ppp',
    definition:
      '无需邻近地面基站，单机利用全球播发的精密轨道与钟差（如 IGS、北斗 BDS-3 PPP-B2b、Galileo HAS）及非差双频载波相位实现全球 2–5 cm 定位；融合区域大气改正的 PPP-RTK 可将收敛从 15–30 分钟缩至分钟级。',
    formulaOrMetric: '全球覆盖 · 精度 2–5 cm · 静态毫米级',
    keywords: ['PPP-B2b', 'HAS', '无基站', '非差', '收敛时间'],
  },
  {
    id: 'cors-sbas',
    abbr: 'CORS / SBAS',
    en: 'Continuously Operating Reference Stations / Satellite-Based Augmentation System',
    zh: '连续运行参考站网 / 星基增强系统',
    category: 'high-precision',
    chapterLabel: 'CH 06',
    chapterAnchor: '#ch-6-rtk-ppp',
    definition:
      '两类广域高精度基础设施：CORS 通过地面多基站组网内插大气误差提供网络 RTK 服务（如 VRS）；SBAS（如 WAAS、BDSBAS、EGNOS）通过地球静止卫星播发广域差分改正与完好性告警。',
    keywords: ['网络RTK', 'VRS', 'BDSBAS', 'WAAS', '完好性'],
  },
];

export function filterGlossaryTerms(
  terms: GlossaryTerm[],
  rawQuery: string,
  category: GlossaryCategory,
): GlossaryTerm[] {
  const tokens = rawQuery
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  return terms.filter((term) => {
    if (category !== 'all' && term.category !== category) {
      return false;
    }
    if (tokens.length === 0) {
      return true;
    }
    const haystack = [
      term.abbr,
      term.en,
      term.zh,
      term.definition,
      term.chapterLabel,
      term.formulaOrMetric ?? '',
      term.constellation ? CONSTELLATION_META[term.constellation].name : '',
      ...(term.keywords ?? []),
    ]
      .join(' ')
      .toLowerCase();

    return tokens.every((token) => haystack.includes(token));
  });
}

function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function HighlightText({ text, tokens }: { text: string; tokens: string[] }) {
  if (tokens.length === 0) {
    return <>{text}</>;
  }
  const pattern = new RegExp(`(${tokens.map(escapeRegExp).join('|')})`, 'gi');
  const parts = text.split(pattern);
  return (
    <>
      {parts.map((part, idx) => {
        const isMatch = tokens.some((t) => part.toLowerCase() === t);
        return isMatch ? (
          <mark key={idx} className="rounded bg-sky-400/25 px-0.5 text-sky-200">
            {part}
          </mark>
        ) : (
          <Fragment key={idx}>{part}</Fragment>
        );
      })}
    </>
  );
}

interface GlossaryModalProps {
  open: boolean;
  onClose: () => void;
}

export function GlossaryModal({ open, onClose }: GlossaryModalProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<GlossaryCategory>('all');
  const inputRef = useRef<HTMLInputElement>(null);

  const queryTokens = useMemo(
    () =>
      query
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean),
    [query],
  );

  const filteredTerms = useMemo(
    () => filterGlossaryTerms(GLOSSARY_TERMS, query, category),
    [query, category],
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<GlossaryCategory, number> = {
      all: 0,
      positioning: 0,
      geometry: 0,
      constellation: 0,
      signal: 0,
      error: 0,
      'high-precision': 0,
    };
    const matchingQuery = filterGlossaryTerms(GLOSSARY_TERMS, query, 'all');
    counts.all = matchingQuery.length;
    for (const term of matchingQuery) {
      counts[term.category] += 1;
    }
    return counts;
  }, [query]);

  useEffect(() => {
    if (!open) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 10);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') {
    return null;
  }

  const handleResetFilters = () => {
    setQuery('');
    setCategory('all');
    inputRef.current?.focus();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="glossary-modal-title"
      data-testid="glossary-modal"
    >
      {/* 遮罩背景 */}
      <div
        className="fixed inset-0 bg-[#04070E]/80 backdrop-blur-sm"
        onClick={onClose}
        data-testid="glossary-backdrop"
      />

      {/* 弹窗主体 */}
      <div className="relative z-10 flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#0B1222] text-[#E2E8F0] shadow-[0_24px_80px_rgba(0,0,0,0.78)]">
        {/* 顶栏 */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-800/90 bg-[#0F172A] px-4 py-4 sm:px-6">
          <div className="flex min-w-0 items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-500/40 bg-sky-500/12 text-sky-300">
              <BookOpen className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="glossary-modal-title" className="text-base font-bold tracking-tight text-slate-50 sm:text-lg">
                  GNSS 中英术语速查
                </h2>
                <span className="font-mono-num rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                  OFFLINE · {GLOSSARY_TERMS.length} TERMS
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                支持缩写、英文全称、中文释义及多关键词空格组合检索（按 <kbd className="font-mono-num rounded border border-slate-700 bg-[#162033] px-1 py-0.5 text-[10px] text-slate-300">Esc</kbd> 关闭）
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭术语速查弹窗"
            data-testid="glossary-close"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-[#162033] text-slate-300 transition hover:border-sky-500/60 hover:text-sky-200 focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 搜索与分类过滤区 */}
        <div className="space-y-3 border-b border-slate-800/90 bg-[#0D1528] px-4 py-3.5 sm:px-6">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              ref={inputRef}
              type="text"
              role="searchbox"
              autoComplete="off"
              spellCheck={false}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="输入术语缩写、英文或中文，如 DOP、伪距、RTK、BOC、电离层、CGCS2000..."
              aria-label="搜索 GNSS 中英术语"
              data-testid="glossary-search-input"
              className="w-full rounded-xl border border-slate-700/90 bg-[#162033] py-2.5 pr-10 pl-10 text-sm text-slate-100 placeholder:text-slate-500 transition focus:border-sky-400 focus:ring-2 focus:ring-sky-500/25 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  inputRef.current?.focus();
                }}
                aria-label="清空搜索关键词"
                data-testid="glossary-search-clear"
                className="absolute top-1/2 right-2.5 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-700/70 hover:text-slate-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="术语章节分类">
              {GLOSSARY_CATEGORIES.map((cat) => {
                const isActive = category === cat.id;
                const count = categoryCounts[cat.id];
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setCategory(cat.id)}
                    data-testid={`glossary-category-${cat.id}`}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-sky-400 ${
                      isActive
                        ? 'border-sky-400 bg-sky-500/20 text-sky-200 shadow-[0_0_12px_rgba(56,189,248,0.18)]'
                        : 'border-slate-700/80 bg-[#162033] text-slate-300 hover:border-slate-500 hover:text-slate-100'
                    }`}
                  >
                    <span>{cat.shortLabel}</span>
                    <span
                      className={`font-mono-num text-[10px] ${
                        isActive ? 'text-sky-300' : 'text-slate-500'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="font-mono-num text-xs text-slate-400" data-testid="glossary-count">
              匹配 <span className="font-semibold text-sky-300">{filteredTerms.length}</span> / {GLOSSARY_TERMS.length} 条
            </div>
          </div>
        </div>

        {/* 术语列表滚动区 */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
          {filteredTerms.length === 0 ? (
            <div
              className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-700/90 bg-[#0F172A]/60 px-6 py-12 text-center"
              data-testid="glossary-empty"
            >
              <Search className="h-8 w-8 text-slate-500" />
              <p className="mt-3 text-sm font-semibold text-slate-200">未找到匹配的 GNSS 术语</p>
              <p className="mt-1 text-xs text-slate-400">
                可尝试搜索英文缩写（如 DOP、RTK、PRN、STEC）或切换回「全部」分类。
              </p>
              <button
                type="button"
                onClick={handleResetFilters}
                data-testid="glossary-reset-filters"
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3.5 py-1.5 text-xs font-medium text-sky-200 transition hover:bg-sky-500/25"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                重置搜索与分类
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2" data-testid="glossary-list">
              {filteredTerms.map((term) => {
                const constMeta = term.constellation ? CONSTELLATION_META[term.constellation] : null;
                return (
                  <article
                    key={term.id}
                    data-testid={`glossary-term-${term.id}`}
                    className="flex flex-col justify-between rounded-xl border border-slate-800/95 bg-[#0F172A]/95 p-4 transition hover:border-sky-500/45"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-num rounded-md border border-sky-500/35 bg-sky-500/12 px-2 py-0.5 text-xs font-bold text-sky-300">
                            <HighlightText text={term.abbr} tokens={queryTokens} />
                          </span>
                          {constMeta && (
                            <span
                              className="font-mono-num inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold"
                              style={{
                                borderColor: `${constMeta.color}55`,
                                backgroundColor: `${constMeta.color}18`,
                                color: constMeta.color,
                              }}
                            >
                              [{constMeta.badge}] {constMeta.short}
                            </span>
                          )}
                        </div>
                        <a
                          href={term.chapterAnchor}
                          onClick={onClose}
                          className="font-mono-num inline-flex shrink-0 items-center gap-0.5 rounded-md border border-slate-700/80 bg-[#162033] px-2 py-0.5 text-[11px] text-slate-300 transition hover:border-sky-500/50 hover:text-sky-300"
                          title={`跳转至 ${term.chapterLabel}`}
                        >
                          {term.chapterLabel}
                          <ArrowUpRight className="h-3 w-3" />
                        </a>
                      </div>

                      <h3 className="mt-2.5 text-sm font-semibold text-slate-100">
                        <HighlightText text={term.zh} tokens={queryTokens} />
                      </h3>
                      <div className="mt-0.5 text-xs text-slate-400">
                        <HighlightText text={term.en} tokens={queryTokens} />
                      </div>

                      <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
                        <HighlightText text={term.definition} tokens={queryTokens} />
                      </p>
                    </div>

                    {term.formulaOrMetric && (
                      <div className="font-mono-num mt-3 rounded-lg border border-slate-800 bg-[#080F1E] px-2.5 py-1.5 text-[11px] text-emerald-300/95">
                        <HighlightText text={term.formulaOrMetric} tokens={queryTokens} />
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* 底部状态栏 */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/90 bg-[#080D19] px-4 py-2.5 text-[11px] text-slate-400 sm:px-6">
          <span>覆盖第 01–06 章核心工程术语 · 点击右上角章节标签可快速定位正文</span>
          <span className="font-mono-num inline-flex items-center gap-1.5 text-emerald-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            100% 本地离线词库
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
