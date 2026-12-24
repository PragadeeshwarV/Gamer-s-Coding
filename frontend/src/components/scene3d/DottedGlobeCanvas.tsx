import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

interface Props {
  reducedMotion: boolean;
  /** Subtle elastic ripple when switching between Sign In / Register / Forgot / Verify tabs */
  modeKey?: string;
  /** Offset sphere center cleanly into left composition on desktop, centered top on mobile */
  compact?: boolean;
}

const DOT_COUNT = 2200;

/**
 * Generates deterministically distributed points on a unit sphere via the Fibonacci lattice.
 * Returns typed arrays for resting positions, dot sizes, and raspberry-accent flags so the
 * surface reads unmistakably as a three-dimensional rotating globe.
 */
function buildFibonacciSphere(count: number) {
  const rest = new Float32Array(count * 3);
  const pos = new Float32Array(count * 3);
  const vel = new Float32Array(count * 3);
  const accentMix = new Float32Array(count);
  const seedPhase = new Float32Array(count);

  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const y = 1 - 2 * t; // +1 at north pole, -1 at south pole
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;

    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;

    const idx = i * 3;
    rest[idx] = x;
    rest[idx + 1] = y;
    rest[idx + 2] = z;

    pos[idx] = x;
    pos[idx + 1] = y;
    pos[idx + 2] = z;

    // Restrained geographic-like meridional & equatorial bands for subtle visual landmarks
    const latBand = Math.abs(Math.sin(y * 5.2 + Math.cos(theta * 2.0) * 0.6));
    const lonBand = Math.abs(Math.cos(theta * 3.0 - y * 2.4));
    const isAccent = latBand > 0.88 && lonBand > 0.68 ? 1.0 : 0.0;
    accentMix[i] = isAccent;
    seedPhase[i] = (i * 0.6180339887) % 1;
  }

  return { rest, pos, vel, accentMix, seedPhase };
}

/** Static 2D canvas fallback for prefers-reduced-motion or environments without WebGL */
const StaticGlobeFallback: React.FC<{ compact?: boolean }> = ({ compact }) => {
  const dots = React.useMemo(() => {
    const arr: Array<{ cx: number; cy: number; r: number; op: number; accent: boolean }> = [];
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const total = 480;
    const tilt = 0.28;
    const cosT = Math.cos(tilt);
    const sinT = Math.sin(tilt);

    for (let i = 0; i < total; i++) {
      const y0 = 1 - (2 * (i + 0.5)) / total;
      const rad = Math.sqrt(Math.max(0, 1 - y0 * y0));
      const theta = goldenAngle * i;
      const x0 = Math.cos(theta) * rad;
      const z0 = Math.sin(theta) * rad;

      const y = y0 * cosT - z0 * sinT;
      const z = y0 * sinT + z0 * cosT;
      const depth = (z + 1) * 0.5;
      const accent = Math.abs(Math.sin(y0 * 5.0)) > 0.9 && Math.cos(theta * 3.0) > 0.5;
      arr.push({
        cx: 50 + x0 * 41,
        cy: 50 - y * 41,
        r: accent ? 0.55 + depth * 0.45 : 0.35 + depth * 0.45,
        op: 0.1 + depth * 0.65,
        accent,
      });
    }
    return arr;
  }, []);

  return (
    <div
      className={
        compact
          ? 'pointer-events-none relative h-[230px] w-full overflow-hidden rounded-3xl border border-[#E3E0D9]/70 bg-[#F3F2EE]'
          : 'pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#F7F6F3]'
      }
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 100 100"
        className={
          compact
            ? 'mx-auto h-full w-auto opacity-90'
            : 'absolute -left-[8vw] top-[14vh] h-[86vh] w-[86vh] opacity-90'
        }
      >
        {dots.map((d, i) => (
          <circle
            key={i}
            cx={d.cx}
            cy={d.cy}
            r={d.r}
            fill={d.accent ? '#DC415F' : '#4B4B53'}
            fillOpacity={d.op}
          />
        ))}
      </svg>
    </div>
  );
};

