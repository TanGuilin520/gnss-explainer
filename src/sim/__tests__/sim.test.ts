import { describe, expect, it } from 'vitest';
import { FREQUENCIES_HZ } from '../constants';
import { computeDop } from '../dop';
import { computeDualFreqNoiseFactor, computeRelativityShift, simulateErrorBudget } from '../errorBudget';
import {
  NOMINAL_SATELLITES,
  PRESET_STATIONS,
  computeLookAngles,
  computeStationVisibility,
  propagateConstellation,
  propagateSatellite,
} from '../orbits';
import { GOLD_CODE_LENGTH, discreteCorrelation, getGoldCode, simulateCorrelator } from '../prnCode';
import { computeBaselineDecorrelation, simulateRtk } from '../rtk';
import { solveTrilateration2D, solveTrilateration3D } from '../trilateration';

describe('AC-MATH-01: trilateration.ts 伪距与高斯-牛顿求解器', () => {
  it('无噪声 3 星含 +1.5 μs 钟差时 ≤10 次迭代收敛，位置误差 < 1e-3 m 且钟差误差 < 1e-3 ns', () => {
    const res = solveTrilateration2D({
      satellites: [
        { id: 'S1', x: -2400, y: 1900 },
        { id: 'S2', x: 2600, y: 1500 },
        { id: 'S3', x: 100, y: -2700 },
      ],
      trueReceiver: { x: 220, y: -180 },
      trueClockBiasNs: 1500, // +1.5 μs (~449.7 m)
      initialGuess: { x: 0, y: 0, clockBiasM: 0 },
      noiseSigmaM: 0,
    });

    expect(res.status).toBe('converged');
    expect(res.steps.length - 1).toBeLessThanOrEqual(10);
    expect(res.positionErrorM).toBeLessThan(1e-3);
    expect(Math.abs(res.clockErrorNs)).toBeLessThan(1e-3);
  });

  it('轨道尺度下初始猜测偏离真值 2000 km 仍能在 ≤15 次迭代内稳定收敛', () => {
    const res = solveTrilateration2D({
      satellites: [
        { id: 'S1', x: -18_000_000, y: 15_000_000 },
        { id: 'S2', x: 20_000_000, y: 12_000_000 },
        { id: 'S3', x: -2_000_000, y: -21_000_000 },
        { id: 'S4', x: 17_000_000, y: -14_000_000 },
      ],
      trueReceiver: { x: 100_000, y: -50_000 },
      trueClockBiasNs: 1200,
      initialGuess: { x: 1_700_000, y: 1_150_000, clockBiasM: 0 }, // 偏移精确等于 2,000,000 m = 2000 km
    });

    expect(res.status).toBe('converged');
    expect(res.steps.length - 1).toBeLessThanOrEqual(15);
    expect(res.positionErrorM).toBeLessThan(1e-3);
    expect(Math.abs(res.clockErrorNs)).toBeLessThan(1e-3);
  });

  it('3D 四星求解器在 2000 km 初值偏差下同样精确收敛', () => {
    const res3d = solveTrilateration3D({
      satellites: [
        { id: 'G1', x: 15_600_000, y: 7_540_000, z: 20_140_000 },
        { id: 'G2', x: 18_760_000, y: 2_750_000, z: 18_610_000 },
        { id: 'G3', x: 17_610_000, y: 14_630_000, z: 13_480_000 },
        { id: 'G4', x: 19_170_000, y: 610_000, z: 18_390_000 },
        { id: 'G5', x: -11_200_000, y: 19_400_000, z: 14_200_000 },
      ],
      trueReceiver: { x: -2_170_000, y: 4_390_000, z: 4_070_000 },
      trueClockBiasNs: 1500,
      initialGuess: { x: -170_000, y: 4_390_000, z: 4_070_000 }, // 偏离 2000 km
    });
    expect(res3d.status).toBe('converged');
    expect(res3d.iterations).toBeLessThanOrEqual(15);
    expect(res3d.positionErrorM).toBeLessThan(1e-3);
    expect(Math.abs(res3d.clockErrorNs)).toBeLessThan(1e-3);
  });

  it('卫星数 < 3 返回 underdetermined，共线构型安全返回 singular 且无 NaN', () => {
    const under = solveTrilateration2D({
      satellites: [
        { id: 'S1', x: -1000, y: 1000 },
        { id: 'S2', x: 1000, y: 1000 },
      ],
      trueReceiver: { x: 0, y: 0 },
      trueClockBiasNs: 0,
      initialGuess: { x: 10, y: 10 },
    });
    expect(under.status).toBe('underdetermined');
    expect(Number.isFinite(under.positionErrorM)).toBe(true);

    // 卫星完全共线（且与接收机/初值在同一直线上）导致设计矩阵秩亏
    const singular = solveTrilateration2D({
      satellites: [
        { id: 'S1', x: 1000, y: 0 },
        { id: 'S2', x: 2000, y: 0 },
        { id: 'S3', x: 3000, y: 0 },
      ],
      trueReceiver: { x: 0, y: 0 },
      trueClockBiasNs: 0,
      initialGuess: { x: 0, y: 0 },
    });
    expect(singular.status).toBe('singular');
    expect(Number.isFinite(singular.finalEstimate.x)).toBe(true);
    expect(Number.isFinite(singular.finalEstimate.clockBiasNs)).toBe(true);
  });

  it('边界场景 1（卫星数不足）：2D 空星/单星与 3D 三星均安全返回 underdetermined 且无 NaN', () => {
    const empty2d = solveTrilateration2D({
      satellites: [],
      trueReceiver: { x: 100, y: -50 },
      trueClockBiasNs: 500,
      initialGuess: { x: 0, y: 0 },
    });
    expect(empty2d.status).toBe('underdetermined');
    expect(empty2d.steps.length).toBe(1);
    expect(Number.isFinite(empty2d.positionErrorM)).toBe(true);
    expect(Number.isFinite(empty2d.residualRmsM)).toBe(true);

    const single2d = solveTrilateration2D({
      satellites: [{ id: 'S1', x: -1800, y: 1200 }],
      trueReceiver: { x: 100, y: -50 },
      trueClockBiasNs: 500,
      initialGuess: { x: 0, y: 0 },
    });
    expect(single2d.status).toBe('underdetermined');
    expect(single2d.steps.length).toBe(1);
    expect(Number.isFinite(single2d.positionErrorM)).toBe(true);
    expect(Number.isFinite(single2d.residualRmsM)).toBe(true);

    const under3d = solveTrilateration3D({
      satellites: [
        { id: 'G1', x: 15_600_000, y: 7_540_000, z: 20_140_000 },
        { id: 'G2', x: 18_760_000, y: 2_750_000, z: 18_610_000 },
        { id: 'G3', x: 17_610_000, y: 14_630_000, z: 13_480_000 },
      ],
      trueReceiver: { x: -2_170_000, y: 4_390_000, z: 4_070_000 },
      trueClockBiasNs: 1200,
      initialGuess: { x: 0, y: 0, z: 0 },
    });
    expect(under3d.status).toBe('underdetermined');
    expect(under3d.iterations).toBe(0);
    expect(Number.isFinite(under3d.positionErrorM)).toBe(true);
    expect(Number.isFinite(under3d.clockErrorNs)).toBe(true);
  });

  it('边界场景 2（奇异矩阵）：初值与卫星重合及 3D 共面等距构型均返回 singular 且数值有限', () => {
    const coincident2d = solveTrilateration2D({
      satellites: [
        { id: 'S1', x: -2000, y: 1500 },
        { id: 'S2', x: 2200, y: 1200 },
        { id: 'S3', x: 100, y: -2400 },
      ],
      trueReceiver: { x: 0, y: 0 },
      trueClockBiasNs: 800,
      initialGuess: { x: -2000, y: 1500 }, // 与 S1 完全重合导致 rhoHat = 0
    });
    expect(coincident2d.status).toBe('singular');
    expect(Number.isFinite(coincident2d.finalEstimate.x)).toBe(true);
    expect(Number.isFinite(coincident2d.finalEstimate.y)).toBe(true);

    // 4 颗卫星在 z = 20,000 km 平面上对称等距，dz/rho 恒定导致设计矩阵列相关（秩亏）
    const coplanar3d = solveTrilateration3D({
      satellites: [
        { id: 'G1', x: 10_000_000, y: 0, z: 20_000_000 },
        { id: 'G2', x: -10_000_000, y: 0, z: 20_000_000 },
        { id: 'G3', x: 0, y: 10_000_000, z: 20_000_000 },
        { id: 'G4', x: 0, y: -10_000_000, z: 20_000_000 },
      ],
      trueReceiver: { x: 0, y: 0, z: 0 },
      trueClockBiasNs: 500,
      initialGuess: { x: 0, y: 0, z: 0 },
    });
    expect(coplanar3d.status).toBe('singular');
    expect(Number.isFinite(coplanar3d.estimate.x)).toBe(true);
    expect(Number.isFinite(coplanar3d.estimate.clockBiasNs)).toBe(true);
  });

  it('边界场景 3（大钟差收敛）：±1 ms 毫秒级极端钟差在 2D/3D 求解器下均稳定收敛至亚毫米级', () => {
    const sats2d = [
      { id: 'S1', x: -18_000_000, y: 15_000_000 },
      { id: 'S2', x: 20_000_000, y: 12_000_000 },
      { id: 'S3', x: -2_000_000, y: -21_000_000 },
      { id: 'S4', x: 17_000_000, y: -14_000_000 },
    ];

    for (const biasNs of [1_000_000, -1_000_000]) {
      const res2d = solveTrilateration2D({
        satellites: sats2d,
        trueReceiver: { x: 120_000, y: -80_000 },
        trueClockBiasNs: biasNs, // ±1 ms (~±299.8 km)
        initialGuess: { x: 0, y: 0, clockBiasM: 0 },
        noiseSigmaM: 0,
      });
      expect(res2d.status).toBe('converged');
      expect(res2d.steps.length - 1).toBeLessThanOrEqual(15);
      expect(res2d.positionErrorM).toBeLessThan(1e-3);
      expect(Math.abs(res2d.clockErrorNs)).toBeLessThan(1e-2);
    }

    const res3d = solveTrilateration3D({
      satellites: [
        { id: 'G1', x: 15_600_000, y: 7_540_000, z: 20_140_000 },
        { id: 'G2', x: 18_760_000, y: 2_750_000, z: 18_610_000 },
        { id: 'G3', x: 17_610_000, y: 14_630_000, z: 13_480_000 },
        { id: 'G4', x: 19_170_000, y: 610_000, z: 18_390_000 },
        { id: 'G5', x: -11_200_000, y: 19_400_000, z: 14_200_000 },
      ],
      trueReceiver: { x: -2_170_000, y: 4_390_000, z: 4_070_000 },
      trueClockBiasNs: 1_000_000, // +1 ms
      initialGuess: { x: -1_500_000, y: 4_000_000, z: 3_800_000, clockBiasM: 0 },
    });
    expect(res3d.status).toBe('converged');
    expect(res3d.iterations).toBeLessThanOrEqual(15);
    expect(res3d.positionErrorM).toBeLessThan(1e-3);
    expect(Math.abs(res3d.clockErrorNs)).toBeLessThan(1e-2);
  });
});

