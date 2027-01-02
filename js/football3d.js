/* Pocket Read: Three.js broadcast renderer.
   Game logic lives in index.html; this module only draws it. Game space -> three space: x is mirrored (x3 = -x). */
import * as THREE from '../vendor/three.bundle.js';
import {bakeStatic} from '../shared/bake.js?v=1';
import {Athlete, glossMat, fabricMat, sdEll, surfaceNets, primeBodies} from '../shared/athlete.js?v=7f424101';
await primeBodies();

export async function create(A){
const {FW, HASH, SKIN, rngF, clamp, lerp, clockTxt, downTxt, spotTxt} = A;
let G = null, P = null;
const mkC = (w,h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const TF = 'Teko, Oswald, Impact, sans-serif';
const big = true;
const X3 = x => -x;

/* ================= renderer ================= */
const canvas = document.getElementById('gl');
const R = new THREE.WebGLRenderer({canvas, antialias:false, powerPreference:'high-performance', stencil:false});
R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = .95; R.outputColorSpace = THREE.SRGBColorSpace;
R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
const SUNG = (() => { const v = [-.5,.38,-.78], l = Math.hypot(...v); return v.map(x => x/l); })();
const SUN3 = new THREE.Vector3(X3(SUNG[0]), SUNG[1], SUNG[2]);
const FOGC = new THREE.Color('#d9a986');
scene.fog = new THREE.FogExp2(FOGC, .0011);

/* sky + image-based lighting from the same sky */
const sky = new THREE.Sky(); sky.scale.setScalar(4500); sky.material.fragmentShader = sky.material.fragmentShader.replace('760.0 * sundisc', '24.0 * sundisc'); const su = sky.material.uniforms;
su.cloudCoverage.value = .35; su.cloudDensity.value = .35; su.turbidity.value = 7.5; su.rayleigh.value = 2.2; su.mieCoefficient.value = .0035; su.mieDirectionalG.value = .8; su.sunPosition.value.copy(SUN3);
scene.add(sky);
{ const pm = new THREE.PMREMGenerator(R), es = new THREE.Scene(), sk = new THREE.Sky(); sk.scale.setScalar(4500);  for (const k in su) sk.material.uniforms[k].value = su[k].value; sk.material.uniforms.showSunDisc.value = 0; es.add(sk);
  const gnd = new THREE.Mesh(new THREE.CircleGeometry(4000, 32), new THREE.MeshBasicMaterial({color:'#3b5a2a'})); gnd.rotation.x = -Math.PI/2; gnd.position.y = -5; es.add(gnd);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(120, 120, 60, 48, 1, true), new THREE.MeshBasicMaterial({color:'#3a2a22', side:THREE.BackSide})); ring.position.y = 15; es.add(ring);
  scene.environment = pm.fromScene(es, 0, .1, 6000).texture; scene.environmentIntensity = .75; pm.dispose(); }
const sun = new THREE.DirectionalLight('#ffd9b0', 2.7); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
const shc = sun.shadow.camera; shc.near = 1; shc.far = 160; shc.left = -32; shc.right = 32; shc.top = 32; shc.bottom = -32; sun.shadow.bias = -.00025; sun.shadow.normalBias = .035;
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight('#9fb6e0', '#4a3a22', .35); scene.add(hemi);

/* ================= textures from the original art ================= */
  function fieldCanvas(){
    const W2 = big ? 2048 : 1024, H2 = big ? 4096 : 2048, sx = W2/65.333, sz = H2/132;
    const [c, g] = mkC(W2, H2); const X = x => (x+32.667)*sx, Z = z => (z+16)*sz;
    g.fillStyle = '#3b7c35'; g.fillRect(0,0,W2,H2);
    for (let z=0; z<100; z+=5){ g.fillStyle = (z/5)%2 ? '#478f3e' : '#3e8638'; g.fillRect(X(-FW), Z(z), X(FW)-X(-FW), Z(z+5)-Z(z)+1); }
    g.globalAlpha = .06; for (let x=-FW; x<FW; x+=FW/4){ g.fillStyle = ((x+FW)/(FW/4))%2 < 1 ? '#000' : '#fff'; g.fillRect(X(x), Z(0), X(x+FW/4)-X(x), Z(100)-Z(0)); } g.globalAlpha = 1;
    for (const [z0,z1] of [[-10,0],[100,110]]){ g.fillStyle = '#4a2410'; g.fillRect(X(-FW), Z(z0), X(FW)-X(-FW), Z(z1)-Z(z0));
      g.save(); g.beginPath(); g.rect(X(-FW), Z(z0), X(FW)-X(-FW), Z(z1)-Z(z0)); g.clip(); g.strokeStyle = 'rgba(255,79,18,.35)'; g.lineWidth = sx*.5;
      for (let k=-80; k<80; k+=2.2){ g.beginPath(); g.moveTo(X(k), Z(z0)); g.lineTo(X(k+10), Z(z1)); g.stroke(); } g.restore(); }
    { const r = rngF(21); for (let i=0;i<140;i++){ const z = 6 + r()*88, x = (r()-.5)*(Math.abs(z-50) < 30 ? 14 : 9), rw = .6 + r()*2.2; g.fillStyle = `rgba(${110+r()*30|0},${92+r()*20|0},${60},${.05+r()*.09})`; g.beginPath(); g.ellipse(X(x), Z(z), rw*sx, rw*sz*(.5+r()*.7), r()*3, 0, 7); g.fill(); } }
    g.fillStyle = '#f4f4ee';
    g.fillRect(X(-FW-2), Z(-12), X(-FW)-X(-FW-2), Z(112)-Z(-12)); g.fillRect(X(FW), Z(-12), X(FW+2)-X(FW), Z(112)-Z(-12));
    g.fillRect(X(-FW-2), Z(-12), X(FW+2)-X(-FW-2), Z(-10)-Z(-12)); g.fillRect(X(-FW-2), Z(110), X(FW+2)-X(-FW-2), Z(112)-Z(110));
    for (let z=0; z<=100; z+=5){ const w = (z===0||z===100) ? .22 : .11; g.fillRect(X(-FW), Z(z-w/2), X(FW)-X(-FW), Z(z+w/2)-Z(z-w/2)); }
    for (let z=1; z<100; z++){ if (z%5===0) continue; for (const x of [-HASH, HASH]) g.fillRect(X(x-.33), Z(z-.05), .66*sx, .1*sz); g.fillRect(X(-FW+.25), Z(z-.05), .66*sx, .1*sz); g.fillRect(X(FW-.91), Z(z-.05), .66*sx, .1*sz); }
    for (const z of [2, 98]) g.fillRect(X(-.5), Z(z-.05), sx, .1*sz);
    const num = (txt, x, z, a, b, cc, d, size) => { g.save(); g.setTransform(a, b, cc, d, X(x), Z(z)); g.font = `600 ${size}px ${TF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f4f4ee'; g.fillText(txt, 0, size*.06); g.restore(); };
    const nS = 2.6*sx;
    for (let c2=10; c2<=90; c2+=10){ const lab = String(c2<=50 ? c2 : 100-c2);
      num(lab, -FW+8.1, c2, 0,-1,1,0, nS); num(lab, FW-8.1, c2, 0,1,-1,0, nS);
      if (c2 !== 50){ const dir = c2 < 50 ? -1 : 1; for (const [x, s] of [[-FW+8.1,1],[FW-8.1,-1]]){ g.beginPath(); const ax = X(x - s*.2), az = Z(c2 + dir*2.4); g.moveTo(ax, az + dir*.55*sz); g.lineTo(ax - .35*sx, az); g.lineTo(ax + .35*sx, az); g.closePath(); g.fill(); } } }
    // midfield logo
    g.save(); g.translate(X(0), Z(50)); g.fillStyle = '#ff4f12'; g.beginPath(); g.arc(0,0,4.2*sx,0,7); g.fill(); g.strokeStyle = '#f4f4ee'; g.lineWidth = .35*sx; g.stroke();
    g.fillStyle = '#3b2314'; g.beginPath(); g.arc(0,0,3.3*sx,0,7); g.fill(); g.setTransform(1,0,0,-1,X(0),Z(50)); g.fillStyle = '#ff4f12'; g.font = `700 ${4.6*sx}px ${TF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('PR', 0, .5*sx); g.restore();
    const ez = (x, z, a, b, cc, d) => { g.save(); g.setTransform(a, b, cc, d, X(x), Z(z)); g.font = `700 ${6.8*sx}px ${TF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = .35*sx; g.strokeStyle = '#f4f4ee'; g.fillStyle = '#ff4f12'; g.strokeText('POCKET READ', 0, .6*sx, 44*sx); g.fillText('POCKET READ', 0, .6*sx, 44*sx); g.restore(); };
    ez(0, 105, 1,0,0,-1); ez(0, -5, -1,0,0,1);
    return c; }
  function crowdCanvas(){ const S2 = 2048, [c, g] = mkC(S2, S2), r = rngF(5), RH = 56;
    g.fillStyle = '#16120f'; g.fillRect(0,0,S2,S2);
    const shirts = ['#e8541c','#e8541c','#d94c17','#c9430f','#3b2314','#4c2d16','#2f1d10','#d8d3c8','#cfc8b8','#e6e2da','#15284f','#7d828a','#c89a42','#e06a30','#4d5259','#1d1d1f','#6b4a2e','#283a5c'];
    const hairs = ['#120c08','#1e140c','#3a2616','#5a3d22','#8a6a44','#2b2b2b','#bdb6a8'];
    for (let row=0; row<S2/RH; row++){ const y = row*RH, rowShift = r()*10;
      /* concrete riser and seat row */
      let gr = g.createLinearGradient(0, y+RH*.72, 0, y+RH); gr.addColorStop(0, '#2c2622'); gr.addColorStop(1, '#4a423b'); g.fillStyle = gr; g.fillRect(0, y+RH*.72, S2, RH*.28);
      g.fillStyle = '#0c0a09'; g.fillRect(0, y+RH*.7, S2, 3);
      for (let x=rowShift; x<S2;){ const w = 20 + r()*8; if (r() > .06){ const col = shirts[Math.floor(r()*shirts.length)], sk = SKIN[Math.floor(r()*SKIN.length)], dy = (r()-.5)*5, stand = r() < .35 ? -9 : 0, cx = x + w/2, top = y + 16 + dy + stand;
          /* shadow behind */
          g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(cx + 2, top + 18, w*.48, 16, 0, 0, 7); g.fill();
          /* torso with shoulders, lit from above */
          gr = g.createLinearGradient(0, top + 8, 0, top + 34 - stand); gr.addColorStop(0, col); gr.addColorStop(1, '#000'); g.fillStyle = gr;
          g.beginPath(); g.moveTo(cx - w*.42, top + 34 - stand); g.quadraticCurveTo(cx - w*.46, top + 12, cx - w*.2, top + 10); g.lineTo(cx + w*.2, top + 10); g.quadraticCurveTo(cx + w*.46, top + 12, cx + w*.42, top + 34 - stand); g.closePath(); g.fill();
          /* raised arms */
          if (r() < .16){ g.strokeStyle = col; g.lineWidth = 4; g.lineCap = 'round'; const sp = r()*4; g.beginPath(); g.moveTo(cx - w*.34, top + 14); g.lineTo(cx - w*.5 - sp, top - 8); g.moveTo(cx + w*.34, top + 14); g.lineTo(cx + w*.5 + sp, top - 8); g.stroke();
            g.fillStyle = sk; g.beginPath(); g.arc(cx - w*.5 - sp, top - 10, 2.6, 0, 7); g.arc(cx + w*.5 + sp, top - 10, 2.6, 0, 7); g.fill(); }
          /* head */
          gr = g.createRadialGradient(cx - 1.5, top + 1, 1, cx, top + 3, 7.5); gr.addColorStop(0, sk); gr.addColorStop(1, '#0d0a08'); g.fillStyle = gr; g.beginPath(); g.ellipse(cx, top + 3, 5.6, 6.6, 0, 0, 7); g.fill();
          const hc = r(); if (hc < .55){ g.fillStyle = hairs[Math.floor(r()*hairs.length)]; g.beginPath(); g.ellipse(cx, top - .5, 5.8, 4.2, 0, Math.PI, 0); g.fill(); }
          else if (hc < .75){ g.fillStyle = r() < .6 ? col : '#1a1410'; g.beginPath(); g.ellipse(cx, top - 1, 6.2, 4.4, 0, Math.PI, 0); g.fill(); g.fillRect(cx - 2, top - 1, 9, 2); } }
        x += w; } }
    return c; }
  function wallCanvas(){ const [c, g] = mkC(1024, 64);
    for (let i=0;i<4;i++){ g.fillStyle = i%2 ? '#ff4f12' : '#2b1709'; g.fillRect(i*256, 0, 256, 64); g.fillStyle = i%2 ? '#2b1709' : '#ff4f12'; g.font = `700 50px ${TF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i%2 ? 'HURRY-UP' : 'POCKET READ', i*256+128, 36, 236); }
    return c; }
  function ribbonCanvas(){ const [c, g] = mkC(1024, 64); g.fillStyle = '#0a0705'; g.fillRect(0,0,1024,64);
    g.font = `700 46px ${TF}`; g.textBaseline = 'middle'; g.textAlign = 'center';
    ['POCKET READ','TWO-MINUTE DRILL','POCKET READ','GO DAWGS'].forEach((t,i) => { g.fillStyle = i%2 ? '#ffd23f' : '#ff4f12'; g.fillText(t, i*256+128, 35, 240); });
    g.fillStyle = 'rgba(0,0,0,.35)'; for (let y=0; y<64; y+=3) g.fillRect(0, y, 1024, 1); return c; }
  const [boardC, boardG] = mkC(512, 256);
  const [infoC, infoG] = mkC(512, 128); let videoOn = false;
  function drawBoard(){ let g = boardG; const gr = g.createLinearGradient(0,0,0,256); gr.addColorStop(0,'#3b2314'); gr.addColorStop(1,'#120a05'); g.fillStyle = gr; g.fillRect(0,0,512,256);
    g.fillStyle = '#ff4f12'; g.beginPath(); g.arc(256,110,70,0,7); g.fill(); g.fillStyle = '#3b2314'; g.beginPath(); g.arc(256,110,56,0,7); g.fill();
    g.font = `700 80px ${TF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ff4f12'; g.fillText('PR', 256, 116);
    g.font = `700 44px ${TF}`; g.fillStyle = '#fff'; g.fillText('POCKET READ', 256, 216);
    g.fillStyle = 'rgba(0,0,0,.3)'; for (let y=0; y<256; y+=3) g.fillRect(0, y, 512, 1);
    g = infoG; g.fillStyle = '#07070a'; g.fillRect(0,0,512,128); g.textBaseline = 'middle';
    if (!G || !P || P.phase==='menu'){ g.fillStyle = '#ffd23f'; g.font = `600 70px ${TF}`; g.textAlign = 'center'; g.fillText('TWO-MINUTE DRILL', 256, 70); }
    else { g.textAlign = 'left'; g.font = `600 84px ${TF}`; g.fillStyle = '#ffd23f'; g.fillText(clockTxt(G.clock), 18, 72);
      g.fillStyle = '#fff'; g.font = `600 46px ${TF}`; g.fillText(downTxt(), 200, 44); g.fillStyle = '#c9c2b8'; g.font = `600 38px ${TF}`; g.fillText(spotTxt(G.los), 200, 94);
      g.textAlign = 'right'; g.fillStyle = '#ff7a3a'; g.font = `600 60px ${TF}`; g.fillText(G.score.toLocaleString(), 494, 56); g.font = `600 30px ${TF}`; g.fillText('PTS', 494, 100); }
    g.fillStyle = 'rgba(0,0,0,.3)'; for (let y=0; y<128; y+=3) g.fillRect(0, y, 512, 1); }

const ctex = (c, srgb = true) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = R.capabilities.getMaxAnisotropy(); return t; };
const T = {};
function buildTextures(){
  T.field = ctex(fieldCanvas()); T.field.flipY = false; T.field.generateMipmaps = true; T.field.needsUpdate = true;
  T.crowd = T.crowd || ctex(crowdCanvas()); T.crowd.wrapS = T.crowd.wrapT = THREE.RepeatWrapping; T.crowd.flipY = false;
  T.wall = ctex(wallCanvas()); T.wall.wrapS = THREE.RepeatWrapping; T.ribbon = ctex(ribbonCanvas()); T.ribbon.wrapS = THREE.RepeatWrapping; T.wall.flipY = T.ribbon.flipY = false;
  drawBoard(); T.board = ctex(boardC); T.info = ctex(infoC);
}
buildTextures();

/* ================= field ================= */
const fieldGeo = (() => { const g = new THREE.PlaneGeometry(65.333, 132, 1, 1); g.rotateX(-Math.PI/2); const p = g.attributes.position, uv = g.attributes.uv;
  for (let i=0;i<p.count;i++){ const x3 = p.getX(i), z = p.getZ(i) + 50; p.setZ(i, z); uv.setXY(i, (-x3 + 32.667)/65.333, (z + 16)/132); } return g; })();
const fieldMat = new THREE.MeshStandardMaterial({map:T.field, roughness:.92, metalness:0, envMapIntensity:.55});
fieldMat.onBeforeCompile = sh => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix*vec4(transformed,1.)).xyz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
    varying vec3 vWp;
    float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x), mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x), f.y); }`)
  .replace('#include <map_fragment>', `#include <map_fragment>
    { float d = length(vWp - cameraPosition), nearG = 1. - smoothstep(2., 22., d);
      float b1 = h2(floor(vWp.xz*vec2(90., 26.))), b2 = h2(floor(vWp.xz*vec2(28., 95.)) + 3.), n1 = vn(vWp.xz*.45), n2 = vn(vWp.xz*.07), n3 = vn(vWp.xz*3.);
      float lum = dot(diffuseColor.rgb, vec3(.3,.59,.11)), paint = smoothstep(.35, .6, lum);
      vec3 g = diffuseColor.rgb*(.88 + .16*n1 + .14*(n2 - .5) + .08*(n3 - .5));
      g *= 1. + ((b1 - .5)*.32 + (b2 - .5)*.18)*nearG*(1. - paint*.6);
      g = mix(g, g*vec3(1.08,1.04,.82), smoothstep(.6, .95, n2)*.3*(1. - paint));
      diffuseColor.rgb = g; }`)
  .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
    { float d = length(vWp - cameraPosition), nearG = 1. - smoothstep(2., 26., d); float b1 = h2(floor(vWp.xz*vec2(90., 26.))), b2 = h2(floor(vWp.xz*vec2(28., 95.)) + 3.);
      normal = normalize(normal + (viewMatrix*vec4((b1 - .5)*.5*nearG, 0., (b2 - .5)*.5*nearG, 0.)).xyz); }`)
  .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .75, smoothstep(.35, .6, dot(diffuseColor.rgb, vec3(.3,.59,.11))));');
};
const field = new THREE.Mesh(fieldGeo, fieldMat); field.receiveShadow = true; scene.add(field);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshStandardMaterial({color:'#2d5a26', roughness:1})); ground.rotation.x = -Math.PI/2; ground.position.set(0, -.03, 50); ground.receiveShadow = true; scene.add(ground);

/* ================= stadium bowl ================= */
const BZ = 50, A0 = FW + 9, B0 = 72;
const ringP = (a, b, t) => { const c = Math.cos(t), s = Math.sin(t), k = 2/4.2; return [a*Math.sign(c)*Math.abs(c)**k, BZ + b*Math.sign(s)*Math.abs(s)**k]; };
function band(a0, b0, y0, a1, b1, y1, N, uRep, vRep){ const pos = [], uv = [];
  for (let i=0;i<N;i++){ const t0 = i/N*2*Math.PI, t1 = (i+1)/N*2*Math.PI, p00 = ringP(a0,b0,t0), p01 = ringP(a0,b0,t1), p10 = ringP(a1,b1,t0), p11 = ringP(a1,b1,t1), u0 = (1-i/N)*uRep, u1 = (1-(i+1)/N)*uRep;
    const Av = [-p00[0],y0,p00[1]], Bv = [-p01[0],y0,p01[1]], Cv = [-p11[0],y1,p11[1]], Dv = [-p10[0],y1,p10[1]];
    pos.push(...Av, ...Bv, ...Cv, ...Av, ...Cv, ...Dv); uv.push(u0,vRep, u1,vRep, u1,0, u0,vRep, u1,0, u0,0); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  const n = g.attributes.normal, p = g.attributes.position; for (let i=0;i<n.count;i++){ const toC = -p.getX(i)*n.getX(i) + (BZ - p.getZ(i))*n.getZ(i); if (toC < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); } return g; }
const crowdMat = new THREE.MeshStandardMaterial({map:T.crowd, roughness:.95, emissive:'#ffffff', emissiveMap:T.crowd, emissiveIntensity:.06, side:THREE.DoubleSide});
const wallMat = new THREE.MeshStandardMaterial({map:T.wall, roughness:.5, emissive:'#ffffff', emissiveMap:T.wall, emissiveIntensity:.55, side:THREE.DoubleSide});
const ribbonMat = new THREE.MeshBasicMaterial({map:T.ribbon, side:THREE.DoubleSide, toneMapped:true});
const roofMat = new THREE.MeshStandardMaterial({color:'#2a2e36', roughness:.6, metalness:.3, side:THREE.DoubleSide});
const bowl = new THREE.Group(); scene.add(bowl);
const addB = (g, m, sh) => { const me = new THREE.Mesh(g, m); me.receiveShadow = true; me.castShadow = !!sh; bowl.add(me); return me; };
addB(band(A0,B0,0, A0,B0,2.4, 160, 26, 1), wallMat);
addB(band(A0,B0,2.4, A0+23,B0+23,15, 160, 13, 1), crowdMat);
addB(band(A0+23,B0+23,15, A0+23,B0+23,17.6, 160, 9, 1), ribbonMat);
addB(band(A0+23,B0+23,17.6, A0+44,B0+44,33, 160, 16, .9), crowdMat);
addB(band(A0+44,B0+44,33, A0+41,B0+41,36.5, 160, 1, 1), roofMat, true);
addB(band(A0+41,B0+41,36.5, A0+60,B0+60,37, 160, 1, 1), roofMat, true);
addB(band(A0+60,B0+60,37, A0+60,B0+60,8, 160, 1, 1), roofMat);
/* light towers */
const TOWERS = [Math.PI*.25, Math.PI*.75, Math.PI*1.25, Math.PI*1.75].map(t => { const p = ringP(A0+40, B0+40, t); return {x:p[0], z:p[1], yaw:Math.atan2(-p[0], BZ-p[1])}; });
const poleMat = new THREE.MeshStandardMaterial({color:'#9aa0a8', roughness:.35, metalness:.8}), frameMat = new THREE.MeshStandardMaterial({color:'#16181d', roughness:.5, metalness:.4});
const lampMat = new THREE.MeshStandardMaterial({color:'#fff6e0', emissive:'#fff1d6', emissiveIntensity:6, roughness:.3});
for (const t of TOWERS){ const g = new THREE.Group(); g.position.set(X3(t.x), 36.5, t.z); g.rotation.y = -t.yaw;
  const pole = new THREE.Mesh(new THREE.BoxGeometry(.8, 10, .8), poleMat); pole.position.y = 5; g.add(pole);
  const fr = new THREE.Mesh(new THREE.BoxGeometry(12, 5, 1), frameMat); fr.position.y = 11.5; g.add(fr);
  for (let i=0;i<4;i++) for (let j=0;j<2;j++){ const l = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.8, .2), lampMat); l.position.set(-4.5+i*3, 10.3+j*2.4, .55); g.add(l); }
  scene.add(g); }
/* scoreboard */
const bz = BZ + B0 + 44 + 2;
{ const fr = new THREE.Mesh(new THREE.BoxGeometry(40, 25, 2), frameMat); fr.position.set(0, 46, bz); scene.add(fr);
  const st = new THREE.Mesh(new THREE.BoxGeometry(3, 8, 1), poleMat); st.position.set(0, 31, bz); scene.add(st);
  const info = new THREE.Mesh(new THREE.PlaneGeometry(38, 6.4), new THREE.MeshBasicMaterial({map:T.info, toneMapped:false})); info.position.set(0, 54.6, bz - 1.05); info.rotation.y = Math.PI; scene.add(info);
  const vid = new THREE.Mesh(new THREE.PlaneGeometry(35, 16.2), new THREE.MeshBasicMaterial({map:T.board, toneMapped:false})); vid.position.set(0, 43, bz - 1.05); vid.rotation.y = Math.PI; scene.add(vid);
  for (const sx of [-1,1]){ const w = new THREE.Mesh(new THREE.BoxGeometry(6, 22, 1), frameMat); w.position.set(sx*24, 46, bz - 1.5); w.rotation.y = -sx*.3; scene.add(w); } }
/* goal posts, pylons, benches */
const postMat = new THREE.MeshStandardMaterial({color:'#f2d21b', roughness:.35, metalness:.2}), pylonMat = new THREE.MeshStandardMaterial({color:'#ff6a00', roughness:.6});
const cyl = (a, b, r, m) => { const d = new THREE.Vector3().subVectors(b, a), L = d.length(), me = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 14), m); me.position.copy(a).addScaledVector(d, .5); me.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), d.normalize()); me.castShadow = true; scene.add(me); return me; };
for (const [z0, dir] of [[110,1],[-10,-1]]){ const zb = z0 + dir*.9, V3 = (x,y,z) => new THREE.Vector3(X3(x), y, z);
  cyl(V3(0,0,zb), V3(0,3.2,zb), .12, postMat); cyl(V3(0,3.2,zb), V3(0,3.33,z0), .12, postMat);
  cyl(V3(-HASH,3.33,z0), V3(HASH,3.33,z0), .08, postMat); cyl(V3(-HASH,3.33,z0), V3(-HASH,13,z0), .06, postMat); cyl(V3(HASH,3.33,z0), V3(HASH,13,z0), .06, postMat);
  for (const x of [-FW, FW]) for (const z of [z0, z0+dir*10]){ const p = new THREE.Mesh(new THREE.BoxGeometry(.14, .5, .14), pylonMat); p.position.set(x, .25, z); p.castShadow = true; scene.add(p); } }
const benchMat = new THREE.MeshStandardMaterial({color:'#2a2e36', roughness:.5, metalness:.3});
for (const x of [-FW-6, FW+6]){ const b = new THREE.Mesh(new THREE.BoxGeometry(.8, .8, 22), benchMat); b.position.set(x, .4, 50); b.castShadow = b.receiveShadow = true; scene.add(b); }

/* ================= lines & chains ================= */
const lineMat = (c) => new THREE.MeshBasicMaterial({color:c, transparent:true, opacity:.85, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-4});
const losLine = new THREE.Mesh(new THREE.PlaneGeometry(FW*2, .2), lineMat('#3c8cff')); losLine.rotation.x = -Math.PI/2; losLine.position.y = .01; scene.add(losLine);
const fdLine = new THREE.Mesh(new THREE.PlaneGeometry(FW*2, .22), lineMat('#ffd600')); fdLine.rotation.x = -Math.PI/2; fdLine.position.y = .012; scene.add(fdLine);
const chainMat = new THREE.MeshStandardMaterial({color:'#ff6a00', roughness:.5, emissive:'#ff6a00', emissiveIntensity:.15});
const mkStick = () => { const g = new THREE.Group(), p = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 2.3, 10), chainMat); p.position.y = 1.15; const f = new THREE.Mesh(new THREE.BoxGeometry(.5, .3, .06), chainMat); f.position.y = 2.4; g.add(p, f); g.traverse(o => o.castShadow = true); scene.add(g); return g; };
const stickA = mkStick(), stickB = mkStick();

/* ================= the football ================= */
const ballMat = new THREE.MeshPhysicalMaterial({color:'#6b3412', roughness:.55, clearcoat:.3, clearcoatRoughness:.5, sheen:.3, sheenColor:new THREE.Color('#a8683a')});
function mkBall(){ const g = new THREE.Group(), b = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), ballMat); b.scale.set(.085, .085, .14); b.castShadow = true; g.add(b);
  const lace = new THREE.Mesh(new THREE.BoxGeometry(.016, .008, .08), new THREE.MeshStandardMaterial({color:'#f4f0e8', roughness:.6})); lace.position.y = .084; g.add(lace);
  for (let i=0;i<4;i++){ const c = new THREE.Mesh(new THREE.BoxGeometry(.028, .006, .005), lace.material); c.position.set(0, .086, -.03 + i*.02); g.add(c); }
  for (const z of [-.105, .105]){ const st = new THREE.Mesh(new THREE.TorusGeometry(.056, .004, 6, 24), lace.material); st.position.z = z; g.add(st); }
  return g; }
const ball = mkBall(); scene.add(ball);

/* ================= helmets ================= */
const smooth = (e0, e1, x) => { const t = clamp((x-e0)/(e1-e0), 0, 1); return t*t*(3-2*t); };
const wrapA0 = a => { while (a > Math.PI) a -= 2*Math.PI; while (a < -Math.PI) a += 2*Math.PI; return a; };
const HLIM = az => { const a = Math.abs(wrapA0(az)); const jaw = smooth(.58, .9, a), back = smooth(1.6, 3.1, a); return 1.6 + jaw*.72 - back*.14; };
function helmR(d){ const m = 2 + .9*smooth(0, -.7, d[1]); const Rr = (Math.abs(d[0])**m + Math.abs(d[1])**m + Math.abs(d[2])**m)**(-1/m); const fl = d[2] < 0 ? smooth(-.35, -.75, d[1])*smooth(0, -.8, d[2])*.08 : 0; return Rr*(1 + fl); }
const helmP = (th, az, k=1) => { const d = [Math.sin(th)*Math.sin(az), Math.cos(th), Math.sin(th)*Math.cos(az)], Rr = helmR(d)*k; return [d[0]*Rr, d[1]*Rr, d[2]*Rr]; };
function paramGeo(fn, nu, nv){ const pos = [], uv = [], idx = [];
  for (let j=0;j<=nv;j++) for (let i=0;i<=nu;i++){ const p = fn(i/nu, j/nv); pos.push(...p); uv.push(i/nu, j/nv); }
  for (let j=0;j<nv;j++) for (let i=0;i<nu;i++){ const a = j*(nu+1)+i, b = a+1, c = a+nu+2, d = a+nu+1; idx.push(a, d, b, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; }
const HS = [.128, .138, .148], HC = [0, .105, -.004];
const shellG = paramGeo((u, w) => { const az = u*2*Math.PI - Math.PI, p = helmP(w*HLIM(az), az); return [p[0]*HS[0]+HC[0], p[1]*HS[1]+HC[1], p[2]*HS[2]+HC[2]]; }, 64, 30);
const linerG = paramGeo((u, w) => { const az = u*2*Math.PI - Math.PI, p = helmP(w*HLIM(az), az, .93); return [p[0]*HS[0]+HC[0], p[1]*HS[1]+HC[1], p[2]*HS[2]+HC[2]]; }, 40, 16);
const rimG = (() => { const pts = []; for (let i=0;i<=96;i++){ const az = i/96*2*Math.PI - Math.PI, p = helmP(HLIM(az) - .02, az, 1.0); pts.push(new THREE.Vector3(p[0]*HS[0]+HC[0], p[1]*HS[1]+HC[1], p[2]*HS[2]+HC[2])); } return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 128, .007, 6, true); })();
const stripeG = (c, w, k=1.012) => paramGeo((u, t) => { const s = -2.12 + u*(2.12 + 1.5), d0 = [c + (t-.5)*w, Math.cos(s), Math.sin(s)], l = Math.hypot(...d0), d = d0.map(x => x/l), Rr = helmR(d)*k; return [d[0]*Rr*HS[0]+HC[0], d[1]*Rr*HS[1]+HC[1], d[2]*Rr*HS[2]+HC[2]]; }, 48, 3);
const STR_C = stripeG(0, .2), STR_L = stripeG(-.17, .05, 1.013), STR_R = stripeG(.17, .05, 1.013);
function maskG(cage, lo){
  const arcPt = (az, y, out) => { const p = helmP(Math.PI/2 - Math.asin(clamp((y - HC[1])/HS[1], -.95, .95)), az); return new THREE.Vector3(p[0]*HS[0]*out + HC[0], y, p[2]*HS[2]*out + HC[2]); };
  const Y = v => HC[1] + v*HS[1]/.215;
  const bar = (y0, y1, a0, a1, out, n=16) => { const o = []; for (let i=0;i<=n;i++){ const t = i/n, az = lerp(a0, a1, t), y = lerp(Y(y0), Y(y1), Math.abs(t*2-1)**2), bulge = out + .24*Math.cos(az*1.35)**2; o.push(arcPt(az, y, bulge)); } return o; };
  const vert = (az, top, bot) => { const o = []; for (let i=0;i<=6;i++){ const y = lerp(Y(top), Y(bot), i/6); o.push(arcPt(az, y, 1.0 + .24*Math.cos(az*1.35)**2 + .02*(1 - i/6))); } return o; };
  const paths = [bar(-.04, -.02, -1.12, 1.12, 1.03), bar(-.11, -.09, -1.05, 1.05, 1.02), bar(-.19, -.13, -.95, .95, 1.0)];
  if (cage) paths.push(vert(0, -.04, -.19), vert(-.5, -.04, -.18), vert(.5, -.04, -.18)); else paths.push(vert(0, -.11, -.19), vert(-.62, -.11, -.17), vert(.62, -.11, -.17));
  for (const s of [-1,1]) paths.push([arcPt(s*1.12, Y(-.04), 1.03), arcPt(s*1.08, Y(-.11), 1.02), arcPt(s*1.0, Y(-.17), 1.0)]);
  const gs = paths.map(p => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), lo ? Math.max(2, p.length) : p.length*3, lo ? .0065 : .0052, lo ? 3 : 6, false));
  return THREE.BufferGeometryUtils.mergeGeometries(gs); }
const MASK_CAGE = maskG(true), MASK_SKILL = maskG(false);
/* a much lighter helmet for people who are always far away (the sideline) */
const LOH = {shell:paramGeo((u, w) => { const az = u*2*Math.PI - Math.PI, p = helmP(w*HLIM(az), az); return [p[0]*HS[0]+HC[0], p[1]*HS[1]+HC[1], p[2]*HS[2]+HC[2]]; }, 20, 9),
  liner:paramGeo((u, w) => { const az = u*2*Math.PI - Math.PI, p = helmP(w*HLIM(az), az, .93); return [p[0]*HS[0]+HC[0], p[1]*HS[1]+HC[1], p[2]*HS[2]+HC[2]]; }, 12, 5),
  strC:stripeG(0, .2), mask:maskG(false, true)};
const CHIN = (() => { const gs = []; for (const s of [-1,1]){ const pts = []; for (let i=0;i<=8;i++){ const t = i/8, az = s*lerp(1.25, .35, t), y = lerp(HC[1] - .075, HC[1] - .13, t); const p = helmP(Math.PI/2 - Math.asin(clamp((y - HC[1])/HS[1], -.95, .95)), az); pts.push(new THREE.Vector3(p[0]*HS[0]*.97, y, p[2]*HS[2]*.93 + HC[2])); } gs.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, .006, 5)); } return THREE.BufferGeometryUtils.mergeGeometries(gs); })();
function logoTex(team){ const [c, g] = mkC(256, 256); g.translate(128, 128); g.scale(2, 2);
  if (team === 'O'){ g.fillStyle = '#3b2314'; g.beginPath(); g.arc(0,0,58,0,7); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(0,0,50,0,7); g.fill(); g.fillStyle = '#3b2314'; g.beginPath(); g.arc(0,0,43,0,7); g.fill(); g.font = `700 74px ${TF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ff4f12'; g.fillText('PR', 0, 6); }
  else { const chev = (y, w, h) => { g.beginPath(); g.moveTo(-w, y + h); g.lineTo(0, y); g.lineTo(w, y + h); g.lineTo(w, y + h + 16); g.lineTo(0, y + 16); g.lineTo(-w, y + h + 16); g.closePath(); };
    g.lineJoin = 'round'; g.lineWidth = 9; g.strokeStyle = '#15284f'; g.fillStyle = '#ffffff'; chev(-44, 50, 34); g.stroke(); g.fill(); g.fillStyle = '#ff4f12'; chev(-8, 50, 34); g.stroke(); g.fill(); }
  return ctex(c); }
const TEAMC = {
  O:{hel:glossMat('#ff4f12', {rough:.18}), stripe:glossMat('#3b2314', {rough:.2}), stripe2:glossMat('#ffffff', {rough:.2}), mask:new THREE.MeshStandardMaterial({color:'#8e959c', roughness:.3, metalness:.85}), logo:logoTex('O')},
  D:{hel:glossMat('#cfd5de', {rough:.15, metal:.35}), stripe:glossMat('#15284f', {rough:.2}), stripe2:null, mask:glossMat('#15284f', {rough:.3}), logo:logoTex('D')} };
const linerMat = new THREE.MeshStandardMaterial({color:'#17130f', roughness:.9, side:THREE.DoubleSide}), rubberMat = new THREE.MeshStandardMaterial({color:'#0c0c0d', roughness:.6});
const cupMat = glossMat('#f4f4f4', {rough:.3});
TEAMC.O.hel.side = THREE.DoubleSide; TEAMC.D.hel.side = THREE.DoubleSide;
function helmet(team, cage, visor, lo){ const K = TEAMC[team], g = new THREE.Group();
  if (lo){ g.add(new THREE.Mesh(LOH.shell, K.hel)); g.add(new THREE.Mesh(LOH.liner, linerMat)); g.add(new THREE.Mesh(LOH.strC, K.stripe)); g.add(new THREE.Mesh(LOH.mask, K.mask)); return g; }
  const sh = new THREE.Mesh(shellG, K.hel); sh.castShadow = true; sh.userData.shadow = true; g.add(sh); g.add(new THREE.Mesh(linerG, linerMat)); const rim = new THREE.Mesh(rimG, rubberMat); rim.userData.minor = true; g.add(rim);
  g.add(new THREE.Mesh(STR_C, K.stripe)); if (K.stripe2){ g.add(new THREE.Mesh(STR_L, K.stripe2)); g.add(new THREE.Mesh(STR_R, K.stripe2)); }
  const mk = new THREE.Mesh(cage ? MASK_CAGE : MASK_SKILL, K.mask); mk.castShadow = true; g.add(mk); const chin = new THREE.Mesh(CHIN, K.mask); chin.userData.minor = true; g.add(chin);
  const cup = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), cupMat); cup.scale.set(.024, .018, .015); cup.position.set(0, HC[1] - .128, .1); cup.userData.minor = true; g.add(cup);
  const lm = new THREE.MeshStandardMaterial({map:K.logo, transparent:true, roughness:.2, metalness:0, polygonOffset:true, polygonOffsetFactor:-2, depthWrite:false});
  for (const s of [-1,1]){ const p = helmP(1.35, s*Math.PI/2, 1.02), q = new THREE.Mesh(new THREE.PlaneGeometry(.085, .085), lm); q.position.set(p[0]*HS[0], p[1]*HS[1]+HC[1] + .012, p[2]*HS[2]+HC[2] - .01); q.rotation.y = s*Math.PI/2; q.userData.minor = true; g.add(q); }
  if (visor){ const v = new THREE.Mesh(paramGeo((u, w) => { const az = lerp(-.62, .62, u), y = lerp(HC[1] - .005, HC[1] - .05, w), p = helmP(Math.PI/2 - Math.asin(clamp((y - HC[1])/HS[1], -.95, .95)), az, 1.0); return [p[0]*HS[0], y, p[2]*HS[2]*1.03 + HC[2]]; }, 12, 2), new THREE.MeshPhysicalMaterial({color:'#121820', roughness:.05, metalness:.6, transparent:true, opacity:.82, side:THREE.DoubleSide})); g.add(v); }
  return g; }

/* ================= jersey numbers ================= */
const numCache = {};
function numTex(team, n){ const k = team + n; if (numCache[k]) return numCache[k]; const [c, g] = mkC(256, 256);
  g.font = `700 236px ${TF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 16;
  g.strokeStyle = team === 'O' ? '#3b2314' : '#0a1530'; g.fillStyle = team === 'O' ? '#ff4f12' : '#ffffff'; g.strokeText(n, 128, 144, 240); g.fillText(n, 128, 144, 240);
  return numCache[k] = ctex(c); }

/* ================= athletes ================= */
const KOc = {top:'#f4f1ea', bottom:'#ece3d2', sock:'#ff4f12', shoe:'#141414', glove:'#3b2314'}, KDc = {top:'#15284f', bottom:'#e9ecf1', sock:'#15284f', shoe:'#f2f2f2', glove:'#f4f4f4'};
const pool = new Map();
let QL = 2;
/* how much of each person is drawn, by quality level. Low: only the body and helmet shell cast shadows,
   and sideline players skip tiny helmet parts and cast no shadow. Medium: sideline players cast no shadow. */
function detail(root, side){ root.traverse(o => { if (!o.isMesh) return;
  o.castShadow = side ? QL >= 2 : (QL >= 1 || !!o.userData.shadow);
  if (o.userData.minor) o.visible = !side || QL >= 1; }); }
const SIDEA = [];
function athleteFor(p){
  const key = p.team + p.role + p.num + p.skin + (QL > 0 ? 'h' : 'l'); let a = pool.get(key);
  if (!a){ const big = p.role === 'OL' || p.role === 'DL', K = p.team === 'O' ? KOc : KDc;
    a = new Athlete({style:'football', build:big ? 1.13 : p.role === 'LB' || p.role === 'TE' ? 1.06 : 1, muscle:big ? .95 : 1.05, h:big ? 1.95 : p.role === 'WR' || p.role === 'CB' ? 1.86 : 1.9, skin:p.skin, ...K, sock:p.spat ? (p.team === 'O' ? '#f4f4f2' : '#15284f') : K.sock, gloves:true,
      numTex:numTex(p.team, p.num), hair:{style:'buzz', color:'#120c08'}, res:QL > 0 ? .019 : .03});
    const h = helmet(p.team, big || p.role === 'LB', p.visor); a.B.head.add(h); a.helmet = h;
    a.root.traverse(o => { if (o.isMesh){ o.castShadow = true; o.receiveShadow = true; if (o.isSkinnedMesh) o.userData.shadow = true; } });
    detail(a.root, false); scene.add(a.root); pool.set(key, a); }
  a.used = true; return a; }

/* sideline players: same athletes at low detail, posed once */
const SIDE = []; { const r = rngF(11); for (const side of [-1,1]) for (let i=0;i<18;i++){ const z = 28 + i*2.6 + r()*1.4; SIDE.push({x:side*(FW+3.2+r()*2.2), z, team: side<0 ? 'O' : 'D', skin:SKIN[Math.floor(r()*SKIN.length)], h:.96+r()*.1, yaw: side<0 ? Math.PI/2 : -Math.PI/2, n:[12,18,22,26,33,38,44,47,50,57,60,66,69,74,81,86,88,95][i]}); } }
for (const s of SIDE){ const K = s.team === 'O' ? KOc : KDc;
  const a = new Athlete({style:'football', build:1.04, h:1.9*s.h, skin:s.skin, ...K, gloves:true, numTex:numTex(s.team, String(s.n)), hair:{style:'buzz'}, res:.05});
  const h = helmet(s.team, false, false, true); a.B.head.add(h); SIDEA.push(a);
  a.pose({x:X3(s.x), z:s.z, yaw:-s.yaw, arms:[{t:[-.16,-.38,.18]},{t:[.16,-.38,.18]}], head:[.05, 0]}); if (a.numMeshes) a.numMeshes[1].visible = false; scene.add(a.root); }
/* they never move, so freeze them into a few combined meshes: about 240 fewer drawing calls every frame */
const SIDEB = bakeStatic(SIDEA.map(a => a.root), scene);

/* ---- pose: port of the original posePlayer onto the skeleton ---- */
const wrapA = a => { while (a > Math.PI) a -= 2*Math.PI; while (a < -Math.PI) a += 2*Math.PI; return a; };
function face(p){ const S = P, spd = Math.hypot(p.vx, p.vz); let tgt = p.yaw ?? (p.team==='O' ? 0 : Math.PI);
  if (p.role==='OL') tgt = 0;
  else if (p.team==='D' && p.asg && p.asg.type!=='rush' && p.asg.type!=='ret' && ['presnap','live','menu','call'].includes(S.phase) && (p.vz > -1.5 || spd < 2)) tgt = Math.PI + clamp(p.vx*.08, -.9, .9);
  else if (spd > .8) tgt = Math.atan2(p.vx, p.vz);
  p.yaw = (p.yaw ?? tgt) + wrapA(tgt - (p.yaw ?? tgt))*.18; return p.yaw; }
/* old arm angles (swing, abduction, elbow) -> hand target and pole in the new chest frame */
function armFK(s, bulk, swing, abd, el){
  const ca = Math.cos(swing), sa = Math.sin(swing), cb = Math.cos(abd), sb = Math.sin(abd), ce = Math.cos(el), se = Math.sin(el);
  /* old rx then rz on a matrix: local v -> Rx(swing) * Rz(abd) * v (engine conventions) */
  const rxv = (v, c, s2) => [v[0], v[1]*c - v[2]*s2, v[1]*s2 + v[2]*c], rzv = (v, c, s2) => [v[0]*c - v[1]*s2, v[0]*s2 + v[1]*c, v[2]];
  const up = rxv(rzv([0,-.31,0], cb, sb), ca, sa), fd = rxv(rzv(rxv([0,-.265,0], ce, se), cb, sb), ca, sa);
  const hand = [up[0]+fd[0], up[1]+fd[1], up[2]+fd[2]], k = .555/.575;
  const sx = -s*.185*bulk; /* old +x side is the athlete's right: three -x */
  return {t:[sx - hand[0]*k, .152 + hand[1]*k, hand[2]*k], pole:[-up[0]*3 - s*.1, up[1]*2 - .3, up[2]*3 - .25]};
}
function poseOf(p, a){
  const S = P, O = p.team==='O';
  const spd = Math.hypot(p.vx, p.vz), am = Math.min(1, spd/6.5), ph = p.dist*1.75, sn = Math.sin(ph), cs = Math.cos(ph);
  const pre = ['presnap','call','menu'].includes(S.phase), rushing = (p.role==='DL' || p.blitz) && !pre && ['live','air'].includes(S.phase);
  let crouch = p.cr < 1 ? (pre ? 1 : .5) : (pre && !O && p.role!=='S' ? .28 : pre && O && p.role==='WR' && p.key!=='RB' ? .22 : 0);
  if (p===S.qb && !pre) crouch = 0; if (p.kneel) crouch = 1.05; if (p.pair && !pre) crouch = Math.max(crouch, .45);
  const big = p.role==='OL' || p.role==='DL', bulk = big ? 1.13 : 1;
  const t = S.t || performance.now()/1000, idle = (1 - am)*(1 - Math.min(1, crouch)), breathe = Math.sin(t*2.1 + p.x*3)*idle;
  const yaw = face(p);
  const fall = p.fallT != null ? (f => f*f*1.35)(clamp((S.t - p.fallT)/.45, 0, 1)) : 0;
  const lean = .24*am + crouch*.9 + (rushing ? .35 : 0) + breathe*.01;
  const legs = [null, null];
  for (const s of [-1,1]){
    let sw = sn*s*(.85 + .3*am)*am, th = -sw - crouch*1.15;
    if (p.kicker && S.kickT != null && s===1){ const kd = S.t - S.kickT; if (kd > -.2 && kd < .5){ th = kd < 0 ? .9 : -Math.min(1.8, kd*9); sw = kd < 0 ? -.8 : .6; } }
    const kb = .12 + Math.max(0, -sw)*1.75*am + Math.max(0,sw)*.2 + crouch*1.5;
    legs[s === 1 ? 0 : 1] = {th, kb, ank:-(th + kb)*.85 + Math.max(0, sw)*.35*am, ab:.03*(1 - am) + (crouch > .9 ? .12 : 0)};
  }
  const ball = S.ball, catching = S.phase==='air' && ball && ball.r===p && ball.T - ball.t < .45, holds = ball && ball.held===p;
  const qbThrow = p===S.qb && S.throwT != null ? S.t - S.throwT : null;
  const arms = [null, null];
  for (const s of [-1,1]){
    let swing = -sn*s*.95*am - crouch*.55 + breathe*.015, abd = s*(.18 + am*.04) + s*(big ? .06 : 0), el = -(.4 + 1.2*am);
    if (catching){ swing = -2.7; abd = s*.12; el = -.25; }
    if (holds && s===1 && !catching){ swing = -.35; el = -1.75; abd = .12; }
    if ((p.role==='OL' || p.pair || p.blk) && !pre && (['live','air'].includes(S.phase) || p.blk)){ swing = -1.25; el = -.45; abd = s*.05; }
    if (p.team==='D' && S.carrier && S.phase==='yac' && Math.hypot(p.x - S.carrier.x, p.z - S.carrier.z) < 2.6){ swing = -1.45; el = -.5; abd = s*.25; }
    if (rushing){ swing = -1.35 + Math.sin(S.t*8 + s)*.25; el = -.35; abd = s*.1; }
    if (qbThrow != null && s===1){ if (qbThrow > -.3 && qbThrow < 0){ const k2 = (qbThrow + .3)/.3; swing = lerp(-.35, .9, k2); el = lerp(-1.75, -2.1, k2); abd = lerp(.12, .9, k2); } else if (qbThrow >= 0 && qbThrow < .4){ const k2 = qbThrow/.4; swing = lerp(-.6, -1.5, k2); el = lerp(-.4, -.15, k2); abd = lerp(.7, -.2, k2); } }
    if (qbThrow != null && s===-1 && qbThrow > -.3 && qbThrow < .4){ swing = -1.2; el = -.9; abd = -.4; }
    arms[s === 1 ? 0 : 1] = armFK(s, 1, swing, abd, el);
  }
  a.pose({x:X3(p.x), z:p.z, yaw:-yaw, fall, sway:-cs*.03*am, hipY:-crouch*.33 + Math.abs(sn)*.06*am - .05*am,
    hips:[0, -sn*.17*am, -cs*.05*am], spine:[lean*.5, sn*.15*am, cs*.02*am], chest:[lean*.5, sn*.15*am, cs*.02*am],
    head:[-lean*.75 + (catching ? -.35 : 0) + Math.abs(sn)*.03*am, -sn*.26*am], legs, arms});
  return holds && !(p===S.qb && qbThrow != null && qbThrow >= 0);
}

/* ================= first-person hands ================= */
const vm = new THREE.Scene(); vm.environment = scene.environment;
const vmSun = new THREE.DirectionalLight('#ffd2a6', 2.6); vmSun.position.set(.3, 1, -.4); vm.add(vmSun, new THREE.HemisphereLight('#9fb6e0', '#4a3a22', .6));
const vmCam = new THREE.PerspectiveCamera(60, 1, .02, 10);
const HANDS = new THREE.Group(); vm.add(HANDS);
const sleeveM = fabricMat('#2a1a0e'), gloveM = fabricMat('#3b2314', {rough:.55}), bandM = fabricMat('#ffffff');
const handParts = [-1,1].map(s => { const g = new THREE.Group(); const fa = new THREE.Mesh(new THREE.CapsuleGeometry(.07, .5, 6, 14), sleeveM); fa.name = 'fa';
  const gl = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), gloveM); gl.scale.set(.06, .045, .085); gl.name = 'gl';
  const fi = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), gloveM); fi.scale.set(.055, .03, .06); fi.name = 'fi';
  const bd = new THREE.Mesh(new THREE.CylinderGeometry(.075, .075, .06, 16), bandM); bd.name = 'bd';
  g.add(fa, gl, fi, bd); HANDS.add(g); return g; });
const vmBall = mkBall(); HANDS.add(vmBall);
function placeSeg(m, a, b){ const d = new THREE.Vector3().subVectors(b, a); m.position.copy(a).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), d.clone().normalize()); }
function hands(C){
  const S = P; HANDS.visible = false; if (!S || C.fp < .9 || S.fall || !['live','air'].includes(S.phase)) return false;
  const live = S.phase==='live', thrown = S.phase==='air', tt = thrown ? S.ball.t : 0; if (thrown && tt > .45) return false;
  const k = thrown ? Math.min(1, tt/.18) : 0;
  const gl0 = live ? [-.12,-.6,.95] : [-.26,-.68,.9], gr0 = live ? [.13,-.57,.95] : [.26,-.68,.9];
  const gr = thrown ? [lerp(gr0[0],.22,k), lerp(gr0[1],-.12,k), lerp(gr0[2],1.35,k)] : gr0, gL = thrown ? [lerp(gl0[0],-.3,k), lerp(gl0[1],-.6,k), gl0[2]] : gl0;
  const V = v => new THREE.Vector3(v[0], v[1], -v[2]);
  [[gL,-1],[gr,1]].forEach(([g, s], i) => { const H = handParts[i], el = V([s*.42, -1.15, .45]), gp = V(g);
    placeSeg(H.getObjectByName('fa'), el, gp.clone().lerp(el, .12)); placeSeg(H.getObjectByName('bd'), gp.clone().lerp(el, .2), gp.clone().lerp(el, .26));
    const glv = H.getObjectByName('gl'); glv.position.copy(gp); glv.lookAt(gp.clone().add(gp.clone().sub(el))); const fi = H.getObjectByName('fi'); fi.position.copy(gp).add(gp.clone().sub(el).normalize().multiplyScalar(.07)); fi.quaternion.copy(glv.quaternion); });
  vmBall.visible = live; vmBall.position.set(0, -.52, -1.0); vmBall.rotation.set(.1, Math.PI/2, 0, 'YXZ');
  HANDS.visible = true; return true; }

/* ================= post-processing ================= */
let composer = null, bloom = null, gtao = null, smaa = null, postOn = true;
function setupPost(){
  const rt = new THREE.WebGLRenderTarget(1, 1, {type:THREE.HalfFloatType, samples:4});
  composer = new THREE.EffectComposer(R, rt);
  composer.addPass(new THREE.RenderPass(scene, cam));
  gtao = new THREE.GTAOPass(scene, cam, 1, 1); gtao.output = THREE.GTAOPass.OUTPUT.Default; gtao.blendIntensity = .85;
  gtao.updateGtaoMaterial({radius:.6, distanceExponent:1.6, thickness:1, scale:1, samples:12}); composer.addPass(gtao);
  bloom = new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), .08, .3, 2.4); composer.addPass(bloom);
  const grade = new THREE.ShaderPass({uniforms:{tDiffuse:{value:null}, uTime:{value:0}}, vertexShader:'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader:`uniform sampler2D tDiffuse; uniform float uTime; varying vec2 vU;
      void main(){ vec2 d = vU - .5; vec3 c = texture2D(tDiffuse, vU).rgb; float ca = dot(d,d)*.004; c.r = texture2D(tDiffuse, vU + d*ca).r; c.b = texture2D(tDiffuse, vU - d*ca).b;
        c *= 1. - dot(d,d)*.45; gl_FragColor = vec4(c, 1.); }`}); composer.addPass(grade);
  composer.addPass(new THREE.OutputPass());
}
const cam = new THREE.PerspectiveCamera(60, 1, .15, 3000);
setupPost();
let pw = 0, ph = 0, pr = 1;
function resize(W, H){ const q = QL, dpr = Math.min(devicePixelRatio || 1, q >= 2 ? 2 : q === 1 ? 1.5 : 1), budget = q >= 2 ? 3.2e6 : q === 1 ? 1.6e6 : 7.5e5;
  pr = Math.min(dpr, Math.sqrt(budget/(W*H))); if (W === pw && H === ph && R.getPixelRatio() === pr) return; pw = W; ph = H;
  R.setPixelRatio(pr); R.setSize(W, H, false); composer.setPixelRatio(pr); composer.setSize(W, H); }

/* ================= frame ================= */
const tmpV = new THREE.Vector3();
let boardKey = '';
function updateBoard(){ const k = G && P && P.phase!=='menu' ? clockTxt(G.clock) + downTxt() + G.los + G.score : 'menu'; if (k === boardKey) return; boardKey = k; drawBoard(); T.info.needsUpdate = true; T.board.needsUpdate = true; }
const glowsList = (() => { const out = []; for (const t of TOWERS){ const cy = Math.cos(t.yaw), sy = Math.sin(t.yaw); for (let i=0;i<4;i++) for (let j=0;j<2;j++){ const lx = -4.5+i*3, lz = .7; out.push([t.x + cy*lx + sy*lz, 36.5+10.3+j*2.4, t.z - sy*lx + cy*lz]); } } return out; })();
const standsList = []; { const r = rngF(3); for (let i=0;i<420;i++){ const tt = r()*Math.PI*2, k = r(), up = r() < .55; const a = up ? A0+23 + k*21 : A0 + k*23, b = up ? B0+23 + k*21 : B0 + k*23, y = up ? 17.6 + k*15.4 : 2.4 + k*12.6; const p = ringP(a, b, tt); standsList.push([p[0], y + .8, p[1]]); } }
function render(now){
  G = A.G; P = A.P; const C = A.C, W = A.W, H = A.H, F = A.F;
  resize(W, H);
  updateBoard();
  su.time.value = now/1000;
  /* camera: game yaw/pitch -> three */
  const cy = Math.cos(C.yaw), sy = Math.sin(C.yaw), cpp = Math.cos(C.pitch), sp = Math.sin(C.pitch);
  cam.position.set(X3(C.x), C.y, C.z); cam.up.set(0,1,0); cam.lookAt(X3(C.x + sy*cpp), C.y - sp, C.z + cy*cpp);
  cam.fov = 2*Math.atan((H/2)/F)*180/Math.PI; cam.aspect = W/H; cam.near = C.fp > .5 ? .2 : .3; cam.updateProjectionMatrix();
  /* shadow focus follows what the camera sees */
  let fx, fz; const fwd = [sy*cpp, -sp, cy*cpp];
  if (fwd[1] < -.05){ const h = Math.min(C.y / -fwd[1], 30); fx = C.x + fwd[0]*h; fz = C.z + fwd[2]*h; } else { fx = C.x + fwd[0]*24; fz = C.z + fwd[2]*24; }
  if (C.fp > .5 && P && P.qb){ fx = P.qb.x; fz = P.qb.z + 20; }
  sun.target.position.set(X3(fx), 0, fz); sun.position.copy(sun.target.position).addScaledVector(SUN3, 80); sun.target.updateMatrixWorld();
  /* lines */
  const S = P, showLines = S && G && A.camMode !== 'menu';
  losLine.visible = !!showLines; fdLine.visible = stickA.visible = stickB.visible = !!(showLines && S.fdShow && S.fdShow < 100);
  if (showLines){ losLine.position.z = S.los; if (fdLine.visible){ fdLine.position.z = S.fdShow; stickA.position.set(X3(FW + 1.6), 0, S.fdShow); stickB.position.set(X3(FW + 1.6), 0, S.los); } }
  /* athletes */
  for (const a of pool.values()) a.used = false;
  let holder = null;
  if (S) for (const o of S.all){
    if (S.phase==='call' && !(o.role==='OL' || o.role==='DL')) continue;
    const a = athleteFor(o); const hide = o===S.qb && C.fp > .5; a.root.visible = !hide; if (hide) continue;
    if (poseOf(o, a)) holder = a;
  }
  for (const a of pool.values()) if (!a.used) a.root.visible = false;
  /* ball */
  const b = S && S.ball; ball.visible = true;
  if (b && b.kick && !b.held){ ball.position.set(X3(b.x), b.y, b.z); ball.rotation.set(b.live ? now/70 : -.3, 0, 0, 'YXZ'); }
  else if (b && !b.held){ const vx = b.ex - b.sx, vz = b.ez - b.sz, s2 = Math.min(1, b.t/b.T), dy = (lerp(2.1,1.3,s2+.01) + b.arc*4*(s2+.01)*(1-s2-.01)) - b.y;
    const yw = Math.atan2(vx, vz), pit = b.free ? now/120 : -Math.atan2(dy*100, Math.hypot(vx,vz)/b.T);
    ball.position.set(X3(b.x), b.y, b.z); ball.rotation.set(pit, -yw, -now/40, 'YXZ'); }
  else if (!b && S && ['presnap','call'].includes(S.phase)){ ball.position.set(X3(S.bx), .085, S.los - .25); ball.rotation.set(0, 0, Math.PI/2, 'YXZ'); }
  else if (holder){ const fo = holder.B.R_fore; fo.updateWorldMatrix(true, false); ball.position.copy(fo.localToWorld(tmpV.set(-.1, -.225, .085))); fo.getWorldQuaternion(ball.quaternion); ball.rotateX(Math.PI/2 - .25); }
  else ball.visible = false;
  crowdMat.emissiveIntensity = .12 + A.cheer*.12;
  const fp = hands(C);
  if (postOn && composer){ composer.passes[1].enabled = QL >= 2; composer.render(); } else R.render(scene, cam);
  if (fp){ R.autoClear = false; R.clearDepth(); vmCam.fov = cam.fov; vmCam.aspect = cam.aspect; vmCam.updateProjectionMatrix(); R.render(vm, vmCam); R.autoClear = true; }
}
function setQuality(q){ QL = clamp(q, 0, 2); postOn = QL >= 1; const sm = QL >= 2 ? 4096 : QL === 1 ? 2048 : 1024; sun.shadow.mapSize.set(sm, sm); for (const a of pool.values()) detail(a.root, false); for (const m of SIDEB.children) m.castShadow = QL >= 2 && m.userData.cast; if (sun.shadow.map){ sun.shadow.map.dispose(); sun.shadow.map = null; } pw = 0; }
if (document.fonts && document.fonts.ready) Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 2500))]).then(() => { try { const old = T.field; T.field = ctex(fieldCanvas()); T.field.flipY = false; fieldMat.map = T.field; fieldMat.needsUpdate = true; old.dispose(); T.wall.image = wallCanvas(); T.wall.needsUpdate = true; T.ribbon.image = ribbonCanvas(); T.ribbon.needsUpdate = true; boardKey = ''; for (const k in numCache){ numCache[k].dispose(); } } catch(e){} });
return {render, glows:glowsList, stands:standsList, SUN:SUNG, setQuality, getQuality: () => QL, dbg:{scene, R, sun, SIDEA, SIDEB}};
}
