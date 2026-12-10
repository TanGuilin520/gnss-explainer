import { CA_CHIP_LENGTH_M, FREQUENCIES_HZ, type ConstellationId } from './constants';
import { createSeededRng, nextGaussian } from './matrix';

export const GOLD_CODE_LENGTH = 63; // 2^6 - 1

/**
 * 生成 6 级 LFSR 最大长度 m-序列 (周期 63)
 * 采用优选多项式对 (n=6):
 *   g1(x) = x^6 + x + 1           -> taps [5, 0] (0-indexed from MSB stage 0..5 -> bit5 ^ bit0)
 *   g2(x) = x^6 + x^5 + x^2 + x + 1 -> taps [5, 4, 1, 0]
 * 理论三值互相关 {-1, -17, +15} / 63，最大旁瓣 |17/63| ≈ 0.2698 < 0.30
 */
function generateMSequence6(taps: number[]): number[] {
  const reg = [1, 1, 1, 1, 1, 1];
  const seq: number[] = [];
  for (let i = 0; i < GOLD_CODE_LENGTH; i++) {
    const out = reg[5];
    seq.push(out);
    let fb = 0;
    for (const t of taps) {
      fb ^= reg[t];
    }
    for (let j = 5; j > 0; j--) {
      reg[j] = reg[j - 1];
    }
    reg[0] = fb;
  }
  return seq;
}

const M_SEQ_1 = generateMSequence6([5, 0]);
const M_SEQ_2 = generateMSequence6([5, 4, 1, 0]);

/** 8 个确定性 Gold 码（PRN #1 ~ #8），元素取值 {-1, +1} */
const PRN_SHIFTS = [0, 5, 11, 19, 27, 35, 43, 53];

export const GOLD_CODES: Record<number, number[]> = Object.fromEntries(
  PRN_SHIFTS.map((shift, idx) => {
    const prn = idx + 1;
    const chips: number[] = [];
    for (let i = 0; i < GOLD_CODE_LENGTH; i++) {
      const bit = M_SEQ_1[i] ^ M_SEQ_2[(i + shift) % GOLD_CODE_LENGTH];
      chips.push(bit === 1 ? -1 : 1);
    }
    return [prn, chips];
  }),
);

export function getGoldCode(prnId: number): number[] {
  return GOLD_CODES[prnId] ?? GOLD_CODES[1];
}

/**
 * 计算两路等长双极性码序列在整数偏移 lag 处的循环互相关 R[lag]
 */
export function discreteCorrelation(codeA: number[], codeB: number[], lag: number): number {
  const L = codeA.length;
  const k = ((lag % L) + L) % L;
  let sum = 0;
  for (let i = 0; i < L; i++) {
    sum += codeA[i] * codeB[(i - k + L) % L];
  }
  return sum / L;
}

/**
 * 矩形 NRZ 码片在任意连续偏移 tauChips 处的精确分段线性循环相关函数 R(tau)
 */
export function continuousCorrelation(codeA: number[], codeB: number[], tauChips: number): number {
  const L = codeA.length;
  const wrapped = ((tauChips % L) + L) % L;
  const k0 = Math.floor(wrapped);
  const k1 = (k0 + 1) % L;
  const frac = wrapped - k0;
  const r0 = discreteCorrelation(codeA, codeB, k0);
  const r1 = discreteCorrelation(codeA, codeB, k1);
  return r0 * (1 - frac) + r1 * frac;
}

export interface CorrelatorInput {
  satPrn: number;
  localPrn: number;
  localDelayChips: number; // 本地复现码滑动偏移 [-8, +8] chip
  multipathAmp: number; // 反射相对幅度 [0, 0.7]
  multipathDelayChips: number; // 反射延迟 [0.1, 1.5] chip
  noiseEnabled: boolean;
  noiseSeed?: number;
}

export interface CorrelatorResult {
  satCode: number[];
  localCode: number[];
  /** 绘图窗口 tau ∈ [-4, +4] chip 的采样曲线 */
  curve: Array<{ tau: number; ideal: number; composite: number }>;
  /** 当前 localDelayChips 处的 Prompt / Early / Late 值 */
  promptIdeal: number;
  promptComposite: number;
  earlyComposite: number;
  lateComposite: number;
  /** 无噪声/同码情况下的最大旁瓣绝对值 */
  maxSidelobe: number;
  /** Early-Late 鉴相过零点偏移 (chips) 及对应多径测距误差 (m) */
  trackingBiasChips: number;
  multipathRangeErrorM: number;
  /** 相对本地滑动时延的等效表观距离偏移 (m) */
  apparentDelayM: number;
}

