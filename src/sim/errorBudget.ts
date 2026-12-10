import {
  DEG2RAD,
  EARTH_RADIUS_M,
  EARTH_ROTATION_RATE,
  FREQUENCIES_HZ,
  MU_EARTH,
  SECONDS_PER_DAY,
  SPEED_OF_LIGHT,
} from './constants';
import { createSeededRng, nextGaussian } from './matrix';

export type IonoMode = 'single_raw' | 'single_klobuchar' | 'dual_if';
export type MultipathEnv = 'open' | 'suburban' | 'urban';

export interface ErrorBudgetInput {
  relativityCorrected: boolean;
  operationHours: number; // 运行持续时间 [1/60, 24] 小时
  ionoMode: IonoMode;
  vtecTecu: number; // 垂直总电子含量 [5, 120] TECU (1 TECU = 1e16 el/m^2)
  troposphereCorrected: boolean;
  elevationDeg: number; // 卫星仰角 [5, 90] deg
  multipathEnv: MultipathEnv;
  pdop?: number; // 用于计算 95% 水平定位误差参考值
}

export interface ErrorItem {
  key: string;
  label: string;
  valueM: number;
  color: string;
  note: string;
}

export interface ErrorBudgetResult {
  relativitySrUsPerDay: number; // 狭义相对论 (-7.2 μs/天)
  relativityGrUsPerDay: number; // 广义相对论 (+45.7 μs/天)
  relativityNetUsPerDay: number; // 净频偏 (+38.6 μs/天)
  relativityDrift24hKm: number; // 24小时未修正漂移 (km)
  relativityErrorM: number; // 当前开启/关闭与运行时间下的误差 (m)

  ionoL1RawM: number;
  ionoL5RawM: number;
  ionoResidualM: number;
  dualFreqNoiseFactor: number; // 1.0 (单频) 或 ~2.59 (L1+L5)

  tropoRawM: number;
  tropoResidualM: number;

  ephemerisM: number;
  satClockM: number;
  multipathM: number;
  receiverNoiseM: number;

  items: ErrorItem[];
  uereM: number;
  estimatedPosSigmaM: number;
  cep95M: number;
  scatterPoints: Array<{ dxM: number; dyM: number }>;
}

const GPS_ORBIT_RADIUS_M = 26_560_000;
const IONO_SHELL_HEIGHT_M = 350_000;
const J2_EARTH = 1.08263e-3;

const MULTIPATH_BASE_M: Record<MultipathEnv, number> = {
  open: 0.35,
  suburban: 1.2,
  urban: 3.8,
};

/**
 * 精确解析计算 GPS 卫星相对论频偏（WGS-84 物理常数）：
 * - 狭义相对论（卫星轨道速率 v = sqrt(μ/a)）：Δf/f = -v^2 / (2 c^2) ≈ -7.21 μs/天
 * - 广义相对论（地球引力势差含 J2 扁率修正 + 地面赤道自转参考面）：≈ +45.79 μs/天
 * - 净相对论钟漂：≈ +38.57 μs/天（不修正 24 小时约产生 11.56 km 距离误差）
 */
export function computeRelativityShift(): {
  srUsPerDay: number;
  grUsPerDay: number;
  netUsPerDay: number;
  drift24hKm: number;
} {
  const c2 = SPEED_OF_LIGHT * SPEED_OF_LIGHT;
  const vSatSq = MU_EARTH / GPS_ORBIT_RADIUS_M;
  const vGroundSq = Math.pow(EARTH_ROTATION_RATE * EARTH_RADIUS_M, 2);

  // 狭义相对论（卫星高速运动引起星钟变慢）
  const dfSr = -vSatSq / (2 * c2);
  // 广义相对论 + 大地水准面参考势（含 J2 与地面自转势能，等价于 Ashby 2003 标准 GPS 势差）
  const dfGr =
    (MU_EARTH / c2) * ((1 + 0.5 * J2_EARTH) / EARTH_RADIUS_M - 1 / GPS_ORBIT_RADIUS_M) +
    vGroundSq / (2 * c2);

  const srUsPerDay = dfSr * SECONDS_PER_DAY * 1e6;
  const grUsPerDay = dfGr * SECONDS_PER_DAY * 1e6;
  const netUsPerDay = srUsPerDay + grUsPerDay;
  const drift24hKm = ((netUsPerDay * 1e-6) * SPEED_OF_LIGHT) / 1000;

  return { srUsPerDay, grUsPerDay, netUsPerDay, drift24hKm };
}

