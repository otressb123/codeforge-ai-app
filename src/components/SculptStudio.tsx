// Digital clay sculpting — push, pull, smooth, flatten, pinch with X-symmetry. Offline.
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { mergeVertices, mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Hand, Download, Save, FolderOpen, RotateCcw, Undo2, Send, Gamepad2 } from "lucide-react";
import { toast } from "sonner";
import { sendSculpt } from "@/lib/meshTransfer";
import { buildGameHTML } from "@/lib/gameExport";
import { serializeSculptProject, parseSculptProject, type SculptProject } from "@/lib/sculptProject";
import { buildRig, makeClip, clipFromKeys, BONES, HUMAN, buildHumanRig, makeHumanClip, type HumanAnim, type RigAnim, type PoseKey } from "@/lib/autoRig";

type Brush = "pull" | "push" | "smooth" | "flatten" | "pinch";
type Base = "sphere" | "head" | "box" | "cylinder" | "body";
const STORE = "codeforge.sculpt.v1";

const makeBase = (b: Base) => {
  let g: THREE.BufferGeometry;
  if (b === "box") g = new THREE.BoxGeometry(1.4, 1.4, 1.4, 48, 48, 48);
  else if (b === "cylinder") g = new THREE.CylinderGeometry(0.7, 0.7, 1.8, 96, 64);
  else if (b === "body") {
    const part = (p: THREE.BufferGeometry, x: number, y: number) => { p.translate(x, y, 0); p.deleteAttribute("uv"); p.deleteAttribute("normal"); return p; };
    const merged = mergeGeometries([
      part(new THREE.CylinderGeometry(0.32, 0.26, 0.85, 48, 24), 0, 0.2), part(new THREE.SphereGeometry(0.26, 48, 32), 0, 0.9),
      part(new THREE.CylinderGeometry(0.08, 0.07, 0.85, 24, 24), 0.42, 0.15), part(new THREE.CylinderGeometry(0.08, 0.07, 0.85, 24, 24), -0.42, 0.15),
      part(new THREE.CylinderGeometry(0.12, 0.09, 1.0, 24, 28), 0.15, -0.7), part(new THREE.CylinderGeometry(0.12, 0.09, 1.0, 24, 28), -0.15, -0.7),
    ]);
    if (!merged) throw new Error("Could not build body geometry");
    g = merged;
  }
  else g = new THREE.SphereGeometry(1, 128, 96);
  g.deleteAttribute("uv"); g.deleteAttribute("normal");
  g = mergeVertices(g);
  if (b === "head") {
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      p.setXYZ(i, p.getX(i) * (y < 0 ? 0.82 + 0.1 * (y + 1) : 0.92), y * 1.15, p.getZ(i) * 0.95);
    }
  }
  g.computeVertexNormals();
  return g;
};

const buildNeighbors = (g: THREE.BufferGeometry) => {
  const n: Set<number>[] = Array.from({ length: g.attributes.position.count }, () => new Set());
  const idx = g.index?.array;
  if (!idx) return n.map(() => []);
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2];
    n[a].add(b).add(c); n[b].add(a).add(c); n[c].add(a).add(b);
  }
  return n.map((s) => [...s]);
};

