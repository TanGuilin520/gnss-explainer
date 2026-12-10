import {
  DEG2RAD,
  EARTH_RADIUS_M,
  EARTH_ROTATION_RATE,
  MU_EARTH,
  RAD2DEG,
  type ConstellationId,
} from './constants';
import { computeDop, type DopResult, type SkySatellite } from './dop';

export type OrbitType = 'MEO' | 'IGSO' | 'GEO';

export interface OrbitalSatelliteSpec {
  id: string;
  constellation: ConstellationId;
  orbitType: OrbitType;
  planeIndex: number;
  semiMajorAxisM: number;
  inclinationDeg: number;
  raanDeg: number; // Ω0 (deg)
  argLat0Deg: number; // u0 at t=0 (deg)
  periodSec: number;
  meanMotionRadPerSec: number;
}

export interface SatelliteState {
  spec: OrbitalSatelliteSpec;
  eciM: [number, number, number];
  ecefM: [number, number, number];
  subLatDeg: number;
  subLonDeg: number;
  altitudeKm: number;
}

export interface GroundStation {
  name: string;
  latDeg: number;
  lonDeg: number;
}

export interface StationVisibilityReport {
  station: GroundStation;
  elevationMaskDeg: number;
  visibleSatellites: Array<{
    state: SatelliteState;
    azDeg: number;
    elDeg: number;
    rangeKm: number;
  }>;
  countsByConstellation: Record<ConstellationId, number>;
  totalVisible: number;
  dop: DopResult;
}

export const PRESET_STATIONS: GroundStation[] = [
  { name: '北京（亚太中纬）', latDeg: 39.9, lonDeg: 116.4 },
  { name: '新加坡（赤道低纬）', latDeg: 1.3, lonDeg: 103.8 },
  { name: '朗伊尔城（北极高纬）', latDeg: 78.2, lonDeg: 15.6 },
  { name: '旧金山（北美西岸）', latDeg: 37.8, lonDeg: -122.4 },
];

/** 同步轨道精确半长轴 a_sync = (μ / ω_e^2)^(1/3) ≈ 42,164,172 m */
const SYNC_SEMI_MAJOR_AXIS_M = Math.cbrt(MU_EARTH / (EARTH_ROTATION_RATE * EARTH_ROTATION_RATE));

function makeSpec(
  id: string,
  constellation: ConstellationId,
  orbitType: OrbitType,
  planeIndex: number,
  semiMajorAxisM: number,
  inclinationDeg: number,
  raanDeg: number,
  argLat0Deg: number,
): OrbitalSatelliteSpec {
  const meanMotionRadPerSec = Math.sqrt(MU_EARTH / Math.pow(semiMajorAxisM, 3));
  const periodSec = (2 * Math.PI) / meanMotionRadPerSec;
  return {
    id,
    constellation,
    orbitType,
    planeIndex,
    semiMajorAxisM,
    inclinationDeg,
    raanDeg: ((raanDeg % 360) + 360) % 360,
    argLat0Deg: ((argLat0Deg % 360) + 360) % 360,
    periodSec,
    meanMotionRadPerSec,
  };
}

/**
 * 构建四大全球星座共计 102 颗标称卫星开普勒参数：
 * - GPS: 24 MEO (6 轨道面 × 4 星, a=26,560 km, i=55°)
 * - BDS-3: 24 MEO (3 轨道面 × 8 星, a=27,906 km, i=55°) + 3 IGSO (亚太 118°E 8字轨) + 3 GEO (80°E/110.5°E/140°E)
 * - GLONASS: 24 MEO (3 轨道面 × 8 星, a=25,508 km, i=64.8°)
 * - Galileo: 24 MEO (3 轨道面 × 8 星, a=29,600 km, i=56°)
 */