/**
 * 计算 L1 + L5 双频无电离层组合的白噪声放大系数
 * γ = sqrt(f1^4 + f5^4) / (f1^2 - f5^2) ≈ 2.5883
 */
export function computeDualFreqNoiseFactor(
  f1Hz = FREQUENCIES_HZ.GPS_L1,
  f2Hz = FREQUENCIES_HZ.GPS_L5,
): number {
  const f1Sq = f1Hz * f1Hz;
  const f2Sq = f2Hz * f2Hz;
  return Math.sqrt(f1Sq * f1Sq + f2Sq * f2Sq) / Math.abs(f1Sq - f2Sq);
}

/**
 * 完整 GNSS 单点定位误差预算与物理修正仿真模型
 */
export function simulateErrorBudget(input: ErrorBudgetInput): ErrorBudgetResult {
  const {
    relativityCorrected,
    operationHours,
    ionoMode,
    vtecTecu,
    troposphereCorrected,
    elevationDeg,
    multipathEnv,
    pdop = 2.0,
  } = input;

  const elRad = Math.max(5, Math.min(90, elevationDeg)) * DEG2RAD;
  const cosEl = Math.cos(elRad);
  const sinEl = Math.sin(elRad);

  // 1. 相对论误差
  const rel = computeRelativityShift();
  const relativityErrorM = relativityCorrected
    ? 0
    : ((rel.netUsPerDay * 1e-6) * (operationHours / 24)) * SPEED_OF_LIGHT;

  // 2. 电离层色散延迟（单层薄壳映射函数 H_ion = 350 km）
  const sinZPrime = (EARTH_RADIUS_M / (EARTH_RADIUS_M + IONO_SHELL_HEIGHT_M)) * cosEl;
  const ionoMapping = 1 / Math.sqrt(Math.max(0.05, 1 - sinZPrime * sinZPrime));
  const stec = vtecTecu * 1e16 * ionoMapping;

  const f1 = FREQUENCIES_HZ.GPS_L1;
  const f5 = FREQUENCIES_HZ.GPS_L5;
  const ionoL1RawM = (40.3 * stec) / (f1 * f1);
  const ionoL5RawM = (40.3 * stec) / (f5 * f5);

  const gammaIf = computeDualFreqNoiseFactor(f1, f5);
  let ionoResidualM = ionoL1RawM;
  let dualFreqNoiseFactor = 1.0;

  if (ionoMode === 'single_klobuchar') {
    ionoResidualM = 0.45 * ionoL1RawM;
  } else if (ionoMode === 'dual_if') {
    // 精确验证 P_IF = (f1^2 * I1 - f5^2 * I5) / (f1^2 - f5^2) = 0
    ionoResidualM = Math.abs((f1 * f1 * ionoL1RawM - f5 * f5 * ionoL5RawM) / (f1 * f1 - f5 * f5));
    dualFreqNoiseFactor = gammaIf;
  }

  // 3. 对流层非色散延迟（天顶干延迟 2.30 m + 湿延迟 0.22 m）
  const tropoMapping = 1 / Math.sqrt(sinEl * sinEl + 0.002);
  const tropoRawM = (2.3 + 0.22) * tropoMapping;
  const tropoResidualM = troposphereCorrected ? 0.06 * tropoMapping : tropoRawM;

  // 4. 轨道星历、星钟、多径与接收机热噪声
  const ephemerisM = 0.8;
  const satClockM = 0.9;
  // 低仰角会适度放大地面反射多径
  const mpElevScale = 1 + 0.45 * (1 - sinEl);
  const multipathM = MULTIPATH_BASE_M[multipathEnv] * mpElevScale * dualFreqNoiseFactor;
  const receiverNoiseM = 0.25 * dualFreqNoiseFactor;

  const items: ErrorItem[] = [
    {
      key: 'relativity',
      label: '相对论频偏未修正项',
      valueM: relativityErrorM,
      color: '#EF4444',
      note: relativityCorrected ? '已由出厂频偏与星历偏心率项修正' : `运行 ${operationHours.toFixed(2)} h 累积漂移`,
    },
    {
      key: 'ionosphere',
      label: '电离层色散延迟',
      valueM: ionoResidualM,
      color: '#F59E0B',
      note:
        ionoMode === 'dual_if'
          ? `L1+L5 无电离层组合清零（噪声放大 ${gammaIf.toFixed(2)}×）`
          : ionoMode === 'single_klobuchar'
            ? 'Klobuchar 模型约消除 55%'
            : `L1 单频原始群延迟（斜路径因子 ${ionoMapping.toFixed(2)}×）`,
    },
    {
      key: 'troposphere',
      label: '对流层延迟',
      valueM: tropoResidualM,
      color: '#A855F7',
      note: troposphereCorrected ? 'Saastamoinen 模型改正后湿分量残余' : '未改正中性大气总延迟',
    },
    {
      key: 'multipath',
      label: '多径反射误差',
      valueM: multipathM,
      color: '#F43F5E',
      note: dualFreqNoiseFactor > 1 ? `受双频组合放大 ${dualFreqNoiseFactor.toFixed(2)}×` : '随仰角降低与建筑遮挡增大',
    },
    {
      key: 'ephemeris',
      label: '广播星历轨道误差',
      valueM: ephemerisM,
      color: '#38BDF8',
      note: '广播星历标称径向误差 ~0.8 m',
    },
    {
      key: 'satClock',
      label: '卫星原子钟误差',
      valueM: satClockM,
      color: '#0EA5E9',
      note: '广播星钟多项式拟合残余 ~0.9 m',
    },
    {
      key: 'noise',
      label: '接收机热噪声',
      valueM: receiverNoiseM,
      color: '#10B981',
      note: dualFreqNoiseFactor > 1 ? `码噪声经双频组合放大至 ${receiverNoiseM.toFixed(2)} m` : 'DLL 码跟踪热噪声',
    },
  ];

  // 总等效用户测距误差 UERE = sqrt(sum(sigma_k^2))
  const uereM = Math.sqrt(items.reduce((acc, it) => acc + it.valueM * it.valueM, 0));
  const estimatedPosSigmaM = uereM * pdop;
  // 2D 水平 95% 半径参考 (HDOP ≈ 0.65 * PDOP, factor 2.4477 / sqrt(2) ≈ 1.73)
  const cep95M = uereM * (pdop * 0.65) * 1.73;

  // 确定性散点云（80 点）用于靶盘可视化
  const rng = createSeededRng(778899);
  const scatterPoints: Array<{ dxM: number; dyM: number }> = [];
  const sigmaAxis = (uereM * pdop * 0.65) / Math.SQRT2;
  for (let i = 0; i < 80; i++) {
    scatterPoints.push({
      dxM: nextGaussian(rng) * sigmaAxis,
      dyM: nextGaussian(rng) * sigmaAxis,
    });
  }

  return {
    relativitySrUsPerDay: rel.srUsPerDay,
    relativityGrUsPerDay: rel.grUsPerDay,
    relativityNetUsPerDay: rel.netUsPerDay,
    relativityDrift24hKm: rel.drift24hKm,
    relativityErrorM,
    ionoL1RawM,
    ionoL5RawM,
    ionoResidualM,
    dualFreqNoiseFactor,
    tropoRawM,
    tropoResidualM,
    ephemerisM,
    satClockM,
    multipathM,
    receiverNoiseM,
    items,
    uereM,
    estimatedPosSigmaM,
    cep95M,
    scatterPoints,
  };
}