describe('AC-MATH-02: dop.ts 空间几何与 DOP 矩阵计算', () => {
  it('经典 4 星构型 (El=10° 与 El=0°) 精确吻合理论 GDOP', () => {
    const res10 = computeDop(
      [
        { id: 'S1', azDeg: 0, elDeg: 90 },
        { id: 'S2', azDeg: 0, elDeg: 10 },
        { id: 'S3', azDeg: 120, elDeg: 10 },
        { id: 'S4', azDeg: 240, elDeg: 10 },
      ],
      10,
      2.0,
    );
    expect(res10.solvable).toBe(true);
    expect(res10.gdop).toBeGreaterThan(1.955);
    expect(res10.gdop).toBeLessThan(1.975);

    const res0 = computeDop(
      [
        { id: 'S1', azDeg: 0, elDeg: 90 },
        { id: 'S2', azDeg: 0, elDeg: 0 },
        { id: 'S3', azDeg: 120, elDeg: 0 },
        { id: 'S4', azDeg: 240, elDeg: 0 },
      ],
      0,
      2.0,
    );
    expect(res0.solvable).toBe(true);
    expect(Math.abs((res0.gdop ?? 0) - Math.sqrt(3))).toBeLessThan(0.005);
  });

  it('严格满足 GDOP^2 = PDOP^2 + TDOP^2 与 PDOP^2 = HDOP^2 + VDOP^2 恒等式', () => {
    const res = computeDop(
      [
        { id: 'S1', azDeg: 15, elDeg: 75 },
        { id: 'S2', azDeg: 85, elDeg: 35 },
        { id: 'S3', azDeg: 155, elDeg: 22 },
        { id: 'S4', azDeg: 230, elDeg: 48 },
        { id: 'S5', azDeg: 310, elDeg: 18 },
        { id: 'S6', azDeg: 45, elDeg: 12 },
      ],
      10,
    );
    expect(res.solvable).toBe(true);
    const { gdop, pdop, hdop, vdop, tdop } = res;
    expect(Math.abs(gdop! * gdop! - (pdop! * pdop! + tdop! * tdop!))).toBeLessThan(1e-6);
    expect(Math.abs(pdop! * pdop! - (hdop! * hdop! + vdop! * vdop!))).toBeLessThan(1e-6);
  });

  it('截止高度角过滤后有效星 < 4 返回不可解标记', () => {
    const res = computeDop(
      [
        { id: 'S1', azDeg: 0, elDeg: 80 },
        { id: 'S2', azDeg: 90, elDeg: 35 },
        { id: 'S3', azDeg: 180, elDeg: 20 },
        { id: 'S4', azDeg: 270, elDeg: 15 },
      ],
      25,
    );
    expect(res.solvable).toBe(false);
    expect(res.reason).toBe('underdetermined');
    expect(res.visibleCount).toBe(2);
  });
});

