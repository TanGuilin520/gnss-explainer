import { describe, expect, it } from 'vitest';
import { LAB05B_PRESETS, LAB05B_SKY_PRESETS } from '../../data/presets';
import { computeDop, type SkySatellite } from '../dop';
import { simulateErrorBudget } from '../errorBudget';
import {
  BOTTLENECK_DOMINANCE_RATIO,
  FACTOR_1D_95,
  FACTOR_2D_95,
  FACTOR_3D_95,
  NOMINAL_PDOP_REF,
  NOMINAL_UERE_REF_M,
  evaluatePositionAccuracy,
  type PositionAccuracyInput,
  type PositionAccuracyResult,
} from '../positionAccuracy';

const OPEN_8_SATS: SkySatellite[] = [
  { id: 'G01', azDeg: 15, elDeg: 78, constellation: 'GPS' },
  { id: 'C02', azDeg: 55, elDeg: 42, constellation: 'BDS' },
  { id: 'E03', azDeg: 105, elDeg: 24, constellation: 'Galileo' },
  { id: 'R04', azDeg: 150, elDeg: 55, constellation: 'GLONASS' },
  { id: 'G05', azDeg: 200, elDeg: 20, constellation: 'GPS' },
  { id: 'C06', azDeg: 245, elDeg: 62, constellation: 'BDS' },
  { id: 'E07', azDeg: 295, elDeg: 28, constellation: 'Galileo' },
  { id: 'R08', azDeg: 340, elDeg: 48, constellation: 'GLONASS' },
];

const ZENITH_CLUSTER_SATS: SkySatellite[] = [
  { id: 'G01', azDeg: 15, elDeg: 80, constellation: 'GPS' },
  { id: 'G02', azDeg: 105, elDeg: 72, constellation: 'GPS' },
  { id: 'G03', azDeg: 195, elDeg: 76, constellation: 'GPS' },
  { id: 'G04', azDeg: 285, elDeg: 68, constellation: 'GPS' },
];

function assertAllFiniteOrNull(result: PositionAccuracyResult): void {
  const nullableNumbers = [
    result.hrmsM,
    result.h95M,
    result.vrmsM,
    result.v95M,
    result.rms3dM,
    result.p95_3dM,
    result.dop.gdop,
    result.dop.pdop,
    result.dop.hdop,
    result.dop.vdop,
    result.dop.tdop,
    result.dop.sigmaHorizontalM,
    result.dop.sigmaVerticalM,
    result.dop.sigma3dM,
    result.bottleneck.geometryFactor,
    result.bottleneck.dominanceRatio,
  ];
  for (const val of nullableNumbers) {
    if (val !== null) {
      expect(Number.isFinite(val)).toBe(true);
    }
  }

  const requiredNumbers = [
    result.effectiveElevationDeg,
    result.uereM,
    result.dualFreqNoiseFactor,
    result.bottleneck.pseudorangeFactor,
    result.bottleneck.geometrySharePct,
    result.bottleneck.pseudorangeSharePct,
    result.bottleneck.dominantErrorM,
    result.errorBudget.uereM,
    result.errorBudget.ionoL1RawM,
    result.errorBudget.ionoL5RawM,
    result.errorBudget.ionoResidualM,
  ];
  for (const val of requiredNumbers) {
    expect(Number.isFinite(val)).toBe(true);
  }
  for (const c of result.contributions) {
    expect(Number.isFinite(c.valueM)).toBe(true);
    expect(Number.isFinite(c.varianceSharePct)).toBe(true);
  }
}

function makeBaseInput(overrides: Partial<PositionAccuracyInput> = {}): PositionAccuracyInput {
  return {
    satellites: OPEN_8_SATS,
    elevationMaskDeg: 10,
    relativityCorrected: true,
    operationHours: 1,
    ionoMode: 'dual_if',
    vtecTecu: 25,
    troposphereCorrected: true,
    multipathEnv: 'open',
    ...overrides,
  };
}

