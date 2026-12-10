import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Globe2, Pause, Play, Radio } from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { WORLD_CONTINENTS } from '../../data/coastline';
import { LAB03_PRESETS, type Lab03Preset } from '../../data/presets';
import { usePrefersReducedMotion } from '../../hooks/useCanvasSize';
import { CONSTELLATION_META, EARTH_RADIUS_M, type ConstellationId } from '../../sim/constants';
import {
  NOMINAL_SATELLITES,
  PRESET_STATIONS,
  computeGroundTrack,
  computeStationVisibility,
  geodeticToEcef,
  propagateConstellation,
} from '../../sim/orbits';
import { SliderControl, TelemetryCard, ToggleSwitch } from '../common/Controls';
import { LabShell } from '../common/LabShell';

const DEFAULT_PRESET = LAB03_PRESETS[0];
const CONSTELLATION_LIST: ConstellationId[] = ['GPS', 'BDS', 'GLONASS', 'Galileo'];
const SPEED_OPTIONS = [1, 60, 600, 1800];

/** ECEF (m) -> Three.js Y-up 单位地球坐标系 (1 unit = R_E) */
function ecefToThree(ecefM: [number, number, number], target: THREE.Vector3): THREE.Vector3 {
  return target.set(
    ecefM[0] / EARTH_RADIUS_M,
    ecefM[2] / EARTH_RADIUS_M,
    -ecefM[1] / EARTH_RADIUS_M,
  );
}

