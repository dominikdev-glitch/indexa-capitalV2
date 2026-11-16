import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import confetti from 'canvas-confetti';

export type CelebrationIntensity = 'subtle' | 'standard' | 'grand';

interface Hurray3DCanvasProps {
  burstId: number;
  intensity: CelebrationIntensity;
  onComplete: (burstId: number) => void;
}

// Module-level reusable math helpers (Zero GC inside render loop)
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

const COIN_HEX = ['#FACC15', '#FDE047', '#F59E0B', '#E4E4E7'];
const GEM_HEX = ['#4ADE80', '#22C55E', '#86EFAC', '#10B981'];
const RIBBON_HEX = ['#4ADE80', '#FACC15', '#FFFFFF', '#38BDF8', '#E4E4E7'];

function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function fireFallbackConfetti(intensity: CelebrationIntensity): void {
  const palette = ['#4ADE80', '#22C55E', '#FFFFFF', '#FACC15', '#38BDF8'];
  try {
    confetti({
      particleCount: intensity === 'grand' ? 110 : intensity === 'standard' ? 70 : 40,
      spread: intensity === 'grand' ? 95 : 70,
      startVelocity: intensity === 'grand' ? 45 : 34,
      origin: { y: 0.6 },
      colors: palette,
      disableForReducedMotion: true,
    });
  } catch {
    // Ignore in headless environments
  }
}

interface ParticleArrays {
  count: number;
  px: Float32Array;
  py: Float32Array;
  pz: Float32Array;
  vx: Float32Array;
  vy: Float32Array;
  vz: Float32Array;
  rx: Float32Array;
  ry: Float32Array;
  rz: Float32Array;
  vrx: Float32Array;
  vry: Float32Array;
  vrz: Float32Array;
  scale: Float32Array;
  phase: Float32Array;
}

function createParticleArrays(
  count: number,
  intensity: CelebrationIntensity,
  spreadMode: 'coin' | 'gem' | 'ribbon',
  aspect: number
): ParticleArrays {
  const px = new Float32Array(count);
  const py = new Float32Array(count);
  const pz = new Float32Array(count);
  const vx = new Float32Array(count);
  const vy = new Float32Array(count);
  const vz = new Float32Array(count);
  const rx = new Float32Array(count);
  const ry = new Float32Array(count);
  const rz = new Float32Array(count);
  const vrx = new Float32Array(count);
  const vry = new Float32Array(count);
  const vrz = new Float32Array(count);
  const scale = new Float32Array(count);
  const phase = new Float32Array(count);

  const horizontalScale = Math.max(0.75, Math.min(1.45, aspect));

  for (let i = 0; i < count; i++) {
    // Grand mode launches from twin side cannons + center burst; standard/subtle from center-lower fountain
    let originX = 0;
    let originY = -0.5;
    let originZ = 0.2;
    let baseSpeedX = 0;
    let baseSpeedY = 0;

    if (intensity === 'grand' && i % 3 !== 0) {
      const fromLeft = i % 2 === 0;
      originX = (fromLeft ? -2.6 : 2.6) * horizontalScale;
      originY = -2.2;
      originZ = (Math.random() - 0.5) * 1.8;
      baseSpeedX = (fromLeft ? 1 : -1) * (1.8 + Math.random() * 3.4) * horizontalScale;
      baseSpeedY = 6.2 + Math.random() * 4.4;
    } else {
      const angle = Math.random() * Math.PI * 2;
      const radial = (0.35 + Math.random() * 0.9) * horizontalScale;
      originX = Math.cos(angle) * 0.35;
      originY = intensity === 'subtle' ? -1.4 : 0.2;
      originZ = Math.sin(angle) * 0.35;
      baseSpeedX = Math.cos(angle) * (1.4 + Math.random() * 3.8) * radial;
      baseSpeedY = (intensity === 'subtle' ? 4.8 : 4.2) + Math.random() * 4.6;
    }

    px[i] = originX;
    py[i] = originY;
    pz[i] = originZ;

    vx[i] = baseSpeedX;
    vy[i] = baseSpeedY;
    vz[i] = (Math.random() - 0.5) * (spreadMode === 'ribbon' ? 4.2 : 3.6);

    rx[i] = Math.random() * Math.PI * 2;
    ry[i] = Math.random() * Math.PI * 2;
    rz[i] = Math.random() * Math.PI * 2;

    const spinMul = spreadMode === 'ribbon' ? 8.5 : 6.2;
    vrx[i] = (Math.random() - 0.5) * spinMul;
    vry[i] = (Math.random() - 0.5) * spinMul;
    vrz[i] = (Math.random() - 0.5) * spinMul;

    scale[i] = 0.72 + Math.random() * 0.65;
    phase[i] = Math.random() * Math.PI * 2;
  }

  return { count, px, py, pz, vx, vy, vz, rx, ry, rz, vrx, vry, vrz, scale, phase };
}