describe('positionAccuracy.ts — 数学恒等式与基准耦合校验', () => {
  it('严格满足 HRMS/H95、VRMS/V95、RMS3D/P95_3D 与 RMS3D^2 = HRMS^2 + VRMS^2', () => {
    const res = evaluatePositionAccuracy(makeBaseInput());

    expect(res.solvable).toBe(true);
    expect(res.status).toBe('ok');
    expect(res.hrmsM).not.toBeNull();
    expect(res.h95M).not.toBeNull();
    expect(res.vrmsM).not.toBeNull();
    expect(res.v95M).not.toBeNull();
    expect(res.rms3dM).not.toBeNull();
    expect(res.p95_3dM).not.toBeNull();
    assertAllFiniteOrNull(res);

    expect(Math.abs(res.h95M! - res.hrmsM! * FACTOR_2D_95)).toBeLessThan(1e-12);
    expect(Math.abs(res.v95M! - res.vrmsM! * FACTOR_1D_95)).toBeLessThan(1e-12);
    expect(Math.abs(res.p95_3dM! - res.rms3dM! * FACTOR_3D_95)).toBeLessThan(1e-12);

    const rssSq = res.hrmsM! * res.hrmsM! + res.vrmsM! * res.vrmsM!;
    expect(Math.abs(res.rms3dM! * res.rms3dM! - rssSq)).toBeLessThan(1e-6);

    // 与 dop.ts 的 sigma 读数完全一致
    expect(Math.abs(res.hrmsM! - res.dop.sigmaHorizontalM!)).toBeLessThan(1e-12);
    expect(Math.abs(res.vrmsM! - res.dop.sigmaVerticalM!)).toBeLessThan(1e-12);
    expect(Math.abs(res.rms3dM! - res.dop.sigma3dM!)).toBeLessThan(1e-12);
  });

  it('误差方差贡献占比总和精确为 100% 且按 valueM 降序排列', () => {
    const res = evaluatePositionAccuracy(makeBaseInput({ ionoMode: 'single_klobuchar', vtecTecu: 60 }));
    const shareSum = res.contributions.reduce((acc, item) => acc + item.varianceSharePct, 0);
    expect(Math.abs(shareSum - 100)).toBeLessThan(1e-6);

    for (let i = 1; i < res.contributions.length; i++) {
      expect(res.contributions[i - 1].valueM).toBeGreaterThanOrEqual(res.contributions[i].valueM);
    }
    expect(res.bottleneck.dominantErrorKey).toBe(res.contributions[0].key);
    expect(res.bottleneck.dominantErrorM).toBe(res.contributions[0].valueM);
  });

  it('与 computeDop 和 simulateErrorBudget 直接调用结果保持完全一致', () => {
    const input = makeBaseInput({
      ionoMode: 'single_klobuchar',
      vtecTecu: 40,
      multipathEnv: 'suburban',
      elevationMaskDeg: 15,
    });
    const res = evaluatePositionAccuracy(input);

    const visibleMeanEl =
      OPEN_8_SATS.filter((s) => s.elDeg >= 15).reduce((sum, s) => sum + s.elDeg, 0) /
      OPEN_8_SATS.filter((s) => s.elDeg >= 15).length;
    expect(Math.abs(res.effectiveElevationDeg - visibleMeanEl)).toBeLessThan(1e-9);

    const directBudget = simulateErrorBudget({
      relativityCorrected: input.relativityCorrected,
      operationHours: input.operationHours,
      ionoMode: input.ionoMode,
      vtecTecu: input.vtecTecu,
      troposphereCorrected: input.troposphereCorrected,
      elevationDeg: res.effectiveElevationDeg,
      multipathEnv: input.multipathEnv,
      pdop: res.dop.pdop!,
    });
    const directDop = computeDop(OPEN_8_SATS, 15, directBudget.uereM);

    expect(Math.abs(res.uereM - directBudget.uereM)).toBeLessThan(1e-12);
    expect(Math.abs(res.dop.pdop! - directDop.pdop!)).toBeLessThan(1e-12);
    expect(Math.abs(res.dop.hdop! - directDop.hdop!)).toBeLessThan(1e-12);
    expect(Math.abs(res.dop.vdop! - directDop.vdop!)).toBeLessThan(1e-12);
    expect(Math.abs(res.errorBudget.estimatedPosSigmaM - directBudget.estimatedPosSigmaM)).toBeLessThan(1e-12);
  });
});

