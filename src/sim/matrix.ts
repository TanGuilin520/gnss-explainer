/**
 * 纯 TypeScript 确定性矩阵运算与伪随机数工具（零外部依赖）
 */

export function transpose(A: number[][]): number[][] {
  const rows = A.length;
  if (rows === 0) return [];
  const cols = A[0].length;
  const out: number[][] = Array.from({ length: cols }, () => new Array<number>(rows).fill(0));
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      out[j][i] = A[i][j];
    }
  }
  return out;
}

export function matMul(A: number[][], B: number[][]): number[][] {
  const rowsA = A.length;
  const colsA = A[0]?.length ?? 0;
  const colsB = B[0]?.length ?? 0;
  const out: number[][] = Array.from({ length: rowsA }, () => new Array<number>(colsB).fill(0));
  for (let i = 0; i < rowsA; i++) {
    for (let k = 0; k < colsA; k++) {
      const aik = A[i][k];
      if (aik === 0) continue;
      for (let j = 0; j < colsB; j++) {
        out[i][j] += aik * B[k][j];
      }
    }
  }
  return out;
}

export function matVecMul(A: number[][], v: number[]): number[] {
  const rows = A.length;
  const out = new Array<number>(rows).fill(0);
  for (let i = 0; i < rows; i++) {
    let sum = 0;
    const row = A[i];
    for (let j = 0; j < row.length; j++) {
      sum += row[j] * v[j];
    }
    out[i] = sum;
  }
  return out;
}

/**
 * 列主元高斯-约当消元法求 n×n 实矩阵的逆。
 * 若矩阵奇异或接近奇异（主元过小），返回 null。
 */
export function invertMatrix(M: number[][], relTol = 1e-12): number[][] | null {
  const n = M.length;
  if (n === 0 || M.some((r) => r.length !== n)) return null;

  let maxAbs = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const v = Math.abs(M[i][j]);
      if (!Number.isFinite(v)) return null;
      if (v > maxAbs) maxAbs = v;
    }
  }
  if (maxAbs === 0) return null;
  const pivotThreshold = Math.max(1e-15, maxAbs * relTol);

  // 构造增广矩阵 [M | I]
  const aug: number[][] = M.map((row, i) => {
    const ext = new Array<number>(2 * n).fill(0);
    for (let j = 0; j < n; j++) ext[j] = row[j];
    ext[n + i] = 1;
    return ext;
  });

  for (let col = 0; col < n; col++) {
    // 选取主元行
    let pivotRow = col;
    let pivotVal = Math.abs(aug[col][col]);
    for (let r = col + 1; r < n; r++) {
      const val = Math.abs(aug[r][col]);
      if (val > pivotVal) {
        pivotVal = val;
        pivotRow = r;
      }
    }
    if (pivotVal < pivotThreshold || !Number.isFinite(pivotVal)) {
      return null;
    }
    if (pivotRow !== col) {
      const tmp = aug[col];
      aug[col] = aug[pivotRow];
      aug[pivotRow] = tmp;
    }

    const diag = aug[col][col];
    for (let j = 0; j < 2 * n; j++) {
      aug[col][j] /= diag;
    }

    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = aug[r][col];
      if (factor === 0) continue;
      for (let j = 0; j < 2 * n; j++) {
        aug[r][j] -= factor * aug[col][j];
      }
    }
  }

  const inv = aug.map((row) => row.slice(n));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (!Number.isFinite(inv[i][j])) return null;
    }
  }
  return inv;
}

/**
 * 2×2 实对称矩阵 [[a, b], [b, d]] 的精确特征分解
 */
export function eigen2x2Symmetric(
  a: number,
  b: number,
  d: number,
): { lambda1: number; lambda2: number; angleRad: number } {
  const trace = a + d;
  const diff = a - d;
  const disc = Math.sqrt(diff * diff + 4 * b * b);
  const lambda1 = Math.max(0, 0.5 * (trace + disc));
  const lambda2 = Math.max(0, 0.5 * (trace - disc));
  const angleRad = Math.abs(b) < 1e-15 && Math.abs(diff) < 1e-15 ? 0 : 0.5 * Math.atan2(2 * b, diff);
  return { lambda1, lambda2, angleRad };
}

/**
 * 确定性 Mulberry32 伪随机数生成器（便于重置与单元测试复现）
 */
export function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Box-Muller 标准正态分布采样 N(0, 1)
 */
export function nextGaussian(rng: () => number): number {
  let u1 = rng();
  let u2 = rng();
  while (u1 <= 1e-12) u1 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}
