import { CONSTELLATION_META, type ConstellationId } from '../sim/constants';

export interface ConstellationSpecRow {
  id: ConstellationId;
  name: string;
  country: string;
  color: string;
  badge: string;
  nominalSats: string;
  orbitConfig: string;
  altitudeKm: string;
  inclination: string;
  period: string;
  coordinateFrame: string;
  timeSystem: string;
  leapSecondPolicy: string;
  multipleAccess: string;
  civilFrequencies: string;
  highlight: string;
}

export const CONSTELLATION_COMPARISON: ConstellationSpecRow[] = [
  {
    id: 'GPS',
    name: 'GPS (NAVSTAR)',
    country: '美国',
    color: CONSTELLATION_META.GPS.color,
    badge: 'G',
    nominalSats: '24+ 颗 MEO（在轨 31 颗）',
    orbitConfig: '6 个轨道面（非均匀槽位）',
    altitudeKm: '20,182 km (a = 26,560 km)',
    inclination: '55.0°',
    period: '11 h 58 m（半恒星日）',
    coordinateFrame: 'WGS-84 (G2139)',
    timeSystem: 'GPST（起始 1980-01-06）',
    leapSecondPolicy: '连续无闰秒（领先 UTC 18 s）',
    multipleAccess: 'CDMA',
    civilFrequencies: 'L1 (1575.42), L2C (1227.60), L5 (1176.45 MHz)',
    highlight: '全球最早建成、生态最完善，L5 频段支持航空生命安全级应用',
  },
  {
    id: 'BDS',
    name: '北斗三号 (BDS-3)',
    country: '中国',
    color: CONSTELLATION_META.BDS.color,
    badge: 'C',
    nominalSats: '30 颗（24 MEO + 3 IGSO + 3 GEO）',
    orbitConfig: '混合星座：MEO 3 轨道面 + 同步倾斜/静止轨',
    altitudeKm: 'MEO 21,528 km / IGSO·GEO 35,786 km',
    inclination: 'MEO·IGSO 55.0° / GEO 0°',
    period: 'MEO 12 h 53 m / IGSO·GEO 23 h 56 m',
    coordinateFrame: 'CGCS2000',
    timeSystem: 'BDT（起始 2006-01-01）',
    leapSecondPolicy: '连续无闰秒（落后 GPST 14 s）',
    multipleAccess: 'CDMA',
    civilFrequencies: 'B1C (1575.42), B1I (1561.098), B2a (1176.45), B3I (1268.52 MHz)',
    highlight: '独创混合轨道显著增强亚太区高仰角可见星，支持短报文与星基增强',
  },
  {
    id: 'GLONASS',
    name: 'GLONASS',
    country: '俄罗斯',
    color: CONSTELLATION_META.GLONASS.color,
    badge: 'R',
    nominalSats: '24 颗 MEO',
    orbitConfig: '3 个轨道面 × 8 星（Walker 24/3/1）',
    altitudeKm: '19,130 km (a = 25,508 km)',
    inclination: '64.8°',
    period: '11 h 15 m 44 s',
    coordinateFrame: 'PZ-90.11',
    timeSystem: 'GLONASST (UTC(SU) + 3 h)',
    leapSecondPolicy: '引入闰秒（与 UTC 同步跳变）',
    multipleAccess: 'FDMA（新一代 K/K2 兼播 CDMA）',
    civilFrequencies: 'G1 (1602+0.5625k), G2 (1246+0.4375k), G3 (1202.025 MHz)',
    highlight: '64.8° 大倾角专为高纬度及极区覆盖优化，传统采用 FDMA 频分多址',
  },
  {
    id: 'Galileo',
    name: 'Galileo',
    country: '欧盟',
    color: CONSTELLATION_META.Galileo.color,
    badge: 'E',
    nominalSats: '24+ 颗 MEO（含 6 备份）',
    orbitConfig: '3 个轨道面 × 8 星（Walker 24/3/1）',
    altitudeKm: '23,222 km (a = 29,600 km)',
    inclination: '56.0°',
    period: '14 h 04 m 45 s',
    coordinateFrame: 'GTRF',
    timeSystem: 'GST（起始 1999-08-22）',
    leapSecondPolicy: '连续无闰秒（与 GPST 对齐）',
    multipleAccess: 'CDMA',
    civilFrequencies: 'E1 (1575.42), E5a (1176.45), E5b (1207.14), E6 (1278.75 MHz)',
    highlight: '民用主导设计，E5 宽带 AltBOC 极抗多径，提供 HAS 免费高精度服务',
  },
];

export interface PositioningModeRow {
  mode: string;
  fullName: string;
  observable: string;
  accuracy: string;
  convergence: string;
  infrastructure: string;
  applications: string;
}

export const POSITIONING_MODE_COMPARISON: PositioningModeRow[] = [
  {
    mode: 'SPP',
    fullName: '标准单点定位 (Standard Point Positioning)',
    observable: '伪距（单频或双频无电离层）',
    accuracy: '2 – 10 m',
    convergence: '瞬时（秒级）',
    infrastructure: '仅需单台接收机与广播星历',
    applications: '消费级手机地图、车载导航、徒步轨迹记录',
  },
  {
    mode: 'DGNSS',
    fullName: '码差分定位 (Differential GNSS)',
    observable: '伪距差分（基站播发伪距改正数）',
    accuracy: '0.3 – 1.5 m',
    convergence: '瞬时（秒级）',
    infrastructure: '需参考基站或星基增强系统（SBAS）',
    applications: '近海航运、精准农业辅助、GIS 资产普查',
  },
  {
    mode: 'RTK',
    fullName: '实时动态载波相位差分 (Real-Time Kinematic)',
    observable: '双差载波相位 + 整周模糊度固定',
    accuracy: '1 – 2 cm（固定解 Fix）',
    convergence: '数秒 – 数十秒',
    infrastructure: '基站或 CORS 连续运行参考站网（基线 ≤ 30 km）',
    applications: '工程测量放样、无人机航测、L4 自动驾驶、农机无人驾驶',
  },
  {
    mode: 'PPP',
    fullName: '精密单点定位 (Precise Point Positioning)',
    observable: '非差双频载波相位 + 精密星历/钟差',
    accuracy: '2 – 5 cm（静态达毫米级）',
    convergence: '15 – 30 分钟（PPP-RTK 可缩至分钟级）',
    infrastructure: '全球精密轨道与钟差播发（如 IGS / Galileo HAS / BDS-3 PPP-B2b）',
    applications: '远海海洋测绘、地壳形变监测、无人区航空摄影测量',
  },
];

export const REFERENCE_STANDARDS = [
  { code: 'IS-GPS-200N / IS-GPS-705', title: 'GPS Navstar Space Segment / User Segment L1·L2·L5 Interface Specification' },
  { code: 'BDS-SIS-ICD-B1C / B2a', title: '北斗卫星导航系统空间信号接口控制文件（中国卫星导航系统管理办公室）' },
  { code: 'GLONASS ICD (Ed. 5.1)', title: 'GLONASS Interface Control Document (L1/L2 FDMA & L3 CDMA)' },
  { code: 'Galileo OS-SIS-ICD', title: 'European GNSS (Galileo) Open Service Signal-in-Space Interface Control Document' },
  { code: 'NIMA TR8350.2', title: 'Department of Defense World Geodetic System 1984 (WGS-84) Definition' },
  { code: 'Ashby (2003)', title: 'Relativity in the Global Positioning System, Living Reviews in Relativity' },
];