describe('positionAccuracy.ts — 奇异 DOP 与欠定边界（null 且零 NaN/Infinity）', () => {
  it('0 颗卫星与 3 颗卫星返回 underdetermined，6 个精度指标全为 null 且无 NaN/Infinity', () => {
    for (const sats of [[], OPEN_8_SATS.slice(0, 3)]) {
      const res = evaluatePositionAccuracy(makeBaseInput({ satellites: sats }));
      expect(res.solvable).toBe(false);
      expect(res.status).toBe('underdetermined');
      expect(res.bottleneck.primary).toBe('underdetermined');
      expect(res.bottleneck.severity).toBe('critical');
      expect(res.bottleneck.geometryFactor).toBeNull();
      expect(res.bottleneck.dominanceRatio).toBeNull();
      expect(res.bottleneck.geometrySharePct).toBe(100);
      expect(res.bottleneck.pseudorangeSharePct).toBe(0);
      expect(res.hrmsM).toBeNull();
      expect(res.h95M).toBeNull();
      expect(res.vrmsM).toBeNull();
      expect(res.v95M).toBeNull();
      expect(res.rms3dM).toBeNull();
      expect(res.p95_3dM).toBeNull();
      expect(res.bottleneck.recommendations.length).toBeGreaterThanOrEqual(1);
      assertAllFiniteOrNull(res);
    }
  });

  it('高截止高度角掩膜过滤至 < 4 颗星时返回 underdetermined', () => {
    const res = evaluatePositionAccuracy(makeBaseInput({ elevationMaskDeg: 60 }));
    expect(res.dop.visibleCount).toBeLessThan(4);
    expect(res.solvable).toBe(false);
    expect(res.status).toBe('underdetermined');
    expect(res.bottleneck.primary).toBe('underdetermined');
    expect(res.hrmsM).toBeNull();
    expect(res.rms3dM).toBeNull();
    assertAllFiniteOrNull(res);
  });

  it('过滤非有限或越界仰角卫星（<0° 或 >90° 或 NaN）避免误判可解', () => {
    const dirtySats: SkySatellite[] = [
      { id: 'G01', azDeg: 0, elDeg: 80 },
      { id: 'G02', azDeg: 120, elDeg: 35 },
      { id: 'G03', azDeg: 240, elDeg: 40 },
      { id: 'BAD1', azDeg: 60, elDeg: -15 },
      { id: 'BAD2', azDeg: 180, elDeg: 105 },
      { id: 'BAD3', azDeg: 300, elDeg: Number.NaN },
    ];
    const res = evaluatePositionAccuracy(makeBaseInput({ satellites: dirtySats }));
    expect(res.dop.totalCount).toBe(3);
    expect(res.dop.visibleCount).toBe(3);
    expect(res.solvable).toBe(false);
    expect(res.status).toBe('underdetermined');
    assertAllFiniteOrNull(res);
  });

  it('同仰角共面 4 星与子午面共线 4 星均安全返回 singular 且无 NaN/Infinity', () => {
    const coplanarSats: SkySatellite[] = [
      { id: 'S1', azDeg: 0, elDeg: 30 },
      { id: 'S2', azDeg: 90, elDeg: 30 },
      { id: 'S3', azDeg: 180, elDeg: 30 },
      { id: 'S4', azDeg: 270, elDeg: 30 },
    ];
    const collinearSats: SkySatellite[] = [
      { id: 'S1', azDeg: 0, elDeg: 15 },
      { id: 'S2', azDeg: 0, elDeg: 55 },
      { id: 'S3', azDeg: 180, elDeg: 25 },
      { id: 'S4', azDeg: 180, elDeg: 70 },
    ];

    for (const sats of [coplanarSats, collinearSats]) {
      const res = evaluatePositionAccuracy(makeBaseInput({ satellites: sats, elevationMaskDeg: 10 }));
      expect(res.solvable).toBe(false);
      expect(res.status).toBe('singular');
      expect(res.bottleneck.primary).toBe('singular');
      expect(res.bottleneck.severity).toBe('critical');
      expect(res.bottleneck.geometryFactor).toBeNull();
      expect(res.bottleneck.dominanceRatio).toBeNull();
      expect(res.hrmsM).toBeNull();
      expect(res.h95M).toBeNull();
      expect(res.vrmsM).toBeNull();
      expect(res.v95M).toBeNull();
      expect(res.rms3dM).toBeNull();
      expect(res.p95_3dM).toBeNull();
      expect(res.bottleneck.recommendations.length).toBeGreaterThanOrEqual(1);
      assertAllFiniteOrNull(res);
    }
  });
});