function stepParticles(
  arr: ParticleArrays,
  mesh: THREE.InstancedMesh,
  dt: number,
  elapsed: number,
  gravity: number,
  drag: number,
  fadeScale: number,
  flutter: boolean
): void {
  const dampFactor = Math.exp(-drag * dt);
  for (let i = 0; i < arr.count; i++) {
    arr.vx[i] *= dampFactor;
    arr.vz[i] *= dampFactor;
    arr.vy[i] = (arr.vy[i] - gravity * dt) * (flutter ? Math.exp(-0.9 * dt) : 1);

    arr.px[i] += arr.vx[i] * dt;
    arr.py[i] += arr.vy[i] * dt;
    arr.pz[i] += arr.vz[i] * dt;

    if (flutter) {
      arr.px[i] += Math.sin(elapsed * 5.2 + arr.phase[i]) * 0.65 * dt;
    }

    arr.rx[i] += arr.vrx[i] * dt;
    arr.ry[i] += arr.vry[i] * dt;
    arr.rz[i] += arr.vrz[i] * dt;

    const s = arr.scale[i] * fadeScale;
    _dummy.position.set(arr.px[i], arr.py[i], arr.pz[i]);
    _dummy.rotation.set(arr.rx[i], arr.ry[i], arr.rz[i]);
    _dummy.scale.setScalar(s);
    _dummy.updateMatrix();
    mesh.setMatrixAt(i, _dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
}

export const Hurray3DCanvas: React.FC<Hurray3DCanvasProps> = ({
  burstId,
  intensity,
  onComplete,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const container = mountRef.current;
    if (!container || burstId === 0) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      const t = window.setTimeout(() => onCompleteRef.current(burstId), 400);
      return () => window.clearTimeout(t);
    }

    let width = container.clientWidth || window.innerWidth;
    let height = container.clientHeight || window.innerHeight;
    let disposed = false;
    let frameId = 0;

    const isSoftwareGl = detectSoftwareWebGL();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      fireFallbackConfetti(intensity);
      const t = window.setTimeout(() => onCompleteRef.current(burstId), 1500);
      return () => window.clearTimeout(t);
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(48, width / Math.max(1, height), 0.1, 60);
    camera.position.set(0, 0.3, 8.2);
    camera.lookAt(0, 0.15, 0);

    // Studio Environment Reflection for authentic metallic gold, platinum, and crystal highlights
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // 3-Point Warm/Cool Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x0e1f14, 1.15);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1d0, 2.3);
    keyLight.position.set(4.5, 6.5, 6);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x4ade80, 1.9);
    rimLight.position.set(-5, -2.5, -4);
    scene.add(rimLight);

    const disposables: { dispose: () => void }[] = [envTarget.texture, envTarget];

    // HERO COMPOSITE 3D INDEXA MEDALLION (6-part THREE.Group for standard & grand intensities)
    const showMedallion = intensity !== 'subtle';
    const medallionGroup = new THREE.Group();
    medallionGroup.position.set(0, 0.45, 0);
    medallionGroup.scale.setScalar(0.001);

    let outerOrbitRing: THREE.Mesh | null = null;
    let innerOrbitRing: THREE.Mesh | null = null;
    let shockwaveRing: THREE.Mesh | null = null;
    let shockwaveMat: THREE.MeshBasicMaterial | null = null;

    if (showMedallion) {
      // 1. Outer Brushed Gold Bezel
      const bezelGeo = new THREE.TorusGeometry(0.95, 0.11, 20, 64);
      const goldMat = new THREE.MeshPhysicalMaterial({
        color: 0xfacc15,
        metalness: 0.96,
        roughness: 0.16,
        clearcoat: 0.85,
        clearcoatRoughness: 0.12,
        anisotropy: 0.8,
      });
      const bezelMesh = new THREE.Mesh(bezelGeo, goldMat);
      medallionGroup.add(bezelMesh);

      // 2. Obsidian Titanium Core Disc
      const coreGeo = new THREE.CylinderGeometry(0.86, 0.86, 0.14, 48);
      coreGeo.rotateX(Math.PI / 2);
      const titaniumMat = new THREE.MeshPhysicalMaterial({
        color: 0x14171c,
        metalness: 0.85,
        roughness: 0.42,
        clearcoat: 0.3,
      });
      const coreMesh = new THREE.Mesh(coreGeo, titaniumMat);
      medallionGroup.add(coreMesh);

      // 3. Platinum Inner Chapter Ring
      const innerBezelGeo = new THREE.TorusGeometry(0.68, 0.032, 14, 48);
      const platinumMat = new THREE.MeshPhysicalMaterial({
        color: 0xf4f4f5,
        metalness: 0.98,
        roughness: 0.12,
        clearcoat: 1.0,
      });
      const innerBezelMesh = new THREE.Mesh(innerBezelGeo, platinumMat);
      innerBezelMesh.position.z = 0.075;
      medallionGroup.add(innerBezelMesh);

      const backInnerBezel = new THREE.Mesh(innerBezelGeo, platinumMat);
      backInnerBezel.position.z = -0.075;
      medallionGroup.add(backInnerBezel);

      // 4. Faceted Emerald Prism Emblem (Front & Back)
      const prismGeo = new THREE.OctahedronGeometry(0.36, 0);
      prismGeo.scale(0.88, 1.18, 0.48);
      const emeraldMat = new THREE.MeshPhysicalMaterial({
        color: 0x22c55e,
        emissive: 0x15803d,
        emissiveIntensity: 0.35,
        metalness: 0.2,
        roughness: 0.08,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        ior: 1.65,
      });
      const frontPrism = new THREE.Mesh(prismGeo, emeraldMat);
      frontPrism.position.z = 0.11;
      medallionGroup.add(frontPrism);

      const backPrism = new THREE.Mesh(prismGeo, emeraldMat);
      backPrism.position.z = -0.11;
      medallionGroup.add(backPrism);

      // 5. Outer Tilted Gyroscopic Gold Ring
      const orbitAGeo = new THREE.TorusGeometry(1.36, 0.022, 12, 72);
      outerOrbitRing = new THREE.Mesh(orbitAGeo, goldMat);
      outerOrbitRing.rotation.set(Math.PI * 0.32, Math.PI * 0.14, 0);
      medallionGroup.add(outerOrbitRing);

      // 6. Counter-Tilted Platinum Gyroscopic Ring
      const orbitBGeo = new THREE.TorusGeometry(1.22, 0.018, 12, 72);
      innerOrbitRing = new THREE.Mesh(orbitBGeo, platinumMat);
      innerOrbitRing.rotation.set(-Math.PI * 0.28, -Math.PI * 0.18, 0);
      medallionGroup.add(innerOrbitRing);

      scene.add(medallionGroup);
      disposables.push(
        bezelGeo,
        goldMat,
        coreGeo,
        titaniumMat,
        innerBezelGeo,
        platinumMat,
        prismGeo,
        emeraldMat,
        orbitAGeo,
        orbitBGeo
      );
    }

    // Expanding 3D Shockwave Halo on Grand bursts
    if (intensity === 'grand') {
      const shockGeo = new THREE.RingGeometry(0.88, 1.04, 64);
      shockwaveMat = new THREE.MeshBasicMaterial({
        color: 0x4ade80,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      shockwaveRing = new THREE.Mesh(shockGeo, shockwaveMat);
      shockwaveRing.position.set(0, 0.45, -0.2);
      scene.add(shockwaveRing);
      disposables.push(shockGeo, shockwaveMat);
    }

    // 3 INSTANCED 3D PARTICLE BURSTS (Coins, Faceted Gems, Metallic Ribbons)
    const coinCount = intensity === 'grand' ? 84 : intensity === 'standard' ? 48 : 24;
    const gemCount = intensity === 'grand' ? 66 : intensity === 'standard' ? 36 : 16;
    const ribbonCount = intensity === 'grand' ? 110 : intensity === 'standard' ? 60 : 32;

    const coinGeo = new THREE.CylinderGeometry(0.115, 0.115, 0.028, 18);
    const coinMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.95,
      roughness: 0.18,
      clearcoat: 0.65,
    });
    const coinMesh = new THREE.InstancedMesh(coinGeo, coinMat, coinCount);
    coinMesh.frustumCulled = false;

    const gemGeo = new THREE.OctahedronGeometry(0.088, 0);
    const gemMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.25,
      roughness: 0.12,
      clearcoat: 1.0,
      emissive: 0x0d331d,
      emissiveIntensity: 0.3,
    });
    const gemMesh = new THREE.InstancedMesh(gemGeo, gemMat, gemCount);
    gemMesh.frustumCulled = false;

    const ribbonGeo = new THREE.PlaneGeometry(0.17, 0.075, 1, 1);
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.55,
      roughness: 0.3,
      side: THREE.DoubleSide,
    });
    const ribbonMesh = new THREE.InstancedMesh(ribbonGeo, ribbonMat, ribbonCount);
    ribbonMesh.frustumCulled = false;

    for (let i = 0; i < coinCount; i++) {
      coinMesh.setColorAt(i, _color.set(COIN_HEX[i % COIN_HEX.length]));
    }
    if (coinMesh.instanceColor) coinMesh.instanceColor.needsUpdate = true;

    for (let i = 0; i < gemCount; i++) {
      gemMesh.setColorAt(i, _color.set(GEM_HEX[i % GEM_HEX.length]));
    }
    if (gemMesh.instanceColor) gemMesh.instanceColor.needsUpdate = true;

    for (let i = 0; i < ribbonCount; i++) {
      ribbonMesh.setColorAt(i, _color.set(RIBBON_HEX[i % RIBBON_HEX.length]));
    }
    if (ribbonMesh.instanceColor) ribbonMesh.instanceColor.needsUpdate = true;

    scene.add(coinMesh, gemMesh, ribbonMesh);
    disposables.push(coinGeo, coinMat, gemGeo, gemMat, ribbonGeo, ribbonMat);

    const aspect = width / Math.max(1, height);
    const coinArrays = createParticleArrays(coinCount, intensity, 'coin', aspect);
    const gemArrays = createParticleArrays(gemCount, intensity, 'gem', aspect);
    const ribbonArrays = createParticleArrays(ribbonCount, intensity, 'ribbon', aspect);

    const onResize = () => {
      if (!container || disposed) return;
      width = container.clientWidth || window.innerWidth;
      height = container.clientHeight || window.innerHeight;
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
    };
    window.addEventListener('resize', onResize, { passive: true });

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const totalDuration = intensity === 'grand' ? 3.9 : intensity === 'standard' ? 3.2 : 2.35;
    const fadeWindowStart = totalDuration - 0.65;
    const clock = new THREE.Clock();
    let elapsed = 0;
    let medallionScale = 0.001;
    let medallionRotY = -Math.PI * 2.4;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      elapsed += dt;

      const fadeProgress =
        elapsed > fadeWindowStart
          ? Math.max(0.001, 1 - (elapsed - fadeWindowStart) / (totalDuration - fadeWindowStart))
          : 1;

      // Animate Hero Composite Medallion with damped spring motion
      if (showMedallion) {
        const isDesktop = width >= 640;
        const targetMaxScale = (intensity === 'grand' ? 1.0 : 0.78) * (isDesktop ? 1 : 0.74);
        const targetScale = elapsed > fadeWindowStart ? 0.001 : targetMaxScale;

        medallionScale = THREE.MathUtils.damp(medallionScale, targetScale, elapsed > fadeWindowStart ? 7 : 9, dt);
        medallionRotY = THREE.MathUtils.damp(medallionRotY, elapsed * 1.15, 4.8, dt);

        medallionGroup.scale.setScalar(medallionScale);
        medallionGroup.rotation.y = medallionRotY;
        medallionGroup.rotation.x = Math.sin(elapsed * 2.1) * 0.14;
        medallionGroup.position.y = (isDesktop ? 0.55 : 0.42) + Math.sin(elapsed * 2.8) * 0.06;

        if (outerOrbitRing) {
          outerOrbitRing.rotation.z += dt * 1.8;
          outerOrbitRing.rotation.x += dt * 0.7;
        }
        if (innerOrbitRing) {
          innerOrbitRing.rotation.z -= dt * 2.1;
          innerOrbitRing.rotation.y += dt * 0.85;
        }
      }

      if (shockwaveRing && shockwaveMat) {
        const tShock = Math.min(1, elapsed / 0.95);
        const eased = 1 - Math.pow(1 - tShock, 3);
        shockwaveRing.scale.setScalar(1 + eased * 4.8);
        shockwaveMat.opacity = Math.max(0, (1 - tShock) * 0.75);
        shockwaveRing.visible = tShock < 1;
      }

      stepParticles(coinArrays, coinMesh, dt, elapsed, 7.6, 0.55, fadeProgress, false);
      stepParticles(gemArrays, gemMesh, dt, elapsed, 6.8, 0.5, fadeProgress, false);
      stepParticles(ribbonArrays, ribbonMesh, dt, elapsed, 4.9, 1.15, fadeProgress, true);

      renderer.render(scene, camera);

      if (elapsed >= totalDuration) {
        onCompleteRef.current(burstId);
        return;
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('resize', onResize);

      scene.remove(coinMesh, gemMesh, ribbonMesh);
      if (showMedallion) scene.remove(medallionGroup);
      if (shockwaveRing) scene.remove(shockwaveRing);

      disposables.forEach((d) => {
        try {
          d.dispose();
        } catch {
          // Ignore disposal edge cases
        }
      });

      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [burstId, intensity]);

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="fixed inset-0 z-[115] pointer-events-none select-none overflow-hidden"
    />
  );
};