export function buildNominalConstellations(): OrbitalSatelliteSpec[] {
  const specs: OrbitalSatelliteSpec[] = [];

  // 1. GPS (24 MEO)
  for (let p = 0; p < 6; p++) {
    const raan = p * 60;
    for (let s = 0; s < 4; s++) {
      const u0 = s * 90 + p * 15;
      specs.push(makeSpec(`G${String(p * 4 + s + 1).padStart(2, '0')}`, 'GPS', 'MEO', p, 26_560_000, 55, raan, u0));
    }
  }

  // 2. BDS-3 (24 MEO + 3 IGSO + 3 GEO = 30)
  for (let p = 0; p < 3; p++) {
    const raan = p * 120 + 20;
    for (let s = 0; s < 8; s++) {
      const u0 = s * 45 + p * 15;
      specs.push(makeSpec(`C${String(p * 8 + s + 1).padStart(2, '0')}`, 'BDS', 'MEO', p, 27_906_000, 55, raan, u0));
    }
  }
  // BDS-3 3 颗 IGSO：以亚太中心经度 118°E 为交叉点，Ω_k = 118° - u0_k 保证 3 星共迹 8 字形
  const igsoCenterLon = 118;
  for (let k = 0; k < 3; k++) {
    const phase = k * 120;
    specs.push(
      makeSpec(
        `C${String(25 + k).padStart(2, '0')}`,
        'BDS',
        'IGSO',
        3 + k,
        SYNC_SEMI_MAJOR_AXIS_M,
        55,
        igsoCenterLon - phase,
        phase,
      ),
    );
  }
  // BDS-3 3 颗 GEO：赤道定点 80°E, 110.5°E, 140°E
  const geoLongitudes = [80, 110.5, 140];
  geoLongitudes.forEach((lon, idx) => {
    specs.push(
      makeSpec(`C${String(28 + idx).padStart(2, '0')}`, 'BDS', 'GEO', 6, SYNC_SEMI_MAJOR_AXIS_M, 0, 0, lon),
    );
  });

  // 3. GLONASS (24 MEO, 高倾角 64.8°)
  for (let p = 0; p < 3; p++) {
    const raan = p * 120 + 55;
    for (let s = 0; s < 8; s++) {
      const u0 = s * 45 + p * 15;
      specs.push(
        makeSpec(`R${String(p * 8 + s + 1).padStart(2, '0')}`, 'GLONASS', 'MEO', p, 25_508_000, 64.8, raan, u0),
      );
    }
  }

  // 4. Galileo (24 MEO)
  for (let p = 0; p < 3; p++) {
    const raan = p * 120 + 90;
    for (let s = 0; s < 8; s++) {
      const u0 = s * 45 + p * 15;
      specs.push(
        makeSpec(`E${String(p * 8 + s + 1).padStart(2, '0')}`, 'Galileo', 'MEO', p, 29_600_000, 56, raan, u0),
      );
    }
  }

  return specs;
}

export const NOMINAL_SATELLITES: OrbitalSatelliteSpec[] = buildNominalConstellations();

/**
 * 推演单颗卫星在时刻 tSec (s) 的 ECI / ECEF 位置与星下点经纬度
 */
export function propagateSatellite(spec: OrbitalSatelliteSpec, tSec: number): SatelliteState {
  const a = spec.semiMajorAxisM;
  const inc = spec.inclinationDeg * DEG2RAD;
  const raan = spec.raanDeg * DEG2RAD;
  const u = spec.argLat0Deg * DEG2RAD + spec.meanMotionRadPerSec * tSec;

  const cosO = Math.cos(raan);
  const sinO = Math.sin(raan);
  const cosU = Math.cos(u);
  const sinU = Math.sin(u);
  const cosI = Math.cos(inc);
  const sinI = Math.sin(inc);

  const xEci = a * (cosO * cosU - sinO * sinU * cosI);
  const yEci = a * (sinO * cosU + cosO * sinU * cosI);
  const zEci = a * (sinU * sinI);

  // ECI -> ECEF（绕 Z 轴顺时针旋转地球自转角 θ_G = ω_e * t）
  const thetaG = EARTH_ROTATION_RATE * tSec;
  const cosG = Math.cos(thetaG);
  const sinG = Math.sin(thetaG);

  const xEcef = xEci * cosG + yEci * sinG;
  const yEcef = -xEci * sinG + yEci * cosG;
  const zEcef = zEci;

  const subLatDeg = Math.asin(Math.max(-1, Math.min(1, zEcef / a))) * RAD2DEG;
  const subLonDeg = Math.atan2(yEcef, xEcef) * RAD2DEG;

  return {
    spec,
    eciM: [xEci, yEci, zEci],
    ecefM: [xEcef, yEcef, zEcef],
    subLatDeg,
    subLonDeg,
    altitudeKm: (a - EARTH_RADIUS_M) / 1000,
  };
}

/**
 * 推演一组卫星在时刻 tSec 的状态
 */