describe('positionAccuracy.ts — 极端电离层暴与双频噪声放大权衡', () => {
  it('120 TECU 与 180 TECU 在 5° 低仰角 single_raw 下不被 120 上限截断且按比例线性放大', () => {
    const res120 = evaluatePositionAccuracy(
      makeBaseInput({
        ionoMode: 'single_raw',
        vtecTecu: 120,
        elevationDeg: 5,
      }),
    );
    const res180 = evaluatePositionAccuracy(
      makeBaseInput({
        ionoMode: 'single_raw',
        vtecTecu: 180,
        elevationDeg: 5,
      }),
    );

    expect(res120.solvable).toBe(true);
    expect(res180.solvable).toBe(true);
    expect(res120.effectiveElevationDeg).toBe(5);
    expect(res180.effectiveElevationDeg).toBe(5);

    // 180 / 120 = 1.5，验证未做 120 TECU 截断
    expect(Math.abs(res180.errorBudget.ionoL1RawM / res120.errorBudget.ionoL1RawM - 1.5)).toBeLessThan(1e-9);
    expect(Math.abs(res180.errorBudget.ionoResidualM / res120.errorBudget.ionoResidualM - 1.5)).toBeLessThan(1e-9);
    expect(res180.errorBudget.ionoResidualM).toBeGreaterThan(80);
    expect(res180.bottleneck.primary).toBe('pseudorange');
    expect(res180.bottleneck.dominantErrorKey).toBe('ionosphere');
    expect(res180.bottleneck.severity).toBe('critical');
    assertAllFiniteOrNull(res120);
    assertAllFiniteOrNull(res180);
  });

  it('L1+L5 双频组合将一阶电离层残余消至 < 1e-6 m，同时将多径与热噪声精确放大 ~2.59×', () => {
    const single = evaluatePositionAccuracy(
      makeBaseInput({
        ionoMode: 'single_raw',
        vtecTecu: 100,
        multipathEnv: 'urban',
        elevationDeg: 15,
      }),
    );
    const dual = evaluatePositionAccuracy(
      makeBaseInput({
        ionoMode: 'dual_if',
        vtecTecu: 100,
        multipathEnv: 'urban',
        elevationDeg: 15,
      }),
    );

    expect(single.dualFreqNoiseFactor).toBe(1);
    expect(Math.abs(dual.dualFreqNoiseFactor - 2.59)).toBeLessThan(0.02);
    expect(dual.errorBudget.ionoResidualM).toBeLessThan(1e-6);

    expect(
      Math.abs(dual.errorBudget.multipathM / single.errorBudget.multipathM - dual.dualFreqNoiseFactor),
    ).toBeLessThan(1e-9);
    expect(
      Math.abs(dual.errorBudget.receiverNoiseM / single.errorBudget.receiverNoiseM - dual.dualFreqNoiseFactor),
    ).toBeLessThan(1e-9);
  });
});

