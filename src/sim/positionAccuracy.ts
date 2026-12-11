import { computeDop, type DopResult, type SkySatellite } from './dop';
import {
  simulateErrorBudget,
  type ErrorBudgetResult,
  type IonoMode,
  type MultipathEnv,
} from './errorBudget';

/** 1D 垂直 95% 置信因子: sqrt(chi^2_{1, 0.95}) = Phi^{-1}(0.975) */
export const FACTOR_1D_95 = 1.95996398454;

/** 2D 水平 95% 圆概率置信因子: sqrt(chi^2_{2, 0.95} / 2) = sqrt(5.9914645 / 2) */
export const FACTOR_2D_95 = 2.44774683068 / Math.SQRT2;

/** 3D 球概率 95% 置信因子: sqrt(chi^2_{3, 0.95} / 3) = sqrt(7.814727903 / 3) */
export const FACTOR_3D_95 = Math.sqrt(7.814727903 / 3);

/** 标称参考 PDOP（与 errorBudget.ts 默认参考 PDOP = 2.0 一致） */
export const NOMINAL_PDOP_REF = 2.0;

/** 标称双频开阔天空 UERE 基准 (m) */
export const NOMINAL_UERE_REF_M = 2.0;

/** 主瓶颈判定优势比阈值（>= 1.35 为几何主导，<= 1/1.35 为伪距误差源主导） */
export const BOTTLENECK_DOMINANCE_RATIO = 1.35;

export type BottleneckPrimary =
  | 'geometry'
  | 'pseudorange'
  | 'balanced'
  | 'underdetermined'
  | 'singular';

export type AccuracySeverity = 'nominal' | 'elevated' | 'severe' | 'critical';

export interface PositionAccuracyInput {
  satellites: SkySatellite[];
  /** 截止高度角掩膜（度，[0, 90]，默认 10；UI 滑块保持 0°–45°） */
  elevationMaskDeg?: number;
  relativityCorrected: boolean;
  /** 持续运行时间（小时，[1/60, 24]；关闭相对论时生效） */
  operationHours: number;
  ionoMode: IonoMode;
  /** 垂直总电子含量（TECU，支持 >= 0 含 120+ 极端电离层暴，不设 120 上限截断） */
  vtecTecu: number;
  troposphereCorrected: boolean;
  multipathEnv: MultipathEnv;
  /**
   * 可选：显式指定大气斜路径映射仰角（度，夹紧至 [5, 90]）。
   * 若省略：当存在可见星时取可见星平均仰角（夹紧至 [5, 90]），否则取 Math.max(15, elevationMaskDeg)。
   */
  elevationDeg?: number;
}

export interface ErrorContribution {
  key: string;
  label: string;
  valueM: number;
  /** 该误差源方差占总 UERE^2 的百分比 [0, 100] */
  varianceSharePct: number;
  color: string;
}

export interface BottleneckDiagnosis {
  primary: BottleneckPrimary;
  severity: AccuracySeverity;
  label: string;
  summary: string;
  /** PDOP / NOMINAL_PDOP_REF（不可解时为 null） */
  geometryFactor: number | null;
  /** UERE / NOMINAL_UERE_REF_M */
  pseudorangeFactor: number;
  /** geometryFactor / pseudorangeFactor（不可解时为 null） */
  dominanceRatio: number | null;
  /** 几何相对贡献占比 [0, 100]（不可解时为 100） */
  geometrySharePct: number;
  /** 伪距相对贡献占比 [0, 100]（不可解时为 0） */
  pseudorangeSharePct: number;
  dominantErrorKey: string;
  dominantErrorLabel: string;
  dominantErrorM: number;
  /** 针对当前工况的可执行中文工程优化建议（1–4 条） */
  recommendations: string[];
}