describe('AC-MATH-03: orbits.ts 四大星座开普勒轨道与测站可见性', () => {
  it('卫星总数精确为 102（GPS 24 + BDS-3 30 + GLONASS 24 + Galileo 24）', () => {
    expect(NOMINAL_SATELLITES.length).toBe(102);
    expect(NOMINAL_SATELLITES.filter((s) => s.constellation === 'GPS').length).toBe(24);
    expect(NOMINAL_SATELLITES.filter((s) => s.constellation === 'BDS').length).toBe(30);
    expect(NOMINAL_SATELLITES.filter((s) => s.constellation === 'GLONASS').length).toBe(24);
    expect(NOMINAL_SATELLITES.filter((s) => s.constellation === 'Galileo').length).toBe(24);
  });

  it('GPS 与 BDS-3 IGSO/GEO 开普勒周期精确符合理论值', () => {
    const gps = NOMINAL_SATELLITES.find((s) => s.constellation === 'GPS')!;
    const igso = NOMINAL_SATELLITES.find((s) => s.orbitType === 'IGSO')!;
    const geo = NOMINAL_SATELLITES.find((s) => s.orbitType === 'GEO')!;

    // GPS ≈ 11h58m (43080 s ± 120 s)
    expect(Math.abs(gps.periodSec - 43_080)).toBeLessThan(120);
    // IGSO & GEO ≈ 23h56m (86164 s ± 120 s)
    expect(Math.abs(igso.periodSec - 86_164)).toBeLessThan(120);
    expect(Math.abs(geo.periodSec - 86_164)).toBeLessThan(120);
  });

  it('BDS-3 GEO 24 小时星下点经度漂移 < 0.5°，IGSO 星下点最大纬度为 ±55° ± 0.5°', () => {
    const geos = NOMINAL_SATELLITES.filter((s) => s.orbitType === 'GEO');
    for (const geo of geos) {
      const lon0 = propagateSatellite(geo, 0).subLonDeg;
      let maxDrift = 0;
      for (let h = 1; h <= 24; h++) {
        const lonH = propagateSatellite(geo, h * 3600).subLonDeg;
        const diff = Math.abs(((lonH - lon0 + 540) % 360) - 180);
        if (diff > maxDrift) maxDrift = diff;
      }
      expect(maxDrift).toBeLessThan(0.5);
    }

    const igso = NOMINAL_SATELLITES.find((s) => s.orbitType === 'IGSO')!;
    let maxLat = -90;
    let minLat = 90;
    for (let i = 0; i <= 240; i++) {
      const st = propagateSatellite(igso, (i / 240) * igso.periodSec);
      if (st.subLatDeg > maxLat) maxLat = st.subLatDeg;
      if (st.subLatDeg < minLat) minLat = st.subLatDeg;
    }
    expect(Math.abs(maxLat - 55)).toBeLessThan(0.5);
    expect(Math.abs(minLat + 55)).toBeLessThan(0.5);
  });

  it('北京测站全星座可见星 ≥ 20 颗；北极测站 GLONASS 高仰角占比严格高于 GPS', () => {
    const beijing = PRESET_STATIONS[0];
    const states0 = propagateConstellation(NOMINAL_SATELLITES, 0);
    const reportBj = computeStationVisibility(states0, beijing, 10);
    expect(reportBj.totalVisible).toBeGreaterThanOrEqual(20);

    const arctic = PRESET_STATIONS[2]; // 78.2°N
    let gloHigh = 0;
    let gloVis = 0;
    let gpsHigh = 0;
    let gpsVis = 0;
    const gloSpecs = NOMINAL_SATELLITES.filter((s) => s.constellation === 'GLONASS');
    const gpsSpecs = NOMINAL_SATELLITES.filter((s) => s.constellation === 'GPS');

    for (let step = 0; step < 48; step++) {
      const t = step * 1800; // 24 hours in 30-min steps
      for (const s of gloSpecs) {
        const el = computeLookAngles(arctic, propagateSatellite(s, t).ecefM).elDeg;
        if (el >= 10) {
          gloVis++;
          if (el > 40) gloHigh++;
        }
      }
      for (const s of gpsSpecs) {
        const el = computeLookAngles(arctic, propagateSatellite(s, t).ecefM).elDeg;
        if (el >= 10) {
          gpsVis++;
          if (el > 40) gpsHigh++;
        }
      }
    }
    expect(gloHigh / gloVis).toBeGreaterThan(gpsHigh / gpsVis);
  });
});