describe('positionAccuracy.ts — 瓶颈判定边界与严重度分级', () => {
  it('纯几何退化（天顶聚簇 + 洁净双频）判定为 geometry 且 dominanceRatio >= 1.35', () => {
    const res = evaluatePositionAccuracy(
      makeBaseInput({
        satellites: ZENITH_CLUSTER_SATS,
        ionoMode: 'dual_if',
        multipathEnv: 'open',
      }),
    );
    expect(res.solvable).toBe(true);
    expect(res.bottleneck.primary).toBe('geometry');
    expect(res.bottleneck.dominanceRatio!).toBeGreaterThanOrEqual(BOTTLENECK_DOMINANCE_RATIO);
    expect(res.bottleneck.geometrySharePct).toBeGreaterThan(res.bottleneck.pseudorangeSharePct);
  });

  it('纯伪距恶化（开阔 8 星 + 强电离层单频 / 未修正相对论）判定为 pseudorange 且 dominanceRatio <= 1/1.35', () => {
    const highIono = evaluatePositionAccuracy(
      makeBaseInput({
        satellites: OPEN_8_SATS,
        ionoMode: 'single_raw',
        vtecTecu: 100,
      }),
    );
    expect(highIono.bottleneck.primary).toBe('pseudorange');
    expect(highIono.bottleneck.dominantErrorKey).toBe('ionosphere');
    expect(highIono.bottleneck.dominanceRatio!).toBeLessThanOrEqual(1 / BOTTLENECK_DOMINANCE_RATIO);

    const noRelativity = evaluatePositionAccuracy(
      makeBaseInput({
        satellites: OPEN_8_SATS,
        relativityCorrected: false,
        operationHours: 1,
      }),
    );
    expect(noRelativity.bottleneck.primary).toBe('pseudorange');
    expect(noRelativity.bottleneck.dominantErrorKey).toBe('relativity');
    expect(noRelativity.bottleneck.severity).toBe('critical');
    expect(noRelativity.bottleneck.dominanceRatio!).toBeLessThanOrEqual(1 / BOTTLENECK_DOMINANCE_RATIO);
  });

  it('标称开阔天空双频判定为 balanced 且 severity 为 nominal', () => {
    const nominal = evaluatePositionAccuracy(makeBaseInput());
    expect(nominal.solvable).toBe(true);
    expect(nominal.bottleneck.primary).toBe('balanced');
    expect(nominal.bottleneck.severity).toBe('nominal');
    expect(nominal.rms3dM!).toBeLessThan(5);
  });

  it('精确检验 dominanceRatio = 1.35 与 1/1.35 判定阈值边界', () => {
    // 构造 4 星天顶+3 等间隔对称构型，调节 3 颗等方位星仰角可连续单调改变 PDOP
    const evalSymmetric = (elDeg: number, vtecTecu = 25, ionoMode: PositionAccuracyInput['ionoMode'] = 'dual_if') =>
      evaluatePositionAccuracy({
        satellites: [
          { id: 'S1', azDeg: 0, elDeg: 90 },
          { id: 'S2', azDeg: 0, elDeg },
          { id: 'S3', azDeg: 120, elDeg },
          { id: 'S4', azDeg: 240, elDeg },
        ],
        elevationMaskDeg: 0,
        relativityCorrected: true,
        operationHours: 1,
        ionoMode,
        vtecTecu,
        troposphereCorrected: true,
        multipathEnv: 'open',
        elevationDeg: 45, // 固定大气映射仰角，使 UERE 完全不随卫星几何变化
      });

    // 1) 上界 1.35 附近二分查找：elevation 越高 PDOP 越大，dominanceRatio 单调升高
    let lo = 10;
    let hi = 70;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (evalSymmetric(mid).bottleneck.dominanceRatio! >= BOTTLENECK_DOMINANCE_RATIO) {
        hi = mid;
      } else {
        lo = mid;
      }
    }
    const justBelowUpper = evalSymmetric(lo - 0.05);
    const justAboveUpper = evalSymmetric(hi + 0.05);
    expect(justBelowUpper.bottleneck.dominanceRatio!).toBeLessThan(BOTTLENECK_DOMINANCE_RATIO);
    expect(justBelowUpper.bottleneck.primary).toBe('balanced');
    expect(justAboveUpper.bottleneck.dominanceRatio!).toBeGreaterThanOrEqual(BOTTLENECK_DOMINANCE_RATIO);
    expect(justAboveUpper.bottleneck.primary).toBe('geometry');

    // 2) 下界 1/1.35 附近二分查找：固定良好 PDOP (el=10°, PDOP≈1.78)，调节 VTEC 使 dominanceRatio 跨过 1/1.35
    let vLo = 5;
    let vHi = 40;
    for (let i = 0; i < 40; i++) {
      const mid = (vLo + vHi) / 2;
      if (evalSymmetric(10, mid, 'single_raw').bottleneck.dominanceRatio! <= 1 / BOTTLENECK_DOMINANCE_RATIO) {
        vHi = mid;
      } else {
        vLo = mid;
      }
    }
    const justAboveLower = evalSymmetric(10, vLo - 0.05, 'single_raw');
    const justBelowLower = evalSymmetric(10, vHi + 0.05, 'single_raw');
    expect(justAboveLower.bottleneck.dominanceRatio!).toBeGreaterThan(1 / BOTTLENECK_DOMINANCE_RATIO);
    expect(justAboveLower.bottleneck.primary).toBe('balanced');
    expect(justBelowLower.bottleneck.dominanceRatio!).toBeLessThanOrEqual(1 / BOTTLENECK_DOMINANCE_RATIO);
    expect(justBelowLower.bottleneck.primary).toBe('pseudorange');

    // 验证因子计算公式严格符合 PDOP/NOMINAL_PDOP_REF 与 UERE/NOMINAL_UERE_REF_M
    expect(Math.abs(justAboveUpper.bottleneck.geometryFactor! - justAboveUpper.dop.pdop! / NOMINAL_PDOP_REF)).toBeLessThan(1e-12);
    expect(Math.abs(justAboveUpper.bottleneck.pseudorangeFactor - justAboveUpper.uereM / NOMINAL_UERE_REF_M)).toBeLessThan(1e-12);
  });
});