/**
 * PRN 码相关器与 Early-Late 多径畸变解析仿真
 */
export function simulateCorrelator(input: CorrelatorInput): CorrelatorResult {
  const {
    satPrn,
    localPrn,
    localDelayChips,
    multipathAmp,
    multipathDelayChips,
    noiseEnabled,
    noiseSeed = 4242,
  } = input;

  const satCode = getGoldCode(satPrn);
  const localCode = getGoldCode(localPrn);
  const rng = createSeededRng(noiseSeed);

  const evalCompositeNoNoise = (tau: number): number => {
    const los = continuousCorrelation(satCode, localCode, tau);
    if (multipathAmp <= 0) return los;
    const mp = multipathAmp * continuousCorrelation(satCode, localCode, tau - multipathDelayChips);
    return los + mp;
  };

  // 采样曲线 [-4, +4] chip，步长 0.05 chip
  const curve: CorrelatorResult['curve'] = [];
  for (let idx = -80; idx <= 80; idx++) {
    const tau = idx * 0.05;
    const ideal = continuousCorrelation(satCode, localCode, tau);
    const noise = noiseEnabled ? nextGaussian(rng) * 0.045 : 0;
    curve.push({
      tau,
      ideal,
      composite: evalCompositeNoNoise(tau) + noise,
    });
  }

  // 计算整数偏移旁瓣上限
  let maxSidelobe = 0;
  for (let lag = 0; lag < GOLD_CODE_LENGTH; lag++) {
    if (satPrn === localPrn && lag === 0) continue;
    const v = Math.abs(discreteCorrelation(satCode, localCode, lag));
    if (v > maxSidelobe) maxSidelobe = v;
  }

  // Early-Late 鉴别器间距 d = 0.5 chip (E = tau - 0.25, L = tau + 0.25)
  const halfSpacing = 0.25;
  const promptIdeal = continuousCorrelation(satCode, localCode, localDelayChips);
  const promptComposite = evalCompositeNoNoise(localDelayChips);
  const earlyComposite = evalCompositeNoNoise(localDelayChips - halfSpacing);
  const lateComposite = evalCompositeNoNoise(localDelayChips + halfSpacing);

  // 二分法求解同码追踪零点 D(tau) = R_comp(tau - d/2) - R_comp(tau + d/2) = 0
  let trackingBiasChips = 0;
  if (satPrn === localPrn && multipathAmp > 0) {
    const disc = (t: number) =>
      evalCompositeNoNoise(t - halfSpacing) - evalCompositeNoNoise(t + halfSpacing);
    // 在 [-0.5, +1.2] 区间寻找从负到正的过零点（对于正向多径，D(0) < 0，D(hi) > 0）
    let lo = -0.25;
    let hi = Math.min(1.0, multipathDelayChips + 0.25);
    const dLo = disc(lo);
    const dHi = disc(hi);
    if (dLo * dHi <= 0) {
      for (let iter = 0; iter < 40; iter++) {
        const mid = 0.5 * (lo + hi);
        if (disc(mid) * dLo <= 0) {
          hi = mid;
        } else {
          lo = mid;
        }
      }
      trackingBiasChips = 0.5 * (lo + hi);
    }
  }

  return {
    satCode,
    localCode,
    curve,
    promptIdeal,
    promptComposite,
    earlyComposite,
    lateComposite,
    maxSidelobe,
    trackingBiasChips,
    multipathRangeErrorM: trackingBiasChips * CA_CHIP_LENGTH_M,
    apparentDelayM: localDelayChips * CA_CHIP_LENGTH_M,
  };
}

export interface SignalSpec {
  id: string;
  name: string;
  constellation: ConstellationId;
  centerFreqMHz: number;
  modulation: 'BPSK' | 'BOC' | 'FDMA_BPSK';
  chipRateMcps: number;
  subcarrierMHz?: number;
  bandwidthMHz: number;
  description: string;
}