const SculptStudio = () => {
  const mountRef = useRef<HTMLDivElement>(null);
  const meshRef = useRef<THREE.Mesh | null>(null);
  const neighRef = useRef<number[][]>([]);
  const undoRef = useRef<Float32Array[]>([]);
  const ctrlRef = useRef<OrbitControls | null>(null);
  const [brush, setBrush] = useState<Brush>("pull");
  const [radius, setRadius] = useState(0.25);
  const [strength, setStrength] = useState(0.5);
  const [symmetry, setSymmetry] = useState(true);
  const [color, setColor] = useState("#e8c4a8");
  const [base, setBase] = useState<Base>("body");
  const [wire, setWire] = useState(false);
  const [anim, setAnim] = useState<SculptProject["animation"]>("none");
  const projectInputRef = useRef<HTMLInputElement>(null);
  const [skel, setSkel] = useState<"chain" | "human">("human");
  const boneNames = skel === "human" ? HUMAN.map((b) => b[0]) : Array.from({ length: BONES }, (_, i) => (i === 0 ? "Base" : i === BONES - 1 ? "Top" : `${i}`));
  const zeroRot = (n: number) => Array.from({ length: n }, () => [0, 0, 0] as [number, number, number]);
  const [bone, setBone] = useState(3);
  const [rot, setRot] = useState<[number, number, number][]>(() => zeroRot(HUMAN.length));
  const [keys, setKeys] = useState<PoseKey[]>([]);
  const [keyT, setKeyT] = useState(0);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rigRef = useRef<{ mesh: THREE.SkinnedMesh; mixer: THREE.AnimationMixer; clip: THREE.AnimationClip } | null>(null);
  const opts = useRef({ brush, radius, strength, symmetry });
  opts.current = { brush, radius, strength, symmetry };

  const setGeometry = (g: THREE.BufferGeometry) => {
    const m = meshRef.current; if (!m) { g.dispose(); return; } m.geometry.dispose(); m.geometry = g;
    neighRef.current = buildNeighbors(g); undoRef.current = [];
  };

  useEffect(() => {
    const mount = mountRef.current; if (!mount) return;
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x1a1d26); sceneRef.current = scene;
    const cam = new THREE.PerspectiveCamera(40, mount.clientWidth / mount.clientHeight, 0.1, 100); cam.position.set(0, 0.3, 4.2);
    const r = new THREE.WebGLRenderer({ antialias: true }); r.setPixelRatio(Math.min(2, devicePixelRatio));
    r.setSize(mount.clientWidth, mount.clientHeight); mount.appendChild(r.domElement);
    const ctrl = new OrbitControls(cam, r.domElement); ctrl.enableDamping = true;
    ctrl.mouseButtons = { LEFT: null as any, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
    ctrlRef.current = ctrl;
    scene.add(new THREE.HemisphereLight(0xffffff, 0x404858, 0.9));
    const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(3, 4, 5); scene.add(key);
    const rim = new THREE.DirectionalLight(0x9db4ff, 0.6); rim.position.set(-4, 2, -3); scene.add(rim);

    const mesh = new THREE.Mesh(makeBase("body"), new THREE.MeshStandardMaterial({ color: 0xe8c4a8, roughness: 0.55 }));
    scene.add(mesh); meshRef.current = mesh; neighRef.current = buildNeighbors(mesh.geometry);

    const cursor = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 48), new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide, depthTest: false }));
    cursor.renderOrder = 10; cursor.visible = false; scene.add(cursor);

    const ray = new THREE.Raycaster(); const mouse = new THREE.Vector2();
    let down = false;
    const hitAt = (e: PointerEvent) => {
      const rect = r.domElement.getBoundingClientRect();
      mouse.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(mouse, cam);
      return ray.intersectObject(mesh)[0];
    };

    const sculptAt = (point: THREE.Vector3, normal: THREE.Vector3) => {
      const { brush, radius, strength } = opts.current;
      const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
      const nrm = mesh.geometry.attributes.normal as THREE.BufferAttribute;
      const v = new THREE.Vector3(); const R2 = radius * radius;
      const s = strength * 0.02;
      const touched: number[] = [];
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        const d2 = v.distanceToSquared(point); if (d2 > R2) continue;
        const f = Math.pow(1 - Math.sqrt(d2) / radius, 2) * (3 - 2 * (1 - Math.sqrt(d2) / radius)) / 1;
        touched.push(i);
        if (brush === "pull" || brush === "push") {
          const dir = brush === "pull" ? 1 : -1;
          v.addScaledVector(normal, dir * s * f * 2.5);
        } else if (brush === "flatten") {
          const dist = v.clone().sub(point).dot(normal);
          v.addScaledVector(normal, -dist * f * strength * 0.5);
        } else if (brush === "pinch") {
          v.lerp(point, f * strength * 0.08);
        } else if (brush === "smooth") {
          const nb = neighRef.current[i]; if (!nb.length) continue;
          const avg = new THREE.Vector3();
          for (const j of nb) avg.add(new THREE.Vector3().fromBufferAttribute(pos, j));
          avg.divideScalar(nb.length);
          v.lerp(avg, f * strength * 0.9);
        }
        pos.setXYZ(i, v.x, v.y, v.z);
      }
      if (touched.length) { pos.needsUpdate = true; mesh.geometry.computeVertexNormals(); nrm.needsUpdate = true; }
    };

    const stroke = (e: PointerEvent) => {
      const h = hitAt(e);
      if (!h?.face) { cursor.visible = false; return; }
      const n = h.face.normal.clone().transformDirection(mesh.matrixWorld);
      cursor.visible = true; cursor.position.copy(h.point).addScaledVector(n, 0.005);
      cursor.lookAt(h.point.clone().add(n)); cursor.scale.setScalar(opts.current.radius);
      if (!down) return;
      sculptAt(h.point, n);
      if (opts.current.symmetry && Math.abs(h.point.x) > 0.01) {
        sculptAt(new THREE.Vector3(-h.point.x, h.point.y, h.point.z), new THREE.Vector3(-n.x, n.y, n.z));
      }
    };
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || rigRef.current) return;
      const h = hitAt(e); if (!h) return;
      down = true; ctrl.enabled = false;
      const p = mesh.geometry.attributes.position.array as Float32Array;
      undoRef.current.push(new Float32Array(p)); if (undoRef.current.length > 20) undoRef.current.shift();
      stroke(e);
    };
    const onUp = () => { down = false; ctrl.enabled = true; };
    r.domElement.addEventListener("pointerdown", onDown);
    r.domElement.addEventListener("pointermove", stroke);
    window.addEventListener("pointerup", onUp);
    r.domElement.addEventListener("contextmenu", (e) => e.preventDefault());

    let raf = 0;
    const clock = new THREE.Clock();
    const tick = () => { rigRef.current?.mixer.update(clock.getDelta()); ctrl.update(); r.render(scene, cam); raf = requestAnimationFrame(tick); };
    tick();
    const ro = new ResizeObserver(() => { cam.aspect = mount.clientWidth / mount.clientHeight; cam.updateProjectionMatrix(); r.setSize(mount.clientWidth, mount.clientHeight); });
    ro.observe(mount);
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener("pointerup", onUp);
      r.dispose(); mount.removeChild(r.domElement);
    };
  }, []);

  useEffect(() => {
    const m = meshRef.current; if (!m) return;
    const mat = m.material as THREE.MeshStandardMaterial; mat.color.set(color); mat.wireframe = wire;
  }, [color, wire]);

  const stopRig = () => {
    const rig = rigRef.current; if (!rig) return;
    rig.mixer.stopAllAction(); sceneRef.current?.remove(rig.mesh); rig.mesh.geometry.dispose();
    rigRef.current = null; if (meshRef.current) meshRef.current.visible = true;
  };
  const playAnim = (a: SculptProject["animation"], sk = skel, poses = keys, rotations = rot) => {
    let clip: THREE.AnimationClip | null = null;
    if (a === "custom") { clip = clipFromKeys(poses); if (!clip) { toast.error("Save at least 2 poses first"); return; } }
    stopRig(); setAnim(a); const m = meshRef.current; if (a === "none" || !m) return;
    const mesh = sk === "human" ? buildHumanRig(m.geometry, m.material as THREE.Material) : buildRig(m.geometry, m.material as THREE.Material);
    const mixer = new THREE.AnimationMixer(mesh);
    if (a !== "pose") { clip = clip ?? (sk === "human" ? makeHumanClip(a as HumanAnim) : makeClip(a as RigAnim)); mixer.clipAction(clip).play(); }
    else { clip = new THREE.AnimationClip("pose", 0, []); applyPose(mesh, rotations); } sceneRef.current?.add(mesh); m.visible = false;
    rigRef.current = { mesh, mixer, clip };
  };
  const applyPose = (mesh: THREE.SkinnedMesh, r: [number, number, number][]) =>
    mesh.skeleton.bones.forEach((b, i) => { const rotation = r[i]; if (rotation) b.rotation.set(...rotation); });
  const setAxis = (ax: number, v: number) => {
    const r = rot.map((x) => [...x] as [number, number, number]); r[bone][ax] = v; setRot(r);
    const rig = rigRef.current; if (rig) { rig.mixer.stopAllAction(); applyPose(rig.mesh, r); }
  };
  const addKey = () => {
    setKeys((k) => [...k.filter((x) => x.t !== keyT), { t: keyT, rot: rot.map((x) => [...x] as [number, number, number]) }]);
    toast.success(`Pose saved at ${keyT.toFixed(1)}s`); setKeyT((t) => +(t + 0.5).toFixed(1));
  };
  const newBase = (b: Base) => { playAnim("none"); setBase(b); setGeometry(makeBase(b)); setKeys([]); setRot(zeroRot(boneNames.length)); setKeyT(0); };
  const undo = () => {
    const prev = undoRef.current.pop(); const m = meshRef.current; if (!prev || !m) { toast.info("Nothing to undo"); return; }
    (m.geometry.attributes.position.array as Float32Array).set(prev);
    m.geometry.attributes.position.needsUpdate = true; m.geometry.computeVertexNormals();
  };
  const exportGLB = () => {
    const m = meshRef.current; if (!m) return;
    const rig = rigRef.current;
    const out: THREE.Object3D = rig ? rig.mesh : new THREE.Mesh(m.geometry.clone(), (m.material as THREE.Material).clone()); if (!rig) out.name = "sculpt";
    new GLTFExporter().parse(out, (res) => {
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([res as ArrayBuffer], { type: "model/gltf-binary" }));
      a.download = "sculpt.glb"; a.click(); toast.success("Exported sculpt.glb");
    }, () => toast.error("Export failed"), { binary: true, animations: rig && rig.clip.tracks.length ? [rig.clip] : [] });
  };
  const playGame = () => {
    const m = meshRef.current; if (!m) return;
    const mesh = buildHumanRig(m.geometry, (m.material as THREE.Material).clone());
    const player = new THREE.Group(); player.name = "player"; player.add(mesh);
    const box = new THREE.Box3().setFromObject(mesh); mesh.position.y = -box.min.y;
    new GLTFExporter().parse(player, (res) => {
      const url = URL.createObjectURL(new Blob([buildGameHTML(res as ArrayBuffer)], { type: "text/html" }));
      const a = document.createElement("a"); a.href = url; a.download = "my-character-game.html"; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success("Game downloaded — open it and walk with WASD");
    }, () => toast.error("Game export failed"), { binary: true, animations: [makeHumanClip("walk")] });
  };
  const sendTo3D = () => {
    const m = meshRef.current; if (!m) return;
    try { sendSculpt(m, color, `sculpt_${base}`); toast.success("Sent! Open the 3D Editor → model → Import sculpt"); }
    catch { toast.error("Sculpt too big to send — export the model and import the file instead"); }
  };
  const projectJSON = () => {
    const m = meshRef.current; if (!m) throw new Error("Sculpt not ready");
    return serializeSculptProject(m.geometry, { base, color, skeleton: skel, animation: anim, rotations: rot, keys });
  };
  const save = () => {
    try { localStorage.setItem(STORE, projectJSON()); toast.success("Character and animation saved on this device"); }
    catch { toast.error("Not enough space — download a project backup instead"); }
  };
  const restore = (raw: string) => {
    const data = JSON.parse(raw);
    if (data.version === 2) {
      const { project, geometry } = parseSculptProject(raw);
      stopRig(); setGeometry(geometry); setBase(project.base); setColor(project.color);
      setSkel(project.skeleton); setRot(project.rotations); setKeys(project.keys);
      setBone(project.skeleton === "human" ? 3 : BONES - 1);
      setKeyT(project.keys.length ? Math.max(...project.keys.map((key) => key.t)) + 0.5 : 0);
      playAnim(project.animation, project.skeleton, project.keys, project.rotations);
    } else {
      // Retain access to device saves made before rigs were included.
      if (!["sphere", "head", "box", "cylinder", "body"].includes(data.base) || typeof data.pos !== "string") throw new Error("Invalid legacy save");
      const geometry = makeBase(data.base);
      const bin = atob(data.pos); const buf = Uint8Array.from(bin, (char) => char.charCodeAt(0));
      if (buf.byteLength !== geometry.attributes.position.array.byteLength) { geometry.dispose(); throw new Error("Invalid legacy geometry"); }
      (geometry.attributes.position.array as Float32Array).set(new Float32Array(buf.buffer));
      geometry.computeVertexNormals(); playAnim("none"); setGeometry(geometry); setBase(data.base); setColor(data.color);
      setKeys([]); setRot(zeroRot(boneNames.length)); setKeyT(0);
    }
  };
  const load = () => {
    const raw = localStorage.getItem(STORE); if (!raw) { toast.error("Nothing saved yet"); return; }
    try {
      restore(raw); toast.success("Character project loaded");
    } catch { toast.error("Saved sculpt is damaged"); }
  };
  const backup = () => {
    try {
      const url = URL.createObjectURL(new Blob([projectJSON()], { type: "application/json" }));
      const a = document.createElement("a"); a.href = url; a.download = "character.codeforge.json"; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { toast.error("Couldn't download the project"); }
  };
  const openBackup = async (file: File) => {
    try {
      if (file.size > 30 * 1024 * 1024) throw new Error("File too large");
      restore(await file.text()); toast.success("Character backup restored");
    } catch { toast.error("Couldn't open that character project"); }
  };
  const animationOptions: SculptProject["animation"][] = skel === "human" ? ["none", "pose", "walk", "wave", "dance", "nod"] : ["none", "pose", "sway", "bounce", "dance", "nod"];

  const BRUSHES: { id: Brush; label: string }[] = [
    { id: "pull", label: "Pull" }, { id: "push", label: "Push" }, { id: "smooth", label: "Smooth" },
    { id: "flatten", label: "Flatten" }, { id: "pinch", label: "Pinch" },
  ];

  return (
    <div className="h-full flex flex-col bg-card text-xs">
      <div className="px-3 py-2 border-b border-border flex items-center justify-between">
        <h3 className="text-sm font-semibold flex items-center gap-2"><Hand className="w-4 h-4 text-primary" />Sculpt</h3>
        <div className="flex gap-1">
          <Button size="sm" variant="outline" className="h-6 px-2" onClick={undo} title="Undo stroke"><Undo2 className="w-3 h-3" /></Button>
          <Button size="sm" variant="outline" className="h-6 px-2" onClick={save} title="Save"><Save className="w-3 h-3" /></Button>
          <Button size="sm" variant="outline" className="h-6 px-2" onClick={load} title="Open"><FolderOpen className="w-3 h-3" /></Button>
          <Button size="sm" variant="outline" className="h-6 px-2" onClick={exportGLB} title="Export model"><Download className="w-3 h-3" /></Button>
        </div>
      </div>
      <div ref={mountRef} className="h-80 shrink-0 border-b border-border" />
      <input ref={projectInputRef} type="file" accept=".json" className="hidden" aria-label="Open character project" onChange={(e) => {
        const file = e.target.files?.[0]; if (file) void openBackup(file); e.target.value = "";
      }} />
      <div className="px-3 pt-2 flex flex-wrap gap-1">
        <Button size="sm" variant="outline" className="h-7 text-[10px]" onClick={backup}><Download className="w-3 h-3 mr-1" />Project backup</Button>
        <Button size="sm" variant="outline" className="h-7 text-[10px]" onClick={() => projectInputRef.current?.click()}><FolderOpen className="w-3 h-3 mr-1" />Open backup</Button>
      </div>
      <div className="px-3 pt-2"><Button size="sm" className="w-full h-7 text-[10px]" onClick={sendTo3D}><Send className="w-3 h-3 mr-1" />Send to 3D Editor</Button>
        <Button size="sm" variant="outline" className="w-full h-7 text-[10px] mt-1" onClick={playGame}><Gamepad2 className="w-3 h-3 mr-1" />Make a walking game</Button></div>
      <div className="px-3 py-1 text-[10px] text-muted-foreground border-b border-border">Left-drag on the clay to sculpt · right-drag to turn · scroll to zoom</div>
      <div className="p-3 space-y-3 overflow-auto">
        <div>
          <div className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">Brush</div>
          <div className="grid grid-cols-5 gap-1">
            {BRUSHES.map((b) => (
              <Button key={b.id} size="sm" variant={brush === b.id ? "default" : "outline"} className="h-7 text-[10px] px-1" onClick={() => setBrush(b.id)}>{b.label}</Button>
            ))}
          </div>
        </div>
        <div>
          <div className="flex justify-between"><span>Size</span><span className="text-muted-foreground">{radius.toFixed(2)}</span></div>
          <Slider min={0.05} max={0.8} step={0.01} value={[radius]} onValueChange={(v) => setRadius(v[0])} />
          <div className="flex justify-between mt-2"><span>Strength</span><span className="text-muted-foreground">{strength.toFixed(2)}</span></div>
          <Slider min={0.05} max={1} step={0.05} value={[strength]} onValueChange={(v) => setStrength(v[0])} />
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-1"><input type="checkbox" checked={symmetry} onChange={(e) => setSymmetry(e.target.checked)} />Mirror left/right</label>
          <label className="flex items-center gap-1"><input type="checkbox" checked={wire} onChange={(e) => setWire(e.target.checked)} />Wireframe</label>
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="w-6 h-6 ml-auto bg-transparent" aria-label="Clay color" />
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">Skeleton &amp; animate</div>
          <div className="grid grid-cols-6 gap-1">
            <div className="col-span-6 grid grid-cols-2 gap-1 mb-1">
              {(["human", "chain"] as const).map((k) => (
                <Button key={k} size="sm" variant={skel === k ? "default" : "outline"} className="h-6 text-[10px]" onClick={() => {
                  setSkel(k); const n = k === "human" ? HUMAN.length : BONES; setRot(zeroRot(n)); setKeys([]); setBone(k === "human" ? 3 : n - 1);
                  playAnim("none", k);
                }}>{k === "human" ? "Human (arms + legs)" : "Simple (one chain)"}</Button>
              ))}
            </div>
            {animationOptions.map((a) => (
              <Button key={a} size="sm" variant={anim === a ? "default" : "outline"} className="h-7 text-[10px] px-1 capitalize" onClick={() => playAnim(a)}>{a === "none" ? "Off" : a}</Button>
            ))}
          </div>
          {(anim === "pose" || anim === "custom") && (
            <div className="mt-2 space-y-2 border border-border rounded p-2">
              <div className="flex items-center gap-1"><span className="mr-1">Bone</span>
                <div className="flex flex-wrap gap-1">{boneNames.map((nm, i) => (
                  <Button key={i} size="sm" variant={bone === i ? "default" : "outline"} className="h-6 px-2 text-[10px]" onClick={() => setBone(i)}>{nm}</Button>
                ))}</div>
              </div>
              {["Tilt fwd/back", "Turn", "Lean side"].map((lbl, ax) => (
                <div key={lbl}>
                  <div className="flex justify-between"><span>{lbl}</span><span className="text-muted-foreground">{Math.round(rot[bone][ax] * 57.3)}°</span></div>
                  <Slider min={-1.2} max={1.2} step={0.02} value={[rot[bone][ax]]} onValueChange={(v) => setAxis(ax, v[0])} />
                </div>
              ))}
              <div className="flex items-center gap-1">
                <span>Time</span>
                <input type="number" step={0.1} min={0} value={keyT} onChange={(e) => setKeyT(Math.max(0, +e.target.value))} className="w-14 h-6 bg-background border border-border rounded px-1" />
                <span>s</span>
                <Button size="sm" variant="outline" className="h-6 px-2 text-[10px] ml-auto" onClick={addKey}>Save pose</Button>
                <Button size="sm" className="h-6 px-2 text-[10px]" onClick={() => playAnim("custom")}>Play</Button>
              </div>
              <div className="flex flex-wrap gap-1 text-[10px] text-muted-foreground">
                {[...keys].sort((a, b) => a.t - b.t).map((k) => (
                  <Button key={k.t} size="sm" variant="outline" className="h-6 px-1 text-[10px]" title="Remove pose" onClick={() => { playAnim("pose"); setKeys((ks) => ks.filter((x) => x.t !== k.t)); }}>{k.t.toFixed(1)}s ×</Button>
                ))}
                {!keys.length && <span>Bend the bones, then Save pose. Save 2+ poses at different times and press Play.</span>}
              </div>
            </div>
          )}
          {anim !== "none" && <div className="text-[10px] text-muted-foreground mt-1">A skeleton is added automatically. Sculpting is paused while it moves. Export keeps the animation.</div>}
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">Start from</div>
          <div className="grid grid-cols-5 gap-1">
            {(["body", "head", "sphere", "box", "cylinder"] as Base[]).map((b) => (
              <Button key={b} size="sm" variant={base === b ? "default" : "outline"} className="h-7 text-[10px] capitalize" onClick={() => newBase(b)}>
                {b === base ? <RotateCcw className="w-3 h-3 mr-1" /> : null}{b}
              </Button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default SculptStudio;