/** 生成完全离线的暗色航天地球等距圆柱贴图（含大陆轮廓、海岸线发光边与 15° 经纬网） */
function createOfflineEarthTexture(): THREE.CanvasTexture {
  const width = 1024;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // 深空海洋渐变底色
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#091529');
  bg.addColorStop(0.5, '#071122');
  bg.addColorStop(1, '#091529');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // 经纬网格（15° 步长）
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.10)';
  ctx.lineWidth = 1;
  for (let lon = -180; lon <= 180; lon += 15) {
    const x = ((lon + 180) / 360) * width;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let lat = -75; lat <= 75; lat += 15) {
    const y = ((90 - lat) / 180) * height;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // 赤道高亮线
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
  ctx.beginPath();
  ctx.moveTo(0, height / 2);
  ctx.lineTo(width, height / 2);
  ctx.stroke();

  // 陆地多边形与发光海岸线
  ctx.fillStyle = '#1B3A5C';
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.80)';
  ctx.lineWidth = 1.6;
  for (const poly of WORLD_CONTINENTS) {
    ctx.beginPath();
    poly.forEach(([lon, lat], idx) => {
      const x = ((lon + 180) / 360) * width;
      const y = ((90 - lat) / 180) * height;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function detectWebGLSupport(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

function formatSimClock(tSec: number): string {
  const s = ((Math.floor(tSec) % 86400) + 86400) % 86400;
  const hh = String(Math.floor(s / 3600)).padStart(2, '0');
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export default function Lab03OrbitGlobe() {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [activePresetId, setActivePresetId] = useState<string | null>(DEFAULT_PRESET.id);
  const [enabled, setEnabled] = useState<Record<ConstellationId, boolean>>({ ...DEFAULT_PRESET.enabled });
  const [showOrbits, setShowOrbits] = useState<boolean>(DEFAULT_PRESET.showOrbits);
  const [showIgsoTrack, setShowIgsoTrack] = useState<boolean>(DEFAULT_PRESET.showIgsoTrack);
  const [showSightLines, setShowSightLines] = useState<boolean>(DEFAULT_PRESET.showSightLines);
  const [stationLatDeg, setStationLatDeg] = useState<number>(DEFAULT_PRESET.stationLatDeg);
  const [stationLonDeg, setStationLonDeg] = useState<number>(DEFAULT_PRESET.stationLonDeg);
  const [elevationMaskDeg, setElevationMaskDeg] = useState<number>(DEFAULT_PRESET.elevationMaskDeg);
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(DEFAULT_PRESET.speedMultiplier);
  const [playing, setPlaying] = useState<boolean>(() => !prefersReducedMotion);
  const [simTimeSec, setSimTimeSec] = useState<number>(0);
  const [webglFailed, setWebglFailed] = useState<boolean>(() => !detectWebGLSupport());
  const [cameraGoal, setCameraGoal] = useState<Lab03Preset['cameraPreset']>(DEFAULT_PRESET.cameraPreset);

  // 当系统开启 prefers-reduced-motion 时默认暂停
  useEffect(() => {
    if (prefersReducedMotion) {
      setPlaying(false);
    }
  }, [prefersReducedMotion]);

  const containerRef = useRef<HTMLDivElement>(null);
  const isVisibleRef = useRef<boolean>(true);
  const simTimeRef = useRef<number>(0);

  // 最新参数引用（供 RAF 渲染循环零重建读取）
  const paramsRef = useRef({
    enabled,
    showOrbits,
    showIgsoTrack,
    showSightLines,
    stationLatDeg,
    stationLonDeg,
    elevationMaskDeg,
    speedMultiplier,
    playing,
  });
  paramsRef.current = {
    enabled,
    showOrbits,
    showIgsoTrack,
    showSightLines,
    stationLatDeg,
    stationLonDeg,
    elevationMaskDeg,
    speedMultiplier,
    playing,
  };

  const applyPreset = useCallback(
    (preset: Lab03Preset) => {
      setActivePresetId(preset.id);
      setEnabled({ ...preset.enabled });
      setShowOrbits(preset.showOrbits);
      setShowIgsoTrack(preset.showIgsoTrack);
      setShowSightLines(preset.showSightLines);
      setStationLatDeg(preset.stationLatDeg);
      setStationLonDeg(preset.stationLonDeg);
      setElevationMaskDeg(preset.elevationMaskDeg);
      setSpeedMultiplier(preset.speedMultiplier);
      setCameraGoal(preset.cameraPreset);
      if (prefersReducedMotion) setPlaying(false);
    },
    [prefersReducedMotion],
  );

  const handleSelectPreset = useCallback(
    (id: string) => {
      const found = LAB03_PRESETS.find((p) => p.id === id);
      if (found) applyPreset(found);
    },
    [applyPreset],
  );

  const handleReset = useCallback(() => {
    simTimeRef.current = 0;
    setSimTimeSec(0);
    applyPreset(DEFAULT_PRESET);
  }, [applyPreset]);

  // 实时遥测（约 4Hz 更新 React 状态，避免高频 React 重渲染拖慢 WebGL）
  const station = useMemo(
    () => ({ name: '当前测站', latDeg: stationLatDeg, lonDeg: stationLonDeg }),
    [stationLatDeg, stationLonDeg],
  );

  const visibilityReport = useMemo(() => {
    const states = propagateConstellation(NOMINAL_SATELLITES, simTimeSec, enabled);
    return computeStationVisibility(states, station, elevationMaskDeg);
  }, [simTimeSec, enabled, station, elevationMaskDeg]);

  // 相机目标位置更新引用
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);

  useEffect(() => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    if (cameraGoal === 'asia') {
      const target = ecefToThree(geodeticToEcef(28, 115, EARTH_RADIUS_M * 11.2), new THREE.Vector3());
      cam.position.copy(target);
    } else if (cameraGoal === 'arctic') {
      const target = ecefToThree(geodeticToEcef(72, 20, EARTH_RADIUS_M * 10.5), new THREE.Vector3());
      cam.position.copy(target);
    } else if (cameraGoal === 'equatorial') {
      cam.position.set(0, 1.4, 15.2);
    } else {
      cam.position.set(-7.5, 5.5, 9.5);
    }
    ctrl.target.set(0, 0, 0);
    ctrl.update();
  }, [cameraGoal]);

  // Three.js 主场景初始化与视口可见性感知 RAF 调度
  useEffect(() => {
    if (webglFailed) return;
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      setWebglFailed(true);
      return;
    }

    const initW = Math.max(300, container.clientWidth);
    const initH = Math.max(360, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initW, initH);
    renderer.setClearColor(0x050914, 1);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, initW / initH, 0.1, 100);
    const initCamPos = ecefToThree(geodeticToEcef(28, 115, EARTH_RADIUS_M * 11.2), new THREE.Vector3());
    camera.position.copy(initCamPos);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.6;
    controls.maxDistance = 24;
    controlsRef.current = controls;

    // 双侧柔和测控光照（确保亚太与欧美两侧陆地海岸线均清晰可见）
    scene.add(new THREE.AmbientLight(0xe0f2fe, 1.15));
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
    dirLight.position.set(12, 8, 10);
    scene.add(dirLight);
    const fillLight = new THREE.DirectionalLight(0xbae6fd, 0.65);
    fillLight.position.set(-12, 7, -10);
    scene.add(fillLight);

    // 1. 离线纹理地球 + 大气光晕
    const earthTex = createOfflineEarthTexture();
    const earthGeo = new THREE.SphereGeometry(1, 64, 48);
    const earthMat = new THREE.MeshPhongMaterial({
      map: earthTex,
      specular: new THREE.Color(0x1e3a5f),
      shininess: 14,
    });
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    scene.add(earthMesh);

    const haloGeo = new THREE.SphereGeometry(1.035, 48, 32);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.1,
      side: THREE.BackSide,
    });
    scene.add(new THREE.Mesh(haloGeo, haloMat));

    // 地轴线
    const axisGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -1.35, 0),
      new THREE.Vector3(0, 1.35, 0),
    ]);
    scene.add(new THREE.Line(axisGeo, new THREE.LineBasicMaterial({ color: 0x334155 })));

    // 2. 预构建 102 颗卫星网格与代表性轨道环（按星座分组便于零分配切换可见性）
    const satGeo = new THREE.SphereGeometry(0.085, 12, 10);
    const geoSatGeo = new THREE.OctahedronGeometry(0.14);
    const satMeshes: Array<{ mesh: THREE.Mesh; specIdx: number; constellation: ConstellationId }> = [];

    const satMatByConst: Record<ConstellationId, THREE.MeshBasicMaterial> = {
      GPS: new THREE.MeshBasicMaterial({ color: CONSTELLATION_META.GPS.color }),
      BDS: new THREE.MeshBasicMaterial({ color: CONSTELLATION_META.BDS.color }),
      GLONASS: new THREE.MeshBasicMaterial({ color: CONSTELLATION_META.GLONASS.color }),
      Galileo: new THREE.MeshBasicMaterial({ color: CONSTELLATION_META.Galileo.color }),
    };

    NOMINAL_SATELLITES.forEach((spec, idx) => {
      const mesh = new THREE.Mesh(
        spec.orbitType === 'GEO' ? geoSatGeo : satGeo,
        satMatByConst[spec.constellation],
      );
      scene.add(mesh);
      satMeshes.push({ mesh, specIdx: idx, constellation: spec.constellation });
    });

    // 3. 轨道环线组（每个独立轨道面绘一条平滑闭合线）
    const orbitGroups: Record<ConstellationId, THREE.Group> = {
      GPS: new THREE.Group(),
      BDS: new THREE.Group(),
      GLONASS: new THREE.Group(),
      Galileo: new THREE.Group(),
    };
    const drawnPlanes = new Set<string>();
    NOMINAL_SATELLITES.forEach((spec) => {
      const planeKey = `${spec.constellation}-${spec.orbitType}-${spec.planeIndex}`;
      if (drawnPlanes.has(planeKey)) return;
      drawnPlanes.add(planeKey);

      const pts: THREE.Vector3[] = [];
      const samples = 96;
      const a = spec.semiMajorAxisM / EARTH_RADIUS_M;
      const inc = (spec.inclinationDeg * Math.PI) / 180;
      const raan = (spec.raanDeg * Math.PI) / 180;
      for (let i = 0; i <= samples; i++) {
        const u = (i / samples) * Math.PI * 2;
        const xEci = a * (Math.cos(raan) * Math.cos(u) - Math.sin(raan) * Math.sin(u) * Math.cos(inc));
        const yEci = a * (Math.sin(raan) * Math.cos(u) + Math.cos(raan) * Math.sin(u) * Math.cos(inc));
        const zEci = a * (Math.sin(u) * Math.sin(inc));
        pts.push(new THREE.Vector3(xEci, zEci, -yEci));
      }
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const lineMat = new THREE.LineBasicMaterial({
        color: CONSTELLATION_META[spec.constellation].color,
        transparent: true,
        opacity: spec.orbitType === 'GEO' ? 0.35 : 0.2,
      });
      orbitGroups[spec.constellation].add(new THREE.Line(lineGeo, lineMat));
    });
    CONSTELLATION_LIST.forEach((c) => scene.add(orbitGroups[c]));

    // 4. BDS-3 IGSO 亚太 8 字形星下点地面轨迹（贴地 r = 1.012）
    const igsoSpec = NOMINAL_SATELLITES.find((s) => s.orbitType === 'IGSO')!;
    const igsoTrackPts = computeGroundTrack(igsoSpec, 180).map(
      (p) => new THREE.Vector3(p.ecefUnit[0] * 1.015, p.ecefUnit[2] * 1.015, -p.ecefUnit[1] * 1.015),
    );
    const igsoTrackGeo = new THREE.BufferGeometry().setFromPoints(igsoTrackPts);
    const igsoTrackMat = new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.92 });
    const igsoTrackLine = new THREE.Line(igsoTrackGeo, igsoTrackMat);
    scene.add(igsoTrackLine);

    // 5. 地面测站信标点 + 预分配可见星视距射线 LineSegments
    const stationMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee }),
    );
    scene.add(stationMesh);

    const maxRays = NOMINAL_SATELLITES.length;
    const rayPositions = new Float32Array(maxRays * 2 * 3);
    const rayGeo = new THREE.BufferGeometry();
    rayGeo.setAttribute('position', new THREE.BufferAttribute(rayPositions, 3));
    rayGeo.setDrawRange(0, 0);
    const rayMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.36,
    });
    const rayLines = new THREE.LineSegments(rayGeo, rayMat);
    scene.add(rayLines);

    // 6. 尺寸自适应
    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(260, container.clientWidth);
      const h = Math.max(320, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    // 7. IntersectionObserver 滚出视口自动挂起 RAF (AC-PERF-01)
    let rafId = 0;
    let lastTs = performance.now();
    let lastReactSync = 0;
    const tmpVec = new THREE.Vector3();
    const stVec = new THREE.Vector3();

    const renderFrame = (now: number) => {
      if (!isVisibleRef.current) {
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(renderFrame);

      const dtSec = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;

      const p = paramsRef.current;
      if (p.playing) {
        simTimeRef.current += dtSec * p.speedMultiplier;
      }
      const t = simTimeRef.current;

      // 轨道环随 ECEF 旋转以匹配卫星实时 ECEF 位置
      const earthRotAngle = -7.2921151467e-5 * t;
      CONSTELLATION_LIST.forEach((c) => {
        orbitGroups[c].visible = p.showOrbits && p.enabled[c];
        orbitGroups[c].rotation.y = earthRotAngle;
      });
      igsoTrackLine.visible = p.showIgsoTrack && p.enabled.BDS;

      // 更新地面测站标记
      const stEcef = geodeticToEcef(p.stationLatDeg, p.stationLonDeg, EARTH_RADIUS_M * 1.015);
      ecefToThree(stEcef, stVec);
      stationMesh.position.copy(stVec);

      // 更新 102 颗卫星位置与测站视距连线
      const states = propagateConstellation(NOMINAL_SATELLITES, t);
      const visReport = computeStationVisibility(
        states.filter((s) => p.enabled[s.spec.constellation]),
        { name: '', latDeg: p.stationLatDeg, lonDeg: p.stationLonDeg },
        p.elevationMaskDeg,
      );

      for (let i = 0; i < satMeshes.length; i++) {
        const entry = satMeshes[i];
        const isOn = p.enabled[entry.constellation];
        entry.mesh.visible = isOn;
        if (isOn) {
          ecefToThree(states[entry.specIdx].ecefM, tmpVec);
          entry.mesh.position.copy(tmpVec);
        }
      }

      if (p.showSightLines) {
        let ptr = 0;
        for (const v of visReport.visibleSatellites) {
          ecefToThree(v.state.ecefM, tmpVec);
          rayPositions[ptr++] = stVec.x;
          rayPositions[ptr++] = stVec.y;
          rayPositions[ptr++] = stVec.z;
          rayPositions[ptr++] = tmpVec.x;
          rayPositions[ptr++] = tmpVec.y;
          rayPositions[ptr++] = tmpVec.z;
        }
        rayGeo.setDrawRange(0, visReport.visibleSatellites.length * 2);
        rayGeo.attributes.position.needsUpdate = true;
        rayLines.visible = true;
      } else {
        rayLines.visible = false;
      }

      controls.update();
      renderer.render(scene, camera);

      // 约 4Hz 节流同步时间状态回 React 遥测读数
      if (now - lastReactSync > 250) {
        lastReactSync = now;
        setSimTimeSec(t);
      }
    };

    const startLoop = () => {
      if (!rafId && isVisibleRef.current) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((e) => e.isIntersecting);
        isVisibleRef.current = visible;
        if (visible) {
          startLoop();
        } else if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      },
      { threshold: 0.02 },
    );
    io.observe(container);
    startLoop();

    return () => {
      io.disconnect();
      ro.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      controls.dispose();
      earthGeo.dispose();
      earthMat.dispose();
      earthTex.dispose();
      haloGeo.dispose();
      haloMat.dispose();
      satGeo.dispose();
      geoSatGeo.dispose();
      Object.values(satMatByConst).forEach((m) => m.dispose());
      igsoTrackGeo.dispose();
      igsoTrackMat.dispose();
      rayGeo.dispose();
      rayMat.dispose();
      renderer.dispose();
      cameraRef.current = null;
      controlsRef.current = null;
    };
  }, [webglFailed]);

  return (
    <LabShell
      labId="LAB 03"
      anchorId="lab-03"
      title="四大全球星座 3D 轨道地球仪（102 颗标称星）"
      subtitle="基于真实开普勒轨道高度与倾角全离线推演 GPS / BDS-3（含 IGSO 8 字轨与 GEO）/ GLONASS / Galileo，支持拖拽旋转与测站可见星实时统计。"
      presets={LAB03_PRESETS}
      activePresetId={activePresetId}
      onSelectPreset={handleSelectPreset}
      onReset={handleReset}
      telemetry={
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-6">
          <TelemetryCard
            label="测站总可见星"
            value={`${visibilityReport.totalVisible} 颗`}
            sub={`截止角 ≥ ${elevationMaskDeg}°`}
            tone="emerald"
          />
          <TelemetryCard
            label="GPS 可见 [G]"
            value={`${visibilityReport.countsByConstellation.GPS} 颗`}
            sub="24 MEO · 55°"
            tone="cyan"
          />
          <TelemetryCard
            label="BDS-3 可见 [C]"
            value={`${visibilityReport.countsByConstellation.BDS} 颗`}
            sub="24M + 3I + 3G"
            tone="amber"
          />
          <TelemetryCard
            label="GLONASS [R]"
            value={`${visibilityReport.countsByConstellation.GLONASS} 颗`}
            sub="24 MEO · 64.8°"
            tone="rose"
          />
          <TelemetryCard
            label="Galileo [E]"
            value={`${visibilityReport.countsByConstellation.Galileo} 颗`}
            sub="24 MEO · 56°"
            tone="emerald"
          />
          <TelemetryCard
            label="多系统 PDOP"
            value={visibilityReport.dop.pdop ? visibilityReport.dop.pdop.toFixed(2) : '—'}
            sub={`仿真时钟 ${formatSimClock(simTimeSec)}`}
          />
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* 左侧 3D 视口（含 WebGL 降级视图） */}
        <div className="lg:col-span-8">
          {webglFailed ? (
            <div className="flex min-h-[380px] flex-col justify-between rounded-xl border border-amber-500/40 bg-[#070D1A] p-6">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-300">
                  <Globe2 className="h-4 w-4" /> WebGL 不可用 — 已切换至 2D 遥测降级模式
                </div>
                <h4 className="mt-3 text-base font-semibold text-slate-100">
                  当前浏览器环境不支持 WebGL 3D 渲染，底层轨道解析引擎仍在离线运行
                </h4>
                <p className="mt-1 text-xs text-slate-400">
                  你仍可通过右侧面板切换测站、截止高度角与四大星座，实时查看可见星数与多系统 PDOP 统计。
                </p>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {CONSTELLATION_LIST.map((c) => (
                  <div key={c} className="rounded-lg border border-slate-800 bg-[#0F172A] p-3">
                    <div className="text-xs font-semibold" style={{ color: CONSTELLATION_META[c].color }}>
                      {CONSTELLATION_META[c].name}
                    </div>
                    <div className="font-mono-num mt-1 text-xl font-bold text-slate-100">
                      {visibilityReport.countsByConstellation[c]} 颗
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-[#050914]">
              <div
                ref={containerRef}
                data-testid="lab-03-webgl-container"
                className="h-[380px] w-full sm:h-[460px]"
              />
              {/* 底部时间控制悬浮条 */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/90 bg-[#080F1E]/95 px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPlaying((p) => !p)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/50 bg-sky-500/15 px-3 py-1 font-medium text-sky-200 hover:bg-sky-500/25"
                  >
                    {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    {playing ? '暂停轨道' : '播放轨道'}
                  </button>
                  <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0F172A] p-0.5">
                    {SPEED_OPTIONS.map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => {
                          setActivePresetId(null);
                          setSpeedMultiplier(sp);
                        }}
                        className={`font-mono-num rounded-md px-2 py-0.5 text-[11px] transition ${
                          speedMultiplier === sp
                            ? 'bg-sky-500/25 text-sky-200'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {sp}×
                      </button>
                    ))}
                  </div>
                </div>
                <span className="text-[11px] text-slate-400">左键拖拽旋转 · 滚轮缩放 · 离开视口自动休眠</span>
              </div>
            </div>
          )}
        </div>

        {/* 右侧控制面板 */}
        <div className="flex flex-col gap-4 lg:col-span-4">
          {/* 星座开关 */}
          <div className="space-y-2 rounded-xl border border-slate-800 bg-[#0B1222] p-3.5">
            <div className="text-xs font-semibold text-slate-200">星座图层开关</div>
            {CONSTELLATION_LIST.map((c) => (
              <ToggleSwitch
                key={c}
                label={CONSTELLATION_META[c].name}
                badgeColor={CONSTELLATION_META[c].color}
                checked={enabled[c]}
                onChange={(val) => {
                  setActivePresetId(null);
                  setEnabled((prev) => ({ ...prev, [c]: val }));
                }}
              />
            ))}
          </div>

          {/* 辅助轨道线开关 */}
          <div className="space-y-2 rounded-xl border border-slate-800 bg-[#0B1222] p-3.5">
            <div className="text-xs font-semibold text-slate-200">几何辅助显示</div>
            <ToggleSwitch label="轨道环线" checked={showOrbits} onChange={setShowOrbits} />
            <ToggleSwitch
              label="BDS-3 IGSO 8 字星下点轨迹"
              badgeColor="#FBBF24"
              checked={showIgsoTrack}
              onChange={setShowIgsoTrack}
            />
            <ToggleSwitch label="测站可见星视距连线" checked={showSightLines} onChange={setShowSightLines} />
          </div>

          {/* 地面测站位置控制 */}
          <div className="space-y-3 rounded-xl border border-slate-800 bg-[#0B1222] p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
              <Radio className="h-3.5 w-3.5 text-sky-400" /> 地面观测站位置
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_STATIONS.map((st) => (
                <button
                  key={st.name}
                  type="button"
                  onClick={() => {
                    setActivePresetId(null);
                    setStationLatDeg(st.latDeg);
                    setStationLonDeg(st.lonDeg);
                  }}
                  className="rounded-md border border-slate-700 bg-[#162033] px-2 py-1 text-[11px] text-slate-300 hover:border-sky-500 hover:text-sky-200"
                >
                  {st.name.split('（')[0]}
                </button>
              ))}
            </div>
            <SliderControl
              label="测站纬度 φ"
              value={stationLatDeg}
              min={-80}
              max={80}
              step={0.5}
              displayValue={`${Math.abs(stationLatDeg).toFixed(1)}°${stationLatDeg >= 0 ? 'N' : 'S'}`}
              onChange={(v) => {
                setActivePresetId(null);
                setStationLatDeg(v);
              }}
            />
            <SliderControl
              label="测站经度 λ"
              value={stationLonDeg}
              min={-180}
              max={180}
              step={0.5}
              displayValue={`${Math.abs(stationLonDeg).toFixed(1)}°${stationLonDeg >= 0 ? 'E' : 'W'}`}
              onChange={(v) => {
                setActivePresetId(null);
                setStationLonDeg(v);
              }}
            />
            <SliderControl
              label="截止高度角掩膜"
              value={elevationMaskDeg}
              min={0}
              max={35}
              step={1}
              displayValue={`${elevationMaskDeg}°`}
              onChange={(v) => {
                setActivePresetId(null);
                setElevationMaskDeg(v);
              }}
            />
          </div>
        </div>
      </div>
    </LabShell>
  );
}
