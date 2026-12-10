import { L1_WAVELENGTH_M } from './constants';
import { createSeededRng, nextGaussian } from './matrix';

export type RtkSolutionStatus = 'Float' | 'Fix';

export interface RtkInput {
  baselineKm: number; // 基站-流动站基线长度 [0.5, 100] km
  dualFrequency: boolean; // 是否启用双频 (L1+L2/L5) 加速模糊度固定与削弱电离层残差
  epochSec: number; // 当前观测历元 [0, 120] s
}

export interface RtkEpochSample {
  t: number;
  sppErrorM: number;
  dgnssErrorM: number;
  rtkErrorM: number;
  status: RtkSolutionStatus;
  ratio: number;
}

export interface AmbiguitySnapshot {
  /** 相对真值整数 (0,0) 的浮点解偏置 (周 cycles) */
  floatN1: number;
  floatN2: number;
  /** 2D 置信椭圆半轴 (cycles) 与倾角 (rad) */
  sigmaMajorCycles: number;
  sigmaMinorCycles: number;
  angleRad: number;
  /** 最优整数候选与次优整数候选 */
  bestInteger: [number, number];
  secondInteger: [number, number];
  ratio: number;
  status: RtkSolutionStatus;
}

export interface RtkResult {
  baselineKm: number;
  dualFrequency: boolean;
  epochSec: number;
  /** 单站原始大气延迟参考 (cm) */
  singleStationAtmosCm: number;
  /** 双差电离层残余 (cm) */
  ddIonoResidualCm: number;
  /** 双差对流层残余 (cm) */
  ddTropoResidualCm: number;
  /** 双差合成大气残余 (cm，随基线严格单调递增) */
  ddAtmosResidualCm: number;
  /** 空间共模大气误差抵消率 [0, 1] */
  cancellationRatio: number;
  /** 首次固定时刻 (s)，若 120s 内未固定则为 null */
  timeToFixSec: number | null;
  /** 当前历元解算状态与各模式定位精度 */
  currentStatus: RtkSolutionStatus;
  currentRatio: number;
  currentRtkErrorM: number;
  currentDgnssErrorM: number;
  currentSppErrorM: number;
  ambiguity: AmbiguitySnapshot;
  /** 0..120 s 全历元收敛曲线 */
  series: RtkEpochSample[];
}

export const RATIO_FIX_THRESHOLD = 3.0;
const MAX_EPOCH_SEC = 120;

/**
 * 计算基线长度对应的双差空间去相关大气残差（cm）
 * 保证随 baselineKm 严格单调递增
 */
export function computeBaselineDecorrelation(baselineKm: number, dualFrequency: boolean) {
  const B = Math.max(0.1, baselineKm);
  // 典型单站电离层+对流层总延迟约 550 cm (5.5 m)
  const singleStationAtmosCm = 550;
  // 双差电离层残差：单频约 2.4 ppm (0.24 cm/km)，双频无电离层/宽巷辅助削弱至 ~0.85 ppm (0.085 cm/km)
  const ddIonoResidualCm = B * (dualFrequency ? 0.085 : 0.24);
  // 双差对流层残差：非色散约 0.65 ppm (0.065 cm/km)
  const ddTropoResidualCm = B * 0.065;
  const ddAtmosResidualCm = Math.hypot(ddIonoResidualCm, ddTropoResidualCm);
  const cancellationRatio = Math.max(0, Math.min(0.999, 1 - ddAtmosResidualCm / singleStationAtmosCm));
  return {
    singleStationAtmosCm,
    ddIonoResidualCm,
    ddTropoResidualCm,
    ddAtmosResidualCm,
    cancellationRatio,
  };
}

/**
 * 评估单个历元 t (0..120s) 的 2D 整周模糊度搜索、Ratio 检验与 Float/Fix 状态
 */