describe('AC-MATH-04: prn.ts Gold 码自相关/互相关与多径偏移', () => {
  it('63-chip Gold 码零偏移自相关 = 1.0，所有旁瓣与异码互相关绝对值 < 0.30', () => {
    for (let p = 1; p <= 8; p++) {
      const code = getGoldCode(p);
      expect(code.length).toBe(GOLD_CODE_LENGTH);
      expect(Math.abs(discreteCorrelation(code, code, 0) - 1.0)).toBeLessThan(1e-9);
      for (let lag = 1; lag < GOLD_CODE_LENGTH; lag++) {
        expect(Math.abs(discreteCorrelation(code, code, lag))).toBeLessThan(0.3);
      }
    }
    const c1 = getGoldCode(1);
    const c2 = getGoldCode(2);
    for (let lag = 0; lag < GOLD_CODE_LENGTH; lag++) {
      expect(Math.abs(discreteCorrelation(c1, c2, lag))).toBeLessThan(0.3);
    }
  });

  it('引入多径反射 (幅度 0.5, 延迟 +0.5 chip) 引发 Early-Late 正向测距偏差 > +10 m', () => {
    const res = simulateCorrelator({
      satPrn: 1,
      localPrn: 1,
      localDelayChips: 0,
      multipathAmp: 0.5,
      multipathDelayChips: 0.5,
      noiseEnabled: false,
    });
    expect(res.trackingBiasChips).toBeGreaterThan(0.05);
    expect(res.multipathRangeErrorM).toBeGreaterThan(10);
  });
});

