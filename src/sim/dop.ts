import { DEG2RAD, type ConstellationId } from './constants';
import { eigen2x2Symmetric, invertMatrix, matMul, transpose } from './matrix';

export interface SkySatellite {
  id: string;
  azDeg: number; // 方位角 [0, 360) 0=正北, 90=正东
  elDeg: number; // 仰角 [0, 90]
  constellation?: ConstellationId;
}

export type DopGrade = 'excellent' | 'good' | 'moderate' | 'poor' | 'invalid';

export interface ErrorEllipse95 {
  semiMajorM: number;
  semiMinorM: number;
  /** 长轴方向角（从正东逆时针向正北，弧度） */
  angleFromEastRad: number;
}

export interface DopResult {
  solvable: boolean;
  reason?: 'underdetermined' | 'singular';
  totalCount: number;
  visibleCount: number;
  visibleIds: string[];
  H: number[][]; // N × 4 设计矩阵 (ENU + t)
  Q: number[][] | null; // 4 × 4 协因数矩阵 (H^T H)^(-1)
  gdop: number | null;
  pdop: number | null;
  hdop: number | null;
  vdop: number | null;
  tdop: number | null;
  grade: DopGrade;
  gradeLabel: string;
  sigmaHorizontalM: number | null;
  sigmaVerticalM: number | null;
  sigma3dM: number | null;
  ellipse95: ErrorEllipse95 | null;
}

/** 2 自由度卡方 95% 分位数平方根 sqrt(5.9914645) */
const CHI_95_2D = 2.44774683068;

export function classifyDop(gdop: number | null): { grade: DopGrade; label: string } {
  if (gdop === null || !Number.isFinite(gdop)) {
    return { grade: 'invalid', label: '不可解' };
  }
  if (gdop < 2.0) return { grade: 'excellent', label: '极佳 (< 2)' };
  if (gdop < 5.0) return { grade: 'good', label: '良好 (2–5)' };
  if (gdop < 10.0) return { grade: 'moderate', label: '一般 (5–10)' };
  return { grade: 'poor', label: '较差 (> 10)' };
}

/**
 * 根据天空视图卫星集合计算局部东北天 (ENU) 设计矩阵 H、协因数矩阵 Q、
 * 五类 DOP（GDOP/PDOP/HDOP/VDOP/TDOP）以及 95% 水平误差椭圆
 */
export function computeDop(
  satellites: SkySatellite[],
  elevationMaskDeg = 10,
  uereM = 2.0,
): DopResult {
  const visible = satellites.filter((s) => s.elDeg >= elevationMaskDeg - 1e-9);
  const visibleIds = visible.map((s) => s.id);

  // 构建设计矩阵 H (每行 [-u_E, -u_N, -u_U, 1])
  const H: number[][] = visible.map((sat) => {
    const az = sat.azDeg * DEG2RAD;
    const el = sat.elDeg * DEG2RAD;
    const cosEl = Math.cos(el);
    const uE = Math.sin(az) * cosEl;
    const uN = Math.cos(az) * cosEl;
    const uU = Math.sin(el);
    return [-uE, -uN, -uU, 1];
  });

  if (visible.length < 4) {
    return {
      solvable: false,
      reason: 'underdetermined',
      totalCount: satellites.length,
      visibleCount: visible.length,
      visibleIds,
      H,
      Q: null,
      gdop: null,
      pdop: null,
      hdop: null,
      vdop: null,
      tdop: null,
      grade: 'invalid',
      gradeLabel: '欠定（有效星 < 4）',
      sigmaHorizontalM: null,
      sigmaVerticalM: null,
      sigma3dM: null,
      ellipse95: null,
    };
  }

  const HT = transpose(H);
  const HTH = matMul(HT, H);
  const Q = invertMatrix(HTH, 1e-10);

  if (
    !Q ||
    Q[0][0] <= 0 ||
    Q[1][1] <= 0 ||
    Q[2][2] <= 0 ||
    Q[3][3] <= 0 ||
    !Number.isFinite(Q[0][0] + Q[1][1] + Q[2][2] + Q[3][3])
  ) {
    return {
      solvable: false,
      reason: 'singular',
      totalCount: satellites.length,
      visibleCount: visible.length,
      visibleIds,
      H,
      Q: null,
      gdop: null,
      pdop: null,
      hdop: null,
      vdop: null,
      tdop: null,
      grade: 'invalid',
      gradeLabel: '几何退化（奇异矩阵）',
      sigmaHorizontalM: null,
      sigmaVerticalM: null,
      sigma3dM: null,
      ellipse95: null,
    };
  }

  const qEE = Q[0][0];
  const qNN = Q[1][1];
  const qEN = Q[0][1];
  const qUU = Q[2][2];
  const qTT = Q[3][3];

  const hdop = Math.sqrt(qEE + qNN);
  const vdop = Math.sqrt(qUU);
  const pdop = Math.sqrt(qEE + qNN + qUU);
  const tdop = Math.sqrt(qTT);
  const gdop = Math.sqrt(qEE + qNN + qUU + qTT);

  const { grade, label } = classifyDop(gdop);
  const eig = eigen2x2Symmetric(qEE, qEN, qNN);

  const ellipse95: ErrorEllipse95 = {
    semiMajorM: CHI_95_2D * Math.sqrt(eig.lambda1) * uereM,
    semiMinorM: CHI_95_2D * Math.sqrt(eig.lambda2) * uereM,
    angleFromEastRad: eig.angleRad,
  };

  return {
    solvable: true,
    totalCount: satellites.length,
    visibleCount: visible.length,
    visibleIds,
    H,
    Q,
    gdop,
    pdop,
    hdop,
    vdop,
    tdop,
    grade,
    gradeLabel: label,
    sigmaHorizontalM: hdop * uereM,
    sigmaVerticalM: vdop * uereM,
    sigma3dM: pdop * uereM,
    ellipse95,
  };
}