function evaluateAmbiguityAtEpoch(
  t: number,
  ddAtmosResidualCm: number,
  dualFrequency: boolean,
): AmbiguitySnapshot {
  const wavelengthCm = L1_WAVELENGTH_M * 100; // ~19.03 cm

  // 大气残差引起的系统性浮点偏置（周）：基线拉长至 50-60 km 后偏置逼近 0.4-0.5 周（落于两整数之间）
  const rawAtmosCycles = ddAtmosResidualCm / wavelengthCm;
  const biasN1 = Math.min(0.49, rawAtmosCycles * 1.45);
  const biasN2 = Math.min(0.46, rawAtmosCycles * 0.95);

  // 随观测历元推进，几何变化令初始随机浮点偏差逐渐收敛至系统大气偏置底限
  const tauConv = dualFrequency ? 10.5 : 32.0;
  const decay = Math.exp(-t / tauConv);

  const floatN1 = biasN1 + 0.52 * decay;
  const floatN2 = biasN2 - 0.38 * decay;

  // LAMBDA 降相关后 2D 置信椭圆半轴随历元收缩，同时受大气残差下界制约
  const atmosFloorCycles = 0.08 + rawAtmosCycles * 0.55;
  const sigmaMajorCycles = atmosFloorCycles * 1.35 + (dualFrequency ? 1.05 : 1.65) * decay;
  const sigmaMinorCycles = atmosFloorCycles * 0.95 + (dualFrequency ? 0.68 : 1.05) * decay;
  const angleRad = 0.42 - 0.12 * (1 - decay);

  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);
  const invVar1 = 1 / (sigmaMajorCycles * sigmaMajorCycles);
  const invVar2 = 1 / (sigmaMinorCycles * sigmaMinorCycles);

  // 在 7×7 整周格点上执行真实加权最小二乘整数搜索
  let bestDist = Infinity;
  let secondDist = Infinity;
  let bestInteger: [number, number] = [0, 0];
  let secondInteger: [number, number] = [1, 0];

  for (let n1 = -3; n1 <= 3; n1++) {
    for (let n2 = -3; n2 <= 3; n2++) {
      const d1 = n1 - floatN1;
      const d2 = n2 - floatN2;
      // 投影到椭圆主轴坐标系计算马氏距离平方 R(n)
      const u = d1 * cosA + d2 * sinA;
      const v = -d1 * sinA + d2 * cosA;
      const distSq = u * u * invVar1 + v * v * invVar2;

      if (distSq < bestDist) {
        secondDist = bestDist;
        secondInteger = bestInteger;
        bestDist = distSq;
        bestInteger = [n1, n2];
      } else if (distSq < secondDist) {
        secondDist = distSq;
        secondInteger = [n1, n2];
      }
    }
  }

  // 当浮点解极其接近真值整数且椭圆足够小时，防止除零同时反映高置信度
  const effectiveR1 = Math.max(bestDist, 0.08);
  const ratio = Math.min(25, secondDist / effectiveR1);
  const status: RtkSolutionStatus =
    ratio >= RATIO_FIX_THRESHOLD && bestInteger[0] === 0 && bestInteger[1] === 0 ? 'Fix' : 'Float';

  return {
    floatN1,
    floatN2,
    sigmaMajorCycles,
    sigmaMinorCycles,
    angleRad,
    bestInteger,
    secondInteger,
    ratio,
    status,
  };
}

/**
 * RTK 双差空间去相关与整周模糊度 Float -> Fix 完整仿真
 */
export function simulateRtk(input: RtkInput): RtkResult {
  const baselineKm = Math.max(0.5, Math.min(100, input.baselineKm));
  const dualFrequency = input.dualFrequency;
  const epochSec = Math.max(0, Math.min(MAX_EPOCH_SEC, Math.round(input.epochSec)));

  const decor = computeBaselineDecorrelation(baselineKm, dualFrequency);
  const rng = createSeededRng(202606);

  const series: RtkEpochSample[] = [];
  let timeToFixSec: number | null = null;
  let latchedFix = false;

  for (let t = 0; t <= MAX_EPOCH_SEC; t++) {
    const amb = evaluateAmbiguityAtEpoch(t, decor.ddAtmosResidualCm, dualFrequency);
    // 真实 RTK 滤波器在首次固定且残差允许时会保持固定锁定
    if (!latchedFix && amb.status === 'Fix') {
      latchedFix = true;
      timeToFixSec = t;
    }
    const status: RtkSolutionStatus = latchedFix ? 'Fix' : amb.status;

    const jitter = nextGaussian(rng);
    // SPP 典型米级单点定位误差 (~2.4 m 含轻微起伏)
    const sppErrorM = Math.max(1.2, 2.45 + 0.35 * Math.sin(t * 0.09) + 0.12 * jitter);
    // DGNSS 伪距差分误差（随基线轻微恶化，亚米到米级）
    const dgnssErrorM = Math.max(
      0.28,
      0.42 + 0.008 * baselineKm + 0.06 * Math.cos(t * 0.11) + 0.03 * jitter,
    );

    // RTK 误差：Float 分米级逐渐收敛；Fix 跃迁至 1–2 cm 级（含 1 ppm 基线项）
    let rtkErrorM: number;
    if (status === 'Fix') {
      const fixBaseM = 0.008 + 0.0008 * baselineKm; // 8 mm + 0.8 ppm (5 km -> ~1.2 cm)
      rtkErrorM = Math.max(0.006, fixBaseM + Math.abs(jitter) * 0.0025);
    } else {
      const tau = dualFrequency ? 14 : 38;
      const floatBaseM = 0.12 + (decor.ddAtmosResidualCm / 100) * 1.8 + 0.42 * Math.exp(-t / tau);
      rtkErrorM = Math.max(0.08, floatBaseM + 0.015 * jitter);
    }

    series.push({
      t,
      sppErrorM,
      dgnssErrorM,
      rtkErrorM,
      status,
      ratio: amb.ratio,
    });
  }

  const currentSample = series[epochSec] ?? series[series.length - 1];
  const currentAmbiguity = evaluateAmbiguityAtEpoch(epochSec, decor.ddAtmosResidualCm, dualFrequency);
  if (currentSample.status === 'Fix') {
    currentAmbiguity.status = 'Fix';
  }

  return {
    baselineKm,
    dualFrequency,
    epochSec,
    ...decor,
    timeToFixSec,
    currentStatus: currentSample.status,
    currentRatio: currentSample.ratio,
    currentRtkErrorM: currentSample.rtkErrorM,
    currentDgnssErrorM: currentSample.dgnssErrorM,
    currentSppErrorM: currentSample.sppErrorM,
    ambiguity: currentAmbiguity,
    series,
  };
}
