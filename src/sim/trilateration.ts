import { SPEED_OF_LIGHT } from './constants';
import { createSeededRng, invertMatrix, matMul, matVecMul, nextGaussian, transpose } from './matrix';

export interface Sat2D {
  id: string;
  x: number; // meters
  y: number; // meters
}

export interface Sat3D {
  id: string;
  x: number; // meters
  y: number; // meters
  z: number; // meters
}

export interface IterationStep2D {
  k: number;
  x: number;
  y: number;
  clockBiasM: number;
  clockBiasNs: number;
  stepNormM: number;
  residualRmsM: number;
  residualsM: number[];
}

export interface TrilaterationInput2D {
  satellites: Sat2D[];
  trueReceiver: { x: number; y: number };
  trueClockBiasNs: number; // 接收机真实钟差 (ns)
  initialGuess: { x: number; y: number; clockBiasM?: number };
  noiseSigmaM?: number;
  noiseSeed?: number;
  maxIterations?: number;
  convergenceTolM?: number;
}

export interface TrilaterationResult2D {
  status: 'converged' | 'max_iterations' | 'underdetermined' | 'singular';
  trueRangesM: number[];
  pseudorangesM: number[];
  noisesM: number[];
  trueClockBiasM: number;
  steps: IterationStep2D[];
  finalEstimate: {
    x: number;
    y: number;
    clockBiasM: number;
    clockBiasNs: number;
  };
  positionErrorM: number;
  clockErrorM: number;
  clockErrorNs: number;
  residualRmsM: number;
}

/**
 * 2D 伪距观测方程非线性最小二乘（高斯-牛顿）迭代求解器
 * 未知向量 x = [x, y, c * dt_r]^T，至少需要 3 颗不共线卫星
 */
export function solveTrilateration2D(input: TrilaterationInput2D): TrilaterationResult2D {
  const {
    satellites,
    trueReceiver,
    trueClockBiasNs,
    initialGuess,
    noiseSigmaM = 0,
    noiseSeed = 202601,
    maxIterations = 20,
    convergenceTolM = 1e-4,
  } = input;

  const trueClockBiasM = (trueClockBiasNs * 1e-9) * SPEED_OF_LIGHT;
  const rng = createSeededRng(noiseSeed);

  const trueRangesM: number[] = [];
  const noisesM: number[] = [];
  const pseudorangesM: number[] = [];

  for (const sat of satellites) {
    const dx = sat.x - trueReceiver.x;
    const dy = sat.y - trueReceiver.y;
    const rho = Math.hypot(dx, dy);
    const eps = noiseSigmaM > 0 ? nextGaussian(rng) * noiseSigmaM : 0;
    trueRangesM.push(rho);
    noisesM.push(eps);
    pseudorangesM.push(rho + trueClockBiasM + eps);
  }

  let estX = initialGuess.x;
  let estY = initialGuess.y;
  let estB = initialGuess.clockBiasM ?? 0;

  const computeResiduals = (x: number, y: number, b: number) => {
    const res: number[] = [];
    let sqSum = 0;
    for (let i = 0; i < satellites.length; i++) {
      const rhoHat = Math.hypot(satellites[i].x - x, satellites[i].y - y);
      const r = pseudorangesM[i] - (rhoHat + b);
      res.push(r);
      sqSum += r * r;
    }
    const rms = satellites.length > 0 ? Math.sqrt(sqSum / satellites.length) : 0;
    return { res, rms };
  };

  const initRes = computeResiduals(estX, estY, estB);
  const steps: IterationStep2D[] = [
    {
      k: 0,
      x: estX,
      y: estY,
      clockBiasM: estB,
      clockBiasNs: (estB / SPEED_OF_LIGHT) * 1e9,
      stepNormM: 0,
      residualRmsM: initRes.rms,
      residualsM: initRes.res,
    },
  ];

  const makeOutput = (status: TrilaterationResult2D['status']): TrilaterationResult2D => {
    const estClockNs = (estB / SPEED_OF_LIGHT) * 1e9;
    const lastRes = computeResiduals(estX, estY, estB);
    return {
      status,
      trueRangesM,
      pseudorangesM,
      noisesM,
      trueClockBiasM,
      steps,
      finalEstimate: {
        x: estX,
        y: estY,
        clockBiasM: estB,
        clockBiasNs: estClockNs,
      },
      positionErrorM: Math.hypot(estX - trueReceiver.x, estY - trueReceiver.y),
      clockErrorM: estB - trueClockBiasM,
      clockErrorNs: estClockNs - trueClockBiasNs,
      residualRmsM: lastRes.rms,
    };
  };

  if (satellites.length < 3) {
    return makeOutput('underdetermined');
  }

  let status: TrilaterationResult2D['status'] = 'max_iterations';

  for (let k = 1; k <= maxIterations; k++) {
    const H: number[][] = [];
    const dP: number[] = [];

    for (let i = 0; i < satellites.length; i++) {
      const dx = estX - satellites[i].x;
      const dy = estY - satellites[i].y;
      const rhoHat = Math.hypot(dx, dy);
      if (rhoHat < 1e-6) {
        return makeOutput('singular');
      }
      // P_i = sqrt((X_i - x)^2 + (Y_i - y)^2) + b
      // dP_i/dx = (x - X_i)/rho, dP_i/dy = (y - Y_i)/rho, dP_i/db = 1
      H.push([dx / rhoHat, dy / rhoHat, 1]);
      dP.push(pseudorangesM[i] - (rhoHat + estB));
    }

    const HT = transpose(H);
    const HTH = matMul(HT, H);
    const invHTH = invertMatrix(HTH, 1e-11);
    if (!invHTH) {
      return makeOutput('singular');
    }

    const HTdP = matVecMul(HT, dP);
    const delta = matVecMul(invHTH, HTdP);
    if (delta.some((v) => !Number.isFinite(v))) {
      return makeOutput('singular');
    }

    estX += delta[0];
    estY += delta[1];
    estB += delta[2];

    const stepNormM = Math.hypot(delta[0], delta[1], delta[2]);
    const nextRes = computeResiduals(estX, estY, estB);
    steps.push({
      k,
      x: estX,
      y: estY,
      clockBiasM: estB,
      clockBiasNs: (estB / SPEED_OF_LIGHT) * 1e9,
      stepNormM,
      residualRmsM: nextRes.rms,
      residualsM: nextRes.res,
    });

    if (stepNormM < convergenceTolM) {
      status = 'converged';
      break;
    }
  }

  return makeOutput(status);
}