describe('AC-MATH-05: errorBudget.ts 相对论频偏、双频无电离层与 UERE', () => {
  it('相对论净频偏 = +38.6 ± 0.3 μs/天，24h 漂移 = 11.57 ± 0.2 km', () => {
    const rel = computeRelativityShift();
    expect(Math.abs(rel.srUsPerDay - -7.2)).toBeLessThan(0.2);
    expect(Math.abs(rel.grUsPerDay - 45.7)).toBeLessThan(0.3);
    expect(Math.abs(rel.netUsPerDay - 38.6)).toBeLessThan(0.3);
    expect(Math.abs(rel.drift24hKm - 11.57)).toBeLessThan(0.2);
  });

  it('电离层单频反比于 f^2，L1+L5 双频消除一阶项至 < 1e-6 m 且噪声放大 = 2.59 ± 0.02', () => {
    const resDual = simulateErrorBudget({
      relativityCorrected: true,
      operationHours: 1,
      ionoMode: 'dual_if',
      vtecTecu: 100,
      troposphereCorrected: true,
      elevationDeg: 20,
      multipathEnv: 'open',
    });

    const expectedRatio = Math.pow(FREQUENCIES_HZ.GPS_L1 / FREQUENCIES_HZ.GPS_L5, 2);
    expect(Math.abs(resDual.ionoL5RawM / resDual.ionoL1RawM - expectedRatio)).toBeLessThan(0.005);
    expect(resDual.ionoResidualM).toBeLessThan(1e-6);

    const gamma = computeDualFreqNoiseFactor();
    expect(Math.abs(gamma - 2.59)).toBeLessThan(0.02);
    expect(Math.abs(resDual.dualFreqNoiseFactor - gamma)).toBeLessThan(1e-9);

    // UERE 严格等于各项误差方差和平方根
    const manualRss = Math.sqrt(resDual.items.reduce((s, it) => s + it.valueM * it.valueM, 0));
    expect(Math.abs(resDual.uereM - manualRss) / manualRss).toBeLessThan(1e-9);
  });
});