export interface PositionAccuracyResult {
  solvable: boolean;
  status: 'ok' | 'underdetermined' | 'singular';
  effectiveElevationDeg: number;
  dop: DopResult;
  errorBudget: ErrorBudgetResult;
  uereM: number;
  dualFreqNoiseFactor: number;
  /** 水平均方根误差 HRMS = HDOP * UERE（不可解时 null） */
  hrmsM: number | null;
  /** 水平 95% 置信半径 H95 = FACTOR_2D_95 * HRMS（不可解时 null） */
  h95M: number | null;
  /** 垂直均方根误差 VRMS = VDOP * UERE（不可解时 null） */
  vrmsM: number | null;
  /** 垂直 95% 置信界 V95 = FACTOR_1D_95 * VRMS（不可解时 null） */
  v95M: number | null;
  /** 三维均方根误差 RMS_3D = PDOP * UERE（不可解时 null） */
  rms3dM: number | null;
  /** 三维 95% 置信半径 P95_3D = FACTOR_3D_95 * RMS_3D（不可解时 null） */
  p95_3dM: number | null;
  contributions: ErrorContribution[];
  bottleneck: BottleneckDiagnosis;
}

function clampFinite(value: number | undefined, min: number, max: number, fallback: number): number {
  if (value === undefined || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, value));
}

function pushUniqueRecommendation(list: string[], item: string): void {
  if (list.length < 4 && !list.includes(item)) {
    list.push(item);
  }
}

function buildRecommendations(params: {
  input: PositionAccuracyInput;
  maskDeg: number;
  dop: DopResult;
  primary: BottleneckPrimary;
  geometryFactor: number | null;
  dualFreqNoiseFactor: number;
  dominant: ErrorContribution;
}): string[] {
  const { input, maskDeg, dop, primary, geometryFactor, dualFreqNoiseFactor, dominant } = params;
  const recs: string[] = [];

  if (primary === 'underdetermined') {
    pushUniqueRecommendation(
      recs,
      `当前截止高度角 ${maskDeg.toFixed(0)}° 下仅 ${dop.visibleCount} 颗可见星（少于 4 颗）：建议适当降低截止高度角掩膜，或融合 GPS + BDS-3 + Galileo + GLONASS 多星座观测以恢复 ≥ 4 颗可解星数。`,
    );
    if (input.ionoMode === 'single_raw' && input.vtecTecu >= 60) {
      pushUniqueRecommendation(
        recs,
        '待恢复可解构型后，建议启用 L1+L5 双频无电离层组合以抑制高 VTEC 电离层群延迟。',
      );
    }
    return recs;
  }

  if (primary === 'singular') {
    pushUniqueRecommendation(
      recs,
      '可见星共面或方位近乎共线导致设计矩阵 H^T H 奇异：建议补入天顶高仰角卫星或东/西/南/北跨方位分布卫星，打破几何共面性使法方程恢复满秩可逆。',
    );
    return recs;
  }

  // 可解工况下的几何构型建议
  if (primary === 'geometry' || (geometryFactor !== null && geometryFactor >= 1.5)) {
    pushUniqueRecommendation(
      recs,
      `空间几何退化（PDOP = ${dop.pdop!.toFixed(2)}）：建议开启 GPS + BDS-3 + Galileo + GLONASS 多星座融合，避免卫星聚集天顶或受南北向城市峡谷遮挡，并权衡下调截止高度角（当前 ${maskDeg.toFixed(0)}°）以改善观测几何。`,
    );
  }

  // 垂直各向异性提示
  if (dop.vdop !== null && dop.hdop !== null && dop.vdop > dop.hdop * 1.8) {
    pushUniqueRecommendation(
      recs,
      `高程几何显著弱于水平方向（VDOP ${dop.vdop.toFixed(2)} > 1.8 × HDOP ${dop.hdop.toFixed(2)}）：因地平线遮挡仅能观测上半球卫星，需尽量保留方位分散的中低仰角卫星以约束垂直向自由度。`,
    );
  }

  // 主导伪距误差源工程建议
  switch (dominant.key) {
    case 'relativity':
      pushUniqueRecommendation(
        recs,
        '相对论频偏未修正是当前最大误差源：必须启用出厂星钟频率预偏置（-4.465×10⁻¹⁰）并在导航电文中加入轨道偏心率相对论改正项。',
      );
      break;
    case 'ionosphere':
      if (input.ionoMode !== 'dual_if') {
        pushUniqueRecommendation(
          recs,
          '电离层色散延迟占主导：建议切换至 L1+L5 双频无电离层组合（P_IF）以消除一阶电离层延迟，同时注意其会带来约 2.59× 的码噪声与多径放大权衡。',
        );
      } else {
        pushUniqueRecommendation(
          recs,
          '一阶电离层延迟已通过双频无电离层组合清零，残余高阶电离层项已可忽略。',
        );
      }
      break;
    case 'multipath':
      if (input.ionoMode === 'dual_if' && input.multipathEnv === 'urban') {
        pushUniqueRecommendation(
          recs,
          `城市峡谷强多径叠加双频组合放大（${dualFreqNoiseFactor.toFixed(2)}×）是核心瓶颈：建议改用扼流圈/抗多径极化天线、BOC 窄相关器跟踪，并在几何余量允许时适度提高截止高度角掩膜。`,
        );
      } else {
        pushUniqueRecommendation(
          recs,
          '多径反射误差占主导：建议采用扼流圈抗多径天线与窄相关器跟踪环路抑制反射信号，并在星座几何冗余充足时适度抬高截止高度角掩膜以剔除低仰角反射星。',
        );
      }
      break;
    case 'troposphere':
      pushUniqueRecommendation(
        recs,
        '未修正对流层中性大气延迟占主导：建议立即开启 Saastamoinen 模型改正干/湿分量，将残余误差压低至分米级。',
      );
      break;
    case 'ephemeris':
    case 'satClock':
    case 'noise':
    default:
      pushUniqueRecommendation(
        recs,
        '当前伪距误差受广播星历/星钟及码测量热噪声的米级物理天花板限制：若需突破至分米/厘米级，请衔接第 6 章切换至 DGNSS / RTK / PPP 载波相位差分定位。',
      );
      break;
  }

  // 确保对有明显误差但尚未建议第 6 章的工况给出清晰精度边界提示
  if (
    recs.length < 3 &&
    dominant.key !== 'ephemeris' &&
    dominant.key !== 'satClock' &&
    dominant.key !== 'noise'
  ) {
    pushUniqueRecommendation(
      recs,
      '即使完成广播星历单点定位（SPP）的几何与大气改正，码伪距仍存在 ~1.5–2 m 基准上限；厘米级应用需在第 6 章引入 RTK/PPP 载波相位观测。',
    );
  }

  return recs;
}