/**
 * 3D ECEF 伪距观测方程非线性最小二乘（高斯-牛顿）求解器
 * 未知向量 x = [x, y, z, c * dt_r]^T，至少需要 4 颗非共面卫星
 */
export function solveTrilateration3D(params: {
  satellites: Sat3D[];
  trueReceiver: { x: number; y: number; z: number };
  trueClockBiasNs: number;
  initialGuess: { x: number; y: number; z: number; clockBiasM?: number };
  maxIterations?: number;
  convergenceTolM?: number;
}): {
  status: 'converged' | 'max_iterations' | 'underdetermined' | 'singular';
  iterations: number;
  positionErrorM: number;
  clockErrorNs: number;
  estimate: { x: number; y: number; z: number; clockBiasM: number; clockBiasNs: number };
} {
  const {
    satellites,
    trueReceiver,
    trueClockBiasNs,
    initialGuess,
    maxIterations = 20,
    convergenceTolM = 1e-4,
  } = params;

  const trueClockBiasM = (trueClockBiasNs * 1e-9) * SPEED_OF_LIGHT;
  const pseudoranges = satellites.map(
    (s) =>
      Math.hypot(s.x - trueReceiver.x, s.y - trueReceiver.y, s.z - trueReceiver.z) + trueClockBiasM,
  );

  let x = initialGuess.x;
  let y = initialGuess.y;
  let z = initialGuess.z;
  let b = initialGuess.clockBiasM ?? 0;

  const pack = (
    status: 'converged' | 'max_iterations' | 'underdetermined' | 'singular',
    iterations: number,
  ) => {
    const clockBiasNs = (b / SPEED_OF_LIGHT) * 1e9;
    return {
      status,
      iterations,
      positionErrorM: Math.hypot(x - trueReceiver.x, y - trueReceiver.y, z - trueReceiver.z),
      clockErrorNs: clockBiasNs - trueClockBiasNs,
      estimate: { x, y, z, clockBiasM: b, clockBiasNs },
    };
  };

  if (satellites.length < 4) return pack('underdetermined', 0);

  for (let k = 1; k <= maxIterations; k++) {
    const H: number[][] = [];
    const dP: number[] = [];
    for (let i = 0; i < satellites.length; i++) {
      const dx = x - satellites[i].x;
      const dy = y - satellites[i].y;
      const dz = z - satellites[i].z;
      const rhoHat = Math.hypot(dx, dy, dz);
      if (rhoHat < 1e-6) return pack('singular', k);
      H.push([dx / rhoHat, dy / rhoHat, dz / rhoHat, 1]);
      dP.push(pseudoranges[i] - (rhoHat + b));
    }
    const HT = transpose(H);
    const inv = invertMatrix(matMul(HT, H), 1e-11);
    if (!inv) return pack('singular', k);
    const delta = matVecMul(inv, matVecMul(HT, dP));
    if (delta.some((v) => !Number.isFinite(v))) return pack('singular', k);

    x += delta[0];
    y += delta[1];
    z += delta[2];
    b += delta[3];

    const stepNorm = Math.hypot(delta[0], delta[1], delta[2], delta[3]);
    if (stepNorm < convergenceTolM) {
      return pack('converged', k);
    }
  }

  return pack('max_iterations', maxIterations);
}