export function propagateConstellation(
  specs: OrbitalSatelliteSpec[],
  tSec: number,
  enabledConstellations?: Partial<Record<ConstellationId, boolean>>,
): SatelliteState[] {
  const active = enabledConstellations
    ? specs.filter((s) => enabledConstellations[s.constellation] !== false)
    : specs;
  return active.map((spec) => propagateSatellite(spec, tSec));
}

/**
 * 计算卫星一个完整轨道周期内的 ECEF 星下点轨迹（用于绘制 BDS-3 IGSO 8 字轨）
 */
export function computeGroundTrack(
  spec: OrbitalSatelliteSpec,
  numSamples = 180,
): Array<{ latDeg: number; lonDeg: number; ecefUnit: [number, number, number] }> {
  const pts: Array<{ latDeg: number; lonDeg: number; ecefUnit: [number, number, number] }> = [];
  for (let i = 0; i <= numSamples; i++) {
    const t = (i / numSamples) * spec.periodSec;
    const st = propagateSatellite(spec, t);
    const r = spec.semiMajorAxisM;
    pts.push({
      latDeg: st.subLatDeg,
      lonDeg: st.subLonDeg,
      ecefUnit: [st.ecefM[0] / r, st.ecefM[1] / r, st.ecefM[2] / r],
    });
  }
  return pts;
}

/**
 * 将地理经纬度转换为球形 WGS-84 ECEF 坐标 (m)
 */
export function geodeticToEcef(latDeg: number, lonDeg: number, radiusM = EARTH_RADIUS_M): [number, number, number] {
  const lat = latDeg * DEG2RAD;
  const lon = lonDeg * DEG2RAD;
  const cosLat = Math.cos(lat);
  return [radiusM * cosLat * Math.cos(lon), radiusM * cosLat * Math.sin(lon), radiusM * Math.sin(lat)];
}

/**
 * 计算测站对单个卫星的局部 ENU 仰角、方位角与斜距
 */
export function computeLookAngles(
  station: GroundStation,
  satEcefM: [number, number, number],
): { azDeg: number; elDeg: number; rangeKm: number } {
  const lat = station.latDeg * DEG2RAD;
  const lon = station.lonDeg * DEG2RAD;
  const [x0, y0, z0] = geodeticToEcef(station.latDeg, station.lonDeg);

  const dx = satEcefM[0] - x0;
  const dy = satEcefM[1] - y0;
  const dz = satEcefM[2] - z0;

  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const sinLon = Math.sin(lon);
  const cosLon = Math.cos(lon);

  const e = -sinLon * dx + cosLon * dy;
  const n = -sinLat * cosLon * dx - sinLat * sinLon * dy + cosLat * dz;
  const u = cosLat * cosLon * dx + cosLat * sinLon * dy + sinLat * dz;

  const horiz = Math.hypot(e, n);
  const rangeM = Math.hypot(dx, dy, dz);
  const elDeg = Math.atan2(u, horiz) * RAD2DEG;
  let azDeg = Math.atan2(e, n) * RAD2DEG;
  if (azDeg < 0) azDeg += 360;

  return { azDeg, elDeg, rangeKm: rangeM / 1000 };
}

/**
 * 计算地面测站在时刻 tSec 对激活卫星的完整可见性与多系统 DOP 报告
 */
export function computeStationVisibility(
  states: SatelliteState[],
  station: GroundStation,
  elevationMaskDeg = 10,
): StationVisibilityReport {
  const countsByConstellation: Record<ConstellationId, number> = {
    GPS: 0,
    BDS: 0,
    GLONASS: 0,
    Galileo: 0,
  };

  const visibleSatellites: StationVisibilityReport['visibleSatellites'] = [];
  const skySats: SkySatellite[] = [];

  for (const state of states) {
    const look = computeLookAngles(station, state.ecefM);
    if (look.elDeg >= elevationMaskDeg) {
      countsByConstellation[state.spec.constellation]++;
      visibleSatellites.push({ state, ...look });
      skySats.push({
        id: state.spec.id,
        azDeg: look.azDeg,
        elDeg: look.elDeg,
        constellation: state.spec.constellation,
      });
    }
  }

  const dop = computeDop(skySats, elevationMaskDeg, 2.0);
  return {
    station,
    elevationMaskDeg,
    visibleSatellites,
    countsByConstellation,
    totalVisible: visibleSatellites.length,
    dop,
  };
}