describe('positionAccuracy.ts — LAB05B_PRESETS 与天空几何预设完整性', () => {
  it('LAB05B_PRESETS 精确包含 3 个工程预设且全部可解、无 NaN/Infinity 并符合各自诊断特征', () => {
    expect(LAB05B_PRESETS.map((p) => p.id)).toEqual([
      'open-sky-dual-freq',
      'urban-canyon-multipath',
      'active-iono-single-freq',
    ]);

    for (const preset of LAB05B_PRESETS) {
      const res = evaluatePositionAccuracy({
        satellites: preset.satellites,
        elevationMaskDeg: preset.elevationMaskDeg,
        relativityCorrected: preset.relativityCorrected,
        operationHours: preset.operationHours,
        ionoMode: preset.ionoMode,
        vtecTecu: preset.vtecTecu,
        troposphereCorrected: preset.troposphereCorrected,
        multipathEnv: preset.multipathEnv,
      });
      expect(res.solvable).toBe(true);
      expect(res.status).toBe('ok');
      expect(res.bottleneck.recommendations.length).toBeGreaterThanOrEqual(1);
      assertAllFiniteOrNull(res);
    }

    const openPreset = LAB05B_PRESETS[0];
    const openRes = evaluatePositionAccuracy(openPreset);
    expect(openRes.bottleneck.primary).toBe('balanced');
    expect(openRes.bottleneck.severity).toBe('nominal');
    expect(Math.abs(openRes.dualFreqNoiseFactor - 2.59)).toBeLessThan(0.02);
    expect(openRes.rms3dM!).toBeLessThan(5);

    const urbanPreset = LAB05B_PRESETS[1];
    const urbanRes = evaluatePositionAccuracy(urbanPreset);
    expect(urbanRes.bottleneck.dominantErrorKey).toBe('multipath');
    expect(urbanRes.errorBudget.multipathM).toBeGreaterThan(4.0);
    expect(urbanRes.h95M!).toBeGreaterThan(10);
    expect(['elevated', 'severe']).toContain(urbanRes.bottleneck.severity);
    expect(urbanRes.dop.ellipse95).not.toBeNull();
    expect(urbanRes.dop.ellipse95!.semiMajorM).toBeGreaterThan(urbanRes.dop.ellipse95!.semiMinorM * 1.5);

    const ionoPreset = LAB05B_PRESETS[2];
    const ionoRes = evaluatePositionAccuracy(ionoPreset);
    expect(ionoRes.bottleneck.primary).toBe('pseudorange');
    expect(ionoRes.bottleneck.dominantErrorKey).toBe('ionosphere');
    expect(ionoRes.errorBudget.ionoResidualM).toBeGreaterThan(20);
    expect(ionoRes.rms3dM!).toBeGreaterThan(35);
    expect(['severe', 'critical']).toContain(ionoRes.bottleneck.severity);
  });

  it('LAB05B_SKY_PRESETS 特殊构型正确触发 geometry / underdetermined / singular', () => {
    const zenithRes = evaluatePositionAccuracy(
      makeBaseInput({
        satellites: LAB05B_SKY_PRESETS['zenith-cluster'].satellites,
        elevationMaskDeg: LAB05B_SKY_PRESETS['zenith-cluster'].recommendedMaskDeg,
      }),
    );
    expect(zenithRes.solvable).toBe(true);
    expect(zenithRes.bottleneck.primary).toBe('geometry');

    const underRes = evaluatePositionAccuracy(
      makeBaseInput({
        satellites: LAB05B_SKY_PRESETS['underdetermined-3'].satellites,
        elevationMaskDeg: LAB05B_SKY_PRESETS['underdetermined-3'].recommendedMaskDeg,
      }),
    );
    expect(underRes.solvable).toBe(false);
    expect(underRes.status).toBe('underdetermined');
    assertAllFiniteOrNull(underRes);

    const singularRes = evaluatePositionAccuracy(
      makeBaseInput({
        satellites: LAB05B_SKY_PRESETS['singular-coplanar'].satellites,
        elevationMaskDeg: LAB05B_SKY_PRESETS['singular-coplanar'].recommendedMaskDeg,
      }),
    );
    expect(singularRes.solvable).toBe(false);
    expect(singularRes.status).toBe('singular');
    assertAllFiniteOrNull(singularRes);
  });
});
