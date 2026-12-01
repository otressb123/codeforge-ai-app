// Builds a single-file playable game from a GLB. An object named "player" is driven by WASD;
// if the GLB has a "walk" animation it plays while the player moves.
export const buildGameHTML = (glb: ArrayBuffer) => {
  const bytes = new Uint8Array(glb);
  let bin = ""; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const b64 = btoa(bin);
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>My CodeForge Game</title>
<style>html,body{margin:0;height:100%;overflow:hidden;background:#0a0e1a;font-family:system-ui}#hud{position:fixed;top:12px;left:12px;color:#e2e8f0;font-size:13px;background:#0008;padding:8px 12px;border-radius:8px}</style>
<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/"}}</script></head>
<body><div id="hud">WASD / arrows move · Shift run · Space jump</div><script type="module">
import * as THREE from "three"; import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
const scene=new THREE.Scene(); scene.background=new THREE.Color(0x0a0e1a); scene.fog=new THREE.Fog(0x0a0e1a,25,90);
const cam=new THREE.PerspectiveCamera(55,innerWidth/innerHeight,0.1,300);
const r=new THREE.WebGLRenderer({antialias:true}); r.setPixelRatio(Math.min(2,devicePixelRatio)); r.setSize(innerWidth,innerHeight); document.body.appendChild(r.domElement);
scene.add(new THREE.HemisphereLight(0xffffff,0x334155,0.9)); const sun=new THREE.DirectionalLight(0xffffff,1.2); sun.position.set(10,15,8); scene.add(sun);
const g=new THREE.Mesh(new THREE.PlaneGeometry(200,200),new THREE.MeshStandardMaterial({color:0x1e293b})); g.rotation.x=-Math.PI/2; scene.add(g);
const grid=new THREE.GridHelper(200,100,0x334155,0x1e293b); grid.position.y=0.01; scene.add(grid);
const raw=atob("${b64}"); const buf=new Uint8Array(raw.length); for(let i=0;i<raw.length;i++)buf[i]=raw.charCodeAt(i);
let player=null,mixer=null,walk=null; new GLTFLoader().parse(buf.buffer,"",(gl)=>{scene.add(gl.scene); player=gl.scene.getObjectByName("player")||gl.scene;
 const clip=gl.animations.find(c=>c.name==="walk"); if(clip){mixer=new THREE.AnimationMixer(gl.scene); walk=mixer.clipAction(clip); walk.play(); walk.paused=true;}});
const k={}; addEventListener("keydown",e=>k[e.key.toLowerCase()]=true); addEventListener("keyup",e=>k[e.key.toLowerCase()]=false);
let vy=0,last=performance.now();
function loop(now){const dt=Math.min(0.05,(now-last)/1000); last=now;
 if(player){const f=(k.w||k.arrowup?1:0)-(k.s||k.arrowdown?1:0), s=(k.a||k.arrowleft?1:0)-(k.d||k.arrowright?1:0);
  const sp=k.shift?5:2.4; if(f||s){const a=Math.atan2(s,f); player.rotation.y=a; player.position.x+=Math.sin(a)*sp*dt; player.position.z+=Math.cos(a)*sp*dt;}
  if(walk){walk.paused=!(f||s); walk.timeScale=k.shift?2:1; mixer.update(dt);}
  vy-=9.8*dt; player.position.y=Math.max(0,player.position.y+vy*dt); if(player.position.y===0){vy=0; if(k[" "])vy=4.5;}
  cam.position.lerp(new THREE.Vector3(player.position.x,player.position.y+3,player.position.z-5),0.1); cam.lookAt(player.position.x,player.position.y+1.2,player.position.z);}
 r.render(scene,cam); requestAnimationFrame(loop);} requestAnimationFrame(loop);
addEventListener("resize",()=>{cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();r.setSize(innerWidth,innerHeight);});
</script></body></html>`;
};