describe('AC-MATH-06: rtk.ts 双差去相关与整周模糊度 Float -> Fix 收敛', () => {
  it('基线 5 km 双频在 t ≤ 40 s 前达成 Fix，固定后 3D 误差 < 0.03 m', () => {
    const res = simulateRtk({ baselineKm: 5, dualFrequency: true, epochSec: 60 });
    expect(res.timeToFixSec).not.toBeNull();
    expect(res.timeToFixSec!).toBeLessThanOrEqual(40);
    expect(res.currentStatus).toBe('Fix');
    expect(res.currentRtkErrorM).toBeLessThan(0.03);
  });

  it('基线 60 km 在 120 s 全历元内维持 Float，且大气残差随基线严格单调递增', () => {
    const res60 = simulateRtk({ baselineKm: 60, dualFrequency: true, epochSec: 120 });
    expect(res60.timeToFixSec).toBeNull();
    expect(res60.currentStatus).toBe('Float');

    const d1 = computeBaselineDecorrelation(1, true).ddAtmosResidualCm;
    const d20 = computeBaselineDecorrelation(20, true).ddAtmosResidualCm;
    const d60 = computeBaselineDecorrelation(60, true).ddAtmosResidualCm;
    expect(d1).toBeLessThan(d20);
    expect(d20).toBeLessThan(d60);
  });
});