/**
 * 端到端定位精度评估与主瓶颈诊断引擎（耦合 DOP 几何因子与 UERE 伪距误差预算）
 */
export function evaluatePositionAccuracy(input: PositionAccuracyInput): PositionAccuracyResult {
  const maskDeg = clampFinite(input.elevationMaskDeg, 0, 90, 10);
  const operationHours = clampFinite(input.operationHours, 1 / 60, 24, 1);
  const vtecTecu = Number.isFinite(input.vtecTecu) ? Math.max(0, input.vtecTecu) : 25;

  const rawSatellites = Array.isArray(input.satellites) ? input.satellites : [];
  const sanitizedSatellites = rawSatellites.filter(
    (s) =>
      Number.isFinite(s.azDeg) &&
      Number.isFinite(s.elDeg) &&
      s.elDeg >= 0 &&
      s.elDeg <= 90,
  );
  const visibleSats = sanitizedSatellites.filter((s) => s.elDeg >= maskDeg - 1e-9);

  let effectiveElevationDeg: number;
  if (input.elevationDeg !== undefined && Number.isFinite(input.elevationDeg)) {
    effectiveElevationDeg = Math.max(5, Math.min(90, input.elevationDeg));
  } else if (visibleSats.length > 0) {
    const meanEl = visibleSats.reduce((acc, s) => acc + s.elDeg, 0) / visibleSats.length;
    effectiveElevationDeg = Math.max(5, Math.min(90, meanEl));
  } else {
    effectiveElevationDeg = Math.max(15, maskDeg);
  }

  const budget0 = simulateErrorBudget({
    relativityCorrected: input.relativityCorrected,
    operationHours,
    ionoMode: input.ionoMode,
    vtecTecu,
    troposphereCorrected: input.troposphereCorrected,
    elevationDeg: effectiveElevationDeg,
    multipathEnv: input.multipathEnv,
    pdop: NOMINAL_PDOP_REF,
  });

  const dop = computeDop(sanitizedSatellites, maskDeg, budget0.uereM);

  const solvable =
    dop.solvable &&
    dop.hdop !== null &&
    dop.vdop !== null &&
    dop.pdop !== null &&
    Number.isFinite(dop.hdop) &&
    Number.isFinite(dop.vdop) &&
    Number.isFinite(dop.pdop);

  const errorBudget = solvable
    ? simulateErrorBudget({
        relativityCorrected: input.relativityCorrected,
        operationHours,
        ionoMode: input.ionoMode,
        vtecTecu,
        troposphereCorrected: input.troposphereCorrected,
        elevationDeg: effectiveElevationDeg,
        multipathEnv: input.multipathEnv,
        pdop: dop.pdop!,
      })
    : budget0;

  const uereM = errorBudget.uereM;
  const dualFreqNoiseFactor = errorBudget.dualFreqNoiseFactor;

  const status: PositionAccuracyResult['status'] = solvable
    ? 'ok'
    : dop.reason === 'singular'
      ? 'singular'
      : 'underdetermined';

  const hrmsM = solvable ? dop.hdop! * uereM : null;
  const h95M = hrmsM !== null ? FACTOR_2D_95 * hrmsM : null;
  const vrmsM = solvable ? dop.vdop! * uereM : null;
  const v95M = vrmsM !== null ? FACTOR_1D_95 * vrmsM : null;
  const rms3dM = solvable ? dop.pdop! * uereM : null;
  const p95_3dM = rms3dM !== null ? FACTOR_3D_95 * rms3dM : null;

  const uereSq = uereM * uereM;
  const contributions: ErrorContribution[] = errorBudget.items
    .map((item) => ({
      key: item.key,
      label: item.label,
      valueM: item.valueM,
      varianceSharePct: uereSq > 0 ? ((item.valueM * item.valueM) / uereSq) * 100 : 0,
      color: item.color,
    }))
    .sort((a, b) => b.valueM - a.valueM);

  const dominant: ErrorContribution = contributions[0] ?? {
    key: 'none',
    label: '无显著误差',
    valueM: 0,
    varianceSharePct: 0,
    color: '#94A3B8',
  };

  const pseudorangeFactor = uereM / NOMINAL_UERE_REF_M;

  let bottleneck: BottleneckDiagnosis;

  if (!solvable) {
    const primary: BottleneckPrimary = status === 'singular' ? 'singular' : 'underdetermined';
    const label = primary === 'singular' ? '几何构型奇异（不可解）' : '可见卫星不足（欠定）';
    const summary =
      primary === 'singular'
        ? `当前 ${dop.visibleCount} 颗可见星几乎共面或共线，法方程 H^T H 奇异不可逆，无法解算三维坐标（即使 UERE = ${uereM.toFixed(2)} m 亦无定位解）。`
        : `截止高度角 ${maskDeg.toFixed(0)}° 下仅 ${dop.visibleCount} 颗有效可见星（需 ≥ 4 颗），未知数多于观测方程，当前状态欠定不可解。`;

    bottleneck = {
      primary,
      severity: 'critical',
      label,
      summary,
      geometryFactor: null,
      pseudorangeFactor,
      dominanceRatio: null,
      geometrySharePct: 100,
      pseudorangeSharePct: 0,
      dominantErrorKey: dominant.key,
      dominantErrorLabel: dominant.label,
      dominantErrorM: dominant.valueM,
      recommendations: buildRecommendations({
        input,
        maskDeg,
        dop,
        primary,
        geometryFactor: null,
        dualFreqNoiseFactor,
        dominant,
      }),
    };
  } else {
    const pdopVal = dop.pdop!;
    const rms3dVal = rms3dM!;
    const geometryFactor = pdopVal / NOMINAL_PDOP_REF;
    const dominanceRatio = geometryFactor / Math.max(1e-9, pseudorangeFactor);
    const factorSum = geometryFactor + pseudorangeFactor;
    const geometrySharePct = factorSum > 0 ? (geometryFactor / factorSum) * 100 : 50;
    const pseudorangeSharePct = 100 - geometrySharePct;

    let primary: BottleneckPrimary;
    let label: string;

    if (dominanceRatio >= BOTTLENECK_DOMINANCE_RATIO) {
      primary = 'geometry';
      label = '空间几何构型主导';
    } else if (dominanceRatio <= 1 / BOTTLENECK_DOMINANCE_RATIO) {
      primary = 'pseudorange';
      label = '伪距误差源主导';
    } else {
      primary = 'balanced';
      label = rms3dVal >= 15 ? '几何与伪距双瓶颈叠加' : '构型与测距均衡';
    }

    let severity: AccuracySeverity;
    if (rms3dVal < 5) {
      severity = 'nominal';
    } else if (rms3dVal < 15) {
      severity = 'elevated';
    } else if (rms3dVal < 50) {
      severity = 'severe';
    } else {
      severity = 'critical';
    }

    const summary =
      primary === 'geometry'
        ? `PDOP 升高至 ${pdopVal.toFixed(2)}（标称基准的 ${geometryFactor.toFixed(2)}×），将 ${uereM.toFixed(2)} m 测距误差放大为 ${rms3dVal.toFixed(2)} m 三维 RMS；改善空间分布收益高于继续压缩单星伪距。`
        : primary === 'pseudorange'
          ? `空间构型尚可（PDOP = ${pdopVal.toFixed(2)}），当前 ${rms3dVal.toFixed(2)} m 三维误差主要由「${dominant.label}」（${dominant.valueM.toFixed(2)} m，方差占比 ${dominant.varianceSharePct.toFixed(1)}%）推高 UERE 至 ${uereM.toFixed(2)} m 所致。`
          : rms3dVal >= 15
            ? `空间几何（PDOP = ${pdopVal.toFixed(2)}）与伪距测距误差（UERE = ${uereM.toFixed(2)} m，主项为「${dominant.label}」${dominant.valueM.toFixed(2)} m）叠加恶化，导致三维 RMS 达到 ${rms3dVal.toFixed(2)} m，需同步优化星座构型与误差改正。`
            : `几何构型（PDOP = ${pdopVal.toFixed(2)}）与伪距误差预算（UERE = ${uereM.toFixed(2)} m）处于均衡状态，三维 RMS 为 ${rms3dVal.toFixed(2)} m（水平 95% 半径 ${h95M!.toFixed(2)} m）。`;

    bottleneck = {
      primary,
      severity,
      label,
      summary,
      geometryFactor,
      pseudorangeFactor,
      dominanceRatio,
      geometrySharePct,
      pseudorangeSharePct,
      dominantErrorKey: dominant.key,
      dominantErrorLabel: dominant.label,
      dominantErrorM: dominant.valueM,
      recommendations: buildRecommendations({
        input,
        maskDeg,
        dop,
        primary,
        geometryFactor,
        dualFreqNoiseFactor,
        dominant,
      }),
    };
  }

  return {
    solvable,
    status,
    effectiveElevationDeg,
    dop,
    errorBudget,
    uereM,
    dualFreqNoiseFactor,
    hrmsM,
    h95M,
    vrmsM,
    v95M,
    rms3dM,
    p95_3dM,
    contributions,
    bottleneck,
  };
}
