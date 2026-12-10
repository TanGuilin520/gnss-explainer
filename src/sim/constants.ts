/**
 * GNSS 物理常数与系统频段基准（WGS-84 & 主流 ICD 标准）
 */

export const SPEED_OF_LIGHT = 299_792_458; // m/s
export const MU_EARTH = 3.986005e14; // m^3 / s^2 (WGS-84 GM)
export const EARTH_RADIUS_M = 6_378_137; // m (WGS-84 赤道半径)
export const EARTH_ROTATION_RATE = 7.2921151467e-5; // rad/s (ω_e)
export const SECONDS_PER_DAY = 86_400;
export const SIDEREAL_DAY_S = (2 * Math.PI) / EARTH_ROTATION_RATE; // ~86164.09 s

export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;

export const CA_CHIP_RATE = 1.023e6; // chips/s (GPS L1 C/A)
export const CA_CHIP_LENGTH_M = SPEED_OF_LIGHT / CA_CHIP_RATE; // ~293.052 m

export const FREQUENCIES_HZ = {
  GPS_L1: 1575.42e6,
  GPS_L2: 1227.6e6,
  GPS_L5: 1176.45e6,
  BDS_B1C: 1575.42e6,
  BDS_B1I: 1561.098e6,
  BDS_B2A: 1176.45e6,
  BDS_B3I: 1268.52e6,
  GAL_E1: 1575.42e6,
  GAL_E5A: 1176.45e6,
  GAL_E5B: 1207.14e6,
  GLO_G1_BASE: 1602.0e6,
  GLO_G1_STEP: 0.5625e6,
  GLO_G2_BASE: 1246.0e6,
  GLO_G2_STEP: 0.4375e6,
} as const;

export const L1_WAVELENGTH_M = SPEED_OF_LIGHT / FREQUENCIES_HZ.GPS_L1; // ~0.1903 m

export type ConstellationId = 'GPS' | 'BDS' | 'GLONASS' | 'Galileo';

export const CONSTELLATION_META: Record<
  ConstellationId,
  { name: string; short: string; badge: string; color: string }
> = {
  GPS: { name: 'GPS (美国)', short: 'GPS', badge: 'G', color: '#38BDF8' },
  BDS: { name: 'BDS-3 (中国北斗)', short: 'BDS-3', badge: 'C', color: '#F59E0B' },
  GLONASS: { name: 'GLONASS (俄罗斯)', short: 'GLONASS', badge: 'R', color: '#F43F5E' },
  Galileo: { name: 'Galileo (欧盟)', short: 'Galileo', badge: 'E', color: '#10B981' },
};
