import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { Camera, Pause, Play, RefreshCw, RotateCcw } from "lucide-react";
import type { Science3DNode, Science3DSpec } from "../types";

interface Science3DViewerProps {
  spec: Science3DSpec;
  onRegenerate?: () => void;
  isRegenerating?: boolean;
}

// Reusable scratch math objects outside the animation loop (zero per-frame GC)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _proj = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function safeVec3(arr: unknown, fallback: [number, number, number]): [number, number, number] {
  if (Array.isArray(arr) && arr.length >= 3) {
    const x = Number(arr[0]);
    const y = Number(arr[1]);
    const z = Number(arr[2]);
    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
      return [x, y, z];
    }
  }
  return fallback;
}

interface AnimatedEntry {
  object: THREE.Object3D;
  node: Science3DNode;
  basePos: THREE.Vector3;
  basePhase: number;
  waveLine?: THREE.Line;
  waveAmplitude?: number;
  wavePoints?: Float32Array;
}

interface LabelEntry {
  id: string;
  text: string;
  color: string;
  object: THREE.Object3D;
}

function buildWaveMesh(node: Science3DNode): {
  group: THREE.Group;
  line: THREE.Line;
  positions: Float32Array;
  amplitude: number;
} {
  const group = new THREE.Group();
  const count = 80;
  const positions = new Float32Array(count * 3);
  const amp = Math.max(0.25, Math.min(1.6, Number(node.radius) || 0.85));

  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const x = (t - 0.5) * 6.4;
    const y = Math.sin(t * Math.PI * 4) * amp;
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = 0;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.LineBasicMaterial({ color: new THREE.Color(node.color || "#38BDF8") });
  const line = new THREE.Line(geo, mat);
  group.add(line);

  // Subtle baseline axis along the wave
  const axisGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-3.3, 0, 0),
    new THREE.Vector3(3.3, 0, 0),
  ]);
  const axisMat = new THREE.LineBasicMaterial({
    color: 0x334155,
    transparent: true,
    opacity: 0.65,
  });
  group.add(new THREE.Line(axisGeo, axisMat));

  return { group, line, positions, amplitude: amp };
}

function buildNodeObject(node: Science3DNode): {
  object: THREE.Object3D;
  waveLine?: THREE.Line;
  wavePoints?: Float32Array;
  waveAmplitude?: number;
} {
  const pos = safeVec3(node.position, [0, 0, 0]);
  const rot = safeVec3(node.rotation, [0, 0, 0]);
  const scl = safeVec3(node.scale, [1, 1, 1]);
  const color = new THREE.Color(node.color || "#38BDF8");
  const metalness = typeof node.metalness === "number" ? THREE.MathUtils.clamp(node.metalness, 0, 1) : 0.28;
  const roughness = typeof node.roughness === "number" ? THREE.MathUtils.clamp(node.roughness, 0.08, 1) : 0.35;

  const mat = new THREE.MeshStandardMaterial({
    color,
    metalness,
    roughness,
  });

  if (node.kind === "wave") {
    const { group, line, positions, amplitude } = buildWaveMesh(node);
    group.position.set(pos[0], pos[1], pos[2]);
    group.rotation.set(rot[0], rot[1], rot[2]);
    mat.dispose();
    return { object: group, waveLine: line, wavePoints: positions, waveAmplitude: amplitude };
  }

  if (node.kind === "orbit_ring") {
    const r = Math.max(0.4, Math.min(4.5, Number(node.radius) || 2.0));
    const geo = new THREE.TorusGeometry(r, 0.028, 14, 72);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.rotation.set(rot[0] || Math.PI / 2, rot[1], rot[2]);
    return { object: mesh };
  }

  if (node.kind === "cylinder" || node.kind === "arrow") {
    const target = safeVec3(node.target, [pos[0], pos[1] + 1.4, pos[2]]);
    _vecA.set(pos[0], pos[1], pos[2]);
    _vecB.set(target[0], target[1], target[2]);
    _dir.subVectors(_vecB, _vecA);
    const len = Math.max(0.15, _dir.length());
    const radius = Math.max(0.03, Math.min(0.35, Number(node.radius) || 0.07));

    const group = new THREE.Group();
    if (node.kind === "arrow") {
      const headLen = Math.min(0.36, len * 0.32);
      const shaftLen = Math.max(0.05, len - headLen);
      const shaftGeo = new THREE.CylinderGeometry(radius * 0.7, radius * 0.7, shaftLen, 16);
      const shaft = new THREE.Mesh(shaftGeo, mat);
      shaft.position.y = shaftLen / 2;
      group.add(shaft);

      const headMat = new THREE.MeshStandardMaterial({
        color,
        metalness: Math.min(1, metalness + 0.2),
        roughness: Math.max(0.1, roughness - 0.15),
      });
      const headGeo = new THREE.ConeGeometry(radius * 2.1, headLen, 18);
      const head = new THREE.Mesh(headGeo, headMat);
      head.position.y = shaftLen + headLen / 2;
      group.add(head);
    } else {
      const cylGeo = new THREE.CylinderGeometry(radius, radius, len, 18);
      const cyl = new THREE.Mesh(cylGeo, mat);
      cyl.position.y = len / 2;
      group.add(cyl);
    }

    group.position.copy(_vecA);
    _dir.normalize();
    _quat.setFromUnitVectors(_up, _dir);
    group.quaternion.copy(_quat);
    return { object: group };
  }

  let geo: THREE.BufferGeometry;
  if (node.kind === "box") {
    geo = new THREE.BoxGeometry(1, 1, 1);
  } else if (node.kind === "torus") {
    const r = Math.max(0.3, Math.min(3.5, Number(node.radius) || 1.0));
    geo = new THREE.TorusGeometry(r, r * 0.22, 18, 48);
  } else if (node.kind === "cone") {
    const r = Math.max(0.15, Math.min(2.0, Number(node.radius) || 0.45));
    geo = new THREE.ConeGeometry(r, r * 2.2, 24);
  } else {
    const r = Math.max(0.1, Math.min(2.0, Number(node.radius) || 0.42));
    geo = new THREE.SphereGeometry(r, 28, 28);
  }

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.scale.set(scl[0], scl[1], scl[2]);
  return { object: mesh };
}