export const L_BAND_SIGNALS: SignalSpec[] = [
  {
    id: 'gps-l1-ca',
    name: 'GPS L1 C/A',
    constellation: 'GPS',
    centerFreqMHz: FREQUENCIES_HZ.GPS_L1 / 1e6,
    modulation: 'BPSK',
    chipRateMcps: 1.023,
    bandwidthMHz: 2.046,
    description: 'BPSK(1) 传统民用测距码，主瓣集中于 1575.42 MHz 中心',
  },
  {
    id: 'gal-e1-b1c',
    name: 'Galileo E1 / BDS B1C / GPS L1C',
    constellation: 'Galileo',
    centerFreqMHz: FREQUENCIES_HZ.GAL_E1 / 1e6,
    modulation: 'BOC',
    chipRateMcps: 1.023,
    subcarrierMHz: 1.023,
    bandwidthMHz: 4.092,
    description: 'BOC(1,1) / MBOC 裂谱调制，双主瓣避开 L1 C/A 中心能量实现同频兼容',
  },
  {
    id: 'bds-b1i',
    name: 'BDS B1I',
    constellation: 'BDS',
    centerFreqMHz: FREQUENCIES_HZ.BDS_B1I / 1e6,
    modulation: 'BPSK',
    chipRateMcps: 2.046,
    bandwidthMHz: 4.092,
    description: '北斗 B1I 频点 1561.098 MHz，BPSK(2) 调制',
  },
  {
    id: 'glo-g1',
    name: 'GLONASS G1 (FDMA 14 信道)',
    constellation: 'GLONASS',
    centerFreqMHz: 1602.0,
    modulation: 'FDMA_BPSK',
    chipRateMcps: 0.511,
    bandwidthMHz: 8.5,
    description: '频分多址 1602 + 0.5625k MHz (k=-7..+6)，每颗星占用独立窄带信道',
  },
  {
    id: 'gps-l2',
    name: 'GPS L2C',
    constellation: 'GPS',
    centerFreqMHz: FREQUENCIES_HZ.GPS_L2 / 1e6,
    modulation: 'BPSK',
    chipRateMcps: 1.023,
    bandwidthMHz: 2.046,
    description: '现代化双频民用信号 1227.60 MHz',
  },
  {
    id: 'bds-b3i',
    name: 'BDS B3I',
    constellation: 'BDS',
    centerFreqMHz: FREQUENCIES_HZ.BDS_B3I / 1e6,
    modulation: 'BPSK',
    chipRateMcps: 10.23,
    bandwidthMHz: 20.46,
    description: '北斗宽带 B3I 信号 1268.52 MHz，BPSK(10) 高抗多径',
  },
  {
    id: 'l5-b2a-e5a',
    name: 'GPS L5 / BDS B2a / Galileo E5a',
    constellation: 'BDS',
    centerFreqMHz: FREQUENCIES_HZ.GPS_L5 / 1e6,
    modulation: 'BPSK',
    chipRateMcps: 10.23,
    bandwidthMHz: 20.46,
    description: '1176.45 MHz 航空安全生命频段，BPSK(10) 10 倍码率提供更尖锐相关峰',
  },
];

function sinc(x: number): number {
  if (Math.abs(x) < 1e-8) return 1;
  const px = Math.PI * x;
  return Math.sin(px) / px;
}

/**
 * 计算单个 GNSS 信号在指定频率 freqMHz 处的归一化功率谱密度 PSD ∈ [0, 1]
 */
export function evaluateSignalPsd(signal: SignalSpec, freqMHz: number): number {
  if (signal.modulation === 'FDMA_BPSK') {
    let best = 0;
    for (let k = -7; k <= 6; k++) {
      const fc = 1602.0 + 0.5625 * k;
      const df = freqMHz - fc;
      if (Math.abs(df) > 2.0) continue;
      const s = sinc(df / signal.chipRateMcps);
      const p = s * s;
      if (p > best) best = p;
    }
    return best;
  }

  const df = freqMHz - signal.centerFreqMHz;
  if (signal.modulation === 'BPSK') {
    const s = sinc(df / signal.chipRateMcps);
    return s * s;
  }

  // BOC(1,1) sine-phased exact normalized PSD:
  // G(f) ∝ [sin(π Δf / f_c) / (π Δf / f_c)]^2 * tan^2(π Δf / (2 f_s))
  // 等价稳定写法: [sin^2(π Δf / (2 f_s)) / (π Δf / f_c)]^2 * 4 (在 f_s = f_c 时 sin(πx)tan(πx/2) = 2 sin^2(πx/2))
  const fc = signal.chipRateMcps;
  const x = df / fc;
  if (Math.abs(x) < 1e-8) return 0;
  const halfSin = Math.sin((Math.PI * x) / 2);
  const raw = Math.pow((2 * halfSin * halfSin) / (Math.PI * x), 2);
  // BOC(1,1) 峰值位于 |x| ≈ 0.742，峰值为 ~0.525；归一化至 1.0
  return Math.min(1, raw / 0.525);
}