export const DottedGlobeCanvas: React.FC<Props> = ({
  reducedMotion,
  modeKey,
  compact = false,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const pulseRef = useRef(0);
  const [webglFailed, setWebglFailed] = useState(false);

  // Trigger a gentle ripple impulse when Auth tab toggles without resetting globe orientation
  useEffect(() => {
    if (!reducedMotion && modeKey) {
      pulseRef.current = 1.0;
    }
  }, [modeKey, reducedMotion]);

  useEffect(() => {
    if (reducedMotion || webglFailed) return;
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const w = host.clientWidth || window.innerWidth;
    const h = host.clientHeight || window.innerHeight;
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 40);
    camera.position.set(0, 0, 8.2);

    const globeGroup = new THREE.Group();
    const applyLayoutOffset = (vw: number, vh: number) => {
      const aspect = vw / Math.max(1, vh);
      if (compact || vw < 1024) {
        globeGroup.position.set(0, 0, 0);
        globeGroup.scale.setScalar(1.48);
      } else {
        // Place globe cleanly inside the middle-lower open left zone so the top headline
        // and bottom pill never collide with moving dots.
        const shiftX = -aspect * 0.96;
        globeGroup.position.set(shiftX, -0.34, 0);
        globeGroup.scale.setScalar(1.68);
      }
    };
    applyLayoutOffset(w, h);
    scene.add(globeGroup);

    const { rest, pos, vel, accentMix, seedPhase } = buildFibonacciSphere(DOT_COUNT);

    const geometry = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(pos, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', posAttr);
    geometry.setAttribute('aRest', new THREE.BufferAttribute(rest, 3));
    geometry.setAttribute('aAccent', new THREE.BufferAttribute(accentMix, 1));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seedPhase, 1));

    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uPointScale: { value: compact ? 0.58 : 1.0 },
        uBaseColor: { value: new THREE.Color('#3F3F46') },
        uMutedColor: { value: new THREE.Color('#8E8E98') },
        uAccentColor: { value: new THREE.Color('#DC415F') },
      },
      vertexShader: `
        attribute vec3 aRest;
        attribute float aAccent;
        attribute float aSeed;
        uniform float uPixelRatio;
        uniform float uPointScale;
        varying float vDepth;
        varying float vAccent;
        varying float vDisp;
        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vec3 viewNormal = normalize(normalMatrix * normalize(position));
          vDepth = clamp(viewNormal.z, -1.0, 1.0);
          vAccent = aAccent;
          vDisp = clamp(length(position - aRest) * 4.5, 0.0, 1.0);
          float basePx = mix(3.0, 4.9, smoothstep(-0.3, 0.9, vDepth));
          basePx += aAccent * 1.1 + vDisp * 1.35 + (aSeed * 0.4);
          gl_PointSize = basePx * uPointScale * uPixelRatio * (6.8 / max(3.0, -mvPos.z));
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uBaseColor;
        uniform vec3 uMutedColor;
        uniform vec3 uAccentColor;
        varying float vDepth;
        varying float vAccent;
        varying float vDisp;
        void main() {
          float dist = length(gl_PointCoord - vec2(0.5));
          float alphaShape = smoothstep(0.5, 0.28, dist);
          if (alphaShape <= 0.01) discard;

          float frontFactor = smoothstep(-0.45, 0.85, vDepth);
          float baseAlpha = mix(0.08, 0.78, frontFactor);
          vec3 neutral = mix(uMutedColor, uBaseColor, frontFactor);
          float accentWeight = clamp(vAccent * 0.85 + vDisp * 0.65, 0.0, 1.0);
          vec3 finalColor = mix(neutral, uAccentColor, accentWeight);
          float finalAlpha = baseAlpha * alphaShape * mix(0.88, 1.0, accentWeight);
          gl_FragColor = vec4(finalColor, finalAlpha);
        }
      `,
    });

    const points = new THREE.Points(geometry, material);
    globeGroup.add(points);

    // Interaction state
    let targetNdcX = 0;
    let targetNdcY = 0;
    let smoothNdcX = 0;
    let smoothNdcY = 0;
    let pointerActive = false;

    const raycaster = new THREE.Raycaster();
    const pointerVec = new THREE.Vector2();
    const hitWorld = new THREE.Vector3();
    const hitLocal = new THREE.Vector3();
    const invMatrix = new THREE.Matrix4();
    const sphereCenterWorld = new THREE.Vector3();
    const camDir = new THREE.Vector3();
    const worldPlane = new THREE.Plane();

    const updatePointer = (clientX: number, clientY: number) => {
      const nw = host.clientWidth || window.innerWidth;
      const nh = host.clientHeight || window.innerHeight;
      targetNdcX = (clientX / Math.max(1, nw)) * 2 - 1;
      targetNdcY = -(clientY / Math.max(1, nh)) * 2 + 1;
      pointerActive = true;
    };

    const onPointerMove = (e: PointerEvent) => updatePointer(e.clientX, e.clientY);
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches[0]) updatePointer(e.touches[0].clientX, e.touches[0].clientY);
    };
    const clearPointer = () => {
      pointerActive = false;
      targetNdcX = 0;
      targetNdcY = 0;
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    document.addEventListener('mouseleave', clearPointer);
    window.addEventListener('blur', clearPointer);
    window.addEventListener('touchend', clearPointer, { passive: true });

    const onResize = () => {
      const nw = host.clientWidth || window.innerWidth;
      const nh = host.clientHeight || window.innerHeight;
      camera.aspect = nw / Math.max(1, nh);
      camera.updateProjectionMatrix();
      renderer?.setSize(nw, nh);
      const pr = Math.min(window.devicePixelRatio || 1, 2);
      renderer?.setPixelRatio(pr);
      material.uniforms.uPixelRatio.value = pr;
      applyLayoutOffset(nw, nh);
    };
    window.addEventListener('resize', onResize);

    let raf = 0;
    let isVisible = true;
    let baseYaw = 0.4;
    let prevTime = performance.now();

    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.01 }
    );
    io.observe(host);

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (document.hidden || !isVisible || !renderer) {
        prevTime = now;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.004, (now - prevTime) / 1000));
      prevTime = now;

      // Calm continuous axial rotation + smooth tilt toward cursor
      baseYaw += dt * 0.068;
      smoothNdcX += (targetNdcX - smoothNdcX) * Math.min(1, dt * 4.5);
      smoothNdcY += (targetNdcY - smoothNdcY) * Math.min(1, dt * 4.5);

      globeGroup.rotation.y = baseYaw + smoothNdcX * 0.34;
      globeGroup.rotation.x = 0.22 - smoothNdcY * 0.26;
      globeGroup.updateMatrixWorld();

      // Gentle radial wave when toggling Login / Registration
      pulseRef.current *= Math.exp(-3.8 * dt);
      const pulse = pulseRef.current;

      // Compute ray interaction point on the front face of the globe in local unit-sphere space
      let hasLocalHit = false;
      if (pointerActive) {
        pointerVec.set(smoothNdcX, smoothNdcY);
        raycaster.setFromCamera(pointerVec, camera);
        globeGroup.getWorldPosition(sphereCenterWorld);
        const worldR = globeGroup.scale.x;

        // Intersect against ray sphere mathematically, or nearest front hemisphere point
        const oc = raycaster.ray.origin.clone().sub(sphereCenterWorld);
        const b = oc.dot(raycaster.ray.direction);
        const c = oc.dot(oc) - worldR * worldR;
        const disc = b * b - c;

        if (disc >= 0) {
          const tHit = -b - Math.sqrt(disc);
          hitWorld.copy(raycaster.ray.origin).addScaledVector(raycaster.ray.direction, Math.max(0, tHit));
          invMatrix.copy(globeGroup.matrixWorld).invert();
          hitLocal.copy(hitWorld).applyMatrix4(invMatrix).normalize();
          hasLocalHit = true;
        } else {
          // Even outside strict silhouette, project cursor cleanly onto equatorial front plane so limb reacts smoothly
          camDir.subVectors(camera.position, sphereCenterWorld).normalize();
          worldPlane.setFromNormalAndCoplanarPoint(camDir, sphereCenterWorld);
          if (raycaster.ray.intersectPlane(worldPlane, hitWorld)) {
            const distCenter = hitWorld.distanceTo(sphereCenterWorld);
            if (distCenter < worldR * 1.45) {
              invMatrix.copy(globeGroup.matrixWorld).invert();
              hitLocal.copy(hitWorld).applyMatrix4(invMatrix).normalize();
              hasLocalHit = true;
            }
          }
        }
      }

      // Elastic spring-damper simulation per spherical vertex
      const stiffness = 28.0;
      const damping = Math.exp(-9.5 * dt);
      const cosRadius = 0.64; // ~50-deg cap around pointer

      for (let i = 0; i < DOT_COUNT; i++) {
        const idx = i * 3;
        const rx = rest[idx];
        const ry = rest[idx + 1];
        const rz = rest[idx + 2];

        let tx = rx;
        let ty = ry;
        let tz = rz;

        if (pulse > 0.01) {
          const band = Math.sin(ry * 4.5 + now * 0.008) * 0.03 * pulse;
          tx += rx * band;
          ty += ry * band;
          tz += rz * band;
        }

        if (hasLocalHit) {
          const dp = rx * hitLocal.x + ry * hitLocal.y + rz * hitLocal.z;
          if (dp > cosRadius) {
            const falloff = (dp - cosRadius) / (1 - cosRadius);
            const smooth = falloff * falloff * (3 - 2 * falloff);
            // Gentle tangential deflection away from exact cursor point + subtle outward relief
            const dx = rx - hitLocal.x;
            const dy = ry - hitLocal.y;
            const dz = rz - hitLocal.z;
            const tangentPush = 0.14 * smooth;
            const radialLift = 0.055 * smooth;
            tx += dx * tangentPush + rx * radialLift;
            ty += dy * tangentPush + ry * radialLift;
            tz += dz * tangentPush + rz * radialLift;
          }
        }

        const curX = pos[idx];
        const curY = pos[idx + 1];
        const curZ = pos[idx + 2];

        const ax = (tx - curX) * stiffness;
        const ay = (ty - curY) * stiffness;
        const az = (tz - curZ) * stiffness;

        vel[idx] = (vel[idx] + ax * dt) * damping;
        vel[idx + 1] = (vel[idx + 1] + ay * dt) * damping;
        vel[idx + 2] = (vel[idx + 2] + az * dt) * damping;

        pos[idx] = curX + vel[idx] * dt;
        pos[idx + 1] = curY + vel[idx + 1] * dt;
        pos[idx + 2] = curZ + vel[idx + 2] * dt;
      }

      posAttr.needsUpdate = true;
      renderer.render(scene, camera);
    };

    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('touchmove', onTouchMove);
      document.removeEventListener('mouseleave', clearPointer);
      window.removeEventListener('blur', clearPointer);
      window.removeEventListener('touchend', clearPointer);
      window.removeEventListener('resize', onResize);
      geometry.dispose();
      material.dispose();
      renderer?.dispose();
    };
  }, [compact, reducedMotion, webglFailed]);

  if (reducedMotion || webglFailed) {
    return <StaticGlobeFallback compact={compact} />;
  }

  return (
    <div
      ref={hostRef}
      data-testid="auth-dotted-globe"
      aria-hidden="true"
      className={
        compact
          ? 'relative h-[230px] w-full overflow-hidden rounded-3xl border border-[#E3E0D9]/70 bg-[#F3F2EE]'
          : 'pointer-events-none fixed inset-0 z-0 overflow-hidden'
      }
    />
  );
};