export function Science3DViewer({
  spec,
  onRegenerate,
  isRegenerating = false,
}: Science3DViewerProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const playingRef = useRef(true);
  const resetTriggerRef = useRef<(() => void) | null>(null);
  const snapshotRef = useRef<(() => void) | null>(null);

  const [isPlaying, setIsPlaying] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [labelsData, setLabelsData] = useState<Array<{ id: string; text: string; color: string }>>(
    []
  );

  useEffect(() => {
    playingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(320, container.clientWidth);
    const height = Math.max(280, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x090d14);
    scene.fog = new THREE.FogExp2(0x090d14, 0.042);

    const camPos = safeVec3(spec.cameraPosition, [5.6, 3.8, 6.2]);
    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 100);
    camera.position.set(camPos[0], camPos[1], camPos[2]);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: "high-performance",
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    // Mandatory studio environment reflection map
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Warm Key + Cool Hemisphere Fill + Rim Light
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4e6, 2.0);
    keyLight.position.set(6, 9, 6);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -6;
      keyLight.shadow.camera.right = 6;
      keyLight.shadow.camera.top = 6;
      keyLight.shadow.camera.bottom = -6;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.85);
    rimLight.position.set(-6, 4, -5);
    scene.add(rimLight);

    // Subtle grounded spatial grid below the model
    const grid = new THREE.GridHelper(12, 16, 0x334155, 0x1e293b);
    grid.position.y = -2.6;
    const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material];
    gridMats.forEach((m) => {
      m.transparent = true;
      m.opacity = 0.45;
    });
    scene.add(grid);

    // Build scientific subject group from declarative spec
    const subjectGroup = new THREE.Group();
    scene.add(subjectGroup);

    const animatedEntries: AnimatedEntry[] = [];
    const labelEntries: LabelEntry[] = [];

    spec.nodes.forEach((node, idx) => {
      const built = buildNodeObject(node);
      subjectGroup.add(built.object);

      animatedEntries.push({
        object: built.object,
        node,
        basePos: built.object.position.clone(),
        basePhase: idx * 1.15,
        waveLine: built.waveLine,
        wavePoints: built.wavePoints,
        waveAmplitude: built.waveAmplitude,
      });

      if (node.label && node.label.trim()) {
        labelEntries.push({
          id: `${node.id}_${idx}`,
          text: node.label.trim(),
          color: node.color || "#E2E8F0",
          object: built.object,
        });
      }
    });

    setLabelsData(labelEntries.map((l) => ({ id: l.id, text: l.text, color: l.color })));

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.2;
    controls.maxDistance = 18;
    controls.target.set(0, 0, 0);
    controls.update();

    resetTriggerRef.current = () => {
      camera.position.set(camPos[0], camPos[1], camPos[2]);
      controls.target.set(0, 0, 0);
      controls.update();
    };

    snapshotRef.current = () => {
      renderer.render(scene, camera);
      const dataUrl = renderer.domElement.toDataURL("image/png");
      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = `${(spec.title || "manimstudio-3d").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const handleResize = () => {
      if (!container) return;
      const w = Math.max(320, container.clientWidth);
      const h = Math.max(280, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    let disposed = false;
    let frameId = 0;
    let elapsed = 0;
    let lastNow = performance.now();

    function updateProjectedLabels() {
      const w = container?.clientWidth || width;
      const h = container?.clientHeight || height;
      for (const entry of labelEntries) {
        const el = labelRefs.current[entry.id];
        if (!el) continue;
        entry.object.getWorldPosition(_proj);
        _proj.project(camera);
        if (_proj.z > 1) {
          el.style.opacity = "0";
          continue;
        }
        const x = ((_proj.x + 1) / 2) * w;
        const y = ((-_proj.y + 1) / 2) * h;
        el.style.opacity = "1";
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${(y - 18).toFixed(1)}px, 0) translate(-50%, -100%)`;
      }
    }

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== "function") {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const delta = Math.min(0.1, (now - lastNow) / 1000);
      lastNow = now;

      if (playingRef.current) {
        elapsed += delta;
        subjectGroup.rotation.y += delta * 0.14;

        for (const item of animatedEntries) {
          const anim = item.node.animation ?? "none";
          if (anim === "spin") {
            item.object.rotation.y += delta * 1.1;
          } else if (anim === "bob") {
            item.object.position.y = item.basePos.y + Math.sin(elapsed * 2.2 + item.basePhase) * 0.22;
          } else if (anim === "orbit") {
            const radius = item.node.orbitRadius ?? Math.max(1.2, item.basePos.length());
            const speed = item.node.orbitSpeed ?? 1.25;
            const tilt = item.node.orbitTilt ?? 0;
            const angle = elapsed * speed + item.basePhase;
            const x = Math.cos(angle) * radius;
            const z = Math.sin(angle) * radius;
            const y = Math.sin(angle) * radius * Math.sin(tilt);
            item.object.position.set(x, y, z * Math.cos(tilt));
          } else if (anim === "wave_travel" && item.waveLine && item.wavePoints) {
            const amp = item.waveAmplitude ?? 0.85;
            const count = item.wavePoints.length / 3;
            for (let i = 0; i < count; i++) {
              const t = i / (count - 1);
              item.wavePoints[i * 3 + 1] = Math.sin(t * Math.PI * 4 - elapsed * 3.5) * amp;
            }
            const attr = item.waveLine.geometry.getAttribute("position") as THREE.BufferAttribute;
            attr.needsUpdate = true;
          }
        }
      }

      controls.update();
      renderer.render(scene, camera);
      updateProjectedLabels();

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) {
          (obj as THREE.Mesh).geometry.dispose();
        }
        const m = (obj as THREE.Mesh).material;
        if (Array.isArray(m)) {
          m.forEach((mat) => mat.dispose());
        } else if (m) {
          m.dispose();
        }
      });
      envTarget.dispose();
      renderer.dispose();
      if (container) {
        container.innerHTML = "";
      }
    };
  }, [spec]);

  return (
    <div className="rounded-xl border border-slate-800 bg-[#090D14] overflow-hidden">
      {/* Unobstructed 3D Viewport */}
      <div data-preserve-dark="true" className="relative h-[320px] sm:h-[360px] w-full select-none bg-[#090D14]">
        <div ref={mountRef} className="w-full h-full" />

        {/* Projected Crisp Labels Overlay (no backdrop-blur over WebGL) */}
        {showLabels && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {labelsData.map((lbl) => (
              <div
                key={lbl.id}
                ref={(el) => {
                  labelRefs.current[lbl.id] = el;
                }}
                style={{ opacity: 0 }}
                className="absolute left-0 top-0 px-2 py-0.5 rounded bg-[#0B0F17]/90 border border-slate-700/80 text-[11px] font-medium text-slate-100 whitespace-nowrap"
              >
                <span
                  className="inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle"
                  style={{ backgroundColor: lbl.color }}
                />
                <span>{lbl.text}</span>
              </div>
            ))}
          </div>
        )}

        {/* Minimal Top-Left Title */}
        <div className="pointer-events-none absolute top-3 left-3 px-2.5 py-1.5 rounded-md bg-[#0B0F17]/90 border border-slate-800/90 max-w-[75%]">
          <p className="text-xs font-semibold text-white truncate">{spec.title}</p>
          {spec.subtitle && (
            <p className="text-[11px] text-slate-400 truncate">{spec.subtitle}</p>
          )}
        </div>
      </div>

      {/* Compact Bottom Control Bar (outside/below canvas, zero viewport occlusion) */}
      <div className="px-4 py-2.5 border-t border-slate-800/90 bg-[#0E1420] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsPlaying((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 transition-colors cursor-pointer"
          >
            {isPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Play</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => resetTriggerRef.current?.()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-300 hover:text-white bg-slate-800/50 hover:bg-slate-800 border border-slate-700/70 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset View</span>
          </button>

          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            className="px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-300 hover:text-white bg-slate-800/50 hover:bg-slate-800 border border-slate-700/70 transition-colors cursor-pointer"
          >
            {showLabels ? "Hide Labels" : "Show Labels"}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => snapshotRef.current?.()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-300 hover:text-white bg-slate-800/50 hover:bg-slate-800 border border-slate-700/70 transition-colors cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Snapshot PNG</span>
          </button>

          {onRegenerate && (
            <button
              type="button"
              onClick={onRegenerate}
              disabled={isRegenerating}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-300 hover:text-white bg-slate-800/50 hover:bg-slate-800 border border-slate-700/70 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRegenerating ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>Regenerate 3D</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
