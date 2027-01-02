/* Pocket Read: Caddie. You carry the bag; the golfer hits what you hand him. Three.js, procedural course. */
import * as THREE from '../vendor/three.bundle.js';
import {Athlete, primeBodies, surfaceNets, sdEll, sdRoundCone} from '../shared/athlete.js?v=7f424101';
await primeBodies('bodies/'); /* pre-made bodies: a first visit skips seconds of mesh building */
if (window.CG_READY) await window.CG_READY; /* CrazyGames build: wait for the portal SDK, so saves come from it */

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a)*t;
const smooth = (a, b, x) => { const t = clamp((x - a)/(b - a), 0, 1); return t*t*(3 - 2*t); };
const YD = 1.0936, FT = 3.2808;
const yd = m => Math.round(m*YD), ft = m => m*FT;
/* saves: the browser's storage, or on CrazyGames the portal's own (it survives the iframe and follows a signed-in player) */
const CGD = window.CG && window.CG.data && typeof window.CG.data.getItem === 'function' ? window.CG.data : null;
if (CGD){ try { if (CGD.getItem('pocketread.golf.__cg') == null){ for (let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); if (k && k.startsWith('pocketread.golf.') && CGD.getItem(k) == null) CGD.setItem(k, localStorage.getItem(k)); } CGD.setItem('pocketread.golf.__cg', '1'); } } catch(e){} }
const SAVE = CGD || {getItem: k => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v)};
const store = {get(k, d){ try { const v = SAVE.getItem('pocketread.golf.' + k); return v == null ? d : JSON.parse(v); } catch(e){ return d; } }, set(k, v){ try { SAVE.setItem('pocketread.golf.' + k, JSON.stringify(v)); } catch(e){} }};
const cgBreak = f => window.cgAd ? window.cgAd('midgame', f) : f(); /* an ad break on the portal, nothing elsewhere */
function rngF(seed){ let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s/4294967296; }; }
const hashS = str => { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const gauss = r => { let u = 0, v = 0; while (!u) u = r(); v = r(); return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v); };

/* value noise */
function mkNoise(seed){ const r = rngF(seed), P = new Float32Array(512); for (let i=0;i<512;i++) P[i] = r();
  const h = (x, y) => P[((x*73856093) ^ (y*19349663)) & 511];
  const n = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf*xf*(3-2*xf), v = yf*yf*(3-2*yf);
    return lerp(lerp(h(xi,yi), h(xi+1,yi), u), lerp(h(xi,yi+1), h(xi+1,yi+1), u), v)*2 - 1; };
  return (x, y, oct = 4) => { let a = 0, f = 1, s = 0, t = 0; for (let i=0;i<oct;i++){ a += n(x*f + i*17.3, y*f - i*9.1)*(f === 1 ? 1 : 1/f); t += 1/f; f *= 2; } return a/t; }; }

/* ===== the bag: stock carries in yards, tour launch angle and spin rpm ===== */
const CLUBS = [
  {k:'Dr', n:'Driver', c:282, la:10.9, rpm:2686, cl:.16, sp:.0, len:1.12, wood:1, roll:.5, sd:.06},
  {k:'3W', n:'3 wood', c:245, la:9.4, rpm:3655, cl:.17, sp:.05, len:1.07, wood:1, roll:.45, sd:.055},
  {k:'5W', n:'5 wood', c:232, la:10.2, rpm:4350, cl:.18, sp:.08, len:1.04, wood:1, roll:.4, sd:.05},
  {k:'4H', n:'4 hybrid', c:222, la:10.8, rpm:4437, cl:.19, sp:.1, len:1.0, wood:1, roll:.36, sd:.05},
  {k:'5i', n:'5 iron', c:200, la:12.1, rpm:5361, cl:.2, sp:.14, len:.97, roll:.32, sd:.045},
  {k:'6i', n:'6 iron', c:188, la:14.1, rpm:6231, cl:.21, sp:.17, len:.96, roll:.28, sd:.043},
  {k:'7i', n:'7 iron', c:176, la:16.3, rpm:7097, cl:.22, sp:.2, len:.95, roll:.24, sd:.04},
  {k:'8i', n:'8 iron', c:164, la:18.1, rpm:7998, cl:.23, sp:.24, len:.94, roll:.2, sd:.038},
  {k:'9i', n:'9 iron', c:151, la:20.4, rpm:8647, cl:.24, sp:.28, len:.93, roll:.16, sd:.037},
  {k:'PW', n:'Pitching wedge', c:138, la:24.2, rpm:9304, cl:.25, sp:.33, len:.92, roll:.12, sd:.036},
  {k:'GW', n:'Gap wedge', c:124, la:27.5, rpm:9700, cl:.26, sp:.37, len:.91, roll:.1, sd:.036},
  {k:'SW', n:'Sand wedge', c:109, la:31, rpm:10100, cl:.27, sp:.42, len:.9, roll:.08, sd:.037},
  {k:'LW', n:'Lob wedge', c:92, la:35, rpm:10400, cl:.28, sp:.46, len:.89, roll:.06, sd:.04},
  {k:'Pt', n:'Putter', c:0, la:0, cl:0, sp:0, len:.86, putter:1}];
const SWINGS = [{k:'full', n:'Full', p:1, d:'stock'}, {k:'sting', n:'Stinger', p:.9, la:-6, cl:.6, spn:.5, d:'low runner'}, {k:'knock', n:'Knockdown', p:.93, la:-4, cl:.75, spn:.8, d:'low'},
  {k:'34', n:'¾', p:.84, la:2, d:'84%'}, {k:'half', n:'Pitch', p:.62, la:4, d:'½ swing'}, {k:'punch', n:'Punch out', p:.42, la:-9, cl:.4, spn:.3, d:'under trees'},
  {k:'chip', n:'Chip', p:.32, la:-2, cl:.6, d:'short'}, {k:'bump', n:'Bump & run', p:.24, la:-10, cl:.4, spn:.25, d:'rolls out'}, {k:'flop', n:'Flop', p:.4, la:18, cl:1.15, spn:1.5, d:'high, soft'},
  {k:'splash', n:'Splash', p:.5, la:12, cl:.9, spn:1.1, d:'bunker', sand:1}];
const SHAPES = [{k:'str', n:'Straight', t:0}, {k:'draw', n:'Draw', t:-.26, d:'right to left'}, {k:'fade', n:'Fade', t:.24, d:'left to right'}, {k:'hook', n:'Hook', t:-.6, d:'big draw'}, {k:'slice', n:'Slice', t:.58, d:'big fade'}];
const HEIGHTS = [{k:'low', n:'Low', la:-3.5, cl:.88, spn:.85}, {k:'mid', n:'Stock', la:0, cl:1, spn:1}, {k:'high', n:'High', la:3.5, cl:1.12, spn:1.15}];
const FIXH = ['flop', 'splash', 'bump', 'punch', 'sting'];
/* one shot call = swing type + height, as the physics sees it */
function shotSpec(sw, ht){ ht = ht || HEIGHTS[1]; if (FIXH.includes(sw.k)) ht = HEIGHTS[1];
  return {k:sw.k + ht.k, n:sw.n, p:sw.p, la:(sw.la || 0) + ht.la, cl:(sw.cl || 1)*ht.cl, spn:(sw.spn || 1)*ht.spn, base:sw.k}; }
/* how far a curve bends off its start line on flat ground, so the golfer can aim it to finish on target: returns [start yaw, peak offset as a share of carry] */
const SHP = new Map();
function shapeAim(v, la, rpm, tilt){ const key = v.toFixed(1) + '|' + la.toFixed(3) + '|' + Math.round(rpm) + '|' + tilt; if (SHP.has(key)) return SHP.get(key);
  const f = flatFly(v, la, rpm, tilt, 1), xs = f.pts.map(p => [p[0], p[2]]), yaw = -Math.atan2(f.z, f.x); let pk = 0; for (const [a, b] of xs){ const o = b + Math.tan(yaw)*a; if (Math.abs(o) > Math.abs(pk)) pk = o; }
  const r = [yaw, f.x > 1 ? pk/f.x : 0, xs]; SHP.set(key, r); return r; }
const PACES = [{k:'die', n:'Die it', e:.25}, {k:'firm', n:'Firm', e:.6}, {k:'charge', n:'Charge', e:1.1}];

/* lies: 0 rough 1 fairway 2 green 3 sand 4 water 5 tee 6 fringe 7 deep rough */
const LIE = ['Rough', 'Fairway', 'Green', 'Bunker', 'Water', 'Tee', 'Fringe', 'Deep rough'];
const SURF = { /* restitution, tangential keep, rolling decel m/s², stop slope accel */
  0:{e:.2, k:.72, kn:.024, dec:3.2, st:1.4, hop:.35}, 1:{e:.36, k:.93, kn:.014, dec:1.9, st:.5, hop:.35}, 2:{e:.24, k:.88, kn:.035, dec:.5, st:.16, back:1}, 3:{e:.02, k:.05, kn:0, dec:9, st:3},
  4:{e:0, k:0, kn:0, dec:20, st:9}, 5:{e:.36, k:.93, kn:.014, dec:1.9, st:.5, hop:.35}, 6:{e:.26, k:.9, kn:.03, dec:.85, st:.3, back:1}, 7:{e:.1, k:.5, kn:.03, dec:5, st:2}};

/* ======================= course generation ======================= */
function makeHole(seed, par, num, lenMul = 1, sp = null, th = null){
  const r = rngF(seed), N = mkNoise(seed + 7); th = th || {}; const ex = sp ? sp[3] : {};
  const Lyd = (sp ? sp[1] : par === 3 ? 140 + r()*70 : par === 4 ? 345 + r()*100 : 490 + r()*75)*lenMul, L = Lyd/YD;
  /* centre line with doglegs */
  const ctrl = [[0, 0]]; let dir = (r() - .5)*.12, x = 0, z = 0;
  const legs = par === 3 ? [L] : par === 4 ? [L*(.56 + r()*.12), 0] : [L*(.42 + r()*.08), L*(.3 + r()*.06), 0]; if (sp && par === 4 && sp[2].length === 2) legs.splice(0, 2, L*.42, L*.3, 0);
  if (par > 3) legs[legs.length-1] = L - legs.slice(0, -1).reduce((a, b) => a + b, 0);
  for (let i=0;i<legs.length;i++){ x += Math.sin(dir)*legs[i]; z += Math.cos(dir)*legs[i]; ctrl.push([x, z]); const rt = (r() < .5 ? -1 : 1)*(.12 + r()*.35)*(par === 3 ? 0 : 1); dir += sp ? -(sp[2][i] || 0) : rt; }
  /* resample to 4 m with Catmull-Rom */
  const CL = [];
  for (let i=0;i<ctrl.length-1;i++){ const p0 = ctrl[Math.max(0,i-1)], p1 = ctrl[i], p2 = ctrl[i+1], p3 = ctrl[Math.min(ctrl.length-1,i+2)], seg = Math.hypot(p2[0]-p1[0], p2[1]-p1[1]), n = Math.max(2, Math.ceil(seg/4));
    for (let j=0;j<n;j++){ const t = j/n, t2 = t*t, t3 = t2*t; const f = (a, b, c, d) => .5*((2*b) + (-a + c)*t + (2*a - 5*b + 4*c - d)*t2 + (-a + 3*b - 3*c + d)*t3); CL.push([f(p0[0],p1[0],p2[0],p3[0]), f(p0[1],p1[1],p2[1],p3[1])]); } }
  CL.push(ctrl[ctrl.length-1]);
  const CS = [0]; for (let i=1;i<CL.length;i++) CS.push(CS[i-1] + Math.hypot(CL[i][0]-CL[i-1][0], CL[i][1]-CL[i-1][1]));
  const Ltot = CS[CS.length-1];
  const G = CL[CL.length-1], gd = (() => { const a = CL[CL.length-4], b = G; const l = Math.hypot(b[0]-a[0], b[1]-a[1]); return [(b[0]-a[0])/l, (b[1]-a[1])/l]; })();
  const H = {num, par, seed, L:Ltot, CL, CS, G, gd, N, r};
  H.fw = par === 3 ? 0 : 26 + r()*14; H.fwStart = par === 3 ? 1e9 : 150/YD + r()*30; H.fwEnd = Ltot - 22;
  H.roughW = 15 + r()*10;
  H.ga = 14 + r()*6; H.gb = 10 + r()*4; /* green half-axes: along, across */
  H.elev = (r() - .45)*18*(par === 3 ? .8 : 1);
  const sa = r()*Math.PI*2, sm = .008 + r()*.022; H.gslope = [Math.cos(sa)*sm, Math.sin(sa)*sm];
  H.tier = {x:(r() - .5)*H.gb, z:(r() - .5)*H.ga, a:(r() - .5)*.5, s:4 + r()*4};
  /* pin inside green */
  { let px, pz, k = 0; do { const u = (r()*2 - 1)*.65, v = (r()*2 - 1)*.65; px = G[0] + gd[0]*u*H.ga + gd[1]*v*H.gb; pz = G[1] + gd[1]*u*H.ga - gd[0]*v*H.gb; } while (++k < 20 && false); H.pin = [px, pz]; }
  H.tee = [0, 0];
  /* bunkers */
  H.bunk = [];
  const atS = (s, d) => { let i = 0; while (i < CS.length-2 && CS[i+1] < s) i++; const t = (s - CS[i])/Math.max(.001, CS[i+1]-CS[i]), a = CL[i], b = CL[i+1], dx = b[0]-a[0], dz = b[1]-a[1], l = Math.hypot(dx, dz) || 1; return [lerp(a[0],b[0],t) + dz/l*d, lerp(a[1],b[1],t) - dx/l*d, dx/l, dz/l]; };
  H.atS = atS;
  if (par > 3){ const n = 1 + Math.floor(r()*3); for (let i=0;i<n;i++){ const s = (215 + r()*60)/YD, side = r() < .5 ? -1 : 1, p = atS(Math.min(s, Ltot - 80), side*(H.fw/2 + 2 - r()*7)); H.bunk.push({x:p[0], z:p[1], a:6 + r()*7, b:4 + r()*3, rot:Math.atan2(p[2], p[3]) + (r()-.5)*.6}); }
    if (par === 5){ const p = atS(Ltot - 90 - r()*40, (r()<.5?-1:1)*(H.fw/2 - 2)); H.bunk.push({x:p[0], z:p[1], a:7 + r()*6, b:4 + r()*2, rot:Math.atan2(p[2], p[3])}); } }
  { const n = 1 + Math.floor(r()*3), used = []; for (let i=0;i<n;i++){ let ang; do { ang = (r()*2 - 1)*2.2; } while (used.some(u => Math.abs(u - ang) < .9)); used.push(ang);
      const ca = Math.cos(ang), sa2 = Math.sin(ang), ex = -ca*(H.ga + 4.5), ey = sa2*(H.gb + 4.5);
      H.bunk.push({x:G[0] + gd[0]*ex + gd[1]*ey, z:G[1] + gd[1]*ex - gd[0]*ey, a:4 + r()*3.5, b:2.6 + r()*1.6, rot:Math.atan2(gd[0], gd[1]) + ang + Math.PI/2, gs:1}); } }
  /* water */
  H.water = [];
  const wr = r();
  if (wr < .3 && par === 3){ const p = atS(Ltot*(.35 + r()*.2), (r()-.5)*10); H.water.push({x:p[0], z:p[1], a:16 + r()*10, b:30 + r()*14, rot:Math.atan2(p[2], p[3])}); }
  else if (wr < .42 && par > 3){ const side = r() < .5 ? -1 : 1, p = atS((200 + r()*70)/YD, side*(H.fw/2 + 14)); H.water.push({x:p[0], z:p[1], a:34 + r()*20, b:13 + r()*6, rot:Math.atan2(p[2], p[3])}); }
  else if (wr < .55 && par === 5){ const p = atS(Ltot - 110 - r()*30, 0); H.water.push({x:p[0], z:p[1], a:12 + r()*5, b:40, rot:Math.atan2(p[2], p[3])}); H.fwStart2 = true; }
  if (sp){ const toS = s => s < 0 ? Ltot + s/YD : s/YD, gang = deg => -deg*Math.PI/180;
    if (ex.fw) H.fw = ex.fw; if (ex.g){ H.ga = ex.g[0]; H.gb = ex.g[1]; { let k = 0; const u = (r()*2 - 1)*.55, v = (r()*2 - 1)*.55; H.pin = [G[0] + gd[0]*u*H.ga + gd[1]*v*H.gb, G[1] + gd[1]*u*H.ga - gd[0]*v*H.gb]; } }
    if (ex.el != null) H.elev = ex.el; if (ex.fws != null) H.fwStart = ex.fws/YD;
    const gB = b => { const ang = gang(b.g), ca = Math.cos(ang), sa2 = Math.sin(ang), k = b.k ?? 4.5, ex2 = -ca*(H.ga + k), ey = sa2*(H.gb + k);
      return {x:G[0] + gd[0]*ex2 + gd[1]*ey, z:G[1] + gd[1]*ex2 - gd[0]*ey, a:b.a, b:b.b, rot:Math.atan2(gd[0], gd[1]) + ang + Math.PI/2, gs:1, pot:b.pot}; };
    const fB = b => { const p = atS(Math.min(toS(b.s), Ltot - 30), -b.d); return {x:p[0], z:p[1], a:b.a, b:b.b, rot:Math.atan2(p[2], p[3]) + (b.r || 0), pot:b.pot}; };
    if (ex.b) H.bunk = ex.b.map(b => b.g != null ? gB(b) : fB(b));
    if (ex.pots || th.potsAll){ const n = ex.pots ?? 2; if (th.potsAll && !ex.b) H.bunk = H.bunk.filter(b => b.gs).map(b => ({...b, a:Math.min(b.a, 3.2), b:Math.min(b.b, 2.6), pot:1}));
      for (let i=0;i<n;i++){ const s = (190 + r()*Math.max(60, Lyd - 230))/YD, p = atS(Math.min(s, Ltot - 40), (r() - .5)*H.fw*.9); H.bunk.push({x:p[0], z:p[1], a:1.8 + r()*1.2, b:1.6 + r()*.8, rot:r()*3, pot:1}); } }
    if (ex.w || ex.o || th.noWater) H.water = [];
    for (const w of ex.w || []){
      if (w.isl){ H.water.push({x:G[0], z:G[1], a:H.ga + 17, b:H.gb + 17, rot:Math.atan2(gd[0], gd[1]), island:1}); continue; }
      if (w.creek != null){ const p = atS(toS(w.creek), -(w.d || 0)); H.water.push({x:p[0], z:p[1], a:w.w/2, b:w.len/2, rot:Math.atan2(p[2], p[3])}); continue; }
      const p = atS(Math.min(toS(w.s), Ltot + 10), -w.d); H.water.push({x:p[0], z:p[1], a:w.a, b:w.b, rot:Math.atan2(p[2], p[3]) + (w.r || 0)}); }
    if (ex.o){ const [side, s, off] = ex.o, R = 600, s0 = toS(s); const p = side ? atS(s0, -side*(off + R)) : atS(s0 + off + R, 0); H.water.push({x:p[0], z:p[1], a:R, b:R, rot:0, ocean:1}); }
    H.stadium = !!ex.stadium; }
  H.theme = th;
  /* grid: 1 m */
  let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9; for (const p of CL){ mnx = Math.min(mnx, p[0]); mxx = Math.max(mxx, p[0]); mnz = Math.min(mnz, p[1]); mxz = Math.max(mxz, p[1]); }
  const M = 120; H.x0 = Math.floor(mnx - M); H.z0 = Math.floor(mnz - 60); H.nx = Math.ceil(mxx + M - H.x0); H.nz = Math.ceil(mxz + 70 - H.z0);
  const nx = H.nx, nz = H.nz, S = new Float32Array(nx*nz), D = new Float32Array(nx*nz);
  const coarse = []; for (let i=0;i<CL.length;i+=3) coarse.push(i);
  for (let j=0;j<nz;j++) for (let i=0;i<nx;i++){ const px = H.x0 + i, pz = H.z0 + j; let bi = 0, bd = 1e18;
    for (const c of coarse){ const dx = px - CL[c][0], dz = pz - CL[c][1], d = dx*dx + dz*dz; if (d < bd){ bd = d; bi = c; } }
    let best = 1e18, bs = 0, bdd = 0;
    for (let k = Math.max(0, bi - 4); k < Math.min(CL.length - 1, bi + 4); k++){ const a = CL[k], b = CL[k+1], ex = b[0]-a[0], ez = b[1]-a[1], l2 = ex*ex + ez*ez || 1, t = clamp(((px-a[0])*ex + (pz-a[1])*ez)/l2, 0, 1), qx = a[0] + ex*t - px, qz = a[1] + ez*t - pz, d = qx*qx + qz*qz;
      if (d < best){ best = d; const l = Math.sqrt(l2); bs = CS[k] + t*l; bdd = ((px-a[0])*ez - (pz-a[1])*ex)/l; } }
    const ix = j*nx + i; S[ix] = bs; D[ix] = bdd; }
  H.S = S; H.D = D;
  /* heights and classes */
  const ell = (o, x, z) => { const dx = x - o.x, dz = z - o.z, c = Math.cos(o.rot), s = Math.sin(o.rot), u = (dx*s + dz*c)/o.a, v = (dx*c - dz*s)/o.b; return Math.sqrt(u*u + v*v); };
  const gq = (x, z) => { const dx = x - G[0], dz = z - G[1], u = (dx*gd[0] + dz*gd[1])/H.ga, v = (dx*gd[1] - dz*gd[0])/H.gb; return Math.sqrt(u*u + v*v); };
  H.ell = ell; H.gq = gq;
  const gH0 = H.elev + .6;
  const greenH = (x, z) => { const dx = x - G[0], dz = z - G[1], t = H.tier; const tx = G[0] + gd[0]*t.z + gd[1]*t.x, tz = G[1] + gd[1]*t.z - gd[0]*t.x;
    return gH0 + H.gslope[0]*dx + H.gslope[1]*dz + t.a*Math.exp(-((x-tx)**2 + (z-tz)**2)/(t.s*t.s)); };
  H.greenH = greenH;
  const h = new Float32Array(nx*nz), cls = new Uint8Array(nx*nz);
  const baseY = (ix, px, pz) => { const s = S[ix], ad = Math.abs(D[ix]), trend = H.elev*smooth(Ltot*.15, Ltot*.95, s);
    const inFw = s > H.fwStart && s < H.fwEnd ? 1 - smooth(H.fw/2 - 3, H.fw/2 + 6, ad) : 0, amp = lerp(1.25, .4, inFw)*(1 + smooth(H.fw/2 + 20, H.fw/2 + 60, ad)*1.4);
    return trend + N(px/90, pz/90, 3)*3.2*amp*(th.hills || 1) + N(px/22, pz/22, 2)*.5*amp*(th.bumps || 1) + N(px/7, pz/7, 1)*.08; };
  /* the tee box sits on the ground around it, a little raised: never sunk below the land in front (it was a fixed
     height, which on hilly holes left the tee in a pit and the drive hit its wall) */
  const teeY = (() => { let mx = -1e9, sum = 0, n = 0; for (let dz = -12; dz <= 30; dz += 3) for (let dx = -6; dx <= 6; dx += 3){ const i = Math.round(H.tee[0] + dx - H.x0), j = Math.round(H.tee[1] + dz - H.z0); if (i < 0 || j < 0 || i >= nx || j >= nz) continue;
      const y = baseY(j*nx + i, H.x0 + i, H.z0 + j); sum += y; n++; if (dz > 4) mx = Math.max(mx, y); } const avg = n ? sum/n : .5; return Math.max(avg, mx - .6) + .35; })();
  for (let j=0;j<nz;j++) for (let i=0;i<nx;i++){ const ix = j*nx + i, px = H.x0 + i, pz = H.z0 + j, s = S[ix], d = D[ix], ad = Math.abs(d);
    const inFw = s > H.fwStart && s < H.fwEnd ? 1 - smooth(H.fw/2 - 3, H.fw/2 + 6, ad) : 0;
    let y = baseY(ix, px, pz);
    /* tee box */
    const tl = Math.abs(px - H.tee[0]) < 7 && pz > H.tee[1] - 14 && pz < H.tee[1] + 6;
    const tw = 1 - smooth(0, 6, Math.max(Math.abs(px - H.tee[0]) - 6, -(pz - H.tee[1] + 13), pz - H.tee[1] - 5));
    y = lerp(y, teeY, tw);
    /* green */
    const q = gq(px, pz), gw = 1 - smooth(1.0, 1.55, q);
    y = lerp(y, greenH(px, pz) - smooth(1.0, 1.5, q)*.35, gw);
    let c = ad < (H.fw/2 + 1.5*N(px/9, pz/9, 1)) && inFw > .3 ? 1 : 0;
    if (c === 0 && ad > H.fw/2 + H.roughW*.6 + N(px/30, pz/30)*5 && (par === 3 || s > 60)) c = 7;
    if (s < 40 && ad < 18 && par > 3 && !tl) c = c === 7 ? 0 : c;
    if (tl) c = 5;
    if (q < 1.25 + N(px/6, pz/6, 1)*.05) c = q < 1 ? 2 : 6;
    for (const b of H.bunk){ const e = ell(b, px, pz); if (e < 1.3){ const n = N(px/4 + b.x, pz/4, 1)*.08; if (e < 1 + n){ const u = Math.max(0, 1 - e*e); y -= (b.pot ? 1.35 : .8)*Math.pow(u, b.pot ? .35 : .55) + .08; c = 3; } else y += (b.pot ? .32 : b.gs ? .28 : .14)*(1 - smooth(1 + n, 1.3, e)); } }
    for (const w of H.water){ const e = ell(w, px, pz); if (w.ocean){ if (e < 1.006) y -= 10*(1 - smooth(.996, 1.006, e)); continue; } if (w.island && q < 1.45) continue; const keep = w.island ? 1 : smooth(1.35, 2.3, q); if (e < 1.5){ y -= 2.6*keep*Math.pow(Math.max(0, 1 - e*e/2.25), .7); } }
    h[ix] = y; cls[ix] = c; }
  /* soften sudden kinks in the ground (where shaping pieces meet) so a ball never runs into a hidden step; bunkers, pond edges and sea cliffs keep their shape */
  { const keepIt = new Uint8Array(nx*nz);
    for (let j=0;j<nz;j++) for (let i=0;i<nx;i++){ const px = H.x0 + i, pz = H.z0 + j, ix = j*nx + i;
      if (cls[ix] === 3 || cls[ix] === 5 || H.bunk.some(b => ell(b, px, pz) < 1.4) || H.water.some(w => ell(w, px, pz) < (w.ocean ? 1.06 : 1.05))) keepIt[ix] = 1; }
    for (let it=0; it<4; it++){ const h2 = h.slice();
      for (let j=1;j<nz-1;j++) for (let i=1;i<nx-1;i++){ const ix = j*nx + i; if (keepIt[ix]) continue;
        const a = h2[ix - 1], b = h2[ix + 1], c = h2[ix - nx], d = h2[ix + nx], y0 = h2[ix], k = Math.max(Math.abs(a + b - 2*y0), Math.abs(c + d - 2*y0));
        if (k > .22) h[ix] = y0 + ((a + b + c + d)/4 - y0)*Math.min(1, (k - .22)/.4 + .35); } }
    /* no walls: limit how steep the ground can get between neighbouring yards (bunkers, ponds and sea cliffs keep their shape) */
    const MS = .55; for (let it=0; it<24; it++){ let moved = 0;
      for (let j=0;j<nz;j++) for (let i=0;i<nx;i++){ const ix = j*nx + i; if (keepIt[ix]) continue;
        for (const jx of [i + 1 < nx ? ix + 1 : -1, j + 1 < nz ? ix + nx : -1]){ if (jx < 0 || keepIt[jx]) continue; const d = h[jx] - h[ix];
          if (d > MS || d < -MS){ const e = (Math.abs(d) - MS)*.5*Math.sign(d); h[ix] += e; h[jx] -= e; moved++; } } }
      if (!moved) break; } }
  /* water level per pond: rim height - .35 */
  for (const w of H.water){ let mn = 1e9; if (w.ocean){ for (let j=0;j<nz;j+=2) for (let i=0;i<nx;i+=2){ const e = ell(w, H.x0 + i, H.z0 + j); if (e > 1.006 && e < 1.03) mn = Math.min(mn, h[j*nx + i]); } w.lvl = (mn < 1e8 ? mn : 0) - 6.5;
      for (let j=0;j<nz;j++) for (let i=0;i<nx;i++){ const ix = j*nx + i; const hx = H.x0 + i, hz = H.z0 + j, sz = Math.max(w.a, w.b)*1.7, inPlane = Math.abs(hx - w.x) < sz && Math.abs(hz - w.z) < sz;
        /* the sea is drawn as a big flat plane: anything below its surface is in the sea, and the shore just above it stays dry */
        if (inPlane && h[ix] < w.lvl + .05 && (cls[ix] === 2 || cls[ix] === 6)) h[ix] = w.lvl + .12; else if (inPlane && h[ix] < w.lvl + .05) cls[ix] = 4; else if (cls[ix] === 4 && h[ix] >= w.lvl + .05) cls[ix] = 0; } continue; }
    for (let k=0;k<64;k++){ const a = k/64*Math.PI*2, c = Math.cos(w.rot), s2 = Math.sin(w.rot), u = Math.cos(a)*w.a*1.5, v = Math.sin(a)*w.b*1.5, px = w.x + u*s2 + v*c, pz = w.z + u*c - v*s2; mn = Math.min(mn, sampleArr(H, h, px, pz)); } w.lvl = mn - .3;
    for (let j=0;j<nz;j++) for (let i=0;i<nx;i++){ const ix = j*nx + i; if (h[ix] < w.lvl && ell(w, H.x0 + i, H.z0 + j) < 1.5 && cls[ix] !== 2 && cls[ix] !== 6) cls[ix] = 4; }
    /* dry ground (greens, fringes, banks) never sits under the water surface: lift it just above the pond's level */
    for (let j=0;j<nz;j++) for (let i=0;i<nx;i++){ const ix = j*nx + i; if (cls[ix] === 4) continue; const e = ell(w, H.x0 + i, H.z0 + j); if (e < 1.6 && h[ix] < w.lvl + .18) h[ix] = w.lvl + .18; } }
  /* last pass, no walls on playable ground: two neighbouring yards of grass can't differ by more than MS2.
     sand, water and the sea cliffs keep their shape; then anything that sank under a pond or the sea is lifted back above it */
  { const MS2 = .6, kp = c => c === 3 || c === 4, cliff = new Uint8Array(nx*nz);
    for (const w of H.water) if (w.ocean) for (let j=0;j<nz;j++) for (let i=0;i<nx;i++){ const e = ell(w, H.x0 + i, H.z0 + j); if (e > .985 && e < 1.012) cliff[j*nx + i] = 1; }
    for (let it=0; it<30; it++){ let moved = 0;
      for (let j=0;j<nz;j++) for (let i=0;i<nx;i++){ const ix = j*nx + i; if (kp(cls[ix]) || cliff[ix]) continue;
        for (const jx of [i + 1 < nx ? ix + 1 : -1, j + 1 < nz ? ix + nx : -1]){ if (jx < 0 || kp(cls[jx]) || cliff[jx]) continue; const d = h[jx] - h[ix];
          if (d > MS2 || d < -MS2){ const e = (Math.abs(d) - MS2)*.5*Math.sign(d); h[ix] += e; h[jx] -= e; moved++; } } }
      if (!moved) break; }
    for (const w of H.water){ if (w.lvl == null) continue;
      for (let j=0;j<nz;j++) for (let i=0;i<nx;i++){ const ix = j*nx + i; if (cls[ix] === 4) continue; const e = ell(w, H.x0 + i, H.z0 + j);
        if (w.ocean){ if (e < 1.6 && h[ix] < w.lvl + .12) h[ix] = w.lvl + .12; } else if (e < 1.6 && h[ix] < w.lvl + .18) h[ix] = w.lvl + .18; } } }
  H.h = h; H.cls = cls;
  /* trees */
  H.trees = [];
  for (let z = H.z0 + 4; z < H.z0 + nz - 4; z += 5.5) for (let x = H.x0 + 4; x < H.x0 + nx - 4; x += 5.5){
    const px = x + (r()-.5)*5, pz = z + (r()-.5)*5, ix = Math.floor(pz - H.z0)*nx + Math.floor(px - H.x0), s = S[ix], ad = Math.abs(D[ix]), cl = cls[ix];
    if (cl !== 0 && cl !== 7) continue;
    if (gq(px, pz) < 2.6 || Math.hypot(px, pz) < 26) continue;
    if (H.water.some(w => ell(w, px, pz) < (w.ocean ? 1.015 : 1.7)) || H.bunk.some(b => ell(b, px, pz) < 1.8)) continue;
    const edge = H.fw/2 + H.roughW + (par === 3 ? 6 : 0) + N(px/40, pz/40)*7;
    const p = ad < edge ? 0 : ad < edge + 25 ? .5 : ad < edge + 60 ? .55 : .25;
    if (s < 0 && ad < 30) continue;
    if (r() < p*(th.trees ?? 1)) H.trees.push({x:px, z:pz, y:sampleArr(H, h, px, pz), kind:r() < (th.pine ?? .35) ? 1 : 0, s:(.8 + r()*.55)*(th.scrub ? .55 : 1)*(th.pine > .7 ? 1.25 : 1), rot:r()*6.28, c:r()});
  }
  /* flowering bushes around tees and greens */
  if (th.flowers){ const spot = (cx, cz, rad, n) => { for (let i=0;i<n;i++){ const a = r()*6.28, rr = rad + r()*10, x = cx + Math.cos(a)*rr, z = cz + Math.sin(a)*rr, ix = Math.floor(z - H.z0)*nx + Math.floor(x - H.x0);
      if (ix < 0 || ix >= nx*nz || (cls[ix] !== 0 && cls[ix] !== 7) || H.water.some(w => ell(w, x, z) < 1.3) || H.bunk.some(b => ell(b, x, z) < 1.6)) continue;
      /* never in the line of play from the tee */
      { const dx = G[0] - H.tee[0], dz = G[1] - H.tee[1], dl = Math.hypot(dx, dz) || 1, ax = x - H.tee[0], az = z - H.tee[1], fw = (ax*dx + az*dz)/dl, sd = Math.abs(ax*dz - az*dx)/dl; if (fw > -3 && sd < 9 + fw*.35) continue; }
      H.trees.push({x, z, y:sampleArr(H, h, x, z), kind:2, s:.7 + r()*.5, rot:r()*6.28, c:r()}); } };
    spot(H.tee[0], H.tee[1] - 4, 20, 26); spot(G[0], G[1], Math.max(H.ga, H.gb)*1.9 + 8, 34);
  }
  H.treeGrid = new Map(); for (const t of H.trees){ const k = Math.floor(t.x/10) + ',' + Math.floor(t.z/10); if (!H.treeGrid.has(k)) H.treeGrid.set(k, []); H.treeGrid.get(k).push(t); }
  H.height = (x, z) => sampleArr(H, h, x, z);
  H.lie = (x, z) => { const i = Math.round(x - H.x0), j = Math.round(z - H.z0); if (i < 0 || j < 0 || i >= nx || j >= nz) return 7; return cls[j*nx + i]; };
  H.grad = (x, z) => { const e = .5; return [(H.height(x + e, z) - H.height(x - e, z))/(2*e), (H.height(x, z + e) - H.height(x, z - e))/(2*e)]; };
  H.inBounds = (x, z) => x > H.x0 + 6 && z > H.z0 + 6 && x < H.x0 + nx - 6 && z < H.z0 + nz - 6;
  H.sd = (x, z) => { const i = clamp(Math.round(x - H.x0), 0, nx-1), j = clamp(Math.round(z - H.z0), 0, nz-1); return [S[j*nx+i], D[j*nx+i]]; };
  H.yards = Math.round(Ltot*YD);
  return H;
}
function sampleArr(H, a, x, z){ const fx = clamp(x - H.x0, 0, H.nx - 1.001), fz = clamp(z - H.z0, 0, H.nz - 1.001), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, n = H.nx;
  return lerp(lerp(a[j*n+i], a[j*n+i+1], u), lerp(a[(j+1)*n+i], a[(j+1)*n+i+1], u), v); }

/* ======================= tour courses =======================
   Original courses in the style of famous tour venues. Each hole: [par, yards, dogleg turns (+ = right, radians), extras].
   extras: b bunkers ({s yards from tee, d metres right, a, b} or {g degrees round the green, + = right, 0 = short}), w water
   ({s, d, a, b} pond | {creek:s, w, len} | {isl:1}), o ocean [side +1 right / -1 left / 0 behind, s yards, offset metres],
   g [green half-length, half-width], el rise to the green (m), fw fairway width, pots n pot bunkers, stadium */
const COURSES = {
  magnolia:{n:'Magnolia Pines National', short:'Magnolia Pines', nine:9, th:{hills:1.7, trees:1.35, pine:.85, flowers:1, rough:[.29,.47,.17], deep:[.42,.3,.16], sand:[.86,.84,.8]},
    desc:'Rolling pines, flowering bushes, a creek through the back nine. Fast, sloping greens.',
    holes:[[4,445,[.25],{}], [5,575,[-.35,0],{}], [4,350,[0],{b:[{s:240,d:-12,a:6,b:4},{s:250,d:-4,a:5,b:3},{s:262,d:6,a:5,b:3}]}], [3,240,[],{b:[{g:0,a:7,b:3},{g:-60,a:4,b:3}]}],
      [4,495,[-.25],{b:[{s:310,d:-16,a:8,b:5}]}], [3,180,[],{el:-12, b:[{g:-30,a:5,b:3}]}], [4,450,[0],{fw:24, b:[{g:0,a:6,b:3},{g:60,a:4,b:3},{g:-60,a:4,b:3},{g:180,a:5,b:2.5}]}],
      [5,570,[0,0],{el:12}], [4,460,[-.3],{el:8}], [4,495,[-.4],{el:-16, b:[]}], [4,520,[-.15],{b:[{g:60,a:4,b:3}], w:[{s:-28,d:-30,a:30,b:16}]}],
      [3,155,[],{g:[7,15], w:[{creek:-21,w:8,len:140}], b:[{g:0,a:6,b:2.2,k:3.2},{g:165,a:5,b:2.5},{g:-150,a:4,b:2.5}]}],
      [5,545,[-.55],{b:[{g:150,a:5,b:3},{g:-160,a:5,b:3}], w:[{s:340,d:-36,a:110,b:7},{creek:-24,w:7,len:80}]}], [4,440,[.2],{b:[]}],
      [5,550,[0,0],{b:[{g:150,a:5,b:3}], w:[{s:-24,d:0,a:11,b:32}]}], [3,170,[],{el:-3, b:[{g:70,a:5,b:3},{g:150,a:4,b:3}], w:[{s:85,d:-20,a:75,b:20}]}],
      [4,440,[0],{}], [4,465,[.3],{el:14, b:[{s:300,d:-14,a:9,b:5},{s:320,d:-9,a:7,b:4},{g:-20,a:6,b:3},{g:40,a:4,b:3}]}]]},
  ponte:{n:'Ponte Palms Stadium', short:'Ponte Palms', nine:9, th:{palms:1, hills:.55, trees:1.0, pine:.3, rough:[.22,.4,.13], deep:[.26,.36,.13], sand:[.85,.82,.72]},
    desc:'Flat Florida stadium course. Water almost everywhere, and the island green at 17.',
    holes:[[4,420,[.15],{w:[{s:250,d:32,a:60,b:12}]}], [5,530,[-.2,0],{}], [3,175,[],{w:[{s:80,d:-16,a:30,b:10}]}], [4,380,[0],{w:[{s:-30,d:-24,a:40,b:14}]}],
      [4,470,[0],{}], [4,390,[.2],{w:[{s:200,d:-30,a:50,b:12}]}], [4,445,[0],{}], [3,235,[],{}], [5,585,[.2,-.1],{w:[{creek:310,w:10,len:120}]}],
      [4,425,[0],{}], [5,560,[-.2,.2],{w:[{s:420,d:-32,a:80,b:20}]}], [4,300,[-.1],{w:[{s:-10,d:-32,a:40,b:12}]}], [3,180,[],{w:[{s:120,d:-22,a:40,b:14}]}],
      [4,480,[-.2],{w:[{s:260,d:-36,a:90,b:14}]}], [4,450,[0],{}], [5,525,[0,-.2],{w:[{s:-30,d:34,a:60,b:16}]}],
      [3,137,[],{g:[11,10], el:0, w:[{isl:1}], b:[{g:-35,a:3,b:2,k:2.2}]}], [4,465,[-.3],{w:[{s:230,d:-36,a:195,b:16}]}]]},
  pacific:{n:'Pacific Bluffs Links', short:'Pacific Bluffs', nine:0, th:{hills:1.1, trees:.75, pine:.55, rough:[.27,.38,.15], deep:[.33,.36,.16], sand:[.82,.76,.62]},
    desc:'Clifftop holes along the ocean, tiny greens and sea wind. The short 7th plays to a green over the surf.',
    holes:[[4,380,[.3],{}], [5,510,[0,0],{}], [4,400,[-.35],{}], [4,330,[0],{o:[1,190,26]}], [3,195,[],{o:[1,110,30]}], [5,520,[0,.15],{el:10, o:[1,300,28]}],
      [3,106,[],{el:-9, g:[8,8], o:[1,100,13], b:[{g:-60,a:4,b:2.5},{g:0,a:3,b:2},{g:150,a:3,b:2}]}], [4,425,[.1],{o:[1,330,18]}], [4,500,[0],{o:[1,250,26]}], [4,445,[0],{o:[1,250,26]}],
      [4,390,[0],{}], [3,200,[],{}], [4,445,[0],{}], [5,580,[.3,-.2],{}], [4,395,[0],{}], [4,400,[0],{}],
      [3,180,[],{g:[7,16], o:[-1,190,18], b:[{g:0,a:8,b:2.5},{g:170,a:4,b:2.5}]}], [5,545,[-.12,-.12],{o:[-1,300,24]}]]},
  strand:{n:'Old Strand Links', short:'Old Strand', nine:9, wind:1.5, th:{hills:.75, bumps:2.2, trees:.03, pine:0, potsAll:1, noWater:1, rough:[.4,.43,.2], deep:[.5,.47,.25], sand:[.74,.66,.5]},
    desc:'Treeless seaside links. Golden fescue, deep pot bunkers, firm ground and wind.',
    holes:[[4,375,[0],{fw:62, w:[{creek:-26,w:5,len:90}]}], [4,450,[.1],{fw:48, pots:3}], [4,395,[.1],{fw:44, pots:3}], [4,480,[0],{fw:40, pots:4}], [5,570,[-.1,.1],{fw:52, pots:4}],
      [4,410,[0],{fw:44, pots:2}], [4,370,[-.2],{fw:46, pots:3}], [3,175,[],{pots:2}], [4,350,[0],{fw:60, pots:2}], [4,385,[0],{fw:50, pots:2}], [3,175,[],{b:[{g:-20,a:3,b:2.5,pot:1,k:2}]}],
      [4,345,[0],{fw:48, pots:5}], [4,465,[.1],{fw:44, pots:3}], [5,615,[0,.15],{fw:50, pots:4}], [4,455,[0],{fw:46, pots:2}], [4,420,[.1],{fw:40, pots:3}],
      [4,495,[.35],{fw:40, pots:2, b:[{g:-40,a:3,b:2.6,pot:1,k:2}]}], [4,357,[0],{fw:78, b:[]}]]},
  saguaro:{n:'Saguaro Stadium Club', short:'Saguaro', nine:9, th:{hills:.8, trees:.35, pine:0, scrub:1, rough:[.6,.5,.36], deep:[.55,.45,.32], sand:[.9,.86,.76]},
    desc:'Desert target golf. Bright sand, cactus country and the loudest par 3 in golf.',
    holes:[[4,410,[0],{}], [4,415,[-.15],{}], [5,555,[.2,0],{}], [3,185,[],{}], [4,470,[0],{}], [4,430,[.25],{}], [3,215,[],{w:[{s:120,d:-22,a:40,b:12}]}], [4,470,[-.2],{}], [4,415,[0],{}],
      [4,400,[0],{}], [4,470,[.2],{w:[{s:-20,d:-30,a:50,b:16}]}], [3,195,[],{}], [5,575,[-.2,.1],{}], [4,490,[0],{}],
      [5,553,[-.15,0],{w:[{s:-22,d:-32,a:45,b:20}]}], [3,163,[],{stadium:1, b:[{g:-40,a:5,b:3},{g:40,a:5,b:3}]}], [4,332,[0],{w:[{s:-12,d:-28,a:40,b:14}]}], [4,442,[.2],{w:[{s:245,d:-34,a:100,b:14}]}]]}
};
const COURSE_KEYS = Object.keys(COURSES);
/* which holes a round plays: 18 = all, 9 = the course's signature nine */
function courseHoles(key, n){ const C = COURSES[key]; const idx = n === 18 ? [...Array(18).keys()] : [...Array(9).keys()].map(i => i + C.nine); return idx; }

/* ======================= ball physics ======================= */
const KD = .00478, KL = .0191, BR = .0214, CUP = .054;
const windAt = (W, y) => { const f = clamp(.45 + y/35, .45, 1.15); return [W[0]*f, W[1]*f]; };
/* aerodynamics fitted to tour launch-monitor averages: drag and lift from the spin parameter S = r*omega/v, slow spin decay */
const AERO = {ka:.5*1.204*Math.PI*BR*BR/.04593, cd0:.2635, cdS:.134, cdv:.146, a:.63, b:.586, cmax:.324, tau:35};
function aeroCoef(S, v){ return [AERO.cd0 + AERO.cdS*S + AERO.cdv*(45 - v)/45, Math.min(AERO.cmax, AERO.a*Math.pow(Math.max(S, 0), AERO.b))]; }
/* one flight step: v = velocity relative to the air, w = backspin rad/s, tilt = spin-axis tilt (+ = fade), returns acceleration */
function aeroAcc(rx, ry, rz, w, tilt){ const sp = Math.hypot(rx, ry, rz) || 1e-6, ux = rx/sp, uy = ry/sp, uz = rz/sp, [cd, cl] = aeroCoef(BR*w/sp, sp);
  let nx = -uy*ux, ny = 1 - uy*uy, nz = -uy*uz; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
  const cx = uy*nz - uz*ny, cy = uz*nx - ux*nz, cz = ux*ny - uy*nx, ct = Math.cos(tilt), st = Math.sin(tilt), D = AERO.ka*cd*sp*sp, L = AERO.ka*cl*sp*sp;
  return [-D*ux + L*(nx*ct + cx*st), -9.81 - D*uy + L*(ny*ct + cy*st), -D*uz + L*(nz*ct + cz*st)]; }
const RPS = rpm => rpm*Math.PI/30;
/* flat-ground flight in the shot's own frame (x forward, z = golfer's right): for calibration, previews and shaping */
function flatFly(v, la, rpm, tilt = 0, rec = 0){ let x = 0, y = 0, z = 0, vx = v*Math.cos(la), vy = v*Math.sin(la), vz = 0, w = RPS(rpm), t = 0, apex = 0; const dt = 1/200, out = rec ? [[0, 0, 0]] : null;
  while (t < 15){ const a = aeroAcc(vx, vy, vz, w, tilt); vx += a[0]*dt; vy += a[1]*dt; vz += a[2]*dt; x += vx*dt; y += vy*dt; z += vz*dt; t += dt; w *= Math.exp(-dt/AERO.tau); if (y > apex) apex = y; if (out) out.push([x, y, z]); if (y < 0 && vy < 0) break; }
  return {x, z, apex, t, land:Math.atan2(-vy, Math.hypot(vx, vz)), pts:out}; }
function flatCarry(v, la, rpm){ return flatFly(v, la, rpm).x; }
function flatTraj(v, la, rpm){ return flatFly(v, la, rpm, 0, 1).pts.filter((p, i) => i % 2 === 0).map(p => [p[0], p[1]]); }
const CAL = new Map();
/* spin for a club and shot: full swings carry the club's spin, part swings less */
function shotRpm(club, sw){ return club.rpm*(sw.spn || 1)*(.55 + .45*Math.min(1, sw.p)); }
function speedFor(club, sw){ const key = club.k + sw.k; if (CAL.has(key)) return CAL.get(key);
  const la = (club.la + (sw.la || 0))*Math.PI/180, rpm = shotRpm(club, sw), want = club.c*sw.p/YD; let lo = 3, hi = 95;
  for (let i=0;i<34;i++){ const m = (lo + hi)/2; if (flatCarry(m, la, rpm) < want) lo = m; else hi = m; }
  const v = (lo + hi)/2; CAL.set(key, v); return v; }

/* full shot simulation: flight, trees, bounces, roll, cup. Returns a recorded path for playback. */
function simulate(H, start, v, o){
  const pts = [], ev = []; let x = start[0], y = start[1], z = start[2], vx = v[0], vy = v[1], vz = v[2], t = 0, rec = 0, mode = o.roll ? 'roll' : 'air', bounces = 0, w = RPS(o.rpm || 0), landed = null, res = null, landRpm = 0, landAng = 0;
  const dt = 1/240, push = () => pts.push([x, y, z, t]);
  push();
  const W = o.wind, tilt = o.tilt || 0; for (const tr of H.trees) tr.hit = 0;
  while (t < 40 && !res){
    if (mode === 'air'){
      const gy = H.height(x, z), wa = windAt(W, y - gy), a = aeroAcc(vx - wa[0], vy, vz - wa[1], bounces ? 0 : w, tilt);
      vx += a[0]*dt; vy += a[1]*dt; vz += a[2]*dt; x += vx*dt; y += vy*dt; z += vz*dt; t += dt; w *= Math.exp(-dt/AERO.tau);
      /* trees */
      const tk = H.treeGrid.get(Math.floor(x/10) + ',' + Math.floor(z/10));
      if (tk) for (const tr of tk){ const d = Math.hypot(x - tr.x, z - tr.z), top = tr.y + (tr.kind ? 14 : 11)*tr.s, base = tr.y + (tr.kind ? 2.5 : 3.2)*tr.s, rad = (tr.kind ? 3 : 4.2)*tr.s*(tr.kind ? clamp((top - y)/(top - base), .2, 1) : 1);
        if (y < top && y > base && d < rad*.8 && !tr.hit){ tr.hit = 1; if (o.r() < .75){ const k = .12 + o.r()*.15, a = o.r()*6.28; vx = vx*k + Math.cos(a)*1.5; vz = vz*k + Math.sin(a)*1.5; vy = Math.min(vy, 0)*.3; ev.push({t, type:'tree'}); } }
        else if (y <= base && d < .45*tr.s && !tr.hit){ tr.hit = 1; vx = -vx*.12; vz = -vz*.12; vy = Math.min(vy, 0); ev.push({t, type:'tree'}); } }
      const lie = H.lie(x, z), pond = lie === 4 ? H.water.find(w2 => H.ell(w2, x, z) < 1.5) : null;
      if (pond && y <= pond.lvl + BR){ y = pond.lvl; push(); ev.push({t, type:'splash'}); res = {type:'water', x, z, y, landed:landed || [x, z]}; break; }
      if (!H.inBounds(x, z)){ res = {type:'ob', x, z, y}; break; }
      if (y <= H.height(x, z) + BR){
        y = H.height(x, z) + BR; const g = H.grad(x, z); let nx2 = -g[0], ny2 = 1, nz2 = -g[1]; const l = Math.hypot(nx2, ny2, nz2); nx2 /= l; ny2 /= l; nz2 /= l;
        const vn = vx*nx2 + vy*ny2 + vz*nz2, tx = vx - vn*nx2, ty = vy - vn*ny2, tz = vz - vn*nz2, S = SURF[lie];
        if (!landed){ landed = [x, z, lie, t]; landRpm = w*30/Math.PI; landAng = Math.atan2(-vn, Math.hypot(tx, ty, tz))*180/Math.PI; ev.push({t, type:'land', lie, rpm:landRpm, ang:landAng}); }
        if (lie === 3){ ev.push({t, type:'sand'}); res = {type:'stop', x, z, y}; break; }
        /* impact: the ball slides and grips (rolling = 5/7 rule), soft turf soaks up steep landings, backspin can check it or pull it back */
        const an = Math.abs(vn), vt = Math.hypot(tx, ty, tz) || 1e-6, kf = Math.max(.05, S.k - S.kn*an); let v2 = kf*(5*vt - 2*BR*w)/7;
        if (!S.back && v2 < 0) v2 = 0; if (S.back) v2 = Math.max(v2, -2.2);
        const e = S.e*Math.max(.3, 1 - an/45), q = v2/vt; vx = tx*q - vn*nx2*e; vy = ty*q - vn*ny2*e; vz = tz*q - vn*nz2*e; w = -v2/BR; bounces++;
        if (an*e < 1.1 || bounces > 6){ mode = 'roll'; vy = 0;
          /* a high-spinning, steep shot onto a green checks and can zip back */
          if (S.back && landRpm > 6500 && landAng > 40){ const h = Math.hypot(vx, vz), d = Math.min(1, (landRpm - 6500)/4000)*2.6; if (h > 1e-4){ const n2 = Math.max(-1.6, h - d)/h; vx *= n2; vz *= n2; } } }
      }
    } else {
      const lie = H.lie(x, z), S = SURF[lie], g = H.grad(x, z), sp = Math.hypot(vx, vz), gx = -7.007*g[0], gz = -7.007*g[1];
      if (lie === 4){ const pond = H.water.find(w2 => H.ell(w2, x, z) < 1.5); ev.push({t, type:'splash'}); res = {type:'water', x, z, y:pond ? pond.lvl : y, landed:landed || [x, z]}; break; }
      if (!H.inBounds(x, z)){ res = {type:'ob', x, z, y}; break; }
      if (sp < .04 && Math.hypot(gx, gz) < S.st){ res = {type:'stop', x, z, y:H.height(x, z) + BR}; break; }
      const d = (S.dec + (S.hop || 0)*Math.max(0, sp - 4))*(sp > 1e-4 ? 1 : 0); /* a fast ball hops and skids through the grass, so it slows harder */
      vx += (gx - d*vx/(sp || 1))*dt; vz += (gz - d*vz/(sp || 1))*dt;
      if (sp < .04 && Math.hypot(vx, vz) > sp + .02 && Math.hypot(gx, gz) < S.st){ vx = vz = 0; }
      x += vx*dt; z += vz*dt; y = H.height(x, z) + BR; t += dt;
      /* a ball that has stopped moving is stopped, even if the slope keeps it trembling in place */
      if (o.stX == null || Math.hypot(x - o.stX, z - o.stZ) > .008){ o.stX = x; o.stZ = z; o.stT = t; } else if (t - o.stT > 1.5){ res = {type:'stop', x, z, y:H.height(x, z) + BR}; break; }
      const pd = Math.hypot(x - H.pin[0], z - H.pin[1]);
      if (pd < CUP && !o.noCup){ const s2 = Math.hypot(vx, vz); if (s2 < 1.55){ ev.push({t, type:'cup'}); const cx = H.pin[0], cz = H.pin[1], top = H.cupTop != null ? H.cupTop : H.height(cx, cz), floor = top - .102 + BR, Rin = CUP - BR*.98; let vy2 = 0, settle = 0;
          for (let k = 0; k < 480 && settle < 30; k++){ vy2 -= 9.81*dt; x += vx*dt; z += vz*dt; y = Math.min(y + vy2*dt, top + BR);
            const ox = x - cx, oz = z - cz, rr = Math.hypot(ox, oz); if (rr > Rin){ const nx = ox/rr, nz = oz/rr, vn = vx*nx + vz*nz; if (vn > 0){ vx -= 1.35*vn*nx; vz -= 1.35*vn*nz; vx *= .8; vz *= .8; } x = cx + nx*Rin; z = cz + nz*Rin; }
            if (y < floor){ y = floor; if (vy2 < -.12) vy2 = -vy2*.28; else vy2 = 0; vx *= .9; vz *= .9; }
            if (y <= floor + 1e-4 && Math.abs(vy2) < .01 && Math.hypot(vx, vz) < .03) settle++; t += dt; if (k % 2 === 0) push(); }
          push(); res = {type:'holed', x, z, y}; break; }
        else if (!o.lipped){ o.lipped = 1; ev.push({t, type:'lip'}); const a = (o.r() - .5)*.6, c = Math.cos(a), s3 = Math.sin(a); const nvx = (vx*c - vz*s3)*.8, nvz = (vx*s3 + vz*c)*.8; vx = nvx; vz = nvz; } }
    }
    if (t >= rec){ push(); rec += 1/60; }
  }
  if (!res) res = {type:'stop', x, z, y};
  if (pts[pts.length-1][3] < t) pts.push([res.x, res.y, res.z, t]);
  return {pts, ev, res, landed, T:pts[pts.length-1][3]};
}
const COARSE = matchMedia && matchMedia('(pointer: coarse)').matches;

/* ======================= renderer ======================= */
const canvas = $('gl');
const R = new THREE.WebGLRenderer({canvas, antialias:false, powerPreference:'high-performance', stencil:false});
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); setTimeout(() => { if (R.getContext().isContextLost() && window.__glLost) window.__glLost(); }, 2500); });
R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = .9; R.outputColorSpace = THREE.SRGBColorSpace;
R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(50, 1, .1, 6000);
const SUN = new THREE.Vector3(.86, .42, -.12).normalize();
const FOGC = new THREE.Color('#9fb6c4');
scene.fog = new THREE.FogExp2(FOGC, .00042);
const sky = new THREE.Sky(); sky.scale.setScalar(5000); sky.material.fragmentShader = sky.material.fragmentShader.replace('760.0 * sundisc', '22.0 * sundisc');
const su = sky.material.uniforms; su.turbidity.value = 2.8; su.rayleigh.value = 1.4; su.mieCoefficient.value = .0028; su.mieDirectionalG.value = .8; su.sunPosition.value.copy(SUN);
su.cloudOn = {value:1}; sky.material.fragmentShader = 'uniform float cloudOn;\n' + sky.material.fragmentShader.replace('cloudCoverage > 0.0 )', 'cloudCoverage > 0.0 && cloudOn > 0.5 )'); su.cloudCoverage.value = .55; su.cloudDensity.value = .55; su.cloudElevation.value = .55; su.cloudScale.value = .00016;
scene.add(sky);
function buildEnv(){ const pm = new THREE.PMREMGenerator(R), es = new THREE.Scene(), sk = new THREE.Sky(); sk.scale.setScalar(5000); for (const k in su) if (sk.material.uniforms[k]) sk.material.uniforms[k].value = su[k].value; sk.material.uniforms.showSunDisc.value = 0; es.add(sk);
  const gnd = new THREE.Mesh(new THREE.CircleGeometry(4000, 32), new THREE.MeshBasicMaterial({color:'#2e4a22'})); gnd.rotation.x = -Math.PI/2; gnd.position.y = -2; es.add(gnd);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(300, 300, 50, 48, 1, true), new THREE.MeshBasicMaterial({color:'#1d3318', side:THREE.BackSide})); ring.position.y = 22; es.add(ring);
  scene.environment = pm.fromScene(es, 0, .1, 8000).texture; scene.environmentIntensity = .55; pm.dispose(); }
buildEnv();
const sun = new THREE.DirectionalLight('#fff0d8', 3.5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
const shc = sun.shadow.camera; shc.near = 1; shc.far = 400; shc.left = -55; shc.right = 55; shc.top = 55; shc.bottom = -55; sun.shadow.bias = -.0003; sun.shadow.normalBias = .05; sun.shadow.radius = window.__shr ?? 10; /* soft shadow edges: no razor-cut tree shadows on the grass */
scene.add(sun, sun.target);
scene.add(new THREE.HemisphereLight('#bcd3f0', '#3a4a22', .22));
const mkC = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };

/* shared GLSL noise */
const GLN = `
  float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x), mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x), f.y); }
  float fbm(vec2 p){ return vn(p)*.5 + vn(p*2.03)*.25 + vn(p*4.1)*.125 + vn(p*8.3)*.0625; }
  vec3 s2l(vec3 c){ return pow(c, vec3(2.2)); }`;

/* ---------- terrain ---------- */
const TU = {uCls:{value:null}, uBox:{value:new THREE.Vector4()}, uTime:{value:0}, uRough:{value:new THREE.Vector3(.25,.37,.13)}, uDeep:{value:new THREE.Vector3(.29,.33,.14)}, uSand:{value:new THREE.Vector3(.76,.67,.5)}, uCup:{value:new THREE.Vector3(0, -1e4, 0)}};
const terrMat = new THREE.MeshStandardMaterial({color:'#ffffff', roughness:.95, metalness:0});
terrMat.onBeforeCompile = sh => {
  Object.assign(sh.uniforms, TU);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix*vec4(transformed,1.)).xyz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
    varying vec3 vWp; uniform sampler2D uCls; uniform vec4 uBox; uniform float uTime; uniform vec3 uRough; uniform vec3 uDeep; uniform vec3 uSand; uniform float uWet; uniform vec3 uCup;` + GLN)
  .replace('#include <map_fragment>', `
    if (length(vWp.xz - uCup.xz) < ${CUP.toFixed(4)} && abs(vWp.y - uCup.y) < .4) discard;
    vec2 jit = vec2(vn(vWp.xz*.9) - .5, vn(vWp.xz*.9 + 17.) - .5)*.45 + vec2(vn(vWp.xz*3.3) - .5, vn(vWp.xz*3.3 + 5.) - .5)*.14; vec2 cuv = (vWp.xz + jit - uBox.xy + .5)/uBox.zw; vec4 K = texture2D(uCls, cuv);
    float dist = length(vWp - cameraPosition), near = 1. - smoothstep(3., 40., dist);
    float n1 = fbm(vWp.xz*.06), n2 = fbm(vWp.xz*.45), n3 = vn(vWp.xz*3.1), bAA = 1. - smoothstep(.35, 1., max(length(fwidth(vWp.xz*55.)), 0.)), blade = mix(.5, vn(vWp.xz*vec2(48., 17.))*.6 + vn(vWp.xz*vec2(17., 52.) + 5.)*.4, bAA);
    vec3 rough = s2l(uRough)*(.78 + .4*n1)*(.9 + .2*n2); rough = mix(rough, s2l(uRough*vec3(1.4,1.03,1.3)), smoothstep(.55,.8,n1)*.45);
    vec3 deep = s2l(uDeep)*(.8 + .35*n2);
    rough = mix(rough, deep, smoothstep(.5, .9, K.a)*(1. - K.r)*(1. - K.g));
    float stripe = smoothstep(.38, .62, K.a);
    vec3 fair = s2l(vec3(.33,.52,.18))*(.9 + .14*n1 + .08*n2)*mix(.93, 1.06, stripe);
    vec3 fringe = s2l(vec3(.31,.5,.18))*(.92 + .1*n2);
    vec3 grn = s2l(vec3(.31,.56,.2))*(.94 + .08*n1 + .04*n2)*mix(.95, 1.05, stripe);
    float nr2 = 1. - smoothstep(2., 16., dist), rkp = dot(vWp.xz, vec2(.83, .56))*24. + vn(vWp.xz*.35)*9., rk = sin(rkp)*(1. - smoothstep(.25, .9, fwidth(rkp))), gr = mix(.5, vn(vWp.xz*120.), 1. - smoothstep(.35, 1., length(fwidth(vWp.xz*120.))));
    vec3 sand = s2l(uSand*vec3(.93, .84, .7))*(.66 + .2*n1 + .12*n2 + .06*n3)*(1. + rk*.04*nr2 + (gr - .5)*.1*near); sand *= mix(.72, 1., smoothstep(.45, .95, K.b));
    float sEdge = smoothstep(.22, .4, K.b)*(1. - smoothstep(.48, .66, K.b));
    vec3 c = rough;
    float fw = smoothstep(.15, .9, K.r), fr = smoothstep(.45, .75, K.r)*(1. - smoothstep(.75, .95, K.r));
    c = mix(c, fair, fw); c = mix(c, fringe, fr*(1. - K.g)); c = mix(c, grn, smoothstep(.3, .8, K.g)); float lip = smoothstep(.06, .26, K.b)*(1. - smoothstep(.3, .42, K.b)); c = mix(c, deep*.72, lip*.7); c = mix(c, sand, smoothstep(.35, .7, K.b)); c = mix(c, s2l(vec3(.36, .3, .2))*.5, sEdge*.8);
    float grassy = 1. - smoothstep(.3, .7, K.b);
    c *= 1. + (blade - .5)*.16*near*grassy*(1. - .7*K.g) + (n3 - .5)*.05;
    c *= 1. - .3*uWet; diffuseColor.rgb = c;`)
  .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
    roughnessFactor = mix(.92, .8, smoothstep(.3,.8,K.g)); roughnessFactor = mix(roughnessFactor, 1., smoothstep(.35,.7,K.b)); roughnessFactor = mix(roughnessFactor, .9, uWet*.6);`)
  .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
    { float b1 = mix(.5, vn(vWp.xz*vec2(48., 17.) + 2.), bAA), b2 = mix(.5, vn(vWp.xz*vec2(17., 50.) + 7.), bAA);
      vec3 pn = vec3((b1 - .5)*.35*near*grassy, 0., (b2 - .5)*.35*near*grassy) + vec3((vn(vWp.xz*1.7) - .5)*.25*(1. - grassy), 0., (vn(vWp.xz*1.7 + 9.) - .5)*.25*(1. - grassy)) + vec3(.83, 0., .56)*cos(dot(vWp.xz, vec2(.83, .56))*24. + vn(vWp.xz*.35)*9.)*.18*nr2*(1. - grassy);
      normal = normalize(normal + (viewMatrix*vec4(pn, 0.)).xyz); }`);
};
let terrLo = null, terrain = null, holeObjs = new THREE.Group(); scene.add(holeObjs);
function buildTerrain(H){
  if (terrain){ terrain.geometry.dispose(); holeObjs.remove(terrain); } if (terrLo){ terrLo.geometry.dispose(); holeObjs.remove(terrLo); }
  /* a coarse copy of the ground, used only inside pond reflections */
  { const st = 4, nx = Math.floor((H.nx - 1)/st) + 1, nz = Math.floor((H.nz - 1)/st) + 1, pos = new Float32Array(nx*nz*3), idx = [];
    for (let j=0;j<nz;j++) for (let i=0;i<nx;i++){ const k = (j*nx + i)*3; pos[k] = H.x0 + i*st; pos[k+1] = H.h[(j*st)*H.nx + i*st]; pos[k+2] = H.z0 + j*st; }
    for (let j=0;j<nz-1;j++) for (let i=0;i<nx-1;i++){ const a = j*nx + i, b = a + 1, c = a + nx, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    terrLo = new THREE.Mesh(g, terrMat); terrLo.visible = false; holeObjs.add(terrLo); }
  const st = QL >= 2 ? 1 : 2; H.meshSt = st; const nx = Math.floor((H.nx - 1)/st) + 1, nz = Math.floor((H.nz - 1)/st) + 1, pos = new Float32Array(nx*nz*3), idx = [];
  for (let j=0;j<nz;j++) for (let i=0;i<nx;i++){ const k = (j*nx + i)*3, x = H.x0 + i*st, z = H.z0 + j*st; pos[k] = x; pos[k+1] = H.h[(j*st)*H.nx + i*st]; pos[k+2] = z; }
  for (let j=0;j<nz-1;j++) for (let i=0;i<nx-1;i++){ const a = j*nx + i, b = a + 1, c = a + nx, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  /* skirt the edges down so the far ground plane meets it */
  terrain = new THREE.Mesh(g, terrMat); terrain.receiveShadow = true; holeObjs.add(terrain);
  /* class texture */
  const data = new Uint8Array(H.nx*H.nz*4);
  for (let j=0;j<H.nz;j++) for (let i=0;i<H.nx;i++){ const ix = j*H.nx + i, c = H.cls[ix], o = ix*4, s = H.S[ix], px = H.x0 + i, pz = H.z0 + j;
    let r = 0, gg = 0, b = 0, a = 0;
    if (c === 1){ r = 255; a = Math.floor(s/11) % 2 ? 255 : 0; }
    else if (c === 5){ r = 255; a = Math.floor(pz/3) % 2 ? 255 : 0; }
    else if (c === 6){ r = 160; }
    else if (c === 2){ gg = 255; a = Math.floor(((px - H.G[0])*H.gd[1] - (pz - H.G[1])*H.gd[0] + 200)/2.6) % 2 ? 255 : 0; }
    else if (c === 3) b = 255;
    else if (c === 7) a = 255;
    data[o] = r; data[o+1] = gg; data[o+2] = b; data[o+3] = a; }
  if (TU.uCls.value) TU.uCls.value.dispose();
  const tex = new THREE.DataTexture(data, H.nx, H.nz, THREE.RGBAFormat); tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = R.capabilities.getMaxAnisotropy(); tex.needsUpdate = true;
  TU.uCls.value = tex; TU.uBox.value.set(H.x0, H.z0, H.nx, H.nz);
  { const t = H.theme || {}; TU.uRough.value.fromArray(t.rough || [.25,.37,.13]); TU.uDeep.value.fromArray(t.deep || [.29,.33,.14]); TU.uSand.value.fromArray(t.sand || [.76,.67,.5]); }
}
/* far ground and distant tree line */
const farGround = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.MeshStandardMaterial({color:'#3a5a26', roughness:1})); farGround.rotation.x = -Math.PI/2; farGround.receiveShadow = true; scene.add(farGround);

/* ---------- trees ---------- */
const leafMat = new THREE.MeshStandardMaterial({color:'#ffffff', roughness:.9, metalness:0});
leafMat.onBeforeCompile = sh => {
  sh.uniforms.uTime = TU.uTime;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform float uTime;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      { vec3 ip = instanceMatrix[3].xyz; transformed.x += sin(uTime*1.3 + ip.x*.3 + position.y)*.04*position.y; }
      #endif`)
    .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;' + GLN)
    .replace('#include <map_fragment>', `#include <map_fragment>
      { float l = vn(vWp.xz*3.3 + vWp.y*2.1), l2 = vn(vWp.xy*5.7 + vWp.z*1.3); diffuseColor.rgb *= .62 + .55*l*l2 + .25*smoothstep(.6, 1., l); }`);
};
const barkMat = new THREE.MeshStandardMaterial({color:'#4a3a2c', roughness:.95});
function blobGeo(seed, det = 1){ const g = new THREE.IcosahedronGeometry(1, det), p = g.attributes.position, N = mkNoise(seed);
  for (let i=0;i<p.count;i++){ const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + N(x*1.7 + 3, z*1.7 + y*1.3, 2)*.28; p.setXYZ(i, x*k, y*k*.85, z*k); } g.computeVertexNormals();
  /* soften: normals from the sphere so canopies light like foliage, not facets */
  const n = g.attributes.normal; for (let i=0;i<p.count;i++){ const v = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)).normalize(); const o = new THREE.Vector3(n.getX(i), n.getY(i), n.getZ(i)).lerp(v, .7).normalize(); n.setXYZ(i, o.x, o.y, o.z); } return g; }
/* distant woods: a clump of three smooth crowns, so the tree line reads as trees rather than boulders */
function farClumpGeo(){ const parts = [[0, 0, 0, 1, 1.05], [.75, -.12, .35, .72, .85], [-.7, -.18, -.3, .78, .8]].map(([x, y, z, k, h], j) => { const g = blobGeo(11 + j*7, 1); g.scale(k, k*h, k); g.translate(x, y, z); g.deleteAttribute('uv'); return g; });
  const g = THREE.BufferGeometryUtils.mergeGeometries(parts); const p = g.attributes.position, n = g.attributes.normal, N = mkNoise(23);
  for (let i=0;i<p.count;i++){ const o = new THREE.Vector3(n.getX(i), n.getY(i) + .35, n.getZ(i)).normalize(); n.setXYZ(i, o.x, o.y, o.z); }
  return g; }
const farMat = new THREE.MeshStandardMaterial({color:'#ffffff', roughness:.95, metalness:0});
farMat.onBeforeCompile = sh => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFp;')
    .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvFp = (modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFp;' + GLN)
    .replace('#include <map_fragment>', `#include <map_fragment>
      float fL = vn(vFp.xz*.9 + vFp.y*1.1)*vn(vFp.xy*1.7 + vFp.z*.6), fB = fbm(vFp.xz*.03);
      diffuseColor.rgb *= (.55 + .9*fL)*(.8 + .4*fB);`);
};
const BLOB = blobGeo(3, 1), BLOB_FAR = farClumpGeo(), PINE = (() => { const gs = []; for (let i=0;i<4;i++){ const c = new THREE.ConeGeometry(1 - i*.2, 1.3, 9, 1, true); c.translate(0, i*.85, 0); gs.push(c); } return THREE.BufferGeometryUtils.mergeGeometries(gs); })();
const TRUNK = new THREE.CylinderGeometry(.13, .22, 1, 7); TRUNK.translate(0, .5, 0);
/* leaf-card foliage: hundreds of small alpha-cut cards of drawn leaves, lit with normals that point out from the
   crown so each tree shades like a real canopy (bright top and sun side, dark under-side) */
const leafTex = (() => { const S = 256, [c, g] = mkC(S, S), r = rngF(41);
  for (let i=0;i<230;i++){ const x = 12 + r()*(S - 24), y = 12 + r()*(S - 24), a = r()*Math.PI*2, l = 6 + r()*6, w = l*(.55 + r()*.2), v = 150 + r()*105;
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = `rgb(${v*.9|0},${v|0},${v*.8|0})`; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -w, l, 0); g.quadraticCurveTo(0, w, -l, 0); g.fill();
    g.strokeStyle = `rgba(60,60,50,.35)`; g.lineWidth = 1; g.beginPath(); g.moveTo(-l*.9, 0); g.lineTo(l*.9, 0); g.stroke(); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; })();
const needleTex = (() => { const S = 256, [c, g] = mkC(S, S), r = rngF(43);
  for (let k=0;k<5;k++){ const y0 = 30 + k*48 + r()*8; g.strokeStyle = 'rgb(90,80,60)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(8, y0); g.lineTo(S - 8, y0 + (r() - .5)*10); g.stroke();
    for (let x=12;x<S - 12;x+=3){ const v = 140 + r()*110, L = 14 + r()*12*(1 - x/S*.5); g.strokeStyle = `rgb(${v*.85|0},${v|0},${v*.8|0})`; g.lineWidth = 1.3;
      g.beginPath(); g.moveTo(x, y0); g.lineTo(x + L*.5, y0 - L); g.moveTo(x, y0); g.lineTo(x + L*.5, y0 + L); g.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; })();
function foliageMat(tex){ const m = new THREE.MeshStandardMaterial({color:'#ffffff', map:tex, alphaTest:.45, side:THREE.DoubleSide, roughness:.82, metalness:0});
  m.onBeforeCompile = sh => { sh.uniforms.uTime = TU.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        { vec3 ip = instanceMatrix[3].xyz; float h = max(position.y, 0.); transformed.x += sin(uTime*1.4 + ip.x*.3 + ip.z*.2 + position.z*2.)*.035*h; transformed.z += cos(uTime*1.1 + ip.z*.3 + position.x*2.)*.03*h; }
        #endif`);
    /* light through the leaves: sunlit cards glow a little on the far side too */
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb*.07;'); };
  m.customProgramCacheKey = () => 'foliage'; return m; }
const blossomTex = (() => { const S = 256, [c, g] = mkC(S, S), r = rngF(47);
  for (let i=0;i<120;i++){ const x = 12 + r()*(S - 24), y = 12 + r()*(S - 24), l = 7 + r()*6, a = r()*6.28; g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = 'rgb(70,105,50)'; g.beginPath(); g.ellipse(0, 0, l, l*.5, 0, 0, 6.28); g.fill(); g.restore(); }
  for (let i=0;i<110;i++){ const x = 12 + r()*(S - 24), y = 12 + r()*(S - 24), R = 3 + r()*3, v = 200 + r()*55; g.fillStyle = `rgb(${v},${v},${v})`;
    for (let k=0;k<5;k++){ const a = k*1.2566; g.beginPath(); g.arc(x + Math.cos(a)*R*.8, y + Math.sin(a)*R*.8, R*.7, 0, 6.28); g.fill(); } g.fillStyle = 'rgb(255,235,160)'; g.beginPath(); g.arc(x, y, R*.35, 0, 6.28); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; })();
const canopyMat = foliageMat(leafTex), pineMat = foliageMat(needleTex), bloomMat = foliageMat(blossomTex);
const crownDepth = new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking, map:leafTex, alphaTest:.45, side:THREE.DoubleSide}), pineDepth = new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking, map:needleTex, alphaTest:.45, side:THREE.DoubleSide});
/* broadleaf crown: lumpy clusters of cards on and inside an ellipsoid; unit radius, base at y = 0 */
function crownGeo(seed, n){ const r = rngF(seed), P = [], N = [], U = [], I = []; const lumps = [];
  for (let i=0;i<6;i++){ const a = r()*Math.PI*2, e = r()*.9 - .2; lumps.push([Math.cos(a)*Math.cos(e)*.55, .95 + Math.sin(e)*.5, Math.sin(a)*Math.cos(e)*.55, .55 + r()*.25]); }
  lumps.push([0, 1.05, 0, .75]);
  for (let k=0;k<n;k++){ const L = lumps[Math.floor(r()*lumps.length)], u = r()*2 - 1, ph = r()*Math.PI*2, rad = L[3]*Math.pow(r(), .35), sq = Math.sqrt(1 - u*u);
    const cx = L[0] + Math.cos(ph)*sq*rad, cy = L[1] + u*rad*.85, cz = L[2] + Math.sin(ph)*sq*rad, sz = .32 + r()*.22;
    /* card faces roughly outward, tipped at random */
    const nx0 = cx, ny0 = (cy - .95)*1.2, nz0 = cz, nl = Math.hypot(nx0, ny0, nz0) || 1, nrm = [nx0/nl, ny0/nl, nz0/nl];
    const t1 = new THREE.Vector3(r() - .5, r() - .5, r() - .5).normalize(), t2 = new THREE.Vector3().crossVectors(t1, new THREE.Vector3(r() - .5, r() - .5, r() - .5)).normalize(), t3 = new THREE.Vector3().crossVectors(t1, t2);
    const b = P.length/3, uo = Math.floor(r()*2)*.5, vo = Math.floor(r()*2)*.5;
    for (const [s1, s2, uu, vv] of [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]]){ P.push(cx + (t1.x*s1 + t3.x*s2)*sz, cy + (t1.y*s1 + t3.y*s2)*sz, cz + (t1.z*s1 + t3.z*s2)*sz);
      /* normals blend from the card toward the crown's outward direction: soft, foliage-like shading */
      const sh = (cy - .4)/1.6; N.push(nrm[0], nrm[1]*.8 + .2 + sh*.1, nrm[2]); U.push(uo + uu*.5, vo + vv*.5); }
    I.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); const nn = new THREE.Float32BufferAttribute(N, 3); g.setAttribute('normal', nn); g.normalizeNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g; }
/* conifer: whorls of drooping branch cards that shrink toward the top; base at y = 0, unit radius */
function pineGeo(seed, whorls){ const r = rngF(seed), P = [], N = [], U = [], I = [];
  for (let w=0;w<whorls;w++){ const f = w/(whorls - 1), y = f*2.7, R = (1 - f*.85)*(1 + (r() - .5)*.15), nb = Math.max(4, Math.round(8 - f*4)), a0 = r()*6;
    for (let k=0;k<nb;k++){ const a = a0 + k/nb*Math.PI*2 + (r() - .5)*.4, ca = Math.cos(a), sa = Math.sin(a), droop = .25 + r()*.2, wd = .22 + R*.22;
      const b = P.length/3, pts = [[0, 0, -wd*.4, 0, 0], [R, -droop*R, -wd, 1, 0], [R, -droop*R, wd, 1, 1], [0, 0, wd*.4, 0, 1]];
      for (const [d, dy, s, uu, vv] of pts){ P.push(ca*d - sa*s, y + .15 + dy, sa*d + ca*s); const nl = Math.hypot(ca*d, .9, sa*d) || 1; N.push(ca*(d + .2)/nl, .9/nl, sa*(d + .2)/nl); U.push(uu, vv); }
      I.push(b, b + 1, b + 2, b, b + 2, b + 3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.normalizeNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g; }
const CROWN = crownGeo(7, 170), PINE2 = pineGeo(9, 9);
/* the far trees: the same leaf-card trees with far fewer cards (about as many triangles as the old blob), so the
   whole tree line has leafy edges instead of lumpy boulders. Bigger cards so the crown stays full. */
const CROWN_LO = (() => { const g = crownGeo(13, 80), p = g.attributes.position; /* grow each card about its centre */
  for (let i=0;i<p.count;i+=4){ let cx = 0, cy = 0, cz = 0; for (let k=0;k<4;k++){ cx += p.getX(i+k)/4; cy += p.getY(i+k)/4; cz += p.getZ(i+k)/4; }
    for (let k=0;k<4;k++) p.setXYZ(i+k, cx + (p.getX(i+k) - cx)*1.3, cy + (p.getY(i+k) - cy)*1.3, cz + (p.getZ(i+k) - cz)*1.3); } return g; })();
/* a few limbs so the trunk reaches up into the crown */
const LIMBS = (() => { const gs = [TRUNK.clone()]; for (let i=0;i<4;i++){ const c = new THREE.CylinderGeometry(.05, .09, .55, 5); c.translate(0, .27, 0); c.rotateZ(.7); c.rotateY(i*1.6 + .3); c.translate(0, .82 - i*.04, 0); gs.push(c); } return THREE.BufferGeometryUtils.mergeGeometries(gs); })();
let treeMeshes = [], treeLOD = null; const shadowOnlyMat = new THREE.MeshBasicMaterial({colorWrite:false, depthWrite:false});
const ZERO4 = new THREE.Matrix4().makeScale(0, 0, 0);
/* detailed leaf trees only near the given points (ball, green); simple shapes elsewhere */
/* first person: trees whose crown your head is inside are taken away, so leaves never fill the screen */
let TREE_CLEAR = null, TREE_FOC = [], TREE_CKEY = '';
function treeClear(x, z){ const L = treeLOD; if (!L) return; let key = ''; if (x != null) for (const t of L.T) if (Math.hypot(t.x - x, t.z - z) < t.rad*1.2 + (t.p ? 6 : 3.5)) key += t.i + (t.p ? 'p' : 'b') + ',';
  if (key === TREE_CKEY) return; TREE_CKEY = key; TREE_CLEAR = x == null ? null : [x, z]; setTreeLOD(TREE_FOC); }
function setTreeLOD(foc, R = 60){ const L = treeLOD; if (!L) return; TREE_FOC = foc;
  for (const t of L.T){ const gone = TREE_CLEAR && Math.hypot(t.x - TREE_CLEAR[0], t.z - TREE_CLEAR[1]) < t.rad*1.2 + (t.p ? 6 : 3.5), near = !gone && foc.some(f => Math.hypot(t.x - f[0], t.z - f[1]) < (f[2] || R)), a = t.p ? L.pines : L.blobs, b = t.p ? L.farP : L.farB;
    a.setMatrixAt(t.i, near ? t.near : ZERO4); b.setMatrixAt(t.i, near || gone ? ZERO4 : t.p ? t.far : t.near); if (!t.p && L.inner) L.inner.setMatrixAt(t.i, gone ? ZERO4 : t.inM); }
  if (L.inner) L.inner.instanceMatrix.needsUpdate = true;
  for (const im of [L.blobs, L.pines, L.farB, L.farP]){ im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); } }
function buildTrees(H){
  for (const m of treeMeshes){ holeObjs.remove(m); m.dispose(); } treeMeshes = [];
  const FL = H.trees.filter(t => t.kind === 2), T = H.trees.filter(t => t.kind !== 2), nB = T.filter(t => !t.kind).length, nP = T.length - nB;
  const trunks = new THREE.InstancedMesh(LIMBS, barkMat, nB), ptrunks = new THREE.InstancedMesh(TRUNK, barkMat, nP), blobs = new THREE.InstancedMesh(CROWN, canopyMat, nB), inner = new THREE.InstancedMesh(BLOB, leafMat, nB), pines = new THREE.InstancedMesh(PINE2, pineMat, nP);
  /* far versions: plain shaded shapes; setTreeLOD swaps each tree between the two */
  const farB = new THREE.InstancedMesh(CROWN_LO, canopyMat, nB), farP = new THREE.InstancedMesh(PINE, leafMat, nP);
  blobs.customDepthMaterial = crownDepth; pines.customDepthMaterial = pineDepth; const LOD = treeLOD = {T:[], blobs, pines, farB, farP, inner}; TREE_CLEAR = null; TREE_CKEY = '';
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(), r = rngF(H.seed + 99);
  let ib = 0, ip = 0;
  T.forEach(t => {
    if (t.kind){ const th = 1.2*t.s, sc = 2.6*t.s; m.compose(new THREE.Vector3(t.x, t.y - .2, t.z), q.setFromEuler(new THREE.Euler(0, t.rot, 0)), new THREE.Vector3(t.s*.9, th + 6*t.s, t.s*.9)); ptrunks.setMatrixAt(ip, m);
      m.compose(new THREE.Vector3(t.x, t.y + th, t.z), q, new THREE.Vector3(sc, sc*1.25, sc)); LOD.T.push({p:1, i:ip, x:t.x, z:t.z, rad:sc*.9, near:m.clone(), far:new THREE.Matrix4().compose(new THREE.Vector3(t.x, t.y + th, t.z), q, new THREE.Vector3(sc*1.05, sc*1.2, sc*1.05))});
      c.setHSL(.3 + t.c*.04, .32 + t.c*.12, .2 + t.c*.07); pines.setColorAt(ip, c); c.setHSL(.3 + t.c*.05, .42 + t.c*.15, .075 + t.c*.04); farP.setColorAt(ip++, c); }
    else { const th = 3.2*t.s, sc = 3.6*t.s*(.9 + r()*.25), sy = sc*(.85 + r()*.25);
      m.compose(new THREE.Vector3(t.x, t.y - .2, t.z), q.setFromEuler(new THREE.Euler(0, t.rot, 0)), new THREE.Vector3(t.s*1.1, th + .6*sy, t.s*1.1)); trunks.setMatrixAt(ib, m);
      m.compose(new THREE.Vector3(t.x, t.y + th - .35*sy, t.z), q, new THREE.Vector3(sc, sy, sc)); LOD.T.push({p:0, i:ib, x:t.x, z:t.z, rad:sc, near:m.clone(), far:new THREE.Matrix4().compose(new THREE.Vector3(t.x, t.y + th + .6*sy, t.z), q, new THREE.Vector3(sc*1.02, sy*.95, sc*1.02))});
      c.setHSL(.2 + t.c*.08, .38 + t.c*.2, .24 + t.c*.09); blobs.setColorAt(ib, c); farB.setColorAt(ib, c);
      /* dark core so you never see sky through the middle of a crown */
      m.compose(new THREE.Vector3(t.x, t.y + th + .55*sy, t.z), q, new THREE.Vector3(sc*.72, sy*.62, sc*.72)); inner.setMatrixAt(ib, m); LOD.T[LOD.T.length - 1].inM = m.clone(); c.setHSL(.22 + t.c*.06, .45, .055 + t.c*.02); inner.setColorAt(ib++, c); }
  });
  if (FL.length){ const fl = new THREE.InstancedMesh(CROWN, bloomMat, FL.length), flc = new THREE.InstancedMesh(BLOB, leafMat, FL.length); const PAL = [[.93,.62,.42], [.95,.75,.55], [.0,.0,.92], [.88,.55,.5], [.33,.5,.16]];
    FL.forEach((t, i) => { q.setFromEuler(new THREE.Euler(0, t.rot, 0)); m.compose(new THREE.Vector3(t.x, t.y - .3*t.s, t.z), q, new THREE.Vector3(1.25*t.s, .75*t.s, 1.25*t.s)); fl.setMatrixAt(i, m); const p = PAL[Math.floor(t.c*PAL.length)]; c.setHSL(p[0], p[1]*.9, p[2] > .9 ? .95 : p[2]*.75 + .2); fl.setColorAt(i, c);
      m.compose(new THREE.Vector3(t.x, t.y + .45*t.s, t.z), q, new THREE.Vector3(.95*t.s, .6*t.s, .95*t.s)); flc.setMatrixAt(i, m); c.setHSL(.27, .45, .06); flc.setColorAt(i, c); });
    fl.customDepthMaterial = new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking, map:blossomTex, alphaTest:.45, side:THREE.DoubleSide});
    for (const im of [fl, flc]){ im.castShadow = true; im.receiveShadow = true; im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); holeObjs.add(im); treeMeshes.push(im); } }
  if (H.theme && H.theme.scrub) barkMat.color.set('#6b5a44'); else barkMat.color.set('#4a3a2c');
  setTreeLOD([]);
  /* shadows come from the simple shapes for every tree (cheap); the leaf cards themselves cast none */
  const shB = new THREE.InstancedMesh(BLOB, shadowOnlyMat, nB), shP = new THREE.InstancedMesh(PINE, shadowOnlyMat, nP); for (const t of LOD.T) (t.p ? shP : shB).setMatrixAt(t.i, t.far);
  for (const im of [shB, shP]){ im.castShadow = true; im.receiveShadow = false; im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); holeObjs.add(im); treeMeshes.push(im); }
  for (const im of [trunks, ptrunks, blobs, inner, pines, farB, farP]){ im.castShadow = im === trunks || im === ptrunks; im.receiveShadow = true; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); holeObjs.add(im); treeMeshes.push(im); }
  /* distant tree line on a ring around the hole */
  const cx = H.x0 + H.nx/2, cz = H.z0 + H.nz/2, rad = Math.hypot(H.nx, H.nz)/2 + 40, nF = 620, far = new THREE.InstancedMesh(BLOB_FAR, farMat, nF);
  const oc = H.water.find(w => w.ocean); for (let i=0;i<nF;i++){ const a = i/nF*Math.PI*2 + r()*.01, rr = rad + r()*160, s = 6.5 + r()*7; if ((oc && H.ell(oc, cx + Math.cos(a)*rr, cz + Math.sin(a)*rr) < 1.05) || (H.theme && H.theme.trees < .1 && r() < .93)){ m.makeScale(0, 0, 0); far.setMatrixAt(i, m); continue; } m.compose(new THREE.Vector3(cx + Math.cos(a)*rr, H.height(cx, cz) - 4 + s*.6 + r()*6, cz + Math.sin(a)*rr), q.setFromEuler(new THREE.Euler(0, r()*6.3, 0)), new THREE.Vector3(s, s*(1.05 + r()*.35), s)); far.setMatrixAt(i, m); c.setHSL(.23 + r()*.07, .42 + r()*.14, .1 + r()*.05); far.setColorAt(i, c); }
  far.instanceMatrix.needsUpdate = true; far.instanceColor.needsUpdate = true; far.computeBoundingSphere(); holeObjs.add(far); treeMeshes.push(far);
  let gMin = H.height(cx, cz) - 3.5; if (!oc) for (let x = H.x0 + 2; x < H.x0 + H.nx - 2; x += 4) for (let z = H.z0 + 2; z < H.z0 + H.nz - 2; z += 4) gMin = Math.min(gMin, H.height(x, z) - 1.2); /* below every part of the hole, so it never covers a low green */
  farGround.position.set(cx, oc ? oc.lvl - 2 : gMin, cz); farGround.material.color.set(H.theme && H.theme.scrub ? '#8a7656' : H.theme && H.theme.potsAll ? '#7d7748' : '#3a5a26');
  buildScenery(H, cx, cz, rad);
}

/* ---------- water ---------- */
function waterNormals(){ const S = 256, [c, g] = mkC(S, S), id = g.createImageData(S, S), N = mkNoise(5), hf = (x, y) => N(x/S*8, y/S*8, 4);
  for (let y=0;y<S;y++) for (let x=0;x<S;x++){ const dx = hf((x+1)%S, y) - hf((x-1+S)%S, y), dy = hf(x, (y+1)%S) - hf(x, (y-1+S)%S), o = (y*S + x)*4; id.data[o] = 128 + dx*600; id.data[o+1] = 128 + dy*600; id.data[o+2] = 255; id.data[o+3] = 255; }
  g.putImageData(id, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
const WN = waterNormals();
let waters = [];
function buildWater(H){
  for (const w of waters){ holeObjs.remove(w); w.geometry.dispose(); if (w.material.dispose) w.material.dispose(); } waters = [];
  for (const p of H.water){ let geo;
    if (p.ocean){ const sz = Math.max(p.a, p.b)*3.4; geo = new THREE.PlaneGeometry(sz, sz); }
    else { /* the pond's own outline (where the ground was dug out), not a big square that floods any low fairway nearby */
      geo = new THREE.CircleGeometry(1, 72); const P = geo.attributes.position, c = Math.cos(p.rot), s2 = Math.sin(p.rot);
      for (let i=0;i<P.count;i++){ const u = P.getX(i)*p.a*1.5, v = P.getY(i)*p.b*1.5, X = u*s2 + v*c, Z = u*c - v*s2; P.setXYZ(i, X, -Z, 0); }
      P.needsUpdate = true; geo.computeBoundingSphere(); }
    let wm;
    if (QL >= 1){ wm = new THREE.Water(geo, {textureWidth:QL >= 2 ? 320 : 192, textureHeight:QL >= 2 ? 320 : 192, waterNormals:WN, sunDirection:SUN.clone(), sunColor:0x9a8f78, waterColor:0x173230, distortionScale:.8, fog:true}); wm.material.uniforms.size.value = 3.5; wm.material.fragmentShader = wm.material.fragmentShader.replace('reflectionSample + specularLight, reflectance', 'reflectionSample*vec3(.5,.56,.58) + specularLight*.6, reflectance*.8'); /* dimmer sun glint, less ripple: ponds read dark green-blue, not white */ }
    else wm = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({color:'#20403f', roughness:.08, metalness:.1, transparent:true, opacity:.9}));
    wm.rotation.x = -Math.PI/2; wm.position.set(p.x, p.lvl, p.z); holeObjs.add(wm); waters.push(wm);
    if (wm.isWater){ const ob = wm.onBeforeRender; wm.userData.k = waters.length; wm.onBeforeRender = function(r, s, c){ if (RF.in || !wm.userData.allow) return; RF.in = true; reflHide(true); try { ob.call(this, r, s, c); } catch(e){ wm.userData.bad = (wm.userData.bad || 0) + 1; if (wm.userData.bad > 3) wm.userData.allow = false; } finally { reflHide(false); RF.in = false; R.shadowMap.autoUpdate = true; } }; } }
}
/* Each pond's reflection means drawing the course a second time, which was the big cost on tee shots and drives.
   So: only the nearest pond on screen refreshes every frame (others take turns), a pond's reflection never
   draws other ponds' reflections, and small or busy things (grass blades, the crowd, the players) are left out
   of the reflection, where you could never pick them out anyway. */
const RF = {f:0, in:false}, rfFr = new THREE.Frustum(), rfM = new THREE.Matrix4();
function reflHide(h){ const v = !h; if (terrain && terrLo){ terrain.visible = v; terrLo.visible = h; } const TL = treeLOD; if (TL){ TL.blobs.visible = v; TL.pines.visible = v; } const L = [blades, golfer.root, caddieA.root, bag, ballM, teeM, tracer]; if (h) RF.keep = L.map(o => o && o.visible);
  L.forEach((o, i) => { if (o) o.visible = h ? false : RF.keep[i]; }); if (h){ RF.gal = galleryObjs.map(g => g.visible); for (const g of galleryObjs) g.visible = false; } else galleryObjs.forEach((g, i) => { g.visible = RF.gal ? RF.gal[i] : true; }); for (const k in clubGs){ if (h){ clubGs[k].userData.v = clubGs[k].visible; clubGs[k].visible = false; } else clubGs[k].visible = clubGs[k].userData.v; } }
function reflTick(){ RF.f++; sceneryTick(); if (!RF.in && !R.shadowMap.autoUpdate && QL > 0){ R.shadowMap.autoUpdate = true; R.shadowMap.needsUpdate = true; } if (!RF.in && terrain && terrLo && (!terrain.visible || terrLo.visible)){ terrain.visible = true; terrLo.visible = false; if (blades) blades.visible = true; } if (!waters.length || !waters[0].isWater) return; cam.updateMatrixWorld(); rfFr.setFromProjectionMatrix(rfM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  let best = null, bd = 1e9; for (const w of waters){ const vis = w.visible && rfFr.intersectsObject(w); w.userData.vis = vis; if (vis){ const d = cam.position.distanceTo(w.position); if (d < bd){ bd = d; best = w; } } }
  /* low graphics: pond reflections update rarely (each one redraws the course); medium: every other frame */
  for (const w of waters) w.userData.allow = w.userData.vis && !(w.userData.bad > 3) && (QL === 0 ? w === best && RF.f % 12 === 0 : QL === 1 ? w === best && RF.f % 2 === 0 : (w === best || (RF.f + w.userData.k) % 4 === 0)); }

/* ---------- grass blades around the ball ---------- */
const bladeGeo = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.006,0,0, .006,0,0, 0,1,0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0,1,0, 0,1,0, 0,1,0], 3)); return g; })();
const bladeMat = new THREE.MeshStandardMaterial({color:'#ffffff', roughness:.85, side:THREE.DoubleSide});
bladeMat.onBeforeCompile = sh => { sh.uniforms.uTime = TU.uTime;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
    { vec3 ip = instanceMatrix[3].xyz; float w = sin(uTime*2.1 + ip.x*1.7 + ip.z*1.3)*.5 + .5; transformed.x += position.y*position.y*(.25 + .2*w); }`); };
let blades = null;
/* Rebuilt each time the ball comes to rest, so it has to be quick: one mesh is kept and refilled in place, and
   the matrices and colours are written straight into its buffers (this used to take a noticeable pause on phones). */
const sRGBtoLin = v => v <= .04045 ? v/12.92 : Math.pow((v + .055)/1.055, 2.4);
/* each blade's random shape (spot in the disc, lean, turn, height, shade) is worked out once; a rebuild only looks up the ground under it */
let BLP = null;
function bladePattern(N){ if (BLP && BLP.N === N) return BLP; const M = Math.ceil(N*1.6), r = rngF(911), P = {N, M, ox:new Float32Array(M), oz:new Float32Array(M), rr:new Float32Array(M), hr:new Float32Array(M), rot:new Float32Array(M*9), v:new Float32Array(M)};
  for (let i=0;i<M;i++){ const a = r()*Math.PI*2, rr = Math.sqrt(r())*11; P.ox[i] = Math.cos(a)*rr; P.oz[i] = Math.sin(a)*rr; P.rr[i] = rr; P.hr[i] = r();
    const ax = (r() - .5)*.6, ay = r()*6.28, az = (r() - .5)*.6, ca = Math.cos(ax), sa = Math.sin(ax), cb = Math.cos(ay), sb = Math.sin(ay), cc = Math.cos(az), sc = Math.sin(az), o = i*9;
    P.rot.set([cb*cc, ca*sc + sa*sb*cc, sa*sc - ca*sb*cc, -cb*sc, ca*cc - sa*sb*sc, sa*cc + ca*sb*sc, sb, -sa*cb, ca*cb], o);
    const v = .8 + r()*.4; P.v[i] = v*v*Math.sqrt(v)*.97 + .03*v; }
  return BLP = P; }
function buildBlades(H, cx, cz){
  const N = QL >= 2 ? (COARSE ? 50000 : 70000) : QL === 1 ? 30000 : 0;
  if (blades && (blades.userData.N !== N || !N)){ holeObjs.remove(blades); blades.dispose(); blades = null; }
  if (!N) return;
  if (!blades){ blades = new THREE.InstancedMesh(bladeGeo, bladeMat, N); blades.userData.N = N; blades.setColorAt(0, new THREE.Color()); blades.receiveShadow = true; blades.frustumCulled = true; }
  if (blades.parent !== holeObjs) holeObjs.add(blades);
  const im = blades, A = im.instanceMatrix.array, CA = im.instanceColor.array, P = bladePattern(N), th = H.theme || {};
  const lin = c => c.map(sRGBtoLin), BF = lin([.3, .5, .17]), BD = lin(th.deep || [.33, .36, .15]), BR2 = lin(th.rough || [.27, .4, .14]);
  const start = (Math.floor(cx*13 + cz*7) >>> 0) % P.M; let n = 0, ymin = 1e9, ymax = -1e9;
  for (let t=0;t<P.M && n < N;t++){ const i = (start + t) % P.M, x = cx + P.ox[i], z = cz + P.oz[i], lie = H.lie(x, z);
    if (lie === 2 || lie === 3 || lie === 4) continue;
    const rr = P.rr[i]/11, fade = 1 - rr*rr*rr, q = P.hr[i], h = fade*(lie === 0 ? .06 + q*.07 : lie === 7 ? .1 + q*.12 : lie === 6 ? .025 + q*.015 : .022 + q*.018);
    const y = H.height(x, z) - .005, o = n*16, R9 = P.rot, p = i*9;
    A[o] = R9[p]; A[o+1] = R9[p+1]; A[o+2] = R9[p+2]; A[o+3] = 0; A[o+4] = R9[p+3]*h; A[o+5] = R9[p+4]*h; A[o+6] = R9[p+5]*h; A[o+7] = 0;
    A[o+8] = R9[p+6]; A[o+9] = R9[p+7]; A[o+10] = R9[p+8]; A[o+11] = 0; A[o+12] = x; A[o+13] = y; A[o+14] = z; A[o+15] = 1; if (y < ymin) ymin = y; if (y > ymax) ymax = y;
    const base = lie === 1 || lie === 5 || lie === 6 ? BF : lie === 7 ? BD : BR2, vl = P.v[i], k = n*3; CA[k] = base[0]*vl; CA[k+1] = base[1]*vl; CA[k+2] = base[2]*vl; n++; }
  im.count = n; for (const [at, w] of [[im.instanceMatrix, 16], [im.instanceColor, 3]]){ if (at.clearUpdateRanges){ at.clearUpdateRanges(); at.addUpdateRange(0, n*w); } at.needsUpdate = true; }
  if (!im.boundingSphere) im.boundingSphere = new THREE.Sphere(); im.boundingSphere.center.set(cx, (ymin + ymax)/2 || 0, cz); im.boundingSphere.radius = 11.5 + Math.max(0, (ymax - ymin)/2);
}

/* Compile every shader the game can use before play starts, so the first swing, tracer or replay doesn't pause to build one. */
function warmShaders(){ const hid = [], cul = []; scene.traverse(o => { if (!o.visible){ hid.push(o); o.visible = true; } if (o.frustumCulled){ cul.push(o); o.frustumCulled = false; } if (o.isInstancedMesh && o.count === 0){ o.count = 1; o.userData.warm0 = 1; } if (o.isMesh && !o.castShadow){ o.castShadow = true; o.userData.warmCS = 1; } });
  /* a real draw (shadow pass included) into a tiny target builds every program, shadow ones too; R.compile alone skips those */
  const rt = new THREE.WebGLRenderTarget(4, 4), prev = R.getRenderTarget(); try { R.compile(scene, cam); R.setRenderTarget(rt); R.shadowMap.needsUpdate = true; R.render(scene, cam); } catch(e){ window.__warmErr = String(e && e.stack || e); }
  R.setRenderTarget(prev); rt.dispose(); for (const o of hid) o.visible = false; for (const o of cul) o.frustumCulled = true; scene.traverse(o => { if (o.userData.warm0){ o.count = 0; delete o.userData.warm0; } if (o.userData.warmCS){ o.castShadow = false; delete o.userData.warmCS; } }); }

/* ---------- pin, flag, cup ---------- */
const flagU = {uTime:TU.uTime, uWind:{value:new THREE.Vector2(1, 0)}};
const flagMat = new THREE.MeshStandardMaterial({color:'#f2d21b', roughness:.7, side:THREE.DoubleSide});
flagMat.onBeforeCompile = sh => { Object.assign(sh.uniforms, flagU); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec2 uWind;').replace('#include <begin_vertex>', `#include <begin_vertex>
  { float u = position.x/.5, s = length(uWind); transformed.z += sin(uTime*(4. + s*.4) - u*5.)*.06*u*(.3 + s*.05); transformed.y -= u*u*.12*(1. - clamp(s/9., 0., 1.)); }`); };
const pinG = new THREE.Group();
{ const pole = new THREE.Mesh(new THREE.CylinderGeometry(.0125, .0125, 2.15, 10), new THREE.MeshStandardMaterial({color:'#f4f4f4', roughness:.3})); pole.position.y = 1.075; pole.castShadow = true; pinG.add(pole);
  const fg = new THREE.PlaneGeometry(.5, .34, 12, 4); fg.translate(.25, 0, 0); const flag = new THREE.Mesh(fg, flagMat); flag.position.y = 1.97; flag.castShadow = true; flag.name = 'flag'; pinG.add(flag);
  const cup = new THREE.Mesh(new THREE.RingGeometry(CUP, CUP + .008, 32), new THREE.MeshBasicMaterial({color:'#2a2218', transparent:true, opacity:.55, depthWrite:false})); cup.rotation.x = -Math.PI/2; cup.position.y = .003; pinG.add(cup); pinG.userData.rings = [[cup, .003]];
  { /* liner: white plastic for the top inch, then the dark hole; lit from above so the bottom is in shadow */
    const [cv2, cx2] = mkC(16, 128), lg = cx2.createLinearGradient(0, 0, 0, 128); lg.addColorStop(0, '#f2f2ee'); lg.addColorStop(.22, '#e4e4de'); lg.addColorStop(.3, '#4a463e'); lg.addColorStop(.6, '#1a1712'); lg.addColorStop(1, '#0d0b08');
    cx2.fillStyle = lg; cx2.fillRect(0, 0, 16, 128); const lt = new THREE.CanvasTexture(cv2); lt.colorSpace = THREE.SRGBColorSpace;
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(CUP, CUP, .11, 32, 1, true), new THREE.MeshBasicMaterial({map:lt, side:THREE.BackSide})); wall.position.y = -.055 - .004; pinG.add(wall); pinG.userData.wall = wall;
    const bot = new THREE.Mesh(new THREE.CircleGeometry(CUP, 24), new THREE.MeshBasicMaterial({color:'#0e0c09'})); bot.rotation.x = -Math.PI/2; bot.position.y = -.106; pinG.add(bot); }
  const lip = new THREE.Mesh(new THREE.RingGeometry(CUP, CUP + .008, 24), new THREE.MeshStandardMaterial({color:'#e8e8e8', roughness:.4})); lip.rotation.x = -Math.PI/2; lip.position.y = .005; pinG.add(lip); pinG.userData.rings.push([lip, .005]);
  /* the cup reads as a hole: a white liner just inside the rim, then dark soil falling away */
  { const [cv, cx] = mkC(128, 128), gr = cx.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, '#050505'); gr.addColorStop(.62, '#0b0a08'); gr.addColorStop(.8, '#2a2218'); gr.addColorStop(.86, '#d9d9d4'); gr.addColorStop(.95, '#f4f4f0'); gr.addColorStop(1, '#3a3426');
    cx.fillStyle = gr; cx.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; cup.material = new THREE.MeshBasicMaterial({map:t}); }
  const fer = new THREE.Mesh(new THREE.CylinderGeometry(.0125, .009, .05, 10), new THREE.MeshStandardMaterial({color:'#b9bec4', metalness:1, roughness:.3})); fer.position.y = -.02; pinG.add(fer); }
const flagTex = (() => { const [c, g] = mkC(256, 176), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.draw = n => { g.fillStyle = '#f2d21b'; g.fillRect(0, 0, 256, 176); g.fillStyle = '#1b1d22'; g.font = '700 120px Teko, Barlow, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), 128, 98); t.needsUpdate = true; };
  t.draw(1); return t; })();
flagMat.map = flagTex; flagMat.color.set('#ffffff');
scene.add(pinG);

/* ---------- ball, tracer, markers ---------- */
/* golf ball: ~330 dimples baked into a normal map (packed in rows, wider apart toward the poles so they stay round on the sphere), plus a printed number and alignment line */
const ballTex = (() => { const W = 512, Hh = 256, [cn, gn] = mkC(W, Hh), [cc, gc] = mkC(W, Hh); gn.fillStyle = 'rgb(128,128,255)'; gn.fillRect(0, 0, W, Hh);
  const rows = 15; for (let r = 0; r < rows; r++){ const v = (r + .5)/rows, lat = (v - .5)*Math.PI, cl = Math.max(.12, Math.cos(lat)), n = Math.max(3, Math.round(30*cl)), ry = v*Hh, rad = Hh/rows*.42;
    for (let k = 0; k < n; k++){ const cx = ((k + (r % 2)*.5)/n)*W, rx = rad/cl;
      for (const ox of [-W, 0, W]){ const gr = gn.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(0, 'rgba(128,128,255,1)'); gr.addColorStop(1, 'rgba(128,128,255,0)');
        gn.save(); gn.translate(cx + ox, ry); gn.scale(rx, rad);
        /* a dimple is a shallow bowl: the normal tilts toward the centre, strongest at the rim */
        const g2 = gn.createLinearGradient(-1, 0, 1, 0); g2.addColorStop(0, 'rgba(70,128,235,1)'); g2.addColorStop(.5, 'rgba(128,128,255,1)'); g2.addColorStop(1, 'rgba(186,128,235,1)');
        gn.beginPath(); gn.arc(0, 0, 1, 0, Math.PI*2); gn.fillStyle = g2; gn.fill();
        const g3 = gn.createLinearGradient(0, -1, 0, 1); g3.addColorStop(0, 'rgba(128,186,235,.5)'); g3.addColorStop(.5, 'rgba(128,128,255,0)'); g3.addColorStop(1, 'rgba(128,70,235,.5)');
        gn.fillStyle = g3; gn.fill(); gn.restore(); } } }
  gc.fillStyle = '#fbfbf8'; gc.fillRect(0, 0, W, Hh); gc.fillStyle = '#1b1d22'; gc.font = '700 30px Barlow, sans-serif'; gc.textAlign = 'center'; gc.textBaseline = 'middle';
  gc.save(); gc.translate(W*.25, Hh*.5); gc.scale(.55, 1); gc.fillText('1', 0, 0); gc.restore();
  gc.fillStyle = '#1f3d66'; gc.fillRect(W*.62, Hh*.5 - 1.5, W*.16, 3); gc.save(); gc.translate(W*.7, Hh*.5 - 14); gc.scale(.5, 1); gc.font = '700 18px Barlow, sans-serif'; gc.fillText('CADDIE', 0, 0); gc.restore();
  const tn = new THREE.CanvasTexture(cn), tc = new THREE.CanvasTexture(cc); tc.colorSpace = THREE.SRGBColorSpace; for (const t of [tn, tc]){ t.anisotropy = 4; t.wrapS = THREE.RepeatWrapping; } return {tn, tc}; })();
const ballM = new THREE.Mesh(new THREE.SphereGeometry(BR, 32, 22), new THREE.MeshPhysicalMaterial({color:'#ffffff', map:ballTex.tc, normalMap:ballTex.tn, normalScale:new THREE.Vector2(.9, .9), roughness:.38, clearcoat:1, clearcoatRoughness:.16}));
ballM.castShadow = true; scene.add(ballM);
/* wooden tee: only the top 3 cm shows above the grass */
const teeM = (() => { const pts = [[0, -.03], [.0021, -.028], [.0024, .018], [.0032, .024], [.0058, .029], [.0056, .031], [0, .03]].map(([x, y]) => new THREE.Vector2(x, y));
  const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 14), new THREE.MeshStandardMaterial({color:'#f1ece0', roughness:.55})); m.castShadow = true; m.visible = false; scene.add(m); return m; })();
const TRN = 600, trGeo = new THREE.BufferGeometry(); trGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRN*2*3), 3)); trGeo.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(TRN*2), 1));
{ const ix = []; for (let i=0;i<TRN-1;i++){ const a = i*2; ix.push(a, a+1, a+2, a+1, a+3, a+2); } trGeo.setIndex(ix); }
const tracer = new THREE.Mesh(trGeo, new THREE.ShaderMaterial({transparent:true, depthWrite:false, side:THREE.DoubleSide, uniforms:{uC:{value:new THREE.Color('#ff3b24')}},
  vertexShader:'attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader:'uniform vec3 uC; varying float vA; void main(){ gl_FragColor = vec4(uC*1.6, vA); }'}));
tracer.frustumCulled = false; scene.add(tracer);
function drawTracer(path, upto){ const P = trGeo.attributes.position.array, A = trGeo.attributes.alpha.array; let n = 0; const cp = cam.position, v = new THREE.Vector3(), d = new THREE.Vector3(), s = new THREE.Vector3();
  const L = path.landT; if (L == null){ const e = (shot && shot.sim && shot.sim.pts === path) ? shot.sim.ev.find(e => e.type === 'land') : null; path.landT = e ? e.t + .02 : 1e9; } upto = Math.min(upto, path.landT);
  const pts = []; for (const p of path){ if (p[3] > upto) break; pts.push(p); } const stride = Math.max(1, Math.ceil(pts.length/TRN));
  const use = []; for (let i=0;i<pts.length;i+=stride) use.push(pts[i]); if (pts.length) use.push(pts[pts.length-1]);
  for (let i=0;i<use.length && n < TRN;i++){ const p = use[i], q = use[Math.min(use.length-1, i+1)], q0 = use[Math.max(0, i-1)];
    d.set(q[0]-q0[0], q[1]-q0[1], q[2]-q0[2]); v.set(p[0]-cp.x, p[1]-cp.y, p[2]-cp.z); const w = v.length()*.0036 + .03; s.crossVectors(d, v); const sl = s.length(), al = sl/Math.max(1e-6, d.length()*v.length()); s.multiplyScalar(sl > 1e-9 ? w/sl : 0);
    /* where the line points straight at the camera the ribbon would twist into a wedge: fade it there */
    const a = .9*Math.min(1, (i + 1)/use.length*3)*clamp((al - .12)/.25, 0, 1);
    P.set([p[0]+s.x, p[1]+s.y, p[2]+s.z, p[0]-s.x, p[1]-s.y, p[2]-s.z], n*6); A[n*2] = A[n*2+1] = a; n++; }
  for (let i=n;i<TRN;i++){ P.fill(0, i*6, i*6+6); A[i*2] = A[i*2+1] = 0; }
  trGeo.attributes.position.needsUpdate = true; trGeo.attributes.alpha.needsUpdate = true; tracer.visible = n > 1; }
const ringMat = c => new THREE.MeshBasicMaterial({color:c, transparent:true, opacity:.9, depthWrite:false, toneMapped:false});
const aimRing = new THREE.Mesh(new THREE.RingGeometry(.85, 1, 48), ringMat('#ffe27a')); aimRing.rotation.x = -Math.PI/2; aimRing.renderOrder = 2; scene.add(aimRing);
const aimDot = new THREE.Mesh(new THREE.CircleGeometry(.25, 20), ringMat('#ffe27a')); aimDot.rotation.x = -Math.PI/2; scene.add(aimDot);
const carryRing = new THREE.Mesh(new THREE.RingGeometry(.6, .72, 40), ringMat('#ffffff')); carryRing.rotation.x = -Math.PI/2; scene.add(carryRing);
const aimBeam = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 1, 8, 1, true), new THREE.MeshBasicMaterial({color:'#ffe27a', transparent:true, opacity:.35, depthWrite:false})); scene.add(aimBeam);
const puttLine = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({color:'#ffffff', transparent:true, opacity:.5, depthWrite:false})); puttLine.visible = false; scene.add(puttLine);

/* ---------- the golfer, his clubs, the bag ---------- */
const golfer = new Athlete({style:'golf', build:1, muscle:.9, h:1.84, skin:'#d9a066', top:'#1f3d66', bottom:'#ded7c4', shoe:'#f4f4f2', collar:'#1f3d66', leadGlove:true, glove:'#f6f5ef', belt:'#202024', stubble:.35, hair:{style:'short', color:'#3a2616'}, res:.0115});
golfer.root.traverse(o => { if (o.isMesh){ o.castShadow = true; o.receiveShadow = true; } }); scene.add(golfer.root);
{ const capM = new THREE.MeshStandardMaterial({color:'#1f3d66', roughness:.75}), cap = new THREE.Mesh(new THREE.SphereGeometry(.094, 24, 12, 0, Math.PI*2, 0, Math.PI/2), capM);
  cap.scale.set(1, .74, 1.08); cap.position.set(0, .118, .0); cap.castShadow = true; golfer.B.head.add(cap);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(.085, .085, .008, 20, 1, false, -Math.PI/2, Math.PI), capM); brim.scale.set(.92, 1, 1.05); brim.position.set(0, .12, .07); brim.rotation.x = .16; golfer.B.head.add(brim);
  const logo = new THREE.Mesh(new THREE.CircleGeometry(.018, 16), new THREE.MeshStandardMaterial({color:'#f4f4f0'})); logo.position.set(0, .16, .1); logo.rotation.x = -.6; golfer.B.head.add(logo); }
const steel = new THREE.MeshStandardMaterial({color:'#c9cdd2', roughness:.22, metalness:1}), graph = new THREE.MeshStandardMaterial({color:'#1b1d22', roughness:.35, metalness:.3}), gripM = new THREE.MeshStandardMaterial({color:'#121212', roughness:.8});
/* club heads are modelled in a "design" frame (x toward the toe, y up, z toward the target) and flipped into the
   club's local frame, where y points down at address */
function designToLocal(g){ g = g.index ? g.toNonIndexed() : g; const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
  for (let i=0;i<P.count;i++){ P.setY(i, -P.getY(i)); if (N) N.setY(i, -N.getY(i)); }
  for (const A of [P, N, U]) if (A){ const s = A.itemSize, a = A.array; for (let i=0;i<A.count;i+=3) for (let k=0;k<s;k++){ const t = a[(i + 1)*s + k]; a[(i + 1)*s + k] = a[(i + 2)*s + k]; a[(i + 2)*s + k] = t; } A.needsUpdate = true; }
  return g; }
const faceTex = (() => { const [c, g] = mkC(256, 128); g.fillStyle = '#8d939a'; g.fillRect(0, 0, 256, 128); const id = g.getImageData(0, 0, 256, 128);
  for (let i=0;i<id.data.length;i+=4){ const n = (Math.random() - .5)*26; id.data[i] += n; id.data[i+1] += n; id.data[i+2] += n; } g.putImageData(id, 0, 0);
  g.fillStyle = '#2b2f35'; for (let y=14;y<120;y+=9) g.fillRect(34, y, 188, 3); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; })();
const gripTex = (() => { const [c, g] = mkC(64, 256); g.fillStyle = '#1b1c1f'; g.fillRect(0, 0, 64, 256); g.strokeStyle = '#2c2e33'; g.lineWidth = 1;
  for (let y=-64;y<256;y+=6){ g.beginPath(); g.moveTo(0, y); g.lineTo(64, y + 32); g.stroke(); g.beginPath(); g.moveTo(0, y + 32); g.lineTo(64, y); g.stroke(); }
  g.fillStyle = '#c8343a'; g.fillRect(0, 30, 64, 6); g.fillStyle = '#e9e9e4'; g.fillRect(0, 38, 64, 2); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
const gripMat2 = new THREE.MeshStandardMaterial({map:gripTex, roughness:.9}), chrome = new THREE.MeshStandardMaterial({color:'#d9dde2', roughness:.12, metalness:1}), satin = new THREE.MeshStandardMaterial({color:'#b9bec4', roughness:.38, metalness:1});
const faceMat = new THREE.MeshStandardMaterial({map:faceTex, roughness:.55, metalness:.85}), crownMat = new THREE.MeshPhysicalMaterial({color:'#14161b', roughness:.3, metalness:.4, clearcoat:1, clearcoatRoughness:.08});
const blackM = new THREE.MeshStandardMaterial({color:'#0d0d0f', roughness:.4}), whiteM = new THREE.MeshStandardMaterial({color:'#f2f2ee', roughness:.5}), graphM = new THREE.MeshStandardMaterial({color:'#1e2229', roughness:.35, metalness:.3});
function ironHead(){ const g = new THREE.Group();
  const sh = new THREE.Shape(); sh.moveTo(-.037, -.019); sh.lineTo(.03, -.019); sh.quadraticCurveTo(.043, -.018, .043, -.002); sh.quadraticCurveTo(.043, .021, .031, .024); sh.lineTo(-.026, .007); sh.quadraticCurveTo(-.039, .002, -.039, -.01); sh.quadraticCurveTo(-.039, -.019, -.037, -.019);
  const blade = new THREE.ExtrudeGeometry(sh, {depth:.005, bevelEnabled:true, bevelThickness:.0012, bevelSize:.0012, bevelSegments:2, curveSegments:10}); blade.translate(0, 0, -.0025);
  const fl = new THREE.Shape(); fl.moveTo(-.035, -.019); fl.lineTo(.032, -.019); fl.quadraticCurveTo(.04, -.018, .04, -.009); fl.lineTo(-.036, -.006); fl.lineTo(-.035, -.019);
  const flange = new THREE.ExtrudeGeometry(fl, {depth:.017, bevelEnabled:true, bevelThickness:.002, bevelSize:.002, bevelSegments:2, curveSegments:6}); flange.translate(0, 0, -.019);
  const bar = new THREE.ExtrudeGeometry((() => { const b = new THREE.Shape(); b.moveTo(-.02, -.006); b.lineTo(.03, -.004); b.lineTo(.03, .003); b.lineTo(-.02, 0); b.lineTo(-.02, -.006); return b; })(), {depth:.006, bevelEnabled:true, bevelThickness:.001, bevelSize:.001, bevelSegments:1}); bar.translate(0, 0, -.009);
  g.add(new THREE.Mesh(designToLocal(blade), chrome), new THREE.Mesh(designToLocal(flange), satin), new THREE.Mesh(designToLocal(bar), satin));
  const face = new THREE.Mesh(designToLocal(new THREE.PlaneGeometry(.064, .03).translate(.002, -.003, .0038)), faceMat); g.add(face); return g; }
function woodHead(s, deep){ const g = new THREE.Group(), b = new THREE.SphereGeometry(1, 36, 22), P = b.attributes.position, zf = .028*s*(deep || 1);
  for (let i=0;i<P.count;i++){ let x = P.getX(i), y = P.getY(i), z = P.getZ(i); x *= .058*s; y *= .029*s*(deep ? 1.15 : 1); z *= .052*s;
    if (z < 0) x *= 1 - .22*(-z/(.052*s)); x += .004*s*(-z/(.052*s)); z = Math.min(z, zf); y = Math.max(y, -.025*s*(deep ? 1.15 : 1)); if (y > 0) y *= 1 - .25*Math.max(0, z/(.052*s)); P.setXYZ(i, x, y, z); }
  b.computeVertexNormals(); g.add(new THREE.Mesh(designToLocal(b), crownMat));
  const face = new THREE.Mesh(designToLocal(new THREE.CircleGeometry(1, 40).scale(.05*s, .021*s*(deep ? 1.15 : 1), 1).translate(0, -.002*s, zf + .0004)), faceMat); g.add(face);
  const sole = new THREE.Mesh(designToLocal(new THREE.CircleGeometry(1, 32).scale(.045*s, .035*s, 1).rotateX(Math.PI/2).translate(0, -.0252*s*(deep ? 1.15 : 1), -.008*s)), satin); g.add(sole);
  const dot = new THREE.Mesh(designToLocal(new THREE.CircleGeometry(.0025, 12).rotateX(-Math.PI/2).translate(0, .0276*s*(deep ? 1.15 : 1)*.98, zf - .012*s)), whiteM); g.add(dot); return g; }
function putterHead(){ const g = new THREE.Group(), sh = new THREE.Shape(); sh.moveTo(-.048, -.011); sh.lineTo(.048, -.011); sh.quadraticCurveTo(.052, -.011, .052, -.006); sh.lineTo(.052, .008); sh.quadraticCurveTo(.052, .011, .048, .011); sh.lineTo(-.048, .011); sh.quadraticCurveTo(-.052, .011, -.052, .007); sh.lineTo(-.052, -.006); sh.quadraticCurveTo(-.052, -.011, -.048, -.011);
  const body = new THREE.ExtrudeGeometry(sh, {depth:.012, bevelEnabled:true, bevelThickness:.0015, bevelSize:.0015, bevelSegments:2, curveSegments:8}); body.translate(0, 0, -.004);
  const fl = new THREE.BoxGeometry(.084, .007, .02).translate(0, -.0075, -.016);
  g.add(new THREE.Mesh(designToLocal(body), satin), new THREE.Mesh(designToLocal(fl), satin));
  g.add(new THREE.Mesh(designToLocal(new THREE.BoxGeometry(.0022, .0008, .026).translate(0, .0118, -.007)), whiteM));
  g.add(new THREE.Mesh(designToLocal(new THREE.PlaneGeometry(.09, .018).translate(0, 0, .0096)), faceMat)); return g; }
function clubMesh(c){ const g = new THREE.Group(), L = c.len, wood = c.wood && c.k !== '4H', hyb = c.k === '4H';
  const gp = new THREE.Mesh(new THREE.CylinderGeometry(.0098, .0132, .27, 16, 1), gripMat2); gp.position.y = .135; g.add(gp);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(.0132, .0125, .006, 16), blackM); cap.position.y = -.002; g.add(cap);
  const shL = L - .27 - .07, sh = new THREE.Mesh(new THREE.CylinderGeometry(.0045, .0072, shL, 10), wood || hyb ? graphM : chrome); sh.position.y = .27 + shL/2; g.add(sh);
  if (wood || hyb){ const band = new THREE.Mesh(new THREE.CylinderGeometry(.0068, .0071, .05, 10), new THREE.MeshStandardMaterial({color:'#c8343a', roughness:.35})); band.position.y = .36; g.add(band); }
  const fer = new THREE.Mesh(new THREE.CylinderGeometry(.0058, .0052, .013, 12), blackM); fer.position.y = L - .07; g.add(fer);
  const hos = new THREE.Mesh(new THREE.CylinderGeometry(.0062, c.putter ? .0055 : .0078, .088, 12), wood ? crownMat : chrome); hos.position.y = L - .026; g.add(hos);
  let head, hw, fd;
  if (c.putter){ head = putterHead(); hw = .044; fd = .0115; }
  else if (wood){ const s = c.k === 'Dr' ? 1 : c.k === '3W' ? .8 : .72; head = woodHead(s); hw = .05*s; fd = .028*s; }
  else if (hyb){ head = woodHead(.62, 1.25); hw = .03; fd = .022; }
  else { head = ironHead(); hw = .034; fd = .005; }
  head.rotation.order = 'ZYX'; head.traverse(o => { if (o.isMesh){ o.castShadow = true; } }); g.add(head);
  g.userData = {head, hw, fd, loft:c.putter ? .07 : wood ? c.la*.6*Math.PI/180 : c.la*.9*Math.PI/180};
  g.traverse(o => { if (o.isMesh) o.castShadow = true; }); return g; }
function setClubLie(g, L, ph){ const {head, hw, loft} = g.userData; head.rotation.set(loft, 0, Math.PI/2 - ph); head.position.set(Math.sin(ph)*hw, L + .012 + Math.cos(ph)*hw, 0); }
const clubGs = {}; for (const c of CLUBS){ const m = clubMesh(c); m.visible = false; scene.add(m); clubGs[c.k] = m; }
const bag = new THREE.Group();
/* a tour-style stand bag: clubs go in grip-first, so you see the heads: knit covers on the woods, chrome irons and wedges, a covered putter */
{ const navy = new THREE.MeshPhysicalMaterial({color:'#1f3d66', roughness:.42, clearcoat:.7, clearcoatRoughness:.3}), white = new THREE.MeshStandardMaterial({color:'#eeeeea', roughness:.5}),
    blk = new THREE.MeshStandardMaterial({color:'#15171b', roughness:.65}), gold = new THREE.MeshStandardMaterial({color:'#e8c547', roughness:.5}), _bm = bag.userData.mats = {navy:null, gold:null},
    chrome = new THREE.MeshStandardMaterial({color:'#e4e7ea', metalness:.7, roughness:.3}), faceM = new THREE.MeshStandardMaterial({color:'#b9bdc2', metalness:.6, roughness:.45}), knitM = (c) => new THREE.MeshStandardMaterial({color:c, roughness:.95}); bag.userData.mats.navy = navy; bag.userData.mats.gold = gold;
  const add = (g, m, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.set(sx, sy, sz); bag.add(o); return o; };
  /* body, base, stripe, pocket, collar and divider top */
  add(new THREE.CylinderGeometry(.15, .135, .82, 24), navy, 0, .45, 0);
  add(new THREE.CylinderGeometry(.14, .145, .06, 24), blk, 0, .03, 0);
  add(new THREE.CylinderGeometry(.152, .152, .05, 24, 1, true), white, 0, .66, 0);
  add(new THREE.CylinderGeometry(.153, .153, .015, 24, 1, true), gold, 0, .69, 0);
  add(new THREE.BoxGeometry(.16, .3, .05), navy, 0, .36, .145); add(new THREE.BoxGeometry(.17, .012, .055), white, 0, .51, .147);
  add(new THREE.CylinderGeometry(.16, .155, .07, 24), blk, 0, .89, 0);
  add(new THREE.TorusGeometry(.158, .012, 6, 28), white, 0, .925, 0, Math.PI/2);
  add(new THREE.BoxGeometry(.3, .01, .012), white, 0, .925, -.03); add(new THREE.BoxGeometry(.3, .01, .012), white, 0, .925, .04);
  /* stand legs and strap */
  for (const sd of [-1, 1]) add(new THREE.CylinderGeometry(.007, .007, .82, 6), blk, sd*.09, .43, -.17, -.12, 0, sd*.06);
  add(new THREE.TorusGeometry(.22, .016, 6, 18, Math.PI), blk, 0, .55, -.13, 0, 0, Math.PI/2);
  /* the 14 clubs, by row: woods at the back, irons in the middle, wedges and putter at the front */
  const shaft = new THREE.CylinderGeometry(.0055, .0055, 1, 6), coverG = new THREE.SphereGeometry(1, 14, 10), pom = new THREE.SphereGeometry(.028, 8, 6), bandG = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true);
  const ironG = (() => { const sh = new THREE.Shape(); sh.moveTo(-.035, 0); sh.lineTo(.04, 0); sh.quadraticCurveTo(.05, .01, .045, .05); sh.lineTo(-.028, .036); sh.quadraticCurveTo(-.04, .02, -.035, 0);
    const g = new THREE.ExtrudeGeometry(sh, {depth:.012, bevelEnabled:true, bevelSize:.003, bevelThickness:.003, bevelSegments:1}); g.translate(0, 0, -.006); return g; })();
  const covers = [['#1f3d66', '#e8c547', .065, .13], ['#9e2b25', '#eeeeea', .058, .115], ['#1f3d66', '#9e2b25', .054, .105], ['#eeeeea', '#1f3d66', .048, .09]];
  covers.forEach(([c, c2, r, h], k) => { const x = -.09 + k*.06, z = -.07 + (k % 2)*.015, top = .97 + .16 + k*-.012;
    add(shaft, steel, x, top - .1, z, 0, 0, 0, 1, .2, 1);
    add(coverG, knitM(c), x, top, z, .12, k*.6, 0, r, h, r*.95); add(bandG, knitM(c2), x, top - h*.35, z, .12, 0, 0, r*1.02, .025, r*1.0);
    add(pom, knitM(c2), x, top + h*.95, z - .01); });
  for (let k = 0; k < 6; k++){ const x = -.1 + k*.04, z = .0 + (k % 2)*.014, y = 1.0 + k*.012; add(shaft, steel, x, y - .08, z, 0, 0, 0, 1, .16, 1); add(ironG, chrome, x, y, z, 0, 1.25 + k*.06, -.25, 1.15, 1.15, 1); }
  for (let k = 0; k < 3; k++){ const x = -.06 + k*.045, z = .075, y = 1.07 + k*.012; add(shaft, steel, x, y - .1, z, 0, 0, 0, 1, .2, 1); add(ironG, faceM, x, y, z, .35, 1.3 + k*.05, -.25, 1.15, 1.3, 1); }
  { const x = .085, z = .08, y = 1.05; add(shaft, steel, x, y - .08, z, 0, 0, 0, 1, .16, 1); add(new THREE.BoxGeometry(.1, .045, .045), white, x, y + .015, z, 0, .25, 0); add(new THREE.BoxGeometry(.102, .008, .047), gold, x, y + .032, z, 0, .25, 0); }
  /* towel clipped to the top, umbrella in its sleeve */
  { const tg = new THREE.PlaneGeometry(.16, .34, 4, 8), P = tg.attributes.position; for (let i=0;i<P.count;i++){ const y = P.getY(i), x = P.getX(i); P.setZ(i, Math.sin((y + .17)*9)*.012 + Math.sin(x*30)*.004); } tg.computeVertexNormals();
    const tw = add(tg, new THREE.MeshStandardMaterial({color:'#f2f2ee', roughness:1, side:THREE.DoubleSide}), .13, .74, .06, 0, 1.2, 0); tw.position.x = .158; add(new THREE.TorusGeometry(.012, .003, 6, 12), steel, .158, .9, .05, 0, 1.2, 0);
    add(new THREE.CylinderGeometry(.006, .006, .9, 6), blk, -.145, .7, -.06, 0, 0, .05); add(new THREE.ConeGeometry(.03, .36, 8, 1, true), new THREE.MeshStandardMaterial({color:'#9e2b25', roughness:.7, side:THREE.DoubleSide}), -.15, 1.06, -.06, Math.PI, 0, .05);
    add(new THREE.CylinderGeometry(.014, .012, .09, 10), blk, -.157, 1.25, -.06, 0, 0, .05); }
  bag.rotation.z = .2; bag.traverse(o => { if (o.isMesh){ o.castShadow = true; o.receiveShadow = true; } }); scene.add(bag); }

/* ---------- post ---------- */
let QL = 2, composer, bloomP;
function setupPost(){ const rt = new THREE.WebGLRenderTarget(1, 1, {type:THREE.HalfFloatType, samples:COARSE ? 2 : 4}); composer = new THREE.EffectComposer(R, rt); composer.addPass(new THREE.RenderPass(scene, cam));
  bloomP = new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), .12, .4, 2.2); composer.addPass(bloomP);
  composer.addPass(new THREE.ShaderPass({uniforms:{tDiffuse:{value:null}}, vertexShader:'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader:'uniform sampler2D tDiffuse; varying vec2 vU; void main(){ vec2 d = vU - .5; vec3 c = texture2D(tDiffuse, vU).rgb; float l = dot(c, vec3(.2126,.7152,.0722)); c = max(mix(vec3(l), c, 1.18), 0.); c = c*c/(c + .018)*1.018; c *= 1. - dot(d,d)*.5; gl_FragColor = vec4(c, 1.); }'}));
  composer.addPass(new THREE.OutputPass());
  /* contrast-adaptive sharpening on the final image */
  sharpP = new THREE.ShaderPass({uniforms:{tDiffuse:{value:null}, uPx:{value:new THREE.Vector2(1, 1)}, uAmt:{value:.55}},
    vertexShader:'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader:`uniform sampler2D tDiffuse; uniform vec2 uPx; uniform float uAmt; varying vec2 vU;
      void main(){ vec3 c = texture2D(tDiffuse, vU).rgb, n = texture2D(tDiffuse, vU + vec2(0., uPx.y)).rgb, s = texture2D(tDiffuse, vU - vec2(0., uPx.y)).rgb, e = texture2D(tDiffuse, vU + vec2(uPx.x, 0.)).rgb, w = texture2D(tDiffuse, vU - vec2(uPx.x, 0.)).rgb;
        vec3 mn = min(c, min(min(n, s), min(e, w))), mx = max(c, max(max(n, s), max(e, w)));
        vec3 amp = sqrt(clamp(min(mn, 1. - mx)/max(mx, 1e-4), 0., 1.)); vec3 wgt = -amp*mix(1./8., 1./5., uAmt);
        vec3 o = (c + (n + s + e + w)*wgt)/(1. + 4.*wgt); gl_FragColor = vec4(clamp(o, 0., 1.), 1.); }`});
  composer.addPass(sharpP); }
let sharpP = null;
setupPost();
let W = 1, Hh = 1, lastPR = 0;
function resize(){ W = innerWidth; Hh = innerHeight; const dpr = Math.min(devicePixelRatio || 1, QL >= 2 ? (COARSE ? 2 : 3) : QL === 1 ? 1.5 : 1), budget = QL >= 2 ? (COARSE ? 3e6 : 9e6) : QL === 1 ? 1.7e6 : .9e6, pr = Math.min(dpr, Math.sqrt(budget/(W*Hh)));
  R.setPixelRatio(pr); R.setSize(W, Hh, false); composer.setPixelRatio(pr); composer.setSize(W, Hh); if (sharpP){ sharpP.uniforms.uPx.value.set(1/(W*pr), 1/(Hh*pr)); sharpP.enabled = QL >= 1; } cam.aspect = W/Hh; cam.fov = W < Hh ? 62 : 46; cam.updateProjectionMatrix();
  const cv = $('cv'); cv.width = W*pr; cv.height = Hh*pr; lastPR = pr; }
addEventListener('resize', resize);
function setQuality(q){ QL = clamp(q, 0, 2); su.cloudOn.value = QL > 0 ? 1 : 0; const e = QL >= 2 ? 40 : 55; shc.left = shc.bottom = -e; shc.right = shc.top = e; shc.updateProjectionMatrix(); { const ms = QL >= 2 ? (COARSE ? 2048 : 4096) : QL === 1 ? (COARSE ? 1536 : 2048) : 1024; sun.shadow.mapSize.set(ms, ms); } if (sun.shadow.map){ sun.shadow.map.dispose(); sun.shadow.map = null; } R.shadowMap.autoUpdate = true; R.shadowMap.needsUpdate = true; if (bloomP) bloomP.enabled = QL >= 2 && !COARSE; resize(); }

/* the green slopes, so the cup's rim and the top of its liner follow the ground right round the hole instead of sitting flat */
function conformCup(gy){ const U = pinG.userData, px = pinG.position.x, pz = pinG.position.z, py = pinG.position.y;
  for (const [m, off] of U.rings || []){ const a = m.geometry.attributes.position; if (!m.userData.p0) m.userData.p0 = a.array.slice();
    const p0 = m.userData.p0; for (let i = 0; i < a.count; i++){ const x = p0[i*3], y = p0[i*3+1]; a.array[i*3+2] = gy(px + x, pz - y) - py + off - m.position.y; } a.needsUpdate = true; m.geometry.computeBoundingSphere(); }
  const w = U.wall; if (w){ const a = w.geometry.attributes.position; if (!w.userData.p0) w.userData.p0 = a.array.slice(); const p0 = w.userData.p0;
    for (let i = 0; i < a.count; i++){ const x = p0[i*3], y = p0[i*3+1], z = p0[i*3+2]; a.array[i*3+1] = y > 0 ? gy(px + x, pz + z) - py - .004 - w.position.y : y; } a.needsUpdate = true; w.geometry.computeBoundingSphere(); } }

/* ======================= gallery: spectators, ropes, grandstand, TV tower ======================= */
/* one merged low-poly spectator, origin at the feet, facing +z. aPart picks the colour (0 skin, 1 shirt, 2 pants, 3 hat, 4 shoes), aArm marks the arms (+1 left, -1 right) */
const FAN_GEO = (() => {
  /* a spectator, feet at y=0, facing +z. part: 0 skin, 1 shirt, 2 pants, 3 hat, 4 shoes, 5 hair. arm: -1/1 for the arm pieces (they pivot at the shoulder in the shader) */
  const gs = [], V2 = (a, b) => new THREE.Vector2(a, b);
  const put = (g, part, arm, x, y, z) => { g.translate(x, y, z); const n = g.attributes.position.count; g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Array(n).fill(part), 1)); g.setAttribute('aArm', new THREE.Float32BufferAttribute(new Array(n).fill(arm), 1)); gs.push(g.index ? g.toNonIndexed() : g); };
  const lathe = (pts, seg) => { const g = new THREE.LatheGeometry(pts.map(p => V2(p[0], p[1])), seg); g.computeVertexNormals(); return g; };
  for (const s of [1, -1]){
    { const sh = new THREE.SphereGeometry(.058, 6, 4); sh.scale(.95, .55, 2.15); put(sh, 4, 0, .1*s, .034, .05); }
    /* leg: ankle, calf, knee, thigh, hip; knee near y=.48 so the seated pose can fold it */
    put(lathe([[.001, .06], [.043, .07], [.05, .16], [.062, .3], [.052, .46], [.057, .5], [.08, .68], [.092, .84], [.09, .86]], 7), 2, 0, .1*s, 0, 0);
    { const q = new THREE.SphereGeometry(.064, 6, 4); q.scale(1.05, .8, .95); put(q, 1, s, .195*s, 1.425, 0); }                                           /* shoulder */
    put(lathe([[.058, 1.17], [.06, 1.3], [.064, 1.42]], 6), 1, s, .235*s, 0, 0);                                 /* sleeve */
    put(lathe([[.044, 1.11], [.048, 1.18]], 6), 0, s, .235*s, 0, 0);                                              /* upper arm below the sleeve */
    put(lathe([[.03, .885], [.034, .93], [.044, 1.07], [.046, 1.13]], 6), 0, s, .235*s, 0, 0);                    /* forearm */
    { const h = new THREE.SphereGeometry(.044, 5, 4); h.scale(.75, 1.25, .55); put(h, 0, s, .235*s, .84, .005); } /* hand */
  }
  { const p = new THREE.SphereGeometry(.19, 8, 4); p.scale(1, .62, .74); put(p, 2, 0, 0, .9, 0); }                  /* seat of the pants */
  { const t = lathe([[.16, .9], [.165, .98], [.172, 1.08], [.188, 1.22], [.19, 1.33], [.17, 1.43], [.11, 1.49], [.055, 1.53]], 10); t.scale(1, 1, .66); put(t, 1, 0, 0, 0, 0); }
  put(lathe([[.048, 1.5], [.05, 1.62]], 6), 0, 0, 0, 0, .005);                                        /* neck */
  { const h = new THREE.SphereGeometry(.1, 9, 6); h.scale(.9, 1.1, 1); put(h, 0, 0, 0, 1.7, .012); }               /* head */
  { const n = new THREE.ConeGeometry(.018, .045, 5); n.rotateX(Math.PI/2); put(n, 0, 0, 0, 1.685, .112); }          /* nose */
  { const h = new THREE.SphereGeometry(.108, 8, 3, 0, Math.PI*2, 0, Math.PI*.56); h.rotateX(-.5); h.scale(.95, 1.04, 1.04); put(h, 5, 0, 0, 1.712, -.006); }
  put(lathe([[.112, 1.77], [.106, 1.81], [.07, 1.835], [.001, 1.84]], 8), 3, 0, 0, 0, 0);                           /* cap */
  { const b = new THREE.CylinderGeometry(.1, .1, .012, 6, 1, false, -Math.PI/2, Math.PI); b.scale(1, 1, .9); put(b, 3, 0, 0, 1.775, .07); } /* brim */
  const g = THREE.BufferGeometryUtils.mergeGeometries(gs.map(x => { for (const k of Object.keys(x.attributes)) if (!['position', 'normal', 'aPart', 'aArm'].includes(k)) x.deleteAttribute(k); return x; }));
  g.computeBoundingSphere(); return g;
})();
const FAN_LO = (() => {
  const gs = [];
  const put = (g, part, arm, x, y, z) => { g.translate(x, y, z); const n = g.attributes.position.count; g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Array(n).fill(part), 1)); g.setAttribute('aArm', new THREE.Float32BufferAttribute(new Array(n).fill(arm), 1)); gs.push(g.index ? g.toNonIndexed() : g); };
  for (const s of [1, -1]){
    put(new THREE.BoxGeometry(.11, .07, .26), 4, 0, .1*s, .035, .04);
    put(new THREE.CylinderGeometry(.088, .07, .82, 7, 1, true), 2, 0, .1*s, .46, 0);
    put(new THREE.CylinderGeometry(.056, .05, .28, 6, 1, true), 1, s, .25*s, 1.27, 0);
    put(new THREE.CylinderGeometry(.045, .04, .3, 6, 1, true), 0, s, .25*s, .98, 0);
    put(new THREE.IcosahedronGeometry(.046, 0), 0, s, .25*s, .8, .01);
  }
  put(new THREE.BoxGeometry(.4, .22, .24), 2, 0, 0, .92, 0);
  { const t = new THREE.CylinderGeometry(.2, .17, .54, 7, 1); t.scale(1, 1, .68); put(t, 1, 0, 0, 1.25, 0); }
  { const t = new THREE.SphereGeometry(.2, 7, 3, 0, Math.PI*2, 0, Math.PI/2); t.scale(1.05, .35, .7); put(t, 1, 0, 0, 1.51, 0); }
  put(new THREE.CylinderGeometry(.05, .055, .1, 6, 1, true), 0, 0, 0, 1.56, 0);
  { const h = new THREE.SphereGeometry(.105, 7, 5); h.scale(.92, 1.05, 1); put(h, 0, 0, 0, 1.7, .01); }
  { const h = new THREE.SphereGeometry(.114, 8, 4, 0, Math.PI*2, 0, Math.PI*.58); h.rotateX(-.55); h.scale(.95, 1.04, 1.04); put(h, 5, 0, 0, 1.71, -.012); }
  put(new THREE.CylinderGeometry(.118, .12, .07, 8, 1, true), 3, 0, 0, 1.8, 0);
  { const b = new THREE.BoxGeometry(.2, .015, .11); put(b, 3, 0, 0, 1.76, .14); }
  const g = THREE.BufferGeometryUtils.mergeGeometries(gs.map(x => { for (const k of Object.keys(x.attributes)) if (!['position', 'normal', 'aPart', 'aArm'].includes(k)) x.deleteAttribute(k); return x; }));
  g.computeBoundingSphere(); return g;
})();
const CROWD = {clap:0, cheer:0, tClap:0, tCheer:0};
const crowdU = {uTime:TU.uTime, uClap:{value:0}, uCheer:{value:0}, uLook:{value:new THREE.Vector3()}, uBall:{value:new THREE.Vector3(1e5, 0, 1e5)}, uAim:{value:new THREE.Vector3(1e5, 0, 1e5)}};
const fanMat = new THREE.MeshStandardMaterial({color:'#ffffff', roughness:.82, metalness:0});
fanMat.onBeforeCompile = sh => {
  Object.assign(sh.uniforms, crowdU);
  sh.vertexShader = `attribute float aPart; attribute float aArm; attribute vec3 iShirt; attribute vec3 iPants; attribute vec3 iSkin; attribute vec3 iHat; attribute vec4 iInfo;
uniform float uTime; uniform float uClap; uniform float uCheer; uniform vec3 uLook; uniform vec3 uBall; uniform vec3 uAim; varying vec3 vPC; varying vec3 vOP; varying float vFl;
vec3 rotX(vec3 d, float a){ float c = cos(a), s = sin(a); return vec3(d.x, d.y*c + d.z*s, -d.y*s + d.z*c); }
` + sh.vertexShader.replace('#include <begin_vertex>', `
  vec3 transformed = position; float ph = iInfo.x; vOP = position;
  float clap = clamp(uClap*1.7 - iInfo.z*.7, 0., 1.), cheer = clamp(uCheer*1.7 - iInfo.z*.7, 0., 1.), act = max(clap, cheer);
  float hb = fract(ph*3.31), build = .9 + hb*.32, belly = step(.72, hb)*(hb - .72)*1.6, pose = floor(fract(ph*13.7)*4.);
  vFl = fract(ph*7.13);
  /* build: wider through the body, a little belly on some */
  if (aArm == 0. && position.y > .6 && position.y < 1.5){ transformed.x *= build; transformed.z *= mix(1., build, .7);
    if (aPart == 1. && position.z > 0.) transformed.z += belly*.07*exp(-pow((position.y - 1.08)/.13, 2.)); }
  if (aArm != 0.) transformed.x += aArm*(build - 1.)*.19;
  if (iInfo.y > .5 && aArm == 0. && position.y < .86){ /* seated: thighs forward, shins hang */
    if (position.y > .47){ transformed.y = .86 + position.z; transformed.z = .86 - position.y; }
    else { transformed.y = position.y + .39; transformed.z = position.z + .39; } }
  if (aArm != 0.){
    /* resting arms: 0 by the side, 1 folded across the chest, 2 behind the back, 3 hands in pockets; seated fans rest them on their knees */
    float sf = pose == 1. ? .22 : pose == 2. ? -.28 : .04, eb = pose == 1. ? 1.75 : pose == 2. ? -.95 : pose == 3. ? .3 : .18, inw = pose == 1. ? .17 : pose == 2. ? .1 : pose == 3. ? .03 : 0.;
    if (iInfo.y > .5){ sf = .42; eb = 1.05; inw = .02; }
    sf = mix(sf, 0., act); eb = mix(eb, mix(.55, .15, cheer), act); inw *= 1. - act;
    vec3 sp = vec3(transformed.x - position.x + .235*aArm, 1.42, 0.), E = vec3(sp.x, 1.13, 0.);
    vec3 p = transformed;
    if (position.y < 1.13){ vec3 d = rotX(p - E, eb); float u = clamp((1.13 - position.y)/.29, 0., 1.); d.x -= aArm*inw*u; p = E + d; }
    vec3 d = p - sp; float t = clamp(length(d)/.66, 0., 1.);
    float a = clap*1.3 + cheer*1.55 + sf + .05*sin(uTime*.9 + ph*5.);
    d = rotX(d, a);
    float cin = clap*(1. - cheer)*(.78 + .22*sin(uTime*21. + ph*9.));
    d.x -= aArm*.23*t*cin; d.x += aArm*.12*t*cheer; transformed = sp + d; }
  /* everyone watches the ball: turn the head toward it (and the chest a little) */
  { vec3 ip = (instanceMatrix*vec4(0., 0., 0., 1.)).xyz; float sc = dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz);
    vec3 rl = transpose(mat3(instanceMatrix))*(uLook - ip)/sc; float yaw = clamp(atan(rl.x, rl.z), -1.15, 1.15) + .12*sin(uTime*.31 + ph*4.);
    float w = smoothstep(1.48, 1.56, position.y) + smoothstep(1.02, 1.4, position.y)*.22*(aArm == 0. ? 1. : 0.);
    if (aArm == 0. && w > 0.){ float c = cos(yaw*w), s = sin(yaw*w); transformed.xz = vec2(transformed.x*c + transformed.z*s, -transformed.x*s + transformed.z*c); } }
  if (aPart > 2.5 && aPart < 3.5 && iInfo.w < .5) transformed = vec3(0., 1.7, 0.);
  transformed.x += sin(uTime*.8 + ph*6.)*.018*(position.y/1.7)*(1. - iInfo.y);
  transformed.y += cheer*max(0., sin(uTime*8.5 + ph*3.))*.07*(1. - iInfo.y*.6);
  { vec4 iw = modelMatrix*instanceMatrix*vec4(0., 0., 0., 1.); if (distance(iw.xz, cameraPosition.xz) < 7.5) transformed = vec3(0.);
    /* marshals keep the gallery off the ball and out of the first part of the shot */
    vec2 ab = uAim.xz - uBall.xz, ap = iw.xz - uBall.xz; float L = max(length(ab), .001), u = clamp(dot(ap, ab)/(L*L), 0., 1.), along = u*L;
    float lane = distance(iw.xz, uBall.xz + ab*u);
    if (distance(iw.xz, uBall.xz) < 6.5 || (lane < 3.2 && along < min(40., L - 4.))) transformed = vec3(0.); }
  float hs = fract(ph*5.3); vec3 hair = hs < .45 ? vec3(.05, .035, .025) : hs < .7 ? vec3(.2, .11, .05) : hs < .85 ? vec3(.55, .42, .24) : vec3(.55, .55, .55);
  vec3 shoe = fract(ph*3.7) < .6 ? vec3(.9) : fract(ph*3.7) < .85 ? vec3(.12) : vec3(.55, .42, .3);
  vPC = aPart < .5 ? iSkin : aPart < 1.5 ? iShirt : aPart < 2.5 ? iPants : aPart < 3.5 ? iHat : aPart < 4.5 ? shoe : hair;
  /* shorts on some: bare legs below the knee; long sleeves on others */
  if (aPart > 1.5 && aPart < 2.5 && position.y < .47 && vFl > .55) vPC = iSkin;
  if (aPart < .5 && aArm != 0. && position.y > .95 && vFl < .18) vPC = iShirt;
  if (aPart > 1.5 && aPart < 2.5 && abs(position.y - .87) < .02) vPC = vFl > .4 ? vec3(.08) : vec3(.35, .22, .12); /* belt */`);
  sh.fragmentShader = 'varying vec3 vPC; varying vec3 vOP; varying float vFl;\n' + sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', `vec3 pc = vPC;
    if (vFl > .78 && vFl < .9 && vOP.y > .95 && vOP.y < 1.5 && abs(vOP.x) < .2) pc = mix(pc, vec3(.95), step(.5, fract(vOP.y*16.)));   /* striped shirt */
    if (vFl > .3 && vFl < .55 && vOP.y > 1.675 && vOP.y < 1.715 && vOP.z > .05 && abs(vOP.x) < .09) pc = vec3(.03);                    /* sunglasses */
    if (vOP.y > 1.43 && vOP.y < 1.5 && vOP.z > .07 && abs(vOP.x) < .06 && vFl < .6) pc *= .82;                                             /* collar shadow */
    vec4 diffuseColor = vec4( diffuse*pc, opacity );`);
};
const SHIRTS = ['#f4f4f2', '#f4f4f2', '#1f3a68', '#8fb8de', '#c8343a', '#2f6b3b', '#e6c94b', '#e88aa0', '#5b5f66', '#111418', '#f08a3c', '#7d5ba6', '#9fd3c7', '#d9d2c0'];
const PANTS = ['#d2c3a0', '#1d2638', '#6c7078', '#e9e6dc', '#24262b', '#3c5a80', '#8a7a5c'];
const SKINS = ['#f1c9a5', '#e0ac85', '#c68a62', '#a0694a', '#7a4b33', '#4e2f22', '#f6d6bd'];
const HATS = ['#f4f4f2', '#1d2638', '#111418', '#b33236', '#d2c3a0', '#2f6b3b'];
const standMat = new THREE.MeshStandardMaterial({color:'#2c4a35', roughness:.6, metalness:.35});
const deckMat = new THREE.MeshStandardMaterial({color:'#b9bec4', roughness:.45, metalness:.7});
const postMat = new THREE.MeshStandardMaterial({color:'#7d838a', roughness:.5, metalness:.8});
const stakeMat = new THREE.MeshStandardMaterial({color:'#f2f2ee', roughness:.6});
const ropeMat = new THREE.MeshStandardMaterial({color:'#e9cf3a', roughness:.7});
const glassMat = new THREE.MeshPhysicalMaterial({color:'#1a2430', roughness:.08, metalness:.2, clearcoat:1});
function bannerTex(txt, w = 1024, h = 128){ const [c, g] = mkC(w, h); g.fillStyle = '#1e4a2c'; g.fillRect(0, 0, w, h); g.fillStyle = '#e9cf3a'; g.fillRect(0, h - 10, w, 10); g.fillRect(0, 0, w, 6);
  g.fillStyle = '#fff'; g.font = `700 ${Math.round(h*.46)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, w/2, h*.52);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
let galleryObjs = [], fanClumps = [];
/* plan where the gallery goes: done on the hole data before trees are built, so trees are cleared from under the stands */
function planGallery(H, q){
  const r = rngF(H.seed + 4242), dens = [.4, .65, 1][q], fans = [], ropes = [], boxes = [];
  const G = H.G, gd = H.gd, pp = [gd[1], -gd[0]];
  const bad = (x, z) => { if (!H.inBounds(x, z)) return true; const l = H.lie(x, z); if (l === 2 || l === 3 || l === 4 || l === 5 || l === 6) return true;
    return H.water.some(w => H.ell(w, x, z) < (w.ocean ? 1.01 : 1.35)) || H.bunk.some(b => H.ell(b, x, z) < 1.4); };
  const nearTree = (x, z, d) => { for (let i=-1;i<=1;i++) for (let j=-1;j<=1;j++){ const L = H.treeGrid.get((Math.floor(x/10) + i) + ',' + (Math.floor(z/10) + j)); if (L) for (const t of L) if (Math.hypot(t.x - x, t.z - z) < d) return true; } return false; };
  const fan = (x, z, fx, fz, seated = 0, y) => { if (r() > dens) return; fans.push({x, z, y:y ?? H.height(x, z), yaw:Math.atan2(fx - x, fz - z) + (r() - .5)*.5, seated, s:.92 + r()*.16}); };
  const ropeLine = pts => { for (let i=0;i<pts.length-1;i++){ const a = pts[i], b = pts[i+1]; if (!bad(a[0], a[1]) && !bad(b[0], b[1])) ropes.push([a[0], a[1], b[0], b[1]]); } };
  /* tee: gallery down both sides and behind */
  for (const s of [1, -1]){ ropeLine([[9.5*s, -15], [9.5*s, -5], [9.5*s, 5]]);
    for (let z = -13; z < 5; z += .8) for (let row = 0; row < 3; row++){ const x = (10.6 + row*.85 + (r() - .5)*.3)*s, zz = z + (row%2)*.4; if (!bad(x, zz) && r() < .8) fan(x, zz, 0, -3); } }
  ropeLine([[-9.5, -15.5], [0, -15.5], [9.5, -15.5]]);
  for (let x = -9; x < 9; x += .8) for (let row = 0; row < 2; row++){ const z = -16.6 - row*.85; if (!bad(x, z) && r() < .8) fan(x + (row%2)*.4, z, 0, 0); }
  /* grandstand behind the green, facing back down the hole */
  const back = H.ga*2.1 + 6, C = [G[0] + gd[0]*back, G[1] + gd[1]*back], WD = 24 + r()*8, ROWS = 7, RD = .85, RH = .42;
  const stand = {c:C, w:WD, rows:ROWS, d:ROWS*RD, yaw:Math.atan2(-gd[0], -gd[1])};
  { let mn = 1e9; for (let i=-1;i<=1;i+=.5) for (let j=0;j<=1;j+=.5){ const x = C[0] + pp[0]*WD/2*i + gd[0]*stand.d*j, z = C[1] + pp[1]*WD/2*i + gd[1]*stand.d*j; mn = Math.min(mn, H.height(x, z)); } stand.y0 = mn; }
  boxes.push({c:[C[0] + gd[0]*stand.d/2, C[1] + gd[1]*stand.d/2], u:gd, hu:stand.d/2 + 5, hv:WD/2 + 5});
  for (let i=0;i<ROWS;i++){ const n = Math.floor(WD/.62); for (let k=0;k<n;k++){ if (r() > .88) continue; const v = (k + .5)/n - .5, dd = (i + .55)*RD;
      const x = C[0] + pp[0]*v*WD + gd[0]*dd, z = C[1] + pp[1]*v*WD + gd[1]*dd; fan(x, z, x - gd[0]*10, z - gd[1]*10, 1, stand.y0 + .35 + (i + 1)*RH - .45); } }
  /* around the green: three loose rows behind a rope, leaving the approach and the stand open */
  const ring = (k, step, rows) => { const per = 2*Math.PI*Math.sqrt((H.ga*H.ga + H.gb*H.gb)/2)*k;
    for (let t = 0; t < per; t += step){ const a = t/per*Math.PI*2; if (Math.abs(Math.cos(a/2)) < .42) continue; /* the front (a near pi) is the approach */
      if (Math.cos(a) > .82) continue; for (let row = 0; row < rows; row++){ const kk = k + row*.055 + (r() - .5)*.02, x = G[0] + gd[0]*Math.cos(a)*H.ga*kk + pp[0]*Math.sin(a)*H.gb*kk, z = G[1] + gd[1]*Math.cos(a)*H.ga*kk + pp[1]*Math.sin(a)*H.gb*kk;
        if (!bad(x, z) && !nearTree(x, z, 1.4) && r() < .82) fan(x, z, G[0], G[1]); } } };
  { const k0 = 1.9 + (H.bunk.filter(b => b.gs).reduce((m, b) => Math.max(m, H.gq(b.x, b.z) + .45), 0) > 1.9 ? .25 : 0); ring(k0 + .08, .75, H.stadium ? 10 : 3); if (H.stadium){ ring(k0 + .7, .6, 8); }
    const pts = []; for (let i=0;i<=72;i++){ const a = i/72*Math.PI*2; if (Math.abs(Math.cos(a/2)) < .42 || Math.cos(a) > .82){ ropeLine(pts.splice(0)); continue; } pts.push([G[0] + gd[0]*Math.cos(a)*H.ga*k0 + pp[0]*Math.sin(a)*H.gb*k0, G[1] + gd[1]*Math.cos(a)*H.ga*k0 + pp[1]*Math.sin(a)*H.gb*k0]); } ropeLine(pts); }
  /* TV tower beside the green: the commentators' booth */
  const side = r() < .5 ? 1 : -1, tw = {c:[G[0] + pp[0]*side*(H.gb*2.6 + 9) - gd[0]*H.ga*.4, G[1] + pp[1]*side*(H.gb*2.6 + 9) - gd[1]*H.ga*.4]};
  tw.y0 = H.height(tw.c[0], tw.c[1]); tw.yaw = Math.atan2(G[0] - tw.c[0], G[1] - tw.c[1]); boxes.push({c:tw.c, u:gd, hu:6, hv:6});
  /* landing zone on par 4s and 5s: a thin line of fans behind a rope on each side */
  if (H.par > 3) for (const s of [1, -1]){ const ad = H.fw/2 + H.roughW*.75, s0 = 215/YD, s1 = Math.min(H.L - 60, 290/YD), pts = [];
    for (let ss = s0; ss < s1; ss += 3){ const p = H.atS(ss, s*(ad - 1.2)); pts.push([p[0], p[1]]); } ropeLine(pts);
    for (let ss = s0; ss < s1; ss += 1.1) for (let row = 0; row < 2; row++){ const p = H.atS(ss + row*.5, s*(ad + row*.85)), c = H.atS(ss, 0); if (!bad(p[0], p[1]) && !nearTree(p[0], p[1], 1.3) && r() < .55) fan(p[0], p[1], c[0], c[1]); } }
  /* clear trees under the stand and the tower */
  const inBox = (t, b) => { const dx = t.x - b.c[0], dz = t.z - b.c[1], u = dx*b.u[0] + dz*b.u[1], v = dx*b.u[1] - dz*b.u[0]; return Math.abs(u) < b.hu && Math.abs(v) < b.hv; };
  H.trees = H.trees.filter(t => !boxes.some(b => inBox(t, b)));
  H.treeGrid = new Map(); for (const t of H.trees){ const k = Math.floor(t.x/10) + ',' + Math.floor(t.z/10); if (!H.treeGrid.has(k)) H.treeGrid.set(k, []); H.treeGrid.get(k).push(t); }
  H.gallery = {fans, ropes, stand, tower:tw, r};
}
function buildGallery(H){
  for (const o of galleryObjs){ holeObjs.remove(o); o.traverse(m => { if (m.isMesh || m.isInstancedMesh){ m.geometry.dispose(); } }); } galleryObjs = [];
  const Gl = H.gallery, r = Gl.r, add = o => { holeObjs.add(o); galleryObjs.push(o); };
  /* spectators */
  /* spectators, in clumps of about 40 m: the clump the camera is near gets the detailed figure, the rest a light one */
  const F = Gl.fans, c = new THREE.Color(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const pick = a => a[Math.floor(r()*a.length)];
  const cells = new Map(); for (const f of F){ const k = Math.floor(f.x/40) + ',' + Math.floor(f.z/40); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(f); }
  fanClumps = [];
  for (const L of cells.values()){ const n = L.length, cols = {iShirt:[], iPants:[], iSkin:[], iHat:[], iInfo:[]}, push3 = (k, hex) => { c.set(hex); cols[k].push(c.r, c.g, c.b); };
    const gH = FAN_GEO.clone(), gL = FAN_LO.clone(), hi = new THREE.InstancedMesh(gH, fanMat, n), lo = new THREE.InstancedMesh(gL, fanMat, n); let cx = 0, cz = 0;
    L.forEach((f, i) => { m.compose(V3(f.x, f.y, f.z), q.setFromEuler(e.set(0, f.yaw, 0)), V3(f.s, f.s*(.94 + r()*.12), f.s)); hi.setMatrixAt(i, m); lo.setMatrixAt(i, m); cx += f.x/n; cz += f.z/n;
      push3('iShirt', pick(SHIRTS)); push3('iPants', pick(PANTS)); push3('iSkin', pick(SKINS)); push3('iHat', pick(HATS)); cols.iInfo.push(r()*6.28, f.seated, r(), r() < .55 ? 1 : 0); });
    for (const k in cols){ const at = new THREE.InstancedBufferAttribute(new Float32Array(cols[k]), k === 'iInfo' ? 4 : 3); gH.setAttribute(k, at); gL.setAttribute(k, at); }
    let rad = 0; for (const f of L) rad = Math.max(rad, Math.hypot(f.x - cx, f.z - cz));
    for (const o of [hi, lo]){ o.castShadow = false; o.receiveShadow = QL >= 2; o.instanceMatrix.needsUpdate = true; o.computeBoundingSphere(); add(o); }
    hi.visible = false; fanClumps.push({hi, lo, x:cx, z:cz, rad}); }
  /* ropes and stakes */
  const R2 = Gl.ropes, stk = new THREE.InstancedMesh(new THREE.CylinderGeometry(.02, .02, .95, 5).translate(0, .475, 0), stakeMat, R2.length*2), rp = new THREE.InstancedMesh(new THREE.CylinderGeometry(.011, .011, 1, 4).translate(0, .5, 0).rotateX(Math.PI/2), ropeMat, R2.length);
  R2.forEach((s, i) => { const ya = H.height(s[0], s[1]), yb = H.height(s[2], s[3]), a = V3(s[0], ya, s[1]), b = V3(s[2], yb, s[3]);
    m.makeTranslation(a.x, a.y, a.z); stk.setMatrixAt(i*2, m); m.makeTranslation(b.x, b.y, b.z); stk.setMatrixAt(i*2 + 1, m);
    const pa = a.clone().setY(a.y + .82), pb = b.clone().setY(b.y + .82), d = pb.clone().sub(pa), L = d.length();
    m.lookAt(pa, pb, V3(0, 1, 0)); m.scale(V3(1, 1, -L)); m.setPosition(pa); rp.setMatrixAt(i, m); });
  for (const o of [stk, rp]){ o.castShadow = QL >= 2; o.instanceMatrix.needsUpdate = true; o.computeBoundingSphere(); add(o); }
  /* grandstand */
  const st = Gl.stand, sg = new THREE.Group(), RH = .42, RD = st.d/st.rows;
  sg.position.set(st.c[0], st.y0, st.c[1]); sg.rotation.y = st.yaw + Math.PI; /* local +z runs up the rows, away from the green */
  for (let i=0;i<st.rows;i++){ const y = .35 + (i + 1)*RH;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(st.w, .07, RD), deckMat); deck.position.set(0, y, (i + .5)*RD); sg.add(deck);
    const riser = new THREE.Mesh(new THREE.BoxGeometry(st.w, RH, .04), standMat); riser.position.set(0, y - RH/2, i*RD); sg.add(riser); }
  const top = .35 + st.rows*RH;
  const wall = new THREE.Mesh(new THREE.BoxGeometry(st.w + .4, 2.4, .12), [standMat, standMat, standMat, standMat, standMat, new THREE.MeshStandardMaterial({map:bannerTex(`THE CADDIE INVITATIONAL  ·  HOLE ${H.num}`), roughness:.6})]);
  wall.position.set(0, top + 1.1, st.d + .06); sg.add(wall);
  const front = new THREE.Mesh(new THREE.BoxGeometry(st.w + .4, 1.1, .08), [standMat, standMat, standMat, standMat, standMat, new THREE.MeshStandardMaterial({map:bannerTex('CADDIE CLASSIC', 1024, 96), roughness:.6})]);
  front.position.set(0, .2, -.1); sg.add(front);
  for (const s of [1, -1]){ const sw = new THREE.Mesh(new THREE.BoxGeometry(.1, top + 1.2, st.d + .2), standMat); sw.position.set(s*(st.w/2 + .2), (top + 1.2)/2 - .4, st.d/2); sg.add(sw); }
  for (let x = -st.w/2 + 1; x < st.w/2; x += 3) for (let z = 1; z <= st.d; z += 2.5){ const h = .35 + (z/RD)*RH + 3, p = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, h, 6), postMat); p.position.set(x, .35 + (z/RD)*RH - h/2, z); sg.add(p); }
  sg.traverse(o => { if (o.isMesh){ o.castShadow = true; o.receiveShadow = true; } }); add(sg);
  /* TV tower with the booth on top */
  const tw = Gl.tower, tg = new THREE.Group(); tg.position.set(tw.c[0], tw.y0, tw.c[1]); tg.rotation.y = tw.yaw; const TH = 7;
  for (const sx of [-1.4, 1.4]) for (const sz of [-1.1, 1.1]){ const p = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, TH + 1, 6), postMat); p.position.set(sx, (TH + 1)/2 - 1, sz); tg.add(p); }
  for (let y = 1; y < TH; y += 1.5) for (const sz of [-1.1, 1.1]){ const b = new THREE.Mesh(new THREE.BoxGeometry(2.8, .05, .05), postMat); b.position.set(0, y, sz); b.rotation.z = (y/1.5)%2 < 1 ? .5 : -.5; tg.add(b); }
  const cab = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.3, 2.8), standMat); cab.position.set(0, TH + 1.15, 0); tg.add(cab);
  const win = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.0, .05), glassMat); win.position.set(0, TH + 1.45, 1.42); tg.add(win);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, .42), new THREE.MeshStandardMaterial({map:bannerTex('CADDIE TV', 512, 72), roughness:.6})); sign.position.set(0, TH + .5, 1.43); tg.add(sign);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(3.8, .12, 3.2), deckMat); roof.position.set(0, TH + 2.36, 0); tg.add(roof);
  const camB = new THREE.Mesh(new THREE.BoxGeometry(.35, .35, .7), new THREE.MeshStandardMaterial({color:'#1b1d22', roughness:.4, metalness:.6})); camB.position.set(.9, TH + 2.65, .6); tg.add(camB);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(.1, .12, .3, 12).rotateX(Math.PI/2), glassMat); lens.position.set(.9, TH + 2.65, 1.05); tg.add(lens);
  tg.traverse(o => { if (o.isMesh){ o.castShadow = true; o.receiveShadow = true; } }); add(tg);
}
/* crowd reactions: 'clap', 'cheer' (claps, arms up, a roar), 'groan' */
function crowdReact(kind, k = 1){ if (kind === 'clap'){ CROWD.tClap = Math.max(CROWD.tClap, 2.6*k); CROWD.clapK = k; SND.clap(k); }
  else if (kind === 'cheer'){ CROWD.tCheer = 2.4; CROWD.tClap = 3.8; CROWD.clapK = 1; SND.roar(k); SND.clap(1); }
  else if (kind === 'groan') SND.groan(k); }
function crowdTick(dt){ CROWD.tClap = Math.max(0, CROWD.tClap - dt); CROWD.tCheer = Math.max(0, CROWD.tCheer - dt);
  const tc = CROWD.tClap > 0 ? Math.min(1, CROWD.tClap)*(CROWD.clapK || 1) : 0, th = CROWD.tCheer > 0 ? Math.min(1, CROWD.tCheer) : 0;
  CROWD.clap += (tc - CROWD.clap)*Math.min(1, dt*6); CROWD.cheer += (th - CROWD.cheer)*Math.min(1, dt*6); crowdU.uClap.value = CROWD.clap; crowdU.uCheer.value = CROWD.cheer; crowdU.uLook.value.copy(ballM.position);
  if (typeof S !== 'undefined' && S && S.ball && H){ crowdU.uBall.value.set(S.ball[0], S.ball[1], S.ball[2]); const a = S.aim || H.pin; crowdU.uAim.value.set(a[0], 0, a[1]); }
  for (const k of fanClumps){ const near = Math.hypot(cam.position.x - k.x, cam.position.z - k.z) - k.rad < (QL >= 2 ? (COARSE ? 20 : 45) : QL === 1 ? 10 : -1); k.hi.visible = near; k.lo.visible = !near; } }

/* ======================= weather =======================
   Each round gets its own sky: clear, overcast, evening light, or rain. */
const WX0 = {sun:SUN.clone(), sunC:sun.color.clone(), sunI:sun.intensity, fog:FOGC.clone(), fogD:scene.fog.density, exp:R.toneMappingExposure, envI:scene.environmentIntensity,
  tu:su.turbidity.value, ra:su.rayleigh.value, mc:su.mieCoefficient.value, cc:su.cloudCoverage.value, cd:su.cloudDensity.value};
const hemiL = scene.children.find(o => o.isHemisphereLight), WX0h = hemiL ? hemiL.intensity : 0;
const WXS = {
  clear:{n:'Clear'},
  overcast:{n:'Overcast', grey:.7, greyK:.9, sunI:1.1, hemi:.5, envI:.7, exp:.8, fog:'#9aa4aa', fogD:.0007, tu:10, ra:1.6, mc:.01, cc:.8, cd:.7},
  evening:{n:'Evening', sun:[.7, .2, -.68], sunC:'#ffb985', sunI:3.6, hemi:.65, envI:.8, exp:1.14, fog:'#c7a993', fogD:.0006, tu:4.5, ra:2.6, mc:.004, cc:.35, cd:.45},
  golden:{n:'Golden hour', sun:[.8, .2, -.56], sunC:'#ffc994', sunI:4.2, hemi:.7, envI:.85, exp:1.2, fog:'#e3b98e', fogD:.00055, tu:3.5, ra:2.2, mc:.0045, cc:.25, cd:.4},
  rain:{n:'Rain', grey:.85, greyK:.75, sunI:.45, hemi:.4, envI:.45, exp:.62, fog:'#7d868c', fogD:.00105, tu:14, ra:1.8, mc:.012, cc:.85, cd:.8, wet:1}};
TU.uWet = {value:0};
/* grey the sky down on dull days (the sky model alone stays too blue and pink) */
const skyGrey = {value:0}, skyGreyK = {value:1};
function greySky(m){ m.uniforms.uGrey = skyGrey; m.uniforms.uGreyK = skyGreyK; if (m.fragmentShader.includes('uGrey')) return;
  m.fragmentShader = 'uniform float uGrey; uniform float uGreyK;\n' + m.fragmentShader.replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(dot(gl_FragColor.rgb, vec3(.3, .59, .11)))*uGreyK, uGrey);\n#include <tonemapping_fragment>'); m.needsUpdate = true; }
greySky(sky.material);
let WX = 'clear';
function pickWx(seed){ const r = rngF((seed ^ 0x51ed27) >>> 0)(); return r < .44 ? 'clear' : r < .6 ? 'golden' : r < .76 ? 'overcast' : r < .9 ? 'evening' : 'rain'; }
function applyWx(k){ if (!WXS[k]) k = 'clear'; if (k === WX && WX !== 'init') return; WX = k; const w = WXS[k];
  SUN.copy(w.sun ? new THREE.Vector3(...w.sun).normalize() : WX0.sun); su.sunPosition.value.copy(SUN);
  sun.color.set(w.sunC || WX0.sunC); sun.intensity = w.sunI ?? WX0.sunI; if (hemiL) hemiL.intensity = w.hemi ?? WX0h;
  FOGC.set(w.fog || WX0.fog); scene.fog.color.copy(FOGC); scene.fog.density = w.fogD ?? WX0.fogD; R.toneMappingExposure = w.exp ?? WX0.exp;
  su.turbidity.value = w.tu ?? WX0.tu; su.rayleigh.value = w.ra ?? WX0.ra; su.mieCoefficient.value = w.mc ?? WX0.mc; su.cloudCoverage.value = w.cc ?? WX0.cc; su.cloudDensity.value = w.cd ?? WX0.cd;
  skyGrey.value = w.grey || 0; skyGreyK.value = w.greyK || 1; buildEnv(); scene.environmentIntensity = w.envI ?? WX0.envI; TU.uWet.value = w.wet ? 1 : 0;
  rainM.visible = !!w.wet; rainSnd(!!w.wet); }
/* rain: streaks in a box that follows the camera; world-anchored so they don't swim when the camera turns */
const rainM = (() => { const N = QL >= 2 ? 2600 : QL >= 1 ? 1600 : 900, pos = new Float32Array(N*6), e = new Float32Array(N*2);
  for (let i=0;i<N;i++){ const x = Math.random()*40, y = Math.random()*26, z = Math.random()*40; pos.set([x, y, z, x, y, z], i*6); e[i*2] = 0; e[i*2 + 1] = 1; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(e, 1));
  const m = new THREE.ShaderMaterial({transparent:true, depthWrite:false, uniforms:{uTime:TU.uTime, uCam:{value:new THREE.Vector3()}, uWind:{value:new THREE.Vector2()}},
    vertexShader:`attribute float aEnd; uniform float uTime; uniform vec3 uCam; uniform vec2 uWind; varying float vA;
      void main(){ vec3 p = position; p.y = mod(p.y - uTime*11., 26.) - 6. + uCam.y; p.xz = mod(p.xz - uCam.xz + vec2(20.), 40.) - 20. + uCam.xz;
        p.xz += uWind*(26. - mod(position.y - uTime*11., 26.))*.04; p += vec3(uWind.x*.05, .75, uWind.y*.05)*aEnd; vA = mix(.75, .12, aEnd)*(1. - smoothstep(10., 20., distance(p.xz, uCam.xz)));
        gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.); }`,
    fragmentShader:'varying float vA; void main(){ gl_FragColor = vec4(.78, .82, .86, vA); }'});
  const L = new THREE.LineSegments(g, m); L.frustumCulled = false; L.visible = false; L.renderOrder = 5; scene.add(L); return L; })();
function rainTick(){ if (!rainM.visible) return; rainM.material.uniforms.uCam.value.copy(cam.position); const w = H ? H.wind.v : [0, 0]; rainM.material.uniforms.uWind.value.set(w[0], w[1]); }
let rainG = null;
/* rain: a soft low "shhh" bed plus thousands of tiny drops on grass, leaves and umbrellas,
   rendered once into a seamless 10 s stereo loop (no harsh hiss) */
let RAIN_VOL = .38;
function rainBuf(a){ const sr = a.sampleRate, n = sr*10, b = a.createBuffer(2, n, sr), L = b.getChannelData(0), R = b.getChannelData(1);
  /* no tones at all: real rain is just countless tiny noise clicks, softened by distance.
     bed = dense, distant, very soft patter (low-passed noise); near drops = short, damped noise clicks */
  for (let c=0;c<2;c++){ const d = c ? R : L; let y1 = 0, y2 = 0, y3 = 0;
    for (let i=0;i<n;i++){ const w = Math.random()*2 - 1; y1 += (w - y1)*.22; y2 += (y1 - y2)*.22; y3 += (y2 - y3)*.5; d[i] = (y2 - y3*.6)*1.6*(1 + .18*Math.sin(i/sr*Math.PI*2*.07 + c*1.9)); } }
  const drop = (t, amp, dec, pan, tone) => { const st = Math.floor(t*sr), len = Math.floor(sr*dec*5); let lp = 0;
    for (let k=0;k<len;k++){ const e = Math.exp(-k/sr/dec); lp += ((Math.random()*2 - 1) - lp)*tone; const v = lp*e*amp, ix = (st + k) % n; L[ix] += v*(1 - pan); R[ix] += v*(1 + pan); } };
  for (let k=0;k<9000;k++) drop(Math.random()*10, .12 + Math.random()*.2, .0008 + Math.random()*.0018, Math.random()*1.6 - .8, .25 + Math.random()*.35);   // drops on grass and leaves
  for (let k=0;k<160;k++) drop(Math.random()*10, .25 + Math.random()*.2, .003 + Math.random()*.004, Math.random()*1.4 - .7, .08 + Math.random()*.08);    // a few fat drops close by
  let pk = 0; for (let i=0;i<n;i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i])); const k2 = .9/pk; for (let i=0;i<n;i++){ L[i] *= k2; R[i] *= k2; }
  return b; }
function rainSnd(on){ const a = typeof AC !== 'undefined' && AC; if (!a){ rainSnd.want = on; return; }
  if (on && !rainG){ const rec = typeof REC !== 'undefined' && REC.buf.rain, s = rec ? recLoopSrc(a, 'rain') : a.createBufferSource(); if (!rec){ s.buffer = rainSnd.buf || (rainSnd.buf = rainBuf(a)); s.loop = true; }
    const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4200; lp.Q.value = .5;
    const lo = a.createBiquadFilter(); lo.type = 'highpass'; lo.frequency.value = 90;
    const g = a.createGain(); g.gain.value = 0; s.connect(lo); lo.connect(lp); lp.connect(g); g.connect(a.destination); s.start(a.currentTime, rec ? .15 : 0);
    g.gain.setTargetAtTime(muted ? 0 : RAIN_VOL, a.currentTime, .8); rainG = {g, s, lo}; }
  else if (!on && rainG){ const r = rainG; rainG = null; r.g.gain.setTargetAtTime(0, a.currentTime, .5); setTimeout(() => { try { r.s.stop(); } catch(e){} }, 3000); } }

/* ======================= scenery =======================
   Course dressing that only looks, never plays: red rock and saguaro cactus in the desert, sea stacks, cliff rock
   and surf foam by the ocean. All instanced and low-poly, so it costs a handful of draw calls. */
function rockGeo(seg, h, wob, seed){ const g = new THREE.CylinderGeometry(.82, 1, 1, seg, 12, false), P = g.attributes.position, N = mkNoise(seed), v = new THREE.Vector3();
  for (let i=0;i<P.count;i++){ v.fromBufferAttribute(P, i); const a = Math.atan2(v.z, v.x), y = v.y + .5, r = Math.hypot(v.x, v.z);
    if (r > .01){ const k = 1 + wob*(N(Math.cos(a)*2 + 3, y*3, 2) - .5) + .08*Math.sin(y*22 + a*3); v.x *= k; v.z *= k; }
    if (v.y > .49) v.y += (N(v.x*3, v.z*3, 2) - .5)*.08; v.y += .5; P.setXYZ(i, v.x, v.y*h, v.z); }
  g.computeVertexNormals(); return g.toNonIndexed(); }
function boulderGeo(seed){ const g = new THREE.IcosahedronGeometry(1, 3), P = g.attributes.position, N = mkNoise(seed), v = new THREE.Vector3();
  for (let i=0;i<P.count;i++){ v.fromBufferAttribute(P, i); const k = .72 + .42*N(v.x*1.5 + 5, v.y*1.5 + v.z*.7, 2) + .12*N(v.x*4.2, v.z*4.2 + v.y*3, 2); v.multiplyScalar(k); v.y *= .7; P.setXYZ(i, v.x, v.y, v.z); }
  g.deleteAttribute('normal'); const m = THREE.BufferGeometryUtils.mergeVertices(g); m.computeVertexNormals(); return m; }
function mergeG(list){ const out = list.map(([g, m]) => { const n = (g.index ? g.toNonIndexed() : g.clone()); n.applyMatrix4(m); n.deleteAttribute('uv'); return n; });
  let n = 0; for (const g of out) n += g.attributes.position.count; const p = new Float32Array(n*3), q = new Float32Array(n*3); let o = 0;
  for (const g of out){ p.set(g.attributes.position.array, o*3); q.set(g.attributes.normal.array, o*3); o += g.attributes.position.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(q, 3)); return g; }
function cactusGeo(){ const M = new THREE.Matrix4(), T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
  const trunk = new THREE.CapsuleGeometry(.32, 6, 3, 10), arm = new THREE.CapsuleGeometry(.22, 2.2, 3, 8), elb = new THREE.CapsuleGeometry(.22, .9, 3, 8);
  return mergeG([[trunk, T(0, 3.3, 0)], [elb, T(.6, 3.0, 0).multiply(M.makeRotationZ(Math.PI/2))], [arm, T(1.05, 4.1, 0)], [elb, T(-.55, 3.9, 0).multiply(new THREE.Matrix4().makeRotationZ(Math.PI/2))], [arm, T(-.95, 4.8, 0).multiply(new THREE.Matrix4().makeScale(1, .7, 1))]]); }
const MESA = rockGeo(30, 1, .28, 41), BUTTE = rockGeo(22, 1, .4, 77), BOULD = boulderGeo(13), CACT = cactusGeo();
const rockMat = new THREE.MeshStandardMaterial({color:'#ffffff', roughness:.92, metalness:0});
/* weathered rock: blotchy colour at two scales, horizontal strata, dark cracks, darker and wetter at the foot */
rockMat.onBeforeCompile = sh => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRp;')
    .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvRp = (modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRp;' + GLN)
    .replace('#include <map_fragment>', `#include <map_fragment>
      float rkB = fbm(vRp.xz*.18 + vRp.y*.11), rkF = fbm(vRp.xy*1.3 + vRp.z*.9), rkS = sin(vRp.y*2.3 + rkB*5.)*.5 + .5,
        rkC = smoothstep(.36, .3, vn(vRp.xz*2.4 + vRp.y*1.7));
      diffuseColor.rgb *= (.7 + .5*rkB)*(.86 + .26*rkF)*(.9 + .16*rkS)*(1. - .45*rkC);`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n      roughnessFactor = mix(.95, .7, rkC);');
};
const mesaMat = new THREE.MeshStandardMaterial({color:'#ffffff', roughness:.95, metalness:0});
const cactMat = new THREE.MeshStandardMaterial({color:'#4f6b35', roughness:.8});
const foamMat = new THREE.MeshBasicMaterial({color:'#ffffff', transparent:true, opacity:.5, depthWrite:false, fog:true});
let sceneryObjs = [];
function inst(geo, mat, list, shadow){ if (!list.length) return; const im = new THREE.InstancedMesh(geo, mat, list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
  list.forEach((o, i) => { q.setFromEuler(new THREE.Euler(o.tx || 0, o.ry || 0, o.tz || 0)); m.compose(new THREE.Vector3(o.x, o.y, o.z), q, new THREE.Vector3(o.sx, o.sy, o.sz ?? o.sx)); im.setMatrixAt(i, m); if (o.c){ c.setRGB(o.c[0], o.c[1], o.c[2], THREE.SRGBColorSpace); im.setColorAt(i, c); } });
  im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); im.castShadow = !!shadow; im.receiveShadow = true; holeObjs.add(im); sceneryObjs.push(im); return im; }
function deepAround(H, x, z, d){ for (let k=0;k<8;k++){ const a = k*Math.PI/4; if (H.lie(x + Math.cos(a)*d, z + Math.sin(a)*d) !== 7) return false; } return H.lie(x, z) === 7; }
function buildScenery(H, cx, cz, rad){ for (const o of sceneryObjs){ holeObjs.remove(o); o.dispose(); } sceneryObjs = []; FOAM = null;
  const th = H.theme || {}, r = rngF(H.seed + 4242), oc = H.water.find(w => w.ocean), gy = farGround.position.y; courseDressing(H, cx, cz, rad, r);
  if (th.scrub){ /* desert: red mesas and buttes on the skyline, boulders and saguaros in the waste areas */
    const red = () => { const t = r(); return [.55 + t*.2, .27 + t*.1, .16 + t*.06]; };
    const far = []; for (let i=0;i<26;i++){ const a = r()*Math.PI*2, d = rad + 30 + r()*200, x = cx + Math.cos(a)*d, z = cz + Math.sin(a)*d, big = r() < .5;
      far.push({x, y:gy - 2, z, sx:big ? 40 + r()*70 : 14 + r()*20, sy:big ? 22 + r()*30 : 30 + r()*40, ry:r()*6, c:red(), b:big}); }
    inst(MESA, mesaMat, far.filter(o => o.b)); inst(BUTTE, mesaMat, far.filter(o => !o.b));
    const bl = [], ca = []; for (let k=0;k<2600 && (bl.length < 90 || ca.length < 140);k++){ const x = H.x0 + r()*H.nx, z = H.z0 + r()*H.nz; if (!deepAround(H, x, z, 9)) continue;
      const y = H.height(x, z); if (r() < .4){ if (bl.length < 90){ const s = .8 + r()*2.6; bl.push({x, y:y - s*.2, z, sx:s*(1 + r()*.6), sy:s, sz:s*(1 + r()*.5), ry:r()*6, c:red()}); } }
      else if (ca.length < 140){ const s = .55 + r()*.6; ca.push({x, y:y - .1, z, sx:s, sy:s*(.8 + r()*.5), ry:r()*6, tz:(r() - .5)*.08, c:[.3 + r()*.08, .42 + r()*.1, .22]}); } }
    /* more past the edge of the course, on the flat desert floor */
    for (let i=0;i<160;i++){ const a = r()*Math.PI*2, d = rad - 20 + r()*170, x = cx + Math.cos(a)*d, z = cz + Math.sin(a)*d; if (H.inBounds(x, z)) continue; const s = .6 + r()*.6; ca.push({x, y:gy, z, sx:s, sy:s*(.8 + r()*.5), ry:r()*6, c:[.3, .44, .22]}); }
    inst(BOULD, rockMat, bl, true); inst(CACT, cactMat, ca, true);
    farGround.material.color.set('#a5714c'); }
  if (oc){ /* ocean: sea stacks out in the water, dark cliff rock along the shore, surf foam */
    const grey = () => { const t = r(); return [.3 + t*.12, .27 + t*.1, .24 + t*.08]; };
    const st = []; for (let k=0;k<4000 && st.length < 14;k++){ const x = cx + (r() - .5)*(rad*2 + 300), z = cz + (r() - .5)*(rad*2 + 300), e = H.ell(oc, x, z); if (e > .93 || e < .55) continue;
      if (st.some(o => Math.hypot(o.x - x, o.z - z) < 40)) continue; const big = r() < .5; st.push({x, y:oc.lvl - 3, z, sx:big ? 9 + r()*10 : 4 + r()*5, sy:big ? 20 + r()*22 : 12 + r()*14, ry:r()*6, c:grey()}); }
    inst(BUTTE, rockMat, st, true);
    const cl = [], fm = []; for (let k=0;k<9000 && (cl.length < 220 || fm.length < 160);k++){ const x = H.x0 + r()*H.nx, z = H.z0 + r()*H.nz, e = H.ell(oc, x, z);
      if (e > .992 && e < 1.012 && cl.length < 220){ const s = 2.2 + r()*4; cl.push({x, y:oc.lvl + .5 + r()*3, z, sx:s*(1 + r()*.5), sy:s*(.9 + r()*.9), sz:s, ry:r()*6, c:grey()}); }
      else if (e > .955 && e < .99 && fm.length < 160){ const s = 1.6 + r()*2.6; fm.push({x, y:oc.lvl + .06, z, tx:-Math.PI/2, tz:r()*6, sx:s*2.2, sy:s*.6, sz:1}); } }
    inst(BOULD, rockMat, cl, true); FOAM = inst(new THREE.CircleGeometry(1, 10), foamMat, fm);
    if (FOAM){ FOAM.receiveShadow = false; } }
}
let FOAM = null;
/* surf: foam patches breathe in and out with the swell */
function sceneryTick(){ if (!FOAM) return; const t = performance.now()/1000; foamMat.opacity = .07 + .05*Math.sin(t*.9)*Math.sin(t*.37 + 1); }

/* ---------- the other three courses ---------- */
function palmGeos(){ const T = [], F = [], M = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
  let x = 0, y = 0; for (let i=0;i<6;i++){ const seg = new THREE.CylinderGeometry(.17 - i*.012, .2 - i*.012, 1.6, 7); const lean = i*i*.018; T.push([seg, M(x + lean, y + .8, 0).multiply(new THREE.Matrix4().makeRotationZ(-lean*.5))]); x += lean*.6; y += 1.55; }
  const top = new THREE.Matrix4().makeTranslation(x + .2, y, 0);
  for (let k=0;k<11;k++){ const a = k/11*Math.PI*2, fr = new THREE.BoxGeometry(3.4, .03, .55, 4, 1, 1), P = fr.attributes.position;
    for (let i=0;i<P.count;i++){ const px = P.getX(i) + 1.7; P.setXYZ(i, px, P.getY(i) - px*px*.075, P.getZ(i)*(1 - px/3.6)); }
    F.push([fr, top.clone().multiply(new THREE.Matrix4().makeRotationY(a)).multiply(new THREE.Matrix4().makeRotationZ(.25 + (k % 3)*.12))]); }
  F.push([new THREE.SphereGeometry(.42, 8, 6), top.clone()]); return [mergeG(T), mergeG(F)]; }
function houseGeo(){ const b = new THREE.BoxGeometry(1, 1, 1), r = new THREE.CylinderGeometry(.62, .62, 1.04, 3, 1); r.rotateZ(Math.PI/2); r.rotateX(Math.PI/2);
  const roof = new THREE.Matrix4().makeTranslation(0, 1.18, 0).multiply(new THREE.Matrix4().makeScale(1.02, .75, 1.15)), body = new THREE.Matrix4().makeTranslation(0, .5, 0);
  return [mergeG([[b, body]]), mergeG([[r, roof]])]; }
const [PALM_T, PALM_F] = palmGeos(), [HOUSE_B, HOUSE_R] = houseGeo(), WALLB = new THREE.BoxGeometry(1, 1, 1);
const palmBark = new THREE.MeshStandardMaterial({color:'#ffffff', roughness:.95}), palmLeaf = new THREE.MeshStandardMaterial({color:'#ffffff', roughness:.8, side:THREE.DoubleSide});
const woodMat = new THREE.MeshStandardMaterial({color:'#ffffff', roughness:.9});
function courseDressing(H, cx, cz, rad, r){ const th = H.theme || {}, gy = farGround.position.y;
  const spots = (n, test, tries = 3000) => { const o = []; for (let k=0;k<tries && o.length < n;k++){ const x = H.x0 + r()*H.nx, z = H.z0 + r()*H.nz; if (test(x, z)) o.push([x, z]); } return o; };
  if (th.palms){ /* Florida: palms by the water and through the waste areas, a timber bulkhead round the island green */
    const pl = spots(90, (x, z) => deepAround(H, x, z, 6) || (H.lie(x, z) === 7 && H.water.some(w => !w.ocean && H.ell(w, x, z) > 1.05 && H.ell(w, x, z) < 1.5)));
    const L = pl.map(([x, z]) => { const s = .85 + r()*.45; return {x, y:H.height(x, z) - .1, z, sx:s, sy:s*(.9 + r()*.3), ry:r()*6, c:[.55 + r()*.1, .45 + r()*.08, .33]}; });
    inst(PALM_T, palmBark, L, true); inst(PALM_F, palmLeaf, L.map(o => ({...o, c:[.25 + r()*.1, .45 + r()*.12, .16]})), true);
    const isl = H.water.find(w => w.island); if (isl){ const bh = []; const N = 96; for (let i=0;i<N;i++){ const a = i/N*Math.PI*2, ux = Math.cos(a), uz = Math.sin(a); let d = 4; while (d < 60 && H.lie(isl.x + ux*d, isl.z + uz*d) !== 4) d += .5; if (d >= 60) continue;
        const x = isl.x + ux*(d - .4), z = isl.z + uz*(d - .4), top = H.height(isl.x + ux*(d - 1.5), isl.z + uz*(d - 1.5)); bh.push({x, y:isl.lvl - .6, z, sx:d*2*Math.PI/N*1.08, sy:Math.max(.8, top - isl.lvl + .75), sz:.28, ry:-a + Math.PI/2, c:[.42 + r()*.06, .32 + r()*.04, .22]}); }
      inst(WALLB, woodMat, bh.map(o => ({...o, y:o.y + o.sy/2})), true); } }
  if (th.potsAll){ /* old links: yellow gorse, a dry-stone wall down one side, an old grey town behind the course */
    const gs = spots(220, (x, z) => deepAround(H, x, z, 5));
    inst(BOULD, rockMat, gs.map(([x, z]) => { const s = .9 + r()*1.4, y = r() < .45; return {x, y:H.height(x, z) - .2, z, sx:s*1.3, sy:s*.75, sz:s*1.1, ry:r()*6, c:y ? [.86, .72 + r()*.1, .2] : [.26, .32 + r()*.06, .16]}; }), true);
    const T = [H.pin[0] - H.tee[0], H.pin[1] - H.tee[1]], len = Math.hypot(T[0], T[1]), u = [T[0]/len, T[1]/len], n = [u[1], -u[0]], wl = [];
    for (let s = -20; s < len + 30; s += 1.9){ let off = 32; while (off < 140 && !deepAround(H, H.tee[0] + u[0]*s + n[0]*off, H.tee[1] + u[1]*s + n[1]*off, 3)) off += 3; if (off >= 140) continue;
      const x = H.tee[0] + u[0]*s + n[0]*off, z = H.tee[1] + u[1]*s + n[1]*off; if (!H.inBounds(x, z)) continue; wl.push({x, y:H.height(x, z) + .38, z, sx:2.0, sy:.85 + r()*.15, sz:.6, ry:Math.atan2(u[0], u[1]), c:[.5 + r()*.08, .48 + r()*.06, .44]}); }
    /* keep the wall a steady line: smooth the offsets */
    void wl;
    const hs = []; for (let i=0;i<38;i++){ const a = Math.atan2(u[0], u[1]) + (r() - .5)*1.3, d = rad + 15 + r()*70, x = H.pin[0] + Math.sin(a)*d, z = H.pin[1] + Math.cos(a)*d; if (H.inBounds(x, z)) continue;
      const w = 6 + r()*6, h = 5 + r()*5; hs.push({x, y:gy, z, sx:w, sy:h, sz:w*.7 + r()*3, ry:a + (r() < .5 ? 0 : Math.PI/2), c:[.62 + r()*.1, .58 + r()*.08, .52], rc:[.2 + r()*.06, .22, .25]}); }
    void hs; }
  if (th.flowers){ /* Georgia spring: banks of azaleas behind greens and tees, pine straw under the trees */
    const fl = []; for (const [cx2, cz2, n] of [[H.pin[0], H.pin[1], 70], [H.tee[0], H.tee[1], 30]]){ for (let k=0;k<1400 && fl.length < (cx2 === H.pin[0] ? 70 : 100);k++){ const a = r()*Math.PI*2, d = 18 + r()*30, x = cx2 + Math.cos(a)*d, z = cz2 + Math.sin(a)*d; if (H.lie(x, z) !== 7) continue;
        const P = [[.93, .3, .55], [.86, .2, .45], [.98, .95, .96], [.95, .45, .42], [.75, .25, .6]][Math.floor(r()*5)], s = .9 + r()*1.2; fl.push({x, y:H.height(x, z) - .15, z, sx:s*1.4, sy:s*.75, sz:s*1.2, ry:r()*6, c:P}); } }
    inst(BOULD, rockMat, fl, true); }
}

/* ======================= golfer animation ======================= */
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const GS = {B:[0,0,0], T:[0,1], club:CLUBS[0], off:null, theta:0, hinge:0, putt:false, head:[0,0], visible:true};
/* swing state -> body. hips lead the downswing, then the torso, then the arms; the wrists hold their hinge until late. */
const ADDR = {arm:0, hinge:0, hips:0, torso:0, sway:0, fin:0};
const GPOLE = {L:[.6, -.4, -.6], R:[-.2, -1, -.3]};
const TOPK = {arm:1.6, hinge:2.35, hips:.72, torso:1.02, sway:.035};
function topPose(p, putt){ if (putt) return {arm:-.42*p, hinge:0, hips:0, torso:-.05*p, sway:0, fin:0};
  const q = Math.min(p, 1.2), K = TOPK; return {arm:-K.arm*q, hinge:-K.hinge*Math.min(1, Math.pow(q*1.15, .7)), hips:-K.hips*Math.min(q, 1.05), torso:-K.torso*q, sway:-K.sway*q, fin:0}; }
function impPose(putt){ return putt ? {arm:.02, hinge:0, hips:0, torso:.02, sway:0, fin:0} : {arm:.06, hinge:0, hips:.58, torso:-.12, sway:.09, fin:0}; }
function finPose(p, putt, kind){ if (putt) return {arm:.45*Math.max(.3, p), hinge:0, hips:0, torso:.06, sway:0, fin:0};
  const q = kind === 'knock' ? .55 : kind === 'chip' ? .3 : Math.min(1, .45 + p*.6); return {arm:.6 + 2.25*q, hinge:1.2*q, hips:.55 + .85*q, torso:-.12 + .9*q, sway:.09 + .06*q, fin:q}; }
const mixP = (a, b, w) => { const o = {}; for (const k in a) o[k] = lerp(a[k], b[k], typeof w === 'number' ? w : w[k] ?? w.all); return o; };
function swingAt(ph, x, p, putt, kind){
  if (mocOn(putt)) return mocAt(ph, x, p);
  const top = topPose(p, putt);
  if (ph === 'addr') return {...ADDR};
  if (ph === 'back') return {arm:top.arm*smooth(0, 1, x), torso:top.torso*smooth(0, .95, x), hips:top.hips*smooth(.15, 1, x), hinge:top.hinge*smooth(.18, .9, x), sway:top.sway*x, fin:0};
  if (ph === 'down'){ const imp = impPose(putt), e = Math.pow(x, 1.35); return {hips:lerp(top.hips, imp.hips, smooth(0, .62, x)), torso:lerp(top.torso, imp.torso, smooth(.08, .92, x)), arm:lerp(top.arm, imp.arm, smooth(.12, 1, e)), hinge:top.hinge*(1 - smooth(.55, 1, x)), sway:lerp(top.sway, imp.sway, smooth(0, .5, x)), fin:0}; }
  const imp = impPose(putt), fin = finPose(p, putt, kind);
  return {arm:lerp(imp.arm, fin.arm, smooth(0, .75, x)), hinge:lerp(0, fin.hinge, smooth(.04, .55, x)), hips:lerp(imp.hips, fin.hips, smooth(0, .7, x)), torso:lerp(imp.torso, fin.torso, smooth(0, .85, x)), sway:lerp(imp.sway, fin.sway, smooth(0, .8, x)), fin:fin.fin*smooth(.15, 1, x)};
}
function golferPose(st){
  if (mocOn(GS.putt)) return mocPose(st);
  if (typeof st === 'number') st = {...ADDR};
  const putt = GS.putt, T = GS.T, yaw = Math.atan2(-T[1], T[0]), f = st.fin, sh = st.hips + st.torso;
  const sp = putt ? .62 : .5, ch = putt ? .18 : .12;
  const look = f > 0 ? smooth(.2, .9, f) : 0;
  golfer.pose({x:GS.root[0], y:GS.root[1], z:GS.root[2], yaw, sway:st.sway,
    hips:[.08 - f*.1, st.hips, -f*.05], spine:[sp - f*.42, st.torso*.45, -f*.12], chest:[ch - f*.12, st.torso*.55, -f*.05],
    head:[(putt ? .55 : .42)*(1 - look) - .05*look, -sh*.9*(1 - look) + look*.85, 0],
    legs:[{th:-.2 - f*.3 + st.hips*.05, kb:.32 + f*.5, ab:.09 - f*.02, out:st.hips*.9*(1 - .8*f), ank:.05 - f*.75}, {th:-.2 + f*.18, kb:.32 - Math.max(0, st.sway)*2 - f*.12, ab:.09, out:-st.hips*.9*(1 - .3*f), ank:.05 + f*.1}],
    arms:null});
  /* arms swing in a tilted plane through the ball and the shoulders, set up in the body's address frame and carried round by the torso turn */
  const chest = golfer.B.chest, isA = !st.arm && !st.torso && !st.hips && !st.hinge && !st.sway && !st.fin;
  if (!GS.qRel || isA){ GS.qRel = golfer.root.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(chest.getWorldQuaternion(new THREE.Quaternion())); GS.qInv = GS.qRel.clone().invert(); }
  const qi = GS.qInv, club = GS.club, pl = putt ? 1.42 : club.wood ? 1.25 : 1.32;
  const D = V3(0, -Math.sin(pl), Math.cos(pl)).applyQuaternion(qi).normalize(), X0 = V3(1, 0, 0).applyQuaternion(qi), X = X0.addScaledVector(D, -X0.dot(D)).normalize();
  const rad = putt ? .46 : .5 - .13*st.fin, theta = st.arm, hinge = st.hinge;
  const c0 = V3(0, putt ? .1 : .12, putt ? .1 : .08);
  const dir = D.clone().multiplyScalar(Math.cos(theta)).add(X.clone().multiplyScalar(Math.sin(theta)));
  const grip = c0.clone().addScaledVector(dir, rad);
  if (isA || !GS.DcL){ chest.updateWorldMatrix(true, false); const gy = chest.localToWorld(grip.clone()).y - (GS.B[1] - BR + .03), L = club.len + .02;
    const ph = Math.asin(clamp(gy/L, .55, .985)), lean = putt ? .06 : .1; GS.ph = ph; setClubLie(clubGs[club.k], club.len, ph); GS.DcL = V3(0, -Math.sin(ph), Math.cos(ph)).applyQuaternion(qi).normalize(); GS.DcL.addScaledVector(X, -lean).normalize(); }
  const Dc = GS.DcL;
  const ps = theta + hinge, sdir = Dc.clone().multiplyScalar(Math.cos(ps)).add(X.clone().multiplyScalar(Math.sin(ps))).normalize();
  const g2 = grip.clone().addScaledVector(sdir, .085);
  golfer.ik('L', {t:[grip.x + .01, grip.y, grip.z], pole:GPOLE.L});
  golfer.ik('R', {t:[g2.x - .01, g2.y, g2.z], pole:GPOLE.R});
  const q = chest.getWorldQuaternion(new THREE.Quaternion()), gw = chest.localToWorld(grip.clone()), dw = sdir.clone().applyQuaternion(q).normalize();
  const tw = V3(T[0], 0, T[1]); const zAx = tw.clone().addScaledVector(dw, -tw.dot(dw)).normalize(), xAx = new THREE.Vector3().crossVectors(dw, zAx).normalize();
  const m = new THREE.Matrix4().makeBasis(xAx, dw, zAx);
  const cg = clubGs[GS.club.k]; cg.position.copy(gw); cg.quaternion.setFromRotationMatrix(m);
  cg.updateMatrixWorld(); return cg.localToWorld(cg.userData.head.position.clone()).addScaledVector(tw, .0214 + cg.userData.fd); /* where the ball sits against the face */
}
function placeGolfer(B, T, club, putt){ setTimeout(hud, 0);
  for (const k in clubGs) clubGs[k].visible = false; clubGs[club.k].visible = true;
  GS.B = B; GS.T = T; GS.club = club; GS.putt = putt; GS.qRel = null; GS.DcL = null; GS.mRel = null; GS.mClip = null; GS.mDir0 = null; GS.root = [B[0] + T[1]*.6, H.height(B[0], B[2]), B[2] - T[0]*.6];
  for (let i=0;i<6;i++){ const h2 = golferPose(0, 0); GS.root[0] += B[0] - h2.x; GS.root[2] += B[2] - h2.z; GS.root[1] = H.height(GS.root[0], GS.root[2]); }
  golferPose(0, 0);
}
/* ======================= audio ======================= */
let AC = null, muted = store.get('mute', false), amb = null;
function ac(){ if (!AC){ try { AC = new (window.AudioContext || window.webkitAudioContext)(); setTimeout(loadCup, 50); } catch(e){} } if (AC && AC.state === 'suspended' && !document.hidden && !window.__adOn) AC.resume(); return AC; }
function noise(dur, f0, q, vol, type = 'bandpass'){ const a = ac(); if (!a || muted) return; const n = Math.floor(a.sampleRate*dur), b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0); for (let i=0;i<n;i++) d[i] = (Math.random()*2 - 1)*Math.pow(1 - i/n, 3);
  const s = a.createBufferSource(); s.buffer = b; const f = a.createBiquadFilter(); f.type = type; f.frequency.value = f0; f.Q.value = q; const g = a.createGain(); g.gain.value = vol; s.connect(f); f.connect(g); g.connect(a.destination); s.start(); }
function tone(f, dur, vol, type = 'sine', f2){ const a = ac(); if (!a || muted) return; const o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.value = f; if (f2) o.frequency.exponentialRampToValueAtTime(f2, a.currentTime + dur); g.gain.setValueAtTime(vol, a.currentTime); g.gain.exponentialRampToValueAtTime(.0001, a.currentTime + dur); o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + dur); }
/* the ball into the cup: it rattles round the plastic liner for a moment (bright quick clicks), then drops and lands
   on the bottom with a hollow thunk, gives a couple of small bounces and settles */
/* a real recording of a ball dropping into the cup (Pixabay sound library, free to use); the built sound below
   is only a fallback until it has loaded */
let CUPBUF = null, cupLoading = false;
function loadCup(){ const a = ac(); if (!a || CUPBUF || cupLoading) return; cupLoading = true;
  fetch('sfx/cup.mp3').then(r => r.arrayBuffer()).then(b => new Promise((ok, no) => a.decodeAudioData(b, ok, no))).then(buf => { CUPBUF = buf; }).catch(() => { cupLoading = false; }); }
function cupSound(){ const a = ac(); if (!a || muted) return; loadCup();
  if (CUPBUF){ const s = a.createBufferSource(), g = a.createGain(); s.buffer = CUPBUF; g.gain.value = .9; s.connect(g); g.connect(a.destination); s.start(a.currentTime + .005); return; }
  cupSynth(); }
function cupSynth(){ const a = ac(); if (!a || muted) return; const t0 = a.currentTime + .01, out = a.createGain(); out.gain.value = 2.5; out.connect(a.destination);
  const bank = list => list.map(([f, q, g]) => { const b = a.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; const gg = a.createGain(); gg.gain.value = g*1.6; b.connect(gg); gg.connect(out); return b; });
  const RIM = bank([[1500, 2.2, .7], [3200, 2.5, .45]]), CUPB = bank([[520, 1.6, .8], [1150, 2, .55]]);
  const body = a.createBiquadFilter(); body.type = 'lowpass'; body.frequency.value = 300; const bgn = a.createGain(); bgn.gain.value = 1.4; body.connect(bgn); bgn.connect(out);
  const nb = dur => { const n = Math.max(8, Math.floor(a.sampleRate*dur)), b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0); for (let i=0;i<n;i++) d[i] = (Math.random()*2 - 1)*Math.pow(1 - i/n, 2); return b; };
  const hit = (t, v, modes, low) => { const src = a.createBufferSource(); src.buffer = nb(.006 + .01*v); const g = a.createGain(); g.gain.value = v; src.connect(g);
    for (const m of modes) g.connect(m); if (low) g.connect(body);
    const ck = a.createBiquadFilter(); ck.type = 'highpass'; ck.frequency.value = 3800; const cg = a.createGain(); cg.gain.value = v*.12; g.connect(ck); ck.connect(cg); cg.connect(out); src.start(t); };
  /* round the liner */
  [[0, .55], [.045, .45], [.082, .48], [.114, .38], [.141, .3]].forEach(([dt, v]) => hit(t0 + dt + Math.random()*.004, v, RIM, false));
  /* drop: thunk on the bottom, small bounces, settle */
  const d0 = t0 + .2; hit(d0, 1, CUPB, true); hit(d0 + .045, .32, CUPB, true); hit(d0 + .07, .14, CUPB, false);
  for (let k = 0; k < 3; k++) hit(d0 + .095 + k*.022 + Math.random()*.006, .07*(1 - k/4), CUPB, false); }
const SND = {hit(c){ if (c.putter){ tone(1800, .05, .15, 'triangle'); noise(.03, 3000, 2, .3); } else { noise(.07, c.wood ? 1400 : 2600, 1.2, .9); tone(c.wood ? 520 : 900, .06, .2, 'triangle'); } },
  land(){ noise(.08, 500, .8, .25); }, cup(){ cupSound(); }, splash(){ noise(.6, 900, .5, .6, 'lowpass'); }, tree(){ noise(.35, 2600, .6, .35); },
  clap(){ for (let i=0;i<40;i++) setTimeout(() => noise(.03, 1800 + Math.random()*1500, 1, .12), Math.random()*1400); }};
function startAmb(){ const a = ac(); if (a && rainSnd.want){ rainSnd.want = false; rainSnd(true); } if (!a || amb) return; const n = a.sampleRate*4, b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0); let l = 0; for (let i=0;i<n;i++){ l = l*.995 + (Math.random()*2 - 1)*.02; d[i] = l; }
  const s = a.createBufferSource(); s.buffer = b; s.loop = true; const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600; const g = a.createGain(); g.gain.value = muted ? 0 : .5; s.connect(f); f.connect(g); g.connect(a.destination); s.start(); amb = g; amb.src = s; amb.f = f; if (typeof recAmb === 'function') recAmb();
  setInterval(() => { if (!muted && !(typeof REC !== 'undefined' && REC.buf.amb) && Math.random() < .5){ const f0 = 2500 + Math.random()*2500; for (let i=0;i<2 + Math.floor(Math.random()*3);i++) setTimeout(() => tone(f0, .09, .025, 'sine', f0*1.3), i*130); } }, 3200); }

/* ======================= game state ======================= */
let H = null, ROUND = null, S = null, mode = 'menu', camMode = 'menu', look = {yaw:0, pitch:0}, shot = null, hold = 0;
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
let nHoles = store.get('holes', 9);
function roundPars(r, n){ const nine = () => { const a = [4,4,3,5,4,3,4,5,4]; for (let i=a.length-1;i>1;i--){ const j = 1 + Math.floor(r()*i); [a[i], a[j]] = [a[j], a[i]]; } return a; }; return n === 18 ? [...nine(), ...nine()] : nine(); }
let courseSel = store.get('course', 'daily');
const dayNum = () => Math.floor(Date.now()/864e5 - new Date().getTimezoneOffset()/1440);
const dailyCourse = () => COURSE_KEYS[dayNum() % COURSE_KEYS.length];
/* a round on one of the tour courses: its holes, pars and wind */
function useCourse(R, key){ if (!key || !COURSES[key]) return R; const C = COURSES[key]; R.course = key; R.holeIdx = courseHoles(key, R.pars.length); R.pars = R.holeIdx.map(i => C.holes[i][0]); R.windBase *= C.wind || 1; return R; }
function newRound(daily){
  const seed = daily ? hashS('caddie' + today() + nHoles) : (Math.random()*4294967295) >>> 0, r = rngF(seed);
  ROUND = useCourse({daily, seed, pars:roundPars(r, nHoles), scores:[], hole:0, date:today(), windBase:4 + r()*10, windDir:r()*Math.PI*2, good:0}, daily ? dailyCourse() : courseSel === 'random' ? null : courseSel === 'daily' ? dailyCourse() : courseSel);
  startHole(0);
}
function holeWind(r){ const sp = clamp(ROUND.windBase + (r() - .5)*8, 0, 24), dir = ROUND.windDir + (r() - .5)*1.2; return {mph:sp, dir, v:[Math.sin(dir)*sp*.447, Math.cos(dir)*sp*.447]}; }
function loadHole(i){ const C = ROUND.course && COURSES[ROUND.course], hi = C ? ROUND.holeIdx[i] : i;
  H = ROUND.range ? makeHole(hashS('range-v1'), 4, 1, 1, RANGE_SP, RANGE_TH) : C ? makeHole(hashS(ROUND.course + '#' + hi), ROUND.pars[i], hi + 1, ROUND.lenMul || 1, C.holes[hi], C.th) : makeHole(ROUND.seed + i*7919, ROUND.pars[i], i + 1, ROUND.lenMul || 1); H.wind = holeWind(rngF(ROUND.seed + i*31)); buildTerrain(H); planGallery(H, QL); if (ROUND.range){ H.gallery.fans = []; H.gallery.ropes = []; } buildTrees(H); buildWater(H); buildGallery(H); if (ROUND.range) for (const o of galleryObjs) o.visible = false;
  /* the cup sits in the green you can see (the drawn ground can be an inch off the physics height) */
  H.cupTop = H.meshSt ? meshY(H.pin[0], H.pin[1]) : H.height(H.pin[0], H.pin[1]); pinG.position.set(H.pin[0], H.cupTop, H.pin[1]); TU.uCup.value.copy(pinG.position); conformCup((x, z) => H.meshSt ? meshY(x, z) : H.height(x, z)); flagTex.draw(ROUND && ROUND.hole != null ? ROUND.hole + 1 : 1); rangeDress(H); buildMountains(H); }
function startHole(i){
  if (!ROUND.wx) ROUND.wx = pickWx(ROUND.seed); applyWx(ROUND.wx);
  ROUND.hole = i; loadHole(i); warmShaders();
  S = {ball:[H.tee[0], H.height(H.tee[0], H.tee[1]) + BR + .03, H.tee[1]], strokes:0, lie:5, prev:null, tee:true, aim:null, club:CLUBS[0], swing:SWINGS[0], cups:0, pace:PACES[1]}; stNew();
  hud(); intro();
}

/* ======================= cameras ======================= */
const camT = {p:V3(0, 50, -40), l:V3(0, 0, 100)}, camC = {p:V3(), l:V3()};
let introT = 0, introPath = null;
function intro(){ mode = 'intro'; camMode = 'intro'; introT = 0; hideCard(); $('hud').classList.remove('hide');
  const hc = $('holecard'); hc.innerHTML = `${ROUND.po ? `<small>Sudden-death playoff · hole ${ROUND.po.n + 1} · vs ${ROUND.po.rivals.join(', ')}</small>` : ROUND.course ? `<small>${COURSES[ROUND.course].n}</small>` : ''}<div>${ROUND.po ? 'PLAYOFF' : ROUND.hio ? 'ACE CHALLENGE' : ROUND.lg ? 'VS ' + RIVALS[ROUND.lg.ri].n.split(' ')[0].toUpperCase() : 'HOLE ' + H.num}</div><small>Par ${H.par} · ${H.yards} yds · ${ROUND.wx && ROUND.wx !== 'clear' ? WXS[ROUND.wx].n + ' · ' : ''}${windTxt(H.wind).short}</small>`; hc.classList.remove('hide'); $('skip').classList.remove('hide');
  if (ROUND.career && ROUND.hole > 0 && !ROUND.po) lbShow(5500);
  ballM.visible = false; golfer.root.visible = false; caddieA.root.visible = false; for (const k in clubGs) clubGs[k].visible = false; bag.visible = false; tracer.visible = false; aimVis(false); setTimeout(() => { if (!(mode === 'intro' || mode === 'aim')) return; if (ROUND.lg){ if (ROUND.lg.hole === 0 && !ROUND.lg.po && ROUND.lg.k === 0) lgSay('intro'); } else if (ROUND.hio) say('w_hio_wel', {y:H.yards}, true); else if (!ROUND.range) TALK.hole(); }, 600); }
function endIntro(){ $('lb').classList.add('hide'); $('holecard').classList.add('hide'); $('skip').classList.add('hide'); if (ROUND && ROUND.lg){ const w = ROUND.lg.pendTurn || 'you'; ROUND.lg.pendTurn = null; return lgTurn(w, true); } prepareShot(); }
function introCam(t){ const u = smooth(0, 1, t/5.5), s = u*H.L, p = H.atS(Math.min(s, H.L), 0), q = H.atS(Math.min(s + 60, H.L), 0);
  const back = (1 - u)*30; camT.p.set(p[0] - p[2]*back, H.height(p[0], p[1]) + 42 - u*12, p[1] - p[3]*back); camT.l.set(lerp(q[0], H.pin[0], u), H.height(H.pin[0], H.pin[1]), lerp(q[1], H.pin[1], u)); }
function shotDir(){ const a = S.aim || [H.pin[0], H.pin[1]]; const dx = a[0] - S.ball[0], dz = a[1] - S.ball[2], l = Math.hypot(dx, dz) || 1; return [dx/l, dz/l]; }
function caddieCam(){ const T = shotDir(), rx = -T[1], rz = T[0], B = S.ball; /* right of target line, three coords: right = (-Tz, Tx) */
  const putt = S.putt, back = putt ? 4.4 : 5.4, side = putt ? .8 : .5; /* putts: a little to the side so the golfer, crouched on the line reading it, doesn't block the view */
  const px = B[0] - T[0]*back - rx*side, pz = B[2] - T[1]*back - rz*side; camT.p.set(px, Math.max(H.height(px, pz), B[1] - .05) + (putt ? 1.55 : 1.78), pz);
  const a = S.aim || H.pin, ad = Math.hypot(a[0] - B[0], a[1] - B[2]), la = Math.min(ad, putt ? 2.2 : 200);
  const lx = B[0] + T[0]*la, lz = B[2] + T[1]*la; camT.l.set(lx, H.height(lx, lz) + (putt ? -.35 : .5), lz);
  const d = camT.l.clone().sub(camT.p); const yaw = Math.atan2(d.x, d.z) + look.yaw, pit = Math.atan2(d.y, Math.hypot(d.x, d.z)) + look.pitch, L = d.length();
  camT.l.set(camT.p.x + Math.sin(yaw)*Math.cos(pit)*L, camT.p.y + Math.sin(pit)*L, camT.p.z + Math.cos(yaw)*Math.cos(pit)*L);
  { const bb = back + .7, bs = side + 1.4, bx = B[0] - T[0]*bb - rx*bs, bz = B[2] - T[1]*bb - rz*bs; bag.position.set(bx, H.height(bx, bz), bz); } bag.rotation.set(0, Math.atan2(T[0], T[1]), .2, 'YXZ'); caddiePlace(B, T, performance.now()/1000);
}
function flightCam(t){
  const sh = shot, p = ballAt(t), L = sh.sim.landed ? sh.sim.landed : [sh.sim.res.x, sh.sim.res.z], carry = Math.hypot(L[0] - sh.start[0], L[1] - sh.start[2]);
  if (sh.putt){ const T = sh.T, s0 = sh.start, rx = -T[1], rz = T[0];
    /* start where the address camera was (behind the ball, on the far side from the golfer); walk up the line only once the ball is well away */
    const along = (p[0] - s0[0])*T[0] + (p[2] - s0[2])*T[1], fw = Math.max(0, along - 4), sd = -.35 + 1.6*smooth(0, 2.5, fw), px = s0[0] - T[0]*4.4 + rx*sd + T[0]*fw, pz = s0[2] - T[1]*4.4 + rz*sd + T[1]*fw;
    camT.p.set(px, H.height(px, pz) + 1.55, pz); const w = .55; camT.l.set(lerp(p[0], H.pin[0], w), lerp(p[1], H.height(H.pin[0], H.pin[1]), w) - .2, lerp(p[2], H.pin[1], w));
    /* grass-level: once a longer putt is rolling, drop down behind the ball and ride with it toward the cup */
    const dTot = Math.hypot(H.pin[0] - s0[0], H.pin[1] - s0[2]), low = dTot > 3 ? smooth(.8, 2.2, along) : 0;
    if (low > 0 && typeof VIEW !== 'undefined' && VIEW === 'tv'){ const bx = p[0] - T[0]*1.25 + rx*.12, bz = p[2] - T[1]*1.25 + rz*.12, gh = H.height(bx, bz) + .16;
      camT.p.lerp(V3(bx, gh, bz), low); camT.l.lerp(V3(lerp(p[0], H.pin[0], .5), H.height(H.pin[0], H.pin[1]) + .04, lerp(p[2], H.pin[1], .5)), low); }
    /* a putt that goes in: cut close and low on the cup for the last moment, so you watch it drop and rattle */
    if (sh.sim.res.type === 'holed' && typeof VIEW !== 'undefined' && VIEW === 'tv'){ if (sh.cupT == null){ const ce = sh.sim.ev.find(e => e.type === 'cup'); sh.cupT = ce ? ce.t : sh.sim.T; }
      const k = smooth(sh.cupT - .75, sh.cupT - .3, t); if (k > 0){ const P = H.pin, gy = H.height(P[0], P[1]), cx = P[0] - T[0]*.62 + rx*.5, cz = P[1] - T[1]*.62 + rz*.5;
        camT.p.lerp(V3(cx, Math.max(H.height(cx, cz) + .2, gy + .3), cz), k); camT.l.lerp(V3(P[0] - T[0]*.08, gy - .035, P[1] - T[1]*.08), k); } }
    return; }
  const tl = sh.sim.landed ? sh.sim.landed[3] : sh.sim.T, cut = carry > 55 ? tl*.62 : 1e9;
  /* short shots: once the ball is down, walk the camera along behind it so you can watch it run out instead of staring at an empty spot */
  if (carry <= 55 && t > tl*.7){ const T = sh.T, rx = -T[1], rz = T[0], f = smooth(tl*.7, tl + 1.2, t), cx = p[0] - T[0]*9 + rx*2.2, cz = p[2] - T[1]*9 + rz*2.2, cy = Math.max(H.height(cx, cz) + 3.2, p[1] + 2.4);
    const s0 = sh.cam0, l0 = V3(lerp(p[0], L[0], .5), lerp(p[1], H.height(L[0], L[1]), .5), lerp(p[2], L[1], .5));
    camT.p.set(lerp(s0.x, cx, f), lerp(s0.y, cy, f), lerp(s0.z, cz, f)); camT.l.copy(l0).lerp(V3(lerp(p[0], H.pin[0], .25), p[1], lerp(p[2], H.pin[1], .25)), f); return; }
  if (t < cut){ const u = smooth(.5, 2.6, t), gy = H.height(p[0], p[2]), rxF = -sh.T[1], rzF = sh.T[0], ch = V3(p[0] - sh.T[0]*16 + rxF*2.5, Math.max(gy + 3, lerp(gy + 3, p[1] + 2.5, .4)), p[2] - sh.T[1]*16 + rzF*2.5);
    /* keep the landing area in frame: look between the ball and where it is coming down, so the shot reads against the fairway, not empty sky */
    const ly = H.height(L[0], L[1]), w = .7 - .25*smooth(.8, 2.2, t);
    camT.p.copy(sh.cam0).lerp(ch, u*.85); camT.l.set(lerp(p[0], L[0], w), lerp(p[1], ly, w), lerp(p[2], L[1], w));
    { const dx = camT.l.x - camT.p.x, dz = camT.l.z - camT.p.z, hz = Math.hypot(dx, dz), mx = camT.p.y - hz*Math.tan(.07); if (camT.l.y > mx) camT.l.y = mx; }
    /* never let the ball leave the picture: if it sits too far from the middle, turn toward it until it is back inside the frame */
    { const P = camT.p, bd = V3(p[0] - P.x, p[1] - P.y, p[2] - P.z), bl = bd.length(); if (bl > 1){ bd.divideScalar(bl); const ld = camT.l.clone().sub(P), ll = ld.length(); ld.divideScalar(ll);
        const lim = (cam.fov*Math.PI/180)*.5*.85, ang = Math.acos(clamp(bd.dot(ld), -1, 1)); if (ang > lim){ const k = 1 - lim/ang; ld.lerp(bd, k).normalize(); camT.l.copy(P).addScaledVector(ld, ll); } } }
    /* and never tip up into empty sky: keep the horizon in the picture (the gold arrow points to a ball above the frame) */
    { const dx = camT.l.x - camT.p.x, dz = camT.l.z - camT.p.z, hz = Math.hypot(dx, dz), mx = camT.p.y + hz*Math.tan(.18); if (camT.l.y > mx) camT.l.y = mx; }
    return; }
  const e = sh.lcam || (sh.lcam = (() => { const T = sh.T, rx = -T[1], rz = T[0]; let best = null, bs = -1;
    /* how high the camera must sit to see the landing spot over mounds and bunker lips (and the run-out past it) */
    const clearH = (x, z) => { let need = H.height(x, z) + 5.5; const ly = H.height(L[0], L[1]) + .5, R2 = [L[0] + T[0]*14, L[1] + T[1]*14];
      for (const [tx, tz, ty] of [[L[0], L[1], ly], [R2[0], R2[1], H.height(R2[0], R2[1]) + .5]]) for (let k = 1; k < 12; k++){ const u = k/12, gx = lerp(x, tx, u), gz = lerp(z, tz, u), g = H.height(gx, gz) + 1.2; need = Math.max(need, ty + (g - ty)/(1 - u)); }
      return Math.min(need, H.height(x, z) + 16); };
    for (const side of [1, -1]) for (const fwd of [22, 12, 30]) for (const off of [16, 24]){ const x = L[0] + T[0]*fwd + rx*off*side, z = L[1] + T[1]*fwd + rz*off*side; let near = 1e9;
      for (const tr of H.trees){ const d = Math.hypot(tr.x - x, tr.z - z); if (d < near) near = d; } const lift = clearH(x, z) - H.height(x, z), sc = Math.min(near, 12) - lift*1.5 - (H.lie(x, z) === 4 ? 30 : 0);
      if (sc > bs || !best){ bs = sc; best = [x, z]; } }
    return V3(best[0], clearH(best[0], best[1]), best[1]); })());
  /* landing camera: frame the landing spot and let the ball drop into the picture, instead of staring up into the sky */
  { const ly = H.height(L[0], L[1]), up = Math.max(0, p[1] - ly), w = clamp((up - 4)/30, 0, .75); camT.p.copy(e); camT.l.set(lerp(p[0], L[0], w), lerp(p[1], ly + 1, w), lerp(p[2], L[1], w));
    /* once the ball is down, keep some of the hole ahead in the picture instead of staring at the grass */
    { const k = .3*(1 - w/.75); camT.l.x = lerp(camT.l.x, H.pin[0], k); camT.l.z = lerp(camT.l.z, H.pin[1], k); camT.l.y = lerp(camT.l.y, H.height(H.pin[0], H.pin[1]) + 2, k); }
    /* but the ball always stays in the picture */
    { const P = camT.p, bd = V3(p[0] - P.x, p[1] - P.y, p[2] - P.z), bl = bd.length(); if (bl > 1){ bd.divideScalar(bl); const ld = camT.l.clone().sub(P), ll = ld.length(); ld.divideScalar(ll);
        const lim = (cam.fov*Math.PI/180)*.5*.7, ang = Math.acos(clamp(bd.dot(ld), -1, 1)); if (ang > lim){ ld.lerp(bd, 1 - lim/ang).normalize(); camT.l.copy(P).addScaledVector(ld, ll); } } } }
  if (!sh.cutDone){ sh.cutDone = 1; setTreeLOD([[L[0], L[1], 65], [H.pin[0], H.pin[1], 45]]); camC.p.copy(camT.p); camC.l.copy(camT.l); }
}
function ballAt(t){ const P = shot.sim.pts; let lo = 0, hi = P.length - 1; if (t >= P[hi][3]) return P[hi]; while (hi - lo > 1){ const m = (lo + hi) >> 1; if (P[m][3] <= t) lo = m; else hi = m; }
  const a = P[lo], b = P[hi], u = (t - a[3])/Math.max(1e-6, b[3] - a[3]); return [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u), t]; }

/* ======================= shot setup ======================= */
function lieFactor(lie, club, distToPin){
  if (lie === 0) return {c:.92, sp:.45, sd:1.25, la:1.5};
  if (lie === 7) return {c:club.wood ? .7 : .8, sp:.3, sd:1.5, la:2.5};
  if (lie === 3){ const gs = distToPin < 35; return gs ? {c:.62, sp:.5, sd:1.5, la:6} : {c:club.wood ? .62 : .88, sp:.7, sd:1.25, la:0}; }
  if (lie === 5) return {c:club.k === 'Dr' ? 1 : 1, sp:1, sd:1, la:club.k === 'Dr' ? 1 : 0};
  return {c:club.k === 'Dr' ? .94 : 1, sp:1, sd:club.k === 'Dr' ? 1.35 : 1, la:club.k === 'Dr' ? -2.5 : 0};
}
function stockCarry(club, sw){ return club.c*sw.p; }
const curSpec = () => shotSpec(S.swing, S.height);
/* the shot's setup without any of the screen: lie, putt or not, club, swing and line (used by rivals and simulations too) */
function shotSetup(){
  const B = S.ball, dPin = Math.hypot(H.pin[0] - B[0], H.pin[1] - B[2]);
  S.lie = S.tee ? 5 : H.lie(B[0], B[2]);
  S.putt = S.lie === 2 || (S.lie === 6 && dPin < 22) || (S.lie === 1 && dPin < 9 && H.gq(B[0], B[2]) < 1.6);
  S.cups = 0; S.cupsManual = false; S.pace = PACES[1];
  if (S.putt){ S.club = CLUBS[CLUBS.length-1]; S.aim = null; }
  else {
    const lf = lieFactor(S.lie, CLUBS[6], dPin);
    let best = null; for (const c of CLUBS) if (!c.putter && (S.lie !== 5 || true)){ if (S.lie !== 5 && c.k === 'Dr') continue; const cr = c.c/YD*lf.c; if (!best || Math.abs(cr - dPin) < Math.abs(best.c/YD*lf.c - dPin)) best = c; }
    S.swing = SWINGS[0]; S.shape = SHAPES[0]; S.height = HEIGHTS[1]; S.windAim = diff !== 'pro'; { const rr = Math.random, gs = () => (rr() + rr() + rr() - 1.5)*1.15, k = diff === 'easy' ? 0 : 1.8; S.cadErr = {w:1 + gs()*.12*k, d:gs()*.012*k}; }
    if (dPin*YD < 60){ best = CLUBS.find(c => c.k === 'LW'); S.swing = dPin*YD < 25 ? SWINGS.find(s => s.k === 'chip') : SWINGS.find(s => s.k === 'half'); }
    if (S.lie === 3 && dPin*YD < 45){ best = CLUBS.find(c => c.k === 'SW'); S.swing = SWINGS.find(s => s.k === 'splash'); }
    if (best.c/YD*lf.c < dPin - 25 && H.par > 3 && S.tee) best = CLUBS[0];
    S.club = best;
    const carry = best.c*S.swing.p/YD*lf.c;
    if (carry < dPin - 15){ let p = null, bd = 1e9; for (let s=0; s<=H.L - 25; s+=1.5){ const q = H.atS(s, 0), dd = Math.abs(Math.hypot(q[0] - B[0], q[1] - B[2]) - carry), toPin = Math.hypot(q[0] - H.pin[0], q[1] - H.pin[1]); if (toPin < dPin && dd < bd){ bd = dd; p = q; } }
      S.aim = p && bd < 25 ? [p[0], p[1]] : [B[0] + (H.pin[0] - B[0])*carry/dPin, B[2] + (H.pin[1] - B[2])*carry/dPin]; }
    else S.aim = [H.pin[0], H.pin[1]];
  }
}
function prepareShot(){ REACT = null; setTimeout(moodUI, 0);
  setTreeLOD([[S.ball[0], S.ball[2], 70], [H.pin[0], H.pin[1], 45]]);
  setTimeout(saveRound, 0); mode = 'aim'; camMode = 'caddie'; look.yaw = look.pitch = 0;
  shotSetup();
  const B = S.ball;
  const T = shotDir(); placeGolfer(B, T, S.club, S.putt);
  teeM.visible = S.lie === 5 && !S.putt && S.swing && S.swing.k !== 'chip'; teeM.position.set(B[0], H.height(B[0], B[2]), B[2]); teeM.rotation.set((Math.random() - .5)*.06, 0, (Math.random() - .5)*.06); golfer.root.visible = true; bag.visible = !S.putt; caddieA.root.visible = !S.putt; ballM.visible = true; ballM.position.set(B[0], B[1], B[2]); tracer.visible = false;
  buildBlades(H, B[0], B[2]);
  hud(); const go = () => { if (diff !== 'pro' && !S.putt && S.swing.k === 'full') cadApply(); hud(); showCard(); aimVis(true); setTimeout(() => { if (mode === 'aim') TALK.setup(); }, 500); };
  if (walkWanted()) walkStart(go); else go();
}
function aimVis(on){ aimRing.visible = aimDot.visible = aimBeam.visible = carryRing.visible = on && !S?.putt; puttLine.visible = on && !!S?.putt; }
function setAim(x, z){ if (!S || mode !== 'aim' || S.putt) return; const B = S.ball, d = Math.hypot(x - B[0], z - B[2]); if (d < 5) return; const k = Math.min(1, 320/d); S.aim = [B[0] + (x - B[0])*k, B[2] + (z - B[2])*k]; if (diff !== 'pro' && typeof cadApply === 'function' && cadApply()) showCard(); placeGolfer(S.ball, shotDir(), S.club, false); look.yaw = look.pitch = 0; updateCard(); }

/* ======================= the swing ======================= */
/* M = {p: power 0..1.2 (1 = full swing), tb: backswing s, td: downswing s, path: radians (+ = in-to-out, swiped right)} */
/* putting: the stroke meter is in DISTANCE, not ball speed, and its target already allows for uphill, downhill and break.
   PSV.v = the speed that rolls the ball exactly (distance + pace) along the aimed line on this green */
const PSV = {key:'', v:1, D:1, M:3, read:null, rkey:''};
function puttDir(cups){ const B = S.ball, T = shotDir(), rgt = [-T[1], T[0]], off = cups*.108, tx = H.pin[0] + rgt[0]*off, tz = H.pin[1] + rgt[1]*off; let dx = tx - B[0], dz = tz - B[2]; const l = Math.hypot(dx, dz) || 1; return [dx/l, dz/l]; }
function rollTo(dir, sp, cup){ const B = S.ball; return simulate(H, [B[0], B[1], B[2]], [dir[0]*sp, 0, dir[1]*sp], {roll:true, wind:[0, 0], cl:0, spin:0, r:() => .5, noCup:!cup}); }
function solvePutt(cups, D){ const B = S.ball, u = puttDir(0); let lo = .05, hi = 9;
  for (let i=0;i<26;i++){ const m = (lo + hi)/2, s = rollTo(puttDir(cups), m, false).res, a = (s.x - B[0])*u[0] + (s.z - B[2])*u[1]; if (s.type !== 'stop' || a > D) hi = m; else lo = m; } return (lo + hi)/2; }
function puttSolve(){ const B = S.ball, d = Math.hypot(H.pin[0] - B[0], H.pin[1] - B[2]), key = B.join() + '|' + S.cups + '|' + S.pace.k;
  if (PSV.key !== key){ PSV.key = key; PSV.D = d + S.pace.e; PSV.M = Math.max(3, PSV.D*1.6); PSV.v = solvePutt(S.cups, PSV.D); } return PSV; }
/* the caddie's read: the aim (in half cups) whose roll at this pace comes closest to the middle of the hole */
function puttReadBest(){ const B = S.ball, key = B.join() + '|' + S.pace.k; if (PSV.rkey === key) return PSV.read; PSV.rkey = key;
  const d = Math.hypot(H.pin[0] - B[0], H.pin[1] - B[2]), D = d + S.pace.e; let best = 0, bd = 1e9;
  const miss = c => { const v = solvePutt(c, D), P = rollTo(puttDir(c), v, false).pts; let m = 1e9; for (const p of P){ const q = Math.hypot(p[0] - H.pin[0], p[2] - H.pin[1]); if (q < m) m = q; } return m; };
  for (let c=-40;c<=40;c+=2){ const m = miss(c); if (m < bd){ bd = m; best = c; } }
  const c0 = best; for (let c=c0 - 1.5;c<=c0 + 1.5;c+=.5){ if (c === c0) continue; const m = miss(c); if (m < bd - 1e-4 || (Math.abs(m - bd) < 1e-4 && Math.abs(c) < Math.abs(best))){ bd = m; best = c; } }
  PSV.read = best; return best; }
const PUTT_MAX = d => puttSolve().M;
function puttTargetP(){ const s = puttSolve(); return s.D/s.M; }
const PUTT_K = {L:.021, e:1, v:.03, great:.6, good:1.25, ok:1.8};
function puttSpeed(p){ const s = puttSolve(); return s.v*Math.sqrt(Math.max(0, p)*s.M/s.D); }
function targetP(){ return S.putt ? puttTargetP() : (S.markP || S.swing.p); }
function grade(M){ const ratio = M.tb/Math.max(.04, M.td), te = Math.log(ratio/3), slow = M.td > .42;
  const tempo = slow ? 'Slow' : te > .45 ? 'Quick' : te < -.45 ? 'Lazy' : Math.abs(te) < .2 ? 'Perfect' : 'Good';
  const pd = M.path*180/Math.PI, path = Math.abs(pd) < 3 ? 'Straight' : pd > 0 ? (pd > 9 ? 'Way in-to-out' : 'In-to-out') : (pd < -9 ? 'Way out-to-in' : 'Out-to-in');
  return {ratio, te, slow, tempo, pd, path}; }
let shot0 = null;
function hit(M){
  hideCard(); aimVis(false); ac(); startAmb(); const RAW = {...M}; M = easeSwing({...M});
  const GREAT = (() => { const g = grade(RAW); return Math.abs(RAW.p - targetP()) <= .02 && Math.abs(RAW.path) < .016 && g.tempo === 'Perfect'; })();
  /* on the challenge a great swing repeats: what little power and path error it has is damped, like a pro's tight dispersion */
  if (ROUND && ROUND.hio && GREAT){ const k = (window.__hioQ || HIO_Q)[4] ?? 1, tp = targetP(); M.p = tp + (M.p - tp)*k; M.path *= k; }
  const r = rngF((ROUND.seed ^ (ROUND.hole*977 + S.strokes*131 + 7 + (ROUND.hio ? (ROUND.balls + 1)*104729 + (ROUND.simN || 0)*7919 : 0) + (ROUND.rs || 0))) >>> 0), B = S.ball, T = shotDir(), c = S.club, dPin = Math.hypot(H.pin[0] - B[0], H.pin[1] - B[2]);
  const Gd = easeGrade(grade(M)), onMark = Math.abs(M.p - targetP()) <= .04, clean = Math.abs(M.path) < .03 && (Gd.tempo === 'Perfect' || Gd.tempo === 'Good');
  /* a clean swing should be rewarded: random scatter shrinks a lot when power, tempo and path are all good (the player's skill still matters, just less) */
  const HQ = ROUND.hio ? (window.__hioQ || HIO_Q) : null, ezP = !HQ && diff === 'easy' && clean && onMark, qS = HQ ? (GREAT ? HQ[0] : clean && onMark ? HQ[1] : clean || onMark ? HQ[2] : HQ[3]) : ezP ? .12 : clean && onMark ? .4 : clean || onMark ? .7 : 1, kS = (ROUND.kS || 1)*DF().kS*qS*carMoodK(); let v, o;
  const wv = H.wind.v, wn = HQ ? Math.min(1, qS*1.4) : ezP ? .25 : 1, gust = 1 + gauss(r)*.12*wn, wd = (gauss(r))*.12*wn, cw = Math.cos(wd), sw2 = Math.sin(wd), wind = [(wv[0]*cw - wv[1]*sw2)*gust, (wv[0]*sw2 + wv[1]*cw)*gust];
  if (S.putt){
    const dec = SURF[H.lie(B[0], B[2])].dec;
    const dist = Math.hypot(H.pin[0] - B[0], H.pin[1] - B[2]), rgt = [-T[1], T[0]], off = S.cups*.108; /* + = right of the hole as the golfer looks */
    const tx = H.pin[0] + rgt[0]*off, tz = H.pin[1] + rgt[1]*off;
    let dx = tx - B[0], dz = tz - B[2]; const l = Math.hypot(dx, dz); dx /= l; dz /= l;
    const ang = gauss(r)*.0025*kS + clamp(M.path, -.3, .3)*.06 - Gd.te*.004, ca = Math.cos(ang), sa = Math.sin(ang), ddx = dx*ca - dz*sa, ddz = dx*sa + dz*ca;
    let sp = puttSpeed(clamp(M.p, 0, 1.1))*(1 + gauss(r)*.01*kS)*(Gd.slow ? .985 : 1);
    /* Normal and Pro: putts miss like real putts. Small misreads and imperfect strokes add a miss that grows with the length
       of the putt; a perfect stroke gets the least of it, so the best putters still drop long ones now and then. Easy is unchanged. */
    let fx = ddx, fz = ddz;
    if (diff !== 'easy' && !(ROUND && ROUND.hio)){ const PK = window.__PK || PUTT_K, q = (GREAT ? PK.great : clean && onMark ? PK.good : PK.ok)*DF().kS, dm = Math.max(.3, dist);
      const lat = gauss(r)*q*PK.L*Math.pow(dm, PK.e), a2 = Math.atan2(lat, dm), c2 = Math.cos(a2), s2 = Math.sin(a2); fx = ddx*c2 - ddz*s2; fz = ddx*s2 + ddz*c2;
      sp *= 1 + gauss(r)*q*PK.v*Math.min(1.6, dm/9); }
    v = [fx*sp, 0, fz*sp]; o = {roll:true, wind:[0, 0], cl:0, spin:0, r};
  } else {
    const sw = curSpec(), shp = S.shape || SHAPES[0], lf = lieFactor(S.lie, c, dPin), base = speedFor(c, sw)/Math.pow(sw.p, .82), mis = r() < .02*kS + Math.max(0, M.p - 1)*.25 + Math.abs(Gd.te)*.03;
    const pw = M.p <= sw.p ? Math.pow(Math.max(.05, M.p), .82) : Math.pow(sw.p, .82)*(1 + (M.p/sw.p - 1)*.32), over = 1 + Math.max(0, M.p - 1)*5;
    const sp = base*pw*carMoodP()*Math.pow(lf.c, .78)*(1 + gauss(r)*c.sd*.2*lf.sd*over*kS)*(mis ? .86 : 1)*(Gd.slow ? .95 : 1);
    const la = (c.la + (sw.la || 0) + lf.la + gauss(r)*.8*kS + (mis ? -3 : 0) + (1 - Math.min(1, M.p))*3)*Math.PI/180;
    const rpm0 = shotRpm(c, sw)*lf.sp, shA = shp.t ? shapeAim(base*Math.pow(sw.p, .82)*Math.pow(lf.c, .78), (c.la + (sw.la || 0) + lf.la)*Math.PI/180, rpm0, shp.t) : [0], yawOff = shA[0] + windYaw() + M.path*.42 - Gd.te*.025 + gauss(r)*c.sd*.15*lf.sd*over*kS + (mis ? (r() < .5 ? -1 : 1)*.04 : 0), cy = Math.cos(yawOff), sy = Math.sin(yawOff), dx = T[0]*cy - T[1]*sy, dz = T[0]*sy + T[1]*cy;
    v = [dx*Math.cos(la)*sp, Math.sin(la)*sp, dz*Math.cos(la)*sp];
    const tilt = shp.t - M.path*2.1 - Gd.te*.2 + gauss(r)*c.sd*1.6*lf.sd*over*kS + (mis ? (r() < .5 ? -.3 : .3) : 0);
    o = {wind, rpm:rpm0*(1 + gauss(r)*.06*kS)*(mis ? .7 : 1)*(1 - Math.max(0, M.p - 1)*1.5), tilt:clamp(tilt, -1.1, 1.1), r}; shot0 = {mph:Math.hypot(...v)*2.237, la:Math.atan2(v[1], Math.hypot(v[0], v[2]))*180/Math.PI, rpm:o.rpm};
  }
  const sim = simulate(H, [B[0], B[1], B[2]], v, o);
  shot = {sim, great:GREAT, t:0, start:[...B], T, putt:S.putt, cam0:camC.p.clone(), sideSign:r() < .5 ? -1 : 1, evI:0, club:c, p:M.p, kind:S.swing.k === 'flop' ? 'full' : S.swing.k === 'bump' ? 'chip' : S.swing.k === 'punch' || S.swing.k === 'sting' ? 'knock' : S.swing.k};
  shot.drama = dramaPlan(shot);
  S.prev = [...B]; S.prevLie = S.lie; S.strokes++; S.tee = false; mode = 'flight'; camMode = 'flight'; hud(); SND.hit(c, S.putt ? 1 : clamp(1 - Math.abs(Gd.te)*.9 - Math.abs(M.path)*4 - (M.p > 1.03 ? .4 : 0), 0, 1), S.prevLie);
  feedback(M, Gd);
}
function feedback(M, Gd){ const el = $('fb'), pw = Math.round(M.p*100), tp = targetP(), off = Math.round((M.p - tp)*100);
  const tc = Gd.tempo === 'Perfect' ? 'g' : Gd.tempo === 'Good' ? '' : 'b', pc = Math.abs(Gd.pd) < 3 ? 'g' : Math.abs(Gd.pd) < 9 ? '' : 'b', wc = Math.abs(off) <= 3 ? 'g' : Math.abs(off) <= 8 ? '' : 'b';
  el.innerHTML = `<div><small>Power</small><b class="${wc}">${pw}%</b><em>${off === 0 ? 'on the mark' : (off > 0 ? '+' : '') + off + '% vs mark'}</em></div><div><small>Tempo</small><b class="${tc}">${Gd.tempo}</b><em>${Gd.ratio.toFixed(1)} : 1</em></div>` + (S.putt ? `<div><small>Stroke</small><b class="${pc}">${Math.abs(Gd.pd) < 3 ? 'Square' : Gd.pd > 0 ? 'Pushed' : 'Pulled'}</b><em>${Math.abs(Gd.pd).toFixed(0)}°</em></div>` : `<div><small>Path</small><b class="${pc}">${Gd.path}</b><em>${Math.abs(Gd.pd).toFixed(0)}° ${Math.abs(Gd.pd) < 3 ? '' : Gd.pd > 0 ? 'draw spin' : 'fade spin'}</em></div>`);
  el.classList.remove('hide'); clearTimeout(feedback.t); feedback.t = setTimeout(() => el.classList.add('hide'), 3800); }

/* address and swipe input */
const SWG = {ph:'addr', p:0, x:0, pts:[]};
let role = store.get('role', 'both');
function enterAddress(){ if (mode !== 'aim') return; mode = 'address'; hideCard(); Object.assign(SWG, {ph:'addr', p:0, x:0, pts:[], auto:null, m:null, h:null, armT:performance.now() + 600});
  if (role === 'caddie'){ /* the golfer swings on his own: his own feel for the number, his own tempo */
    const g = () => { let u = 0; while (!u) u = Math.random(); return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*Math.random()); };
    setTimeout(() => { if (mode !== 'address') return; autoStart(); const kS = (ROUND.kS || 1)*carMoodK(); SWG.auto.target = targetP()*(1 + g()*(S.putt ? .035 : .025)*kS); SWG.auto.npc = {tb:.8*(1 + g()*.08), td:.27*(1 + g()*.12), path:g()*(S.putt ? .03 : .045)*kS}; }, 900); return; }
  $('pad').classList.remove('hide'); padLayout(); }
function leaveAddress(){ if (mode !== 'address') return; $('pad').classList.add('hide'); mode = 'aim'; showCard(); aimVis(true); }
let FULL = 220, padTop = 200;
function padLayout(){ FULL = clamp(Hh*.34, 150, 300); padTop = clamp(Hh*.3, 120, Hh - FULL - 90); const trk = $('trk'); trk.style.top = padTop + 'px'; trk.style.height = (FULL*1.2 + 30) + 'px';
  $('mkFull').style.top = (FULL + 15) + 'px'; $('mkTgt').style.top = (targetP()/PSc()*FULL + 15) + 'px'; $('mkTgt').dataset.t = S.putt ? `${S.pace.n}` : S.swing.k === 'full' ? '' : S.swing.n; $('knob').style.top = '15px'; { const hk = 'help.' + (S.putt ? 'putt.' : '') + swingMode, hn = store.get(hk, 0); $('padTxt').textContent = hn < 3 ? padHelp() : ''; $('padTxt').style.display = hn < 3 ? '' : 'none'; store.set(hk, hn + 1); } altLayout(); }
/* power scale of the swing track: for a short chip the whole track covers a smaller swing, so the mark sits mid-track instead of a finger-width from the top */
function PSc(){ return S && !S.putt && S.markP ? clamp(S.markP*1.6, .14, 1) : 1; }
function knob(y){ $('knob').style.top = (15 + clamp(y, -20, FULL*1.2)) + 'px'; }
function swipeDown(e){ if (padAlt(e, 'down')) return; if (mode !== 'address' || SWG.ph !== 'addr' || performance.now() < SWG.armT) return; e.preventDefault(); ac(); Object.assign(SWG, {ph:'back', y0:e.clientY, x0:e.clientX, t0:performance.now()/1000, maxY:e.clientY, xTop:e.clientX, tTop:performance.now()/1000, p:0, pts:[[e.clientX, e.clientY, 0]], id:e.pointerId}); try { e.currentTarget.setPointerCapture(e.pointerId); } catch(_){} }
function swipeMove(e){ if (swingMode !== 'swipe') return; if (mode !== 'address' || e.pointerId !== SWG.id) return; const t = performance.now()/1000, y = e.clientY, x = e.clientX; SWG.pts.push([x, y, SWG.ph === 'down' ? 1 : 0]);
  if (SWG.ph === 'back'){ if (y > SWG.maxY){ SWG.maxY = y; SWG.xTop = x; SWG.tTop = t; } SWG.p = clamp((SWG.maxY - SWG.y0)/FULL*PSc(), 0, 1.2); knob(y - SWG.y0);
    if (y < SWG.maxY - 8 && SWG.maxY - SWG.y0 > 14){ SWG.ph = 'down'; SWG.tDown = SWG.tTop; SND.whoosh(.22); } }
  else if (SWG.ph === 'down'){ knob(y - SWG.y0); SWG.x = clamp((SWG.maxY - y)/Math.max(1, SWG.maxY - SWG.y0), 0, 1); if (y <= SWG.y0) impactNow(t, x); } }
function swipeUp(e){ if (padAlt(e, 'up')) return; if (mode !== 'address' || e.pointerId !== SWG.id) return; if (SWG.ph === 'down') impactNow(performance.now()/1000, e.clientX, true);
  else if (SWG.ph === 'back' && SWG.maxY - SWG.y0 > 14){ /* let go at the top without pushing up: still swing, at the power you pulled to */ SWG.ph = 'down'; SWG.tDown = SWG.tTop; impactNow(performance.now()/1000, SWG.xTop); }
  else { SWG.ph = 'addr'; SWG.p = 0; knob(0); } }
function impactNow(t, x, quit){ if (SWG.ph !== 'down') return; SWG.ph = 'imp'; const len = Math.max(30, SWG.maxY - SWG.y0);
  const path = Math.atan2(x - SWG.xTop, len*1.6)*.8, M = {p:SWG.p*(quit ? .9 : 1), tb:Math.max(.05, SWG.tTop - SWG.t0), td:Math.max(.03, t - SWG.tDown), path};
  $('pad').classList.add('hide'); hit(M); }
/* keyboard / auto swing: hold space for power, release to swing */
function autoStart(user){ if (mode !== 'address' || SWG.ph !== 'addr' || (user && performance.now() < SWG.armT)) return; Object.assign(SWG, {ph:'back', auto:{t0:performance.now()/1000}, p:0}); }
function autoRelease(user){ if (mode !== 'address' || !SWG.auto || SWG.ph !== 'back') return;
  if (user && performance.now()/1000 - SWG.auto.t0 < .3){ SWG.ph = 'addr'; SWG.p = 0; SWG.auto = null; knob(0); $('padTxt').textContent = 'Swipe the swing yourself, or press and HOLD the auto swing button, then let go at the mark.'; return; } /* a quick tap is not a swing */ SWG.ph = 'down'; SWG.auto.tb = performance.now()/1000 - SWG.auto.t0; SWG.auto.td0 = performance.now()/1000; SND.whoosh(.27); }
function autoTick(now){ const a = SWG.auto; if (!a) return; const t = now/1000;
  if (SWG.ph === 'back'){ SWG.p = clamp((t - a.t0)/.95*PSc(), 0, 1.2); if (a.target != null && SWG.p >= a.target){ SWG.p = a.target; autoRelease(); } knob(SWG.p/PSc()*FULL); }
  else if (SWG.ph === 'down'){ SWG.x = clamp((t - a.td0)/.27, 0, 1); knob(SWG.p/PSc()*FULL*(1 - SWG.x)); if (SWG.x >= 1){ SWG.ph = 'imp'; $('pad').classList.add('hide'); const r = Math.random; hit(a.npc ? {p:SWG.p, tb:a.npc.tb, td:a.npc.td, path:a.npc.path} : {p:SWG.p, tb:a.tb, td:.27*(1 + (r() - .5)*.1), path:(r() - .5)*.04}); } } }
function finishShot(){
  if (ROUND && ROUND.lg) return lgFinish(shot.sim.res);
  if (ROUND && ROUND.hio) return hioFinish(shot.sim.res);
  if (ROUND && ROUND.range) return rangeFinish(shot.sim.res);
  const res = shot.sim.res; let msg = '', sub = '', cls = '';
  const yToPin = m => yd(m);
  if (res.type === 'holed'){ stShot(2, !!shot.putt, S.prevLie === 5); if (replayWorthy(res)) setTimeout(replayStart, 2300); return holeOut(); }
  if (res.type === 'water'){ S.strokes++; const L = res.landed || [res.x, res.z]; let x = L[0], z = L[1]; const dx = S.prev[0] - x, dz = S.prev[2] - z, l = Math.hypot(dx, dz) || 1;
    for (let k=0;k<200;k++){ x += dx/l; z += dz/l; if (H.lie(x, z) !== 4 && !H.water.some(w => H.ell(w, x, z) < 1.08)){ x += dx/l*2; z += dz/l*2; break; } }
    S.ball = [x, H.height(x, z) + BR, z]; msg = 'WET'; sub = 'Penalty stroke. Drop where it crossed.'; cls = 'bad'; }
  else if (res.type === 'ob'){ S.strokes++; S.ball = [...S.prev]; S.tee = S.prevLie === 5; msg = 'OUT OF BOUNDS'; sub = 'Stroke and distance. Hit it again.'; cls = 'bad'; }
  else { S.ball = [res.x, H.height(res.x, res.z) + BR, res.z]; const lie = H.lie(res.x, res.z), dp = Math.hypot(H.pin[0] - res.x, H.pin[1] - res.z);
    if (lie === 2){ msg = ft(dp) < 3 ? 'TAP-IN' : 'ON THE GREEN'; sub = `${Math.round(ft(dp))} ft for ${['eagle','birdie','par','bogey','double'][clamp(S.strokes + 1 - H.par + 2, 0, 4)] || 'it'}`; cls = ft(dp) < 12 ? 'good' : 'gold'; }
    else if (lie === 3){ msg = 'BUNKER'; sub = `${yToPin(dp)} yds to the pin`; cls = 'bad'; }
    else if (lie === 1){ msg = 'FAIRWAY'; sub = `${yToPin(dp)} yds to go`; cls = 'good'; }
    else if (lie === 6){ msg = 'FRINGE'; sub = `${Math.round(ft(dp))} ft away`; cls = 'gold'; }
    else { msg = lie === 7 ? 'DEEP ROUGH' : 'ROUGH'; sub = `${yToPin(dp)} yds to the pin`; cls = 'bad'; }
    if (shot.sim.ev.some(e => e.type === 'tree')){ msg = 'TREES'; sub = 'Knocked down. ' + sub; cls = 'bad'; }
    if (shot.putt && res.type === 'stop'){ const pastC = (res.x - H.pin[0])*shot.T[0] + (res.z - H.pin[1])*shot.T[1], side = (res.x - H.pin[0])*(-shot.T[1]) + (res.z - H.pin[1])*shot.T[0];
      msg = ft(dp) < 2.5 ? 'TAP-IN' : pastC < -.3 ? 'SHORT' : pastC > .6 ? 'BLOWS BY' : side > 0 ? 'MISSED RIGHT' : 'MISSED LEFT'; sub = `${ft(dp).toFixed(ft(dp) < 10 ? 1 : 0)} ft left`; cls = ft(dp) < 2.5 ? 'gold' : 'bad'; } }
  callout(msg, sub, cls);
  { /* the booth and the gallery react */
    const dp2 = Math.hypot(H.pin[0] - S.ball[0], H.pin[1] - S.ball[2]), lie2 = H.lie(S.ball[0], S.ball[2]); let k = null, ex;
    if (res.type === 'water'){ k = 'water'; crowdReact('groan'); }
    else if (res.type === 'ob'){ k = 'ob'; crowdReact('groan', .7); }
    else if (msg === 'TREES'){ k = 'trees'; crowdReact('groan', .6); }
    else if (shot.putt){ if (msg === 'SHORT') k = 'short'; else if (msg === 'BLOWS BY') k = 'long'; else if (msg.startsWith('MISSED')){ k = dp2 < .9 ? 'lip' : 'miss'; ex = msg.endsWith('RIGHT') ? 'right' : 'left'; }
      if (k && !shot.groaned) crowdReact('groan', dp2 < .9 ? 1 : .5); }
    else if (lie2 === 2){ k = ft(dp2) < 12 ? 'close' : 'green'; crowdReact('clap', k === 'close' ? 1 : .6); if (k === 'close') SND.roar(.5); }
    else if (lie2 === 1){ k = 'fairway'; ex = S.prevLie === 5 ? 'tee' : ''; if (ex) crowdReact('clap', .4); }
    else if (lie2 === 3){ k = 'bunker'; crowdReact('groan', .5); }
    else if (lie2 === 6) k = 'fringe';
    else { k = lie2 === 7 ? 'deep' : 'rough'; crowdReact('groan', .35); }
    stShot(res.type === 'water' || res.type === 'ob' ? -1 : lie2, !!shot.putt, S.prevLie === 5 && res.type !== 'ob');
    if (k){ TALK.result(k, dp2, ex); carShot(k); }
    react(k === 'water' || k === 'ob' || k === 'trees' || k === 'bunker' || k === 'deep' ? 'slump' : k === 'lip' ? 'hands' : k === 'miss' || k === 'short' || k === 'long' ? 'slump' : k === 'close' ? 'pump' : k === 'green' || (k === 'fairway' && ex) ? 'tip' : 'none'); }
  if (S.strokes >= H.par + 4 && !(res.type === 'holed')){ setTimeout(() => { S.strokes = H.par + 4; holeOut(true); }, 1600); mode = 'wait'; return; }
  /* auto tap-in for anything inside 18 inches */
  const dp = Math.hypot(H.pin[0] - S.ball[0], H.pin[1] - S.ball[2]);
  if (replayWorthy(res)) setTimeout(replayStart, 1900);
  mode = 'wait'; later(() => { if (dp < .46 && H.lie(S.ball[0], S.ball[2]) === 2){ S.strokes++; S.st && S.st.putts++; callout('TAP-IN', '', 'gold'); holeOut(); } else prepareShot(); }, 2100);
}
const SCN = d => d <= -3 ? 'ALBATROSS' : d === -2 ? 'EAGLE' : d === -1 ? 'BIRDIE' : d === 0 ? 'PAR' : d === 1 ? 'BOGEY' : d === 2 ? 'DOUBLE BOGEY' : d === 3 ? 'TRIPLE BOGEY' : '+' + d;
function holeOut(pick){ if (ROUND.range) return; if (ROUND.po) return poHoleOut(pick); mode = 'holed'; const d = S.strokes - H.par; react(pick ? 'slump' : d <= -2 || S.strokes === 1 ? 'arms' : d === -1 ? 'pump' : d === 0 ? 'tip' : 'slump'); ROUND.scores[ROUND.hole] = S.strokes; stHole(); hud();
  if (!pick){ if (d < 0 || S.strokes === 1) crowdReact('cheer', d <= -2 || S.strokes === 1 ? 1.3 : 1); else crowdReact('clap', d === 0 ? .7 : .35); }
  TALK.holed(d, S.strokes, pick); carHole(d); setTimeout(() => lbShow(5200), 1400);
  callout(pick ? 'PICKED UP' : S.strokes === 1 ? 'HOLE IN ONE!' : SCN(d), pick ? 'Max score: ' + S.strokes : (d < 0 ? 'Great read.' : d === 0 ? 'Solid.' : 'Shake it off.') + ` ${S.strokes} on the par ${H.par}.`, d < 0 ? 'good' : d === 0 ? 'gold' : 'bad');
  const big = !pick && (S.strokes === 1 || d <= -2); if (big) later(() => celebrate(S.strokes === 1 ? 3 : 2), 1600);
  later(() => { if (ROUND.hole + 1 < ROUND.pars.length) cgBreak(() => startHole(ROUND.hole + 1)); else endRound(); }, big ? 9800 : 3000); }
function toPar(){ let t = 0, n = 0; ROUND.scores.forEach((s, i) => { if (s != null){ t += s - ROUND.pars[i]; n++; } }); return {t, n}; }
const parTxt = t => t === 0 ? 'E' : t > 0 ? '+' + t : String(t);
function endRound(){ clearSaved(); stRecord(); if (ROUND.career) return carRoundDone(); mode = 'over'; camMode = 'menu'; const {t} = toPar(), tot = ROUND.scores.reduce((a, b) => a + b, 0), par = ROUND.pars.reduce((a, b) => a + b, 0);
  $('oT').textContent = t < 0 ? 'Under par!' : t === 0 ? 'Even par' : 'Round complete'; $('oS').textContent = `${tot} (${parTxt(t)}) over ${ROUND.pars.length} holes`;
  $('oCard').innerHTML = scoreTableFull(); $('oStats').innerHTML = stRoundHTML(); $('oNote').textContent = t <= -3 ? 'Your player is buying dinner.' : t < 0 ? 'Good reads all day.' : t === 0 ? 'Steady bag.' : 'Tomorrow is a new loop.';
  if (ROUND.daily) store.set('daily', {date:ROUND.date, n:ROUND.pars.length, tot, t}); TALK.end(t);
  hideCard(); $('hud').classList.add('hide'); $('over').classList.remove('hide'); aimVis(false); }
function scoreTable(){ const P = ROUND.pars, n = P.length, rows = []; for (let k=0;k<n;k+=9){ const idx = [...Array(Math.min(9, n - k)).keys()].map(i => i + k);
    rows.push(`<tr><th>Hole</th>${idx.map(i => `<th>${i+1}</th>`).join('')}</tr><tr><th>Par</th>${idx.map(i => `<td>${P[i]}</td>`).join('')}</tr><tr><th>Score</th>${idx.map(i => { const s = ROUND.scores[i]; if (s == null) return '<td>·</td>'; const d = s - P[i]; return `<td class="${d < 0 ? 'g' : d > 0 ? 'b' : 'e'}">${s}</td>`; }).join('')}</tr>`); }
  return rows.join(''); }
function shareTxt(){ const {t} = toPar(), tot = ROUND.scores.reduce((a, b) => a + b, 0); const em = ROUND.scores.map((s, i) => { const d = s - ROUND.pars[i]; return d <= -2 ? '🟦' : d === -1 ? '🟩' : d === 0 ? '⬜' : d === 1 ? '🟧' : '🟥'; }).join('');
  return `Caddie ${ROUND.daily ? ROUND.date : '(random)'} · ${ROUND.pars.length} holes\n${tot} (${parTxt(t)})\n${em}`; }

/* ======================= UI ======================= */
function hud(){ if (!H) return; if (ROUND && ROUND.lg){ const L = ROUND.lg, R = RIVALS[L.ri]; $('hHole').textContent = 'vs ' + R.n.split(' ')[0]; $('hPar').textContent = `${lgKindTxt(R)} · Hole ${H.num} · ${H.yards} yds`; $('hTot').textContent = L.turn === 'riv' ? R.n.split(' ')[0] : 'You'; $('hThru').textContent = R.kind === 'match' ? (L.up === 0 ? 'All square' : `${L.up > 0 ? 'You' : R.n.split(' ')[0]} ${Math.abs(L.up)} up`) : `Ball ${Math.min(Math.floor(L.k/2) + 1, lgAttempts())} of ${lgAttempts()}`; $('hShot').textContent = S && S.club ? S.club.n : ''; $('hLie').textContent = S ? LIE[S.tee ? 5 : H.lie(S.ball[0], S.ball[2])] : ''; return; }
  if (ROUND && ROUND.hio){ const b = hioBest(ROUND); $('hHole').textContent = ROUND.nb ? 'Closest wins' : ROUND.practice ? 'Practice' : 'Ace Challenge'; $('hPar').textContent = `Hole ${H.num} · Par 3 · ${H.yards} yds`; $('hTot').textContent = b == null ? '–' : hioDist(b); $('hThru').textContent = `Ball ${Math.min(ROUND.balls + (mode === 'flight' ? 0 : 1), HIO_BALLS)} of ${HIO_BALLS}`; $('hShot').textContent = S && S.club ? S.club.n : ''; $('hLie').textContent = 'Tee'; return; }
  if (ROUND && ROUND.range){ $('hHole').textContent = 'Practice range'; $('hPar').textContent = `Ball ${(ROUND.balls || 0) + 1}`; $('hTot').textContent = '–'; $('hThru').textContent = 'Range'; $('hShot').textContent = S && S.club ? S.club.n : ''; $('hLie').textContent = 'Mat'; return; }
  $('hHole').textContent = `Hole ${H.num}`; $('hPar').textContent = `Par ${H.par} · ${H.yards} yds`; const {t, n} = toPar(); $('hTot').textContent = parTxt(t); $('hThru').textContent = `Thru ${n}` + (ROUND?.career && n ? ' · ' + posTxt(carLive()) : '');
  $('hShot').textContent = mode === 'holed' ? 'Holed' : `Shot ${S ? S.strokes + (mode === 'flight' ? 0 : 1) : 1}`; $('hLie').textContent = S ? LIE[S.tee ? 5 : H.lie(S.ball[0], S.ball[2])] : ''; }
function windTxt(w, T){ const mph = Math.round(w.mph); if (mph < 2) return {short:'Calm', rel:'Calm'}; if (!T) return {short:`Wind ${mph} mph`};
  const wx = Math.sin(w.dir), wz = Math.cos(w.dir), along = wx*T[0] + wz*T[1], cross = wx*(-T[1]) + wz*T[0]; /* + cross = pushing to the golfer's right */
  const a = Math.abs(along) > .38 ? (along > 0 ? 'Helping' : 'Into') : '', c = Math.abs(cross) > .38 ? (cross > 0 ? 'left to right' : 'right to left') : '';
  return {short:`${mph} mph`, rel:[a, c].filter(Boolean).join(', ') || 'Swirling', ang:Math.atan2(cross, along)}; }
function arrowSvg(ang){ return `<svg class="wind" viewBox="-10 -10 20 20" style="transform:rotate(${ang*180/Math.PI}deg)"><path d="M0 -8 L6 4 L0 1 L-6 4Z" fill="#ffe27a"/></svg>`; }
function showCard(){ $('card').classList.remove('hide'); $('shotUI').classList.toggle('hide', S.putt); $('puttUI').classList.toggle('hide', !S.putt); $('bBook').classList.toggle('hide', S.putt); $('bRF').classList.toggle('hide', S.putt); $('bGo').textContent = role === 'caddie' ? (S.putt ? 'Hand him the putter' : 'Hand him the club') : (S.putt ? 'Over the putt' : 'Address the ball');
  if (!S.putt){ const lf = lieFactor(S.lie, CLUBS[6], 1e9), allow = c => !c.putter && !(c.k === 'Dr' && S.lie !== 5 && S.lie !== 1) || (c.putter && (S.lie === 1 || S.lie === 6) && Math.hypot(H.pin[0] - S.ball[0], H.pin[1] - S.ball[2]) < 30);
    $('clubs').innerHTML = CLUBS.filter(allow).map(c => `<button data-k="${c.k}" class="${c === S.club ? 'on' : ''}">${c.k}<small>${c.putter ? 'putt' : c.c}</small></button>`).join('');
    $('swings').innerHTML = SWINGS.filter(s => !s.sand || S.lie === 3).map(s => `<button data-k="${s.k}" class="${s === S.swing ? 'on' : ''}">${s.n}<small>${s.d}</small></button>`).join('');
    const fixH = FIXH.includes(S.swing.k);
    $('shapes').innerHTML = SHAPES.map(s => `<button data-k="${s.k}" class="${s === S.shape ? 'on' : ''}">${s.n}<small>${s.d || 'stock'}</small></button>`).join('')
      + HEIGHTS.map(h => `<button data-h="${h.k}" class="${h === S.height && !fixH ? 'on' : ''}${fixH ? ' dim' : ''}">${h.n}<small>${h.k === 'mid' ? 'flight' : h.k === 'low' ? 'under wind' : 'stops fast'}</small></button>`).join('');
    const cb = $('clubs').querySelector('.on'); if (cb) cb.scrollIntoView({inline:'center', block:'nearest'}); }
  else $('paces').innerHTML = PACES.map(p => `<button data-k="${p.k}" class="${p === S.pace ? 'on' : ''}">${p.n}<small>${p.k === 'die' ? 'just reach' : p.k === 'firm' ? '1-2 ft by' : '3-4 ft by'}</small></button>`).join('');
  updateCard(); }
function hideCard(){ $('card').classList.add('hide'); }
function greenFB(){ /* front and back of green along ball->pin line */ const B = S.ball, dx = H.pin[0] - B[0], dz = H.pin[1] - B[2], l = Math.hypot(dx, dz); let f = null, b = null;
  for (let s = 0; s < l + 60; s += .5){ const x = B[0] + dx/l*s, z = B[2] + dz/l*s; if (H.gq(x, z) < 1){ if (f == null) f = s; b = s; } } return [f, b]; }
function updateCard(){ if (!S) return; const B = S.ball, T = shotDir(), dPin = Math.hypot(H.pin[0] - B[0], H.pin[1] - B[2]);
  const ph = H.height(H.pin[0], H.pin[1]), el = ph - (B[1] - BR);
  if (S.putt){ $('iDistL').textContent = 'Putt'; $('iDist').textContent = `${ft(dPin).toFixed(dPin < 3 ? 1 : 0)} ft`; $('iDist2').textContent = `${(dPin*1.0936).toFixed(1)} yds`;
    const g = H.grad((B[0] + H.pin[0])/2, (B[2] + H.pin[1])/2), along = g[0]*T[0] + g[1]*T[1], side = g[0]*(-T[1]) + g[1]*T[0];
    { const ei = Math.round(el*12*FT); $('iElev').textContent = `${ei > 0 ? '+' : ''}${ei} in`; } $('iElev2').textContent = Math.abs(along) < .004 ? 'Flat' : along > 0 ? `Uphill ${(along*100).toFixed(1)}%` : `Downhill ${(-along*100).toFixed(1)}%`;
    $('iWind').innerHTML = Math.abs(side) < .003 ? 'Straight' : `${(Math.abs(side)*100).toFixed(1)}%`; $('iWind2').textContent = Math.abs(side) < .003 ? 'Little break' : side > 0 ? 'Falls to the left' : 'Falls to the right';
    $('iWind').previousElementSibling.textContent = 'Side slope';
    $('iLie').textContent = LIE[H.lie(B[0], B[2])]; $('iLie2').textContent = 'Stimp 11';
    const cupTxt = c => c === 0 ? 'Center cup' : `${Math.abs(c)} cup${Math.abs(c) === 1 ? '' : 's'} ${c > 0 ? 'right' : 'left'}`;
    /* the caddie's read, except on Pro; on Easy and Normal he lines you up on it until you aim yourself */
    const rd = diff === 'pro' ? null : puttReadBest(); if (rd !== null && !S.cupsManual) S.cups = rd;
    $('aimTxt').textContent = cupTxt(S.cups); $('aimRead').textContent = rd === null ? '' : rd === S.cups ? 'Aimed on the caddie read ✓' : `Caddie read: ${cupTxt(rd).toLowerCase()} · tap to aim`; $('aimRead').dataset.c = rd ?? '';
    return; }
  $('iWind').previousElementSibling.textContent = 'Wind';
  const fb = greenFB(); $('iDistL').textContent = 'To pin'; $('iDist').textContent = `${yd(dPin)} yds`;
  const a = S.aim, ad = a ? Math.hypot(a[0] - B[0], a[1] - B[2]) : dPin;
  $('iDist2').textContent = fb[0] != null && dPin > 30 ? `Front ${yd(fb[0])} · Back ${yd(fb[1])}` : '';
  const w = windTxt(H.wind, T); $('iWind').innerHTML = (w.ang != null ? arrowSvg(w.ang) : '') + w.short; $('iWind2').textContent = w.rel || '';
  const ah = a ? H.height(a[0], a[1]) : ph, el2 = ah - (B[1] - BR); $('iElev').textContent = `${el2 >= 0 ? '+' : ''}${Math.round(el2*FT)} ft`; $('iElev2').textContent = Math.abs(el2) < 1 ? 'Level' : el2 > 0 ? 'Uphill to target' : 'Downhill to target';
  $('iLie').textContent = LIE[S.lie]; const lf = lieFactor(S.lie, S.club, dPin); $('iLie2').textContent = S.lie === 3 && dPin < 35 ? 'Splash it out' : lf.c < .99 ? `Comes out ${Math.round((1 - lf.c)*100)}% short` : 'Clean';
  $('aimTip').textContent = `Target ${yd(ad)} yds. ${S.club.n}${S.swing.k === 'full' ? '' : ', ' + S.swing.n.toLowerCase()}${S.height && S.height.k !== 'mid' && !FIXH.includes(S.swing.k) ? ', ' + S.height.n.toLowerCase() : ''}${S.shape && S.shape.t ? ', ' + S.shape.n.toLowerCase() : ''}: carries ${Math.round(stockCarry(S.club, S.swing))} with no wind.`; cadShow();
  /* markers */
  if (a){ const y = H.height(a[0], a[1]); aimRing.position.set(a[0], y + .05, a[1]); aimDot.position.set(a[0], y + .06, a[1]); const sc = clamp(ad/40, .6, 4); aimRing.scale.setScalar(sc); aimDot.scale.setScalar(sc);
    aimBeam.position.set(a[0], y + 15, a[1]); aimBeam.scale.set(sc, 30, sc);
    const cr = stockCarry(S.club, S.swing)/YD, cx = B[0] + T[0]*cr, cz = B[2] + T[1]*cr; carryRing.position.set(cx, H.height(cx, cz) + .05, cz); carryRing.scale.setScalar(clamp(cr/40, .6, 4)); }
}
$('clubs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.club = CLUBS.find(c => c.k === b.dataset.k); if (S.club.putter){ S.putt = true; S.aim = null; } placeGolfer(S.ball, shotDir(), S.club, S.putt); showCard(); });
$('swings').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.swing = SWINGS.find(s => s.k === b.dataset.k); if (diff === 'easy') cadApply(); showCard(); });
$('shapes').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.h){ if (!b.classList.contains('dim')) S.height = HEIGHTS.find(h => h.k === b.dataset.h); } else S.shape = SHAPES.find(s => s.k === b.dataset.k); if (diff === 'easy') cadApply(); showCard(); });
$('paces').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.pace = PACES.find(s => s.k === b.dataset.k); showCard(); });
$('aimRead').onclick = () => { const c = parseFloat($('aimRead').dataset.c); if (!isNaN(c)){ S.cupsManual = false; S.cups = c; updateCard(); } };
$('paces').addEventListener('click', () => setTimeout(updateCard, 0));
$('aL').onclick = () => { S.cupsManual = true; S.cups = Math.max(-40, S.cups - .5); updateCard(); }; $('aR').onclick = () => { S.cupsManual = true; S.cups = Math.min(40, S.cups + .5); updateCard(); };
$('bGo').onclick = enterAddress;
$('skip').onclick = () => { if (mode === 'intro') endIntro(); };
let callT = null;
function callout(msg, sub, cls){ const c = $('callout'); c.innerHTML = `<div class="${cls || ''}">${msg}</div>${sub ? `<small>${sub}</small>` : ''}`; clearTimeout(callT); callT = setTimeout(() => c.innerHTML = '', 2600); }

/* ---------- yardage book ---------- */
const BK = {img:null, hole:null};
function bookXf(){ const d = [H.G[0] - H.tee[0], H.G[1] - H.tee[1]], l = Math.hypot(d[0], d[1]); const up = [d[0]/l, d[1]/l], rt = [-up[1], up[0]];
  const c = [(H.tee[0] + H.G[0])/2, (H.tee[1] + H.G[1])/2]; return {up, rt, c, span:l + 120}; }
function openBook(){ if (mode !== 'aim' || S.putt) return; $('book').classList.remove('hide'); $('bkT').textContent = `Hole ${H.num} · Par ${H.par}`; requestAnimationFrame(drawBook); }
function drawBook(){ const cv = $('bk'), dpr = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (cv.width !== Math.round(w*dpr) || cv.height !== Math.round(h*dpr)){ cv.width = w*dpr; cv.height = h*dpr; BK.hole = null; }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const X = bookXf(), sc = Math.min(h/X.span, w/170); BK.sc = sc; BK.w = w; BK.h = h; BK.X = X;
  const toM = (x, z) => { const dx = x - X.c[0], dz = z - X.c[1]; return [w/2 + (dx*X.rt[0] + dz*X.rt[1])*sc, h/2 - (dx*X.up[0] + dz*X.up[1])*sc]; };
  BK.toM = toM;
  /* ---- the map itself, drawn once per hole ---- */
  if (BK.hole !== H){ BK.hole = H; const RS = 1.5, iw = Math.ceil(w/RS), ih = Math.ceil(h/RS), [c2, g2] = mkC(iw, ih), id = g2.createImageData(iw, ih), D = id.data;
    const COL = {0:[66,110,48], 1:[104,160,66], 2:[122,184,84], 3:[232,214,168], 4:[52,108,152], 5:[110,166,70], 6:[108,168,74], 7:[50,82,38]};
    const LIEs = new Uint8Array(iw*ih), HT = new Float32Array(iw*ih), WX = new Float32Array(iw*ih), WZ = new Float32Array(iw*ih);
    for (let py=0;py<ih;py++) for (let px=0;px<iw;px++){ const mx = (px*RS - w/2)/sc, my = -(py*RS - h/2)/sc, x = X.c[0] + X.rt[0]*mx + X.up[0]*my, z = X.c[1] + X.rt[1]*mx + X.up[1]*my, i = py*iw + px;
      WX[i] = x; WZ[i] = z; if (!H.inBounds(x, z)){ LIEs[i] = 255; continue; } LIEs[i] = H.lie(x, z); HT[i] = H.height(x, z); }
    for (let py=0;py<ih;py++) for (let px=0;px<iw;px++){ const i = py*iw + px, o = i*4, L = LIEs[i];
      if (L === 255){ D[o] = 26; D[o+1] = 44; D[o+2] = 26; D[o+3] = 255; continue; }
      const cc = COL[L], hl = HT[i - (px > 0 ? 1 : 0)] , hu = HT[i - (py > 0 ? iw : 0)], gx = (HT[i] - hl)/(RS/sc), gz = (HT[i] - hu)/(RS/sc);
      let k = clamp(1 + (-gx + gz)*2.2, .72, 1.3);
      /* mowing stripes on fairway, tee and green, rough texture */
      if (L === 1 || L === 5) k *= (Math.floor((WX[i]*X.up[0] + WZ[i]*X.up[1])/7) & 1) ? 1.05 : .97;
      if (L === 2) k *= (Math.floor((WX[i]*X.rt[0] + WZ[i]*X.rt[1])/2.5) & 1) ? 1.04 : .98;
      if (L === 0 || L === 7) k *= .94 + ((Math.sin(WX[i]*12.9898 + WZ[i]*78.233)*43758.5) % 1 + 1) % 1*.1;
      /* edges: darker rim on bunkers and greens, lighter shore on water */
      const nb = [px > 0 ? LIEs[i-1] : L, px < iw-1 ? LIEs[i+1] : L, py > 0 ? LIEs[i-iw] : L, py < ih-1 ? LIEs[i+iw] : L], edge = nb.some(n => n !== L && n !== 255);
      if (edge && L === 3) k *= .78; if (edge && L === 4) k *= 1.25; if (edge && (L === 1 || L === 2)) k *= 1.08;
      /* height contours every 3 ft (dark), every 15 ft stronger */
      if (L !== 4){ const lv = Math.floor(HT[i]/.9), lr = px < iw-1 ? Math.floor(HT[i+1]/.9) : lv, ld = py < ih-1 ? Math.floor(HT[i+iw]/.9) : lv; if (lv !== lr || lv !== ld) k *= (Math.max(lv, lr, ld) % 5 === 0) ? .72 : .86; }
      D[o] = cc[0]*k; D[o+1] = cc[1]*k; D[o+2] = cc[2]*k; D[o+3] = 255; }
    g2.putImageData(id, 0, 0); g2.scale(1/RS, 1/RS);
    for (const pass of [0, 1, 2]) for (const t of H.trees){ const p = toM(t.x, t.z), rr = Math.max(2.2, (t.kind === 2 ? 1.6 : t.kind ? 2.6 : 3.6)*t.s*sc); g2.fillStyle = pass === 0 ? 'rgba(0,0,0,.3)' : pass === 1 ? (t.kind === 2 ? '#6a7a2e' : t.kind ? '#1f3d22' : '#2a4b22') : 'rgba(140,190,90,.35)'; g2.beginPath(); pass === 0 ? g2.arc(p[0] + rr*.35, p[1] + rr*.35, rr, 0, 7) : pass === 1 ? g2.arc(p[0], p[1], rr, 0, 7) : g2.arc(p[0] - rr*.3, p[1] - rr*.3, rr*.4, 0, 7); g2.fill(); }
    BK.img = c2; }
  g.drawImage(BK.img, 0, 0, w, h);
  const B = S.ball, b = toM(B[0], B[2]), p = toM(H.pin[0], H.pin[1]), T = shotDir();
  g.font = '700 13px Barlow, sans-serif'; g.textAlign = 'center'; g.lineJoin = 'round'; const tx = (s, x, y, col, al) => { g.textAlign = al || 'center'; g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.8)'; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y); g.textAlign = 'center'; };
  /* yardage rings from the ball every 50 yds */
  g.save(); g.beginPath(); g.rect(0, 0, w, h); g.clip(); g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 1; g.setLineDash([3, 5]);
  for (let y = 50; y <= 350; y += 50){ const r = y/YD*sc; g.beginPath(); g.arc(b[0], b[1], r, 0, 7); g.stroke(); } g.setLineDash([]);
  g.font = '600 11px Barlow, sans-serif'; for (let y = 50; y <= 350; y += 50){ const r = y/YD*sc, q = [b[0] + r*Math.cos(-2.1), b[1] + r*Math.sin(-2.1)]; if (q[1] > 12 && !(q[0] < 200 && q[1] < 75)) tx(String(y), q[0], q[1], 'rgba(255,255,255,.7)'); } g.restore();
  g.font = '700 13px Barlow, sans-serif';
  /* carry arc of the chosen club (with the hole's wind, as the caddie sees it) */
  const A = diff === 'pro' ? null : cadAdvice(), cr = A ? A.curCarry : stockCarry(S.club, S.swing)/YD*lieFactor(S.lie, S.club, 1e9).c, a0 = Math.atan2(T[1], T[0]);
  g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2; g.setLineDash([5, 4]); g.beginPath(); for (let i=0;i<=24;i++){ const a = a0 - .4 + i/24*.8, q = toM(B[0] + Math.cos(a)*cr, B[2] + Math.sin(a)*cr); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); } g.stroke(); g.setLineDash([]);
  { const q = toM(B[0] + Math.cos(a0 + .4)*cr, B[2] + Math.sin(a0 + .4)*cr); tx(`${S.club.k} ${Math.round(cr*YD)}`, q[0], q[1] + 16, '#fff'); }
  if (S.aim){ const a = S.aim, am = toM(a[0], a[1]), ad = Math.hypot(a[0] - B[0], a[1] - B[2]), ux = (a[0] - B[0])/ad, uz = (a[1] - B[2])/ad;
    /* what's on the line: where each bunker, water and the green starts and ends */
    const segs = []; let cur = null; for (let s = 4; s <= Math.min(ad*1.25 + 20, 380); s += 1){ const x = B[0] + ux*s, z = B[2] + uz*s, L = H.inBounds(x, z) ? H.lie(x, z) : -1, kind = L === 3 ? 'Bunker' : L === 4 ? 'Water' : L === 2 ? 'Green' : null;
      if (kind && (!cur || cur.k !== kind)){ if (cur) segs.push(cur); cur = {k:kind, a:s, b:s}; } else if (kind && cur) cur.b = s; else if (!kind && cur){ segs.push(cur); cur = null; } } if (cur) segs.push(cur);
    const COLS = {Bunker:'#f1dfae', Water:'#8fd0ff', Green:'#b7f08a'};
    for (const sg of segs){ if (sg.b - sg.a < 1.5 && sg.k !== 'Green') continue; for (const s of [sg.a, sg.b]){ const q = toM(B[0] + ux*s, B[2] + uz*s); g.strokeStyle = COLS[sg.k]; g.lineWidth = 2; g.beginPath(); g.moveTo(q[0] - 7*X.up[0]*0 - 6, q[1]); g.lineTo(q[0] + 6, q[1]); g.stroke(); }
      const qm = toM(B[0] + ux*(sg.a + sg.b)/2, B[2] + uz*(sg.a + sg.b)/2); g.font = '700 11px Barlow, sans-serif'; tx(`${sg.k} ${yd(sg.a)}–${yd(sg.b)}`, qm[0] - 12, qm[1] + 4, COLS[sg.k], 'right'); g.font = '700 13px Barlow, sans-serif'; }
    /* the flight the caddie expects: shape and wind included */
    let path = null; if (A){ const el = H.height(a[0], a[1]) - (B[1] - BR), f = cadFly(S.club, curSpec(), S.shape || SHAPES[0], el), wy = windYaw(), L = [-T[1], T[0]], cy = Math.cos(wy), sy = Math.sin(wy);
      path = f.pts.map(([x, , z]) => { const xx = x*cy - z*sy, zz = x*sy + z*cy; return toM(B[0] + T[0]*xx + L[0]*zz, B[2] + T[1]*xx + L[1]*zz); }); }
    g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 5; g.beginPath(); g.moveTo(b[0], b[1]); g.lineTo(am[0], am[1]); g.stroke();
    g.strokeStyle = '#ffe27a'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(b[0], b[1]); g.lineTo(am[0], am[1]); g.stroke();
    if (path && path.length > 2){ g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 2; g.setLineDash([2, 6]); g.beginPath(); g.moveTo(b[0], b[1]); for (const q of path) g.lineTo(q[0], q[1]); g.stroke(); g.setLineDash([]);
      const e = path[path.length-1]; g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(e[0], e[1], Math.max(5, cr*.035*sc), Math.max(4, cr*.025*sc), -Math.atan2(X.up[0]*ux + X.up[1]*uz, X.rt[0]*ux + X.rt[1]*uz), 0, 7); g.stroke(); }
    /* target: big, easy to grab */
    g.strokeStyle = '#ffe27a'; g.lineWidth = 3; g.beginPath(); g.arc(am[0], am[1], 11, 0, 7); g.stroke(); g.fillStyle = 'rgba(255,226,122,.25)'; g.fill(); g.beginPath(); g.arc(am[0], am[1], 2.5, 0, 7); g.fillStyle = '#ffe27a'; g.fill();
    const ap = Math.hypot(a[0] - H.pin[0], a[1] - H.pin[1]); tx(`${yd(ad)}`, (am[0] + b[0])/2 + 16, (am[1] + b[1])/2, '#ffe27a', 'left');
    if (ap > 8) tx(`${yd(ap)} to pin`, am[0] + 16, am[1] + 4, '#fff', 'left'); }
  g.fillStyle = '#fff'; g.beginPath(); g.arc(b[0], b[1], 5, 0, 7); g.fill(); g.strokeStyle = '#111'; g.lineWidth = 1.5; g.stroke();
  g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[0], p[1] - 16); g.stroke(); g.fillStyle = '#f2d21b'; g.fillRect(p[0], p[1] - 16, 9, 6);
  /* info box */
  { const lines = [`${S.club.n}${A && A.club === S.club && diff !== 'pro' ? ' · caddie pick' : ''}`, A ? `Carries ${Math.round(A.curCarry*YD)} (wind in)` : `Carries ${Math.round(cr*YD)}`]; if (A && Math.abs(A.aimOff*YD) >= 3) lines.push(`${S.windAim ? 'Aiming' : 'Aim'} ${Math.round(Math.abs(A.aimOff*YD))} ${A.aimOff > 0 ? 'right' : 'left'} for wind`);
    g.fillStyle = 'rgba(0,0,0,.62)'; const bw = 178, bh = 12 + lines.length*17; g.beginPath(); g.roundRect ? g.roundRect(8, 8, bw, bh, 10) : g.rect(8, 8, bw, bh); g.fill(); g.textAlign = 'left'; g.font = '700 13px Barlow, sans-serif';
    lines.forEach((l, i) => { g.fillStyle = i ? 'rgba(255,255,255,.85)' : '#ffe27a'; g.fillText(l, 18, 26 + i*17); }); g.textAlign = 'center'; }
  /* wind arrow */
  const wx = Math.sin(H.wind.dir), wz = Math.cos(H.wind.dir), ww = toM(X.c[0] + wx*10, X.c[1] + wz*10), w0 = toM(X.c[0], X.c[1]); const ang = Math.atan2(ww[1] - w0[1], ww[0] - w0[0]);
  g.save(); g.translate(w - 34, 34); g.fillStyle = '#000a'; g.beginPath(); g.arc(0, 0, 26, 0, 7); g.fill(); g.rotate(ang); g.fillStyle = '#ffe27a'; g.beginPath(); g.moveTo(14, 0); g.lineTo(-8, -8); g.lineTo(-4, 0); g.lineTo(-8, 8); g.closePath(); g.fill(); g.restore();
  g.fillStyle = '#fff'; g.fillText(`${Math.round(H.wind.mph)} mph`, w - 34, 74);
}
/* drag the target around; the caddie re-picks the club as it moves (Easy and Normal) */
let bkDrag = false, bkRaf = 0;
function bkAt(e){ const r = $('bk').getBoundingClientRect(), mx = ((e.clientX - r.left) - BK.w/2)/BK.sc, my = -((e.clientY - r.top) - BK.h/2)/BK.sc, X = BK.X; setAim(X.c[0] + X.rt[0]*mx + X.up[0]*my, X.c[1] + X.rt[1]*mx + X.up[1]*my); if (!bkRaf) bkRaf = requestAnimationFrame(() => { bkRaf = 0; drawBook(); }); }
$('bk').addEventListener('pointerdown', e => { bkDrag = true; $('bk').setPointerCapture && $('bk').setPointerCapture(e.pointerId); bkAt(e); });
$('bk').addEventListener('pointermove', e => { if (bkDrag) bkAt(e); });
for (const ev of ['pointerup', 'pointercancel']) $('bk').addEventListener(ev, () => { bkDrag = false; });
function bkNudge(along, side){ if (!S || !S.aim) return; const B = S.ball, a = S.aim, d = Math.hypot(a[0] - B[0], a[1] - B[2]) || 1, ux = (a[0] - B[0])/d, uz = (a[1] - B[2])/d; setAim(a[0] + ux*along/YD - uz*side/YD, a[1] + uz*along/YD + ux*side/YD); drawBook(); }
$('bkNudge').addEventListener('click', e => { const bt = e.target.closest('button'); if (!bt) return; bkNudge(+bt.dataset.a || 0, +bt.dataset.s || 0); });
$('bBook').onclick = openBook; $('bkClose').onclick = () => $('book').classList.add('hide');

/* ---------- pointer: drag to look, tap to aim ---------- */
const ray = new THREE.Raycaster();
let pd = null;
canvas.addEventListener('pointerdown', e => { ac(); pd = {x:e.clientX, y:e.clientY, yaw:look.yaw, pitch:look.pitch, moved:false, m0:mode}; });
addEventListener('pointermove', e => { if (!pd) return; const dx = e.clientX - pd.x, dy = e.clientY - pd.y; if (Math.hypot(dx, dy) > 8) pd.moved = true; if (pd.moved && mode === 'aim'){ look.yaw = pd.yaw - dx*.004; look.pitch = clamp(pd.pitch + dy*.003, -.5, .5); } });
addEventListener('pointerup', e => { if (!pd) return; const moved = pd.moved, pd0m = pd.m0; pd = null;
  if (mode === 'intro') return endIntro();
  if (mode === 'flight' && shot){ shot.t = Math.max(shot.t, shot.sim.T - .05); return; }
  if (moved || mode !== 'aim' || S.putt || pd0m !== 'aim') return;
  ray.setFromCamera(new THREE.Vector2(e.clientX/W*2 - 1, -(e.clientY/Hh)*2 + 1), cam); const hitT = ray.intersectObject(terrain, false)[0]; if (hitT) setAim(hitT.point.x, hitT.point.z); });
/* keyboard: see the laptop section */
$('pad').addEventListener('pointerdown', swipeDown); $('pad').addEventListener('pointermove', swipeMove); $('pad').addEventListener('pointerup', swipeUp); $('pad').addEventListener('pointercancel', swipeUp);
$('padBack').addEventListener('pointerdown', e => e.stopPropagation()); $('padBack').onclick = leaveAddress;
$('padAuto').addEventListener('pointerdown', e => { e.stopPropagation(); autoStart(true); }); $('padAuto').addEventListener('pointerup', e => { e.stopPropagation(); autoRelease(true); }); $('padAuto').addEventListener('pointercancel', e => { e.stopPropagation(); autoRelease(true); });

/* ======================= overlay labels ======================= */
const ov = $('cv').getContext('2d');
function proj(x, y, z){ const v = V3(x, y, z).project(cam); return v.z < 1 ? [(v.x + 1)/2*W, (1 - v.y)/2*Hh] : null; }
const TRJ = new Map();
function previewArc(){ const c = S.club, sw = curSpec(), key = c.k + sw.k; let tr = TRJ.get(key);
  if (!tr){ tr = flatTraj(speedFor(c, sw), (c.la + (sw.la || 0))*Math.PI/180, shotRpm(c, sw)); TRJ.set(key, tr); }
  const shp = S.shape || SHAPES[0], sa = shp.t ? shapeAim(speedFor(c, sw), (c.la + (sw.la || 0))*Math.PI/180, shotRpm(c, sw), shp.t) : null, rtx = -shotDir()[1], rtz = shotDir()[0];
  const lat = x => { if (!sa) return 0; const xs = sa[2], X = x/(tr[tr.length-1][0] || 1)*xs[xs.length-1][0]; let i = 0; while (i < xs.length - 1 && xs[i][0] < X) i++; return xs[i][1] + Math.tan(sa[0])*xs[i][0]; };
  const B = S.ball, T = shotDir(), lf = lieFactor(S.lie, c, 1e9).c, carry = tr[tr.length-1][0]*lf, ex = B[0] + T[0]*carry, ez = B[2] + T[1]*carry, eh = H.height(ex, ez) - (B[1] - BR);
  ov.save(); ov.lineCap = 'round';
  const pts = []; for (let i=0;i<tr.length;i+=3){ const x = tr[i][0]*lf, u = x/carry, l = lat(tr[i][0])*lf; pts.push(proj(B[0] + T[0]*x + rtx*l, B[1] + tr[i][1]*lf + eh*u, B[2] + T[1]*x + rtz*l)); }
  for (let pass=0;pass<2;pass++){ ov.strokeStyle = pass ? 'rgba(255,255,255,.95)' : 'rgba(0,0,0,.35)'; ov.lineWidth = pass ? 2.5 : 5; ov.setLineDash(pass ? [2, 9] : []); ov.beginPath(); let on = false; for (const p of pts){ if (!p){ on = false; continue; } on ? ov.lineTo(p[0], p[1]) : ov.moveTo(p[0], p[1]); on = true; } if (!pass) ov.globalAlpha = .5; ov.stroke(); ov.globalAlpha = 1; }
  ov.setLineDash([]); const e = proj(ex, H.height(ex, ez) + .05, ez); if (e){ ov.strokeStyle = '#fff'; ov.lineWidth = 2; ov.beginPath(); ov.ellipse(e[0], e[1], 12, 5, 0, 0, 7); ov.stroke(); }
  ov.restore(); }
function overlay(){ ov.setTransform(lastPR, 0, 0, lastPR, 0, 0); ov.clearRect(0, 0, W, Hh); if (!H || !S || (typeof RFD !== 'undefined' && RFD.on)) return;
  if ((mode === 'aim' || mode === 'address') && !S.putt) previewArc();
  if ((mode === 'aim' || mode === 'address') && S.putt) puttRead();
  if (mode === 'flight' && shot && !shot.putt){ const b = ballM.position, q = proj(b.x, b.y, b.z); const t = performance.now()/1000, rr = 14 + Math.sin(t*7)*2;
    if (q && q[0] > 0 && q[0] < W && q[1] > 0 && q[1] < Hh){ /* no ring: the tracer shows the ball */ }
    else if (q){ /* off the screen: a gold arrow at the edge points to it */ const cx = W/2, cy = Hh/2, dx = q[0] - cx, dy = q[1] - cy, s = Math.min((W/2 - 26)/Math.max(1e-3, Math.abs(dx)), (Hh/2 - 70)/Math.max(1e-3, Math.abs(dy))), ex = cx + dx*s, ey = cy + dy*s, a = Math.atan2(dy, dx);
      ov.save(); ov.translate(ex, ey); ov.rotate(a); ov.fillStyle = '#ffe27a'; ov.strokeStyle = 'rgba(0,0,0,.45)'; ov.lineWidth = 3; ov.beginPath(); ov.moveTo(12, 0); ov.lineTo(-8, -9); ov.lineTo(-8, 9); ov.closePath(); ov.stroke(); ov.fill(); ov.restore(); } }
  if (mode === 'address' && SWG.pts.length > 1){ ov.lineWidth = 4; ov.lineCap = 'round'; for (let i=1;i<SWG.pts.length;i++){ const a = SWG.pts[i-1], b = SWG.pts[i]; ov.strokeStyle = b[2] ? 'rgba(255,226,122,.9)' : 'rgba(255,255,255,.6)'; ov.beginPath(); ov.moveTo(a[0], a[1]); ov.lineTo(b[0], b[1]); ov.stroke(); } }
  ov.font = '700 14px Barlow, sans-serif'; ov.textAlign = 'center';
  const tag = (p, txt, col = '#fff') => { if (!p) return; const w2 = ov.measureText(txt).width + 14; ov.fillStyle = '#000b'; ov.beginPath(); ov.roundRect ? ov.roundRect(p[0] - w2/2, p[1] - 30, w2, 22, 11) : ov.rect(p[0] - w2/2, p[1] - 30, w2, 22); ov.fill(); ov.fillStyle = col; ov.fillText(txt, p[0], p[1] - 14); };
  if (mode === 'aim' && !S.putt && S.aim){ const y = H.height(S.aim[0], S.aim[1]); tag(proj(S.aim[0], y + 1, S.aim[1]), `${yd(Math.hypot(S.aim[0] - S.ball[0], S.aim[1] - S.ball[2]))} yds`, '#ffe27a'); }
  if ((mode === 'aim' || mode === 'flight') && !S.putt){ const y = H.height(H.pin[0], H.pin[1]); const p = proj(H.pin[0], y + 2.6, H.pin[1]); if (p && camMode !== 'intro') tag(p, mode === 'flight' ? 'PIN' : `${yd(Math.hypot(H.pin[0] - S.ball[0], H.pin[1] - S.ball[2]))}`); }
  if ((mode === 'aim' || mode === 'address') && S.putt){ const T = shotDir(), rgt = [-T[1], T[0]], off = S.cups*.108, ax = H.pin[0] + rgt[0]*off, az = H.pin[1] + rgt[1]*off; const p = proj(ax, H.height(ax, az) + .02, az);
    if (p){ ov.strokeStyle = '#ffe27a'; ov.lineWidth = 2.5; ov.beginPath(); ov.arc(p[0], p[1], 9, 0, 7); ov.stroke(); ov.beginPath(); ov.moveTo(p[0], p[1] - 22); ov.lineTo(p[0], p[1] - 10); ov.stroke(); } }
}

/* ======================= commentary lines =======================
   w = Walt Archer (play-by-play), j = June Calloway (analyst). Every line is recorded ahead of time with a
   neural voice (tools/make_voices.py reads this block). {y} yards, {f} feet, {n} a number, {o} an ordinal. */
/*TL*/
const TL = {
"w_welcome":["Welcome to the Caddie Invitational. A gorgeous day for it, and a big gallery out here.", "Good afternoon, everyone, and welcome. The galleries are packed today.", "Hello again, everybody. Perfect conditions, and a course that will ask every question today.", "Welcome along. The stands are full, the greens are fast, and we are ready to go."],
"w_wel_t0":["Welcome to another week on the mini-tour. Small purse, big dreams out here.", "Another stop on the mini-tour. Every dollar counts at this level.", "Mini-tour golf this week. No courtesy cars here, just players chasing a dream."],
"w_wel_t1":["Welcome to qualifying school. Careers are on the line today.", "Q-school. The most nervous week in golf. Every shot matters here."],
"w_wel_t2":["Welcome to the Challenger Tour. The best players here are one step from the big time.", "The Challenger Tour this week, and a lot of hungry players looking to move up."],
"w_wel_t3":["Welcome to the Premier Tour. The best players in the world are here this week.", "Premier Tour golf. The biggest names, the biggest crowds, and a strong field this week."],
"w_wel_major":["Welcome to The Championship. This is the one they all want to win.", "The Championship. History on the line, and the pressure is enormous out here."],
"w_first3":["We start on a par three of {y} yards."],
"w_first4":["We start on a par four of {y} yards."],
"w_first5":["We start on a par five of {y} yards."],
"w_hole3":["{o} hole, a par three of {y} yards."],
"w_hole4":["{o} hole, a par four of {y} yards."],
"w_hole5":["{o} hole, a par five of {y} yards."],
"w_wind_h":["The wind is {n} miles an hour, helping."],
"w_wind_i":["The wind is {n} miles an hour, into the player."],
"w_wind_lr":["The wind is {n} miles an hour, left to right."],
"w_wind_rl":["The wind is {n} miles an hour, right to left."],
"w_wind_hlr":["The wind is {n} miles an hour, helping and left to right."],
"w_wind_hrl":["The wind is {n} miles an hour, helping and right to left."],
"w_wind_ilr":["The wind is {n} miles an hour, into and left to right."],
"w_wind_irl":["The wind is {n} miles an hour, into and right to left."],
"w_wind_sw":["The wind is {n} miles an hour, and swirling."],
"w_app_fw":["{y} to the flag from the fairway."],
"w_app_rough":["{y} to the flag from the rough."],
"w_app_deep":["{y} to the flag, from deep rough."],
"w_app_sand":["{y} to the flag from the bunker."],
"w_app_fringe":["{y} to the flag from the fringe."],
"w_putt_eagle":["{f} feet for eagle."],
"w_putt_birdie":["{f} feet for birdie."],
"w_putt_par":["{f} feet for par."],
"w_putt_bogey":["{f} feet for bogey."],
"w_putt_double":["{f} feet for double."],
"w_r_water":["Oh, that is wet.", "Oh no. That finds the water.", "Splash. That is in the hazard.", "That is not going to stay dry. It is in the water."],
"w_r_ob":["That is gone. Out of bounds.", "That is over the line. Out of bounds.", "Oh, that is way left. That is out of bounds."],
"w_r_trees":["Clips the trees!", "Into the trees, and knocked down.", "Catches a branch on the way down.", "That is in the timber."],
"w_r_close":["What a shot! Inside {f} feet!", "Oh, that is beautiful. {f} feet.", "Stiff! {f} feet away!", "Right at it! That settles {f} feet from the hole!", "Oh, you could not draw it up any better. {f} feet."],
"w_r_green":["On the green, {f} feet away.", "Finds the putting surface, {f} feet from the hole.", "Safely on. {f} feet for him.", "On in regulation, {f} feet to go."],
"w_r_fw":["Right down the middle.", "Found the short grass.", "That is in the fairway.", "Splits the fairway.", "Perfect. Right where he was looking.", "A good, solid strike, and it is in the fairway."],
"w_r_leaves":["Leaves {y} in.", "That leaves {y} to the flag.", "He will have {y} for his next."],
"w_r_sand":["Into the sand.", "That finds the bunker.", "Bunker. Not where he wanted to be.", "Plugs into the sand."],
"w_r_rough":["Into the rough.", "Just off the fairway, in the rough.", "Misses the fairway, into the first cut.", "Drifts into the rough."],
"w_r_deep":["Way off line, into the deep stuff.", "Oh, that is in the thick rough.", "That is a long way off line, into the heavy grass."],
"w_r_fringe":["Just on the fringe, {f} feet from the hole.", "On the collar, {f} feet away."],
"w_r_short":["Never gave it a chance.", "Left it short.", "Dies just short of the hole.", "He did not hit that hard enough."],
"w_r_long":["Rolls it by. {f} feet coming back.", "Too firm. {f} feet coming back.", "Races past. That leaves {f} feet back."],
"w_r_lip":["Burns the edge!", "Lips out!", "Horseshoes out! Oh, how did that stay out?", "Catches the lip and spins away!"],
"w_r_missl":["Slides by on the left side.", "Just misses on the left.", "Never took the break. Misses left."],
"w_r_missr":["Slides by on the right side.", "Just misses on the right.", "Over-read it. Misses right."],
"w_h_ace":["In the hole! A hole in one!", "It is in! An ace! Listen to this place!", "Bounce, bounce, and it drops! A hole in one!"],
"w_h_eagle":["It drops! Eagle!", "In it goes! An eagle!", "Eagle! What a moment!"],
"w_h_birdie":["Drains it for birdie!", "In it goes. Birdie!", "Birdie! Right in the heart of the cup.", "He makes it! Another birdie!", "Center cut. Birdie."],
"w_h_par":["That is par.", "Rolls it in for par.", "Par. On to the next.", "Taps in for par.", "A tidy par."],
"w_h_bogey":["Bogey there.", "He drops a shot.", "That is a bogey."],
"w_h_double":["That is a double.", "Double bogey. That hurts."],
"w_h_worse":["A big number there.", "A hole he will want to forget."],
"w_h_pick":["He picks it up. On to the next."],
"w_end_under":["That will do it. He finishes at {n} under."],
"w_end_over":["That will do it. He finishes at {n} over."],
"w_end_even":["That will do it. He finishes at even par."],
"w_pos_lead":["That puts him in the lead!", "He is leading the tournament!", "He moves to the top of the leaderboard!"],
"w_pos_tlead":["He is tied for the lead!", "He has a share of the lead!"],
"w_pos":["That moves him to {o}.", "He is in {o} place.", "He sits {o} on the leaderboard."],
"w_pos_t":["He is tied for {o}."],
"w_fin_win":["He wins! What a week for this team!", "Champion! He has done it!", "He wins it! Player and caddie, a perfect week!"],
"w_fin":["He finishes {o}."],
"w_fin_t":["He finishes tied for {o}."],
"j_first_calm":["Hardly a breath of wind today.", "Calm conditions. Scoring should be good."],
"j_water":["Water is very much in play here.", "There is water to think about on this one.", "Anything short and left gets wet here.", "Plenty of water on this hole. Commit to the number."],
"j_fwbunk":["Fairway bunkers pinch the landing area.", "The bunkers eat up anything a touch off line here."],
"j_nowind":["Not much wind to deal with here.", "Barely any wind. This is all about distance control."],
"j_s_sand":["Has to be clean contact out of the sand.", "Pick it clean. Ball first, then sand.", "A lot of skill needed here. Open the face and trust it."],
"j_s_deep":["Tough lie. Just getting it out is the priority.", "From there, the grass grabs the hosel. Take your medicine.", "He cannot get greedy from this lie."],
"j_s_gen":["Good number for him.", "He has to commit to this one.", "Middle of the green is never a bad play.", "This is a scoring club for him.", "Smooth tempo. That is all he needs here.", "The caddie has given him a clear number. Now trust it."],
"j_p_straight":["This one looks pretty straight.", "Not much break in this one.", "Inside the hole. Firm and straight.", "Dead straight. Just hit your line."],
"j_p_rl":["This one should break right to left.", "It will want to fall to the left.", "Start it a touch right and let it feed in.", "Plays outside the right edge."],
"j_p_lr":["This one wants to move left to right.", "It should feed to the right.", "Aim left edge and let gravity work.", "A little left to right at the end."],
"j_p_up":["And it is uphill.", "Uphill. He can be aggressive with the pace.", "Into the slope. Give it a good rap."],
"j_p_down":["Quick. Downhill.", "Downhill and slick. Just touch it.", "This one will run. Easy does it."],
"j_r_water":["Penalty stroke. He takes his drop and moves on.", "That costs him a shot. The key now is to limit the damage.", "Just a touch short. The wind may have knocked it down."],
"j_r_ob":["Stroke and distance. He has to hit it again.", "That is a costly one. Reload and go again."],
"j_r_trees":["That one got away from him.", "He will have to scramble from here.", "He will be looking for a gap to punch it out."],
"j_r_close":["That is the shot of the day so far.", "Perfect number, perfect club. The caddie earned his pay there.", "Textbook. The trajectory was perfect.", "That is about as good as it gets.", "Great call on the club. That is why you trust your caddie."],
"j_r_green":["Safely on.", "Two-putt territory.", "He will take that.", "Good, solid golf. Green in regulation.", "Middle of the green. No stress."],
"j_r_sand":["Tough spot. He needs to get this one up and down.", "He will want to get this close to save his par.", "Not the worst lie. He can spin this one."],
"j_r_rough":["He will have to be careful with the lie.", "Flyer lie. It could jump on him.", "He can still get to the green from there."],
"j_r_deep":["That is trouble.", "Just get it back in play.", "That is a bogey looking him in the face."],
"j_r_short":["Never up, never in.", "He babied that one.", "He will be firmer with the next one."],
"j_r_lip":["Oh, so close.", "Great putt. It just did not want to go.", "He hit a perfect putt. Sometimes they do not drop."],
"j_h_ace":["Unbelievable! Listen to this crowd!", "You do not see that every day! Incredible!", "They will be talking about that one for years!"],
"j_h_eagle":["What a hole that was.", "That is how you take advantage of a par five.", "Two shots gained in one go. Huge."],
"j_h_birdie":["Great read.", "He saw that line perfectly.", "Perfect pace and perfect line.", "The caddie and the player, right on the same page.", "That is a big momentum boost."],
"j_h_par":["Solid hole.", "Par is a good score here.", "Nothing wrong with a par.", "Good, steady golf."],
"j_h_bogey":["He will want that one back.", "A little sloppy, but he can recover.", "Just one dropped shot. Move on."],
"j_h_worse":["A hole to forget.", "That one stings. Let it go.", "The key now is to not let it snowball."],
"j_end_good":["A terrific round. Great work on the bag today.", "What a round of golf. Every call was spot on.", "That is a round to build a season on."],
"j_end_bad":["Plenty to build on for next time.", "Tough day, but there were positives.", "Not his day, but he will learn from it."],
"j_pos_up":["They are climbing the leaderboard.", "Great stuff from the player and the caddie.", "He is moving in the right direction.", "The leaders will have noticed that."],
"j_pos_down":["That costs them a few spots.", "He drifts back a little.", "He will need a birdie or two to get back in it."],
"w_hio_wel":["Welcome to today's hole-in-one challenge. {y} yards, five balls, and the closest one counts.", "It's the daily ace challenge. One par three, {y} yards, five swings to get it close.", "Five balls, one flag, {y} yards. Let's see who gets closest today."],
"w_hio_close":["Oh, that is close! {f} feet!", "What a shot! That's {f} feet from the cup!", "Stiff! {f} feet away, that will take some beating!"],
"w_hio_good":["Nicely struck. That's {f} feet.", "On the green, {f} feet from the hole.", "A solid one, {f} feet away."],
"w_hio_far":["That one won't trouble the leaders.", "Not his best. Plenty of balls left.", "He'll want that one back."],
"w_hio_wet":["Oh no, that's wet.", "That one's in the drink.", "Gone. That ball won't count."],
"w_hio_last":["Last ball. Make it count.", "Here's the final ball of the day.", "One more swing. This is it."],
"w_hio_ace":["It's in! A hole in one!", "Gone in! An ace! Unbelievable!", "In the hole! What a swing!"],
"j_hio_ace":["You don't luck into that one. Perfect read, perfect swing.", "That's the shot of the day. Pure from start to finish.", "Pick the right club, flush it, and that's what happens."],
"j_hio_lip":["Caught the lip! That was so close!", "It hit the cup and spun out! Agony!", "Oh, the lip. It needed a purer swing to stay in."],
"j_hio_best":["That's his best of the day.", "A new best. The one to beat now."]
};
/*/TL*/
const ORD = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth'];
const ordS = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
/* a line: template -> recorded pieces + caption */
const TL_LAST = {};
function lineOf(key, vals = {}){ const vs = TL[key]; if (!vs) return null; let ix = Math.floor(Math.random()*vs.length); if (vs.length > 1 && ix === TL_LAST[key]) ix = (ix + 1 + Math.floor(Math.random()*(vs.length - 1))) % vs.length; TL_LAST[key] = ix; const t = vs[ix], keys = [];
  let cap = t.replace(/\{([yfno])\}/g, (_, c) => { const v = Math.round(vals[c]); return c === 'o' ? (t.startsWith('{o}') ? ORD[v] ? ORD[v][0].toUpperCase() + ORD[v].slice(1) : ordS(v) : ordS(v)) : String(v); });
  for (const p of t.split(/(\{[yfno]\})/)){ if (!p) continue; const m = p.match(/^\{([yfno])\}$/);
    if (m){ const c = m[1], v = Math.max(1, Math.round(vals[c])); keys.push(c === 'o' ? 'o:' + Math.min(v, 99) : c === 'y' && v >= 100 ? 'g:' + Math.min(v, 699) : 'n:' + Math.min(v, 100)); }
    else { const s = p.trim(); if (s && /[a-z]/i.test(s)) keys.push(s); } }
  return {who:key[0] === 'w' ? 0 : 1, cap, keys}; }
/* recorded voice packs: voice/w.bin and voice/j.bin hold every piece as its own small mp3, voice/*.json says where */
const VP = {w:null, j:null, cur:null, loading:null};
function loadVoices(){ if (VP.loading) return VP.loading; VP.loading = Promise.all(['w', 'j'].map(async s => { try { const [idx, bin] = await Promise.all([fetch(`voice/${s}.json`).then(r => r.json()), fetch(`voice/${s}.bin`).then(r => r.arrayBuffer())]); VP[s] = {idx, bin, cache:new Map()}; } catch(e){ VP[s] = null; } })); return VP.loading; }
function vclip(s, key){ const P = VP[s], a = ac(); if (!P || !a) return Promise.resolve(null); const e = P.idx[key]; if (!e) return Promise.resolve(null);
  if (P.cache.has(key)) return P.cache.get(key); const pr = new Promise(res => { try { a.decodeAudioData(P.bin.slice(e[0], e[0] + e[1]), b => res(b), () => res(null)); } catch(err){ res(null); } }); P.cache.set(key, pr); return pr; }
async function speakLine(L){ const a = ac(); if (!a) return 0; const s = L.who ? 'j' : 'w'; if (!VP[s]) return 0; const bufs = await Promise.all(L.keys.map(k => vclip(s, k))); if (!bufs.length || bufs.some(b => !b)) return 0;
  const g = a.createGain(); g.gain.value = 1.25; g.connect(a.destination); let t = a.currentTime + .04; for (const b of bufs){ const src = a.createBufferSource(); src.buffer = b; src.connect(g); src.start(t); t += b.duration + .03; }
  VP.cur = g; return t - a.currentTime; }
function voiceStop(){ if (VP.cur){ try { VP.cur.disconnect(); } catch(e){} VP.cur = null; } }

/* ======================= crowd sound ======================= */
function swell(dur, f0, q, vol, attack, type = 'bandpass', f1){ const a = ac(); if (!a || muted) return; const n = Math.floor(a.sampleRate*dur), b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0), at = attack*a.sampleRate;
  let l = 0; for (let i=0;i<n;i++){ l = l*.6 + (Math.random()*2 - 1)*.4; const env = i < at ? i/at : Math.pow(1 - (i - at)/(n - at), 1.6); d[i] = l*env*(1 + .25*Math.sin(i/a.sampleRate*Math.PI*2*(3 + Math.random()*.2))); }
  const s = a.createBufferSource(); s.buffer = b; const f = a.createBiquadFilter(); f.type = type; f.frequency.value = f0; if (f1) f.frequency.linearRampToValueAtTime(f1, a.currentTime + dur); f.Q.value = q; const g = a.createGain(); g.gain.value = vol; s.connect(f); f.connect(g); g.connect(a.destination); s.start(); }
SND.clap = (k = 1) => { const n = Math.round(30 + 60*k); for (let i=0;i<n;i++) setTimeout(() => noise(.025, 1600 + Math.random()*2000, 1, .06 + .08*k*Math.random()), Math.random()*(1600 + 1200*k)); };
SND.roar = (k = 1) => { swell(2.6, 650, .5, .55*k, .25); swell(2.2, 1400, .8, .25*k, .2); };
SND.groan = (k = 1) => { swell(1.5, 520, 1.4, .4*k, .35, 'bandpass', 320); };

/* ======================= the booth: two-person TV commentary =======================
   two made-up commentators, recorded ahead of time with a neural voice (see g4a / tools/make_voices.py). Captions always show. */
const BOOTH = ['Walt Archer', 'June Calloway'];
let talkMode = store.get('talk', 'voice'); if (!['voice', 'captions', 'off'].includes(talkMode)) talkMode = 'voice';
const TQ = []; let talkGen = 0, talkBusy = false, talkHide = null;
/* the voices are not needed to show the menu or the first tee: fetch them once the game is up, so slow Wi-Fi gets the game first */
{ const go = () => window.__booted ? loadVoices() : setTimeout(go, 250); go(); }
function say(key, vals, now){ if (talkMode === 'off') return; const L = lineOf(key, vals || {}); if (!L) return;
  if (now){ TQ.length = 0; voiceStop(); talkBusy = false; talkGen++; } TQ.push(L); if (TQ.length > 4) TQ.splice(0, TQ.length - 4); pump(); }
function convo(lines, now){ let first = true; for (const l of lines){ if (!l) continue; say(l[0], l[1], now && first); first = false; } }
async function pump(){ if (talkBusy || !TQ.length) return; const L = TQ.shift(), el = $('booth'), gen = ++talkGen; talkBusy = true;
  el.innerHTML = `<b>${BOOTH[L.who]}</b><span>${L.cap}</span>`; el.classList.add('on'); clearTimeout(talkHide);
  let dur = 0; if (talkMode === 'voice' && !muted){ try { dur = await speakLine(L); } catch(e){ dur = 0; } }
  if (gen !== talkGen) return;
  setTimeout(() => { if (gen !== talkGen) return; talkBusy = false; talkHide = setTimeout(() => el.classList.remove('on'), 900); setTimeout(pump, 250); }, dur ? dur*1000 + 380 : 1500 + L.cap.length*50); }
function talkStop(){ TQ.length = 0; talkGen++; voiceStop(); talkBusy = false; $('booth').classList.remove('on'); }
const pickL = a => a[Math.floor(Math.random()*a.length)];
const fti = m => Math.max(1, Math.round(ft(m)));
function windKey(){ const W = windTxt(H.wind, H.gd); if (W.rel === 'Calm') return null; const r = W.rel.toLowerCase(), a = r.startsWith('helping') ? 'h' : r.startsWith('into') ? 'i' : '', c = r.includes('left to right') ? 'lr' : r.includes('right to left') ? 'rl' : '';
  return a + c ? 'w_wind_' + a + c : 'w_wind_sw'; }
const TALK = {
  hole(){ const first = ROUND.hole === 0, wk = windKey(), mph = Math.round(H.wind.mph), feat = H.water.length ? 'j_water' : H.bunk.filter(b => !b.gs).length >= 2 ? 'j_fwbunk' : null;
    if (first){ const C = ROUND.career, wel = C ? (C.major ? 'w_wel_major' : 'w_wel_t' + C.tier) : 'w_welcome';
      convo([[wel], ['w_first' + H.par, {y:H.yards}], wk ? [wk, {n:mph}] : ['j_first_calm'], feat && [feat]], true); return; }
    convo([['w_hole' + H.par, {o:H.num, y:H.yards}], feat && Math.random() < .6 ? [feat] : wk ? [wk, {n:mph}] : ['j_nowind']]); },
  setup(){ if (S.tee || Math.random() < .35) return; const B = S.ball, dp = Math.hypot(H.pin[0] - B[0], H.pin[1] - B[2]), d = S.strokes + 1 - H.par;
    if (S.putt){ if (ft(dp) < 3) return; const T = shotDir(), g = H.grad(B[0], B[2]), cross = g[0]*(-T[1]) + g[1]*T[0], along = g[0]*T[0] + g[1]*T[1];
      const contest = ROUND && ROUND.lg && typeof RIVALS !== 'undefined' && RIVALS[ROUND.lg.ri] && RIVALS[ROUND.lg.ri].kind === 'putt'; /* a putting contest has no score to putt for */
      convo([contest ? null : ['w_putt_' + ['eagle', 'eagle', 'birdie', 'par', 'bogey', 'double'][clamp(d + 3, 0, 5)], {f:fti(dp)}], [Math.abs(cross) < .006 ? 'j_p_straight' : cross > 0 ? 'j_p_rl' : 'j_p_lr'], Math.abs(along) > .012 ? [along > 0 ? 'j_p_up' : 'j_p_down'] : null]); return; }
    const lie = S.lie, k = lie === 1 ? 'fw' : lie === 3 ? 'sand' : lie === 7 ? 'deep' : lie === 6 ? 'fringe' : 'rough';
    convo([['w_app_' + k, {y:yd(dp)}], lie === 3 ? ['j_s_sand'] : lie === 7 ? ['j_s_deep'] : Math.random() < .5 ? ['j_s_gen'] : null]); },
  result(kind, dp, extra){ const f = {f:fti(dp)}, ch = p => Math.random() < p;
    const L = {water:[['w_r_water'], ['j_r_water']], ob:[['w_r_ob'], ['j_r_ob']], trees:[['w_r_trees'], ['j_r_trees']],
      close:[['w_r_close', f], ['j_r_close']], green:[['w_r_green', f], ch(.5) && ['j_r_green']], fairway:[['w_r_fw'], extra === 'tee' && ch(.5) && ['w_r_leaves', {y:yd(dp)}]],
      bunker:[['w_r_sand'], ['j_r_sand']], rough:[['w_r_rough'], ch(.5) && ['j_r_rough']], deep:[['w_r_deep'], ['j_r_deep']], fringe:[['w_r_fringe', f]],
      short:[['w_r_short'], ['j_r_short']], long:[['w_r_long', f]], lip:[['w_r_lip'], ['j_r_lip']], miss:[[extra === 'right' ? 'w_r_missr' : 'w_r_missl']]}[kind];
    if (L) convo(L, true); },
  holed(d, strokes, pick){ if (pick) return convo([['w_h_pick']], true);
    const L = strokes === 1 ? [['w_h_ace'], ['j_h_ace']] : d <= -2 ? [['w_h_eagle'], ['j_h_eagle']] : d === -1 ? [['w_h_birdie'], ['j_h_birdie']] : d === 0 ? [['w_h_par'], Math.random() < .4 && ['j_h_par']] : d === 1 ? [['w_h_bogey'], ['j_h_bogey']] : d === 2 ? [['w_h_double'], ['j_h_worse']] : [['w_h_worse'], ['j_h_worse']];
    convo(L, true); },
  pos(p, tied, prev){ if (p == null) return; const L = p === 1 ? [[tied ? 'w_pos_tlead' : 'w_pos_lead']] : [[tied ? 'w_pos_t' : 'w_pos', {o:p}]];
    if (prev && p < prev - 2) L.push(['j_pos_up']); else if (prev && p > prev + 2) L.push(['j_pos_down']); convo(L); },
  end(t){ convo([[t < 0 ? 'w_end_under' : t > 0 ? 'w_end_over' : 'w_end_even', {n:Math.abs(t)}], [t < 0 ? 'j_end_good' : 'j_end_bad']], true); },
  fin(p, tied){ convo([p === 1 && !tied ? ['w_fin_win'] : [tied ? 'w_fin_t' : 'w_fin', {o:p}]], true); },
};

/* ======================= career: from the mini-tour to the Premier Tour =======================
   You are the caddie. Your player's results earn money (you take the caddie's cut), his trust in you, and your
   reputation. Finish high on a tour's money list to move up; build a reputation and better players ask you to carry their bag. */
const TIERS = [
  {n:'Gulf Coast Mini-Tour', s:'Mini-Tour', events:5, rounds:3, cutAfter:2, cutTop:20, field:40, purse:60000, sk:52, fee:400, wind:.8, len:.95, adv:3, how:'Top 3 on the money list go to Q-School.'},
  {n:'Tour Qualifying School', s:'Q-School', events:1, rounds:4, cutAfter:2, cutTop:36, field:60, purse:150000, sk:62, fee:800, wind:1, len:1, adv:10, how:'One event. Top 10 earn a Challenger Tour card.'},
  {n:'Challenger Tour', s:'Challenger Tour', events:6, rounds:4, cutAfter:2, cutTop:30, field:60, purse:800000, sk:67, fee:1200, wind:1, len:1, adv:5, how:'Top 5 on the money list earn a Premier Tour card.'},
  {n:'Premier Tour', s:'Premier Tour', events:8, rounds:4, cutAfter:2, cutTop:50, field:70, purse:9000000, sk:76, fee:2500, wind:1.12, len:1.04, adv:0, how:'The big show. The season ends at The Championship.'},
];
const EVN = [['Bayou Classic', 'Pine Hollow Open', 'Sandhill Shootout', 'Live Oak Invitational', 'Harbor Links Pro-Am', 'Red Clay Classic', 'Magnolia Open'], ['Q-School Final Stage'],
  ['Desert Springs Classic', 'Lakeside Championship', 'Mountain View Open', 'River Bend Invitational', 'Coastal Pines Classic', 'Prairie Wind Open', 'Cedar Ridge Championship'],
  ['Golden Coast Open', 'Northern Lights Classic', 'Heritage Invitational', 'Palmetto Championship', 'Lone Star Open', 'Emerald Bay Classic', 'Highlands Invitational', 'The Championship']];
const FN = ['Danny', 'Marcus', 'Jake', 'Luis', 'Tommy', 'Ryan', 'Cole', 'Andre', 'Kenji', 'Sam', 'Wes', 'Diego', 'Nate', 'Owen', 'Rafa', 'Brett', 'Theo', 'Isaac', 'Malik', 'Grant', 'Felix', 'Hugo', 'Jonah', 'Pete', 'Ravi', 'Sean', 'Tyler', 'Viktor', 'Will', 'Zach', 'Carlos', 'Emil', 'Finn', 'Gabe', 'Ike', 'Lars', 'Mateo', 'Noah', 'Oscar', 'Quinn'];
const LN = ['Ruiz', 'Hale', 'Moreno', 'Okafor', 'Lindqvist', 'Brandt', 'Castillo', 'Whitaker', 'Nakamura', 'Doyle', 'Petrov', 'Sullivan', 'Achebe', 'Fontaine', 'Reyes', 'Holt', 'Kowalski', 'Ashford', 'Mendez', 'Park', 'Larsen', 'Duarte', 'Keane', 'Novak', 'Osei', 'Barrett', 'Thorne', 'Valdez', 'Ellison', 'Kirby', 'Sato', 'Marsh', 'Fischer', 'Ibarra', 'Quinlan', 'Rhodes', 'Strand', 'Torres', 'Underwood', 'Vance'];
const PAY = (() => { const a = [18, 10.9, 6.8, 4.8, 4, 3.6, 3.35, 3.1, 2.9, 2.7, 2.5, 2.3, 2.1, 1.9, 1.8, 1.7, 1.6, 1.5, 1.4, 1.3, 1.2, 1.12, 1.04, .96, .88, .8, .77, .74, .71, .68]; for (let i=30;i<70;i++) a.push(Math.max(.2, .66 - (i - 30)*.012)); return a; })();
const money = v => '$' + Math.round(v).toLocaleString('en-US');
/* ---- personality and mood ----
   Every player has a personality; your player also has a mood (-1 rattled .. 0 calm .. +1 on fire). Mood moves with his
   shots and holes, the way his personality says, and changes his shots: confident means tighter, upset means wilder.
   up/dn: how far good/bad golf moves him · back: how fast he settles each hole · eff: how much mood changes his shots
   press: how much the lead and the final holes get to him · var: how streaky he is (the field) · trust: how much your calls matter */
const PERS = {
  steady:{n:'Steady', d:'Even-keeled. Good holes and bad holes barely move him.', up:.6, dn:.5, back:.35, eff:.7, press:.7, var:.85},
  fiery:{n:'Fiery', d:'Plays on emotion. Hot streaks run hot, and when he is angry he swings harder and sprays it.', up:1.3, dn:1.6, back:.15, eff:1.3, press:1, var:1.2, hot:1},
  nervy:{n:'Nervy', d:'Talented, but tightens up near the lead and down the stretch.', up:.9, dn:1.1, back:.25, eff:1, press:1.9, var:1, nervy:1},
  grinder:{n:'Grinder', d:'Never gives up. Shakes off a bad hole fast.', up:.8, dn:.9, back:.5, eff:.9, press:.8, var:.9},
  showman:{n:'Showman', d:'Feeds off the crowd. Birdies and big shots light him up.', up:1.6, dn:1, back:.2, eff:1.1, press:.6, var:1.15},
  thinker:{n:'Thinker', d:'Lives by the plan. Your good calls calm him, bad ones rattle him.', up:.8, dn:1.1, back:.3, eff:1, press:1, var:.95, trust:1.6}};
const PERS_KEYS = Object.keys(PERS);
const persOf = name => PERS_KEYS[hashS('pers' + name) % PERS_KEYS.length];
const persP = () => PERS[(CAR && CAR.player.pers) || 'steady'];
const moodLbl = m => m >= .55 ? 'On fire' : m >= .2 ? 'Confident' : m > -.2 ? 'Calm' : m > -.55 ? 'Frustrated' : 'Rattled';
const moodCol = m => m >= .2 ? '#5fd38a' : m > -.2 ? '#e8e3c8' : m > -.55 ? '#f0a54a' : '#ef5a4f';
/* old saves: give the player a personality and a calm mood */
function carMigrate(){ if (!CAR) return; const P = CAR.player; if (!P.pers) P.pers = persOf(P.name); if (P.mood == null) P.mood = 0; for (const o of CAR.offers || []) if (!o.pers) o.pers = persOf(o.name); }
function moodShift(x, trusty){ const C = ROUND?.career; if (!C) return; const P = persP(), t = clamp(C.trust, 0, 100)/100;
  let d = x >= 0 ? x*P.up : x*P.dn*lerp(1.25, .7, t); if (trusty && P.trust) d *= P.trust; C.mood = clamp((C.mood || 0) + d, -1, 1); moodUI(); }
/* pressure: the final round, near the top, and the last few holes */
function carPressure(){ const C = ROUND?.career; if (!C) return 0; if (ROUND.po) return 1; const last = C.rnd == null || C.rnd === (C.rounds || 1) - 1; if (!last) return 0;
  const pos = C.lastPos || 99, late = ROUND.hole >= ROUND.pars.length - 4; return pos <= 3 ? (late ? 1 : .6) : pos <= 8 ? (late ? .6 : .3) : 0; }
/* what his mood does to the shot: a spread multiplier and a power multiplier */
function carMoodK(){ const C = ROUND?.career; if (!C) return 1; const P = persP(), m = C.mood || 0;
  return (1 + (m < 0 ? -m*.55 : -m*.22)*P.eff)*(1 + carPressure()*.14*P.press); }
function carMoodP(){ const C = ROUND?.career; if (!C) return 1; const P = persP(), m = C.mood || 0; return 1 + (P.hot && m < -.2 ? -m*.035 : 0) + (m > .3 ? m*.008 : 0); }
/* the caddie's word: once a hole, talk him down (or fire him up) */
function moodTalk(){ const C = ROUND?.career; if (!C || C.talked === ROUND.hole) return; C.talked = ROUND.hole; const P = persP(), m = C.mood || 0, t = clamp(C.trust, 0, 100)/100;
  const k = (.25 + t*.45)*(P.trust ? 1.2 : 1); C.mood = m < 0 ? m*(1 - k) : clamp(m + .06*k, -1, 1);
  C.talkMsg = m < -.2 ? (t > .5 ? 'He takes a breath. Back to the plan.' : 'He nods, but he is still hot.') : m > .3 ? 'Keep doing what you are doing.' : 'He is in a good place.'; moodUI(); }
function moodUI(){ const el = $('moodRow'); if (!el) return; const C = ROUND?.career; if (!C || !CAR){ el.classList.add('hide'); return; } const P = persP(), m = C.mood || 0, pr = carPressure();
  el.classList.remove('hide'); el.innerHTML = `<i style="background:${moodCol(m)}"></i><span><b>${moodLbl(m)}</b> · ${P.n}${pr >= .6 ? ' · <em>feeling the pressure</em>' : ''}${C.talkMsg && C.talked === ROUND.hole ? ` · ${C.talkMsg}` : ''}</span>`
    + `<button id="moodTalk" type="button" ${C.talked === ROUND.hole ? 'disabled' : ''}>Talk to him</button>`;
  $('moodTalk').onclick = moodTalk; }
let CAR = store.get('career', null); carMigrate();
function carSave(){ store.set('career', CAR); }
function nameGen(r){ return FN[Math.floor(r()*FN.length)] + ' ' + LN[Math.floor(r()*LN.length)]; }
function tourField(tier, season, seed){ const T = TIERS[tier], r = rngF(hashS('field' + seed + tier + season)), used = new Set(), F = [];
  while (F.length < T.field - 1){ const n = nameGen(r); if (used.has(n) || n === CAR?.player.name) continue; used.add(n); F.push({n, sk:clamp(T.sk + gauss(r)*5.5, 35, 94)}); } return F; }
function carNew(){ const seed = (Math.random()*4294967295) >>> 0, r = rngF(seed);
  CAR = {v:1, seed, season:1, tier:0, ev:0, bank:0, rep:5, wins:0, player:{name:'', sk:54, trust:55, mood:0}, list:{}, hist:[], offers:[], field:null, msg:'Your first bag: a young pro grinding on the mini-tour. Keep him out of trouble and get him paid.'};
  CAR.player.name = nameGen(r); CAR.player.pers = persOf(CAR.player.name); carSeason(); carSave(); }
function carSeason(){ CAR.ev = 0; CAR.list = {}; CAR.field = tourField(CAR.tier, CAR.season, CAR.seed); for (const f of CAR.field) CAR.list[f.n] = 0; CAR.list[CAR.player.name] = 0;
  const r = rngF(hashS('ev' + CAR.seed + CAR.season + CAR.tier)), names = [...EVN[CAR.tier]];
  if (CAR.tier === 3){ const maj = names.pop(); for (let i=names.length-1;i>0;i--){ const j = Math.floor(r()*(i + 1)); [names[i], names[j]] = [names[j], names[i]]; } names.push(maj); }
  else for (let i=names.length-1;i>0;i--){ const j = Math.floor(r()*(i + 1)); [names[i], names[j]] = [names[j], names[i]]; }
  CAR.events = names.slice(0, TIERS[CAR.tier].events); }
const carEvent = () => ({name:CAR.events[CAR.ev], major:CAR.tier === 3 && CAR.ev === TIERS[3].events - 1, purse:TIERS[CAR.tier].purse*(CAR.tier === 3 && CAR.ev === TIERS[3].events - 1 ? 2.2 : 1)});
/* the field's scores for this event, decided by the event seed and each player's skill */
function carFieldScores(holes, seed){ const r = rngF(seed ^ 0x9e3779b9), k = holes/18, diff = TIERS[CAR.tier].wind*.6 + TIERS[CAR.tier].len*2 - 2.6;
  return CAR.field.map(f => ({n:f.n, sk:f.sk, s:Math.round(((66.5 - f.sk)*.12 + diff)*k + gauss(r)*2.7*Math.sqrt(k)*PERS[persOf(f.n)].var)})); }
function carStanding(you, fs){ const all = [...fs.map(f => f.s), you].sort((a, b) => a - b), p = all.indexOf(you) + 1, n = all.filter(x => x === you).length; return {p, tied:n > 1}; }
/* live position during the round: the field's scores pro-rated to the holes played */
function carLive(){ const C = ROUND?.career; if (!C) return null; const n = ROUND.scores.filter(s => s != null).length, N = ROUND.pars.length; if (!n) return null;
  let you = 0; ROUND.scores.forEach((s, i) => { if (s != null) you += s - ROUND.pars[i]; });
  const part = C.fs.map(f => ({s:(f.t0 || 0) + Math.round(f.s*n/N + (f.jit || 0)*(1 - n/N))})); return carStanding((C.you0 || 0) + you, part); }
const posTxt = st => st ? (st.tied ? 'T' : '') + st.p : '';
/* trust moves with every shot you call */
function carShot(kind){ const C = ROUND?.career; if (!C) return; const dt = {close:2, green:1, fairway:.6, fringe:.3, water:-3, ob:-3, trees:-1.5, bunker:-1, deep:-1.2, rough:-.4, lip:0, short:-.3}[kind] || 0; C.trust += dt;
  moodShift({close:.22, green:.08, fairway:.05, fringe:0, water:-.35, ob:-.4, trees:-.15, bunker:-.1, deep:-.15, rough:-.04, lip:-.08, short:-.05}[kind] || 0, true); }
function carHole(d){ const C = ROUND?.career; if (!C) return; C.trust += d <= -2 ? 3 : d === -1 ? 1.5 : d === 0 ? .3 : d === 1 ? -.6 : -1.5;
  moodShift(d <= -2 ? .35 : d === -1 ? .18 : d === 0 ? .02 : d === 1 ? -.15 : -.3); C.mood *= 1 - persP().back*.5;
  const st = carLive(); if (st){ const prev = C.lastPos; C.lastPos = st.p; if (!prev || st.p !== prev || Math.random() < .35) TALK.pos(st.p, st.tied, prev); } }
/* ---- multi-round events: CAR.evt keeps the event between rounds (totals, the cut, the course), saved with the career ---- */
const evKey = () => CAR.season + '/' + CAR.tier + '/' + CAR.ev;
const evRounds = () => TIERS[CAR.tier].rounds || 1;
function carEvtNew(){ const T = TIERS[CAR.tier], E = carEvent(), seed = hashS('car' + CAR.seed + '/' + CAR.season + '/' + CAR.tier + '/' + CAR.ev), tot = {};
  for (const f of CAR.field) tot[f.n] = 0;
  CAR.evt = {key:evKey(), name:E.name, rounds:T.rounds || 1, cutAfter:T.cutAfter || 0, cutTop:T.cutTop || 999, rnd:0, holes:nHoles, seed, tot, you:0, yr:[], made:null, cut:null, out:[], trust:CAR.player.trust, trust0:CAR.player.trust, mood:CAR.player.mood || 0,
    course:E.major ? 'magnolia' : COURSE_KEYS[(CAR.ev*3 + CAR.tier + CAR.season) % COURSE_KEYS.length]};
  return CAR.evt; }
/* one round's scores for the field still playing */
function carRoundField(V, k){ const seed = k ? hashS(V.seed + '/r' + k) : V.seed, all = carFieldScores(V.holes, seed), r = rngF(seed);
  return all.filter(f => !V.out.includes(f.n)).map(f => ({...f, jit:gauss(r)*1.2, t0:V.tot[f.n] || 0, s:f.s + (k === V.rounds - 1 && k > 0 && PERS[persOf(f.n)].nervy ? Math.round(r()*1.8*V.holes/18) : 0)})); }
function carStartEvent(){ const T = TIERS[CAR.tier], E = carEvent(); let V = CAR.evt; if (!V || V.key !== evKey()) V = carEvtNew();
  const k = V.rnd, seed = k ? hashS(V.seed + '/r' + k) : V.seed, r = rngF(seed); r();
  const fs = carRoundField(V, k);
  ROUND = {daily:false, seed, pars:roundPars(r, V.holes), scores:[], hole:0, date:today(), windBase:(4 + r()*10)*T.wind, windDir:r()*Math.PI*2, good:0, lenMul:T.len*(E.major ? 1.03 : 1),
    kS:lerp(1.65, .7, CAR.player.sk/100), career:{tier:CAR.tier, major:E.major, name:E.name, key:V.key, rnd:k, rounds:V.rounds, you0:V.you, fs, trust:V.trust, trust0:V.trust0, lastPos:null, mood:(V.mood || 0)*(k ? .6 : 1)}};
  useCourse(ROUND, V.course); carSave();
  $('career').classList.add('hide'); $('menu').classList.add('hide'); startHole(0); }
/* standings by total: made-cut players first, missed-cut after */
function carBoard(V, youTot, PR){ const rank = b => !PR ? 0 : b.n === PR.winner ? -2 : PR.inPO.includes(b.n) ? -1 : 0;
  const B = [...CAR.field.map(f => ({n:f.n, s:V.tot[f.n] || 0, mc:V.out.includes(f.n)})), {n:CAR.player.name, s:youTot, me:1, mc:V.made === false}];
  B.sort((a, b) => (a.mc - b.mc) || a.s - b.s || rank(a) - rank(b) || (b.me ? 1 : 0) - (a.me ? 1 : 0)); return {B, rank}; }
/* the cut after round cutAfter: top cutTop and ties play on */
function carCut(V){ const B = [...CAR.field.filter(f => !V.out.includes(f.n)).map(f => ({n:f.n, s:V.tot[f.n]})), {n:CAR.player.name, s:V.you, me:1}].sort((a, b) => a.s - b.s);
  const line = B[Math.min(V.cutTop, B.length) - 1].s; V.cut = line; V.made = V.you <= line; for (const b of B) if (!b.me && b.s > line) V.out.push(b.n); }
/* a round is over: add it to the event, then the next round, the cut, or the finish */
function carRoundDone(){ const C = ROUND.career; let you = 0; ROUND.scores.forEach((s, i) => you += s - ROUND.pars[i]);
  if (C.rnd == null) return carFinishLegacy();
  const V = CAR.evt;
  if (!C.applied){ C.applied = 1; for (const f of C.fs) V.tot[f.n] = (V.tot[f.n] || 0) + f.s; V.you += you; V.yr.push(you); V.rnd = C.rnd + 1; V.trust = C.trust; V.mood = C.mood || 0;
    if (V.cutAfter && V.rnd === V.cutAfter && V.made == null) carCut(V);
    if (V.made === false){ /* the rest of the field plays on without you */ while (V.rnd < V.rounds){ for (const f of carRoundField(V, V.rnd)) V.tot[f.n] += f.s; V.rnd++; } }
    carSave(); }
  if (V.made !== false && V.rnd < V.rounds) return carInterim(you);
  if (V.made !== false && !C.poRes){ const live = CAR.field.filter(f => !V.out.includes(f.n)), low = Math.min(...live.map(f => V.tot[f.n]));
    if (V.you === low){ C.fs = C.fs.map(f => ({...f, s:V.tot[f.n]})); return poStart(live.filter(f => V.tot[f.n] === low).map(f => f.n)); } }
  carFinish(V); }
/* between rounds: where he stands, the cut line, and on to the next round */
function carInterim(you){ const V = CAR.evt, T = TIERS[CAR.tier], {B} = carBoard(V, V.you), me = B.find(b => b.me), pos = B.filter(b => !b.mc && b.s < me.s).length + 1, tied = B.filter(b => !b.mc && b.s === me.s).length > 1;
  const sc = v => v === 0 ? 'E' : v > 0 ? '+' + v : String(v), cutNow = V.cutAfter && V.rnd === V.cutAfter;
  const rows = B.filter(b => !b.mc).slice(0, 10); if (pos > 10) rows.push({gap:1}, me);
  $('crT').textContent = cutNow ? 'Made the cut!' : `After round ${V.rnd}`;
  $('crS').textContent = `${V.name} · Round ${V.rnd} of ${V.rounds} · ${sc(you)} today, ${sc(V.you)} total`;
  $('crBoard').innerHTML = '<tr><th>Pos</th><th style="text-align:left">Player</th><th>Total</th><th>Thru</th></tr>' + rows.map(b => b.gap ? '<tr><td colspan="4">···</td></tr>' : `<tr class="${b.me ? 'me' : ''}"><td>${B.filter(x => !x.mc && x.s === b.s).length > 1 ? 'T' : ''}${B.filter(x => !x.mc && x.s < b.s).length + 1}</td><td style="text-align:left">${b.n}</td><td>${sc(b.s)}</td><td>R${V.rnd}</td></tr>`).join('');
  const cutTxt = V.cut != null ? `Cut fell at ${sc(V.cut)} · ${V.out.length} players went home` : V.cutAfter ? `Cut after round ${V.cutAfter}: top ${V.cutTop} and ties` : 'No cut';
  $('crPay').innerHTML = `<div><small>Position</small><b>${tied ? 'T' : ''}${pos}</b><em>of ${B.filter(b => !b.mc).length}</em></div><div><small>Trust</small><b>${Math.round(clamp(V.trust, 0, 100))}</b><em>this week so far</em></div><div><small>The cut</small><b>${V.cut != null ? sc(V.cut) : '–'}</b><em>${cutTxt}</em></div>`;
  $('crNext').textContent = `Next: round ${V.rnd + 1} of ${V.rounds}. Saved: you can stop here and come back.`;
  hideCard(); $('hud').classList.add('hide'); aimVis(false); mode = 'over'; camMode = 'menu'; $('cres').classList.remove('hide'); }
/* an event started before events had rounds (an old saved round): it ends after this round, as it used to */
function carFinishLegacy(){ const C = ROUND.career; let you = 0; ROUND.scores.forEach((s, i) => you += s - ROUND.pars[i]);
  if (!C.poRes){ const low = Math.min(...C.fs.map(f => f.s)); if (you === low) return poStart(C.fs.filter(f => f.s === low).map(f => f.n)); }
  const tot = {}; for (const f of CAR.field) tot[f.n] = 0; for (const f of C.fs) tot[f.n] = f.s;
  CAR.evt = {key:evKey(), name:C.name, rounds:1, rnd:1, tot, you, yr:[you], made:true, cut:null, out:[], trust:C.trust, trust0:C.trust0};
  carFinish(CAR.evt); }
/* end of an event: leaderboard, pay, trust, reputation, money list, offers, promotion */
function carFinish(V){ const C = ROUND.career, T = TIERS[CAR.tier], E = carEvent(), you = V.you, mc = V.made === false;
  let PR = C.poRes;
  /* a tie for the lead among the others is settled in a playoff of their own: there is always one winner */
  if (!PR){ const live = CAR.field.filter(f => !V.out.includes(f.n)), low = Math.min(...live.map(f => V.tot[f.n])), grp = live.filter(f => V.tot[f.n] === low);
    if (grp.length > 1 && (mc || you > low)){ const r = rngF(hashS('fpo' + V.key)); let w = grp[0], best = -1e9; for (const f of grp){ const x = f.sk + gauss(r)*6; if (x > best){ best = x; w = f; } } PR = {winner:w.n, inPO:grp.map(f => f.n), field:1}; } }
  const {B:board, rank} = carBoard(V, you, PR), nMade = board.filter(b => !b.mc).length;
  let i = 0; while (i < nMade){ let j = i; while (j + 1 < nMade && board[j + 1].s === board[i].s && rank(board[j + 1]) === rank(board[i])) j++; const sh = PAY.slice(i, j + 1).reduce((a, b) => a + (b || 0), 0)/(j - i + 1);
    for (let k = i; k <= j; k++){ board[k].pos = i + 1; board[k].tied = j > i; board[k].prize = E.purse*sh/100; } i = j + 1; }
  for (const b of board) if (b.mc){ b.pos = 'MC'; b.prize = 0; }
  const me = board.find(b => b.me), pos = mc ? nMade + 1 : me.pos, win = !mc && pos === 1 && !me.tied, cut = win ? .1 : pos <= 10 ? .07 : .05, earn = T.fee + me.prize*cut;
  for (const b of board) CAR.list[b.n] = (CAR.list[b.n] || 0) + b.prize;
  const tr0 = CAR.player.trust; let trust = V.trust + (mc ? -4 : win ? 8 : pos <= 5 ? 5 : pos <= 10 ? 3 : pos <= board.length/2 ? 0 : -2); trust = clamp(trust, 0, 100);
  const dRep = mc ? 0 : win ? 10 : pos <= 5 ? 5 : pos <= 10 ? 3 : pos <= 25 ? 1 : 0; CAR.rep = clamp(CAR.rep + dRep, 0, 100); CAR.bank += earn; if (win) CAR.wins++;
  CAR.player.trust = Math.round(trust); if (!mc && trust > 65 && pos <= board.length/2) CAR.player.sk = Math.min(92, CAR.player.sk + .6);
  CAR.hist.push({s:CAR.season, t:CAR.tier, e:E.name, pos:mc ? 'MC' : (me.tied ? 'T' : '') + pos, sc:you, earn:Math.round(earn)});
  if (!mc) TALK.fin(pos, me.tied); CAR.player.mood = clamp((V.mood || 0) + (win ? .3 : mc ? -.3 : 0), -1, 1)*.35; CAR.evt = null;
  /* what happens next */
  let next = '', fired = false; CAR.ev++; CAR.offers = []; const lastPos = pos;
  if (CAR.player.trust < 15){ fired = true; next = `${CAR.player.name} has lost faith in your reads and lets you go. You need a new bag.`; }
  else if (CAR.ev >= T.events) next = carSeasonEnd(lastPos);
  if (!fired && Math.random() < .25 + CAR.rep/140){ const o = carOffer(false); if (o) CAR.offers.push(o); }
  if (fired){ CAR.offers = [carOffer(true), carOffer(true)].filter(Boolean); }
  CAR.firedPending = fired; carSave();
  /* results screen */
  const rows = board.slice(0, 10); if (mc || pos > 10) rows.push({gap:1}, me);
  $('crT').textContent = mc ? 'Missed the cut' : win ? 'Winner!' : (me.tied ? 'T' : '') + pos + (pos === 1 ? 'st' : pos === 2 ? 'nd' : pos === 3 ? 'rd' : 'th') + ' place';
  $('crS').textContent = `${E.name} · ${T.s} · ${you === 0 ? 'E' : you > 0 ? '+' + you : you}${V.rounds > 1 ? ` over ${V.yr.length} round${V.yr.length > 1 ? 's' : ''}` : ''}${PR && !PR.field ? ` · ${PR.winner === CAR.player.name ? 'won' : 'lost'} a ${PR.holes}-hole playoff` : PR ? ` · ${PR.winner} won a playoff` : ''}`;
  $('crBoard').innerHTML = '<tr><th>Pos</th><th style="text-align:left">Player</th><th>Score</th><th>Prize</th></tr>' + rows.map(b => b.gap ? '<tr><td colspan="4">···</td></tr>' : `<tr class="${b.me ? 'me' : ''}"><td>${b.tied ? 'T' : ''}${b.pos}</td><td style="text-align:left">${b.n}</td><td>${b.s === 0 ? 'E' : b.s > 0 ? '+' + b.s : b.s}</td><td>${b.prize ? money(b.prize) : '–'}</td></tr>`).join('');
  $('crPay').innerHTML = `<div><small>Your pay</small><b>${money(earn)}</b><em>${mc ? money(T.fee) + ' fee · no prize money' : money(T.fee) + ' fee + ' + Math.round(cut*100) + '% of ' + money(me.prize)}</em></div><div><small>Trust</small><b>${CAR.player.trust}</b><em>${CAR.player.trust - tr0 >= 0 ? '+' : ''}${CAR.player.trust - tr0} this week</em></div><div><small>Reputation</small><b>${CAR.rep}</b><em>${dRep ? '+' + dRep : 'no change'}</em></div>`;
  $('crNext').textContent = next || `Next: ${CAR.events[CAR.ev] || ''}`;
  hideCard(); $('hud').classList.add('hide'); aimVis(false); mode = 'over'; camMode = 'menu'; $('cres').classList.remove('hide'); }
function carSeasonEnd(lastPos){ const T = TIERS[CAR.tier], ranks = Object.entries(CAR.list).sort((a, b) => b[1] - a[1]), rank = ranks.findIndex(e => e[0] === CAR.player.name) + 1; let msg;
  const old = CAR.tier;
  if (CAR.tier === 1){ if (lastPos <= T.adv){ CAR.tier = 2; msg = `Card earned! ${CAR.player.name} finished top ${T.adv} at Q-School. On to the Challenger Tour.`; } else { CAR.tier = 0; msg = `Missed at Q-School. Back to the mini-tour to try again.`; } }
  else if (T.adv && rank <= T.adv){ CAR.tier++; msg = `Season over: ${rank}${rank === 1 ? 'st' : rank === 2 ? 'nd' : rank === 3 ? 'rd' : 'th'} on the money list. ${CAR.tier === 1 ? 'Next stop: Q-School.' : `Promoted to the ${TIERS[CAR.tier].n}!`}`; }
  else msg = `Season over: ${rank}th on the money list. ${T.adv ? `Top ${T.adv} move up. Another season on the ${T.s}.` : 'Another season among the best.'}`;
  if (CAR.tier > old) CAR.rep = clamp(CAR.rep + 8, 0, 100);
  CAR.season++; CAR.lastSeason = msg; carSeason(); return msg; }
/* another player asks you to carry his bag */
function carOffer(desperate){ const r = Math.random, up = !desperate && CAR.rep > 20 + CAR.tier*22 && CAR.tier < 3 && r() < .45, tier = desperate ? Math.max(0, CAR.tier - (r() < .5 ? 1 : 0)) : up ? CAR.tier + (CAR.tier === 0 ? 2 : 1) : CAR.tier;
  const t = Math.min(3, tier === 1 ? 2 : tier), sk = clamp(TIERS[t].sk + (desperate ? -6 : up ? -2 : 4) + gauss(r)*3, 40, 92);
  if (!desperate && t === CAR.tier && sk <= CAR.player.sk + 1) return null;
  const name = nameGen(rngF((Math.random()*1e9) >>> 0)); return {name, tier:t, sk:Math.round(sk), pers:persOf(name)}; }
function carTake(o){ const moved = o.tier !== CAR.tier; CAR.player = {name:o.name, sk:o.sk, trust:50, pers:o.pers || persOf(o.name), mood:0}; CAR.offers = []; CAR.firedPending = false;
  if (moved){ CAR.tier = o.tier; CAR.msg = `You're on ${o.name}'s bag now, on the ${TIERS[o.tier].n}.`; carSeason(); } else { CAR.list[o.name] = CAR.list[o.name] || 0; CAR.msg = `You're on ${o.name}'s bag now.`; }
  carSave(); carHub(); }
/* the hub between events */
function carHub(){ if (!CAR) carNew(); carMigrate(); const T = TIERS[CAR.tier], P = CAR.player, E = carEvent();
  const ranks = Object.entries(CAR.list).sort((a, b) => b[1] - a[1]), rank = ranks.findIndex(e => e[0] === P.name) + 1;
  $('menu').classList.add('hide'); $('over').classList.add('hide'); $('cres').classList.add('hide'); $('career').classList.remove('hide'); mode = 'menu'; camMode = 'menu';
  $('caTier').textContent = `Season ${CAR.season} · ${T.n}`;
  $('caMsg').textContent = CAR.lastSeason || CAR.msg || ''; CAR.lastSeason = null; CAR.msg = null;
  $('caStats').innerHTML = `<div><small>Bank</small><b>${money(CAR.bank)}</b></div><div><small>Reputation</small><b>${CAR.rep}</b></div><div><small>Wins</small><b>${CAR.wins}</b></div>`;
  $('caPlayer').innerHTML = `<h3>${P.name}</h3><p>Skill ${Math.round(P.sk)} · ${T.s} · <b>${PERS[P.pers || 'steady'].n}</b></p><p class="tiny">${PERS[P.pers || 'steady'].d} Mood: <b style="color:${moodCol((CAR.evt && CAR.evt.mood) ?? P.mood ?? 0)}">${moodLbl((CAR.evt && CAR.evt.mood) ?? P.mood ?? 0)}</b>.</p><div class="bar"><i style="width:${P.trust}%"></i></div><p class="tiny">Trust in your reads: ${P.trust}/100${P.trust < 30 ? ' — careful, he may look for a new caddie' : ''}</p>`;
  const V = CAR.evt && CAR.evt.key === evKey() ? CAR.evt : null, sc = v => v === 0 ? 'E' : v > 0 ? '+' + v : String(v), nR = evRounds();
  let evH = `<h3>${E.major ? '★ ' : ''}${E.name}</h3><p>Event ${CAR.ev + 1} of ${T.events} · Purse ${money(E.purse)} · ${T.field} players</p>`;
  if (V && V.rnd > 0){ const {B} = carBoard(V, V.you), me = B.find(b => b.me), pos = B.filter(b => !b.mc && b.s < me.s).length + 1, tied = B.filter(b => !b.mc && b.s === me.s).length > 1;
    evH += `<p><b>Round ${V.rnd + 1} of ${V.rounds} next</b> · ${tied ? 'T' : ''}${pos} at ${sc(V.you)} (${V.yr.map(sc).join(', ')})</p><table class="evLb">` + B.filter(b => !b.mc).slice(0, 5).map(b => `<tr class="${b.me ? 'me' : ''}"><td>${B.filter(x => !x.mc && x.s === b.s).length > 1 ? 'T' : ''}${B.filter(x => !x.mc && x.s < b.s).length + 1}</td><td style="text-align:left">${b.n}</td><td>${sc(b.s)}</td></tr>`).join('') + (pos > 5 ? `<tr><td colspan="3">···</td></tr><tr class="me"><td>${pos}</td><td style="text-align:left">${me.n}</td><td>${sc(me.s)}</td></tr>` : '') + '</table>'
      + `<p class="tiny">${V.cut != null ? `Made the cut at ${sc(V.cut)}.` : V.cutAfter ? `Cut after round ${V.cutAfter}: top ${V.cutTop} and ties.` : ''}</p>`; }
  else evH += `<p class="tiny">${nR} rounds${T.cutAfter ? ` · cut after round ${T.cutAfter} (top ${T.cutTop} and ties)` : ''} · ${T.how}</p>`;
  $('caEvent').innerHTML = CAR.firedPending ? '<h3>Find a new bag</h3><p>Pick one of the offers below to keep working.</p>' : evH;
  $('caList').innerHTML = ranks.slice(0, 5).map((e, i) => `<tr class="${e[0] === P.name ? 'me' : ''}"><td>${i + 1}</td><td style="text-align:left">${e[0]}</td><td>${money(e[1])}</td></tr>`).join('') + (rank > 5 ? `<tr><td colspan="3">···</td></tr><tr class="me"><td>${rank}</td><td style="text-align:left">${P.name}</td><td>${money(CAR.list[P.name] || 0)}</td></tr>` : '');
  $('caOffers').innerHTML = CAR.offers.map((o, i) => `<div class="offer"><div><b>${o.name}</b><small>${TIERS[o.tier].s} · Skill ${o.sk} · ${PERS[o.pers || persOf(o.name)].n}</small></div><button data-i="${i}" class="take">Take his bag</button></div>`).join('');
  const mid = !!(V && V.rnd > 0); $('caOffers').classList.toggle('hide', mid); $('caOffersH').classList.toggle('hide', !CAR.offers.length || mid);
  const sv = carSavedRound(); $('caPlay').classList.toggle('hide', !!CAR.firedPending);
  $('caPlay').textContent = sv ? `Resume round ${(sv.R.career.rnd || 0) + 1} (hole ${sv.R.hole + 1})` : mid ? `Play round ${V.rnd + 1} of ${V.rounds}` : E.major ? 'Play The Championship' : 'Play this event';
  $('caHist').innerHTML = CAR.hist.slice(-6).reverse().map(h => `<tr><td style="text-align:left">${h.e}</td><td>${h.pos}</td><td>${money(h.earn)}</td></tr>`).join('') || '<tr><td>No events yet.</td></tr>'; }
/* a career round you quit part way through: Play picks it back up instead of starting the round again */
function carSavedRound(){ const si = savedInfo(), C = si && si.sv.R.career; if (!C || !CAR) return null; const E = carEvent();
  if (C.key ? C.key === evKey() && (CAR.evt ? C.rnd === CAR.evt.rnd : C.rnd === 0) : C.name === E.name && !(CAR.evt && CAR.evt.rnd > 0)) return si.sv; return null; }
$('caPlay').onclick = () => { ac(); if (carSavedRound()){ startAmb(); $('career').classList.add('hide'); $('menu').classList.add('hide'); resumeRound(); } else carStartEvent(); };
$('caBack').onclick = () => { $('career').classList.add('hide'); showMenu(); };
$('caReset').onclick = () => { if (confirm('Start a new career? Your current one will be lost.')){ carNew(); carHub(); } };
$('caOffers').onclick = e => { const b = e.target.closest('.take'); if (b) carTake(CAR.offers[+b.dataset.i]); };
$('crGo').onclick = () => { $('cres').classList.add('hide'); carHub(); };

/* ======================= sudden-death playoff =======================
   Tied for the lead after the last hole: everyone tied goes back to the final hole. You play it for real; the others'
   scores come from their skill. Lowest score wins; still tied, play it again. */
function poStart(rivals){ const C = ROUND.career; ROUND.po = {rivals, n:0, seed:ROUND.seed ^ 0x5bd1e995};
  hideCard(); aimVis(false); callout('PLAYOFF!', `Tied for the lead with ${rivals.join(', ')}. Sudden death on the ${ROUND.pars.length}th.`, 'gold'); TALK.pos(1, true, 2);
  later(() => startHole(ROUND.pars.length - 1), 3600); }
function poRival(name, par, k){ const f = ROUND.career.fs.find(f => f.n === name), r = rngF(hashS('po' + ROUND.po.seed + name + k)), sk = f ? f.sk : 70;
  const x = r() + (sk - 70)*.006; return par + (x > .86 ? -1 : x > .26 ? 0 : x > .05 ? 1 : 2) - (par === 5 && r() < .25 ? 1 : 0); }
function poHoleOut(pick){ const P = ROUND.po, me = S.strokes, par = H.par; mode = 'holed'; const d = me - par;
  react(d < 0 ? 'pump' : d === 0 ? 'tip' : 'slump'); 
  const rs = P.rivals.map(n => ({n, s:poRival(n, par, P.n)})), low = Math.min(...rs.map(r => r.s)); P.n++;
  const line = rs.map(r => `${r.n} ${SCN(r.s - par).toLowerCase()} (${r.s})`).join(', ');
  const finish = res => { ROUND.career.poRes = res; delete ROUND.po; later(() => carRoundDone(), 4200); };
  if (me < low){ crowdReact('cheer', 1.4); callout('PLAYOFF WON!', `Your ${me} beats ${line}.`, 'good'); finish({winner:CAR.player.name, inPO:[...P.rivals, CAR.player.name], holes:P.n}); }
  else if (me > low){ const best = rs.filter(r => r.s === low), w = best[Math.floor(rngF(hashS('pw' + P.seed + P.n))()*best.length)].n; crowdReact('clap', .5);
    callout('PLAYOFF LOST', `${w} wins it. You made ${me}; ${line}.`, 'bad'); finish({winner:w, inPO:[...P.rivals, CAR.player.name], holes:P.n}); }
  else { P.rivals = rs.filter(r => r.s === low).map(r => r.n); crowdReact('clap', .8); callout('STILL TIED', `You made ${me}; ${line}. Back to the tee.`, 'gold'); later(() => startHole(ROUND.pars.length - 1), 4200); } }
window.__po = {poStart, poHoleOut};

/* ======================= swing styles and difficulty =======================
   swipe: pull down, push up (tempo and path from the finger).
   meter: the classic three taps: start, set the power, then stop the bar in the zone for a straight shot.
   hold:  press and hold anywhere, let go at the mark; the simplest.
   Difficulty widens or narrows every window and softens or sharpens every miss. */
const DIFFS = {
  easy:  {n:'Easy',   snap:.07,  path:.35, te:.35, slow:false, meterT:1.3, zone:.09,  holdPath:.006, kS:.85},
  normal:{n:'Normal', snap:.025, path:1,   te:1,   slow:true,  meterT:1.0, zone:.05,  holdPath:.014, kS:1},
  pro:   {n:'Pro',    snap:0,    path:1.25,te:1.25,slow:true,  meterT:.8,  zone:.028, holdPath:.022, kS:1.1},
};
let swingMode = store.get('swing', matchMedia('(pointer: coarse)').matches ? 'swipe' : 'hold'), diff = store.get('diff', 'normal'); /* a mouse or trackpad: press and hold is one easy motion; fingers swipe */
if (!['swipe', 'meter', 'hold'].includes(swingMode)) swingMode = 'swipe'; if (!DIFFS[diff]) diff = 'normal';
const DF = () => DIFFS[diff];
/* applied to every swing before the ball flies */
function easeSwing(M){ const D = DF(), tp = targetP(); if (Math.abs(M.p - tp) < D.snap) M.p = tp; M.path *= D.path; return M; }
function easeGrade(Gd){ const D = DF(); Gd.te *= D.te; if (!D.slow) Gd.slow = false; return Gd; }
const padHelp = () => swingMode === 'meter' ? 'Tap to start the swing. Tap again at the yellow mark for power, then tap a third time as the ball passes the green zone.'
  : swingMode === 'hold' ? 'Press and hold anywhere. Let go when the ball reaches the yellow mark.'
  : S.putt ? 'Pull back to the yellow mark, then push up smoothly through the ball.' : 'Pull down for the backswing, then push straight up through the ball. Swipe off line to curve it.';
/* the three-tap meter */
function meterDown(e){ if (mode !== 'address' || performance.now() < SWG.armT) return; e.preventDefault(); ac(); const t = performance.now()/1000, D = DF();
  if (SWG.ph === 'addr'){ SWG.ph = 'back'; SWG.m = {t0:t, full:D.meterT}; SWG.p = 0; return; }
  if (SWG.ph === 'back' && SWG.m){ SWG.m.tb = t - SWG.m.t0; SWG.m.p = SWG.p; SWG.m.t1 = t; SWG.m.ret = .42*D.meterT/1.0; SWG.ph = 'down'; SWG.x = 0; SND.whoosh(SWG.m.ret); return; }
  if (SWG.ph === 'down' && SWG.m) meterImpact(t); }
function meterImpact(t){ const m = SWG.m, D = DF(), err = (t - (m.t1 + m.ret))/m.ret; /* <0 early, >0 late, as a share of the return */
  const inZone = Math.abs(err) <= D.zone, path = inZone ? err/D.zone*.006 : Math.sign(err)*(.006 + (Math.abs(err) - D.zone)*.55);
  SWG.ph = 'imp'; $('pad').classList.add('hide'); $('mkZone').classList.add('hide');
  hit({p:m.p, tb:.75, td:.25, path:clamp(path, -.12, .12)/DF().path}); }
function meterTick(t){ const m = SWG.m; if (!m) return;
  if (SWG.ph === 'back'){ SWG.p = Math.min(1.18*PSc(), (t - m.t0)/m.full*PSc()); knob(SWG.p/PSc()*FULL); if (SWG.p >= 1.18*PSc()){ SWG.m.t1 = t; SWG.m.p = SWG.p; SWG.m.ret = .42*DF().meterT; SWG.ph = 'down'; SWG.x = 0; SND.whoosh(SWG.m.ret); } }
  else if (SWG.ph === 'down'){ SWG.x = clamp((t - m.t1)/m.ret, 0, 1); knob(m.p/PSc()*FULL*(1 - (t - m.t1)/m.ret)); if (t > m.t1 + m.ret*(1 + DF().zone + .35)) meterImpact(t); } }
/* hold and release */
function holdDown(e){ if (mode !== 'address' || SWG.ph !== 'addr' || performance.now() < SWG.armT) return; e.preventDefault(); ac(); SWG.ph = 'back'; SWG.h = {t0:performance.now()/1000, id:e.pointerId}; SWG.p = 0; try { e.currentTarget.setPointerCapture(e.pointerId); } catch(_){} }
function holdUp(e){ if (mode !== 'address' || !SWG.h || SWG.ph !== 'back') return; const t = performance.now()/1000;
  if (t - SWG.h.t0 < .18){ SWG.ph = 'addr'; SWG.p = 0; SWG.h = null; knob(0); return; }
  SWG.h.p = Math.min(1.18*PSc(), (t - SWG.h.t0)/(.95*DF().meterT)*PSc()); SWG.h.t1 = t; /* power at the moment of release, not the last drawn frame */ SWG.ph = 'down'; SWG.x = 0; SND.whoosh(.27); }
function holdTick(t){ const h = SWG.h; if (!h) return;
  if (SWG.ph === 'back'){ SWG.p = Math.min(1.18*PSc(), (t - h.t0)/(.95*DF().meterT)*PSc()); knob(SWG.p/PSc()*FULL); }
  else if (SWG.ph === 'down'){ SWG.x = clamp((t - h.t1)/.27, 0, 1); knob(h.p/PSc()*FULL*(1 - SWG.x)); if (SWG.x >= 1){ SWG.ph = 'imp'; $('pad').classList.add('hide');
      const g = gauss(Math.random); hit({p:h.p, tb:.75, td:.25, path:g*DF().holdPath/DF().path}); } } }
/* the pad routes input to the chosen style */
function padAlt(e, kind){ if (swingMode === 'meter'){ if (kind === 'down') meterDown(e); return true; }
  if (swingMode === 'hold'){ if (kind === 'down') holdDown(e); else if (kind === 'up') holdUp(e); return true; } return false; }
function altTick(now){ const t = now/1000; if (swingMode === 'meter') meterTick(t); else if (swingMode === 'hold') holdTick(t); }
function altLayout(){ const z = $('mkZone'); z.classList.toggle('hide', swingMode !== 'meter'); if (swingMode === 'meter'){ const h = Math.max(8, DF().zone*2*FULL*.9); z.style.top = (15 - h/2) + 'px'; z.style.height = h + 'px'; } }

/* ======================= club sounds =======================
   built from the physics of each strike: a very short contact click, the head's own ringing modes, a low
   body thump, and for irons and wedges the turf. A pure strike rings clean; a mishit is duller and buzzier. */
function strike(parts, vol){ const a = ac(); if (!a || muted) return; const t0 = a.currentTime + .005, out = a.createGain(), comp = a.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = .001; comp.release.value = .08; out.gain.value = vol; out.connect(comp); comp.connect(a.destination);
  for (const p of parts){
    if (p.f){ /* a ringing mode */ const o = a.createOscillator(), g = a.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(p.f, t0); if (p.bend) o.frequency.exponentialRampToValueAtTime(p.f*p.bend, t0 + p.d);
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(p.a, t0 + .0008); g.gain.exponentialRampToValueAtTime(.0001, t0 + p.d); o.connect(g); g.connect(out); o.start(t0); o.stop(t0 + p.d + .02); }
    else { /* a burst of filtered noise */ const n = Math.max(1, Math.floor(a.sampleRate*p.d)), b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0); let l = 0;
      for (let i=0;i<n;i++){ const w = Math.random()*2 - 1; l = p.brown ? l*.96 + w*.2 : w; d[i] = l*Math.pow(1 - i/n, p.k || 4); }
      const s = a.createBufferSource(); s.buffer = b; const f = a.createBiquadFilter(); f.type = p.type || 'bandpass'; f.frequency.value = p.fc; f.Q.value = p.q || 1; const g = a.createGain(); g.gain.value = p.a;
      s.connect(f); f.connect(g); g.connect(out); s.start(t0 + (p.at || 0)); } } }
SND.hit = (c, q = 1, lie = 1) => { const pure = clamp(q, 0, 1), dull = 1 - pure, v = (x, y) => x + (y - x)*Math.random();
  if (c.putter){ strike([{d:.004, fc:4200, q:.8, a:.5}, {f:v(1020, 1080), d:.09, a:.5*pure + .2}, {f:v(2350, 2450), d:.05, a:.22}, {f:3900, d:.03, a:.08}], .55); return; }
  if (c.wood){ /* titanium driver / fairway wood: a sharp crack and a bright, hollow ping */ const s = c.k === 'Dr' ? 1 : .88;
    strike([{d:.006, fc:3800, q:.5, a:1.1}, {d:.03, fc:900, q:.7, a:.5, k:6},
      {f:v(3150, 3350)/s, d:.11*pure + .03, a:.42*pure + .08, bend:.985}, {f:v(4550, 4800)/s, d:.07*pure + .02, a:.3*pure}, {f:v(6100, 6400)/s, d:.04, a:.16*pure}, {f:v(1750, 1850)/s, d:.05, a:.18 + .2*dull},
      {f:140, d:.05, a:.55, bend:.7}, {d:.12, fc:400, q:.6, a:.35*dull, type:'lowpass'}], 1.0); return; }
  /* irons and wedges: a dense, crisp click, short ring, then turf */ const w = c.k.endsWith('W') && c.k !== '3W' && c.k !== '5W', ring = w ? 1.15 : 1;
  strike([{d:.004, fc:5200, q:.6, a:1}, {d:.02, fc:2400, q:.9, a:.6, k:5},
    {f:v(2600, 2800)*ring, d:.035*pure + .012, a:.35*pure + .05}, {f:v(4100, 4300)*ring, d:.02, a:.18*pure}, {f:v(1300, 1450), d:.03, a:.15 + .25*dull},
    {f:120, d:.045, a:.5, bend:.75}, ...(lie !== 5 ? [{d:.16, fc:700, q:.5, a:.55, brown:1, at:.008, type:'lowpass', k:2}, {d:.09, fc:2600, q:.7, a:.18, at:.01, k:3}] : [])], .95); };
SND.whoosh = (dur = .25) => { const a = ac(); if (!a || muted) return; const n = Math.floor(a.sampleRate*(dur + .25)), b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0), pk = dur/(dur + .25);
  for (let i=0;i<n;i++){ const u = i/n, env = u < pk ? Math.pow(u/pk, 2.2) : Math.pow(1 - (u - pk)/(1 - pk), 1.8); d[i] = (Math.random()*2 - 1)*env; }
  const s = a.createBufferSource(); s.buffer = b; const f = a.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.4; const t0 = a.currentTime;
  f.frequency.setValueAtTime(350, t0); f.frequency.exponentialRampToValueAtTime(1700, t0 + dur); f.frequency.exponentialRampToValueAtTime(600, t0 + dur + .25);
  const g = a.createGain(); g.gain.value = .22; s.connect(f); f.connect(g); g.connect(a.destination); s.start(t0); };
SND.land = (lie = 1) => { if (lie === 3) return strike([{d:.12, fc:3000, q:.4, a:.35, k:2}, {d:.08, fc:600, q:.6, a:.3}], .7); /* sand: a soft spray */
  if (lie === 2) return strike([{d:.03, fc:500, q:.8, a:.35}, {f:180, d:.04, a:.25, bend:.8}], .55);
  strike([{d:.05, fc:420, q:.7, a:.45}, {f:110, d:.06, a:.3, bend:.8}, {d:.04, fc:1800, q:.8, a:.08}], .65); };

/* ======================= save / resume, green reading ======================= */
function saveRound(){ if (!ROUND || !S || !H || ROUND.range || ROUND.hio || ROUND.lg) return; try { store.set('saved', {v:1, R:ROUND, S:{ball:S.ball, strokes:S.strokes, tee:S.tee, prev:S.prev, prevLie:S.prevLie, st:S.st}, at:Date.now()}); } catch(e){} }
function clearSaved(){ store.set('saved', null); }
function savedInfo(){ const sv = store.get('saved', null); if (!sv || sv.v !== 1 || !sv.R) return null; let t = 0; sv.R.scores.forEach((s, i) => { if (s != null) t += s - sv.R.pars[i]; });
  return {sv, txt:`Hole ${sv.R.hole + 1} of ${sv.R.pars.length} · ${t === 0 ? 'E' : t > 0 ? '+' + t : t}${sv.R.career ? ` · career${sv.R.career.rnd != null ? ' round ' + (sv.R.career.rnd + 1) : ''}` : ''}`}; }
function resumeRound(){ const si = savedInfo(); if (!si) return; const sv = si.sv; ROUND = sv.R; loadHole(ROUND.hole);
  S = {ball:sv.S.ball, strokes:sv.S.strokes, lie:5, prev:sv.S.prev, prevLie:sv.S.prevLie, tee:sv.S.tee, aim:null, club:CLUBS[0], swing:SWINGS[0], cups:0, pace:PACES[1], st:sv.S.st || {fw:null, green:null, putts:0, sand:false}};
  hud(); intro(); }

/* slope arrows on the green and the first part of the putt's roll */
const PRV = {key:'', pts:null};
function puttRead(){ const B = S.ball, P = H.pin, dx = P[0] - B[0], dz = P[1] - B[2], d = Math.hypot(dx, dz) || 1, ux = dx/d, uz = dz/d, rx = -uz, rz = ux;
  const st = clamp(d/5, .8, 2.2), wd = Math.max(1.2, d*.22); ov.save(); ov.lineCap = 'round';
  for (let a=-1; a<=d + 1.5; a+=st) for (let b=-wd; b<=wd + 1e-6; b+=st){ const x = B[0] + ux*a + rx*b, z = B[2] + uz*a + rz*b, lie = H.lie(x, z); if (lie !== 2 && lie !== 6) continue;
    const g = H.grad(x, z), m = Math.hypot(g[0], g[1]); if (m < .004) continue; const L = st*.42, ex = -g[0]/m*L, ez = -g[1]/m*L, y = H.height(x, z) + .02;
    const p0 = proj(x - ex*.5, y, z - ez*.5), p1 = proj(x + ex*.5, H.height(x + ex*.5, z + ez*.5) + .02, z + ez*.5); if (!p0 || !p1) continue;
    const k = clamp((m - .004)/.03, 0, 1), col = `rgba(255, ${Math.round(255 - k*120)}, ${Math.round(255 - k*200)}, ${.28 + k*.42})`, hx = p1[0] - p0[0], hy = p1[1] - p0[1], hl = Math.hypot(hx, hy); if (hl < 3) continue;
    ov.strokeStyle = col; ov.lineWidth = 2; ov.beginPath(); ov.moveTo(p0[0], p0[1]); ov.lineTo(p1[0], p1[1]); const nx = hx/hl, ny = hy/hl, hs = Math.min(6, hl*.45);
    ov.moveTo(p1[0] - nx*hs - ny*hs*.6, p1[1] - ny*hs + nx*hs*.6); ov.lineTo(p1[0], p1[1]); ov.lineTo(p1[0] - nx*hs + ny*hs*.6, p1[1] - ny*hs - nx*hs*.6); ov.stroke(); }
  /* preview roll: none on Pro, half on Normal, all of it on Easy */
  const frac = diff === 'pro' ? 0 : diff === 'easy' ? 1 : .5;
  if (frac && mode === 'aim'){ const key = B.join() + '|' + S.cups + '|' + S.pace.k; if (PRV.key !== key){ PRV.key = key;
      const T = shotDir(), rgt = [-T[1], T[0]], off = S.cups*.108, tx = P[0] + rgt[0]*off, tz = P[1] + rgt[1]*off; let ex = tx - B[0], ez = tz - B[2]; const l = Math.hypot(ex, ez) || 1; ex /= l; ez /= l;
      const sp = puttSolve().v; PRV.pts = simulate(H, [B[0], B[1], B[2]], [ex*sp, 0, ez*sp], {roll:true, wind:[0, 0], cl:0, spin:0, r:() => .5}).pts; }
    const pts = PRV.pts, n = Math.max(2, Math.floor(pts.length*frac)); ov.setLineDash([2, 7]); ov.lineWidth = 3; ov.strokeStyle = 'rgba(120,220,255,.95)'; ov.beginPath(); let on = false;
    for (let i=0;i<n;i+=2){ const q = proj(pts[i][0], pts[i][1] + .01, pts[i][2]); if (!q){ on = false; continue; } on ? ov.lineTo(q[0], q[1]) : ov.moveTo(q[0], q[1]); on = true; } ov.stroke(); ov.setLineDash([]); }
  ov.restore(); }

/* launch monitor read-out after each full shot */
function showLM(e){ if (!shot0 || !shot) return; const P = shot.sim.pts, s0 = shot.start; let ap = 0; for (const p of P){ if (p[3] > e.t) break; ap = Math.max(ap, p[1] - s0[1]); }
  const L = shot.sim.landed, carry = L ? Math.hypot(L[0] - s0[0], L[1] - s0[2])*YD : 0, el = $('lm');
  el.innerHTML = [['Ball speed', `${Math.round(shot0.mph)}<i>mph</i>`], ['Launch', `${shot0.la.toFixed(1)}°`], ['Spin', `${Math.round(shot0.rpm).toLocaleString()}<i>rpm</i>`], ['Carry', `${Math.round(carry)}<i>yds</i>`], ['Height', `${Math.round(ap*YD)}<i>yds</i>`], ['Land', `${Math.round(e.ang)}°`]]
    .map(([a, b]) => `<div><small>${a}</small><b>${b}</b></div>`).join('');
  el.classList.remove('hide'); clearTimeout(showLM.t); showLM.t = setTimeout(() => el.classList.add('hide'), 5200); }

/* ======================= golfer reactions and reads =======================
   After a shot he turns to watch it and reacts: a fist pump, both arms up, a tip of the cap, a slump,
   hands on his head. On the green he crouches behind the ball to read the putt. */
let REACT = null;
const easeO = x => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
function freePose(o){ /* o: root [x,y,z], yaw, body bits, arms [R, L] chest-local targets, club {dir:[x,y,z] world} in the lead (left) hand */
  const f = o.f ?? 1;
  golfer.pose({x:o.root[0], y:o.root[1], z:o.root[2], yaw:o.yaw, sway:0, hipY:o.hipY || 0,
    hips:o.hips || [.02, 0, 0], spine:o.spine || [.08, 0, 0], chest:o.chest || [.04, 0, 0], head:o.head || [.1, 0, 0],
    legs:o.legs || [{th:-.04, kb:.1, ab:.06, out:0, ank:.0}, {th:.02, kb:.06, ab:.06, out:0, ank:0}],
    arms:[{t:o.arms[0], pole:o.poles ? o.poles[0] : [-.6, -.3, -.7]}, {t:o.arms[1], pole:o.poles ? o.poles[1] : [.6, -.3, -.7]}]});
  const cg = clubGs[GS.club.k]; if (!cg) return; cg.visible = true;
  const hd = golfer.B.L_hand; hd.updateMatrixWorld(true); const gw = hd.localToWorld(V3(.0, -.07, .02));
  const dw = V3(...o.club).normalize(), fw = V3(Math.sin(o.yaw), 0, Math.cos(o.yaw)); const zAx = fw.clone().addScaledVector(dw, -fw.dot(dw)); if (zAx.lengthSq() < 1e-4) zAx.set(1, 0, 0); zAx.normalize();
  const xAx = new THREE.Vector3().crossVectors(dw, zAx).normalize(); cg.position.copy(gw); cg.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAx, dw, zAx)); }
function reactPose(k, t){
  const T = GS.T, yaw0 = Math.atan2(-T[1], T[0]), yawT = Math.atan2(T[0], T[1]);
  const u = easeO((t - .25)/.6), yaw = yaw0 + (((yawT - yaw0 + Math.PI*3) % (Math.PI*2)) - Math.PI)*u*(GS.putt ? .75 : 1);
  const root = GS.root, down = [Math.sin(yaw)*.25, -1, Math.cos(yaw)*.25], L0 = [.18, -.36, .14], R0 = [-.2, -.38, .06];
  const mixA = (a, b, w) => a.map((v, i) => lerp(v, b[i], w)), grip = [[-.02, -.32, .32], [.04, -.3, .32]];
  let arms = [R0, L0], club = down, head = [.12, 0, 0], spine = [.06, 0, 0], chest = [.04, 0, 0], poles = null, hipY = 0, legs = null;
  const w = easeO((t - .5)/.45), osc = s => Math.sin(clamp(t - .9, 0, 9)*s);
  let yawX = 0;
  if (k === 'pump'){ /* a big fist pump: the fist comes up, then yanks down to the hip twice with a knee dip */
    const q = clamp(t - .85, 0, 2), p = q < 1.5 ? Math.max(0, Math.sin(q*8.4)) : 0, up = smooth(.55, .85, t)*(1 - smooth(2.4, 2.8, t));
    arms = [[-.2, -.05 + .34*up - .4*p, .26 - .08*p], L0]; poles = [[-.5, -.7, -.5], [.6, -.3, -.7]]; spine = [.08 + .16*p, 0, 0]; chest = [.04 + .08*p, 0, 0]; head = [-.08 + .1*p, 0, 0];
    legs = [{th:-.1 - .1*p, kb:.22 + .22*p, ab:.08}, {th:-.05 - .1*p, kb:.18 + .22*p, ab:.08}]; hipY = -.03 - .05*p; }
  else if (k === 'point'){ /* points the club hand's partner straight at the hole: "that's in" */
    const c = smooth(.6, .95, t)*(1 - smooth(2.5, 2.9, t)); arms = [mixA(R0, [-.22, .3, .58], c), L0]; poles = [[-.9, -.3, .2], [.6, -.3, -.7]]; head = [-.05, 0, 0]; chest = [.02, -.12*c, 0]; }
  else if (k === 'yes'){ /* both fists pulled in at the waist, crouched: "yes!" */
    const q = clamp(t - .8, 0, 2), p = q < 1.4 ? Math.max(0, Math.sin(q*9)) : 0, c = smooth(.6, .85, t)*(1 - smooth(2.4, 2.8, t));
    arms = [mixA(R0, [-.16, -.18 + .1*p, .3], c), mixA(L0, [.16, -.18 + .1*p, .3], c)]; poles = [[-.7, -.6, -.3], [.7, -.6, -.3]]; spine = [.1 + .2*c, 0, 0]; chest = [.06 + .06*c, 0, 0]; head = [-.12, 0, 0];
    legs = [{th:-.25*c, kb:.2 + .45*c, ab:.1}, {th:-.2*c, kb:.2 + .45*c, ab:.1}]; hipY = -.08*c; club = [Math.sin(yaw)*.7, -.5, Math.cos(yaw)*.7]; }
  else if (k === 'arms'){ /* arms up in a wide V to the crowd */
    arms = [[-.42, .52 + .04*osc(9), .1], [.42, .54 + .04*osc(9), .1]]; poles = [[-.9, -.3, -.2], [.9, -.3, -.2]]; club = [.45, 1, .1]; head = [-.35, 0, 0]; spine = [-.05, 0, 0]; }
  else if (k === 'dbl'){ /* double uppercut pumps, then holds them up */
    const q = clamp(t - .85, 0, 3), p = q < 1.6 ? Math.max(0, Math.sin(q*7.8)) : 1;
    arms = [[-.32, .08 + .5*p, .24], [.32, .08 + .5*p, .24]]; poles = [[-.8, -.6, -.2], [.8, -.6, -.2]]; club = [.3, 1, .2]; head = [-.25, 0, 0]; spine = [.05 - .1*p, 0, 0];
    legs = [{th:-.15*(1 - p), kb:.15 + .3*(1 - p), ab:.08}, {th:-.1*(1 - p), kb:.15 + .3*(1 - p), ab:.08}]; hipY = -.05*(1 - p); }
  else if (k === 'ace'){ const j = Math.max(0, Math.sin(clamp(t - .9, 0, 9)*6.5)), pm = Math.sin(clamp(t - .9, 0, 9)*6.5);
    arms = [[-.44, .5 + .1*pm, .12], [.44, .52 + .1*pm, .12]]; poles = [[-.9, -.3, -.2], [.9, -.3, -.2]]; club = [.5, 1, .15]; head = [-.42, .2*Math.sin(t*1.3), 0]; spine = [-.08, 0, 0]; hipY = .12*j; legs = [{th:-.05 - .14*j, kb:.12 + .36*j, ab:.08}, {th:.02 - .14*j, kb:.1 + .36*j, ab:.08}]; }
  else if (k === 'tip'){ /* touches the cap brim with a nod */
    const c = clamp((t - .7)/.35, 0, 1)*(1 - clamp((t - 2.1)/.4, 0, 1)); arms = [mixA(R0, [-.05, .48, .2], c), L0]; poles = [[-.9, -.1, -.3], [.6, -.3, -.7]]; head = [.12 + .1*c, 0, 0]; }
  else if (k === 'wave'){ /* a raised open hand to the gallery */
    const c = smooth(.6, .9, t)*(1 - smooth(2.4, 2.8, t)), wv = Math.sin(clamp(t - .9, 0, 9)*5)*.05*c; arms = [mixA(R0, [-.34 + wv, .42, .14], c), L0]; poles = [[-.9, -.4, 0], [.6, -.3, -.7]]; head = [.0, -.25*c, 0]; chest = [.03, -.15*c, 0]; }
  else if (k === 'slump'){ arms = [[-.25, -.24, -.06], L0]; poles = [[-1, -.1, .4], [.6, -.3, -.7]]; head = [.62, .1, 0]; spine = [.22, 0, 0]; chest = [.12, 0, 0]; club = [Math.sin(yaw)*.5 + .2, -1, Math.cos(yaw)*.5]; }
  else if (k === 'hips'){ /* hands on hips, staring at it */
    const c = smooth(.6, 1, t); arms = [mixA(R0, [-.26, -.36, -.04], c), mixA(L0, [.26, -.36, -.04], c)]; poles = [[-1, .1, .3], [1, .1, .3]]; head = [.2, 0, 0]; spine = [.02, 0, 0]; club = [Math.sin(yaw)*.3 + .3, -1, Math.cos(yaw)*.3]; }
  else if (k === 'away'){ /* turns away, head down, club dragging */
    const c = smooth(.7, 1.6, t); yawX = 1.1*c; arms = [[-.22, -.4, 0], L0]; poles = [[-.8, -.3, .2], [.6, -.3, -.7]]; head = [.5*c, 0, 0]; spine = [.12, 0, 0]; club = [-Math.sin(yaw)*.6, -.8, -Math.cos(yaw)*.6]; }
  else if (k === 'hands'){ const c = clamp((t - .55)/.3, 0, 1); arms = [mixA(R0, [-.09, .58, -.02], c), mixA(L0, [.1, .58, -.02], c)]; poles = [[-1, .4, .2], [1, .4, .2]]; head = [-.3*c, 0, 0]; club = [-Math.sin(yaw)*.6, -.6, -Math.cos(yaw)*.6]; }
  /* ease out of the address grip */
  arms = arms.map((a, i) => mixA(grip[i], a, w)); spine = mixA([.45, 0, 0], spine, w); chest = mixA([.1, 0, 0], chest, w); head = mixA([.5, 0, 0], head, u);
  freePose({root, yaw:yaw + yawX, arms, poles, club, head, spine, chest, hipY: k === 'ace' ? hipY : hipY*w, legs}); }
/* reading the putt: crouched behind the ball, off the line so the camera still sees it */
function readPose(t){
  const T = GS.T, B = S.ball, rx = -T[1], rz = T[0], x = B[0] - T[0]*1.6 + rx*.25, z = B[2] - T[1]*1.6 + rz*.25, yaw = Math.atan2(H.pin[0] - x, H.pin[1] - z); /* crouched on the line behind the ball, reading it to the hole */
  const bob = Math.sin(t*1.3)*.02;
  freePose({root:[x, H.height(x, z), z], yaw, hipY:-.47 + bob, hips:[.3, 0, 0], spine:[.32, 0, 0], chest:[.1, 0, 0], head:[-.12, .1*Math.sin(t*.6), 0],
    legs:[{th:-1.5, kb:2.15, ab:.2, out:0, ank:-.62}, {th:-1.45, kb:2.1, ab:.2, out:0, ank:-.6}],
    arms:[[-.11, -.34, .4], [.13, -.33, .42]], poles:[[-.8, -.5, .1], [.8, -.5, .1]], club:[Math.sin(yaw)*.2, -1, Math.cos(yaw)*.2]}); }
const REACT_VAR = {pump:['pump', 'point', 'yes'], tip:['tip', 'wave'], slump:['slump', 'hips', 'away'], arms:['arms', 'dbl']}; let REACT_LAST = {};
function react(k){ const v = window.__noVar ? null : REACT_VAR[k]; let pick = k; if (v){ do { pick = v[Math.floor(Math.random()*v.length)]; } while (v.length > 1 && pick === REACT_LAST[k]); REACT_LAST[k] = pick; }
  REACT = {k:pick, t0:performance.now()}; }
window.__react = k => react(k);

/* ======================= stats =======================
   Per hole: fairway hit (par 4s and 5s), green in regulation, putts. Kept for the round and for your career. */
function stNew(){ S.st = {fw:null, green:null, putts:0, sand:false}; }
function stShot(lie, wasPutt, firstFromTee){ if (!S.st) stNew();
  if (wasPutt) S.st.putts++;
  if (firstFromTee && H.par >= 4) S.st.fw = lie === 1;
  if (lie === 3) S.st.sand = true;
  if (lie === 2 && S.st.green == null) S.st.green = S.strokes; }
function stHole(){ if (!S.st) stNew(); const st = S.st, gir = (st.green != null ? st.green : S.strokes) <= H.par - 2;
  ROUND.st = ROUND.st || []; ROUND.st[ROUND.hole] = {fw:st.fw, gir, putts:st.putts, sand:st.sand}; }
function stSum(R){ const L = (R.st || []).filter(Boolean), o = {fw:0, fwN:0, gir:0, girN:L.length, putts:0, holes:L.length};
  for (const h of L){ if (h.fw != null){ o.fwN++; if (h.fw) o.fw++; } if (h.gir) o.gir++; o.putts += h.putts; } return o; }
function stLife(){ return store.get('stats', {rounds:0, holes:0, toPar:0, strokes:0, fw:0, fwN:0, gir:0, girN:0, putts:0, eagles:0, birdies:0, pars:0, bogeys:0, worse:0, best18:null, best9:null}); }
function stRecord(){ const R = ROUND, s = stSum(R), L = stLife(); let tp = 0, tot = 0;
  R.scores.forEach((sc, i) => { if (sc == null) return; const d = sc - R.pars[i]; tp += d; tot += sc; if (d <= -2) L.eagles++; else if (d === -1) L.birdies++; else if (d === 0) L.pars++; else if (d === 1) L.bogeys++; else L.worse++; });
  L.rounds++; L.holes += s.holes; L.toPar += tp; L.strokes += tot; L.fw += s.fw; L.fwN += s.fwN; L.gir += s.gir; L.girN += s.girN; L.putts += s.putts;
  const k = R.pars.length >= 18 ? 'best18' : 'best9'; if (R.pars.length === 18 || R.pars.length === 9){ if (L[k] == null || tp < L[k]) L[k] = tp; }
  store.set('stats', L); return L; }
const pct = (a, b) => b ? Math.round(a/b*100) + '%' : '–';
function stRoundHTML(){ const s = stSum(ROUND); return `<div class="stg"><div><b>${s.fw}/${s.fwN}</b><small>Fairways</small></div><div><b>${s.gir}/${s.girN}</b><small>Greens in reg.</small></div><div><b>${s.putts}</b><small>Putts</small></div><div><b>${s.holes ? (s.putts/s.holes).toFixed(1) : '–'}</b><small>Putts / hole</small></div></div>`; }
function stLifeHTML(){ const L = stLife(); if (!L.rounds) return '<p class="sub">Finish a round and your stats show up here.</p>';
  const avg18 = L.holes ? (L.toPar/L.holes*18) : 0, f = v => (v > 0 ? '+' : '') + v.toFixed(1), bt = v => v == null ? '–' : v === 0 ? 'E' : (v > 0 ? '+' : '') + v;
  return `<div class="stg"><div><b>${L.rounds}</b><small>Rounds</small></div><div><b>${f(avg18)}</b><small>Avg per 18</small></div><div><b>${bt(L.best18)}</b><small>Best 18</small></div><div><b>${bt(L.best9)}</b><small>Best 9</small></div>
    <div><b>${pct(L.fw, L.fwN)}</b><small>Fairways</small></div><div><b>${pct(L.gir, L.girN)}</b><small>Greens in reg.</small></div><div><b>${L.holes ? (L.putts/L.holes).toFixed(2) : '–'}</b><small>Putts / hole</small></div><div><b>${L.birdies + L.eagles}</b><small>Birdies +</small></div></div>
    <table class="sc"><tr><th>Eagles</th><th>Birdies</th><th>Pars</th><th>Bogeys</th><th>Worse</th></tr><tr><td class="g">${L.eagles}</td><td class="g">${L.birdies}</td><td class="e">${L.pars}</td><td class="b">${L.bogeys}</td><td class="b">${L.worse}</td></tr></table>`; }
function scoreTableFull(){ const P = ROUND.pars, n = P.length, rows = [], st = ROUND.st || [];
  for (let k=0;k<n;k+=9){ const idx = [...Array(Math.min(9, n - k)).keys()].map(i => i + k), sub = a => a.reduce((x, y) => x + y, 0);
    const sc = idx.map(i => ROUND.scores[i]), done = sc.filter(s => s != null);
    rows.push(`<tr><th>Hole</th>${idx.map(i => `<th>${i+1}</th>`).join('')}<th>${k ? 'In' : 'Out'}</th></tr><tr><th>Par</th>${idx.map(i => `<td>${P[i]}</td>`).join('')}<td>${sub(idx.map(i => P[i]))}</td></tr>`
      + `<tr><th>Score</th>${idx.map(i => { const s = ROUND.scores[i]; if (s == null) return `<td>${i === ROUND.hole && inRound() ? '▸' : '·'}</td>`; const d = s - P[i]; return `<td class="${d < 0 ? 'g' : d > 0 ? 'b' : 'e'}"><span class="${d <= -2 ? 'c2' : d === -1 ? 'c1' : d === 1 ? 'q1' : d >= 2 ? 'q2' : ''}">${s}</span></td>`; }).join('')}<td>${done.length ? sub(done) : ''}</td></tr>`
      + `<tr class="mini"><th>Putts</th>${idx.map(i => `<td>${st[i] ? st[i].putts : ''}</td>`).join('')}<td></td></tr>`); }
  return rows.join(''); }
function cardOpen(){ $('scT').textContent = `${ROUND.course ? COURSES[ROUND.course]?.n || 'Scorecard' : 'Scorecard'}`; const {t, n} = toPar(); $('scS').textContent = n ? `${parTxt(t)} through ${n}` : 'No holes played yet';
  $('scCard').innerHTML = scoreTableFull(); $('scStats').innerHTML = stRoundHTML(); $('scoreM').classList.remove('hide'); }

/* ======================= replays =======================
   Great shots play again from a TV angle, a little slower: holed shots, long putts that drop, and approaches stiff to the pin.
   Anything waiting to happen (the next shot, the next hole) waits for the replay to finish. */
let REPLAY = null;
let HOLDU = 0; /* a celebration holds the next hole until it is done */
function later(fn, ms){ setTimeout(function go(){ if (REPLAY){ const f = REPLAY.after; REPLAY.after = f ? () => { f(); fn(); } : fn; } else if (performance.now() < HOLDU) setTimeout(go, HOLDU - performance.now() + 20); else if (PAUSED) setTimeout(go, 250); else fn(); }, ms); }
function replayWorthy(res){ if (!shot || !shot.sim) return false; if (window.__rpAny) return true; const sim = shot.sim, L = sim.pts[sim.pts.length - 1], dp = Math.hypot(H.pin[0] - L[0], H.pin[1] - L[2]), dist = Math.hypot(L[0] - shot.start[0], L[2] - shot.start[2]);
  if (res.type === 'holed') return !shot.putt || (dist > 4.5 && S.strokes <= H.par); return !shot.putt && dp < 3.2 && dist > 25; }
function replayStart(){ if (!shot || REPLAY) return; const sh = shot;
  REPLAY = {t: sh.putt ? -.5 : VIEW !== 'tv' ? -.3 : -.9, end:sh.sim.T + (sh.putt ? .9 : 1.2), after:null, t0:sh.t, cut:sh.cutDone};
  /* the replay shows the shot as it happened: nobody is celebrating yet, they do that once it is over */
  if (CELE){ REPLAY.cele = CELE.lvl; CELE = null; confettiStop(); }
  sh.cutDone = false; placeGolfer(sh.start, sh.T, sh.club, sh.putt); ballM.visible = true; tracer.visible = !sh.putt;
  camC.p.copy(sh.cam0); camT.p.copy(sh.cam0); camMode = 'flight';
  $('replayTag').classList.remove('hide'); $('skip').classList.remove('hide'); }
/* the replay runs the same TV cameras as the live shot, slowed down through the strike and the flight */
function replayTick(dt){ const R = REPLAY, sh = shot; R.t += dt*(R.slow || 1)*(sh.putt ? .8 : R.t < 1.6 ? .5 : .85);
  const tt = Math.max(0, R.t); sh.t = tt; camMode = 'flight';
  if (R.t < 0){ const x = clamp(1 + R.t/(sh.putt ? .5 : .9), 0, 1); golferPose(x < .45 ? swingAt('back', 1, sh.p, sh.putt) : swingAt('down', (x - .45)/.55, sh.p, sh.putt)); }
  else golferPose(swingAt('follow', clamp(tt/(sh.putt ? .7 : 1), 0, 1), sh.p, sh.putt, sh.kind));
  const p = R.t < 0 ? sh.start : ballAt(tt); ballM.position.set(p[0], p[1], p[2]); if (!sh.putt) drawTracer(sh.sim.pts, tt);
  if (R.t > R.end) replayEnd(); }
function replayEnd(){ const R = REPLAY; if (!R) return; REPLAY = null; $('replayTag').classList.add('hide'); $('replayTag').textContent = '▶ REPLAY'; $('skip').classList.add('hide');
  const L = shot.sim.pts[shot.sim.pts.length - 1]; ballM.position.set(L[0], L[1], L[2]); 
  shot.t = R.t0; shot.cutDone = R.cut; camMode = 'caddie'; if (R.cele && mode === 'holed') celebrate(R.cele); if (R.after) later(R.after, 0); }
$('skip').addEventListener('click', () => { if (REPLAY) replayEnd(); });

/* ======================= live leaderboard =======================
   Tournament rounds show a TV-style board: after each hole for a few seconds, on the hole card, and from the pause menu. */
function lbRows(){ const C = ROUND?.career; if (!C) return null; const n = ROUND.scores.filter(s => s != null).length, N = ROUND.pars.length;
  let you = 0; ROUND.scores.forEach((s, i) => { if (s != null) you += s - ROUND.pars[i]; });
  const L = C.fs.map(f => ({n:f.n, s:(f.t0 || 0) + Math.round(f.s*n/N + (f.jit || 0)*(1 - n/N)*(n ? 1 : 0)), you:false}));
  L.push({n:'Your player', s:(C.you0 || 0) + you, you:true}); L.sort((a, b) => a.s - b.s || (a.you ? -1 : b.you ? 1 : 0));
  let p = 0, last = null; L.forEach((r, i) => { if (r.s !== last){ p = i + 1; last = r.s; } r.p = p; });
  L.forEach(r => r.t = L.filter(x => x.s === r.s).length > 1); return {L, thru:n, N}; }
function lbHTML(full){ const R = lbRows(); if (!R) return ''; const {L, thru, N} = R, yi = L.findIndex(r => r.you), show = full ? L : L.slice(0, 5);
  const row = r => `<tr class="${r.you ? 'me' : ''}"><td>${r.t ? 'T' : ''}${r.p}</td><td>${r.n}</td><td class="${r.s < 0 ? 'g' : r.s > 0 ? 'b' : ''}">${r.s === 0 ? 'E' : (r.s > 0 ? '+' : '') + r.s}</td><td>${thru === N ? 'F' : thru || '–'}</td></tr>`;
  let h = show.map(row).join(''); if (!full && yi >= 5) h += `<tr class="gap"><td colspan="4">···</td></tr>` + row(L[yi]);
  return `<div class="lbh"><b>${ROUND.career.name}</b><small>${ROUND.career.rounds > 1 ? 'ROUND ' + (ROUND.career.rnd + 1) + ' · ' : ''}LEADERBOARD</small></div><table>${h}</table>`; }
let lbTimer = 0;
function lbShow(ms = 6000){ const el = $('lb'); const h = lbHTML(false); if (!h) return; el.innerHTML = h; el.classList.remove('hide'); clearTimeout(lbTimer); lbTimer = setTimeout(() => el.classList.add('hide'), ms); }
function lbOpen(){ const h = lbHTML(true); if (!h) return; $('lbFull').innerHTML = h; $('lbM').classList.remove('hide'); }

/* ======================= the caddie (you) and the walk-up =======================
   Before each full shot the golfer walks the last few steps to his ball and the caddie sets the bag down beside him.
   Tap to skip. The caddie stays with the bag while you line the shot up. */
const caddieA = (() => { const [cv, cx] = mkC(256, 256); cx.clearRect(0, 0, 256, 256); cx.fillStyle = '#1f5a33'; cx.font = '700 150px Teko, Barlow, sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText('7', 128, 140);
  cx.font = '700 40px Barlow, sans-serif'; cx.fillText('CADDIE', 128, 36); const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const a = new Athlete({style:'golf', build:1.03, muscle:.8, h:1.79, skin:'#9a6644', top:'#f4f4ee', sleeve:'#1f5a33', bottom:'#c2b28a', shoe:'#3b3934', collar:'#1f5a33', belt:'#4a3424', stubble:.5, hair:{style:'short', color:'#17110c'}, res:.0135, numTex:tex});
  a.root.traverse(o => { if (o.isMesh){ o.castShadow = true; o.receiveShadow = true; } });
  const capM = new THREE.MeshStandardMaterial({color:'#1f5a33', roughness:.8}), cap = new THREE.Mesh(new THREE.SphereGeometry(.094, 20, 10, 0, Math.PI*2, 0, Math.PI/2), capM);
  cap.scale.set(1, .74, 1.08); cap.position.set(0, .118, .0); cap.castShadow = true; a.B.head.add(cap);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(.085, .085, .008, 16, 1, false, -Math.PI/2, Math.PI), capM); brim.scale.set(.92, 1, 1.05); brim.position.set(0, .12, .07); brim.rotation.x = .16; a.B.head.add(brim);
  a.root.visible = false; scene.add(a.root); return a; })();
let walkOn = store.get('walk', true), WALK = null;
/* one walking stride: phase f in radians; returns legs, arm swing and hip bob for Athlete.pose */
function gait(f, amp = 1){ const s = Math.sin(f), c = Math.cos(f), leg = (s, c) => ({th:-.4*s*amp, kb:.1 + .62*Math.max(0, c)*amp*Math.max(0, -s + .4), ab:.05, out:0, ank:.15*s*amp});
  /* hips turn with the forward leg and the shoulders turn against them, with a little hip drop: a body, not a board */
  return {legs:[leg(s, c), leg(-s, -c)], arm:s*amp, bob:-.03*Math.abs(Math.cos(f))*amp, hy:.11*s*amp, cy:-.15*s*amp, roll:.035*c*amp}; }
function caddieStand(x, z, yaw, t = 0){ const y = H.height(x, z);
  caddieA.pose({x, y, z, yaw, hipY:-.01 + Math.sin(t*1.6)*.004, hips:[.02, 0, 0], spine:[.05, 0, 0], chest:[.03, 0, 0], head:[.08, .25*Math.sin(t*.35), 0],
    legs:[{th:-.03, kb:.1, ab:.07}, {th:.03, kb:.06, ab:.06}], arms:[{t:[-.21, -.36, .05], pole:[-.6, -.3, -.7]}, {t:[.2, -.37, .05], pole:[.6, -.3, -.7]}]}); }
function bagSpot(B, T){ const rx = -T[1], rz = T[0], bb = 6.1, bs = 1.9; return [B[0] - T[0]*bb - rx*bs, B[2] - T[1]*bb - rz*bs]; }
function caddiePlace(B, T, t){ if (!caddieA.root.visible || WALK) return; const [bx, bz] = bagSpot(B, T), rx = -T[1], rz = T[0];
  /* on the green he reads from well behind the golfer and off to the side, so his eyes see the line, not the golfer's back */
  if (S && S.putt){ const x = B[0] - T[0]*3.6 - rx*1.4, z = B[2] - T[1]*3.6 - rz*1.4; caddieStand(x, z, Math.atan2(H.pin[0] - x, H.pin[1] - z), t); return; }
  caddieStand(bx - rx*.55, bz - rz*.55, Math.atan2(T[0], T[1]) + .35, t); }
function walkWanted(){ return !(ROUND && (ROUND.range || ROUND.hio || ROUND.lg)) && VIEW === 'tv' && walkOn && !S.putt && S.ball && H && mode !== 'holed'; }
function walkStart(done){ const B = S.ball, T = shotDir(), rx = -T[1], rz = T[0], end = GS.root.slice();
  const sG = [end[0] - T[0]*3.6 - rx*.7, end[2] - T[1]*3.6 - rz*.7], [bx, bz] = bagSpot(B, T), cEnd = [bx - rx*.55, bz - rz*.55], sC = [cEnd[0] - T[0]*2.4 - rx*.9, cEnd[1] - T[1]*2.4 - rz*.9];
  WALK = {t:0, dur:2.9, sG, eG:[end[0], end[2]], sC, eC:cEnd, T, done, bag:[bx, bz]};
  mode = 'walk'; hideCard(); aimVis(false); caddieA.root.visible = true; bag.visible = true;
  /* camera: in front of the golfer, off to his left, looking back up the path so the ball sits in the foreground */
  const cpx = B[0] + T[0]*4.2 - rx*3.4, cpz = B[2] + T[1]*4.2 - rz*3.4; camT.p.set(cpx, Math.max(H.height(cpx, cpz), B[1]) + 1.45, cpz);
  const lx = end[0] - T[0]*1.6, lz = end[2] - T[1]*1.6; camT.l.set(lx, H.height(lx, lz) + 1.05, lz); camC.p.copy(camT.p); camC.l.copy(camT.l); camMode = 'walk';
  $('skip').classList.remove('hide'); }
function walkTick(dt, now){ const W = WALK; W.t = window.__wt ?? W.t + dt; const T = W.T, u = clamp(W.t/(W.dur - .4), 0, 1), e = u*u*(3 - 2*u)*.2 + u*.8;
  const yawT = Math.atan2(T[0], T[1]), yawA = Math.atan2(-T[1], T[0]);
  /* golfer: walks in carrying the club, then turns into address */
  { const x = lerp(W.sG[0], W.eG[0], e), z = lerp(W.sG[1], W.eG[1], e), dist = Math.hypot(W.eG[0] - W.sG[0], W.eG[1] - W.sG[1])*e, gt = gait(dist/.74*Math.PI, 1 - smooth(.82, 1, u));
    const yawW = Math.atan2(W.eG[0] - W.sG[0], W.eG[1] - W.sG[1]), turn = smooth(.78, 1, u), yaw = yawW + (((yawA - yawW + Math.PI*3) % (Math.PI*2)) - Math.PI)*turn;
    if (u < 1){ const fr = Math.max(0, -gt.arm); /* the free right arm swings and bends a little coming forward; the club trails low behind, off the grass */
      freePose({root:[x, H.height(x, z), z], yaw, hipY:gt.bob, hips:[.03, gt.hy, gt.roll], spine:[.06, -gt.hy*.4, 0], chest:[.03, gt.cy, 0], head:[.12, -gt.cy*.6, 0], legs:gt.legs,
        arms:[[-.23, -.5 + .07*fr, .07 - .17*gt.arm], [.2, -.5, .1 + .08*gt.arm]], club:[-Math.sin(yaw)*.95, -.28, -Math.cos(yaw)*.95]}); }
    else golferPose(swingAt('addr')); }
  /* caddie: bag on the shoulder, sets it down at the end */
  { const cu = clamp(W.t/(W.dur - .7), 0, 1), ce = cu*.85 + cu*cu*(3 - 2*cu)*.15, x = lerp(W.sC[0], W.eC[0], ce), z = lerp(W.sC[1], W.eC[1], ce);
    const dist = Math.hypot(W.eC[0] - W.sC[0], W.eC[1] - W.sC[1])*ce, gt = gait(dist/.7*Math.PI + 1, 1 - smooth(.85, 1, cu)), yaw = Math.atan2(W.eC[0] - W.sC[0], W.eC[1] - W.sC[1]);
    const down = smooth(.0, .7, W.t - (W.dur - .75));
    if (cu < 1 || down < 1){ caddieA.pose({x, y:H.height(x, z), z, yaw, hipY:gt.bob - .12*Math.sin(down*Math.PI), hips:[.04 + .3*Math.sin(down*Math.PI), gt.hy*.8, gt.roll], spine:[.08, -gt.hy*.3, 0], chest:[.04, gt.cy*.6, 0], head:[.1, -gt.cy*.4, 0], legs:gt.legs,
        arms:[{t:[-.13, -.06 - .3*down, .13 + .12*down], pole:[-.6, -.6, -.3]}, {t:[.19, -.37 + .06*Math.max(0, gt.arm), .08 + .22*gt.arm], pole:[.6, -.3, -.7]}]});
      /* the bag hangs off the right shoulder, then is planted at its spot */
      const sh = caddieA.B.R_up.getWorldPosition(V3()), fw = V3(Math.sin(yaw), 0, Math.cos(yaw)), rgt = V3(-fw.z, 0, fw.x);
      const carry = sh.clone().addScaledVector(rgt, -.1).addScaledVector(fw, -.16).add(V3(0, -.72, 0)), spot = V3(W.bag[0], H.height(W.bag[0], W.bag[1]), W.bag[1]);
      bag.position.copy(carry.lerp(spot, down)); bag.rotation.set(0, yaw, lerp(.55, .2, down), 'YXZ'); }
    else caddiePlace(S.ball, T, now/1000); }
  if (W.t >= W.dur) walkEnd(); }
function walkEnd(){ const W = WALK; if (!W) return; WALK = null; $('skip').classList.add('hide'); golferPose(swingAt('addr')); mode = 'aim'; camMode = 'caddie';
  caddiePlace(S.ball, W.T, 0); W.done && W.done(); }
$('skip').addEventListener('click', () => { if (WALK) walkEnd(); });
canvas.addEventListener('pointerdown', () => { if (WALK && WALK.t > .3) walkEnd(); });
window.__walk = () => WALK; window.__walkStart = walkStart;

/* ======================= first-person views =======================
   'tv' = broadcast cameras; 'golfer' = through his eyes; 'caddie' = through yours, standing at the bag.
   Pure camera work: no extra geometry, so it costs nothing on slow phones. */
let VIEW = store.get('view', 'tv'); const VIEWS = {tv:'TV', golfer:"Golfer's eyes", caddie:"Caddie's eyes"};
const FP = {eye:new THREE.Vector3(), look:new THREE.Vector3(), on:false, hid:null, fov:0, ballSeen:0};
const fpV = new THREE.Vector3(), fpV2 = new THREE.Vector3(), fpE = new THREE.Vector3();
function fpActive(){ return VIEW !== 'tv' && S && H && !WALK && (camMode === 'caddie' || camMode === 'flight') && ['aim', 'address', 'flight', 'roll', 'wait'].includes(mode); }
function fpHide(who){ if (FP.hid === who) return; fpShowAll(); FP.hid = who; if (!who) return;
  const A = who === 'caddie' ? caddieA : golfer; A.root.traverse(o => { if (o.isMesh && o.visible){ (FP.hidList || (FP.hidList = [])).push(o); o.visible = false; } });
  if (who === 'golferF') return; /* full swings: his own legs and arms would fill the view, so you see just the club (a separate model) and the ball */
  /* 'golfer': his body this close to the lens looks blocky, so like the full swing you see the club and his hands on the grip (separate models) and the ball */ }
function fpShowAll(){ if (FP.hidList) for (const o of FP.hidList) o.visible = true; FP.hidList = null; FP.hid = null; }
/* eye point: just in front of the face, from the head bone */
function eyeOf(A, fwd){ return A.B.head.localToWorld(fpE.set(0, .055, fwd)); }
function fpCam(dt){ const RP = REPLAY && shot, B = RP ? shot.start : S.ball, T = RP ? shot.T : shotDir(), a = RP ? [shot.start[0] + shot.T[0]*60, shot.start[2] + shot.T[1]*60] : S.aim || H.pin, flying = RP ? REPLAY.t > .02 : mode === 'flight' || mode === 'roll' || mode === 'wait';
  const golferV = VIEW === 'golfer'; fpHide(golferV ? (S.putt && !(RP && shot.putt === false) ? 'golfer' : (!RP && (mode === 'aim' || (mode === 'address' && SWG.ph === 'addr'))) ? 'golfer' : (RP && shot.putt) ? 'golfer' : 'golferF') : 'caddie');
  if (!golferV){ caddieA.root.visible = true; caddiePlace(B, T, performance.now()/1000); bag.visible = false; /* the bag stands right at your hip: from your own eyes it would fill the corner of the screen */ }
  golfer.root.updateMatrixWorld(true); caddieA.root.updateMatrixWorld(true);
  const e = eyeOf(golferV ? golfer : caddieA, golferV ? .07 : .12); treeClear(e.x, e.z);
  /* what you look at */
  const by = B[1], ax = a[0], az = a[1], ay = H.height(ax, az);
  if (!flying){ const ad = Math.hypot(ax - B[0], az - B[2]);
    if (golferV){ /* over the ball: eyes on the ball, glancing to the target while you set up */
      const glance = mode === 'aim' ? 1 : 0, w = S.putt ? .5 : .62, far = Math.min(ad, S.putt ? ad : 160);
      fpV2.set(lerp(B[0], B[0] + T[0]*far, w*glance), lerp(by, ay + (S.putt ? 0 : 1), w*glance), lerp(B[2], B[2] + T[1]*far, w*glance));
      if (!glance){ /* look a little up the shaft so your hands and the grip are in the picture, not just the ball */ const hL = golfer.B.L_hand.getWorldPosition(fpE.clone()), k = S.putt ? .2 : .3; fpV2.lerp(hL, k); } }
    else { const far = Math.min(ad, S.putt ? ad : 140), w = S.putt ? .45 : .3; fpV2.set(lerp(B[0], B[0] + T[0]*far, w), lerp(by + .6, ay, w), lerp(B[2], B[2] + T[1]*far, w)); } }
  else { /* follow the ball like a person would: eyes lead it a little toward where it is going */
    const p = shot ? ballAt(Math.max(0, shot.t)) : B, L = shot && shot.sim.landed ? shot.sim.landed : [p[0], p[2]]; const lead = shot && !shot.putt ? .12 : .3;
    fpV2.set(lerp(p[0], L[0], lead), lerp(p[1], H.height(L[0], L[1]), lead*.5), lerp(p[2], L[1], lead)); }
  /* your own head turn on top (drag to look around) */
  { const d = fpV.copy(fpV2).sub(e), L = d.length(), yaw = Math.atan2(d.x, d.z) + look.yaw, pit = Math.atan2(d.y, Math.hypot(d.x, d.z)) + look.pitch;
    void L; fpV2.set(e.x + Math.sin(yaw)*Math.cos(pit)*10, e.y + Math.sin(pit)*10, e.z + Math.cos(yaw)*Math.cos(pit)*10); } /* a fixed 10 m look point: the head turns smoothly instead of sliding along the ground */
  if (camC.l.distanceTo(camC.p) < 2 || Math.abs(camC.l.distanceTo(camC.p) - 10) > 3) camC.l.copy(camC.p).add(fpV.copy(camC.l).sub(camC.p).normalize().multiplyScalar(10));
  const jump = camC.p.distanceTo(e) > 4; camT.p.copy(e); camT.l.copy(fpV2);
  /* eyes move fast, the head turns a little slower; no smoothing on a jump to a new shot */
  const kp = jump ? 1 : 1 - Math.exp(-dt*(golferV ? 18 : 10)), kl = jump ? 1 : 1 - Math.exp(-dt*(flying ? 7 : 5));
  camC.p.lerp(camT.p, kp); camC.l.lerp(camT.l, kl);
  /* a touch wider at address so the ball and the target both fit; normal eyesight while you watch it fly */
  const f0 = innerWidth < innerHeight ? 62 : 46, fov = flying ? f0*.92 : f0*(golferV && !S.putt ? 1.12 : 1.04);
  FP.fov = FP.fov ? lerp(FP.fov, fov, 1 - Math.exp(-dt*3)) : fov; if (Math.abs(cam.fov - FP.fov) > .05){ cam.fov = FP.fov; cam.updateProjectionMatrix(); } }
function fpOff(){ if (!FP.on) return; FP.on = false; treeClear(null); fpShowAll(); if (S && caddieA.root.visible) bag.visible = true; const f0 = innerWidth < innerHeight ? 62 : 46; cam.fov = f0; FP.fov = 0; cam.updateProjectionMatrix(); }
function viewSet(v){ VIEW = v; store.set('view', v); const b = $('view'); if (b) b.dataset.v = v; if (v === 'tv') fpOff(); if (typeof pauseLbls === 'function' && $('pView')) $('pView').textContent = 'Camera: ' + VIEWS[v]; }
function viewNext(){ const ks = Object.keys(VIEWS); viewSet(ks[(ks.indexOf(VIEW) + 1) % ks.length]); look.yaw = look.pitch = 0; callout(VIEWS[VIEW], '', 'gold'); }

/* ======================= caddie club advice =======================
   Picks the club for the shot you've chosen (shape, height, swing) by flying it with the hole's wind and the
   change in height to the target. Says how much to aim off for the wind and whether trees block the line.
   Easy: the club is switched for you. Normal: tap the tip to take it. Pro: no tip. */
function cadFly(c, spec, shp, tgtEl){
  const lf = lieFactor(S.lie, c, 1e9), v = speedFor(c, spec)*Math.pow(lf.c, .78), la = (c.la + (spec.la || 0) + lf.la)*Math.PI/180, rpm = shotRpm(c, spec)*lf.sp;
  const yaw = shp.t ? shapeAim(v, la, rpm, shp.t)[0] : 0, T = shotDir(), L = [-T[1], T[0]], Wv = (H.wind.v || [0, 0]).map(x => x*((S.cadErr && S.cadErr.w) || 1)), wA = Wv[0]*T[0] + Wv[1]*T[1], wL = Wv[0]*L[0] + Wv[1]*L[1];
  let x = 0, y = 0, z = 0, vx = v*Math.cos(la)*Math.cos(yaw), vy = v*Math.sin(la), vz = v*Math.cos(la)*Math.sin(yaw), w = RPS(rpm), t = 0; const dt = 1/120, pts = [];
  while (t < 15){ const f = clamp(.45 + y/35, .45, 1.15), a = aeroAcc(vx - wA*f, vy, vz - wL*f, w, shp.t || 0);
    vx += a[0]*dt; vy += a[1]*dt; vz += a[2]*dt; x += vx*dt; y += vy*dt; z += vz*dt; t += dt; w *= Math.exp(-dt/AERO.tau);
    if (((t*120) | 0) % 6 === 0) pts.push([x, y, z]); if (vy < 0 && y < tgtEl) break; }
  return {carry:x, side:z, pts}; }
function cadBlocked(fl){ if (!H.treeGrid) return false; const B = S.ball, T = shotDir(), L = [-T[1], T[0]];
  for (const [x, y, z] of fl.pts){ if (x < 4) continue; const wx = B[0] + T[0]*x + L[0]*z, wz = B[2] + T[1]*x + L[1]*z, wy = B[1] + y, tk = H.treeGrid.get(Math.floor(wx/10) + ',' + Math.floor(wz/10)); if (!tk) continue;
    for (const tr of tk){ const top = tr.y + (tr.kind ? 14 : 11)*tr.s, base = tr.y + (tr.kind ? 2.5 : 3.2)*tr.s; if (wy > top || wy < tr.y) continue; const rad = wy < base ? .45*tr.s : (tr.kind ? 3 : 4.2)*tr.s*.8; if (Math.hypot(wx - tr.x, wz - tr.z) < rad) return true; } }
  return false; }
function cadAdvice(){ if (!S || S.putt || !H || diff === 'pro' || S.lie === 3 && S.swing.k === 'splash') return null;
  const B = S.ball, a = S.aim || [H.pin[0], H.pin[1]], tgt = Math.hypot(a[0] - B[0], a[1] - B[2])*(1 + ((S.cadErr && S.cadErr.d) || 0)), el = H.height(a[0], a[1]) - (B[1] - BR), spec = curSpec(), shp = S.shape || SHAPES[0];
  const SHORT = ['half', 'chip', 'bump', 'flop', 'splash', 'punch'].includes(S.swing.k);
  const ok = c => !c.putter && !(c.k === 'Dr' && S.lie !== 5) && (!SHORT || c === S.club); let best = null, bf = null;
  /* a club that would come down in sand or water, or just past it on the lip, is never the call while a safe one is close */
  const cost = f => Math.abs(f.carry - tgt) + (ezCarryNeed({land:f.carry}) != null ? 40 : 0);
  for (const c of CLUBS){ if (!ok(c)) continue; const f = cadFly(c, spec, shp, el); if (!best || cost(f) < cost(bf)){ best = c; bf = f; } }
  if (ezOn()){ const P = ezPlan(); if (P){ best = P.club; bf = cadFly(best, spec, shp, el); } }
  if (!best) return null;
  const cur = best === S.club ? bf : cadFly(S.club, spec, shp, el), aimOff = -cur.side, blocked = cadBlocked(cur);
  let alt = null; if (blocked){ for (const s of SHAPES){ if (s === shp) continue; const f = cadFly(S.club, spec, s, el); if (!cadBlocked(f)){ alt = s; break; } }
    if (!alt && !FIXH.includes(S.swing.k)){ const lo = shotSpec(S.swing, HEIGHTS[0]); if (!cadBlocked(cadFly(S.club, lo, shp, el))) alt = HEIGHTS[0]; } }
  return {club:best, plays:bf.carry, tgt, aimOff, blocked, alt, curCarry:cur.carry}; }
const clubWord = c => c.n.replace(/^(\d)\s*iron$/i, '$1-iron');
function cadShow(){ const el = $('cadTip'); if (!el) return; const mk = shortMark(), A = cadAdvice(); if (!A && mk){ el.classList.remove('hide'); el.textContent = `The yellow mark is set for ${Math.round(Math.hypot((S.aim || H.pin)[0] - S.ball[0], (S.aim || H.pin)[1] - S.ball[2])*YD)} yds`; el.dataset.k = ''; el.dataset.off = 0; el.dataset.alt = ''; return; } if (!A){ el.classList.add('hide'); return; } el.classList.remove('hide');
  const shp = S.shape || SHAPES[0], ht = S.height || HEIGHTS[1], what = [ht.k !== 'mid' && !FIXH.includes(S.swing.k) ? ht.n.toLowerCase() : '', shp.t ? shp.n.toLowerCase() : '', S.swing.k !== 'full' ? S.swing.n.toLowerCase() : ''].filter(Boolean).join(' ') || 'stock shot';
  const parts = []; if (A.club === S.club) parts.push(mk ? `✓ ${clubWord(A.club)} for this ${what}` : `✓ ${clubWord(A.club)} for this ${what}, carries ${Math.round(A.curCarry*YD)}`); else parts.push(`Caddie: ${clubWord(A.club)} for this ${what}, carries ${Math.round(A.plays*YD)}${diff === 'easy' ? '' : ' · tap'}`);
  const off = Math.round(A.aimOff*YD); if (Math.abs(off) >= 3) parts.push(S.windAim ? `aiming ${Math.abs(off)} yds ${off > 0 ? 'right' : 'left'} for the wind ✓` : `aim ${Math.abs(off)} yds ${off > 0 ? 'right' : 'left'} for the wind${diff === 'easy' ? '' : ' · tap'}`);
  if (mk) parts.push(`the yellow mark is set for ${Math.round(Math.hypot((S.aim || H.pin)[0] - S.ball[0], (S.aim || H.pin)[1] - S.ball[2])*YD)} yds`);
  if (ezOn()){ const P = ezPlan(), d = Math.round(Math.hypot((S.aim || H.pin)[0] - S.ball[0], (S.aim || H.pin)[1] - S.ball[2])*YD); parts.length = 0;
    parts.push(A.club === S.club ? `✓ ${clubWord(A.club)} for this ${what}` : `Caddie: ${clubWord(A.club)} for this ${what}`);
    parts.push(P && P.p ? `yellow mark set to finish at ${d} yds` : P && P.reach < P.tgt - 2 ? `out of reach: a full swing finishes about ${Math.round(P.reach*YD)} yds` : `full swing finishes about ${d} yds`);
    if (P && Math.abs(P.yaw) > .004) parts.push(`aimed for the ${shp.t ? 'curve' : 'wind'}${shp.t && Math.abs(Math.round(A.aimOff*YD)) >= 3 ? ' and wind' : ''} ✓`); }
  if (A.blocked) parts.push(A.alt ? `trees in the way: try a ${A.alt.n.toLowerCase()}${A.alt.la != null && !A.alt.t ? ' shot' : ''}` : 'trees in the way: punch out');
  el.textContent = parts.join(' · '); $('aimTip').textContent = $('aimTip').textContent.replace(/: carries \d+ with no wind\./, '.'); el.dataset.k = A.club.k; el.dataset.off = Math.abs(off) >= 3 ? A.aimOff : 0; el.dataset.alt = A.alt ? (A.alt.t != null ? 's:' + A.alt.k : 'h:' + A.alt.k) : ''; }
function cadApply(auto){ const A = cadAdvice(); if (!A) return false; if (A.club !== S.club){ S.club = A.club; placeGolfer(S.ball, shotDir(), S.club, S.putt); return true; } return false; }
$('cadTip').onclick = () => { const el = $('cadTip'); let ch = false; const c = CLUBS.find(c => c.k === el.dataset.k); if (c && c !== S.club){ S.club = c; placeGolfer(S.ball, shotDir(), S.club, S.putt); ch = true; }
  const off = parseFloat(el.dataset.off); if (off && !S.windAim){ S.windAim = true; ch = true; }
  const alt = el.dataset.alt; if (!ch && alt){ const [t, k] = alt.split(':'); if (t === 's') S.shape = SHAPES.find(s => s.k === k); else S.height = HEIGHTS.find(h => h.k === k); if (diff === 'easy') cadApply(); }
  showCard(); };
window.__cad = {cadFly, SHAPES, curSpec, lieFactor, speedFor, shotRpm, shapeAim, shotDir, simulate, BR};

function windYaw(){ if (ezOn()){ const P = ezPlan(); if (P) return P.yaw; } if (!S || S.putt || !S.windAim) return 0; const B = S.ball, a = S.aim || [H.pin[0], H.pin[1]]; if (Math.hypot(a[0] - B[0], a[1] - B[2]) < 45) return 0; const el = H.height(a[0], a[1]) - (B[1] - BR); const f = cadFly(S.club, curSpec(), S.shape || SHAPES[0], el); return f.carry > 5 ? clamp(Math.atan2(-f.side, f.carry), -.25, .25) : 0; }
window.__sc = () => showCard(); window.cadShow = cadShow; window.cadAdvice = cadAdvice;
window.windYaw = windYaw;
window.BK = BK;

/* ======================= short-game power =======================
   For chips, pitches, flops, bump-and-runs and splashes the yellow mark is set to the power that leaves the ball by
   the target (carry and roll, read off the real ball physics), on Easy and Normal. Pro keeps the stock mark. */
const SHORTK = ['half', 'chip', 'bump', 'flop', 'splash'];
function restAt(p){ const c = S.club, sw = curSpec(), shp = S.shape || SHAPES[0], B = S.ball, a = S.aim || [H.pin[0], H.pin[1]], dPin = Math.hypot(H.pin[0] - B[0], H.pin[1] - B[2]), lf = lieFactor(S.lie, c, dPin);
  const base = speedFor(c, sw)/Math.pow(sw.p, .82), sp = base*Math.pow(Math.max(.05, p), .82)*Math.pow(lf.c, .78), la = (c.la + (sw.la || 0) + lf.la + (1 - Math.min(1, p))*3)*Math.PI/180;
  const T = shotDir(), v = [T[0]*Math.cos(la)*sp, Math.sin(la)*sp, T[1]*Math.cos(la)*sp];
  const sim = simulate(H, [B[0], B[1], B[2]], v, {wind:H.wind.v || [0, 0], rpm:shotRpm(c, sw)*lf.sp, tilt:shp.t || 0, r:() => .5, noCup:true}), R = sim.res || {};
  const x = R.x ?? B[0], z = R.z ?? B[2]; return ((x - B[0])*T[0] + (z - B[2])*T[1]); }
function shortMark(){ S.markP = null; if (ezOn()){ const P = ezPlan(); S.markP = P && P.p; return S.markP; } if (!S || S.putt || diff === 'pro' || !SHORTK.includes(S.swing.k)) return null;
  const B = S.ball, a = S.aim || [H.pin[0], H.pin[1]], tgt = Math.hypot(a[0] - B[0], a[1] - B[2])*(1 + ((S.cadErr && S.cadErr.d) || 0)), hi = S.swing.p;
  const key = [S.club.k, S.swing.k, (S.height || {}).k, (S.shape || {}).k, a[0].toFixed(1), a[1].toFixed(1), B[0].toFixed(1), B[2].toFixed(1)].join('|'); if (S.mkKey === key) return S.markP = S.mkVal;
  let lo = .08, top = hi; if (restAt(top) < tgt){ S.mkKey = key; S.mkVal = null; return null; }
  for (let i=0;i<14;i++){ const m = (lo + top)/2; if (restAt(m) < tgt) lo = m; else top = m; }
  S.mkKey = key; S.mkVal = clamp((lo + top)/2, .08, hi); return S.markP = S.mkVal; }
window.shortMark = shortMark;
window.__startHole = i => startHole(i); window.__ROUND = () => ROUND;
window.__restAt = restAt;
window.__camObj = cam; window.__golfer = golfer;
window.__fp = () => ({FP, act:fpActive(), camMode, VIEW});
window.__bag = bag; window.__clubGs = clubGs;
window.__blades = () => blades;
window.__treeLOD = () => treeLOD; window.__tck = () => TREE_CKEY;
window.__scen = () => sceneryObjs.map(o => o.count);
window.__geo = {PALM_T, WALLB, BOULD};
window.__shot = () => shot;
window.__tp = () => targetP();
window.__setQ = q => setQuality(q);
window.__R = R;
window.__fanInfo = () => fanClumps.map(k => [k.hi.visible, k.hi.geometry.index ? k.hi.geometry.index.count/3 : k.hi.geometry.attributes.position.count/3, k.hi.count, Math.round(Math.hypot(cam.position.x - k.x, cam.position.z - k.z) - k.rad)]);

/* ======================= Easy: the perfect number =======================
   On Easy, for full swings (any shape, height or stinger/knockdown), the caddie flies the actual shot with the real
   ball physics: the club that gets there, the exact power for the yellow mark, and how far to aim off so draws, fades,
   hooks, slices and the wind all finish on the target. Hit the mark and it ends up where you aimed. */
const EZ_SHORT = ['half', 'chip', 'bump', 'flop', 'splash', 'punch'];
const ezOn = () => S && H && !S.putt && diff === 'easy' && !EZ_SHORT.includes(S.swing.k) && !(S.lie === 3 && S.swing.k === 'splash');
function ezFly(c, p, yw){ const sw = curSpec(), shp = S.shape || SHAPES[0], B = S.ball, dPin = Math.hypot(H.pin[0] - B[0], H.pin[1] - B[2]), lf = lieFactor(S.lie, c, dPin);
  const base = speedFor(c, sw)/Math.pow(sw.p, .82), sp = base*Math.pow(Math.max(.05, p), .82)*Math.pow(lf.c, .78), la = (c.la + (sw.la || 0) + lf.la + (1 - Math.min(1, p))*3)*Math.PI/180, rpm0 = shotRpm(c, sw)*lf.sp;
  const shA = shp.t ? shapeAim(base*Math.pow(sw.p, .82)*Math.pow(lf.c, .78), (c.la + (sw.la || 0) + lf.la)*Math.PI/180, rpm0, shp.t)[0] : 0, T = shotDir(), y = shA + yw, cy = Math.cos(y), sy = Math.sin(y), dx = T[0]*cy - T[1]*sy, dz = T[0]*sy + T[1]*cy;
  const sim = simulate(H, [B[0], B[1], B[2]], [dx*Math.cos(la)*sp, Math.sin(la)*sp, dz*Math.cos(la)*sp], {wind:H.wind.v || [0, 0], rpm:rpm0, tilt:shp.t || 0, r:() => .5, noCup:true}), R = sim.res || {};
  const x = (R.x ?? B[0]) - B[0], z = (R.z ?? B[2]) - B[2], L = [-T[1], T[0]];
  const le = sim.ev && sim.ev.find(e => e.type === 'land'), lp = le ? sim.pts.find(q => q[3] >= le.t - 1e-6) : null;
  return {along:x*T[0] + z*T[1], side:x*L[0] + z*L[1], land:lp ? (lp[0] - B[0])*T[0] + (lp[2] - B[2])*T[1] : null, lx:lp && lp[0], lz:lp && lp[2]}; }
/* a caddie never lands it on the lip: if the ball comes down in sand or water, or within about five yards past it,
   the shot has to carry the hazard. Returns how far (along the line) it must land, or null when the landing is safe. */
function ezCarryNeed(f){ if (f.land == null) return null; const B = S.ball, T = shotDir(), hz = d => { const l = H.lie(B[0] + T[0]*d, B[2] + T[1]*d); return l === 3 || l === 4; };
  let near = false; for (let d = f.land - 4.6; d <= f.land + .5; d += .5) if (hz(d)){ near = true; break; } if (!near) return null;
  let far = f.land - 4.6; for (let d = f.land - 4.6; d <= f.land + 30; d += .5) if (hz(d)) far = d; else if (d > f.land) break;
  return far + 4.6; }
/* the power for a club: finish on the target, then carry any hazard short of it (a little long beats the bunker) */
function ezPower(c, hi, tgt){ let p = hi;
  if (ezFly(c, hi, 0).along > tgt){ let lo = hi*.45, top = hi; for (let i = 0; i < 12; i++){ const m = (lo + top)/2; if (ezFly(c, m, 0).along < tgt) lo = m; else top = m; } p = (lo + top)/2; }
  const need = ezCarryNeed(ezFly(c, p, 0)); if (need == null) return {p, ok:true};
  const full = ezFly(c, hi, 0); if (full.land == null || full.land < need) return {p, ok:false};
  let lo = p, top = hi; for (let i = 0; i < 12; i++){ const m = (lo + top)/2; const fl = ezFly(c, m, 0); if (fl.land != null && fl.land >= need) top = m; else lo = m; }
  return {p:top, ok:true}; }
function ezPlan(){ if (!ezOn()) return null; const B = S.ball, a = S.aim || [H.pin[0], H.pin[1]], tgt = Math.hypot(a[0] - B[0], a[1] - B[2]);
  const key = ['ez', S.club.k, S.swing.k, (S.height || {}).k, (S.shape || {}).k, S.lie, a[0].toFixed(1), a[1].toFixed(1), B[0].toFixed(1), B[2].toFixed(1)].join('|'); if (S.ezKey === key) return S.ezVal;
  const hi = S.swing.p, ok = c => !c.putter && !(c.k === 'Dr' && S.lie !== 5);
  /* the club: the shortest one that reaches the target at full power (so the mark is never past full) */
  let pick = null, longest = null, lf = -1; for (const c of CLUBS){ if (!ok(c)) continue; const d = ezFly(c, hi, 0).along; if (d > lf){ lf = d; longest = c; } if (d >= tgt && (!pick || d < pick.d) && ezPower(c, hi, tgt).ok) pick = {c, d}; }
  const club = pick ? pick.c : longest;
  /* the power for the current club (the one in his hands): finish on the target, not past it */
  const c = S.club; let p = ezPower(c, hi, tgt).p, yw = 0;
  /* the aim: start it off line so the curve and the wind bring it back to the target */
  for (let i = 0; i < 2; i++){ const f = ezFly(c, p, yw); if (f.along > 5) yw = clamp(yw + Math.atan2(-f.side, f.along), -.35, .35); }
  const reach = ezFly(c, p, yw).along; S.ezKey = key; S.ezVal = {club, p: p < hi - .005 ? p : null, yaw:yw, reach, tgt}; return S.ezVal; }
window.__ez = () => ezPlan();
window.__car = {carNew, carStartEvent, endRound, holeOut, get CAR(){ return CAR; }, carShot, carHole, carMoodK, carMoodP, moodTalk, PERS, get ROUND(){ return ROUND; }, get S(){ return S; }, get mode(){ return mode; }};

/* ======================= celebrations =======================
   A hole in one or an eagle: cut to the golfer, both arms up and jumping, the caddie (you) going wild beside him,
   the crowd roaring, confetti, and a buzz on phones that have one. */
let CELE = null;
function celebrate(lvl){ if (!H || !S || mode !== 'holed') return; const T = GS.T || shotDir(), rx = -T[1], rz = T[0], R0 = GS.root;
  const side = 1.7, cx = R0[0] + rx*side + T[0]*.6, cz = R0[2] + rz*side + T[1]*.6;
  CELE = {t0:performance.now(), lvl, cx, cz, T}; react('ace'); camMode = 'cele'; caddieA.root.visible = true; bag.visible = false; ballM.visible = false; tracer.visible = false;
  crowdReact('cheer', lvl >= 3 ? 1.8 : 1.4); setTimeout(() => CELE && crowdReact('cheer', lvl >= 3 ? 1.5 : 1.1), 2300); if (lvl >= 3) setTimeout(() => CELE && SND.roar(1.2), 4300);
  try { navigator.vibrate && navigator.vibrate(lvl >= 3 ? [90, 60, 140, 60, 260] : [80, 60, 160]); } catch(e){}
  const nm = ROUND.career ? CAR.player.name.split(' ')[1] : 'He';
  callout(lvl >= 3 ? 'HOLE IN ONE!' : 'EAGLE!', lvl >= 3 ? `${nm} aces the ${H.num}${H.num === 1 ? 'st' : H.num === 2 ? 'nd' : H.num === 3 ? 'rd' : 'th'}! The caddie earned his pay.` : `${nm} makes ${S.strokes} on the par ${H.par}!`, 'gold');
  confetti(lvl >= 3 ? 260 : 140, lvl >= 3 ? 5.5 : 4);
  HOLDU = performance.now() + 7000; const me = CELE; setTimeout(() => { if (CELE === me) CELE = null; }, 7600); }
function celeTick(now){ const C = CELE, t = (now - C.t0)/1000, R0 = GS.root, j = Math.max(0, Math.sin(t*7.2 + 1)), pm = Math.sin(t*7.2 + 1);
  const T = C.T, yaw = Math.atan2(T[0] + T[1]*.5, T[1] - T[0]*.5) + .25*Math.sin(t*2.1), y = H.height(C.cx, C.cz);
  caddieA.root.visible = true;
  caddieA.pose({x:C.cx, y, z:C.cz, yaw, hipY:.13*j, hips:[.02, 0, 0], spine:[-.06, 0, 0], chest:[-.02, 0, 0], head:[-.35, .15*Math.sin(t*1.7), 0],
    legs:[{th:-.08 - .14*j, kb:.14 + .34*j, ab:.08}, {th:.02 - .14*j, kb:.12 + .34*j, ab:.08}],
    arms:[{t:[-.25, .62 + .08*pm, .12], pole:[-.9, -.2, -.2]}, {t:[.25, .64 + .08*pm, .12], pole:[.9, -.2, -.2]}]}); }
function celeCam(now){ const C = CELE; if (!C){ return; } const t = (now - C.t0)/1000, R0 = GS.root, T = C.T, rx = -T[1], rz = T[0];
  /* in front of the pair, slowly swinging round them */
  const a = -.5 + t*.09, fx = T[0]*Math.cos(a) + rx*Math.sin(a), fz = T[1]*Math.cos(a) + rz*Math.sin(a), mx = (R0[0] + C.cx)/2, mz = (R0[2] + C.cz)/2, d = 5.2 - Math.min(1.2, t*.25);
  const x = mx + fx*d, z = mz + fz*d; camT.p.set(x, Math.max(H.height(x, z), R0[1]) + 1.5, z); camT.l.set(mx, R0[1] + 1.15, mz);
  if (!C.cut){ C.cut = 1; camC.p.copy(camT.p); camC.l.copy(camT.l); } }
let CONF_GEN = 0; function confettiStop(){ CONF_GEN++; const cv = document.getElementById('confetti'); if (cv) cv.getContext('2d').clearRect(0, 0, cv.width, cv.height); }
function confetti(n, secs){ const gen = ++CONF_GEN; let cv = document.getElementById('confetti'); if (!cv){ cv = document.createElement('canvas'); cv.id = 'confetti'; cv.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:40'; document.body.appendChild(cv); }
  const dpr = Math.min(2, devicePixelRatio || 1), W = cv.width = innerWidth*dpr, Hh = cv.height = innerHeight*dpr, g = cv.getContext('2d'), cols = ['#f5c542', '#ffffff', '#3ec46d', '#e8453c', '#3a8ee6', '#f08bd0'];
  const P = Array.from({length:n}, () => ({x:Math.random()*W, y:-Math.random()*Hh*.6, vx:(Math.random() - .5)*60*dpr, vy:(80 + Math.random()*140)*dpr, r:Math.random()*6.3, vr:(Math.random() - .5)*9, s:(5 + Math.random()*6)*dpr, c:cols[(Math.random()*cols.length) | 0], w:Math.random()*6.3}));
  const t0 = performance.now(); let last = t0;
  const step = now => { if (gen !== CONF_GEN) return; const dt = Math.min(.05, (now - last)/1000), t = (now - t0)/1000; last = now; g.clearRect(0, 0, W, Hh); const fade = clamp((secs - t)/1, 0, 1);
    for (const p of P){ p.w += dt*4; p.x += (p.vx + Math.sin(p.w)*40*dpr)*dt; p.y += p.vy*dt; p.r += p.vr*dt; if (p.y > Hh + 20 && t < secs - 1.5){ p.y = -20; p.x = Math.random()*W; }
      g.save(); g.globalAlpha = fade; g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c; g.fillRect(-p.s/2, -p.s/4, p.s, p.s/2*Math.abs(Math.cos(p.w))); g.restore(); }
    if (t < secs) requestAnimationFrame(step); else g.clearRect(0, 0, W, Hh); };
  requestAnimationFrame(step); }
window.__cele = celebrate;

/* ======================= practice range =======================
   A wide, open range with target flags every 50 yards and a green at the end. Hit as many balls as you like:
   every shot reads out carry, total and how far off line it finished, then a fresh ball is on the mat. */
const RANGE_SP = [4, 330, [0, 0], {fw:95, fws:0, b:[], w:[], el:0, g:[24, 18]}], RANGE_TH = {hills:.12, bumps:.5, trees:1.1, pine:.7};
const RANGE_FLAGS = [[50, '#e8453c', -9], [100, '#ffffff', 8], [150, '#3a8ee6', -6], [200, '#f5c542', 10], [250, '#3ec46d', -4]];
let rangeG = null;
function rangeSign(txt, col){ const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d'); g.fillStyle = 'rgba(16,32,24,.85)'; g.fillRect(0, 0, 128, 64); g.fillStyle = col; g.fillRect(0, 56, 128, 8);
  g.fillStyle = '#fff'; g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 64, 30); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({map:t, depthWrite:false})); sp.scale.set(4.2, 2.1, 1); return sp; }
function rangeDress(H){ if (rangeG){ holeObjs.remove(rangeG); rangeG.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material){ if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); rangeG = null; }
  if (!ROUND || !ROUND.range) return; rangeG = new THREE.Group();
  const poleG = new THREE.CylinderGeometry(.03, .03, 3.2, 6).translate(0, 1.6, 0), poleM = new THREE.MeshStandardMaterial({color:'#f2f2f2', roughness:.5});
  for (const [yds, col, d] of RANGE_FLAGS){ const p = H.atS(yds/YD, d), y = H.height(p[0], p[1]);
    const pole = new THREE.Mesh(poleG, poleM); pole.position.set(p[0], y, p[1]); pole.castShadow = true; rangeG.add(pole);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(.9, .55), new THREE.MeshStandardMaterial({color:col, side:THREE.DoubleSide, roughness:.8})); fl.position.set(p[0] + .45, y + 2.9, p[1]); rangeG.add(fl);
    /* a ring of shorter grass round each target */
    const ring = new THREE.Mesh(new THREE.RingGeometry(5.6, 6, 40), new THREE.MeshBasicMaterial({color:col, transparent:true, opacity:.55, depthWrite:false})); ring.rotation.x = -Math.PI/2; ring.position.set(p[0], y + .06, p[1]); rangeG.add(ring);
    const sg = rangeSign(String(yds), col); sg.position.set(p[0], y + 4.6, p[1]); rangeG.add(sg); }
  /* a ball pyramid beside the mat, for the look */
  { const T = [H.CL[1][0] - H.CL[0][0], H.CL[1][1] - H.CL[0][1]], l = Math.hypot(...T), tx = T[0]/l, tz = T[1]/l, bx = H.tee[0] - tz*.9 - tx*.6, bz = H.tee[1] + tx*.9 - tz*.6, by = H.height(bx, bz);
    const bg = new THREE.SphereGeometry(.0215, 10, 8), bm = new THREE.MeshStandardMaterial({color:'#fafafa', roughness:.35}), n = []; for (let a = 0; a < 5; a++) for (let i = 0; i < 5 - a; i++) for (let j = 0; j < 5 - a; j++) n.push([(i - (4 - a)/2)*.044, a*.036 + .022, (j - (4 - a)/2)*.044]);
    const im = new THREE.InstancedMesh(bg, bm, n.length), m = new THREE.Matrix4(); n.forEach((q, k) => { m.makeTranslation(bx + q[0], by + q[1], bz + q[2]); im.setMatrixAt(k, m); }); im.castShadow = true; rangeG.add(im);
    const tray = new THREE.Mesh(new THREE.BoxGeometry(.26, .03, .26), new THREE.MeshStandardMaterial({color:'#2a2a2a', roughness:.8})); tray.position.set(bx, by + .015, bz); rangeG.add(tray); }
  holeObjs.add(rangeG); }
function startRange(){ ROUND = {range:true, seed:hashS('range' + Date.now()), pars:[4], scores:[], hole:0, date:today(), windBase:2 + Math.random()*8, windDir:Math.random()*Math.PI*2, good:0, wx:'clear', balls:0};
  startHole(0); }
function rangeFinish(res){ const B0 = shot.start, T = shot.T, L = [-T[1], T[0]], ld = shot.sim.landed || [res.x, res.z], a = S.aim || [H.pin[0], H.pin[1]];
  const along = (x, z) => (x - B0[0])*T[0] + (z - B0[2])*T[1], carry = along(ld[0], ld[1]), tot = res.type === 'holed' ? along(H.pin[0], H.pin[1]) : along(res.x, res.z);
  const fx = res.type === 'holed' ? H.pin[0] : res.x, fz = res.type === 'holed' ? H.pin[1] : res.z, side = (fx - B0[0])*L[0] + (fz - B0[2])*L[1], miss = Math.hypot(fx - a[0], fz - a[1])*YD;
  const sd = Math.round(Math.abs(side)*YD), dir = sd < 1 ? 'on line' : `${sd} yds ${side > 0 ? 'right' : 'left'}`, shp = S.shape && S.shape.t ? ' · ' + S.shape.n : '';
  callout(res.type === 'holed' ? 'IN THE HOLE!' : `${Math.round(carry*YD)} CARRY`, `Total ${Math.round(tot*YD)} · ${dir}${shp} · ${miss < 1.5 ? 'right on target!' : Math.round(miss) + ' yds from target'}`, miss < 5 ? 'good' : miss < 15 ? 'gold' : 'bad');
  if (res.type === 'holed'){ crowdReact('cheer', .8); } else if (miss < 5) SND.roar(.3);
  ROUND.balls = (ROUND.balls || 0) + 1; mode = 'wait';
  later(() => { if (!ROUND || !ROUND.range) return; S.ball = [H.tee[0], H.height(H.tee[0], H.tee[1]) + BR + .03, H.tee[1]]; S.strokes = 0; S.tee = true; S.lie = 5; S.prev = null; ballM.visible = true; tracer.visible = false; hud(); callout('Fresh ball', '', 'gold'); prepareShot(); }, 2600); }
window.startRange = startRange;

/* ======================= mountains on the horizon =======================
   A far ring of forested slopes, grey rock and snow caps, softened by the haze. One mesh, one draw call. */
let mtnM = null;
function buildMountains(H){ if (mtnM){ holeObjs.remove(mtnM); mtnM.geometry.dispose(); mtnM.material.dispose(); mtnM = null; }
  const key = ROUND && ROUND.range ? 'range' : ROUND && ROUND.course; if (!(key === 'range' || key === 'magnolia' || !key)) return;
  const cx = H.x0 + H.nx/2, cz = H.z0 + H.nz/2, y0 = (typeof farGround !== 'undefined' ? farGround.position.y : 0) - 30, r = rngF(hashS('mtn' + (key || 'x') + H.seed)), N = mkNoise(hashS('mtn' + (key || 'x')) + 3);
  const SEG = 360, ROWS = 7, pos = [], col = [], idx = [], c = new THREE.Color();
  const ridge = a => { const u = Math.cos(a)*3, v = Math.sin(a)*3; let h = 160 + 210*(N(u, v, 1)*.5 + .5) + 140*Math.max(0, N(u*2.3 + 7, v*2.3, 1)) + 40*N(u*7, v*7, 1); return h; };
  const RAD = 2300 + r()*300;
  for (let i = 0; i <= SEG; i++){ const a = i/SEG*Math.PI*2, h = ridge(a), ca = Math.cos(a), sa = Math.sin(a);
    for (let j = 0; j < ROWS; j++){ const t = j/(ROWS - 1), rr = RAD + (1 - t)*-260 + N(ca*9 + j, sa*9, 1)*40, y = y0 + h*Math.pow(t, 1.25) + (j > 0 && j < ROWS - 1 ? N(ca*14 + j*3, sa*14, 1)*18*t : 0);
      pos.push(cx + ca*rr, y, cz + sa*rr); const hy = y - y0, rock = clamp((t - .45)/.25, 0, 1), snow = clamp((hy - 300)/40, 0, 1);
      c.setRGB(.11, .2, .12).lerp(new THREE.Color(.36, .37, .36), rock*.85).lerp(new THREE.Color(.9, .92, .95), snow); col.push(c.r, c.g, c.b); } }
  for (let i = 0; i < SEG; i++) for (let j = 0; j < ROWS - 1; j++){ const a = i*ROWS + j, b = a + ROWS; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  mtnM = new THREE.Mesh(g, new THREE.MeshLambertMaterial({vertexColors:true, side:THREE.DoubleSide})); mtnM.frustumCulled = false; holeObjs.add(mtnM); }
window.__setClouds = v => { su.cloudOn.value = v; }; window.__setMtn = v => { if (mtnM) mtnM.visible = v; };

/* the drawn ground is coarser than the physics on Medium and Low; lift the ball (and the cup ring) so it never sinks under the visible grass */
function meshY(x, z){ const st = H.meshSt || 1, h = H.h, nx = H.nx, fx = (x - H.x0)/st, fz = (z - H.z0)/st, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
  const at = (a, b) => { const ii = clamp(a*st, 0, H.nx - 1), jj = clamp(b*st, 0, H.nz - 1); return h[jj*nx + ii]; };
  const A = at(i, j), B = at(i + 1, j), C = at(i, j + 1), D = at(i + 1, j + 1);
  return u + v <= 1 ? A + (B - A)*u + (C - A)*v : D + (C - D)*(1 - u) + (B - D)*(1 - v); }
function ballOnMesh(){ if (!H || !H.h || !ballM.visible) return; const p = ballM.position; if (Math.hypot(p.x - H.pin[0], p.z - H.pin[1]) < CUP + .01) return; const g = H.height(p.x, p.z); if (p.y - g > .25) return; const s = ballM.scale.x;
  const m = Math.max(g, (H.meshSt || 1) > 1 ? meshY(p.x, p.z) : g) + BR*s; if (m > p.y) p.y = m; }
window.__mesh = {meshY, ballOnMesh};
window.__prep = () => prepareShot(); window.__ql = () => QL;
window.__addr = () => enterAddress();
window.__fpdbg = () => { const e = eyeOf(golfer, .07), h = golfer.B.L_hand.getWorldPosition(new THREE.Vector3()), b = S.ball; return JSON.stringify({eye:[e.x,e.y,e.z].map(v=>+v.toFixed(2)), hand:[h.x,h.y,h.z].map(v=>+v.toFixed(2)), ball:b.map(v=>+v.toFixed(2)), fov:cam.fov.toFixed(0), look:[camC.l.x,camC.l.y,camC.l.z].map(v=>+v.toFixed(2)), T:shotDir()}); };

/* ======================= detailed gripping hands =======================
   The body's hands are simple mitts. While he holds the club, two proper hands ride on the grip instead: four
   curled fingers with knuckles wrapped round the shaft, the thumb down the shaft, a white glove on the lead hand.
   The mitts are switched off in the shader only for those frames, so walks and reactions keep their hands. */
/* ======================= real shoes and a polo collar =======================
   The body is one smooth skinned shape, too soft for laces, soles or a crisp collar. These are separate small
   pieces riding on the foot and neck bones (only for the golfer and the caddie), and the body's own blurry shoes
   are switched off in its shader. */
function shoeGeo(s){ const sh = new THREE.Shape(); /* footprint, x across, y = heel (-) to toe (+) */
  const P = [[0,-.095],[.036,-.088],[.044,-.05],[.046,.0],[.05,.07],[.047,.13],[.034,.172],[.012,.186],[-.014,.183],[-.033,.166],[-.042,.125],[-.041,.06],[-.038,.0],[-.04,-.05],[-.035,-.088]];
  sh.moveTo(P[0][0]*s, P[0][1]); for (let i=1;i<=P.length;i++){ const p = P[i % P.length], q = P[(i - 1) % P.length]; sh.quadraticCurveTo(q[0]*s, q[1], (p[0]*s + q[0]*s)/2, (p[1] + q[1])/2); }
  const flat = (h, bev, scale, lift) => { const g = new THREE.ExtrudeGeometry(sh, {depth:h, bevelEnabled:true, bevelThickness:bev, bevelSize:bev, bevelSegments:3, curveSegments:6, steps:1});
    g.rotateX(-Math.PI/2); g.scale(scale, 1, scale); g.translate(0, lift + bev, 0); /* now y up, toe toward -z: flip to +z */ g.scale(1, 1, -1); return g; };
  const sole = flat(.008, .006, 1.02, 0), up = flat(.032, .03, .94, .012), p = up.attributes.position;
  for (let i=0;i<p.count;i++){ const z = p.getZ(i), y = p.getY(i), t = clamp((z - .02)/.15, 0, 1), top = y - .012; p.setY(i, .012 + top*(1 - .52*t*t)); }
  up.computeVertexNormals(); sole.computeVertexNormals();
  const ex = [], hz = (z) => .012 + (.032 + .06)*(1 - .52*Math.pow(clamp((z - .02)/.15, 0, 1), 2));
  for (let i=0;i<4;i++){ const z = .03 + i*.022, l = new THREE.BoxGeometry(.044, .0035, .0055); l.translate(0, hz(z) - .004, z); ex.push(l); }
  const heel = new THREE.BoxGeometry(.03, .03, .012); heel.translate(0, .085, -.098); ex.push(heel);
  const tongue = new THREE.BoxGeometry(.036, .012, .05); tongue.rotateX(.35); tongue.translate(0, .1, -.005); ex.push(tongue);
  return {sole, up, laces:THREE.BufferGeometryUtils.mergeGeometries(ex.slice(0, 4).map(g => g.toNonIndexed())), heel:THREE.BufferGeometryUtils.mergeGeometries(ex.slice(4).map(g => g.toNonIndexed()))}; }
function collarGeo(){ const parts = [], band = new THREE.CylinderGeometry(.062, .078, .042, 28, 1, true, .55, Math.PI*2 - 1.1); band.rotateX(.22); band.translate(0, .022, -.012); parts.push(band.toNonIndexed());
  for (const s of [-1, 1]){ const f = new THREE.PlaneGeometry(.04, .034, 2, 2); f.rotateX(-1.15); f.rotateY(s*.55); f.translate(s*.03, -.018, .046); parts.push(f.toNonIndexed()); }
  const g = THREE.BufferGeometryUtils.mergeGeometries(parts); g.computeVertexNormals(); return g; }
function dressUp(A, c){
  const base = A.mesh.material, mat = base.clone(), ob = base.onBeforeCompile, uHide = {value:0};
  mat.onBeforeCompile = (sh, r) => { ob.call(base, sh, r); sh.uniforms.uHideHands = uHide;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHandW;\nvarying float vFootW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHandW = dot(skinWeight, vec4(equal(skinIndex, vec4(7.))) + vec4(equal(skinIndex, vec4(10.))));\nvFootW = dot(skinWeight, vec4(equal(skinIndex, vec4(13.))) + vec4(equal(skinIndex, vec4(16.))));');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHideHands;\nvarying float vHandW;\nvarying float vFootW;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif ((uHideHands > .5 && vHandW > .42) || vFootW > .6) discard;'); };
  mat.customProgramCacheKey = () => 'dressed-' + A.o.h; A.mesh.material = mat;
  const M = (col, rough, o = {}) => new THREE.MeshPhysicalMaterial({color:col, roughness:rough, clearcoat:o.coat || 0, clearcoatRoughness:.4, sheen:o.sheen || 0, sheenColor:new THREE.Color('#ffffff'), side:o.side || THREE.FrontSide});
  const mShoe = new THREE.MeshPhysicalMaterial({vertexColors:true, roughness:.5, clearcoat:.3, clearcoatRoughness:.4, side:THREE.DoubleSide}), mC = M(c.collar, .78, {sheen:.4, side:THREE.DoubleSide});
  const J = A.T.J, b = A.o.build || 1;
  for (const k of ['L', 'R']){ const g = shoeGeo(k === 'R' ? -1 : 1), foot = A.B[k + '_foot'], fj = J[k + '_foot'], grp = new THREE.Group();
    /* one mesh per shoe: the parts carry their colour in the vertices */
    const parts = [[g.sole, c.sole], [g.up, c.upper], [g.laces, c.lace], [g.heel, c.accent]].map(([geo, col]) => { const q = (geo.index ? geo.toNonIndexed() : geo); for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k);
      const cc = new THREE.Color(col).convertSRGBToLinear(), n = q.attributes.position.count, ca = new Float32Array(n*3); for (let i=0;i<n;i++){ ca[i*3] = cc.r; ca[i*3+1] = cc.g; ca[i*3+2] = cc.b; } q.setAttribute('color', new THREE.BufferAttribute(ca, 3)); return q; });
    const me = new THREE.Mesh(THREE.BufferGeometryUtils.mergeGeometries(parts), mShoe); me.castShadow = true; grp.add(me);
    grp.position.set((k === 'R' ? -1 : 1)*.113*b - fj[0], -fj[1], -fj[2]); foot.add(grp); }
  { /* a crisp belt and buckle at the waist, instead of the body's soft painted band */
    const hp = A.bones[0], hj = J.hips, bg = new THREE.CylinderGeometry(1, 1, .03, 44, 1, true); bg.scale(.177*b, 1, .128*b);
    const belt = new THREE.Mesh(bg, new THREE.MeshPhysicalMaterial({color:c.belt, roughness:.42, clearcoat:.3, side:THREE.DoubleSide})); belt.position.set(-hj[0], 1.0 - hj[1], -.004 - hj[2]); belt.castShadow = true; hp.add(belt);
    const bk = new THREE.Mesh(new THREE.BoxGeometry(.036, .026, .006), new THREE.MeshStandardMaterial({color:'#c9ccd1', metalness:1, roughness:.25})); bk.position.set(-hj[0], 1.0 - hj[1], .126*b - hj[2]); hp.add(bk); }
  { const nk = A.B.neck, nj = J.neck, me = new THREE.Mesh(collarGeo(), mC); me.position.set(-nj[0], 1.508 - nj[1], -nj[2]); me.castShadow = true; nk.add(me); }
  return uHide; }
const HANDS = (() => {
  const U = THREE.BufferGeometryUtils, GR = .0118;
  /* each hand is one smooth surface (a signed-distance sculpt meshed like the body): four fingers curled round the
     grip and blended into the palm, knuckles on the back, the thumb down the shaft */
  function build(lead){ const sgn = lead ? 1 : -1, P = [];
    const add = (f, k) => P.push({f, k});
    const gapA = .62;
    const finger = (yc, fr, R) => add((x, y, z) => { const dy = y - yc, th = Math.atan2(z, x);
      if (Math.abs(th) < gapA){ /* the open side (fingertips): round caps */ const a = th >= 0 ? gapA : -gapA, cx = Math.cos(a)*R, cz = Math.sin(a)*R; return Math.hypot(x - cx, dy, z - cz) - fr*.92; }
      return Math.hypot(Math.hypot(x, z) - R, dy) - fr*(1 + .1*Math.max(0, -Math.cos(th))); }, .0024);
    const knuckle = (yc, fr, R) => add((x, y, z) => sdEll(x, y, z, [-R*.96, yc, -.002*sgn], [fr*1.05, fr*1.12, fr*1.25]), .003);
    const fing = [[.0205, .0071], [.0068, .0076], [-.0066, .0073], [-.0194, .0064]];
    for (const [y, fr] of fing){ finger(y, fr, GR + fr*.92); knuckle(y, fr, GR + fr*.92); }
    /* palm and the heel of the hand, sitting against the fingertips on the open side */
    add((x, y, z) => sdEll(x, y, z, [.027, -.001, 0], [.017, .041, .027]), .012);
    add((x, y, z) => sdEll(x, y, z, [.04, -.021, -.003*sgn], [.018, .022, .022]), .012);
    /* back of the hand over the knuckles */
    add((x, y, z) => sdEll(x, y, z, [-.0015, .002, 0], [.019, .035, .025]), .012);
    /* thumb: down the shaft on the front */
    add((x, y, z) => sdRoundCone(x, y, z, [.012, -.002, .02*sgn], [.004, .036, .015*sgn], .0092, .0076), .008);
    const r = surfaceNets(P, .0021, [-.045, -.05, -.045], [.068, .062, .048]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(r.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(r.nrm, 3)); g.setIndex(r.idx); return g; }
  const glove = new THREE.MeshPhysicalMaterial({color:'#e9e8e2', emissive:'#1c1c1a', roughness:.7, sheen:.5, sheenRoughness:.6, sheenColor:new THREE.Color('#ffffff')});
  const skin = new THREE.MeshPhysicalMaterial({color:'#dfa872', emissive:'#3a2010', roughness:.5, sheen:.35, sheenRoughness:.5, sheenColor:new THREE.Color('#ff9a7a'), clearcoat:.1, clearcoatRoughness:.5});
  const L = new THREE.Mesh(build(true), glove), R = new THREE.Mesh(build(false), skin); for (const m of [L, R]){ m.castShadow = true; m.visible = false; }
  const uHide = dressUp(golfer, {belt:'#202024', upper:'#f4f4f2', sole:'#33363c', lace:'#1f3d66', accent:'#1f3d66', collar:'#1f3d66'});
  dressUp(caddieA, {belt:'#4a3424', upper:'#3b3934', sole:'#17171a', lace:'#26251f', accent:'#1f5a33', collar:'#1f5a33'});
  /* wrists: a short tapered piece from the end of each forearm to the heel of its hand, so the two always meet */
  const wg = new THREE.CylinderGeometry(.019, .024, 1, 12, 1); wg.translate(0, .5, 0);
  const WL = new THREE.Mesh(wg, glove), WR = new THREE.Mesh(wg, skin); for (const m of [WL, WR]){ m.castShadow = true; m.visible = false; scene.add(m); }
  return {L, R, WL, WR, uHide, on:false}; })();
const hV = new THREE.Vector3(), hV2 = new THREE.Vector3();
function handsTick(){ const cg = GS && GS.club && clubGs[GS.club.k]; let on = !!(cg && cg.visible && golfer.root.visible && (golfer.mesh.visible || (typeof FP !== 'undefined' && FP.hid === 'golfer')));
  if (on){ cg.updateMatrixWorld(); const gl = cg.position, d = golfer.handWorld('L').distanceTo(gl); if (d > .13) on = false; }
  if (typeof REMY !== 'undefined' && REMY.on && REMY.ok) on = false; /* the realistic golfer brings his own hands */
  HANDS.on = on; HANDS.uHide.value = on ? 1 : 0; HANDS.L.visible = HANDS.R.visible = on; HANDS.WL.visible = HANDS.WR.visible = on && !(typeof VIEW !== 'undefined' && VIEW === 'golfer'); if (!on) return;
  /* each hand sits on the shaft where that arm's grip point actually is, so the wrist and the hand stay joined */
  const yL = clamp(cg.worldToLocal(golfer.handWorld('L')).y + .03, .03, .1), yR = clamp(cg.worldToLocal(golfer.handWorld('R')).y + .03, yL + .078, yL + .1);
  for (const [m, k, y] of [[HANDS.L, 'L', yL], [HANDS.R, 'R', yR]]){ if (m.parent !== cg) cg.add(m);
    const w = cg.worldToLocal(golfer.B[k + '_hand'].getWorldPosition(hV)); m.position.set(0, y, 0); m.rotation.set(0, Math.atan2(-w.z, w.x), 0); }
  /* join each wrist: from a little up the forearm to the heel of the hand */
  for (const [m, h, k] of [[HANDS.WL, HANDS.L, 'L'], [HANDS.WR, HANDS.R, 'R']]){ h.updateMatrixWorld();
    const wr = golfer.B[k + '_hand'].getWorldPosition(hV), el = golfer.B[k + '_fore'] ? golfer.B[k + '_fore'].getWorldPosition(new THREE.Vector3()) : null;
    const a = el ? wr.clone().lerp(el, .12) : wr.clone(), bb = h.localToWorld(hV2.set(.046, -.026, 0)), dir = bb.clone().sub(a), len = dir.length();
    if (len < .005 || len > .22){ m.visible = false; continue; }
    m.position.copy(a); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.divideScalar(len)); m.scale.set(1, len, 1); } }
window.__hands = HANDS; window.__hd = () => { const cg = clubGs[GS.club.k]; cg.updateMatrixWorld(); return [golfer.handWorld('L').distanceTo(cg.position), golfer.handWorld('R').distanceTo(cg.localToWorld(new THREE.Vector3(0, .085, 0)))].map(v => +v.toFixed(3)); };
window.__phys = {simulate, CLUBS, SWINGS, speedFor, shotRpm, get H(){ return H; }, YD};

/* ======================= rangefinder =======================
   Hold it up to your eye from behind the ball: a zoomed view with a reticle. Drag to aim; it reads the distance to
   whatever sits under the reticle (flag, green, bunker, water, trees, ground), how it plays with the elevation, and
   can make that spot your target. */
const RFD = {on:false, yaw:0, pitch:0, zoom:7, hit:null, flagLock:0, lastKey:''};
function rfEye(){ const B = S.ball, T = shotDir(); return V3(B[0] - T[0]*.6, B[1] + 1.62, B[2] - T[1]*.6); }
function rfDir(){ const cp = Math.cos(RFD.pitch); return V3(Math.sin(RFD.yaw)*cp, Math.sin(RFD.pitch), Math.cos(RFD.yaw)*cp); }
function rfOpen(){ if (mode !== 'aim' || !S || S.putt) return; const e = rfEye(), P = H.pin, py = H.height(P[0], P[1]) + 1.2;
  RFD.yaw = Math.atan2(P[0] - e.x, P[1] - e.z); RFD.pitch = Math.atan2(py - e.y, Math.hypot(P[0] - e.x, P[1] - e.z)); RFD.on = true; RFD.prevCam = camMode; camMode = 'rf';
  $('card').classList.add('hide'); $('rf').classList.remove('hide'); aimVis(false);
  /* only the picture through the lens: hide every other overlay while the rangefinder is up */
  RFD.hid = RFD.hid && RFD.hid.length ? RFD.hid : []; for (const el of document.body.children){ if (el.id === 'rf' || el.tagName === 'SCRIPT' || el.querySelector('canvas') || el.tagName === 'CANVAS') continue; if (el.style.visibility !== 'hidden'){ RFD.hid.push(el); el.style.visibility = 'hidden'; } } RFD.zoom = innerWidth < innerHeight ? 7 : 5; cam.fov = RFD.zoom; cam.updateProjectionMatrix(); rfRead(true); }
function rfClose(){ if (!RFD.on) return; RFD.on = false; $('rf').classList.add('hide'); for (const el of RFD.hid || []) el.style.visibility = ''; RFD.hid = []; aimVis(true); camMode = 'caddie'; cam.fov = innerWidth < innerHeight ? 62 : 46; cam.updateProjectionMatrix(); if (mode === 'aim') showCard(); }
function rfCam(){ aimVis(false); const e = rfEye(), d = rfDir(); camT.p.copy(e); camT.l.copy(e).addScaledVector(d, 50); camC.p.copy(camT.p); camC.l.copy(camT.l); }
const LIEW = ['Fairway', 'Rough', 'Green', 'Bunker', 'Water', 'Tee', 'Fringe', 'Deep rough'];
/* what the reticle sees: the flag first (it is thin, so it gets a little help), then trees, then the ground */
function rfCast(){ const e = rfEye(), d = rfDir(), P = H.pin, py = H.height(P[0], P[1]);
  { const vx = P[0] - e.x, vz = P[1] - e.z, t = (vx*d.x + vz*d.z)/Math.max(1e-6, d.x*d.x + d.z*d.z), cx = e.x + d.x*t, cz = e.z + d.z*t, cy = e.y + d.y*t;
    if (t > 0 && Math.hypot(cx - P[0], cz - P[1]) < Math.max(1.2, t*.0045) && cy > py - .3 && cy < py + 2.6) return {k:'flag', x:P[0], y:py, z:P[1], d:Math.hypot(P[0] - S.ball[0], P[1] - S.ball[2])}; }
  let prev = 0; for (let t = 2; t < 900; t += t < 60 ? 1 : t < 250 ? 2 : 4){ const x = e.x + d.x*t, y = e.y + d.y*t, z = e.z + d.z*t;
    const tk = H.treeGrid && H.treeGrid.get(Math.floor(x/10) + ',' + Math.floor(z/10)); if (tk) for (const tr of tk){ const top = tr.y + (tr.kind ? 14 : 11)*tr.s, base = tr.y + (tr.kind ? 1.2 : 3)*tr.s, rad = (tr.kind ? 2.6 : 3.8)*tr.s;
      if (y > base && y < top && Math.hypot(x - tr.x, z - tr.z) < rad*(tr.kind ? 1 - (y - base)/(top - base)*.8 : 1)) return {k:'trees', x, y, z, d:Math.hypot(x - S.ball[0], z - S.ball[2])}; }
    const g = H.height(x, z), w = H.water.find(q => q.lvl != null && H.ell(q, x, z) < (q.ocean ? 1.0 : 1.0) && y < q.lvl + .05);
    if (w) return {k:'lie', lie:4, x, y:w.lvl, z, d:Math.hypot(x - S.ball[0], z - S.ball[2])};
    if (y < g){ return {k:'lie', lie:H.inBounds(x, z) ? H.lie(x, z) : 7, x, y:g, z, d:Math.hypot(x - S.ball[0], z - S.ball[2])}; }
    prev = t; }
  return null; }
function rfRead(force){ const h = rfCast(); RFD.hit = h; const el = $('rfRead'), sub = $('rfSub'), set = $('rfSet');
  if (!h){ el.textContent = '- - -'; sub.textContent = 'Nothing in range'; set.classList.add('hide'); return; }
  const yds = Math.round(h.d*YD), dy = h.y - S.ball[1], plays = Math.round((h.d + dy)*YD), what = h.k === 'flag' ? 'FLAG' : h.k === 'trees' ? 'Trees' : LIEW[h.lie] || 'Ground';
  const key = what + yds; if (key !== RFD.lastKey){ RFD.lastKey = key; if (h.k === 'flag' && !force){ try { navigator.vibrate && navigator.vibrate(25); } catch(e){} try { SND.tick && SND.tick(); } catch(e){} } }
  el.textContent = yds + ' yds'; $('rf').classList.toggle('lock', h.k === 'flag');
  sub.textContent = `${what}${Math.abs(dy) > 1 ? ` · plays ${plays} (${dy > 0 ? 'up' : 'down'} ${Math.round(Math.abs(dy)*3.28)} ft)` : ''}`;
  set.classList.toggle('hide', h.k === 'trees' || !H.inBounds(h.x, h.z)); }
{ const rf = $('rf'); let drag = null;
  rf.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; drag = {x:e.clientX, y:e.clientY, yaw:RFD.yaw, pitch:RFD.pitch}; try { rf.setPointerCapture(e.pointerId); } catch(_){} });
  rf.addEventListener('pointermove', e => { if (!drag) return; const k = RFD.zoom*Math.PI/180/innerHeight; RFD.yaw = drag.yaw - (e.clientX - drag.x)*k*1.1; RFD.pitch = clamp(drag.pitch + (e.clientY - drag.y)*k*1.1, -.35, .25); rfRead(); });
  rf.addEventListener('pointerup', () => { drag = null; });
  $('rfClose').onclick = rfClose; $('rfPin').onclick = () => { rfOpen(); };
  $('rfZoom').onclick = () => { RFD.zoom = RFD.zoom > 4 ? 3 : RFD.zoom > 2.5 ? 12 : 7; cam.fov = RFD.zoom; cam.updateProjectionMatrix(); $('rfZoom').textContent = RFD.zoom === 3 ? '6x' : RFD.zoom === 12 ? '2x' : '4x'; };
  $('rfSet').onclick = () => { const h = RFD.hit; if (!h) return; rfClose(); if (h.k === 'flag') setAim(H.pin[0], H.pin[1]); else setAim(h.x, h.z); };
  $('bRF').onclick = rfOpen; }

/* ======================= recorded swing =======================
   A motion-captured drive (Mixamo "Golf Drive"), retargeted offline onto our skeleton:
   per frame, the hips position and every bone's local rotation. The club rides rigidly in the lead hand,
   set at address so its head sits behind the ball. Partial swings stop the backswing early and blend into the downswing. */
const MOCAP_WOOD = [[0,0.9047,0,0.2089,0.0601,-0.0027,0.9761,0.1282,0.0292,0.02,0.9911,0.0999,0.0107,0.0076,0.9949,0.1451,-0.0129,0.0115,0.9893,0.2329,-0.0324,0.0538,0.9705,-0.2164,-0.4286,-0.1541,0.8635,-0.2488,-0.0972,-0.0058,0.9636,0.1322,0.3998,0.2936,0.8582,-0.351,0.3363,0.1452,0.8617,-0.0138,-0.0134,0.0011,0.9998,-0.0655,-0.4124,-0.0085,0.9086,-0.3992,0.0193,0.0215,0.9164,0.217,-0.0041,0.0079,0.9761,0.1703,-0.0144,-0.0475,0.9841,-0.3701,-0.0575,-0.0674,0.9247,0.2013,0.035,-0.0362,0.9782,0.1575,0.0396,0.1024,0.9814],[-0.0074,0.9051,0.0001,0.205,0.0557,-0.0023,0.9772,0.128,0.0304,0.0182,0.9911,0.1001,0.0097,0.0069,0.9949,0.1404,-0.018,0.0072,0.9899,0.2305,-0.0401,0.0595,0.9704,-0.2075,-0.427,-0.1446,0.8682,-0.2593,-0.1022,-0.006,0.9604,0.135,0.4102,0.2906,0.8538,-0.3453,0.332,0.1569,0.8637,-0.022,-0.0096,0.0013,0.9997,-0.0565,-0.4056,-0.017,0.9121,-0.3939,0.0229,0.0256,0.9185,0.2143,-0.007,0.0093,0.9767,0.1719,-0.0126,-0.0525,0.9836,-0.3696,-0.0544,-0.0623,0.9255,0.2055,0.0309,-0.0373,0.9775,0.157,0.0417,0.0992,0.9817],[-0.0152,0.9054,0.0001,0.2016,0.0492,-0.002,0.9782,0.1275,0.0305,0.0156,0.9912,0.1001,0.0083,0.0059,0.9949,0.1356,-0.0235,0.0031,0.9905,0.2283,-0.046,0.0639,0.9704,-0.2041,-0.4203,-0.1396,0.873,-0.2637,-0.1042,-0.0061,0.9589,0.1388,0.4111,0.2854,0.8546,-0.3387,0.33,0.1664,0.8652,-0.0324,-0.0047,0.0015,0.9995,-0.0494,-0.4034,-0.0255,0.9133,-0.3886,0.0262,0.0312,0.9205,0.2113,-0.0081,0.0106,0.9773,0.1735,-0.0106,-0.0585,0.983,-0.3697,-0.0508,-0.056,0.9261,0.209,0.0278,-0.0384,0.9768,0.1569,0.044,0.0952,0.982],[-0.0232,0.9058,0.0003,0.1986,0.04,-0.0021,0.9793,0.127,0.0292,0.0119,0.9914,0.1,0.0062,0.0045,0.995,0.1303,-0.0289,-0.0003,0.991,0.2261,-0.0494,0.0667,0.9706,-0.2056,-0.4121,-0.1364,0.8771,-0.263,-0.1039,-0.0061,0.9592,0.1452,0.4054,0.2776,0.8588,-0.335,0.3302,0.1746,0.865,-0.0388,-0.0017,0.0016,0.9992,-0.0462,-0.4061,-0.033,0.9121,-0.3832,0.0303,0.0386,0.9223,0.2087,-0.0072,0.0111,0.9779,0.1747,-0.0084,-0.0643,0.9825,-0.3702,-0.0466,-0.0485,0.9265,0.2116,0.0261,-0.0391,0.9762,0.1575,0.0463,0.0901,0.9823],[-0.0311,0.906,0.0005,0.196,0.0271,-0.0028,0.9802,0.1264,0.0255,0.0068,0.9916,0.0998,0.0032,0.0027,0.995,0.1245,-0.0342,-0.0026,0.9916,0.2236,-0.049,0.0673,0.9711,-0.2105,-0.4055,-0.1318,0.8797,-0.2599,-0.1025,-0.006,0.9602,0.1567,0.3962,0.2666,0.8645,-0.3304,0.3305,0.1808,0.8654,-0.0497,0.0034,0.0019,0.9988,-0.0424,-0.4171,-0.042,0.9069,-0.3781,0.0343,0.0479,0.9239,0.2075,-0.0031,0.012,0.9781,0.175,-0.0062,-0.0701,0.982,0.3713,0.0429,0.0397,-0.9267,-0.2137,-0.0275,0.0377,-0.9758,0.1588,0.0483,0.0826,0.9827],[-0.0386,0.9062,0.0008,0.1936,0.0095,-0.0044,0.981,0.1256,0.0189,0.0003,0.9919,0.0995,-0.001,0.0002,0.995,0.1179,-0.0391,-0.0029,0.9923,0.2206,-0.0434,0.0648,0.9722,-0.2157,-0.4048,-0.1216,0.8802,-0.2586,-0.1018,-0.006,0.9606,0.1749,0.3887,0.2522,0.8687,-0.3269,0.3301,0.1864,0.8657,-0.062,0.0092,0.0021,0.998,-0.0389,-0.4356,-0.0528,0.8978,-0.3732,0.0395,0.0597,0.925,0.2089,0.004,0.0126,0.9778,0.1734,-0.0038,-0.0754,0.982,0.3721,0.0385,0.0289,-0.9269,0.214,0.0324,-0.0354,0.9757,-0.1612,-0.0502,-0.0746,-0.9828],[-0.0453,0.9062,0.0013,0.1914,-0.0131,-0.0072,0.9814,0.1247,0.0087,-0.0078,0.9921,0.0991,-0.0066,-0.0029,0.995,0.1103,-0.0436,-0.0003,0.9929,0.2171,-0.0316,0.0589,0.9739,-0.2173,-0.4109,-0.1035,0.8793,-0.265,-0.1049,-0.0061,0.9585,0.1998,0.3868,0.2349,0.8691,-0.3205,0.3258,0.1922,0.8685,-0.0843,0.0196,0.0025,0.9962,-0.0304,-0.4594,-0.069,0.885,-0.3686,0.0453,0.0738,0.9256,0.2137,0.0149,0.0138,0.9767,0.1697,-0.0014,-0.0796,0.9823,0.3724,0.0343,0.0157,-0.9273,0.2124,0.0411,-0.0319,0.9758,-0.1649,-0.0519,-0.0659,-0.9827],[-0.0511,0.906,0.002,0.1891,-0.0408,-0.0112,0.981,0.1234,-0.0055,-0.0174,0.9922,0.0986,-0.0138,-0.0065,0.995,0.1018,-0.0474,0.0058,0.9937,0.213,-0.013,0.0494,0.9757,-0.2122,-0.417,-0.0796,0.8802,-0.2858,-0.1147,-0.0065,0.9514,0.2302,0.3875,0.2164,0.866,-0.3131,0.3163,0.2006,0.8727,-0.1131,0.0332,0.0031,0.993,-0.0171,-0.4834,-0.0906,0.8706,-0.3634,0.0521,0.09,0.9258,0.2215,0.0284,0.0157,0.9746,0.1636,0.0008,-0.0841,0.9829,0.3717,0.0304,0.0005,-0.9279,0.209,0.0545,-0.0264,0.976,-0.1698,-0.0535,-0.0566,-0.9824],[-0.0558,0.9056,0.003,0.1865,-0.0731,-0.0164,0.9796,0.1217,-0.0238,-0.0284,0.9919,0.098,-0.0226,-0.0107,0.9949,0.0929,-0.0506,0.0159,0.9943,-0.2086,-0.0124,-0.0364,-0.9772,-0.2012,-0.4136,-0.0582,0.886,-0.3223,-0.1321,-0.0072,0.9374,0.2644,0.3818,0.1988,0.863,-0.3085,0.3009,0.2149,0.8764,-0.14,0.0458,0.0036,0.9891,-0.0034,-0.5016,-0.117,0.8571,0.3579,-0.0598,-0.1077,-0.9256,-0.233,-0.0446,-0.0187,-0.9713,0.1547,0.0028,-0.0881,0.984,0.3697,0.0256,-0.0167,-0.9286,0.2045,0.0711,-0.0207,0.9761,-0.1756,-0.0549,-0.0476,-0.9818],[-0.0595,0.9048,0.0045,0.1836,-0.1086,-0.0227,0.9767,0.1195,-0.0456,-0.0404,0.991,0.0973,-0.0326,-0.0153,0.9946,-0.0844,0.0531,-0.0299,-0.9946,0.2043,0.0438,0.0205,0.9777,-0.1899,-0.4069,-0.044,0.8924,-0.3638,-0.1518,-0.008,0.919,0.2956,0.3674,0.1806,0.8631,-0.2974,0.28,0.2295,0.8834,-0.1804,0.0648,0.0044,0.9815,0.0086,-0.5138,-0.1503,0.8446,0.3515,-0.0702,-0.1267,-0.9249,-0.2473,-0.0614,-0.0212,-0.9668,0.1435,0.0045,-0.0912,0.9854,0.3666,0.0223,-0.0332,-0.9295,0.1996,0.0818,-0.0118,0.9764,-0.1824,-0.0653,-0.0351,-0.9804],[-0.0625,0.9037,0.0063,0.18,-0.1461,-0.0302,0.9723,0.1167,-0.0704,-0.0529,0.9893,-0.0966,0.0437,0.0203,-0.9942,0.077,-0.0551,0.0474,0.9944,0.2003,0.0802,0.0019,0.9764,0.1909,0.4107,0.0403,-0.8906,-0.3899,-0.1643,-0.0085,0.906,0.3148,0.3417,0.1583,0.8713,0.2767,-0.2299,-0.2527,-0.8982,-0.246,0.0959,0.0057,0.9645,0.0194,-0.4903,-0.1853,0.8514,0.3438,-0.0833,-0.1469,-0.9237,-0.263,-0.0778,-0.0229,-0.9614,0.1313,0.0059,-0.0941,0.9869,0.3619,0.0189,-0.0492,-0.9307,0.1945,0.0825,-0.0024,0.9774,0.1898,0.0864,0.0202,0.9778],[-0.0651,0.9022,0.0086,0.1758,-0.1842,-0.0389,0.9663,-0.1131,0.0971,0.0656,-0.9867,0.0957,-0.0554,-0.0253,0.9935,0.0717,-0.0565,0.0673,0.9936,0.1962,0.1202,-0.0184,0.973,0.2149,0.4289,0.0474,-0.8761,-0.3857,-0.1623,-0.0084,0.9082,0.316,0.2968,0.1288,0.8919,0.2587,-0.1618,-0.2784,-0.9107,-0.316,0.1291,0.0071,0.9399,0.0107,-0.4372,-0.2044,0.8758,0.3348,-0.0986,-0.1672,-0.9221,-0.2798,-0.0927,-0.0252,-0.9552,0.1183,0.0069,-0.0969,0.9882,0.3556,0.0153,-0.0658,-0.9322,0.1908,0.0824,0.007,0.9781,0.1963,0.1087,0.0052,0.9745],[-0.0675,0.9003,0.0114,0.1707,-0.2215,-0.0487,0.9589,-0.1088,0.1247,0.0777,-0.9831,0.0947,-0.0672,-0.0304,0.9928,0.0695,-0.0569,0.0878,0.9921,0.1915,0.1619,-0.0396,0.9672,0.2575,0.4506,0.0608,-0.8526,0.3566,0.1484,0.0079,-0.9224,-0.2994,-0.228,-0.0883,-0.9223,0.2523,-0.109,-0.2902,-0.9167,-0.3761,0.1577,0.0083,0.913,-0.0262,-0.4,-0.2297,0.8869,0.3249,-0.1163,-0.1865,-0.9199,-0.297,-0.1019,-0.0288,-0.949,0.1052,0.0096,-0.1008,0.9893,0.3479,0.0114,-0.0831,-0.9338,0.1892,0.0832,0.0153,0.9783,0.2012,0.1292,-0.0085,0.971],[-0.07,0.8978,0.0146,-0.1648,0.2573,0.0595,-0.9503,0.1037,-0.1523,-0.089,0.9788,0.0935,-0.0787,-0.0354,0.9919,0.071,-0.0562,0.1076,0.9901,0.1856,0.2036,-0.0608,0.9594,0.3019,0.4692,0.0692,-0.827,0.3273,0.1345,0.0073,-0.9353,-0.265,-0.1485,-0.0361,-0.9521,0.2579,-0.0723,-0.2946,-0.9173,-0.4276,0.1823,0.0093,0.8854,0.0689,0.3766,0.2873,-0.878,-0.3154,0.1377,0.2018,0.917,-0.3143,-0.0947,-0.0357,-0.9439,0.0927,0.0221,-0.1093,0.9894,-0.3392,-0.007,0.1003,0.9353,0.1906,0.0813,0.023,0.978,0.204,0.1506,-0.0223,0.9671],[-0.0729,0.8951,0.0179,-0.1583,0.2914,0.071,-0.9407,0.098,-0.1793,-0.0991,0.9739,0.092,-0.0896,-0.0401,0.9909,0.0761,-0.0546,0.1256,0.9876,0.1787,0.244,-0.0814,0.9497,0.3389,0.4883,0.0628,-0.8017,0.3135,0.1279,0.007,-0.9409,0.208,0.0822,-0.003,0.9747,0.2806,-0.049,-0.2983,-0.911,-0.4622,0.199,0.0099,0.8641,0.1,0.349,0.3402,-0.8674,-0.305,0.1633,0.2185,0.9125,0.3309,0.0827,0.0383,0.9393,-0.0798,-0.035,0.1149,-0.9895,-0.3299,-0.0005,0.1174,0.9367,0.1945,0.079,0.0292,0.9773,0.2048,0.1702,-0.0347,0.9633],[-0.0761,0.8922,0.0211,-0.1514,0.3235,0.0831,-0.9303,0.0916,-0.205,-0.1078,0.9685,0.0902,-0.0997,-0.0445,0.9899,0.0842,-0.0525,0.141,0.985,0.1713,0.2822,-0.1009,0.9385,0.3711,0.5131,0.0369,-0.7731,0.309,0.1258,0.007,-0.9427,0.1443,0.0516,-0.0008,0.9882,0.3196,-0.0314,-0.3131,-0.8938,-0.4777,0.2064,0.0102,0.8539,0.1269,0.3057,0.3872,-0.8605,-0.2925,0.189,0.2387,0.9065,0.3463,0.064,0.031,0.9354,-0.0663,-0.0544,0.1176,-0.9894,-0.3197,0.0064,0.1337,0.938,0.1996,0.077,0.0357,0.9762,0.2048,0.1872,-0.0469,0.9596],[-0.0798,0.8895,0.024,-0.1442,0.3537,0.0953,-0.9193,0.0846,-0.229,-0.1152,0.9629,0.0879,-0.1087,-0.0485,0.989,0.0949,-0.0499,0.1534,0.9823,0.1632,0.3174,-0.1189,0.9265,0.3967,0.5407,-0.0111,-0.7417,0.3138,0.128,0.007,-0.9408,0.0855,0.0606,0.0158,0.9944,0.3569,-0.0246,-0.3329,-0.8725,0.4905,-0.2126,-0.0105,-0.845,-0.1842,-0.2415,-0.4287,0.8509,-0.2794,0.2146,0.2589,0.8994,0.3602,0.0417,0.0213,0.9317,-0.0539,-0.0771,0.1168,-0.9887,-0.3086,0.014,0.1492,0.9393,0.2047,0.0739,0.042,0.9751,0.2044,0.2034,-0.0588,0.9557],[-0.0839,0.887,0.0263,-0.1369,0.3818,0.1073,-0.9077,0.0771,-0.2513,-0.1212,0.9572,0.0852,-0.1167,-0.0521,0.9881,0.1082,-0.0466,0.1629,0.9796,0.1543,0.3491,-0.1347,0.9144,0.4059,0.5634,-0.0843,-0.7147,0.3451,0.1429,0.0077,-0.9276,0.0249,0.0931,0.0275,0.995,0.3754,-0.0421,-0.3292,-0.8654,0.5186,-0.2261,-0.011,-0.8245,0.2396,0.2045,0.4605,-0.8299,-0.2658,0.2389,0.2782,0.8915,0.3721,0.0203,0.0117,0.9279,-0.0438,-0.1005,0.1131,-0.9875,-0.2966,0.0225,0.1648,0.9404,0.2093,0.0723,0.0462,0.9741,0.2038,0.2166,-0.0688,0.9523],[-0.0881,0.885,0.028,-0.1294,0.4077,0.1189,-0.896,0.0692,-0.2716,-0.1265,0.9516,0.0821,-0.1237,-0.0556,0.9874,0.1237,-0.0428,0.1695,0.9768,0.1446,0.3772,-0.1479,0.9027,0.3975,0.5721,-0.1765,-0.6954,0.4096,0.1737,0.0089,-0.8955,-0.0277,0.1375,0.0414,0.9892,0.3728,-0.0688,-0.3073,-0.8729,0.5643,-0.2482,-0.0119,-0.7873,0.2811,0.1885,0.4748,-0.8124,-0.2517,0.2616,0.2967,0.8833,0.3817,0.0012,0.0025,0.9243,-0.0365,-0.1228,0.1085,-0.9858,-0.2838,0.0312,0.1796,0.9414,0.213,0.0724,0.0499,0.9731,0.2036,0.2267,-0.0774,0.9493],[-0.092,0.8832,0.0293,-0.1217,0.4313,0.13,-0.8845,0.0613,-0.2899,-0.1313,0.946,0.0787,-0.1295,-0.0591,0.9867,0.1405,-0.0389,0.1735,0.974,0.1351,0.4017,-0.1583,0.8918,0.3833,0.5652,-0.2703,-0.6787,0.4891,0.2119,0.0104,-0.8461,-0.066,0.1736,0.0724,0.9799,0.3536,-0.0969,-0.2657,-0.8916,0.6199,-0.2752,-0.0129,-0.7347,0.3297,0.1815,0.4582,-0.8053,-0.2376,0.2823,0.3139,0.8748,0.3898,-0.0173,-0.0068,0.9207,-0.0311,-0.1458,0.1019,-0.9836,-0.2708,0.0396,0.1923,0.9424,0.2164,0.0712,0.0541,0.9722,0.2027,0.2363,-0.0857,0.9464],[-0.0951,0.8815,0.0306,-0.1139,0.4521,0.1405,-0.8734,0.0537,-0.3064,-0.1363,0.9406,0.0753,-0.1343,-0.063,0.9861,0.1575,-0.0349,0.1753,0.9712,0.1265,0.4228,-0.166,0.8818,0.3779,0.5513,-0.3477,-0.6575,0.5597,0.246,0.0118,-0.7912,-0.0853,0.1859,0.1206,0.9714,-0.3269,0.1155,0.2111,0.9139,-0.6762,0.3028,0.014,0.6714,0.3734,0.1766,0.4218,-0.8072,-0.2238,0.2992,0.3294,0.8671,0.397,-0.0328,-0.0151,0.9171,-0.0275,-0.1675,0.0965,-0.9808,-0.2583,0.0471,0.2027,0.9434,0.2201,0.0705,0.0592,0.9711,0.2013,0.2449,-0.0935,0.9438],[-0.097,0.8796,0.0322,-0.1063,0.47,0.1503,-0.8633,0.0472,-0.3209,-0.1424,0.9351,0.0723,-0.138,-0.0674,0.9855,0.1735,-0.0306,0.1749,0.9687,0.1193,0.4406,-0.1717,0.873,-0.3908,-0.5434,0.3991,0.6266,-0.6052,-0.2681,-0.0127,0.7495,-0.0927,0.1848,0.1601,0.9652,-0.3044,0.114,0.1584,0.9323,-0.7255,0.3272,0.0149,0.6053,0.3858,0.1672,0.401,-0.8139,-0.2111,0.3129,0.3432,0.8601,0.4045,-0.0446,-0.0223,0.9132,-0.0242,-0.1865,0.0909,-0.9779,-0.2474,0.0534,0.2111,0.9441,0.2257,0.0694,0.0638,0.9696,0.1989,0.2523,-0.1002,0.9417],[-0.097,0.8771,0.0344,-0.099,0.4849,0.1591,-0.8543,0.0424,-0.3336,-0.15,0.9297,0.0701,-0.1407,-0.0725,0.9849,0.1871,-0.0256,0.1728,0.9667,0.1134,0.4556,-0.1762,0.8652,-0.4211,-0.5486,0.4236,0.585,-0.6175,-0.2741,-0.0129,0.7372,-0.1116,0.1856,0.1707,0.9612,-0.2978,0.0892,0.1169,0.9432,-0.7605,0.3446,0.0156,0.5501,0.365,0.1559,0.4131,-0.8197,-0.2005,0.3228,0.3551,0.8541,0.4136,-0.0524,-0.0289,0.9085,-0.0213,-0.2022,0.0874,-0.9752,-0.2394,0.0583,0.2162,0.9447,0.2339,0.0711,0.0703,0.9671,0.1945,0.2578,-0.1057,0.9405],[-0.0945,0.8742,0.0372,-0.0924,0.497,0.1661,-0.8467,0.04,-0.3443,-0.1594,0.9244,0.0691,-0.1426,-0.0784,0.9842,0.1971,-0.0191,0.1692,0.9655,0.1074,0.4684,-0.1803,0.8582,-0.4547,-0.5651,0.4227,0.5433,-0.6018,-0.2664,-0.0126,0.7528,-0.1499,0.1818,0.1534,0.9597,-0.3104,0.0469,0.0954,0.9446,-0.7765,0.3527,0.0159,0.5219,0.3327,0.1459,0.4332,-0.8248,-0.192,0.3264,0.3637,0.8511,0.4244,-0.0536,-0.0337,0.9033,-0.0177,-0.2159,0.0853,-0.9725,-0.2348,0.0606,0.2182,0.9453,0.2435,0.077,0.0785,0.9636,0.1905,0.2572,-0.1094,0.9411],[-0.0889,0.8711,0.0397,-0.087,0.5067,0.1704,-0.8406,0.0402,-0.353,-0.17,0.9192,0.0693,-0.1439,-0.0843,0.9835,0.2033,-0.0113,0.1655,0.965,0.1001,0.4796,-0.1844,0.852,-0.4838,-0.5877,0.3973,0.5125,-0.5661,-0.2491,-0.0119,0.7857,-0.1921,0.1584,0.115,0.9617,-0.3345,0.0035,0.0988,0.9372,-0.7738,0.3514,0.0158,0.5267,0.3129,0.1313,0.4364,-0.8333,-0.187,0.3248,0.3679,0.851,0.4362,-0.0469,-0.036,0.8979,-0.0143,-0.2263,0.0851,-0.9702,-0.2343,0.062,0.2171,0.9456,0.2533,0.0818,0.0832,0.9603,0.1876,0.2574,-0.1093,0.9416],[-0.0799,0.8685,0.041,-0.0835,0.5135,0.171,-0.8368,0.0434,-0.3596,-0.1806,0.9144,0.0708,-0.145,-0.0895,0.9828,0.2062,-0.0032,0.1627,0.9649,0.0913,0.4886,-0.1882,0.8471,-0.5066,-0.6092,0.3457,0.5027,-0.5223,-0.2279,-0.0111,0.8217,-0.2134,0.0981,0.0622,0.97,-0.3616,-0.0258,0.1209,0.9241,-0.7573,0.343,0.0155,0.5555,0.3175,0.1119,0.4223,-0.8416,-0.1876,0.3191,0.3672,0.8533,0.4486,-0.0347,-0.0369,0.8923,-0.0136,-0.233,0.0864,-0.9685,-0.2385,0.0649,0.2155,0.9447,0.261,0.0836,0.0808,0.9583,0.1866,0.2584,-0.1041,0.9421],[-0.0669,0.867,0.0401,-0.0835,0.5147,0.1671,-0.8367,0.0497,-0.3644,-0.1882,0.9106,0.0735,-0.1465,-0.0925,0.9821,0.2074,0.0042,0.1599,0.9651,0.0818,0.4934,-0.1908,0.8447,-0.523,-0.6188,0.2766,0.5168,-0.4881,-0.2114,-0.0104,0.8467,-0.1997,0.0028,0.0059,0.9798,-0.388,-0.0365,0.1509,0.9085,-0.7358,0.3323,0.0151,0.5898,0.3489,0.104,0.4013,-0.8405,-0.1979,0.3116,0.3616,0.8562,0.4603,-0.0182,-0.0358,0.8868,-0.0168,-0.2337,0.0841,-0.9685,-0.2478,0.0676,0.2088,0.9436,0.2608,0.0824,0.0808,0.9585,0.1944,0.26,-0.0951,0.941],[-0.0498,0.8668,0.0371,-0.089,0.5052,0.1588,-0.8436,0.0601,-0.3679,-0.1893,0.9084,0.0777,-0.1491,-0.0918,0.9815,0.2071,0.0093,0.1552,0.9659,0.0759,0.4901,-0.1913,0.847,-0.5293,-0.6092,0.2207,0.5477,-0.4875,-0.2111,-0.0104,0.8471,-0.1494,-0.0723,-0.0425,0.9852,-0.4093,-0.0298,0.1823,0.8935,-0.7219,0.3254,0.0149,0.6105,0.3872,0.1172,0.3839,-0.83,-0.2229,0.3047,0.3506,0.8571,0.4698,-0.0037,-0.0352,0.8821,-0.0221,-0.233,0.0765,-0.9692,-0.2632,0.0699,0.1952,0.9422,0.251,0.0812,0.0826,0.961,0.2058,0.2522,-0.0825,0.9419],[-0.0283,0.8674,0.0331,-0.1012,0.4768,0.1463,-0.8609,0.0754,-0.37,-0.1801,0.9083,0.0839,-0.1531,-0.0861,0.9809,0.2023,0.0107,0.1453,0.9684,0.0798,0.474,-0.1881,0.8565,-0.5189,-0.5801,0.2072,0.5927,-0.5363,-0.2347,-0.0114,0.8107,-0.0678,-0.0541,-0.0889,0.9923,-0.4187,-0.005,0.1999,0.8858,-0.7213,0.3251,0.0149,0.6114,0.394,0.1369,0.3922,-0.8199,-0.2641,0.2925,0.3306,0.8576,0.4758,0.0087,-0.0342,0.8789,-0.0273,-0.2288,0.0626,-0.9711,-0.2866,0.0697,0.1748,0.9394,0.236,0.0801,0.0782,0.9653,0.2137,0.2316,-0.0608,0.9471],[-0.0027,0.8683,0.0297,-0.1193,0.4201,0.1292,-0.8903,0.0955,-0.3702,-0.1582,0.9104,0.0916,-0.158,-0.0747,0.9803,0.1915,0.0078,0.1293,0.9729,0.0973,0.4406,-0.1819,0.8737,-0.4897,-0.5325,0.2195,0.6546,-0.609,-0.2699,-0.0127,0.7457,0.0072,0.0234,-0.1511,0.9882,-0.4008,0.0364,0.1969,0.894,-0.7317,0.3303,0.015,0.5961,0.3626,0.151,0.4291,-0.8134,-0.3169,0.2685,0.2965,0.86,0.4764,0.0182,-0.0339,0.8784,-0.0313,-0.2062,0.0435,-0.977,-0.3184,0.067,0.1492,0.9337,0.2262,0.0781,0.0513,0.9696,0.211,0.2025,-0.0174,0.9561],[0.026,0.8692,0.0283,-0.14,0.3279,0.106,-0.9282,0.1173,-0.3673,-0.124,0.9143,0.0994,-0.1628,-0.0579,0.9799,0.1757,0.0025,0.1076,0.9785,0.1245,0.3897,-0.1717,0.8962,0.4482,0.4844,-0.2211,-0.7181,0.6511,0.2905,0.0135,-0.7011,0.0093,0.0024,-0.1883,0.9821,0.3488,-0.0792,-0.1722,-0.9178,0.7395,-0.3342,-0.0152,-0.5841,0.3806,0.195,0.4061,-0.8076,-0.3701,0.2236,0.2414,0.8688,0.4663,0.0203,-0.0354,0.8837,-0.0405,-0.1631,0.0452,-0.9847,-0.3494,0.0575,0.1065,0.9291,0.2233,0.0715,0.01,0.9721,0.1955,0.1645,0.0396,0.966],[0.0561,0.8712,0.0293,0.1581,-0.1999,-0.0754,0.964,-0.1364,0.3597,0.0809,-0.9195,0.1051,-0.1657,-0.0373,0.9798,0.1601,-0.0009,0.0821,0.9837,0.1486,0.3263,-0.1561,0.9204,0.4084,0.4802,-0.1894,-0.7528,0.6343,0.2823,0.0132,-0.7196,-0.0173,-0.0765,-0.1966,0.9774,0.2934,-0.0812,-0.1604,-0.9389,-0.7302,0.3295,0.015,0.5984,-0.4397,-0.2742,-0.3413,0.7842,0.4118,-0.1682,-0.158,-0.8815,-0.4412,-0.0254,0.0307,-0.8965,0.0559,0.1123,-0.0259,0.9918,0.3654,-0.0374,-0.0488,-0.9288,0.2302,0.0573,-0.0487,0.9702,0.1649,0.1194,0.0936,0.9746],[0.0849,0.8752,0.0316,0.1685,-0.0468,-0.0386,0.9838,-0.1489,0.3453,0.0334,-0.926,0.1078,-0.1647,-0.0151,0.9803,0.1551,-0.0014,0.0574,0.9862,0.1542,0.2531,-0.1416,0.9445,0.3762,0.5305,-0.1254,-0.7492,0.5591,0.2457,0.0118,-0.7917,-0.0344,-0.1357,-0.2018,0.9694,0.2502,-0.0514,-0.1638,-0.9529,-0.6892,0.3092,0.0143,0.6551,-0.4795,-0.3915,-0.2939,0.7283,-0.4247,0.1102,0.0554,0.8969,0.4001,0.0368,-0.0209,0.9155,0.081,0.0529,0.0089,0.9953,0.3705,-0.0083,0.0457,-0.9277,0.2687,0.0262,-0.0658,0.9606,-0.1569,-0.0925,-0.111,-0.977],[0.1099,0.8816,0.0338,0.168,0.1098,-0.0017,0.9796,0.1533,-0.3197,0.0157,0.9349,-0.1079,0.1578,-0.0063,-0.9815,0.1647,-0.0044,0.039,0.9856,0.1474,0.1669,-0.1326,0.9658,0.3583,0.5874,-0.0496,-0.7239,0.4242,0.1807,0.0092,-0.8873,-0.0448,-0.0966,-0.2262,0.9682,0.219,0.0116,-0.1968,-0.9556,-0.651,0.2905,0.0135,0.7012,-0.4125,-0.5127,-0.3087,0.6868,-0.3984,0.0572,-0.0433,0.9144,0.344,-0.02,-0.0392,0.9379,0.103,0.0506,0.0267,0.993,-0.3388,-0.013,-0.1413,0.9301,0.306,-0.0056,-0.0715,0.9493,0.1745,0.0753,0.1302,0.9731],[0.1288,0.889,0.0352,0.1572,0.248,0.0284,0.9555,0.1487,-0.278,0.0638,0.9468,0.1062,-0.1431,0.0259,0.9837,-0.1807,0.0134,-0.0292,-0.983,-0.1488,-0.0699,0.1124,-0.98,-0.3519,-0.5667,-0.0542,0.743,-0.2822,-0.113,-0.0064,0.9527,0.022,-0.0454,0.2321,-0.9714,-0.2705,-0.0188,0.1667,0.948,-0.5426,0.2377,0.0115,0.8056,0.1813,0.5766,0.3123,-0.7329,-0.3426,0.025,-0.1201,0.9314,0.2846,-0.0781,-0.0498,0.9541,0.1217,0.0388,0.048,0.9906,-0.2778,-0.0318,-0.2094,0.937,0.3363,-0.0285,-0.0727,0.9385,0.1814,0.0634,0.1481,0.9701],[0.1418,0.8953,0.0355,0.1391,0.357,0.0476,0.9225,0.1355,-0.2183,0.1085,0.9603,0.1029,-0.12,0.0435,0.9865,0.1927,-0.025,0.0256,0.9806,0.1509,-0.0254,-0.0719,0.9856,-0.331,-0.431,-0.2078,0.8133,-0.2273,-0.087,-0.0054,0.9699,0.0516,0.2377,-0.1077,0.964,-0.2934,0.0585,0.1325,0.945,-0.4344,0.1856,0.0094,0.8814,0.1342,-0.5285,-0.192,0.816,-0.2823,0.0022,-0.1548,0.9467,0.2382,-0.0756,-0.0637,0.9662,0.1454,-0.0128,0.083,0.9858,-0.2069,-0.0532,-0.2433,0.9461,0.3518,-0.0345,-0.0659,0.9331,0.1893,0.0511,0.1577,0.9678],[0.15,0.8985,0.0352,0.1185,0.4407,0.0603,0.8878,0.1146,-0.1436,0.1437,0.9724,0.098,-0.0892,0.058,0.9895,0.1945,-0.0356,0.0267,0.9799,0.1489,-0.1097,-0.0431,0.9818,-0.1467,-0.3341,-0.2091,0.9073,-0.5274,-0.2303,-0.0112,0.8177,0.1268,0.3642,0.1336,0.9129,-0.2672,0.182,0.0688,0.9438,-0.4848,0.2098,0.0104,0.849,0.3366,-0.4357,0.019,0.8346,-0.228,-0.014,-0.1818,0.9564,0.2106,-0.0879,-0.0643,0.9715,0.1512,-0.0113,0.1047,0.9829,-0.1384,-0.0756,-0.2524,0.9547,0.3551,-0.0329,-0.0589,0.9324,0.1911,0.0362,0.1615,0.9675],[0.1558,0.8981,0.0348,0.0992,0.5102,0.0713,0.8513,0.0886,-0.0591,0.1655,0.9804,0.0916,-0.0533,0.0688,0.992,0.1823,-0.044,0.0249,0.9819,0.1573,-0.1748,-0.0319,0.9714,-0.0517,-0.2311,-0.1495,0.96,-0.7224,-0.3256,-0.0149,0.6098,0.1525,0.3759,0.2824,0.8693,-0.3051,0.3398,-0.0013,0.8896,-0.5647,0.2484,0.0119,0.7869,0.3824,-0.3964,0.1604,0.8191,-0.1798,-0.0259,-0.2025,0.9623,0.1958,-0.091,-0.0621,0.9744,0.1465,-0.0195,0.1377,0.9794,-0.0758,-0.0989,-0.2525,0.9595,0.3565,-0.038,-0.0511,0.9321,0.1827,0.0249,0.1593,0.9699],[0.1614,0.8946,0.0347,0.0823,0.5769,0.0826,0.8084,0.0605,0.0294,0.1745,0.9824,0.0843,-0.0149,0.0767,0.9934,0.1647,-0.0481,0.0222,0.9849,0.1571,-0.224,-0.0209,0.9616,-0.1035,-0.1627,-0.0859,0.9775,-0.7604,-0.3446,-0.0156,0.5503,0.1824,0.2947,0.3224,0.8809,-0.4412,0.4484,-0.0534,0.7755,-0.5108,0.2224,0.0109,0.8304,0.3123,-0.4068,0.2866,0.8092,-0.1513,-0.0441,-0.213,0.9643,0.2114,-0.0844,-0.0603,0.9719,0.1407,-0.0634,0.1535,0.976,-0.0146,-0.1248,-0.246,0.9611,0.3568,-0.0397,-0.0398,0.9325,0.1668,0.0035,0.1561,0.9736],[0.168,0.89,0.0357,0.067,0.6458,0.0939,0.7548,0.0331,0.1146,0.1744,0.9774,0.0758,0.0227,0.0829,0.9934,0.1452,-0.0534,0.0183,0.9878,0.1291,-0.2686,-0.0086,0.9545,-0.1799,-0.1855,-0.0545,0.9645,-0.7561,-0.3424,-0.0155,0.5575,0.1565,0.1373,0.362,0.9086,-0.5341,0.4764,-0.1334,0.6855,-0.4664,0.201,0.01,0.8614,0.0998,-0.3248,0.3606,0.8686,-0.1228,-0.0541,-0.2151,0.9673,0.2344,-0.0818,-0.0685,0.9663,0.1253,-0.111,0.1747,0.9703,0.0492,-0.1568,-0.2299,0.9592,0.3498,-0.0506,-0.0313,0.9349,0.1546,-0.0128,0.1491,0.9766],[0.175,0.8871,0.0381,0.0524,0.7134,0.1038,0.6911,0.0088,0.1889,0.1693,0.9673,0.0657,0.0559,0.0888,0.9923,0.1314,-0.0638,0.009,0.9892,0.0775,-0.3145,-0.0004,0.9461,0.2404,0.2249,0.0493,-0.943,0.7636,0.3462,0.0156,-0.5449,0.1871,0.0255,0.4513,0.8722,-0.5641,0.4754,-0.229,0.6351,-0.4868,0.2108,0.0104,0.8476,-0.0239,-0.2459,0.3179,0.9154,-0.1005,-0.0818,-0.2241,0.9659,0.2633,-0.0701,-0.049,0.9609,0.12,-0.1636,0.1635,0.9655,0.1127,-0.1922,-0.2012,0.9539,0.3322,-0.063,-0.0236,0.9408,0.1552,-0.0262,0.1365,0.9781],[0.1814,0.8875,0.0421,0.0389,0.7722,0.1105,0.6244,-0.0129,0.2495,0.1623,0.9546,0.0536,0.0836,0.0942,0.9906,0.1259,-0.0759,-0.0033,0.9891,0.0272,-0.3569,0.002,0.9337,-0.3089,-0.2245,-0.0778,0.9209,-0.7778,-0.3533,-0.0159,0.5195,0.2446,-0.0322,0.4778,0.8431,-0.5809,0.4796,-0.2844,0.5929,-0.5089,0.2214,0.0108,0.8318,-0.0591,-0.2128,0.2163,0.951,-0.0765,-0.1204,-0.2248,0.9639,0.2778,-0.0691,-0.0375,0.9574,0.11,-0.2011,0.1674,0.9589,0.1678,-0.2182,-0.1596,0.948,0.307,-0.0697,-0.016,0.949,0.175,-0.0388,0.1189,0.9766],[0.1864,0.8909,0.0475,0.0277,0.8171,0.1131,0.5646,-0.033,0.2961,0.1546,0.942,0.0402,0.105,0.0982,0.9888,0.1263,-0.0844,-0.0142,0.9883,-0.0049,-0.3874,0.0027,0.9219,-0.382,-0.1903,-0.13,0.895,-0.7752,-0.352,-0.0158,0.5243,0.223,-0.0382,0.454,0.8618,-0.612,0.4983,-0.2529,0.5596,-0.498,0.2162,0.0106,0.8397,-0.0745,-0.0735,0.1392,0.9847,-0.0535,-0.1358,-0.2111,0.9665,0.2823,-0.085,-0.0391,0.9547,0.1016,-0.2378,0.1803,0.949,0.2058,-0.1939,-0.0974,0.9542,0.284,-0.0856,-0.0187,0.9548,0.2249,-0.0453,0.1136,0.9667],[0.1904,0.8971,0.0535,0.0193,0.8477,0.1116,0.5183,-0.052,0.3291,0.1468,0.9314,0.0269,0.1201,0.1002,0.9873,0.1301,-0.0876,-0.0225,0.9874,-0.0178,-0.4047,0.0081,0.9142,-0.4377,-0.1534,-0.1784,0.8678,-0.7544,-0.3416,-0.0155,0.5603,0.0982,-0.009,0.4176,0.9033,-0.6405,0.5197,-0.1408,0.5476,-0.4856,0.2102,0.0104,0.8485,-0.0603,0.1511,0.1752,0.971,-0.0321,-0.141,-0.1939,0.9703,0.2731,-0.0952,-0.0406,0.9564,0.1064,-0.2385,0.1704,0.9501,0.2263,-0.1939,-0.0577,0.9528,0.2609,-0.0882,-0.0262,0.961,0.2759,-0.0273,0.1231,0.9529],[0.1933,0.9048,0.0591,0.0135,0.8667,0.1074,0.487,-0.0696,0.351,0.1393,0.9234,0.0147,0.1299,0.1005,0.9863,0.1353,-0.0874,-0.0281,0.9865,-0.0157,-0.4135,0.0182,0.9102,-0.4685,-0.1228,-0.2171,0.8475,-0.7285,-0.3287,-0.015,0.6008,-0.079,0.0231,0.3556,0.931,-0.6325,0.5381,-0.0054,0.5571,-0.5077,0.2209,0.0108,0.8327,-0.0136,0.2971,0.242,0.9236,-0.0137,-0.1416,-0.1764,0.974,0.2542,-0.101,-0.0407,0.961,0.1092,-0.2363,0.1658,0.9512,0.2378,-0.2008,-0.03,0.9498,0.2346,-0.0812,-0.0373,0.968,0.325,-0.0098,0.1281,0.9369],[0.1952,0.9122,0.064,0.0097,0.8779,0.1022,0.4678,-0.0853,0.3652,0.1332,0.9174,0.0041,0.1362,0.0999,0.9856,0.141,-0.0865,-0.0313,0.9857,-0.0027,-0.4192,0.0288,0.9075,-0.478,-0.0947,-0.251,0.8364,-0.7094,-0.3192,-0.0146,0.6282,-0.2441,0.027,0.2621,0.9333,-0.5808,0.5571,0.1019,0.5847,-0.5648,0.2484,0.0119,0.7869,-0.0013,0.3337,0.2565,0.9071,-0.0017,-0.1407,-0.1613,0.9768,0.2351,-0.0983,-0.042,0.9661,0.1191,-0.2379,0.1644,0.9498,0.2415,-0.2075,-0.0131,0.9479,0.2125,-0.0753,-0.048,0.9731,0.3623,0.0081,0.1386,0.9217],[0.1962,0.9181,0.0681,0.007,0.8845,0.0974,0.4562,-0.0987,0.3753,0.1288,0.9126,-0.0051,0.1407,0.0987,0.9851,0.1471,-0.0866,-0.0325,0.9848,0.0171,-0.4243,0.0361,0.9046,-0.4678,-0.0683,-0.2806,0.8354,-0.7041,-0.3166,-0.0145,0.6354,-0.3625,-0.0091,0.1657,0.9171,-0.5048,0.5765,0.1684,0.62,-0.6315,0.2809,0.0132,0.7226,-0.0249,0.3319,0.2159,0.9179,0.0084,-0.1356,-0.1491,0.9794,0.2165,-0.0968,-0.0417,0.9706,0.1266,-0.24,0.1654,0.9482,0.2375,-0.2128,-0.0015,0.9478,0.2012,-0.064,-0.0613,0.9755,0.3902,0.0239,0.153,0.9076],[0.1967,0.9219,0.0714,0.0045,0.889,0.0938,0.4481,-0.1097,0.3834,0.1259,0.9084,-0.013,0.1448,0.0971,0.9846,0.1535,-0.0877,-0.0322,0.9837,0.0389,-0.4295,0.0396,0.9014,-0.4397,-0.0404,-0.3027,0.8446,-0.7143,-0.3216,-0.0147,0.6213,-0.4312,-0.0694,0.0966,0.8944,-0.4284,0.5957,0.1974,0.6501,-0.6845,0.3069,0.0142,0.6612,-0.0515,0.3477,0.1335,0.9266,0.0161,-0.1299,-0.1396,0.9815,0.2031,-0.0977,-0.0411,0.9734,0.1279,-0.2403,0.1686,0.9473,0.2396,-0.2114,0.005,0.9476,0.1883,-0.0521,-0.0732,0.978,0.4095,0.0348,0.1746,0.8948],[0.1967,0.9238,0.0741,0.0025,0.8926,0.092,0.4414,-0.1182,0.391,0.1232,0.9044,-0.0195,0.149,0.0951,0.9841,0.1596,-0.0891,-0.031,0.9827,0.0593,-0.4342,0.0412,0.8979,-0.401,-0.0045,-0.3131,0.8609,-0.7344,-0.3316,-0.0151,0.592,-0.4632,-0.1229,0.0621,0.8755,-0.3703,0.6166,0.1971,0.6662,-0.7122,0.3206,0.0147,0.6243,-0.0735,0.3797,0.0391,0.9214,0.0208,-0.1263,-0.1328,0.9828,0.1962,-0.0993,-0.0418,0.9746,0.1252,-0.2386,0.1755,0.9469,0.2413,-0.2088,0.0131,0.9476,0.1791,-0.0498,-0.0785,0.9794,0.4203,0.0392,0.1862,0.8872],[0.1962,0.9242,0.0767,0.0012,0.8955,0.0915,0.4355,-0.1244,0.3987,0.1198,0.9007,-0.0247,0.1534,0.0927,0.9835,0.1646,-0.0902,-0.0291,0.9818,0.0767,-0.4377,0.0429,0.8948,-0.3616,0.0381,-0.2979,0.8826,-0.7549,-0.3418,-0.0155,0.5595,-0.4751,-0.149,0.0628,0.8649,-0.3384,0.6383,0.1843,0.6664,-0.7162,0.3226,0.0148,0.6187,-0.0989,0.4032,-0.0351,0.9091,0.0238,-0.1238,-0.128,0.9837,0.1931,-0.0997,-0.0435,0.9751,0.1192,-0.2381,0.1835,0.9463,0.2394,-0.2047,0.0181,0.9489,0.1812,-0.0561,-0.0751,0.979,0.4224,0.0371,0.1875,0.886],[0.1954,0.9239,0.079,0.0003,0.898,0.0915,0.4304,-0.1288,0.4058,0.1155,0.8974,-0.0287,0.1576,0.0901,0.983,0.168,-0.0905,-0.0269,0.9813,0.0908,-0.4393,0.0457,0.8926,-0.3286,0.0773,-0.2704,0.9016,-0.77,-0.3494,-0.0158,0.5336,-0.4788,-0.1544,0.0741,0.8611,-0.333,0.6567,0.166,0.656,-0.7079,0.3184,0.0146,0.6303,-0.1269,0.4026,-0.079,0.9031,0.0248,-0.1216,-0.1237,0.9845,0.193,-0.1006,-0.0472,0.9749,0.1136,-0.2389,0.191,0.9453,0.2358,-0.2017,0.0213,0.9504,0.1873,-0.0686,-0.0734,0.9772,0.421,0.036,0.1879,0.8867],[0.1945,0.9234,0.0813,-0.0004,0.8999,0.0913,0.4265,-0.1319,0.4117,0.1107,0.8949,-0.0317,0.1612,0.0874,0.9825,0.1701,-0.0902,-0.0246,0.981,0.102,-0.4391,0.0491,0.8913,-0.3044,0.0994,-0.2378,0.917,-0.7796,-0.3543,-0.0159,0.5162,-0.4855,-0.1557,0.0926,0.8552,-0.3424,0.6683,0.1481,0.6436,-0.6997,0.3144,0.0145,0.6413,-0.1504,0.3846,-0.0963,0.9057,0.023,-0.1207,-0.1203,0.9851,0.1961,-0.1017,-0.051,0.974,0.11,-0.2397,0.1962,0.9444,0.2329,-0.1988,0.0238,0.9517,0.1931,-0.0803,-0.0713,0.9753,0.4162,0.0361,0.1875,0.889],[0.1936,0.9229,0.0835,-0.001,0.9012,0.0904,0.4239,-0.1339,0.4157,0.1056,0.8934,-0.0338,0.1639,0.0849,0.9822,0.1713,-0.0895,-0.0226,0.9809,0.1108,-0.4373,0.0521,0.8909,-0.2904,0.1021,-0.2081,0.9284,-0.7842,-0.3566,-0.016,0.5075,-0.4909,-0.1592,0.1107,0.8494,-0.355,0.6727,0.1337,0.6353,-0.6964,0.3128,0.0144,0.6458,-0.1668,0.3642,-0.0999,0.9108,0.0198,-0.1191,-0.1173,0.9857,0.2004,-0.1027,-0.0539,0.9728,0.108,-0.2397,0.2007,0.9437,0.2298,-0.1949,0.0267,0.9532,0.1984,-0.0882,-0.0695,0.9737,0.4089,0.0376,0.1876,0.8923],[0.1927,0.9227,0.0858,-0.0013,0.9017,0.0889,0.4231,-0.1349,0.4176,0.1005,0.8929,-0.0352,0.1653,0.0826,0.9822,0.1721,-0.0885,-0.0208,0.9809,0.1175,-0.4342,0.0537,0.8915,-0.2885,0.0932,-0.1921,0.9334,-0.7841,-0.3565,-0.016,0.5077,-0.4931,-0.163,0.118,0.8464,-0.3649,0.6717,0.1239,0.6327,-0.6958,0.3125,0.0144,0.6466,-0.1771,0.3522,-0.1016,0.9134,0.017,-0.1194,-0.1144,0.9861,0.2017,-0.1032,-0.0558,0.9724,0.105,-0.2396,0.2037,0.9434,0.2252,-0.1931,0.0271,0.9546,0.205,-0.0902,-0.066,0.9724,0.4013,0.0395,0.1864,0.8959],[0.1921,0.9227,0.0883,-0.0013,0.9015,0.0868,0.424,-0.1351,0.4172,0.0958,0.8936,-0.0359,0.1655,0.0805,0.9823,0.1726,-0.0873,-0.0196,0.9809,0.1219,-0.4301,0.0536,0.8929,-0.2967,0.081,-0.1913,0.9321,-0.7804,-0.3547,-0.0159,0.5147,-0.4916,-0.1612,0.1171,0.8477,-0.3705,0.6678,0.1189,0.6345,-0.6951,0.3122,0.0144,0.6474,-0.1822,0.3516,-0.1048,0.9123,0.0138,-0.1186,-0.111,0.9866,0.2019,-0.1038,-0.0584,0.9721,0.1035,-0.2402,0.2048,0.9432,0.2199,-0.192,0.0264,0.9561,0.2117,-0.0899,-0.0629,0.9711,0.3955,0.0412,0.1861,0.8985],[0.1916,0.9229,0.0911,-0.0008,0.9002,0.0845,0.4271,-0.1346,0.4148,0.0917,0.8952,-0.0361,0.1646,0.0787,0.9826,0.173,-0.086,-0.019,0.981,0.1242,-0.4248,0.0521,0.8952,-0.3118,0.0708,-0.2066,0.9247,-0.7751,-0.352,-0.0158,0.5245,-0.4852,-0.1506,0.1098,0.8543,-0.3737,0.6631,0.1162,0.6381,-0.6933,0.3113,0.0143,0.6498,-0.1811,0.3581,-0.109,0.9095,0.0099,-0.1168,-0.108,0.9872,0.2021,-0.1038,-0.0588,0.9721,0.1029,-0.2414,0.2019,0.9436,0.2133,-0.1903,0.0254,0.9579,0.219,-0.0868,-0.0614,0.9699,0.3908,0.0429,0.1882,0.9],[0.1912,0.9235,0.0943,0.0007,0.8979,0.0821,0.4325,-0.1332,0.4107,0.0878,0.8977,-0.0357,0.1629,0.077,0.983,0.1729,-0.0845,-0.019,0.9811,0.1241,-0.4186,0.0497,0.8983,-0.3295,0.0634,-0.2294,0.9137,-0.7698,-0.3493,-0.0157,0.534,-0.4755,-0.135,0.0985,0.8637,-0.3767,0.6591,0.1132,0.6409,-0.6901,0.3097,0.0143,0.6539,-0.1728,0.3668,-0.1133,0.9071,0.0068,-0.1142,-0.1059,0.9878,0.1992,-0.1034,-0.0596,0.9727,0.1043,-0.2428,0.1993,0.9436,0.2071,-0.188,0.0245,0.9598,0.2245,-0.0781,-0.0613,0.9694,0.3865,0.0443,0.1918,0.901],[0.191,0.9241,0.0977,0.0027,0.8942,0.0797,0.4404,-0.1311,0.4052,0.0844,0.9008,-0.0349,0.1605,0.0754,0.9835,0.1721,-0.0828,-0.0195,0.9814,0.1221,-0.4113,0.0473,0.902,-0.3473,0.0572,-0.2495,0.9022,-0.7647,-0.3468,-0.0157,0.5429,-0.4664,-0.1196,0.0836,0.8725,-0.3812,0.6566,0.1084,0.6417,-0.6858,0.3076,0.0142,0.6595,-0.1577,0.375,-0.1186,0.9058,0.0031,-0.1114,-0.1044,0.9883,0.1957,-0.1029,-0.0607,0.9734,0.1079,-0.2444,0.1955,0.9436,0.2006,-0.1847,0.0236,0.9618,0.2291,-0.0662,-0.0625,0.9691,0.3844,0.0453,0.1946,0.9013],[0.1908,0.9245,0.1013,0.005,0.8894,0.0773,0.4506,-0.1285,0.3985,0.0814,0.9045,-0.0335,0.1577,0.0738,0.9842,0.1705,-0.081,-0.0202,0.9818,0.1184,-0.4031,0.045,0.9064,-0.3642,0.0502,-0.2588,0.8932,-0.7595,-0.3442,-0.0156,0.5518,-0.4598,-0.1038,0.0715,0.879,-0.3873,0.6553,0.1021,0.6404,-0.6809,0.3052,0.0141,0.6656,-0.1365,0.3821,-0.1263,0.9052,-0.0018,-0.1082,-0.1036,0.9887,0.1947,-0.1029,-0.0606,0.9736,0.1079,-0.2437,0.1921,0.9445,0.1936,-0.1828,0.0205,0.9637,0.2342,-0.054,-0.0637,0.9686,0.3837,0.0463,0.1981,0.9008],[0.1906,0.9248,0.105,0.0074,0.8833,0.0749,0.4628,-0.1254,0.3909,0.0789,0.9084,-0.0319,0.1546,0.0721,0.9848,0.1682,-0.079,-0.0208,0.9824,0.1136,-0.394,0.0432,0.911,-0.3797,0.0407,-0.2545,0.8885,-0.7537,-0.3412,-0.0155,0.5616,-0.4565,-0.0826,0.0727,0.8829,-0.3941,0.654,0.0962,0.6385,-0.6765,0.3029,0.014,0.6711,-0.1103,0.3879,-0.1364,0.9049,-0.007,-0.1039,-0.1033,0.9892,0.1944,-0.1029,-0.0602,0.9737,0.1067,-0.2427,0.1888,0.9455,0.186,-0.1801,0.0167,0.9657,0.2395,-0.042,-0.0653,0.9678,0.3831,0.0471,0.2004,0.9005],[0.1903,0.925,0.1088,0.0096,0.8761,0.0727,0.4766,-0.122,0.3827,0.0765,0.9126,-0.0299,0.1513,0.0704,0.9855,0.1653,-0.077,-0.0212,0.983,0.1081,-0.3842,0.0418,0.9159,-0.3939,0.0282,-0.238,0.8874,-0.7467,-0.3378,-0.0153,0.5728,-0.4534,-0.0543,0.0886,0.8852,-0.4006,0.6514,0.0932,0.6376,-0.6729,0.3012,0.0139,0.6755,-0.0812,0.3926,-0.1469,0.9043,-0.0128,-0.1013,-0.1028,0.9894,0.194,-0.1028,-0.0601,0.9737,0.1071,-0.242,0.1841,0.9466,0.1787,-0.1755,0.014,0.968,0.2443,-0.0309,-0.0686,0.9668,0.382,0.0496,0.2008,0.9007],[0.1897,0.9252,0.1126,0.0115,0.8682,0.0705,0.4911,-0.1185,0.3741,0.0745,0.9168,-0.0278,0.1479,0.0686,0.9862,0.1622,-0.075,-0.0211,0.9837,0.1023,-0.374,0.0405,0.9209,-0.4067,0.0135,-0.2132,0.8882,-0.7386,-0.3337,-0.0152,0.5856,-0.446,-0.0211,0.1124,0.8877,-0.4064,0.6466,0.095,0.6385,-0.6699,0.2997,0.0139,0.6791,-0.0519,0.3964,-0.1553,0.9033,-0.0194,-0.0993,-0.1018,0.9897,0.1949,-0.1027,-0.0601,0.9736,0.1085,-0.2422,0.179,0.9474,0.1712,-0.1706,0.0083,0.9703,0.2499,-0.0301,-0.0696,0.9653,0.3817,0.058,0.1954,0.9015],[0.1889,0.9251,0.1163,0.0128,0.86,0.0682,0.5055,-0.1149,0.3651,0.0728,0.921,-0.0257,0.1444,0.0669,0.9869,0.1592,-0.0731,-0.0206,0.9843,0.0964,-0.3636,0.0393,0.9257,-0.4186,-0.002,-0.1849,0.8891,-0.7293,-0.3291,-0.015,0.5997,-0.4395,0.0119,0.1367,0.8877,-0.4115,0.6397,0.1023,0.6411,-0.6667,0.2982,0.0138,0.6829,-0.0252,0.4003,-0.1607,0.9019,-0.0267,-0.0956,-0.1003,0.99,0.1979,-0.1028,-0.0599,0.973,0.1103,-0.2429,0.1722,0.9482,0.1635,-0.1668,0.0028,0.9723,0.256,-0.0293,-0.0707,0.9636,0.3808,0.0608,0.1935,0.9021],[0.1877,0.9248,0.1198,0.0137,0.8521,0.066,0.519,-0.1114,0.356,0.0712,0.9251,-0.0236,0.141,0.0651,0.9876,0.1563,-0.0713,-0.0197,0.9849,0.0907,-0.3532,0.038,0.9304,-0.4299,-0.0169,-0.1569,0.889,-0.7192,-0.324,-0.0148,0.6145,-0.4345,0.043,0.1563,0.8859,-0.4163,0.6312,0.1142,0.6444,-0.6627,0.2962,0.0138,0.6877,-0.0025,0.4046,-0.1638,0.8997,-0.0335,-0.0909,-0.0984,0.9904,0.201,-0.1029,-0.0596,0.9723,0.1111,-0.2441,0.1638,0.9493,0.1561,-0.1625,-0.0009,0.9743,0.262,-0.0277,-0.0725,0.9619,0.3787,0.0609,0.1933,0.9031],[0.1861,0.9244,0.1229,0.0143,0.8447,0.0639,0.5312,-0.1081,0.3472,0.0699,0.9289,-0.0216,0.1377,0.0634,0.9882,0.1539,-0.0696,-0.0186,0.9855,0.0851,-0.3431,0.0365,0.9347,-0.4404,-0.0305,-0.1318,0.8876,-0.7087,-0.3188,-0.0146,0.6292,-0.4295,0.0722,0.1703,0.8839,-0.4212,0.6216,0.1292,0.6477,-0.6577,0.2937,0.0137,0.6935,0.0163,0.4091,-0.1662,0.8971,-0.04,-0.0867,-0.0966,0.9907,0.2043,-0.1029,-0.0593,0.9717,0.1106,-0.2456,0.1572,0.9501,0.1488,-0.1571,-0.0027,0.9763,0.2678,-0.0258,-0.0751,0.9602,0.3768,0.061,0.1922,0.9041],[0.1842,0.9238,0.1257,0.0147,0.838,0.062,0.5419,-0.105,0.3388,0.0686,0.9325,-0.0198,0.1346,0.0619,0.9888,0.1519,-0.068,-0.0174,0.9859,0.0798,-0.3336,0.0349,0.9387,-0.4499,-0.0426,-0.1103,0.8852,-0.6983,-0.3137,-0.0144,0.6432,-0.4233,0.099,0.1796,0.8825,-0.426,0.6115,0.1456,0.6507,-0.6523,0.2911,0.0136,0.6997,0.032,0.4128,-0.1682,0.8946,-0.0462,-0.0837,-0.095,0.9909,0.2078,-0.1029,-0.059,0.9709,0.109,-0.2468,0.1525,0.9508,0.1416,-0.1531,-0.0052,0.978,0.2738,-0.0236,-0.0762,0.9585,0.3757,0.0623,0.1901,0.9049],[0.1821,0.9231,0.1281,0.0152,0.8322,0.0602,0.551,-0.1021,0.331,0.0675,0.9356,-0.018,0.1317,0.0604,0.9893,0.1502,-0.0666,-0.0161,0.9863,0.0747,-0.325,0.0331,0.9422,-0.4582,-0.0536,-0.0928,0.8824,-0.6885,-0.3089,-0.0142,0.656,-0.416,0.1226,0.1862,0.8816,-0.4303,0.6011,0.1621,0.6536,-0.6471,0.2886,0.0135,0.7055,0.0457,0.415,-0.1693,0.8928,-0.0521,-0.0799,-0.0937,0.991,0.2122,-0.1023,-0.0591,0.9701,0.1044,-0.2478,0.1533,0.9509,0.1346,-0.1502,-0.0087,0.9794,0.2797,-0.0219,-0.0757,0.9568,0.3747,0.0653,0.1873,0.9057],[0.1798,0.9224,0.13,0.0158,0.8272,0.0587,0.5585,-0.0995,0.324,0.0664,0.9385,-0.0165,0.1292,0.059,0.9897,0.1488,-0.0654,-0.015,0.9866,0.0697,-0.3173,0.0311,0.9452,-0.4651,-0.0638,-0.079,0.8794,-0.6793,-0.3043,-0.0141,0.6676,-0.408,0.1424,0.1911,0.8813,-0.4336,0.5907,0.1783,0.6567,-0.6428,0.2864,0.0134,0.7104,0.0578,0.4157,-0.1687,0.8919,-0.057,-0.0747,-0.0925,0.9913,0.2159,-0.1016,-0.0591,0.9693,0.0995,-0.2494,0.1557,0.9506,0.1282,-0.1461,-0.0109,0.9809,0.2852,-0.0211,-0.0758,0.9552,0.3737,0.069,0.1848,0.9063],[0.1774,0.9216,0.1315,0.0166,0.8231,0.0575,0.5647,-0.0971,0.3177,0.0655,0.9409,-0.015,0.127,0.0578,0.9901,0.1476,-0.0644,-0.0141,0.9868,0.0649,-0.3106,0.029,0.9479,-0.4708,-0.0731,-0.0692,0.8765,-0.6707,-0.3001,-0.0139,0.6782,-0.3998,0.1584,0.1941,0.8817,-0.4355,0.5803,0.1943,0.6601,-0.6395,0.2848,0.0133,0.714,0.0687,0.4159,-0.1665,0.8914,-0.0623,-0.0705,-0.0921,0.9913,0.2203,-0.1014,-0.059,0.9684,0.0967,-0.2504,0.1565,0.9505,0.1221,-0.1426,-0.0135,0.9821,0.2905,-0.0192,-0.0749,0.9537,0.3726,0.0741,0.1819,0.907],[0.1752,0.9207,0.1326,0.0174,0.8197,0.0566,0.5697,-0.0949,0.312,0.0648,0.9431,-0.0137,0.125,0.0568,0.9904,0.1465,-0.0634,-0.0134,0.9871,0.0602,-0.3049,0.0269,0.9501,-0.4756,-0.0816,-0.063,0.8736,-0.6626,-0.2962,-0.0138,0.6878,-0.3914,0.1716,0.1945,0.8829,-0.4358,0.5701,0.2101,0.664,-0.6373,0.2837,0.0133,0.7164,0.0786,0.4169,-0.1636,0.8906,-0.0673,-0.0684,-0.0924,0.9911,0.2243,-0.1012,-0.0588,0.9675,0.0945,-0.2509,0.1574,0.9504,0.1165,-0.1399,-0.016,0.9832,0.2958,-0.0169,-0.0741,0.9522,0.3714,0.0779,0.1787,0.9078],[0.1732,0.9197,0.1333,0.0183,0.8169,0.0559,0.5738,-0.0929,0.3069,0.0642,0.945,-0.0125,0.1233,0.0558,0.9907,0.1454,-0.0626,-0.0129,0.9873,0.0556,-0.2999,0.0248,0.952,-0.4797,-0.0892,-0.0597,0.8709,-0.6553,-0.2926,-0.0136,0.6962,-0.3829,0.1828,0.1921,0.8849,-0.4347,0.5601,0.2259,0.6681,-0.6361,0.2832,0.0133,0.7176,0.0881,0.4192,-0.161,0.8892,-0.0722,-0.0671,-0.0929,0.9908,0.2285,-0.1012,-0.0585,0.9665,0.0932,-0.2514,0.1576,0.9504,0.1113,-0.1376,-0.0181,0.9841,0.3011,-0.0151,-0.0734,0.9507,0.37,0.0808,0.1753,0.9088],[0.1714,0.9188,0.1338,0.0191,0.8145,0.0553,0.5772,-0.091,0.3022,0.0637,0.9467,-0.0114,0.1218,0.0548,0.991,0.1441,-0.0619,-0.0126,0.9875,0.0512,-0.2957,0.0228,0.9536,-0.4829,-0.096,-0.0582,0.8685,-0.649,-0.2895,-0.0135,0.7034,-0.3739,0.1931,0.1878,0.8875,-0.4326,0.5508,0.2406,0.6721,-0.636,0.2831,0.0133,0.7178,0.0978,0.422,-0.1596,0.8871,-0.0764,-0.0656,-0.0936,0.9905,0.2324,-0.1012,-0.0582,0.9656,0.0923,-0.2515,0.1575,0.9505,0.1067,-0.1352,-0.0201,0.9848,0.3059,-0.0135,-0.0727,0.9492,0.3684,0.0838,0.173,0.9096],[0.1698,0.918,0.134,0.0199,0.8124,0.055,0.5801,-0.0892,0.2978,0.0631,0.9484,-0.0103,0.1204,0.0539,0.9912,0.1427,-0.0612,-0.0125,0.9878,0.047,-0.2919,0.0211,0.9551,-0.485,-0.1024,-0.057,0.8666,-0.6438,-0.2869,-0.0134,0.7092,-0.3646,0.203,0.1837,0.89,-0.4304,0.5424,0.2528,0.6758,-0.6366,0.2834,0.0133,0.7171,0.1081,0.4235,-0.1601,0.8851,-0.0802,-0.0646,-0.0945,0.9902,0.2358,-0.1011,-0.058,0.9648,0.0911,-0.2517,0.1575,0.9506,0.1024,-0.1334,-0.0222,0.9855,0.311,-0.012,-0.0722,0.9476,0.3662,0.0868,0.171,0.9106],[0.1684,0.9173,0.1341,0.0209,0.8105,0.0549,0.5828,-0.0873,0.2936,0.0624,0.9499,-0.0092,0.119,0.053,0.9914,0.1411,-0.0606,-0.0126,0.9881,0.0431,-0.2884,0.0196,0.9563,-0.4859,-0.1087,-0.0549,0.8655,-0.6399,-0.285,-0.0133,0.7135,-0.355,0.2126,0.1819,0.892,-0.4293,0.5355,0.2603,0.6791,-0.6379,0.2841,0.0133,0.7157,0.1192,0.4214,-0.163,0.8841,-0.083,-0.0627,-0.0954,0.99,0.2383,-0.101,-0.0579,0.9642,0.0903,-0.2516,0.1575,0.9507,0.0983,-0.131,-0.0238,0.9862,0.3162,-0.0105,-0.0722,0.9459,0.3638,0.0898,0.1685,0.9117],[0.1672,0.9169,0.1341,0.0221,0.8086,0.0549,0.5853,-0.0855,0.2893,0.0615,0.9514,-0.0082,0.1177,0.052,0.9917,0.1393,-0.0599,-0.0127,0.9884,0.0397,-0.2851,0.0185,0.9575,-0.4855,-0.1151,-0.0512,0.8651,-0.6373,-0.2837,-0.0133,0.7164,-0.3454,0.2217,0.1837,0.8932,-0.4301,0.5303,0.2611,0.6824,-0.6397,0.2849,0.0133,0.7138,0.1308,0.4133,-0.1691,0.8852,-0.0852,-0.0611,-0.0965,0.9898,0.2394,-0.1009,-0.0579,0.9639,0.0906,-0.2514,0.1568,0.9508,0.0947,-0.1284,-0.0253,0.9869,0.3201,-0.009,-0.0725,0.9446,0.3631,0.0921,0.1665,0.9121],[0.1662,0.9168,0.134,0.0235,0.8067,0.0553,0.5879,-0.0837,0.2851,0.0604,0.9529,-0.0072,0.1163,0.051,0.9919,0.1375,-0.0592,-0.0128,0.9887,0.0367,-0.2818,0.0177,0.9586,-0.4837,-0.1216,-0.0464,0.8655,-0.6356,-0.2829,-0.0132,0.7182,-0.336,0.2298,0.189,0.8936,-0.4334,0.527,0.254,0.6855,-0.6415,0.2858,0.0134,0.7118,0.1425,0.398,-0.1786,0.8885,-0.0867,-0.0599,-0.0978,0.9896,0.2393,-0.1007,-0.0581,0.964,0.092,-0.2511,0.1554,0.951,0.0916,-0.1255,-0.0269,0.9875,0.3231,-0.0075,-0.0731,0.9435,0.363,0.094,0.1654,0.9121]];
const MOCAP_IRON = [[0,0.9006,0,0.1164,0.032,0.0096,0.9926,0.146,0.0698,0.0144,0.9867,0.0472,0.0184,0.0057,0.9987,0.1493,-0.0133,-0.0131,0.9886,0.2317,-0.0978,0.0791,0.9646,-0.1055,-0.3769,-0.211,0.8957,-0.376,-0.1577,-0.0083,0.9131,0.2195,0.3041,0.1995,0.9053,-0.2868,0.1334,0.2234,0.922,-0.225,0.0859,0.0053,0.9705,0.3023,-0.1467,0.0643,0.9397,-0.2968,0.056,0.0502,0.952,0.228,-0.0386,0.013,0.9728,0.151,-0.0236,-0.0755,0.9854,0.2937,0.0641,0.0733,-0.9509,0.2423,-0.0048,-0.0405,0.9694,0.1365,0.0281,0.1037,0.9848],[-0.006,0.9013,-0.0003,0.1152,0.0285,0.0099,0.9929,0.1466,0.0714,0.0133,0.9865,0.0474,0.0189,0.0056,0.9987,0.1491,-0.0132,-0.0153,0.9886,0.2308,-0.1011,0.0801,0.9644,-0.117,-0.3755,-0.2105,0.895,-0.3694,-0.1545,-0.0081,0.9163,0.2285,0.2894,0.1972,0.9084,-0.2977,0.1345,0.2237,0.9183,-0.21,0.0789,0.005,0.9745,0.2842,-0.1514,0.0667,0.9444,-0.2917,0.0592,0.0536,0.9532,0.2206,-0.038,0.0137,0.9745,0.1535,-0.0239,-0.0779,0.9848,0.2938,0.0611,0.0692,-0.9514,0.2432,-0.0045,-0.0409,0.9691,0.1362,0.0275,0.1002,0.9852],[-0.0127,0.9022,-0.0008,0.1137,0.0229,0.0104,0.9932,0.1477,0.0725,0.0102,0.9863,0.0477,0.0193,0.005,0.9987,0.1491,-0.0127,-0.0176,0.9886,0.2294,-0.1025,0.081,0.9645,-0.13,-0.3782,-0.2068,0.8929,-0.3606,-0.1503,-0.008,0.9205,0.2362,0.2767,0.1937,0.9111,-0.3112,0.135,0.2244,0.9135,-0.1915,0.0701,0.0047,0.979,0.2634,-0.1563,0.0693,0.9494,-0.2853,0.0633,0.0578,0.9546,0.212,-0.0362,0.0143,0.9765,0.1568,-0.0243,-0.0808,0.984,0.2939,0.0575,0.0643,-0.9519,0.2436,-0.0025,-0.0411,0.969,0.1363,0.0267,0.0961,0.9856],[-0.0197,0.9033,-0.0016,0.1133,0.0147,0.0105,0.9934,0.1482,0.0728,0.006,0.9863,0.048,0.0195,0.004,0.9987,0.1493,-0.0119,-0.02,0.9885,0.2279,-0.1025,0.0796,0.965,-0.1443,-0.384,-0.2015,0.8895,-0.3495,-0.145,-0.0077,0.9256,0.2411,0.2646,0.19,0.9142,-0.3269,0.135,0.2248,0.9079,-0.1692,0.0596,0.0042,0.9838,0.2388,-0.1599,0.072,0.9551,-0.2793,0.0687,0.0634,0.9556,0.2025,-0.033,0.0142,0.9786,0.1614,-0.0247,-0.0843,0.983,0.2948,0.0533,0.0581,-0.9523,0.2424,0.0012,-0.0408,0.9693,0.1377,0.0258,0.0912,0.9859],[-0.0264,0.9041,-0.0023,0.1134,0.0036,0.0096,0.9935,0.1479,0.0712,0.0007,0.9864,0.048,0.0192,0.0027,0.9987,0.1491,-0.0106,-0.0223,0.9885,0.2269,-0.0998,0.0751,0.9659,-0.1597,-0.3908,-0.1976,0.8847,-0.3354,-0.1383,-0.0075,0.9318,0.2419,0.2489,0.186,0.9192,-0.3428,0.1354,0.2234,0.9023,-0.1448,0.0481,0.0037,0.9883,0.209,-0.1623,0.074,0.9615,-0.2741,0.0746,0.0706,0.9562,0.1953,-0.0276,0.0144,0.9803,0.1648,-0.0252,-0.0876,0.9821,0.2964,0.0492,0.0507,-0.9525,0.2408,0.007,-0.039,0.9698,0.1397,0.0247,0.0855,0.9862],[-0.0325,0.9045,-0.003,0.1135,-0.0118,0.0076,0.9934,0.1476,0.0678,-0.0071,0.9867,0.0478,0.0186,0.0007,0.9987,0.1492,-0.0088,-0.0238,0.9885,0.2255,-0.0925,0.0685,0.9674,-0.1761,-0.401,-0.1928,0.8781,-0.3186,-0.1303,-0.0071,0.9388,0.2378,0.2315,0.18,0.926,-0.358,0.136,0.2204,0.8971,-0.1206,0.0367,0.0033,0.992,0.1739,-0.1655,0.0737,0.968,-0.2698,0.0814,0.0796,0.9562,0.1918,-0.0192,0.0147,0.9811,0.1658,-0.0258,-0.0908,0.9816,0.2986,0.0444,0.0418,-0.9524,0.2392,0.0163,-0.0363,0.9701,0.1421,0.0235,0.0792,0.9864],[-0.0377,0.9048,-0.0037,0.1135,-0.0306,0.0047,0.9931,0.1477,0.0607,-0.0176,0.987,0.0477,0.0167,-0.002,0.9987,0.1492,-0.0066,-0.0233,0.9885,0.2237,-0.0798,0.0608,0.9695,-0.1934,-0.4139,-0.1867,0.8697,-0.2989,-0.121,-0.0068,0.9465,0.2311,0.2114,0.1687,0.9346,-0.3727,0.1325,0.2184,0.8921,-0.0997,0.0269,0.0028,0.9947,0.1392,-0.17,0.0687,0.9731,-0.2655,0.0887,0.09,0.9558,0.1911,-0.0086,0.0152,0.9814,0.1651,-0.0262,-0.0934,0.9815,0.3003,0.04,0.0318,-0.9525,0.2363,0.0286,-0.0324,0.9707,0.1455,0.0222,0.0726,0.9864],[-0.0421,0.9049,-0.0041,0.113,-0.0525,-0.0001,0.9922,0.148,0.0482,-0.0304,0.9873,0.0477,0.0139,-0.0057,0.9988,0.1487,-0.0033,-0.0218,0.9886,0.2209,-0.0586,0.0489,0.9723,-0.2126,-0.4268,-0.1797,0.8604,-0.2772,-0.1106,-0.0063,0.9544,0.2276,0.1885,0.1487,0.9437,-0.3874,0.1336,0.2144,0.8866,-0.0742,0.0149,0.0023,0.9971,0.0976,-0.1841,0.0595,0.9762,-0.2609,0.0965,0.1024,0.9551,0.1936,0.0034,0.0164,0.9809,0.162,-0.0268,-0.0965,0.9817,0.3006,0.0357,0.0199,-0.9529,0.2321,0.0434,-0.0274,0.9713,0.1499,0.0209,0.0657,0.9863],[-0.0451,0.9046,-0.0043,0.113,-0.0786,-0.0062,0.9905,0.147,0.0318,-0.0455,0.9876,0.0472,0.0098,-0.0101,0.9988,0.1482,0.0009,-0.0193,0.9888,0.2164,-0.0306,0.0351,0.9752,-0.232,-0.44,-0.1707,0.8506,-0.256,-0.1006,-0.0059,0.9614,0.226,0.1661,0.1218,0.9521,-0.4026,0.1364,0.2107,0.8803,-0.0473,0.0023,0.0018,0.9989,0.0563,-0.2037,0.0465,0.9763,-0.2576,0.1041,0.1162,0.9536,0.2007,0.0187,0.0188,0.9793,0.1563,-0.0276,-0.1002,0.9822,0.3013,0.0305,0.0062,-0.953,0.2272,0.0609,-0.022,0.9717,0.1551,0.0196,0.0593,0.9859],[-0.0471,0.9049,-0.0043,0.1127,-0.1068,-0.0137,0.9878,0.1464,0.0112,-0.0617,0.9872,0.0471,0.0046,-0.0149,0.9988,0.1469,0.0059,-0.0154,0.989,0.2105,0.0042,0.0198,0.9774,-0.2533,-0.4547,-0.1591,0.8389,-0.2332,-0.0898,-0.0055,0.9683,0.2187,0.1442,0.0948,0.9604,-0.4391,0.1408,0.2079,0.8626,0.0156,-0.0271,0.0006,0.9995,-0.0001,-0.2099,0.0365,0.977,0.2524,-0.113,-0.1312,-0.952,-0.207,-0.0346,-0.021,-0.9775,0.1506,-0.0281,-0.1026,0.9829,0.2988,0.026,-0.0087,-0.9539,0.2176,0.0806,-0.016,0.9726,0.1629,0.0184,0.0533,0.985],[-0.0485,0.9049,-0.0038,0.1124,-0.1368,-0.0214,0.984,0.1443,-0.0117,-0.0795,0.9863,0.0466,-0.0011,-0.0202,0.9987,0.1452,0.0119,-0.0113,0.9893,0.204,0.0443,0.0015,0.978,-0.272,-0.4721,-0.1427,0.8263,-0.2168,-0.0821,-0.0051,0.9727,0.2066,0.1236,0.0736,0.9678,-0.447,0.1422,0.2061,0.8588,0.0179,-0.0282,0.0005,0.9994,-0.0351,-0.2279,0.021,0.9728,0.2469,-0.1229,-0.1465,-0.95,-0.2156,-0.0515,-0.0228,-0.9749,0.1435,-0.0285,-0.1044,0.9837,0.2959,0.0215,-0.0234,-0.9547,0.2078,0.085,-0.0136,0.9744,0.1716,0.0344,0.0454,0.9835],[-0.0494,0.9051,-0.0029,0.1116,-0.1676,-0.0297,0.9791,0.1412,-0.0351,-0.0976,0.9845,0.0463,-0.007,-0.0251,0.9986,0.1432,0.0179,-0.0055,0.9895,0.1976,0.087,-0.0175,0.9763,-0.2892,-0.494,-0.122,0.8108,-0.2039,-0.0759,-0.0049,0.976,0.1874,0.1,0.0556,0.9756,-0.4362,0.1391,0.2047,0.8651,-0.0228,-0.0092,0.0013,0.9997,-0.0594,-0.2528,-0.0037,0.9657,0.24,-0.1329,-0.1617,-0.948,-0.2239,-0.0691,-0.0255,-0.9718,0.1364,-0.0288,-0.1062,0.9845,0.2908,0.0164,-0.0385,-0.9559,0.1962,0.0849,-0.0126,0.9768,0.1812,0.0553,0.0375,0.9812],[-0.0498,0.9061,-0.0016,0.1103,-0.1968,-0.0391,0.9734,-0.1385,0.0592,0.1138,-0.982,0.047,-0.0134,-0.0292,0.9984,0.141,0.024,-0.0002,0.9897,-0.1894,-0.1291,0.036,-0.9727,0.3073,0.5149,0.1014,-0.7938,-0.1969,-0.0726,-0.0048,0.9777,0.1662,0.066,0.0284,0.9835,0.3972,-0.1273,-0.2044,-0.8856,-0.1269,0.0397,0.0034,0.9911,-0.0601,-0.2898,-0.0541,0.9537,0.2313,-0.1432,-0.1762,-0.946,-0.2299,-0.0854,-0.0286,-0.969,0.1304,-0.0289,-0.1063,0.9853,0.2814,0.011,-0.0535,-0.958,0.1796,0.0847,-0.0118,0.98,0.1923,0.0751,0.0312,0.978],[-0.0504,0.9054,0.0007,0.1078,-0.2236,-0.0492,0.9674,-0.1352,0.0845,0.1278,-0.9789,0.047,-0.02,-0.0329,0.9982,0.1405,0.0307,0.0037,0.9896,-0.1811,-0.1714,0.0554,-0.9668,0.3216,0.538,0.0746,-0.7756,-0.2014,-0.0748,-0.0048,0.9766,0.1365,0.0363,-0.0135,0.9899,0.3551,-0.1179,-0.2015,-0.9052,-0.2323,0.0894,0.0055,0.9685,-0.0625,-0.3222,-0.1296,0.9357,0.2241,-0.1525,-0.1909,-0.9434,-0.2418,-0.0898,-0.0303,-0.9657,0.1204,-0.0199,-0.1091,0.9865,0.2745,0.005,-0.0684,-0.9591,0.1736,0.0842,-0.0107,0.9812,0.1963,0.0922,0.0252,0.9759],[-0.0515,0.9036,0.0034,0.1052,-0.2491,-0.0599,0.9609,-0.131,0.1095,0.14,-0.9753,0.0461,-0.0265,-0.0363,0.9979,0.1402,0.0376,0.0072,0.9894,-0.1742,-0.2131,0.0744,-0.9585,0.3352,0.5563,0.0493,-0.7588,0.2147,0.0811,0.0051,-0.9733,-0.0963,-0.0102,0.0506,-0.994,0.3228,-0.1101,-0.1969,-0.9192,-0.3222,0.132,0.0072,0.9374,-0.0659,-0.3286,-0.2111,0.9182,0.2173,-0.1617,-0.2062,-0.9403,-0.2559,-0.0898,-0.0316,-0.962,0.109,-0.008,-0.1136,0.9875,0.2693,-0.0026,-0.0839,-0.9594,0.1734,0.0838,-0.0104,0.9812,0.1969,0.1071,0.0198,0.9744],[-0.0531,0.9017,0.0063,-0.103,0.2737,0.0707,-0.9537,0.1258,-0.133,-0.1507,0.9715,0.0449,-0.0327,-0.0392,0.9977,0.1415,0.0441,0.0106,0.9889,-0.1671,-0.2527,0.0917,-0.9486,0.3485,0.571,0.0248,-0.7429,0.2358,0.0911,0.0055,-0.9675,0.0582,-0.0025,-0.0621,0.9964,0.3046,-0.1048,-0.1881,-0.9278,-0.3915,0.1651,0.0086,0.9052,-0.0689,-0.3142,-0.2691,0.9078,-0.2099,0.1693,0.2203,0.9374,-0.2684,-0.0891,-0.0341,-0.9586,0.0982,0.005,-0.1205,0.9878,-0.2645,0.0109,0.0995,0.9592,0.1746,0.0833,-0.0103,0.981,0.1963,0.1211,0.0147,0.9729],[-0.0554,0.8996,0.0091,-0.1006,0.2975,0.0811,-0.946,0.1199,-0.1543,-0.1605,0.9675,0.0432,-0.0381,-0.042,0.9975,0.1433,0.0505,0.0128,0.9883,-0.1606,-0.2892,0.1087,-0.9374,0.3618,0.5882,-0.0058,-0.7233,0.2601,0.1026,0.006,-0.9601,0.0177,0.0026,-0.0617,0.9979,0.291,-0.0975,-0.1783,-0.9349,-0.4559,0.1959,0.0098,0.8681,0.0621,0.2883,0.3172,-0.9014,-0.2013,0.1753,0.2329,0.9352,-0.2797,-0.0876,-0.0378,-0.9553,0.0883,0.02,-0.1276,0.9877,-0.2599,0.0193,0.1148,0.9586,0.1779,0.0829,-0.0105,0.9805,0.194,0.1343,0.0095,0.9717],[-0.0589,0.8976,0.0118,-0.0984,0.3191,0.0912,-0.9382,0.1133,-0.1736,-0.1684,0.9637,0.0408,-0.0431,-0.0446,0.9972,0.1466,0.0563,0.0144,0.9875,-0.1517,-0.3223,0.1235,-0.9262,0.3729,0.605,-0.0366,-0.7025,0.2904,0.1169,0.0066,-0.9497,-0.0451,-0.0084,-0.0451,0.9979,0.2692,-0.0884,-0.1659,-0.9445,-0.5285,0.2309,0.0112,0.8168,0.069,0.2349,0.3748,-0.8942,-0.1929,0.1797,0.2443,0.9332,0.2899,0.0858,0.0426,0.9523,-0.0801,-0.0366,0.1327,-0.9872,-0.2553,0.0282,0.1303,0.9576,0.182,0.0827,-0.0115,0.9798,0.1911,0.1452,0.0048,0.9707],[-0.0626,0.8958,0.0138,-0.0965,0.3384,0.1007,-0.9306,0.1068,-0.1914,-0.1746,0.9599,0.0383,-0.0478,-0.0469,0.997,0.1501,0.0618,0.0151,0.9866,-0.1458,-0.3514,0.1348,-0.9149,0.383,0.6212,-0.0689,-0.6801,0.3269,0.1342,0.0073,-0.9355,-0.1184,-0.0373,0.0059,0.9922,0.2478,-0.0773,-0.1501,-0.954,-0.5943,0.2628,0.0125,0.76,-0.1015,-0.1527,-0.4168,0.8903,-0.1854,0.1828,0.254,0.9315,0.2991,0.0838,0.0479,0.9493,-0.0741,-0.0544,0.1356,-0.9865,-0.2505,0.0368,0.1449,0.9565,0.1854,0.0824,-0.0127,0.9791,0.1889,0.1543,0.0007,0.9698],[-0.0661,0.8942,0.0152,-0.0944,0.3559,0.1096,-0.9233,0.1007,-0.2076,-0.1803,0.9562,0.0359,-0.0519,-0.0491,0.9968,0.1544,0.0669,0.0156,0.9856,-0.1362,-0.3788,0.1468,-0.9035,0.3949,0.6355,-0.1001,-0.6559,0.3622,0.1511,0.008,-0.9197,-0.1856,-0.0568,0.0664,0.9787,0.231,-0.0638,-0.1336,-0.9616,0.652,-0.2909,-0.0136,-0.7001,0.1171,0.0611,0.4421,-0.8872,-0.1785,0.1854,0.2624,0.93,0.3074,0.0822,0.0535,0.9465,-0.0702,-0.0727,0.1361,-0.9855,-0.2453,0.045,0.1584,0.9554,0.1881,0.082,-0.0139,0.9786,0.1866,0.1622,-0.003,0.969],[-0.069,0.893,0.0163,-0.0912,0.3716,0.1172,-0.9164,0.0948,-0.2226,-0.1869,0.9521,0.0337,-0.0556,-0.0513,0.9966,0.1592,0.0716,0.0166,0.9845,-0.125,-0.4046,0.1564,-0.8923,0.4086,0.65,-0.1353,-0.6264,0.3924,0.1655,0.0086,-0.9047,-0.2431,-0.0512,0.1129,0.9621,0.215,-0.0519,-0.1144,-0.9685,0.7031,-0.3161,-0.0145,-0.6368,0.0984,-0.0182,0.4704,-0.8768,-0.1711,0.1875,0.2684,0.9293,0.3146,0.0813,0.0588,0.9439,-0.068,-0.0909,0.1349,-0.9843,-0.2396,0.0521,0.1697,0.9545,0.1908,0.0819,-0.0156,0.9781,0.1849,0.1703,-0.0051,0.9679],[-0.0708,0.8917,0.0172,-0.0872,0.3854,0.124,-0.9102,0.0896,-0.2358,-0.1939,0.948,0.0318,-0.0591,-0.0534,0.9963,0.1639,0.0757,0.017,0.9834,-0.1157,-0.4266,0.161,-0.8824,0.4314,0.6552,-0.1537,-0.6008,0.4132,0.1755,0.009,-0.8935,-0.2851,-0.0417,0.136,0.9479,0.2066,-0.0404,-0.0921,-0.9733,0.7443,-0.3366,-0.0153,-0.5766,-0.0586,0.0813,-0.492,0.8648,-0.1642,0.1898,0.2734,0.9286,0.3222,0.0808,0.0633,0.9411,-0.0664,-0.1074,0.132,-0.9832,-0.2338,0.0584,0.1794,0.9538,0.1938,0.0819,-0.0176,0.9775,0.1842,0.1775,-0.0058,0.9667],[-0.0709,0.8903,0.0178,-0.083,0.397,0.1304,-0.9047,0.0859,-0.2473,-0.2005,0.9441,0.0302,-0.0619,-0.0554,0.9961,0.1683,0.0793,0.0177,0.9824,0.1093,0.4462,-0.164,0.873,-0.4607,-0.6515,0.15,0.5837,-0.4295,-0.1832,-0.0093,0.8842,-0.3064,-0.0422,0.1388,0.9408,0.2073,-0.0269,-0.0638,-0.9758,0.775,-0.3519,-0.0158,-0.5247,-0.0182,0.1221,-0.5042,0.8547,-0.1598,0.192,0.2782,0.9275,0.3314,0.0802,0.0668,0.9377,-0.0661,-0.1209,0.1307,-0.9818,-0.2293,0.0632,0.1873,0.9531,0.198,0.0819,-0.0191,0.9766,0.183,0.1856,-0.0051,0.9654],[-0.0688,0.8886,0.0181,-0.0789,0.4062,0.1358,-0.9002,0.0844,-0.2557,-0.2072,0.9405,0.0291,-0.0639,-0.0571,0.9959,0.172,0.0819,0.0193,0.9815,0.1056,0.462,-0.167,0.8646,-0.4907,-0.6471,0.1355,0.5676,-0.4367,-0.1867,-0.0094,0.88,-0.3191,-0.0505,0.1381,0.9362,-0.2142,0.0085,0.0285,0.9763,-0.7972,0.3632,0.0162,0.4819,0.0143,0.1425,-0.5089,0.8488,-0.1585,0.1935,0.2818,0.9263,0.3425,0.0793,0.0691,0.9336,-0.0656,-0.1328,0.1302,-0.9804,-0.2267,0.0661,0.1923,0.9525,0.2029,0.0819,-0.0197,0.9756,0.1818,0.1923,-0.0037,0.9643],[-0.0632,0.8863,0.0183,-0.0761,0.4107,0.1384,-0.898,0.0857,-0.262,-0.2132,0.9373,0.0289,-0.0655,-0.0584,0.9957,0.1745,0.0824,0.0239,0.9809,0.102,0.4708,-0.1667,0.8603,-0.5155,-0.6452,0.1142,0.5521,-0.4371,-0.1869,-0.0094,0.8797,-0.3248,-0.0689,0.1379,0.9331,-0.2317,-0.0175,-0.002,0.9726,-0.8125,0.371,0.0165,0.4493,0.0379,0.147,-0.5008,0.8521,-0.1634,0.1931,0.2825,0.9253,0.3567,0.0789,0.0695,0.9283,-0.0631,-0.1433,0.1277,-0.9794,-0.2288,0.067,0.1927,0.9519,0.2095,0.082,-0.0201,0.9742,0.1806,0.1965,-0.0005,0.9637],[-0.0538,0.8831,0.0182,-0.0747,0.4099,0.1374,-0.8986,0.0898,-0.2669,-0.2182,0.9344,0.0291,-0.0667,-0.0594,0.9956,0.1751,0.0824,0.0269,0.9807,0.099,0.4746,-0.1671,0.8585,-0.5343,-0.6438,0.087,0.5408,-0.433,-0.1849,-0.0094,0.8822,-0.3208,-0.0991,0.1428,0.9311,-0.2481,-0.0481,-0.0288,0.9671,-0.8214,0.3755,0.0167,0.4289,0.0381,0.1341,-0.483,0.8644,-0.176,0.1908,0.2799,0.9243,0.3748,0.0791,0.0678,0.9212,-0.059,-0.1504,0.1232,-0.9791,-0.2366,0.0682,0.1888,0.9506,0.2186,0.0825,-0.0225,0.9721,0.1797,0.195,0.0073,0.9642],[-0.0407,0.879,0.0181,-0.0745,0.403,0.1334,-0.9024,0.097,-0.2709,-0.2204,0.932,0.0303,-0.068,-0.0596,0.9954,0.1752,0.0816,0.0293,0.9807,0.0974,0.4738,-0.1667,0.8592,-0.5457,-0.6433,0.0603,0.5336,-0.4283,-0.1827,-0.0093,0.8849,-0.2957,-0.13,0.1461,0.9351,-0.2674,-0.0806,-0.0395,0.9594,-0.8247,0.3772,0.0167,0.421,0.0243,0.0972,-0.455,0.8848,-0.1961,0.1877,0.275,0.9223,0.3964,0.0806,0.0632,0.9123,-0.0543,-0.152,0.1143,-0.9803,-0.2491,0.0689,0.1803,0.9491,0.2297,0.0834,-0.0266,0.9693,0.178,0.1888,0.0186,0.9656],[-0.0239,0.8742,0.0179,-0.0769,0.3889,0.1254,-0.9095,0.1064,-0.2736,-0.2186,0.9306,0.0324,-0.0688,-0.0589,0.9954,0.1757,0.0799,0.0313,0.9807,0.0966,0.4683,-0.1667,0.8623,-0.5513,-0.646,0.0411,0.5263,-0.4209,-0.1791,-0.0091,0.8892,-0.2456,-0.1198,0.1132,0.9553,-0.2834,-0.1097,-0.0308,0.9522,-0.8259,0.3779,0.0168,0.418,0.0494,0.0292,-0.4428,0.8948,-0.2245,0.1859,0.267,0.9185,0.419,0.0842,0.0539,0.9025,-0.0477,-0.1507,0.0989,-0.9825,-0.2666,0.0693,0.1662,0.9468,0.2415,0.0848,-0.0326,0.9661,0.1746,0.1774,0.0339,0.9679],[-0.0037,0.8693,0.0175,-0.0813,0.3628,0.1132,-0.9214,0.1209,-0.2741,-0.2117,0.9303,0.0359,-0.0696,-0.0569,0.9953,0.1759,0.0763,0.0349,0.9808,-0.0945,-0.4557,0.1671,-0.8692,-0.5519,-0.6526,0.023,0.5187,-0.4042,-0.1711,-0.0088,0.8985,-0.1911,-0.0461,0.0257,0.9802,-0.2987,-0.1285,-0.0084,0.9456,-0.827,0.3784,0.0168,0.4155,0.1603,-0.0431,-0.4541,0.8754,-0.2583,0.1833,0.2526,0.9143,0.4376,0.0892,0.0414,0.8938,-0.0386,-0.1441,0.0783,-0.9857,-0.2865,0.068,0.1443,0.9447,0.2529,0.0869,-0.0403,0.9627,0.1672,0.1574,0.0525,0.9719],[0.0189,0.865,0.0168,-0.0866,0.3191,0.096,-0.9389,0.1413,-0.2717,-0.1965,0.9315,0.0411,-0.07,-0.0523,0.9953,0.1753,0.0708,0.0389,0.9812,-0.0913,-0.4337,0.1641,-0.8813,-0.5454,-0.6642,0.0135,0.5111,-0.3799,-0.1596,-0.0083,0.9111,-0.1205,0.0524,-0.0659,0.9891,-0.3091,-0.1466,0.0226,0.9394,-0.8224,0.3761,0.0167,0.4265,0.2827,-0.126,-0.4544,0.8353,-0.2919,0.1734,0.2261,0.913,-0.4478,-0.0936,-0.0303,-0.8887,0.0287,0.1219,-0.0584,0.9904,-0.3054,0.0643,0.1119,0.9434,0.2636,0.0904,-0.0501,0.9591,0.1558,0.1248,0.0781,0.9767],[0.0428,0.8631,0.0163,0.0915,-0.2521,-0.0729,0.9606,-0.1657,0.2669,0.1665,-0.9347,0.0477,-0.0701,-0.0435,0.9954,0.1759,0.0615,0.0433,0.9815,-0.0968,-0.3953,0.1672,-0.898,-0.5256,-0.6751,0.0133,0.5175,-0.3693,-0.1545,-0.0081,0.9163,-0.0266,0.0552,-0.0611,0.9962,0.2891,0.1707,-0.0708,-0.9393,0.8084,-0.3689,-0.0164,-0.4584,0.2445,-0.2136,-0.4,0.8571,0.3188,-0.1469,-0.1821,-0.9185,-0.4436,-0.0944,-0.0273,-0.8908,0.0274,0.0774,-0.0607,0.9948,0.317,-0.0533,-0.0656,-0.9446,0.2721,0.095,-0.0594,0.9557,0.1433,0.0787,0.1109,0.9803],[0.0665,0.8645,0.0163,0.0937,-0.1565,-0.0446,0.9822,-0.1885,0.2616,0.1141,-0.9397,0.0546,-0.0714,-0.0292,0.9955,0.1788,0.0474,0.0453,0.9817,-0.1081,-0.3302,0.1686,-0.9224,0.4794,0.6806,-0.0269,-0.5533,0.3931,0.1658,0.0086,-0.9044,0.0406,-0.0073,0.046,0.9981,0.2514,0.1704,-0.1275,-0.9442,-0.7859,0.3574,0.016,0.5043,0.0985,-0.236,-0.2948,0.9207,0.3361,-0.1057,-0.1197,-0.9282,-0.4244,-0.0919,-0.0292,-0.9003,0.0374,0.027,-0.0572,0.9973,0.3172,-0.0308,-0.0058,-0.9479,0.2816,0.0818,-0.0714,0.9534,0.1326,0.0356,0.1373,0.981],[0.0876,0.8725,0.0159,0.0931,-0.0353,-0.0126,0.9949,-0.1962,0.2564,0.0418,-0.9455,0.0585,-0.0712,-0.012,0.9957,0.1823,0.0311,0.042,0.9819,-0.1284,-0.2449,0.1582,-0.9479,0.3999,0.6778,-0.0355,-0.616,0.4273,0.1822,0.0093,-0.8855,0.0438,-0.0024,0.1531,0.9872,0.2025,0.1479,-0.1909,-0.949,-0.7674,0.3481,0.0157,0.5382,0.0576,-0.17,-0.1918,0.9649,-0.3378,0.0626,0.0466,0.938,0.3855,0.0783,0.0235,0.9191,0.0675,-0.0162,-0.0335,0.997,0.2948,0.003,0.0672,-0.9532,0.2799,0.0164,-0.0885,0.9558,0.1411,0.0358,0.1553,0.9771],[0.1051,0.8887,0.015,0.087,0.0962,0.0272,0.9912,0.1803,-0.2444,0.0294,0.9523,-0.0578,0.0685,-0.0041,-0.996,0.1889,0.0146,0.0267,0.9815,-0.1573,-0.1348,0.1177,-0.9712,0.3101,0.6449,0.0116,-0.6984,-0.4236,-0.1804,-0.0092,0.8877,-0.0235,0.0336,0.0866,0.9954,0.1265,0.1043,-0.2553,-0.9529,-0.7477,0.3382,0.0153,0.5713,0.1255,-0.0611,-0.2419,0.9602,-0.3045,0.0255,-0.0335,0.9516,0.3141,0.0122,-0.0037,0.9493,0.116,-0.0126,-0.0023,0.9932,-0.2428,-0.0459,-0.1418,0.9586,-0.2603,0.0438,0.1019,-0.9591,0.1694,0.0364,0.1663,0.9707],[0.1188,0.9084,0.014,0.0751,0.2151,0.0675,0.9713,0.147,-0.2198,0.087,0.9605,0.0537,-0.064,0.0178,0.9963,0.196,-0.0039,0.0172,0.9805,0.1872,0.0184,-0.0756,0.9792,-0.2534,-0.5777,-0.0892,0.7707,-0.3505,-0.1455,-0.0078,0.9252,-0.0044,0.0811,-0.027,0.9963,-0.1194,-0.0518,0.282,0.9506,-0.6674,0.2985,0.0138,0.6821,0.2205,-0.0804,-0.2845,0.9295,-0.236,0.0035,-0.0996,0.9666,0.2125,-0.0559,-0.0265,0.9752,0.1771,-0.0194,0.0168,0.9839,-0.1737,-0.0852,-0.2024,0.96,0.2374,-0.0598,-0.1011,0.9643,0.2153,0.0093,0.1648,0.9625],[0.126,0.9227,0.0119,0.0625,0.3017,0.0948,0.9466,0.1095,-0.1824,0.1332,0.968,0.0491,-0.0572,0.0304,0.9967,0.194,-0.0216,0.0144,0.9806,0.2142,-0.0839,-0.0476,0.972,-0.2428,-0.5413,-0.0908,0.7998,-0.2473,-0.0965,-0.0057,0.9641,0.0851,0.1759,-0.0223,0.9805,-0.204,0.0382,0.2664,0.9412,-0.4591,0.1975,0.0099,0.8661,0.2125,-0.2182,-0.1906,0.9332,-0.1681,-0.0073,-0.1368,0.9762,0.1205,-0.067,-0.0314,0.99,0.2407,-0.0682,0.0129,0.9681,-0.1161,-0.096,-0.2349,0.9603,0.2385,-0.0603,-0.0989,0.9642,0.2595,-0.005,0.143,0.9551],[0.1259,0.9248,0.012,0.0463,0.3542,0.108,0.9278,0.084,-0.1353,0.1733,0.9719,0.0506,-0.0417,0.0399,0.997,0.1915,-0.0328,0.0119,0.9809,0.241,-0.1474,-0.034,0.9587,-0.2814,-0.4924,-0.1022,0.8172,-0.0982,-0.0262,-0.0028,0.9948,0.1045,0.2956,0.0645,0.9474,-0.3659,0.1429,0.2757,0.8773,-0.143,0.0472,0.0037,0.9886,0.21,-0.1885,-0.0128,0.9593,-0.1399,-0.0083,-0.1552,0.9779,0.1115,-0.0709,-0.0366,0.9906,0.2495,-0.0669,0.0226,0.9658,-0.078,-0.0823,-0.2391,0.9643,0.269,-0.0575,-0.1011,0.9561,0.2766,-0.0141,0.1222,0.9531],[0.1234,0.9164,0.0147,0.034,0.3923,0.1285,0.9102,0.0625,-0.0627,0.1946,0.9769,0.0472,-0.0211,0.0438,0.9977,0.1967,-0.0405,0.0047,0.9796,0.2546,-0.2022,-0.0303,0.9452,-0.293,-0.4318,-0.094,0.8479,-0.0829,-0.019,-0.0025,0.9964,0.0768,0.3884,0.2369,0.8872,-0.3868,0.2064,0.303,0.8462,-0.1268,0.0396,0.0034,0.9911,0.2671,-0.0688,0.0947,0.9565,-0.1183,-0.0163,-0.1819,0.976,0.1151,-0.0771,-0.0378,0.9896,0.2399,-0.039,0.0466,0.9689,-0.0507,-0.078,-0.2505,0.9636,0.2973,-0.0605,-0.105,0.9471,0.2764,-0.0126,0.1339,0.9516],[0.1337,0.9053,0.0166,0.0313,0.4327,0.1509,0.8883,0.0266,0.0458,0.2084,0.9766,0.0277,0.0061,0.0518,0.9983,0.1952,-0.0546,0.0174,0.9791,0.2416,-0.2572,-0.0131,0.9356,-0.2932,-0.3699,-0.1196,0.8734,-0.1315,-0.0418,-0.0035,0.9904,0.0223,0.3692,0.3312,0.868,-0.4064,0.2476,0.2927,0.8294,-0.1346,0.0433,0.0035,0.9899,0.2499,0.0215,0.0819,0.9646,-0.1021,-0.0298,-0.2114,0.9716,0.1249,-0.0779,-0.0413,0.9882,0.2198,-0.0389,0.0775,0.9717,-0.0189,-0.1014,-0.2746,0.956,0.3032,-0.0685,-0.1087,0.9442,0.2567,-0.0094,0.1531,0.9542],[0.1457,0.8967,0.0171,0.0292,0.4904,0.1778,0.8527,0.0002,0.1578,0.2004,0.9669,0.0139,0.0348,0.0528,0.9979,0.1852,-0.0662,0.0196,0.9803,0.2206,-0.3224,0.0456,0.9194,-0.3257,-0.3533,-0.1229,0.8683,-0.2056,-0.0768,-0.0049,0.9756,0.0129,0.3415,0.3896,0.8553,-0.4499,0.2612,0.2675,0.8111,-0.1605,0.0555,0.004,0.9855,0.2214,0.0883,0.0467,0.9701,-0.0858,-0.0409,-0.2382,0.9666,0.1458,-0.0749,-0.055,0.9849,0.2086,-0.0643,0.1015,0.9706,0.0285,-0.1472,-0.3009,0.9418,0.2951,-0.0729,-0.1101,0.9463,0.2278,-0.0109,0.1601,0.9604],[0.167,0.9035,0.0153,0.0248,0.5744,0.1881,0.7963,-0.041,0.2257,0.1985,0.9529,-0.0149,0.0561,0.0593,0.9966,0.1758,-0.079,0.0315,0.9807,0.1851,-0.3711,0.0579,0.9081,-0.3404,-0.4102,-0.0735,0.8429,-0.2278,-0.0872,-0.0054,0.9698,-0.1095,0.4103,0.4487,0.7864,-0.4732,0.2928,0.2262,0.7995,-0.1954,0.0719,0.0047,0.9781,0.1498,0.1906,-0.0002,0.9702,-0.0389,-0.0733,-0.2538,0.9637,0.1167,-0.078,-0.0506,0.9888,0.2256,-0.1151,0.0897,0.9632,0.123,-0.194,-0.2857,0.9304,0.2249,-0.0741,-0.1017,0.9662,0.256,-0.0239,0.1412,0.956],[0.1781,0.9061,0.0179,0.0308,0.6448,0.1859,0.7407,-0.071,0.2702,0.1787,0.9434,-0.0278,0.0703,0.058,0.9954,0.1698,-0.0827,0.0299,0.9816,0.1535,-0.3945,0.0772,0.9027,-0.3744,-0.4162,-0.0071,0.8286,-0.2359,-0.0911,-0.0055,0.9675,-0.2343,0.4687,0.4649,0.7137,-0.482,0.3718,0.1777,0.7732,-0.2362,0.0912,0.0055,0.9674,0.092,0.2464,-0.0828,0.9613,-0.0234,-0.1032,-0.2635,0.9588,0.1154,-0.0789,-0.0369,0.9895,0.2267,-0.1627,0.0892,0.9561,0.1846,-0.1849,-0.24,0.935,0.2019,-0.0755,-0.1001,0.9714,0.2763,-0.0398,0.1164,0.9532],[0.1845,0.9069,0.0234,0.0406,0.6903,0.1749,0.7009,-0.0941,0.3053,0.1584,0.9342,-0.0301,0.0794,0.0562,0.9948,0.1616,-0.0836,0.027,0.9829,0.1364,-0.4029,0.0736,0.902,-0.3978,-0.4124,0.0904,0.8146,-0.2364,-0.0913,-0.0055,0.9673,-0.2788,0.5329,0.4828,0.6366,-0.4802,0.4561,0.1317,0.7376,-0.26,0.1025,0.006,0.9601,0.058,0.1952,-0.1583,0.9662,-0.0257,-0.1167,-0.2655,0.9567,0.1273,-0.0791,-0.0224,0.9885,0.2109,-0.2039,0.1011,0.9507,0.2054,-0.1522,-0.1936,0.9472,0.2128,-0.0743,-0.1015,0.969,0.2992,-0.0391,0.1048,0.9476],[0.1909,0.9078,0.0278,0.0436,0.7263,0.1617,0.6667,-0.1165,0.3236,0.1462,0.9276,-0.0335,0.084,0.0546,0.9944,0.16,-0.0845,0.0147,0.9834,0.1221,-0.4236,0.0728,0.8946,-0.4167,-0.3974,0.1682,0.8001,-0.233,-0.0897,-0.0055,0.9683,-0.3112,0.5795,0.4998,0.5635,-0.4921,0.5062,0.1221,0.6977,-0.2578,0.1014,0.006,0.9608,0.0474,0.1539,-0.203,0.9659,-0.0321,-0.1182,-0.2602,0.9577,0.1516,-0.0803,-0.0102,0.9851,0.1921,-0.2452,0.1012,0.9448,0.2146,-0.1392,-0.1572,0.9539,0.2209,-0.0736,-0.1033,0.967,0.3286,-0.0154,0.1068,0.9383],[0.1975,0.9084,0.0309,0.0411,0.7557,0.1488,0.6365,-0.1351,0.3298,0.1398,0.9238,-0.0375,0.0861,0.0524,0.9942,0.1599,-0.0843,0.0074,0.9835,0.1158,-0.4318,0.0633,0.8923,-0.4454,-0.3582,0.1884,0.7986,-0.2406,-0.0933,-0.0056,0.9661,-0.4154,0.561,0.4877,0.5243,-0.5043,0.5208,0.1492,0.6724,-0.2648,0.1048,0.0061,0.9586,0.0287,0.1989,-0.2584,0.9449,-0.036,-0.1155,-0.2523,0.9601,0.1738,-0.0827,0.0021,0.9813,0.1834,-0.258,0.0903,0.9443,0.2219,-0.1433,-0.1299,0.9557,0.2218,-0.0713,-0.1041,0.9669,0.3563,0.0143,0.1055,0.9283],[0.2039,0.908,0.0341,0.0372,0.7789,0.135,0.6113,-0.1504,0.3303,0.1361,0.9218,-0.0398,0.0867,0.0483,0.9943,0.1606,-0.0846,0.0041,0.9834,0.1141,-0.4368,0.0579,0.8904,-0.4509,-0.2508,0.1561,0.8423,-0.3611,-0.1505,-0.008,0.9203,-0.5181,0.4817,0.4414,0.552,-0.5168,0.5587,0.1611,0.6283,-0.2802,0.1121,0.0064,0.9534,-0.0005,0.2631,-0.3468,0.9003,-0.0403,-0.1124,-0.2444,0.9623,0.1951,-0.0862,0.017,0.9768,0.1711,-0.2588,0.0832,0.947,0.2249,-0.1525,-0.1058,0.9565,0.2225,-0.0464,-0.1004,0.9686,0.3737,0.0215,0.1154,0.9201],[0.2098,0.9066,0.037,0.0318,0.7958,0.123,0.592,-0.1605,0.3309,0.1359,0.92,-0.0404,0.0868,0.0433,0.9945,0.1596,-0.0841,0.002,0.9836,0.1151,-0.437,0.0555,0.8903,-0.4414,-0.1485,0.1035,0.8789,-0.5017,-0.2179,-0.0107,0.8371,-0.571,0.4094,0.3669,0.6096,-0.512,0.6055,0.122,0.597,-0.3493,0.1449,0.0077,0.9257,0.0038,0.2706,-0.4305,0.8611,-0.0437,-0.108,-0.2366,0.9646,0.2163,-0.0901,0.0312,0.9717,0.1538,-0.2592,0.0805,0.9501,0.2272,-0.1616,-0.0863,0.9565,0.2217,-0.0187,-0.0967,0.9701,0.385,0.0266,0.1307,0.9132],[0.2155,0.9043,0.0401,0.0268,0.808,0.1137,0.5775,-0.167,0.3337,0.1347,0.918,-0.0398,0.0878,0.0363,0.9947,0.1584,-0.0835,0.0007,0.9838,0.1164,-0.4352,0.0536,0.8912,-0.4308,-0.0633,0.039,0.8994,-0.6213,-0.2759,-0.013,0.7333,-0.561,0.3656,0.2885,0.6844,-0.4967,0.6351,0.0374,0.5904,-0.4727,0.204,0.0101,0.8572,0.0542,0.204,-0.4899,0.8459,-0.0485,-0.1021,-0.2286,0.9669,0.2386,-0.0937,0.041,0.9657,0.1365,-0.2599,0.0778,0.9528,0.2313,-0.1653,-0.0725,0.956,0.2198,0.0039,-0.0878,0.9716,0.3906,0.0294,0.1442,0.9087],[0.22,0.9025,0.0423,0.0229,0.8177,0.1076,0.565,-0.1704,0.3373,0.1316,0.9164,-0.0397,0.0891,0.0308,0.9948,0.1576,-0.0828,-0.0025,0.984,0.1218,-0.4355,0.0499,0.8905,-0.4293,-0.0028,-0.0243,0.9028,-0.7054,-0.3172,-0.0146,0.6337,-0.506,0.3508,0.2241,0.7555,-0.4923,0.6479,-0.0287,0.5805,-0.5615,0.2469,0.0118,0.7897,0.0936,0.1372,-0.5242,0.8352,-0.0508,-0.0981,-0.2226,0.9686,0.2542,-0.0969,0.0483,0.9611,0.1242,-0.2611,0.074,0.9544,0.2383,-0.1663,-0.0605,0.9549,0.212,0.0159,-0.0804,0.9738,0.395,0.0309,0.1552,0.9049],[0.2228,0.9019,0.0434,0.02,0.8261,0.1044,0.5535,-0.171,0.3397,0.1274,0.916,-0.04,0.0901,0.0283,0.9947,0.1566,-0.0816,-0.0067,0.9843,0.1282,-0.435,0.0466,0.89,-0.4297,0.0349,-0.0793,0.8988,-0.7578,-0.3433,-0.0155,0.5547,-0.4423,0.3469,0.1735,0.8086,-0.4881,0.6566,-0.0578,0.5721,-0.6207,0.2757,0.013,0.7338,0.1223,0.1269,-0.5276,0.831,-0.0491,-0.0962,-0.219,0.9697,0.2614,-0.0997,0.0548,0.9585,0.116,-0.2622,0.071,0.9554,0.2472,-0.1669,-0.0497,0.9532,0.1997,0.0157,-0.0759,0.9768,0.3995,0.0318,0.1624,0.9017],[0.2247,0.9016,0.0445,0.019,0.8317,0.1017,0.5456,-0.1708,0.3426,0.1216,0.9158,-0.0397,0.0914,0.0257,0.9947,0.1565,-0.0804,-0.0103,0.9843,0.1317,-0.4337,0.0429,0.8904,-0.4276,0.0536,-0.1225,0.894,-0.7911,-0.3601,-0.0161,0.4943,-0.3859,0.339,0.1323,0.8477,-0.4814,0.6654,-0.0744,0.5656,-0.6632,0.2964,0.0138,0.6871,0.1417,0.1335,-0.5249,0.8286,-0.0487,-0.0941,-0.2161,0.9706,0.2654,-0.1016,0.0588,0.957,0.1106,-0.2631,0.0686,0.956,0.2533,-0.1667,-0.0419,0.952,0.1882,0.0092,-0.0724,0.9794,0.4025,0.0322,0.1657,0.8997],[0.2256,0.9017,0.0459,0.0207,0.8351,0.0972,0.541,-0.1727,0.3464,0.1148,0.9149,-0.0399,0.0927,0.0232,0.9946,0.1561,-0.0793,-0.0129,0.9845,0.1348,-0.4319,0.0389,0.8909,-0.424,0.0577,-0.1585,0.8898,-0.8136,-0.3715,-0.0165,0.4469,-0.3365,0.3306,0.094,0.8767,-0.4728,0.6747,-0.0988,0.5581,-0.6929,0.3111,0.0143,0.6503,0.1548,0.1332,-0.5394,0.8169,-0.0519,-0.0929,-0.2134,0.9711,0.2667,-0.1026,0.0602,0.9564,0.108,-0.2633,0.0679,0.9562,0.2553,-0.1664,-0.0372,0.9517,0.1775,0.0021,-0.0687,0.9817,0.4035,0.0324,0.1669,0.8991],[0.2259,0.9017,0.0477,0.0224,0.8379,0.0926,0.5375,-0.1746,0.3489,0.1091,0.9143,-0.0403,0.0936,0.0209,0.9946,0.1552,-0.0788,-0.0156,0.9846,0.1347,-0.4328,0.0334,0.8908,-0.4155,0.0544,-0.1868,0.8886,-0.8279,-0.3789,-0.0168,0.4132,-0.3013,0.3281,0.0541,0.8936,-0.4617,0.6838,-0.1237,0.5513,-0.7104,0.3197,0.0146,0.6268,0.1633,0.1312,-0.572,0.793,-0.0556,-0.0915,-0.2101,0.9718,0.2676,-0.1032,0.0593,0.9562,0.1062,-0.2617,0.073,0.9565,0.2574,-0.1651,-0.032,0.9516,0.1671,-0.0039,-0.0655,0.9837,0.4025,0.0324,0.1673,0.8994],[0.2259,0.9017,0.0498,0.0236,0.8404,0.0896,0.5339,-0.1746,0.3491,0.1041,0.9148,-0.0406,0.0939,0.0189,0.9946,0.1537,-0.0777,-0.0179,0.9849,0.1342,-0.4304,0.0273,0.8922,-0.4044,0.0491,-0.2074,0.8894,-0.8357,-0.3829,-0.0169,0.3933,-0.281,0.3416,0.0219,0.8966,-0.4538,0.6916,-0.1414,0.5438,-0.717,0.323,0.0148,0.6176,0.1832,0.1348,-0.6011,0.7661,-0.0594,-0.0907,-0.2085,0.972,0.2705,-0.1035,0.0589,0.9553,0.1079,-0.2599,0.0793,0.9563,0.2603,-0.1648,-0.0282,0.9509,0.1576,-0.0069,-0.0619,0.9855,0.4008,0.0322,0.166,0.9004],[0.2257,0.9022,0.0522,0.0247,0.8415,0.0864,0.5328,-0.1744,0.3487,0.1003,0.9154,-0.0406,0.094,0.0177,0.9946,0.153,-0.0767,-0.0199,0.985,0.1304,-0.4279,0.0212,0.8941,-0.3941,0.0462,-0.2187,0.8915,-0.8384,-0.3843,-0.017,0.3861,-0.271,0.3572,0.0023,0.8938,-0.4485,0.6955,-0.1499,0.541,0.7181,-0.3235,-0.0148,-0.616,-0.2047,-0.1359,0.6156,-0.7488,-0.0628,-0.0899,-0.2065,0.9723,0.2711,-0.1036,0.0587,0.9552,0.1098,-0.2587,0.0833,0.9561,0.2608,-0.1653,-0.0267,0.9507,0.1509,-0.0065,-0.0581,0.9868,0.3999,0.0322,0.1653,0.901],[0.2255,0.9033,0.0549,0.0261,0.8405,0.0826,0.5349,-0.1748,0.3483,0.0971,0.9158,-0.0405,0.094,0.0168,0.9946,0.1517,-0.0754,-0.0219,0.9853,0.1265,-0.4242,0.0139,0.8966,-0.387,0.0461,-0.2228,0.8935,-0.8369,-0.3835,-0.017,0.3902,-0.269,0.3716,-0.0071,0.8885,-0.442,0.697,-0.1524,0.5437,0.7144,-0.3217,-0.0147,-0.6212,-0.2211,-0.135,0.6192,-0.7413,-0.0665,-0.0884,-0.2036,0.9728,0.2689,-0.1036,0.0589,0.9558,0.1118,-0.2585,0.0842,0.9558,0.2585,-0.1651,-0.0265,0.9514,0.1467,-0.0025,-0.0556,0.9876,0.3999,0.0323,0.1664,0.9008],[0.2252,0.9045,0.0579,0.0273,0.8391,0.0797,0.5375,-0.1742,0.3455,0.0936,0.9174,-0.0403,0.0932,0.0159,0.9947,0.1507,-0.0731,-0.0242,0.9856,0.1254,-0.4162,0.0125,0.9005,-0.3833,0.0466,-0.222,0.8953,-0.8325,-0.3812,-0.0169,0.4017,-0.2721,0.3826,-0.0103,0.8829,-0.4345,0.696,-0.151,0.5513,0.7078,-0.3184,-0.0146,-0.6304,-0.2317,-0.1345,0.6141,-0.7423,-0.0689,-0.0866,-0.2009,0.9733,0.2658,-0.1034,0.0589,0.9566,0.1135,-0.258,0.0858,0.9556,0.2562,-0.164,-0.0265,0.9522,0.1437,0.0044,-0.0542,0.9881,0.3999,0.0329,0.17,0.9001],[0.225,0.9055,0.0612,0.028,0.8364,0.0771,0.5419,-0.1728,0.3411,0.0902,0.9196,-0.0398,0.0921,0.0152,0.9948,0.1494,-0.0716,-0.0246,0.9859,0.1218,-0.4091,0.0098,0.9043,-0.3814,0.0446,-0.2158,0.8977,-0.8251,-0.3774,-0.0167,0.4201,-0.2805,0.3875,-0.0103,0.8781,-0.4253,0.6925,-0.1504,0.563,-0.7003,0.3147,0.0145,0.6405,0.2365,0.1346,-0.6061,0.7474,-0.0704,-0.0849,-0.1981,0.974,0.2623,-0.1033,0.0592,0.9576,0.1144,-0.2572,0.0884,0.9555,0.2535,-0.162,-0.0266,0.9533,0.1429,0.0153,-0.0541,0.9881,0.3997,0.0335,0.1736,0.8994],[0.2246,0.9068,0.0649,0.0286,0.8317,0.0746,0.5494,-0.1706,0.3368,0.0874,0.9219,-0.039,0.0909,0.0148,0.995,0.1478,-0.0703,-0.0243,0.9862,0.1185,-0.4019,0.0086,0.9079,-0.377,0.0392,-0.2036,0.9027,-0.8157,-0.3726,-0.0166,0.4421,-0.2937,0.3865,-0.0076,0.8742,-0.414,0.6864,-0.1496,0.5789,-0.6931,0.3111,0.0143,0.6501,0.2373,0.1361,-0.5964,0.7546,-0.0725,-0.0831,-0.1948,0.9746,0.2582,-0.1029,0.059,0.9588,0.116,-0.2571,0.0888,0.9553,0.2484,-0.1604,-0.0288,0.9548,0.1448,0.0279,-0.054,0.9876,0.4005,0.034,0.1772,0.8983],[0.224,0.9082,0.0687,0.0287,0.826,0.0726,0.5582,-0.1674,0.331,0.0847,0.9248,-0.0377,0.0892,0.0146,0.9952,0.1465,-0.0688,-0.0242,0.9865,0.1149,-0.3944,0.0062,0.9117,-0.3726,0.0296,-0.184,0.9091,-0.8043,-0.3668,-0.0164,0.4672,-0.3078,0.3827,0,0.8711,-0.4,0.6781,-0.1488,0.5984,-0.6863,0.3078,0.0142,0.6588,0.2351,0.1381,-0.5868,0.7624,-0.0748,-0.0811,-0.191,0.9754,0.2542,-0.1021,0.0575,0.96,0.1181,-0.2574,0.0876,0.9551,0.2432,-0.1591,-0.0316,0.9563,0.1478,0.0397,-0.0544,0.9867,0.4016,0.0346,0.1808,0.8971],[0.2234,0.9094,0.0725,0.0289,0.8194,0.0711,0.5681,-0.1634,0.324,0.0819,0.9282,-0.0362,0.0873,0.0144,0.9954,0.1443,-0.0673,-0.023,0.987,0.1082,-0.3849,0.0059,0.9166,-0.3683,0.0162,-0.1593,0.9158,-0.79,-0.3595,-0.0161,0.4963,-0.3219,0.3775,0.0095,0.8682,-0.3845,0.6667,-0.1469,0.6214,-0.6774,0.3034,0.014,0.67,0.2268,0.1387,-0.5773,0.772,-0.0769,-0.0795,-0.1876,0.976,0.2503,-0.1014,0.056,0.9612,0.12,-0.2575,0.0869,0.9548,0.2388,-0.1565,-0.0336,0.9578,0.1499,0.0515,-0.0566,0.9857,0.4016,0.035,0.1836,0.8965],[0.2226,0.9105,0.0763,0.0291,0.8114,0.0699,0.5796,-0.1587,0.3171,0.0792,0.9317,-0.0346,0.0854,0.0143,0.9956,0.1415,-0.0656,-0.0217,0.9875,0.1017,-0.375,0.0037,0.9214,-0.3662,-0.0006,-0.1315,0.9212,-0.773,-0.3509,-0.0158,0.5282,-0.3335,0.3725,0.0199,0.8658,-0.3712,0.6528,-0.1429,0.6447,-0.6651,0.2974,0.0138,0.6848,0.2142,0.1377,-0.5666,0.7837,-0.0782,-0.0786,-0.1849,0.9765,0.2454,-0.1007,0.055,0.9626,0.1219,-0.2571,0.0881,0.9546,0.2346,-0.1536,-0.0359,0.9592,0.152,0.0621,-0.0597,0.9846,0.4014,0.0354,0.1855,0.8962],[0.2214,0.9118,0.0799,0.0287,0.8031,0.068,0.5913,-0.1544,0.31,0.0774,0.9349,-0.033,0.0835,0.0145,0.9959,0.1393,-0.064,-0.0204,0.988,0.0957,-0.3649,0.002,0.9261,-0.3658,-0.0202,-0.1045,0.9246,-0.7544,-0.3416,-0.0155,0.5602,-0.3407,0.3676,0.0287,0.8649,-0.3646,0.6379,-0.1336,0.665,-0.6483,0.2891,0.0135,0.7042,0.201,0.1374,-0.5521,0.7974,-0.0798,-0.0772,-0.1813,0.9771,0.2406,-0.1001,0.0543,0.9639,0.1237,-0.2571,0.0878,0.9544,0.2297,-0.1516,-0.0381,0.9606,0.1542,0.0673,-0.0619,0.9838,0.4014,0.0354,0.1857,0.8962],[0.2199,0.9131,0.0834,0.028,0.7953,0.0661,0.602,-0.1501,0.303,0.0756,0.938,-0.0315,0.0814,0.0147,0.9961,0.1375,-0.0623,-0.0189,0.9884,0.0903,-0.3541,0.0002,0.9308,-0.3685,-0.0415,-0.0805,0.9252,-0.7352,-0.332,-0.0151,0.5907,-0.3421,0.3634,0.0345,0.8658,-0.3662,0.6232,-0.1168,0.6811,-0.6283,0.2793,0.0131,0.726,0.1912,0.1424,-0.5326,0.8121,-0.0813,-0.0747,-0.1768,0.978,0.2359,-0.0994,0.0533,0.9652,0.1249,-0.258,0.0845,0.9543,0.225,-0.1495,-0.0394,0.962,0.1561,0.0678,-0.064,0.9833,0.4015,0.0354,0.1857,0.8961],[0.2181,0.9143,0.0867,0.027,0.7884,0.0646,0.6111,-0.1454,0.2958,0.0736,0.9413,-0.0298,0.0795,0.0147,0.9963,0.136,-0.0606,-0.0174,0.9887,0.0849,-0.3437,-0.0004,0.9352,-0.3708,-0.0631,-0.0598,0.9246,-0.7166,-0.3228,-0.0148,0.6181,-0.3415,0.3586,0.0379,0.868,-0.3716,0.609,-0.1012,0.6934,-0.6091,0.27,0.0127,0.7456,0.186,0.1503,-0.5124,0.8247,-0.0824,-0.072,-0.1723,0.9789,0.2319,-0.0989,0.0525,0.9663,0.1253,-0.2592,0.0797,0.9543,0.2214,-0.1463,-0.0391,0.9633,0.1576,0.068,-0.0667,0.9829,0.4009,0.0353,0.185,0.8965],[0.2161,0.9153,0.0896,0.0263,0.7825,0.0635,0.6188,-0.1405,0.2889,0.0715,0.9443,-0.0282,0.0776,0.0146,0.9965,0.1347,-0.0593,-0.0154,0.989,0.0768,-0.3341,-0.0015,0.9394,-0.3733,-0.0843,-0.0434,0.9229,-0.6987,-0.3139,-0.0144,0.6427,-0.3403,0.3522,0.0395,0.871,-0.3773,0.5957,-0.0885,0.7035,-0.5919,0.2616,0.0124,0.7622,0.1832,0.1601,-0.4925,0.8356,-0.0833,-0.0699,-0.1688,0.9796,0.228,-0.0984,0.052,0.9673,0.1259,-0.2603,0.0754,0.9543,0.2177,-0.1435,-0.039,0.9646,0.1598,0.0694,-0.069,0.9823,0.4007,0.0352,0.1841,0.8968],[0.2137,0.9162,0.0918,0.0257,0.7772,0.0629,0.6256,-0.1356,0.2832,0.0697,0.9469,-0.0266,0.076,0.0146,0.9966,0.1335,-0.058,-0.0139,0.9893,0.0731,-0.3252,-0.0022,0.9428,-0.3743,-0.1047,-0.0314,0.9208,-0.6819,-0.3056,-0.0141,0.6644,-0.338,0.3429,0.0393,0.8755,-0.3821,0.5824,-0.0748,0.7135,-0.5781,0.2549,0.0122,0.7751,0.1828,0.1735,-0.4712,0.8452,-0.0833,-0.068,-0.1659,0.9803,0.2233,-0.0979,0.0515,0.9685,0.1265,-0.2613,0.0714,0.9543,0.2136,-0.142,-0.0404,0.9657,0.1632,0.0724,-0.0702,0.9814,0.4003,0.0361,0.1837,0.897],[0.2111,0.9171,0.0938,0.0253,0.7724,0.0615,0.6317,-0.1321,0.2785,0.0685,0.9489,-0.0254,0.0747,0.0148,0.9968,0.1331,-0.0571,-0.0118,0.9894,0.0673,-0.3181,-0.0045,0.9457,-0.3747,-0.124,-0.0227,0.9185,-0.6659,-0.2978,-0.0138,0.6838,-0.3339,0.3326,0.0385,0.8811,-0.3857,0.5691,-0.0606,0.7237,-0.5674,0.2497,0.0119,0.7846,0.184,0.188,-0.4495,0.8537,-0.0838,-0.0646,-0.162,0.9811,0.2182,-0.0972,0.0503,0.9697,0.1268,-0.262,0.0686,0.9542,0.209,-0.1395,-0.0409,0.967,0.166,0.0735,-0.0717,0.9808,0.4003,0.0396,0.1823,0.8972],[0.2086,0.9179,0.0954,0.0254,0.7686,0.0606,0.6364,-0.1286,0.2743,0.0671,0.9507,-0.0244,0.0735,0.0147,0.9969,0.1326,-0.0563,-0.01,0.9895,0.0624,-0.3114,-0.0063,0.9482,-0.3757,-0.1415,-0.0179,0.9157,-0.6505,-0.2902,-0.0135,0.7017,-0.3272,0.3214,0.0368,0.8878,-0.3889,0.5557,-0.0466,0.7333,-0.5593,0.2458,0.0118,0.7916,0.1869,0.2018,-0.4271,0.8613,-0.0842,-0.0613,-0.1589,0.9818,0.2134,-0.0965,0.0484,0.971,0.128,-0.2621,0.0678,0.9541,0.2052,-0.1371,-0.0417,0.9682,0.1685,0.0745,-0.0737,0.9801,0.4001,0.0448,0.1814,0.8972],[0.2062,0.9185,0.0965,0.0257,0.766,0.0606,0.6395,-0.1249,0.2703,0.0656,0.9524,-0.0234,0.0724,0.0147,0.997,0.1318,-0.0554,-0.0091,0.9897,0.0588,-0.3054,-0.0082,0.9504,-0.3765,-0.1565,-0.0166,0.913,-0.6365,-0.2834,-0.0133,0.7172,-0.3181,0.31,0.0349,0.8953,-0.3914,0.5429,-0.0331,0.7422,-0.5535,0.243,0.0117,0.7966,0.1914,0.2146,-0.4044,0.8682,-0.0846,-0.0596,-0.1577,0.9821,0.2101,-0.0959,0.0474,0.9718,0.1303,-0.262,0.068,0.9538,0.2022,-0.1355,-0.0428,0.969,0.1706,0.0754,-0.0754,0.9796,0.4,0.0499,0.1805,0.8972],[0.2039,0.9189,0.0972,0.0261,0.764,0.0604,0.6418,-0.1213,0.267,0.0648,0.9538,-0.0224,0.0715,0.0147,0.9971,0.1315,-0.0546,-0.0082,0.9898,0.0528,-0.3002,-0.0107,0.9524,-0.3777,-0.1692,-0.0187,0.9101,-0.6235,-0.277,-0.013,0.731,-0.3075,0.2984,0.0326,0.903,-0.3927,0.5309,-0.0215,0.7507,-0.5502,0.2414,0.0116,0.7993,0.1971,0.2254,-0.3823,0.8742,-0.0851,-0.0589,-0.157,0.9822,0.2072,-0.0955,0.0466,0.9725,0.1323,-0.2617,0.0686,0.9536,0.199,-0.1341,-0.0437,0.9698,0.1733,0.0762,-0.0766,0.9789,0.3996,0.0537,0.1788,0.8975],[0.2019,0.9192,0.0977,0.0265,0.7625,0.0602,0.6437,-0.1179,0.2643,0.0646,0.955,-0.0214,0.0707,0.0148,0.9972,0.1304,-0.0537,-0.0082,0.99,0.0493,-0.2958,-0.0118,0.9539,-0.3788,-0.179,-0.0261,0.9076,-0.6121,-0.2714,-0.0128,0.7426,-0.2952,0.2852,0.0284,0.9115,-0.3922,0.5196,-0.0117,0.759,-0.5501,0.2413,0.0116,0.7994,0.2044,0.2347,-0.3616,0.8789,-0.086,-0.0581,-0.1564,0.9822,0.2052,-0.0952,0.0457,0.973,0.1339,-0.2615,0.0695,0.9533,0.1962,-0.1327,-0.0443,0.9705,0.1757,0.0768,-0.0776,0.9784,0.3992,0.0571,0.1776,0.8977],[0.2001,0.9193,0.0979,0.027,0.761,0.0602,0.6454,-0.1146,0.2621,0.0644,0.9561,-0.0205,0.0701,0.015,0.9972,0.1295,-0.0531,-0.0077,0.9901,0.0437,-0.2916,-0.0139,0.9554,-0.3795,-0.1873,-0.035,0.9054,-0.6023,-0.2667,-0.0126,0.7523,-0.2836,0.2719,0.0239,0.9193,-0.3905,0.5086,-0.0011,0.7674,-0.5521,0.2423,0.0117,0.7977,0.2132,0.2449,-0.3418,0.8819,-0.0869,-0.0575,-0.1562,0.9822,0.2037,-0.0948,0.0449,0.9734,0.1355,-0.2613,0.07,0.9531,0.1939,-0.1315,-0.0452,0.9711,0.1777,0.0775,-0.0788,0.9779,0.3985,0.0604,0.177,0.8979],[0.1986,0.9194,0.0981,0.0276,0.7598,0.0605,0.6468,-0.1114,0.2598,0.0639,0.9571,-0.0196,0.0695,0.015,0.9973,0.1285,-0.0524,-0.0071,0.9903,0.039,-0.2877,-0.015,0.9568,-0.3806,-0.1935,-0.0464,0.9031,-0.5922,-0.2617,-0.0124,0.762,-0.2731,0.2582,0.0176,0.9265,-0.389,0.4982,0.0102,0.7748,-0.5535,0.243,0.0117,0.7965,0.2214,0.2542,-0.3234,0.8842,-0.0876,-0.0564,-0.156,0.9822,0.2022,-0.0943,0.0435,0.9738,0.1371,-0.2611,0.0707,0.9529,0.1922,-0.13,-0.046,0.9716,0.1794,0.0782,-0.0803,0.9774,0.3977,0.0637,0.1764,0.8982],[0.1973,0.9195,0.0981,0.0284,0.7588,0.0609,0.6479,-0.1085,0.2575,0.0633,0.9581,-0.0188,0.0688,0.015,0.9973,0.1273,-0.0518,-0.0068,0.9905,0.0364,-0.2844,-0.0162,0.9579,-0.382,-0.1972,-0.0603,0.9009,-0.5819,-0.2568,-0.0122,0.7716,-0.2634,0.244,0.0096,0.9333,-0.3877,0.4887,0.0224,0.7812,-0.554,0.2432,0.0117,0.7961,0.2289,0.2625,-0.306,0.886,-0.0882,-0.0552,-0.1559,0.9823,0.2007,-0.0937,0.0418,0.9743,0.1386,-0.2608,0.0719,0.9527,0.1903,-0.128,-0.0472,0.9722,0.1816,0.0789,-0.0807,0.9769,0.3971,0.0661,0.1751,0.8985],[0.1961,0.9195,0.098,0.0294,0.7578,0.0614,0.649,-0.1058,0.255,0.0624,0.9591,-0.018,0.0682,0.0149,0.9974,0.1265,-0.0512,-0.0074,0.9906,0.0335,-0.2818,-0.0162,0.9588,-0.3837,-0.1989,-0.0748,0.8987,-0.5716,-0.2518,-0.012,0.7808,-0.2549,0.2301,0.0013,0.9392,-0.3865,0.4816,0.0303,0.786,-0.5541,0.2433,0.0117,0.796,0.2354,0.2647,-0.2924,0.8883,-0.0888,-0.0542,-0.1561,0.9822,0.1992,-0.0932,0.0402,0.9747,0.1401,-0.2605,0.0729,0.9525,0.188,-0.1254,-0.0489,0.9729,0.1847,0.0798,-0.0802,0.9763,0.3966,0.0674,0.1742,0.8988],[0.1951,0.9195,0.0978,0.0304,0.7567,0.062,0.6501,-0.1031,0.2523,0.0614,0.9602,-0.0171,0.0674,0.0147,0.9975,0.1253,-0.0505,-0.0073,0.9908,0.0306,-0.2783,-0.0161,0.9599,-0.385,-0.1997,-0.0882,0.8967,-0.562,-0.2471,-0.0118,0.7893,-0.2473,0.2166,-0.0057,0.9444,-0.3858,0.4768,0.033,0.7891,-0.5537,0.2431,0.0117,0.7964,0.2396,0.2588,-0.283,0.8919,-0.0891,-0.0529,-0.1564,0.9822,0.1976,-0.0926,0.0383,0.9751,0.1417,-0.2602,0.0738,0.9522,0.1855,-0.123,-0.0506,0.9736,0.1883,0.0807,-0.0797,0.9755,0.3964,0.0679,0.1738,0.8989],[0.1943,0.9197,0.0976,0.0317,0.7553,0.0629,0.6516,-0.1001,0.2498,0.0599,0.9612,-0.0163,0.0668,0.0144,0.9975,0.124,-0.0498,-0.007,0.991,0.0272,-0.2745,-0.0169,0.9611,-0.3862,-0.1998,-0.0997,0.895,-0.5529,-0.2427,-0.0117,0.797,-0.241,0.204,-0.0114,0.9488,-0.3852,0.4727,0.0356,0.7918,-0.5526,0.2425,0.0117,0.7973,0.241,0.25,-0.2752,0.8965,-0.0889,-0.0513,-0.1566,0.9823,0.1949,-0.0919,0.036,0.9758,0.1437,-0.2599,0.0752,0.9519,0.1824,-0.1208,-0.0529,0.9743,0.1925,0.0816,-0.079,0.9747,0.3967,0.0674,0.1727,0.899],[0.1936,0.92,0.0974,0.0331,0.7535,0.0638,0.6535,-0.0973,0.2475,0.0582,0.9622,-0.0154,0.0662,0.0141,0.9976,0.1226,-0.049,-0.0071,0.9912,0.0257,-0.2705,-0.017,0.9622,-0.3871,-0.1993,-0.1094,0.8936,-0.5445,-0.2386,-0.0115,0.8041,-0.2356,0.1926,-0.0157,0.9524,-0.3849,0.4695,0.0372,0.7938,-0.5509,0.2417,0.0116,0.7987,0.2395,0.2371,-0.2693,0.9022,-0.0885,-0.0494,-0.1568,0.9824,0.1916,-0.0912,0.0333,0.9767,0.1459,-0.2594,0.077,0.9516,0.1789,-0.1183,-0.0554,0.9752,0.1971,0.0826,-0.0782,0.9738,0.3972,0.066,0.1717,0.8991],[0.193,0.9202,0.0973,0.0343,0.7516,0.0648,0.6555,-0.0943,0.2451,0.0567,0.9632,-0.0145,0.0654,0.0138,0.9977,0.1211,-0.0484,-0.0065,0.9914,0.0246,-0.267,-0.017,0.9632,-0.3872,-0.1984,-0.117,0.8928,-0.5367,-0.2348,-0.0114,0.8104,-0.2318,0.1825,-0.0185,0.9553,-0.3857,0.4665,0.0405,0.7949,-0.5474,0.24,0.0116,0.8016,0.2349,0.2225,-0.2634,0.9088,-0.088,-0.0477,-0.1568,0.9825,0.1888,-0.0905,0.0307,0.9774,0.1479,-0.259,0.0786,0.9512,0.1757,-0.1156,-0.0576,0.9759,0.2016,0.0835,-0.0773,0.9728,0.3974,0.0635,0.1711,0.8993],[0.1926,0.9203,0.0971,0.0353,0.7496,0.0657,0.6577,-0.0917,0.2426,0.0555,0.9642,-0.0136,0.0649,0.0135,0.9977,0.1202,-0.0475,-0.0072,0.9916,0.0223,-0.2631,-0.0171,0.9644,-0.3878,-0.1959,-0.1247,0.892,-0.5298,-0.2315,-0.0112,0.8159,-0.2272,0.1734,-0.0212,0.958,-0.385,0.4657,0.0402,0.7958,-0.5445,0.2386,0.0115,0.804,0.2293,0.205,-0.2596,0.9154,-0.0876,-0.0463,-0.1571,0.9826,0.1864,-0.09,0.0285,0.9779,0.1496,-0.2587,0.0797,0.951,0.1728,-0.1128,-0.0595,0.9767,0.206,0.0844,-0.0764,0.9719,0.3976,0.0603,0.17,0.8997],[0.1922,0.9204,0.097,0.0363,0.7474,0.0665,0.6601,-0.0893,0.2404,0.0545,0.965,-0.0128,0.0643,0.0133,0.9978,0.1196,-0.0466,-0.0072,0.9917,0.0209,-0.2587,-0.0167,0.9656,-0.3873,-0.1927,-0.1324,0.8918,-0.5236,-0.2285,-0.0111,0.8207,-0.2234,0.1644,-0.0233,0.9605,-0.385,0.4644,0.0428,0.7964,-0.5412,0.237,0.0114,0.8068,0.2245,0.1921,-0.2536,0.9211,-0.0876,-0.0453,-0.1573,0.9826,0.1847,-0.0895,0.0267,0.9783,0.1508,-0.2585,0.0808,0.9507,0.1696,-0.1104,-0.0615,0.9774,0.2107,0.0852,-0.0755,0.9709,0.3976,0.057,0.169,0.9001],[0.1919,0.9203,0.0969,0.037,0.7452,0.0672,0.6624,-0.0871,0.2383,0.0536,0.9658,-0.012,0.0637,0.0131,0.9978,0.1193,-0.0458,-0.0069,0.9918,0.0194,-0.2543,-0.0164,0.9668,-0.3865,-0.1899,-0.1388,0.8918,-0.5178,-0.2257,-0.011,0.8251,-0.221,0.1564,-0.0237,0.9624,-0.3846,0.4633,0.0457,0.7971,-0.5381,0.2355,0.0114,0.8092,0.22,0.1816,-0.2467,0.9262,-0.0878,-0.0445,-0.1576,0.9826,0.1837,-0.0891,0.025,0.9786,0.1518,-0.2583,0.0818,0.9506,0.1665,-0.1084,-0.0636,0.978,0.2153,0.0859,-0.0746,0.9699,0.3974,0.0542,0.1684,0.9004],[0.1915,0.9202,0.0968,0.0377,0.7433,0.068,0.6645,-0.0849,0.2362,0.0526,0.9666,-0.0114,0.0631,0.0129,0.9979,0.1186,-0.0451,-0.0068,0.9919,0.0182,-0.2506,-0.0162,0.9678,-0.3851,-0.1876,-0.1433,0.8922,-0.5127,-0.2232,-0.0109,0.829,-0.2198,0.1499,-0.0222,0.9637,-0.3843,0.4622,0.0488,0.7977,-0.5351,0.2341,0.0113,0.8116,0.2155,0.1741,-0.239,0.9307,-0.088,-0.0439,-0.158,0.9825,0.1831,-0.0888,0.0236,0.9788,0.1525,-0.258,0.083,0.9504,0.1638,-0.1065,-0.0657,0.9785,0.2196,0.0867,-0.0737,0.9689,0.3972,0.0529,0.1677,0.9007],[0.1912,0.92,0.0968,0.0385,0.7412,0.0688,0.6666,-0.0827,0.2341,0.0514,0.9673,-0.0107,0.0625,0.0126,0.9979,0.1176,-0.0443,-0.0068,0.992,0.0172,-0.2465,-0.0162,0.9689,-0.3835,-0.1867,-0.1444,0.8929,-0.5082,-0.2211,-0.0108,0.8323,-0.2205,0.1463,-0.0179,0.9642,-0.3836,0.4617,0.0514,0.7981,-0.5322,0.2327,0.0113,0.8139,0.2109,0.1686,-0.2312,0.9347,-0.0883,-0.0435,-0.1585,0.9824,0.1825,-0.0885,0.0223,0.979,0.153,-0.2577,0.0842,0.9503,0.1612,-0.104,-0.0679,0.9791,0.2235,0.0876,-0.0728,0.968,0.3972,0.0527,0.1664,0.901],[0.1909,0.9198,0.0968,0.0393,0.7392,0.0696,0.6687,-0.0805,0.2319,0.0502,0.9681,-0.01,0.062,0.0124,0.9979,0.117,-0.0435,-0.0067,0.9922,0.0155,-0.2423,-0.0168,0.9699,-0.3817,-0.1856,-0.1447,0.8938,-0.5045,-0.2193,-0.0107,0.8351,-0.2218,0.1436,-0.0127,0.9644,-0.383,0.4614,0.0544,0.7984,-0.5295,0.2314,0.0112,0.8161,0.2067,0.1647,-0.223,0.9383,-0.0887,-0.0432,-0.1592,0.9823,0.1822,-0.0882,0.0211,0.9791,0.1536,-0.2575,0.085,0.9502,0.1588,-0.1015,-0.0701,0.9796,0.2272,0.0885,-0.0719,0.9671,0.397,0.0529,0.1652,0.9013]];
const MOCAP_PITCH = [[0,0.8942,0,0.1417,0.1218,0.0031,0.9824,0.088,0.0108,0.0293,0.9956,0.1105,0.0058,0.0186,0.9937,0.1719,-0.0169,-0.0041,0.985,0.2588,-0.0917,0.062,0.9596,-0.1156,-0.4174,-0.1538,0.8881,-0.2807,-0.1123,-0.0064,0.9532,0.0669,0.4203,-0.0231,0.9046,-0.207,0.1146,0.2276,0.9446,-0.2158,0.0816,0.0051,0.973,0.0876,-0.1889,-0.016,0.9779,-0.3407,0.0131,-0.001,0.9401,0.2888,0.0387,0.0226,0.9564,0.109,-0.0165,-0.0457,0.9929,-0.3097,-0.0092,-0.0459,0.9497,0.2724,0.02,-0.0973,0.957,0.0904,0.0299,0.133,0.9865],[-0.0062,0.8924,-0.005,0.1464,0.1171,0.002,0.9823,0.0905,0.0153,0.0256,0.9954,0.1074,0.0071,0.0161,0.9941,0.17,-0.0164,-0.0076,0.9853,0.2574,-0.0944,0.0634,0.9596,-0.1063,-0.4114,-0.1564,0.8916,-0.3025,-0.1227,-0.0068,0.9452,0.0847,0.4139,0.0015,0.9064,-0.2143,0.114,0.227,0.9432,-0.2066,0.0772,0.0049,0.9754,0.0754,-0.1882,0.001,0.9792,-0.3499,0.0141,0.0031,0.9367,0.2909,0.0411,0.0245,0.9556,0.1128,-0.0169,-0.0498,0.9922,-0.3221,-0.006,-0.0414,0.9458,0.2784,0.0216,-0.0972,0.9553,0.092,0.0295,0.1299,0.9868],[-0.0121,0.8905,-0.0099,0.1516,0.1089,-0.0008,0.9824,0.0926,0.0185,0.0208,0.9953,0.1039,0.008,0.0133,0.9945,0.1677,-0.0153,-0.011,0.9857,0.2547,-0.0945,0.0625,0.9604,-0.0969,-0.4066,-0.1561,0.895,-0.3232,-0.1325,-0.0072,0.937,0.1046,0.4045,0.017,0.9084,-0.2172,0.1143,0.227,0.9425,-0.2033,0.0757,0.0049,0.9762,0.0622,-0.1951,0.01,0.9788,-0.3599,0.0158,0.0096,0.9328,0.2941,0.0457,0.0275,0.9543,0.1157,-0.0175,-0.0548,0.9916,-0.3348,-0.0022,-0.0339,0.9417,0.2827,0.0255,-0.0974,0.9539,0.0948,0.029,0.1265,0.987],[-0.0173,0.8885,-0.0147,0.1569,0.0969,-0.0051,0.9828,0.0943,0.0201,0.0154,0.9952,0.1001,0.0085,0.0105,0.9949,0.1655,-0.0139,-0.0132,0.986,0.251,-0.0908,0.0572,0.962,-0.0885,-0.4005,-0.156,0.8986,-0.3418,-0.1414,-0.0076,0.929,0.1274,0.3875,0.0221,0.9128,-0.2142,0.1112,0.2282,0.9432,-0.2093,0.0785,0.005,0.9747,0.0493,-0.2067,0.0099,0.9771,-0.3699,0.0178,0.0183,0.9287,0.2986,0.0529,0.0315,0.9524,0.1175,-0.0182,-0.0605,0.9911,-0.3471,0.0015,-0.0236,0.9375,0.285,0.0328,-0.0976,0.953,0.0986,0.0287,0.1231,0.9871],[-0.0215,0.8865,-0.0195,0.1618,0.0807,-0.0108,0.9835,0.0962,0.0196,0.0089,0.9951,0.0963,0.0084,0.0076,0.9953,0.1633,-0.0121,-0.0142,0.9864,0.248,-0.0833,0.0509,0.9638,-0.0821,-0.3947,-0.1552,0.9019,-0.3585,-0.1493,-0.0079,0.9215,0.152,0.3631,0.0166,0.9191,-0.2048,0.1053,0.2295,0.9457,-0.2269,0.0868,0.0053,0.97,0.0359,-0.2244,0,0.9738,-0.3797,0.0203,0.0293,0.9244,0.3048,0.063,0.0367,0.9496,0.1174,-0.0189,-0.067,0.9906,-0.3595,0.0054,-0.0137,0.933,0.2871,0.0427,-0.0917,0.9525,0.1029,0.0277,0.1167,0.9874],[-0.0244,0.8842,-0.0242,0.1669,0.0606,-0.0177,0.9839,0.0973,0.0154,0.001,0.9951,0.092,0.0071,0.0047,0.9957,0.161,-0.0096,-0.0143,0.9868,0.2457,-0.0712,0.0442,0.9657,-0.0776,-0.3885,-0.1552,0.905,-0.3737,-0.1566,-0.0082,0.9142,0.1775,0.3311,0.0017,0.9268,-0.1927,0.1008,0.2293,0.9487,-0.2458,0.0958,0.0057,0.9646,0.0146,-0.2461,-0.0186,0.969,-0.3898,0.0226,0.0421,0.9197,0.3131,0.076,0.0433,0.9457,0.1158,-0.0196,-0.0743,0.9903,-0.3719,0.009,-0.0032,0.9282,0.2885,0.0556,-0.0825,0.9523,0.1078,0.0266,0.109,0.9878],[-0.0264,0.8816,-0.0288,0.1718,0.0364,-0.0252,0.9841,0.0981,0.0054,-0.009,0.9951,0.0877,0.0035,0.0013,0.9961,0.1589,-0.0057,-0.0147,0.9872,0.2425,-0.0529,0.0351,0.9681,-0.0759,-0.38,-0.1544,0.9088,-0.3902,-0.1644,-0.0085,0.9059,0.2049,0.2932,-0.0231,0.9336,-0.1792,0.0969,0.2297,0.9517,-0.2684,0.1065,0.0062,0.9574,-0.0104,-0.2686,-0.0466,0.9621,-0.399,0.0248,0.0568,0.9148,0.3228,0.0923,0.0512,0.9406,0.1131,-0.0204,-0.0828,0.9899,-0.3836,0.0132,0.0095,0.9233,0.2887,0.0717,-0.0733,0.9519,0.1135,0.0256,0.1015,0.988],[-0.0274,0.8787,-0.0331,0.1762,0.0077,-0.0343,0.9837,0.0985,-0.008,-0.0211,0.9949,0.0835,-0.0012,-0.0025,0.9965,0.1565,-0.001,-0.0136,0.9876,0.2391,-0.028,0.0226,0.9703,-0.0787,-0.3751,-0.1524,0.911,-0.4033,-0.1707,-0.0088,0.899,0.2307,0.2492,-0.0565,0.9389,-0.167,0.0912,0.2306,0.9543,-0.2923,0.1178,0.0066,0.949,-0.041,-0.2918,-0.0824,0.952,-0.4076,0.0271,0.0744,0.9097,0.3358,0.0966,0.0543,0.9354,0.1073,-0.0053,-0.0935,0.9898,-0.3951,0.0183,0.022,0.9182,0.2883,0.0793,-0.0605,0.9523,0.1208,0.0345,0.09,0.988],[-0.0276,0.8755,-0.0371,0.1799,-0.0225,-0.0442,0.9824,0.0983,-0.0254,-0.0333,0.9943,0.0794,-0.0075,-0.0062,0.9968,0.1539,0.0047,-0.0115,0.988,0.2351,0.0027,0.0082,0.9719,-0.0883,-0.3709,-0.1527,0.9118,-0.4119,-0.1748,-0.009,0.8943,0.2522,0.1958,-0.0966,0.9427,-0.154,0.0888,0.2284,0.9572,-0.3207,0.1313,0.0072,0.938,-0.0785,-0.316,-0.1267,0.937,-0.4148,0.0292,0.095,0.9044,0.3509,0.0973,0.0523,0.9299,0.0996,0.0154,-0.1036,0.9895,-0.4062,0.0214,0.0315,0.913,0.288,0.084,-0.0401,0.9531,0.129,0.0472,0.0741,0.9877],[-0.0275,0.8721,-0.0407,0.1833,-0.0535,-0.0548,0.9801,0.0974,-0.0436,-0.0455,0.9932,0.0756,-0.0142,-0.0099,0.997,0.1516,0.0111,-0.009,0.9883,0.2314,0.0376,-0.006,0.9721,-0.1037,-0.3705,-0.1524,0.9104,-0.4177,-0.1776,-0.0091,0.891,0.2564,0.1394,-0.139,0.9463,-0.1427,0.0888,0.2227,0.9603,-0.3548,0.1475,0.0078,0.9232,-0.1183,-0.3292,-0.1784,0.9197,0.4205,-0.0312,-0.1169,-0.8992,-0.3663,-0.098,-0.0501,-0.924,0.0912,0.0363,-0.1144,0.9886,0.4155,-0.0229,-0.0419,-0.9083,-0.286,-0.0883,0.0187,-0.954,0.1384,0.0615,0.0575,0.9868],[-0.0272,0.8685,-0.0443,0.1859,-0.0859,-0.0657,0.9766,0.0959,-0.0648,-0.0581,0.9916,0.072,-0.0222,-0.014,0.9971,0.1493,0.0182,-0.0064,0.9886,0.2284,0.0765,-0.0241,0.9703,-0.123,-0.3701,-0.1475,0.9089,-0.4231,-0.1802,-0.0092,0.888,0.2263,0.09,-0.1781,0.9534,-0.1436,0.0914,0.2174,0.9611,-0.3873,0.1631,0.0085,0.9074,-0.1512,-0.3092,-0.2319,0.9098,0.4245,-0.0335,-0.1397,-0.894,-0.3821,-0.0988,-0.0477,-0.9176,0.0824,0.0574,-0.126,0.9869,0.4229,-0.0243,-0.0532,-0.9043,-0.2827,-0.092,-0.0029,-0.9548,0.1491,0.0772,0.0407,0.985],[-0.0273,0.8646,-0.0477,0.1879,-0.1166,-0.0758,0.9723,0.0942,-0.0856,-0.07,0.9894,-0.0689,0.0299,0.0178,-0.997,0.1475,0.0254,-0.0033,0.9887,-0.2248,-0.1157,0.042,-0.9666,0.1516,0.3723,0.1441,-0.9042,-0.4197,-0.1786,-0.0091,0.8899,-0.1616,-0.0383,0.2143,-0.9625,0.1545,-0.0877,-0.2144,-0.9604,-0.4209,0.1791,0.0091,0.8892,-0.179,-0.2517,-0.2823,0.9083,0.4267,-0.0351,-0.1615,-0.8891,-0.3973,-0.0995,-0.0455,-0.9111,0.074,0.0775,-0.1379,0.9846,0.4288,-0.0267,-0.0651,-0.9007,-0.2799,-0.0937,-0.0213,-0.9552,0.1593,0.0931,0.0255,0.9825],[-0.0281,0.8608,-0.0511,0.1893,-0.1455,-0.0853,0.9673,-0.092,0.1058,0.0809,-0.9868,0.0656,-0.0376,-0.0216,0.9969,0.1463,0.0323,-0.0007,0.9887,-0.2202,-0.1528,0.0593,-0.9616,0.1926,0.3748,0.1476,-0.8948,0.4074,0.1727,0.0089,-0.8967,0.0919,-0.0341,-0.2548,0.962,0.1686,-0.0823,-0.2109,-0.9593,-0.4522,0.1941,0.0097,0.8705,-0.223,-0.1847,-0.3313,0.898,0.4273,-0.0369,-0.1825,-0.8847,-0.411,-0.1002,-0.0436,-0.9051,0.0666,0.0956,-0.1499,0.9818,0.433,-0.0302,-0.0785,-0.8975,-0.2773,-0.094,-0.0352,-0.9555,0.1689,0.1085,0.0127,0.9796],[-0.0277,0.8573,-0.0518,0.1876,-0.1733,-0.0951,0.9622,-0.088,0.1293,0.0908,-0.9835,0.0643,-0.0462,-0.0246,0.9966,0.1479,0.0391,0.0023,0.9882,-0.2161,-0.1899,0.0771,-0.9546,0.2433,0.3909,0.1447,-0.8758,0.383,0.161,0.0084,-0.9096,0.0309,-0.1216,-0.2998,0.9457,0.1842,-0.0766,-0.2116,-0.9568,-0.4706,0.203,0.0101,0.8586,-0.2977,-0.131,-0.3834,0.8644,0.4231,-0.0388,-0.202,-0.8824,-0.4249,-0.101,-0.0417,-0.8986,0.0572,0.1126,-0.1615,0.9788,0.4328,-0.0348,-0.092,-0.8961,0.2762,0.0937,0.0458,0.9554,-0.1754,-0.124,-0.002,-0.9766],[-0.0261,0.8542,-0.05,0.1828,-0.1987,-0.1049,0.9571,-0.083,0.1535,0.0988,-0.9797,0.065,-0.0548,-0.0264,0.996,0.1501,0.0455,0.0052,0.9876,0.214,0.2249,-0.0922,0.9461,0.299,0.4132,0.1377,-0.8491,0.3527,0.1466,0.0078,-0.9241,-0.0129,-0.203,-0.3431,0.917,0.2064,-0.0666,-0.2194,-0.9512,-0.48,0.2075,0.0103,0.8523,-0.3728,-0.0758,-0.4316,0.8179,0.4146,-0.0409,-0.2191,-0.8823,-0.4383,-0.1015,-0.0398,-0.8922,0.0462,0.1275,-0.1719,0.9757,0.4286,-0.0402,-0.1051,-0.8964,0.2772,0.0929,0.0527,0.9549,-0.1785,-0.1388,0.0058,-0.9741],[-0.0246,0.8549,-0.0485,0.1772,-0.2221,-0.1141,0.952,-0.0788,0.1752,0.1059,-0.9756,0.0662,-0.0624,-0.0281,0.9955,0.1526,0.0515,0.008,0.9869,0.212,0.2575,-0.1049,0.9369,0.3533,0.4355,0.1275,-0.8181,0.3167,0.1294,0.0071,-0.9396,-0.0594,-0.246,-0.3575,0.899,0.2456,-0.0628,-0.2176,-0.9425,-0.4825,0.2087,0.0103,0.8506,-0.4047,-0.0141,-0.4599,0.7902,0.4012,-0.0436,-0.2336,-0.8846,0.4425,0.1022,0.0375,0.8901,-0.04,-0.142,0.1801,-0.9725,0.4173,-0.0455,-0.1175,-0.9,0.2663,0.0922,0.0566,0.9578,-0.1866,-0.1537,0.0109,-0.9703],[-0.023,0.8558,-0.0473,-0.1716,0.2447,0.1231,-0.9463,0.0733,-0.1958,-0.1124,0.9714,0.0668,-0.0698,-0.0304,0.9949,0.1576,0.0576,0.0088,0.9858,0.2093,0.2879,-0.1168,0.9272,0.4048,0.4699,0.0933,-0.7789,0.28,0.112,0.0064,-0.9534,-0.1089,-0.2367,-0.3387,0.9041,0.2906,-0.063,-0.2079,-0.9319,-0.4793,0.2072,0.0103,0.8528,-0.4073,0.0289,-0.4647,0.7857,-0.3873,0.0468,0.2468,0.8871,0.4456,0.1021,0.0354,0.8887,-0.0343,-0.156,0.1876,-0.9692,-0.4051,0.0515,0.1314,0.9033,0.255,0.0907,0.0558,0.9611,-0.1944,-0.1696,0.0136,-0.9661],[-0.0209,0.8569,-0.0463,-0.1659,0.2641,0.1303,-0.9411,0.0689,-0.2143,-0.1178,0.9672,0.0675,-0.0766,-0.0326,0.9942,0.1614,0.0632,0.008,0.9848,0.2077,0.3135,-0.1266,0.9179,0.4333,0.5057,0.0418,-0.7448,0.2741,0.1092,0.0063,-0.9555,-0.1618,-0.2159,-0.307,0.9127,0.3225,-0.0625,-0.2045,-0.9221,-0.4841,0.2095,0.0103,0.8495,-0.4193,0.0824,-0.4658,0.7749,-0.3743,0.0498,0.2565,0.8897,0.4477,0.1019,0.0333,0.8877,-0.0295,-0.168,0.193,-0.9663,-0.3932,0.0571,0.1441,0.9063,0.245,0.089,0.0507,0.9641,-0.2007,-0.185,0.0136,-0.9619],[-0.0176,0.8576,-0.0459,-0.1608,0.2786,0.1353,-0.9371,0.0655,-0.2273,-0.1225,0.9639,0.0682,-0.081,-0.0345,0.9938,0.1662,0.0668,0.0093,0.9838,0.2063,0.3332,-0.1358,0.9099,0.4491,0.53,0.0011,-0.7194,0.2854,0.1146,0.0065,-0.9515,-0.2088,-0.2057,-0.2714,0.9167,0.3385,-0.0634,-0.1968,-0.918,-0.5014,0.2178,0.0107,0.8373,-0.4331,0.1439,-0.4692,0.7561,-0.3646,0.0525,0.2623,0.8919,0.4498,0.1019,0.0312,0.8868,-0.0254,-0.1765,0.1956,-0.9643,-0.3839,0.0611,0.1507,0.9089,0.2367,0.0873,0.0495,0.9664,-0.2061,-0.1965,0.0138,-0.9585],[-0.0125,0.858,-0.0458,-0.1567,0.2883,0.1381,-0.9345,0.0641,-0.2369,-0.1257,0.9612,0.069,-0.0845,-0.036,0.9934,0.1706,0.0692,0.0094,0.9829,0.2046,0.3462,-0.1427,0.9044,0.4597,0.5306,-0.0135,-0.712,0.3172,0.1297,0.0071,-0.9394,-0.2019,-0.2116,-0.2575,0.921,0.3474,-0.061,-0.1931,-0.9156,0.515,-0.2243,-0.0109,-0.8273,0.4553,-0.1815,0.4701,-0.734,-0.3589,0.0547,0.2642,0.8935,0.4519,0.1024,0.0295,0.8857,-0.0223,-0.1826,0.1954,-0.9633,-0.3773,0.0638,0.1529,0.9112,0.2299,0.0861,0.0489,0.9682,-0.2105,-0.205,0.0121,-0.9558],[-0.0055,0.8581,-0.0463,-0.154,0.2914,0.1385,-0.9339,0.0653,-0.2421,-0.1268,0.9597,0.0699,-0.0864,-0.0368,0.9931,0.1741,0.0699,0.01,0.9822,0.2028,0.3515,-0.1481,0.9019,-0.4674,-0.5244,0.0125,0.7117,-0.3475,-0.1441,-0.0077,0.9265,-0.1587,-0.2207,-0.2595,0.9267,0.3547,-0.0539,-0.1923,-0.9134,0.5207,-0.2271,-0.0111,-0.8229,0.476,-0.1883,0.4708,-0.7186,-0.3585,0.0553,0.2617,0.8944,0.4539,0.1033,0.0284,0.8846,-0.0207,-0.1859,0.1923,-0.9634,-0.3741,0.0636,0.1493,0.9131,0.2241,0.0854,0.0497,0.9695,-0.2141,-0.2098,0.0087,-0.954],[0.0037,0.8577,-0.0474,-0.1532,0.286,0.1359,-0.9361,0.0694,-0.2446,-0.1253,0.959,0.0712,-0.0877,-0.0366,0.9929,0.1772,0.069,0.0113,0.9817,0.2026,0.3506,-0.1516,0.9017,-0.4759,-0.5211,0.0052,0.7085,-0.3478,-0.1442,-0.0077,0.9264,-0.1137,-0.2236,-0.259,0.9327,0.3592,-0.0416,-0.203,-0.91,0.526,-0.2297,-0.0112,-0.8188,0.4791,-0.1842,0.4578,-0.7259,-0.3646,0.0534,0.2537,0.8944,0.4559,0.1045,0.0278,0.8835,-0.0206,-0.1857,0.1852,-0.9648,-0.3754,0.0602,0.139,0.9144,0.2206,0.0854,0.0515,0.9703,-0.216,-0.21,0.003,-0.9535],[0.0157,0.8567,-0.0492,-0.155,0.2687,0.1294,-0.9418,0.0761,-0.2459,-0.1194,0.9589,0.0724,-0.0891,-0.0344,0.9928,0.1798,0.0664,0.0136,0.9814,0.2022,0.3435,-0.1557,0.9038,-0.4828,-0.523,0.0018,0.7024,-0.3124,-0.1274,-0.007,0.9413,-0.1364,-0.2272,-0.2718,0.9252,0.3634,-0.0324,-0.2224,-0.9041,0.5204,-0.227,-0.011,-0.8231,0.4674,-0.1663,0.4402,-0.7484,-0.3786,0.0486,0.2383,0.893,0.4574,0.1058,0.0272,0.8825,-0.0221,-0.1798,0.1721,-0.9683,-0.3825,0.0549,0.1209,0.9144,0.2213,0.087,0.0517,0.9699,-0.214,-0.201,-0.0077,-0.9559],[0.0285,0.8555,-0.0519,0.1591,-0.235,-0.1195,0.9514,-0.0864,0.2456,0.1077,-0.9595,0.0734,-0.0906,-0.0293,0.9927,0.181,0.0617,0.0169,0.9814,0.2028,0.3276,-0.1578,0.9092,0.4642,0.5172,-0.0032,-0.7191,0.3043,0.1235,0.0069,-0.9445,-0.1305,-0.2163,-0.2921,0.9224,0.3541,-0.0256,-0.2513,-0.9004,-0.5108,0.2223,0.0109,0.8304,-0.4486,0.134,-0.4277,0.7732,0.3992,-0.0411,-0.215,-0.8903,0.4565,0.1066,0.0265,0.8829,-0.0265,-0.1637,0.1513,-0.9745,0.394,-0.0497,-0.0967,-0.9127,0.2284,0.0903,0.0456,0.9683,-0.2047,-0.1779,-0.0262,-0.9622],[0.0417,0.8555,-0.0544,0.164,-0.1788,-0.1041,0.9645,-0.1023,0.2407,0.0879,-0.9612,0.0745,-0.0912,-0.021,0.9928,0.1808,0.0536,0.0191,0.9819,0.2035,0.2941,-0.1562,0.9207,0.4149,0.4966,0.0077,-0.7623,0.3358,0.1385,0.0075,-0.9317,-0.1089,-0.2149,-0.318,0.917,0.3169,-0.0162,-0.2851,-0.9044,-0.5101,0.222,0.0109,0.8309,-0.4413,0.1111,-0.4191,0.7857,0.4214,-0.0267,-0.1772,-0.889,-0.4483,-0.1061,-0.0273,-0.8871,0.0357,0.138,-0.1232,0.9821,0.4039,-0.0405,-0.0674,-0.9114,0.2414,0.0935,0.0226,0.9657,-0.186,-0.1444,-0.0563,-0.9703],[0.0556,0.8583,-0.0568,0.1699,-0.0979,-0.0804,0.9773,-0.1151,0.2313,0.0573,-0.9643,0.0718,-0.0912,-0.0092,0.9932,0.1791,0.0418,0.0186,0.9828,-0.2046,-0.2384,0.1493,-0.9375,0.3616,0.4366,0.0872,-0.8191,0.3605,0.1503,0.008,-0.9205,-0.0542,-0.2883,-0.3711,0.8811,0.2475,-0.0059,-0.3073,-0.9188,-0.5106,0.2222,0.0109,0.8305,-0.478,0.0806,-0.4135,0.7707,0.4398,-0.0092,-0.119,-0.8901,-0.427,-0.1043,-0.0313,-0.8976,0.0528,0.0986,-0.0868,0.9899,0.405,-0.0267,-0.0311,-0.9134,-0.2514,-0.0926,0.0223,-0.9632,0.1624,0.1045,0.1013,0.9759],[0.068,0.8659,-0.0597,0.1749,-0.0015,-0.0488,0.9834,0.1211,-0.2151,-0.0215,0.9688,-0.067,0.0883,-0.0019,-0.9938,0.1786,0.0267,0.0167,0.9834,-0.2088,-0.1642,0.1285,-0.9555,0.271,0.3878,0.1416,-0.8696,-0.4046,-0.1713,-0.0088,0.8983,-0.0401,0.3395,0.3526,-0.8711,0.1869,0.0124,-0.3059,-0.9335,-0.4817,0.2083,0.0103,0.8512,-0.5237,-0.0246,-0.3519,0.7754,-0.4419,-0.0067,0.0444,0.8959,0.3854,0.1013,0.0385,0.9164,0.0804,0.0471,-0.0466,0.9946,-0.3967,0.0075,-0.0115,0.9178,0.2623,0.0782,-0.0726,0.9591,0.1394,0.0604,0.1115,0.9821],[0.0769,0.8769,-0.0634,0.1758,0.0956,-0.0131,0.9797,0.1154,-0.1854,0.0136,0.9758,0.0595,-0.0791,0.0107,0.995,0.1801,0.0097,0.0131,0.9835,0.2145,0.0758,-0.0922,0.9694,-0.172,-0.3666,-0.1582,0.9006,-0.43,-0.1835,-0.0093,0.8839,0.1292,-0.3057,-0.2206,0.9172,-0.1691,0.0097,0.2636,0.9496,-0.3937,0.1661,0.0086,0.9041,-0.5176,-0.1702,-0.2187,0.8095,-0.4205,-0.0081,-0.026,0.9069,0.327,0.0846,0.0232,0.9409,0.1145,-0.0023,0.0016,0.9934,-0.3794,-0.0145,-0.073,0.9222,0.2718,0.0372,-0.0896,0.9574,0.1274,0.0267,0.0834,0.988],[0.082,0.8875,-0.065,0.1684,0.1841,0.0227,0.9681,0.1043,-0.1426,0.045,0.9832,0.0538,-0.065,0.0165,0.9963,0.1861,-0.0083,0.0127,0.9824,0.2243,-0.0135,-0.052,0.973,-0.1174,-0.3205,-0.1909,0.9204,-0.4025,-0.1703,-0.0088,0.8994,0.2238,-0.1572,-0.0885,0.9578,-0.2335,0.0932,0.2444,0.9365,-0.2041,0.076,0.0049,0.976,-0.4606,-0.35,-0.1081,0.8085,-0.3775,-0.0045,-0.0848,0.9221,0.2682,0.0164,-0.018,0.9631,0.1362,-0.0007,0.0412,0.9898,-0.3517,-0.0355,-0.1419,0.9246,0.2854,-0.0213,-0.0876,0.9542,0.1315,0.023,0.0602,0.9892],[0.0823,0.8932,-0.0663,0.1562,0.251,0.0497,0.954,0.0916,-0.093,0.073,0.9888,0.0505,-0.0504,0.0193,0.9973,0.1967,-0.0227,0.0085,0.9802,0.2303,-0.0933,-0.0112,0.9686,-0.1275,-0.2868,-0.2059,0.9269,-0.3438,-0.1423,-0.0076,0.9282,0.1556,0.2741,0.0283,0.9486,-0.3408,0.242,0.2346,0.8777,0.0177,-0.0281,0.0005,0.9994,-0.1582,-0.1612,-0.1975,0.9539,-0.3372,-0.0025,-0.1157,0.9343,0.2279,-0.021,-0.0522,0.972,0.1588,-0.0201,0.054,0.9856,-0.3223,-0.0396,-0.1977,0.9249,0.3079,-0.063,-0.0733,0.9465,0.1399,0.0174,0.0499,0.9888],[0.0799,0.8923,-0.0656,0.1408,0.3106,0.0703,0.9374,0.0753,-0.0252,0.1017,0.9916,0.0485,-0.0287,0.0226,0.9982,0.2033,-0.0353,0.0016,0.9785,0.2278,-0.1708,0.0261,0.9583,-0.1501,-0.284,-0.2079,0.9239,-0.3323,-0.1368,-0.0074,0.9332,0.0332,0.5998,0.2013,0.7737,-0.3063,0.383,0.1544,0.8577,-0.0782,0.0168,0.0024,0.9968,0.1345,-0.019,-0.0344,0.9901,-0.3103,-0.0063,-0.1356,0.9409,0.221,-0.0335,-0.0726,0.972,0.167,-0.0548,0.0558,0.9829,-0.2904,-0.0328,-0.2395,0.9259,0.3401,-0.0898,-0.0596,0.9342,0.1389,0.0013,0.0467,0.9892],[0.0783,0.8882,-0.0639,0.1227,0.3806,0.0939,0.9117,0.054,0.0736,0.1324,0.987,0.0498,0.0059,0.029,0.9983,0.2017,-0.0499,0.0015,0.9782,0.2181,-0.2442,0.0601,0.943,-0.178,-0.3554,-0.197,0.8962,-0.3505,-0.1455,-0.0078,0.9251,0.0913,-0.6919,-0.2851,-0.657,-0.2756,0.3241,0.0792,0.9015,-0.2794,0.1117,0.0064,0.9536,0.1899,0.0407,0.1272,0.9727,-0.2834,-0.0149,-0.162,0.9451,0.2293,-0.025,-0.0787,0.9698,0.17,-0.1157,0.0591,0.9768,-0.2465,-0.0296,-0.2714,0.9299,0.3741,-0.0936,-0.0558,0.921,0.1284,-0.036,0.0611,0.9892],[0.0798,0.884,-0.0608,0.1008,0.4548,0.1197,0.8767,0.032,0.165,0.1542,0.9736,0.0529,0.0371,0.037,0.9972,0.1995,-0.0644,0.0069,0.9778,0.2114,-0.3061,0.0848,0.9243,-0.2332,-0.4335,-0.1852,0.8505,-0.3588,-0.1495,-0.0079,0.9213,0.1561,-0.6795,-0.2642,-0.6664,-0.3292,0.223,0.0486,0.9163,-0.3834,0.1612,0.0084,0.9093,0.2267,0.0787,0.1784,0.9542,-0.2512,-0.0354,-0.1915,0.9482,0.2422,-0.0185,-0.0773,0.967,0.1711,-0.1665,0.0593,0.9693,-0.1873,-0.0351,-0.2969,0.9357,0.4017,-0.0958,-0.0539,0.9091,0.1182,-0.0669,0.0769,0.9878],[0.0853,0.8795,-0.0568,0.0823,0.5258,0.142,0.8346,0.0098,0.2317,0.1661,0.9584,0.0537,0.0589,0.0439,0.9959,0.1918,-0.0743,0.0074,0.9786,0.2018,-0.3503,0.0976,0.9094,-0.3065,-0.4802,-0.1736,0.8033,-0.3557,-0.148,-0.0079,0.9228,0.1767,-0.6521,-0.2109,-0.7064,-0.4227,0.1784,0.0251,0.8882,-0.4247,0.1809,0.0092,0.887,0.2762,0.1344,0.2224,0.9253,-0.2214,-0.0579,-0.219,0.9485,0.2594,-0.0059,-0.0693,0.9633,0.1696,-0.2167,0.061,0.9595,-0.1266,-0.0506,-0.3144,0.9394,0.4233,-0.0962,-0.0527,0.8993,0.115,-0.0817,0.0869,0.9862],[0.0943,0.8768,-0.0539,0.0686,0.5835,0.1589,0.7934,-0.0062,0.284,0.1706,0.9435,0.0538,0.0762,0.0494,0.9944,0.1815,-0.0802,0.0094,0.9801,0.1772,-0.3717,0.0944,0.9064,-0.384,-0.5012,-0.1505,0.7608,-0.3432,-0.142,-0.0076,0.9284,0.1947,-0.6319,-0.1525,-0.7345,-0.4773,0.2268,-0.1181,0.8407,-0.4365,0.1866,0.0094,0.8801,0.2112,0.0893,0.1984,0.9529,-0.1946,-0.0795,-0.2404,0.9476,0.2719,0.0132,-0.0586,0.9604,0.1681,-0.2571,0.063,0.9496,-0.0706,-0.0643,-0.3246,0.941,0.4363,-0.0938,-0.052,0.8934,0.1225,-0.0749,0.0879,0.9857],[0.1047,0.8769,-0.0508,0.0577,0.63,0.1644,0.7568,-0.0224,0.3245,0.1715,0.9299,0.0507,0.0899,0.0543,0.9932,0.1742,-0.0834,0.0129,0.9811,0.1543,-0.3814,0.1015,0.9058,-0.4446,-0.5032,-0.1154,0.732,-0.3316,-0.1365,-0.0074,0.9335,-0.23,0.6004,0.1086,0.7582,-0.4693,0.2748,-0.3002,0.7837,-0.4558,0.1959,0.0098,0.8682,0.1193,-0.0404,0.1053,0.9864,-0.1747,-0.1027,-0.2503,0.9467,0.2791,0.0141,-0.0522,0.9588,0.1667,-0.2626,0.0586,0.9486,-0.0195,-0.0687,-0.3197,0.9448,0.4394,-0.0882,-0.0501,0.8925,0.1376,-0.0509,0.0823,0.9858],[0.1155,0.8787,-0.0466,0.0466,0.6704,0.1611,0.7228,-0.0412,0.3542,0.1699,0.9187,0.0443,0.0999,0.0585,0.9923,0.1715,-0.0867,0.0174,0.9812,0.1461,-0.3903,0.1052,0.9029,-0.4805,-0.4985,-0.0788,0.7172,-0.3308,-0.1361,-0.0074,0.9338,-0.2805,0.5492,0.1018,0.7806,-0.4638,0.2754,-0.3988,0.7416,-0.4908,0.2127,0.0105,0.8449,0.0796,-0.1291,0.0126,0.9884,-0.1593,-0.124,-0.2493,0.9471,0.2858,0.021,-0.0438,0.9571,0.1626,-0.2657,0.054,0.9487,0.0304,-0.0656,-0.3005,0.951,0.432,-0.0813,-0.0484,0.8969,0.1542,-0.0105,0.0741,0.9852],[0.1265,0.8807,-0.0425,0.0361,0.7037,0.1539,0.6927,-0.0572,0.3739,0.168,0.9103,0.0376,0.1057,0.0613,0.9918,0.1707,-0.0884,0.0172,0.9812,0.1384,-0.398,0.0986,0.9015,-0.5019,-0.4862,-0.0462,0.7138,-0.3397,-0.1404,-0.0076,0.9299,-0.3402,0.4845,0.1262,0.796,-0.4897,0.2777,-0.4283,0.7069,-0.4978,0.2161,0.0106,0.8399,0.0172,-0.16,-0.0374,0.9863,-0.1472,-0.1375,-0.2423,0.9491,0.2929,0.0294,-0.0349,0.9551,0.1559,-0.2669,0.0513,0.9496,0.0744,-0.0604,-0.2693,0.9583,0.4154,-0.0559,-0.0516,0.9064,0.1699,0.0264,0.0724,0.9824],[0.1355,0.8827,-0.039,0.0284,0.7278,0.1453,0.6696,-0.0695,0.3908,0.164,0.9031,0.0305,0.1104,0.0626,0.9914,0.1702,-0.0896,0.0164,0.9812,0.1326,-0.4045,0.0927,0.9001,-0.5218,-0.4739,-0.022,0.709,-0.3371,-0.1391,-0.0075,0.9311,-0.4106,0.4074,0.1571,0.8005,-0.5257,0.293,-0.4181,0.6804,-0.4965,0.2155,0.0106,0.8408,-0.0111,-0.1306,-0.075,0.9885,-0.1397,-0.1432,-0.2321,0.9519,0.2974,0.0407,-0.027,0.9535,0.1488,-0.2669,0.0505,0.9508,0.1042,-0.0548,-0.2316,0.9657,0.3981,0.0065,-0.0561,0.9156,0.1857,0.0308,0.0856,0.9784],[0.1432,0.8844,-0.0361,0.0199,0.7453,0.1369,0.6523,-0.0787,0.4029,0.1606,0.8976,0.0243,0.1125,0.0639,0.9913,0.1746,-0.0907,0.0185,0.9803,0.1336,-0.4073,0.0878,0.8992,-0.5389,-0.4314,-0.0177,0.7233,-0.3504,-0.1455,-0.0078,0.9252,-0.4556,0.3188,0.1662,0.8144,-0.5658,0.3127,-0.3847,0.6588,-0.4895,0.2121,0.0105,0.8457,-0.0367,-0.0791,-0.0889,0.9922,-0.1335,-0.1446,-0.2205,0.9553,0.3024,0.0533,-0.018,0.9515,0.1394,-0.2667,0.051,0.9523,0.1242,-0.0432,-0.203,0.9703,0.3862,0.0575,-0.048,0.9194,0.2069,0.0353,0.0978,0.9728],[0.1499,0.8852,-0.0338,0.0097,0.7597,0.1292,0.6373,-0.0849,0.4099,0.1599,0.894,0.0202,0.1126,0.0636,0.9914,0.1742,-0.0914,0.0191,0.9803,0.1368,-0.4093,0.0847,0.8981,-0.5564,-0.3986,0.0035,0.7291,-0.3554,-0.1478,-0.0079,0.9229,-0.4961,0.2466,0.1854,0.8116,-0.5953,0.3388,-0.3593,0.6338,-0.4796,0.2073,0.0103,0.8526,-0.0655,-0.0357,-0.1036,0.9918,-0.1275,-0.1436,-0.2089,0.9589,0.3095,0.0621,-0.0091,0.9488,0.127,-0.2662,0.0542,0.954,0.1355,-0.0333,-0.1887,0.9721,0.3791,0.0766,-0.0229,0.9219,0.2368,0.0556,0.0967,0.9651],[0.1552,0.886,-0.0324,0.0004,0.7703,0.1235,0.6256,-0.0889,0.4168,0.1613,0.8901,0.0172,0.1119,0.0648,0.9914,0.1757,-0.0915,0.0184,0.98,0.1398,-0.4106,0.0807,0.8974,-0.5718,-0.3834,0.0449,0.7239,-0.3388,-0.1399,-0.0075,0.9304,-0.5461,0.1985,0.2203,0.7835,-0.6176,0.3621,-0.3331,0.6136,-0.4747,0.205,0.0102,0.8559,-0.0843,0.005,-0.1041,0.991,-0.1216,-0.1426,-0.199,0.9619,0.3147,0.0689,-0.0021,0.9467,0.1143,-0.2651,0.0597,0.9556,0.1412,-0.0286,-0.1846,0.9722,0.3724,0.0884,0.0032,0.9239,0.2699,0.0759,0.0987,0.9548],[0.1594,0.8867,-0.0318,-0.0101,0.7776,0.1175,0.6176,-0.0943,0.4258,0.1655,0.8845,0.014,0.1129,0.0658,0.9913,0.1748,-0.0911,0.0168,0.9802,0.1439,-0.41,0.0781,0.8973,-0.5724,-0.3837,0.0956,0.7184,-0.326,-0.1338,-0.0073,0.9358,-0.5921,0.167,0.2729,0.7396,-0.6348,0.3779,-0.2931,0.6069,-0.4772,0.2062,0.0102,0.8542,-0.0864,0.0525,-0.0874,0.991,-0.1159,-0.1432,-0.1911,0.9641,0.3197,0.0749,0.0092,0.9445,0.1,-0.2645,0.0635,0.9571,0.1461,-0.0301,-0.1833,0.9717,0.3617,0.0979,0.0258,0.9268,0.3006,0.0945,0.0998,0.9438],[0.1623,0.8862,-0.0309,-0.0195,0.7817,0.1122,0.6132,-0.098,0.4349,0.17,0.8788,0.0117,0.1139,0.0665,0.9912,0.1745,-0.0907,0.0159,0.9803,0.1451,-0.409,0.073,0.8979,-0.5644,-0.3812,0.1394,0.7188,-0.329,-0.1353,-0.0073,0.9346,-0.6204,0.1388,0.326,0.6997,-0.6474,0.392,-0.2515,0.6033,-0.4805,0.2077,0.0103,0.852,-0.0826,0.0961,-0.0661,0.9897,-0.113,-0.142,-0.1847,0.9659,0.3274,0.0779,0.0201,0.9415,0.0849,-0.2643,0.067,0.9584,0.1496,-0.0319,-0.1843,0.9709,0.3529,0.1051,0.0444,0.9287,0.3221,0.1119,0.0984,0.9349],[0.1641,0.8846,-0.0299,-0.0272,0.7835,0.1081,0.6113,-0.1001,0.4429,0.174,0.8738,0.0098,0.1144,0.0665,0.9912,0.174,-0.0904,0.0156,0.9805,0.1452,-0.4075,0.0683,0.899,-0.5476,-0.3661,0.1654,0.734,-0.3652,-0.1525,-0.008,0.9183,-0.6099,0.1372,0.3557,0.6948,-0.6546,0.4059,-0.216,0.6,-0.4796,0.2073,0.0103,0.8526,-0.0818,0.1311,-0.05,0.9867,-0.1124,-0.1401,-0.1796,0.9672,0.3366,0.0793,0.0288,0.9379,0.0712,-0.2644,0.0699,0.9592,0.1524,-0.0333,-0.1834,0.9706,0.3475,0.1053,0.0458,0.9306,0.3325,0.1378,0.0984,0.9278],[0.1649,0.8827,-0.0288,-0.0331,0.783,0.1046,0.6123,-0.1016,0.451,0.1774,0.8688,0.008,0.1149,0.0664,0.9911,0.1738,-0.0901,0.0153,0.9805,0.1456,-0.4063,0.0646,0.8998,-0.5347,-0.3524,0.1791,0.7469,-0.391,-0.1648,-0.0085,0.9055,-0.6009,0.1314,0.3728,0.6947,-0.6561,0.4164,-0.1926,0.5991,-0.4808,0.2079,0.0103,0.8518,-0.0833,0.1526,-0.0419,0.9839,-0.1143,-0.1395,-0.1742,0.9681,0.3454,0.0824,0.0331,0.9343,0.0609,-0.2646,0.0719,0.9597,0.153,-0.0315,-0.1789,0.9714,0.3449,0.1054,0.0466,0.9315,0.3366,0.1544,0.0945,0.9241],[0.1654,0.8814,-0.0277,-0.0375,0.7838,0.1017,0.6115,-0.1034,0.4547,0.1791,0.8663,0.0067,0.1151,0.066,0.9911,0.1733,-0.0895,0.013,0.9807,0.1468,-0.4065,0.0619,0.8996,-0.5241,-0.3416,0.188,0.7571,-0.4098,-0.1738,-0.0089,0.8954,-0.5929,0.1259,0.3837,0.6968,-0.653,0.4244,-0.1789,0.6013,-0.4853,0.21,0.0104,0.8487,-0.0846,0.164,-0.041,0.982,-0.1162,-0.1405,-0.1682,0.9687,0.3523,0.0833,0.0324,0.9316,0.0547,-0.2647,0.0743,0.9599,0.1547,-0.0319,-0.1743,0.9719,0.3425,0.1055,0.0472,0.9324,0.3364,0.1642,0.0905,0.9229],[0.1654,0.8808,-0.0267,-0.0397,0.7851,0.0988,0.6102,-0.1047,0.4544,0.1784,0.8664,0.0053,0.1152,0.0657,0.9912,0.1729,-0.0885,0.0121,0.9809,0.1457,-0.4028,0.0597,0.9016,-0.5109,-0.3323,0.1978,0.7677,-0.4288,-0.1829,-0.0093,0.8846,-0.5833,0.1218,0.3951,0.6991,-0.6491,0.4307,-0.1672,0.6043,-0.4908,0.2127,0.0105,0.8449,-0.0851,0.17,-0.0409,0.9809,-0.1185,-0.1407,-0.1631,0.9693,0.3563,0.0816,0.0304,0.9303,0.0522,-0.2646,0.0762,0.9599,0.1556,-0.0333,-0.1703,0.9725,0.3405,0.1055,0.0476,0.9331,0.3336,0.167,0.0884,0.9236],[0.165,0.8811,-0.0255,-0.0408,0.7848,0.0962,0.6109,-0.1056,0.4552,0.1774,0.8661,0.0042,0.1157,0.0653,0.9911,0.1722,-0.0876,0.0108,0.9811,0.1443,-0.4001,0.0578,0.9032,-0.5,-0.3267,0.2032,0.7759,-0.4427,-0.1896,-0.0096,0.8763,-0.5741,0.1185,0.4038,0.7023,-0.6426,0.4348,-0.1611,0.6099,-0.4981,0.2162,0.0106,0.8397,-0.085,0.1707,-0.0427,0.9807,-0.12,-0.1402,-0.1594,0.9698,0.3568,0.0809,0.0299,0.9302,0.0516,-0.2646,0.0766,0.9599,0.1549,-0.0373,-0.1695,0.9726,0.3387,0.1055,0.0479,0.9337,0.331,0.1684,0.0856,0.9245],[0.1644,0.882,-0.0243,-0.0418,0.7834,0.0936,0.613,-0.1059,0.4551,0.177,0.8662,0.0037,0.1159,0.0648,0.9911,0.1715,-0.0866,0.0098,0.9813,0.1409,-0.3971,0.0545,0.9052,-0.4908,-0.3238,0.2069,0.782,-0.4525,-0.1943,-0.0097,0.8703,-0.5656,0.116,0.4112,0.7054,-0.636,0.4375,-0.1552,0.6164,-0.5045,0.2193,0.0107,0.8351,-0.0855,0.1705,-0.0435,0.9807,-0.1209,-0.1397,-0.1558,0.9704,0.3558,0.0811,0.0301,0.9306,0.0511,-0.2647,0.0763,0.9599,0.1536,-0.0415,-0.1694,0.9726,0.3368,0.1055,0.0482,0.9344,0.3288,0.1683,0.0833,0.9255],[0.1636,0.8831,-0.0229,-0.0427,0.7815,0.0906,0.6159,-0.1059,0.4543,0.1767,0.8667,0.0034,0.1156,0.0643,0.9912,0.1701,-0.0857,0.0092,0.9817,0.1384,-0.3933,0.0517,0.9074,-0.485,-0.3233,0.2076,0.7856,-0.4571,-0.1965,-0.0098,0.8674,-0.5598,0.1137,0.414,0.7087,-0.6292,0.4389,-0.1527,0.623,-0.5097,0.2218,0.0108,0.8312,-0.0863,0.1686,-0.0468,0.9808,-0.122,-0.1393,-0.1521,0.9709,0.3544,0.0817,0.0307,0.931,0.0497,-0.2648,0.0759,0.96,0.1519,-0.0443,-0.1688,0.9729,0.3347,0.1055,0.0484,0.9351,0.3268,0.1677,0.0823,0.9264],[0.1628,0.8845,-0.0213,-0.0428,0.779,0.0876,0.6194,-0.1052,0.4532,0.1758,0.8676,0.0033,0.1152,0.0633,0.9913,0.1679,-0.0851,0.0092,0.9821,0.1324,-0.3902,0.0463,0.91,-0.4818,-0.3243,0.2057,0.7877,-0.4575,-0.1967,-0.0098,0.8671,-0.5575,0.1123,0.4114,0.7123,-0.6215,0.4403,-0.1546,0.6293,-0.514,0.2239,0.0109,0.828,-0.0864,0.1656,-0.0552,0.9809,-0.1231,-0.1381,-0.1487,0.9714,0.3519,0.0816,0.0316,0.9319,0.0481,-0.265,0.0751,0.9601,0.1496,-0.0452,-0.1683,0.9733,0.3319,0.1054,0.0488,0.9361,0.3257,0.1673,0.0821,0.9269],[0.1618,0.8861,-0.0195,-0.0427,0.7758,0.0845,0.6238,-0.1046,0.4514,0.1746,0.8688,0.0031,0.1144,0.0625,0.9915,0.168,-0.0839,0.0091,0.9822,0.1276,-0.3851,0.0453,0.9129,-0.4775,-0.3266,0.205,0.7895,-0.4581,-0.197,-0.0098,0.8668,-0.5559,0.1127,0.4079,0.7155,-0.6149,0.4394,-0.1539,0.6365,-0.5183,0.2259,0.011,0.8248,-0.0841,0.1632,-0.0619,0.9811,-0.1244,-0.1358,-0.1449,0.9722,0.3492,0.081,0.032,0.933,0.0466,-0.2651,0.0738,0.9603,0.1462,-0.0454,-0.1681,0.9738,0.3293,0.1054,0.0491,0.937,0.3258,0.1683,0.0816,0.9267],[0.1608,0.8877,-0.0176,-0.0422,0.772,0.0809,0.6291,-0.1035,0.4488,0.1736,0.8705,0.0033,0.1134,0.0612,0.9917,0.1659,-0.0827,0.0089,0.9826,0.1225,-0.3798,0.043,0.9159,-0.4751,-0.3283,0.2018,0.791,-0.4568,-0.1963,-0.0098,0.8676,-0.555,0.1138,0.4009,0.72,-0.6078,0.4399,-0.1576,0.6421,-0.5215,0.2275,0.0111,0.8223,-0.0816,0.1574,-0.0726,0.9815,-0.1266,-0.1333,-0.1408,0.9728,0.3466,0.0806,0.0323,0.934,0.0458,-0.2653,0.0714,0.9604,0.1412,-0.0452,-0.1682,0.9745,0.3276,0.1054,0.0494,0.9376,0.3266,0.1704,0.0806,0.9262],[0.1597,0.8894,-0.0158,-0.041,0.7674,0.0779,0.6351,-0.1016,0.4457,0.1726,0.8725,0.0039,0.1122,0.0598,0.9919,0.1639,-0.0812,0.0086,0.9831,0.1161,-0.3734,0.0392,0.9196,-0.4718,-0.3301,0.1975,0.7934,-0.4565,-0.1962,-0.0098,0.8678,-0.5528,0.1156,0.3937,0.7253,-0.5997,0.4399,-0.1657,0.6476,-0.5261,0.2297,0.0112,0.8188,-0.0783,0.1465,-0.0853,0.9824,-0.1285,-0.1309,-0.1379,0.9733,0.343,0.0808,0.0334,0.9353,0.047,-0.2655,0.0671,0.9606,0.1355,-0.0442,-0.1693,0.9752,0.3263,0.1054,0.0495,0.9381,0.3281,0.1727,0.0794,0.9253],[0.1586,0.8911,-0.0139,-0.0397,0.762,0.0753,0.642,-0.0994,0.4419,0.1714,0.8749,0.0047,0.1106,0.0583,0.9921,0.1625,-0.0795,0.0084,0.9835,0.1102,-0.3655,0.0355,0.9236,-0.4686,-0.332,0.1931,0.7955,-0.4564,-0.1962,-0.0098,0.8678,-0.549,0.1181,0.3862,0.7318,-0.5921,0.4382,-0.1745,0.6534,-0.532,0.2326,0.0113,0.8141,-0.074,0.1321,-0.0973,0.9837,-0.1306,-0.1279,-0.1352,0.9738,0.3396,0.081,0.0345,0.9364,0.0495,-0.2658,0.0617,0.9608,0.129,-0.0414,-0.1702,0.976,0.3263,0.1054,0.0494,0.9381,0.3295,0.1747,0.0781,0.9246],[0.1575,0.8923,-0.0122,-0.0376,0.7564,0.0729,0.649,-0.0972,0.4376,0.1695,0.8777,0.0054,0.1089,0.0564,0.9924,0.1614,-0.0778,0.008,0.9838,0.1049,-0.3582,0.0312,0.9272,-0.4644,-0.3345,0.1884,0.7981,-0.4569,-0.1964,-0.0098,0.8675,-0.5448,0.1208,0.378,0.7387,-0.584,0.435,-0.186,0.6596,-0.5395,0.2362,0.0114,0.8081,-0.0687,0.114,-0.1107,0.9849,-0.1334,-0.1251,-0.1333,0.974,0.3366,0.0813,0.0356,0.9375,0.0531,-0.2662,0.0558,0.9608,0.1216,-0.0384,-0.1719,0.9768,0.3275,0.1055,0.049,0.9376,0.3305,0.177,0.0764,0.9239],[0.1565,0.8933,-0.0106,-0.0361,0.7508,0.0709,0.6558,-0.0953,0.4325,0.1679,0.8807,0.0061,0.1069,0.0543,0.9928,0.1598,-0.0764,0.008,0.9842,0.1009,-0.3516,0.0265,0.9303,-0.4607,-0.3383,0.1824,0.8,-0.4551,-0.1955,-0.0098,0.8687,-0.5411,0.1231,0.3682,0.746,-0.5772,0.4267,-0.2136,0.6627,-0.5501,0.2413,0.0116,0.7994,-0.065,0.0785,-0.1303,0.9862,-0.1361,-0.1227,-0.1314,0.9742,0.3346,0.0817,0.0364,0.9381,0.057,-0.2666,0.05,0.9608,0.1144,-0.0351,-0.1732,0.9776,0.3296,0.1056,0.0486,0.9369,0.3311,0.1793,0.0743,0.9234],[0.1555,0.8941,-0.009,-0.0339,0.745,0.0694,0.6626,-0.0925,0.427,0.1665,0.8839,0.0069,0.1048,0.0523,0.9931,0.1579,-0.0746,0.0076,0.9846,0.0962,-0.3437,0.0222,0.9339,-0.4547,-0.3407,0.1756,0.8039,-0.4537,-0.1949,-0.0098,0.8695,-0.5378,0.1249,0.3588,0.7526,-0.5677,0.4271,-0.2129,0.6708,-0.5517,0.2421,0.0116,0.798,-0.0624,0.0711,-0.1388,0.9858,-0.1389,-0.1205,-0.1305,0.9742,0.3325,0.0826,0.0374,0.9388,0.0612,-0.2671,0.0442,0.9607,0.1066,-0.032,-0.1753,0.9782,0.3326,0.1057,0.048,0.9359,0.3318,0.1817,0.0718,0.9229],[0.1547,0.8947,-0.0075,-0.0318,0.7393,0.0681,0.6691,-0.09,0.4215,0.1651,0.8871,0.0076,0.1026,0.0503,0.9934,0.1557,-0.0728,0.008,0.9851,0.0916,-0.3348,0.0172,0.9377,-0.4476,-0.3434,0.168,0.8084,-0.4527,-0.1944,-0.0097,0.8702,-0.5326,0.1258,0.3509,0.7599,-0.5573,0.427,-0.2114,0.68,-0.5536,0.243,0.0117,0.7964,-0.0616,0.0623,-0.1456,0.9855,-0.1415,-0.1189,-0.1298,0.9742,0.3306,0.0843,0.0389,0.9392,0.0651,-0.2677,0.0384,0.9605,0.0991,-0.0281,-0.1769,0.9788,0.336,0.1058,0.0475,0.9347,0.3324,0.1832,0.0697,0.9226],[0.1539,0.8955,-0.0061,-0.0294,0.7332,0.0671,0.676,-0.0871,0.4166,0.1635,0.89,0.0083,0.1006,0.0486,0.9937,0.1534,-0.071,0.0084,0.9856,0.0883,-0.3259,0.0124,0.9412,-0.4375,-0.3462,0.1621,0.8139,-0.4538,-0.1949,-0.0098,0.8695,-0.5246,0.1269,0.3477,0.7667,-0.5465,0.4269,-0.2064,0.6903,-0.5555,0.2439,0.0117,0.7948,-0.0622,0.0543,-0.1484,0.9855,-0.1438,-0.1168,-0.1291,0.9742,0.328,0.0867,0.04,0.9398,0.0693,-0.2683,0.0328,0.9603,0.0915,-0.0232,-0.1787,0.9794,0.3393,0.106,0.0469,0.9335,0.3334,0.1842,0.0678,0.9221],[0.1533,0.8966,-0.0047,-0.0268,0.727,0.0663,0.6829,-0.0843,0.4123,0.1615,0.8927,0.009,0.0989,0.0469,0.994,0.1511,-0.0692,0.0083,0.9861,0.0854,-0.3173,0.008,0.9444,-0.4262,-0.3494,0.1549,0.8199,-0.4562,-0.196,-0.0098,0.868,-0.5145,0.1272,0.346,0.7742,-0.5347,0.4257,-0.1978,0.7027,-0.5584,0.2453,0.0118,0.7924,-0.0628,0.0478,-0.1478,0.9859,-0.1456,-0.1144,-0.1276,0.9744,0.3244,0.0899,0.0389,0.9408,0.0742,-0.2689,0.0285,0.9599,0.0842,-0.0192,-0.1813,0.9796,0.3416,0.106,0.0464,0.9327,0.3353,0.1862,0.0654,0.9212]];
const MOCAP_CHIP = [[0,0.8942,0,0.1417,0.1218,0.0031,0.9824,0.088,0.0108,0.0293,0.9956,0.1105,0.0058,0.0186,0.9937,0.1719,-0.0169,-0.0041,0.985,0.2588,-0.0917,0.062,0.9596,-0.1157,-0.4169,-0.1541,0.8883,-0.2807,-0.1123,-0.0064,0.9532,0.0672,0.4198,-0.0231,0.9048,-0.207,0.1146,0.2276,0.9446,-0.2158,0.0816,0.0051,0.973,0.0876,-0.1889,-0.016,0.9779,-0.3407,0.0131,-0.001,0.9401,0.2888,0.0387,0.0226,0.9564,0.109,-0.0165,-0.0457,0.9929,-0.3097,-0.0092,-0.0459,0.9497,0.2724,0.02,-0.0973,0.957,0.0904,0.0299,0.133,0.9865],[-0.0023,0.8945,0.0005,0.1408,0.1216,0.0031,0.9825,0.0882,0.0126,0.0301,0.9956,0.1107,0.007,0.0191,0.9936,0.1715,-0.0176,-0.0056,0.985,0.2567,-0.0973,0.062,0.9596,-0.1282,-0.4129,-0.1606,0.8873,-0.2725,-0.1084,-0.0062,0.956,0.1038,0.449,-0.0319,0.8869,-0.2179,0.1184,0.2306,0.9409,-0.2018,0.075,0.0049,0.9765,0.0847,-0.1872,-0.0259,0.9783,-0.3394,0.0142,0,0.9405,0.2878,0.0374,0.0233,0.9567,0.1095,-0.0166,-0.0473,0.9927,-0.3093,-0.0091,-0.0444,0.9499,0.2732,0.0198,-0.0972,0.9568,0.09,0.0297,0.1315,0.9868],[-0.0046,0.8947,0.0011,0.1394,0.1198,0.0032,0.983,0.0886,0.0141,0.0302,0.9955,0.111,0.0079,0.0192,0.9936,0.1709,-0.0178,-0.0079,0.9851,0.2552,-0.1017,0.0628,0.9595,-0.1367,-0.4121,-0.1624,0.8861,-0.2663,-0.1055,-0.0061,0.9581,0.135,0.4812,-0.0453,0.865,-0.2286,0.1224,0.2342,0.937,-0.1862,0.0676,0.0045,0.9802,0.0784,-0.1848,-0.0364,0.979,-0.3373,0.0156,0.0013,0.9413,0.287,0.0373,0.0244,0.9569,0.1097,-0.0168,-0.0493,0.9926,-0.3087,-0.0087,-0.043,0.9502,0.2743,0.0209,-0.096,0.9566,0.0895,0.0294,0.1292,0.9871],[-0.007,0.895,0.0016,0.1372,0.1166,0.0032,0.9837,0.0892,0.0147,0.0297,0.9955,0.1115,0.0083,0.0187,0.9936,0.1702,-0.0175,-0.0107,0.9852,0.2543,-0.1045,0.0622,0.9594,-0.1445,-0.4132,-0.1616,0.8845,-0.2583,-0.1017,-0.006,0.9607,0.1627,0.5125,-0.0629,0.8408,-0.2393,0.1242,0.2394,0.9327,-0.1688,0.0594,0.0042,0.9838,0.0682,-0.1804,-0.0475,0.9801,-0.3345,0.0169,0.003,0.9422,0.2865,0.0384,0.0262,0.9569,0.1096,-0.0171,-0.0519,0.9925,-0.3076,-0.0079,-0.041,0.9506,0.2753,0.0227,-0.0947,0.9564,0.0893,0.029,0.1268,0.9875],[-0.0091,0.895,0.0021,0.1354,0.1113,0.0025,0.9845,0.0898,0.0149,0.028,0.9955,0.112,0.0084,0.0175,0.9935,0.1689,-0.0168,-0.0132,0.9854,0.2533,-0.1047,0.0601,0.9598,-0.1549,-0.4181,-0.1606,0.8806,-0.2467,-0.0962,-0.0057,0.9643,0.1877,0.5367,-0.0798,0.8187,-0.2505,0.1258,0.2431,0.9286,-0.151,0.051,0.0039,0.9872,0.0523,-0.1801,-0.0585,0.9805,-0.3326,0.0187,0.0056,0.9429,0.2871,0.0408,0.0286,0.9566,0.1088,-0.0176,-0.0549,0.9924,-0.3071,-0.006,-0.038,0.9509,0.2759,0.0255,-0.0934,0.9563,0.0893,0.0286,0.1244,0.9878],[-0.0105,0.895,0.0025,0.1336,0.104,0.001,0.9856,0.0907,0.014,0.0255,0.9955,0.1126,0.0079,0.0157,0.9935,0.1675,-0.0154,-0.016,0.9856,0.2514,-0.1024,0.0569,0.9608,-0.172,-0.4227,-0.1627,0.8748,-0.2287,-0.0877,-0.0054,0.9695,0.2126,0.5417,-0.0959,0.8076,-0.2631,0.1268,0.2444,0.9246,-0.1325,0.0423,0.0035,0.9903,0.0309,-0.1873,-0.0706,0.9793,-0.3309,0.0202,0.0089,0.9434,0.2888,0.045,0.0323,0.9558,0.1073,-0.0181,-0.0586,0.9923,-0.3066,-0.0033,-0.034,0.9512,0.276,0.029,-0.0922,0.9563,0.0898,0.0283,0.1223,0.988],[-0.0109,0.8949,0.003,0.1312,0.0945,-0.0004,0.9868,0.0924,0.0125,0.0202,0.9954,0.1138,0.007,0.012,0.9934,0.1662,-0.0139,-0.0169,0.9859,0.2488,-0.0965,0.0513,0.9624,-0.1621,-0.425,-0.1556,0.8769,-0.2491,-0.0974,-0.0058,0.9635,0.2445,0.5335,-0.1046,0.8029,-0.2783,0.1241,0.2448,0.9204,-0.1108,0.0321,0.0031,0.9933,0.0031,-0.2025,-0.0836,0.9757,-0.3285,0.0223,0.0121,0.9442,0.2912,0.051,0.0362,0.9546,0.1048,-0.0186,-0.062,0.9924,-0.3058,-0.0009,-0.0302,0.9516,0.2759,0.0349,-0.0902,0.9563,0.0903,0.028,0.1201,0.9882],[-0.0102,0.8946,0.0034,0.1291,0.0826,-0.0025,0.9882,0.0937,0.0094,0.0126,0.9955,0.1148,0.0053,0.0067,0.9934,0.1651,-0.012,-0.017,0.9861,0.2469,-0.0874,0.0455,0.964,-0.1625,-0.4295,-0.151,0.8754,-0.2538,-0.0995,-0.0059,0.9621,0.2738,0.5055,-0.123,0.809,-0.2955,0.1199,0.2432,0.9161,-0.0854,0.0201,0.0026,0.9961,-0.0304,-0.2269,-0.099,0.9684,-0.3268,0.0253,0.0162,0.9446,0.2953,0.0583,0.0399,0.9528,0.1013,-0.0192,-0.065,0.9925,-0.3054,0.0014,-0.0261,0.9519,0.2756,0.0431,-0.0877,0.9563,0.0911,0.0278,0.1179,0.9884],[-0.0086,0.8941,0.0036,0.1273,0.0688,-0.0058,0.9895,0.0943,0.0035,0.0037,0.9955,0.1152,0.0017,0.0004,0.9933,0.1645,-0.0091,-0.0173,0.9862,0.245,-0.0736,0.0377,0.966,-0.1685,-0.4349,-0.1473,0.8722,-0.2537,-0.0995,-0.0059,0.9621,0.3012,0.4703,-0.1532,0.8152,-0.2987,0.1161,0.2404,0.9163,-0.0807,0.018,0.0025,0.9966,-0.0598,-0.2599,-0.1234,0.9559,-0.326,0.0285,0.0211,0.9447,0.3005,0.0669,0.0445,0.9504,0.097,-0.0198,-0.0683,0.9927,-0.3052,0.0048,-0.0207,0.952,0.2743,0.0516,-0.0852,0.9565,0.0925,0.0277,0.1163,0.9885],[-0.0065,0.8935,0.0038,0.1252,0.0518,-0.0101,0.9907,0.095,-0.0037,-0.0077,0.9954,0.1157,-0.0026,-0.0075,0.9933,0.1635,-0.0054,-0.0156,0.9864,0.2421,-0.0527,0.0261,0.9685,-0.1873,-0.4491,-0.1452,0.8615,-0.2289,-0.0878,-0.0054,0.9695,0.3086,0.4296,-0.1976,0.8253,-0.2887,0.1091,0.2346,0.9218,-0.1014,0.0277,0.0029,0.9945,-0.0823,-0.2917,-0.1549,0.9403,-0.325,0.033,0.0281,0.9447,0.307,0.0765,0.0483,0.9474,0.0918,-0.0197,-0.0715,0.993,-0.305,0.0097,-0.0144,0.9522,0.2724,0.0597,-0.0822,0.9568,0.0947,0.0291,0.1142,0.9885],[-0.0035,0.8926,0.0042,0.1239,0.0332,-0.0158,0.9916,0.0946,-0.0135,-0.0197,0.9952,0.1155,-0.0085,-0.016,0.9931,0.1627,-0.0002,-0.014,0.9866,0.2388,-0.0249,0.014,0.9707,-0.2084,-0.4633,-0.1495,0.8483,-0.2028,-0.0754,-0.0049,0.9763,0.3086,0.3837,-0.2422,0.836,-0.2718,0.101,0.2241,0.9304,-0.1378,0.0448,0.0036,0.9894,-0.1033,-0.3143,-0.1916,0.924,-0.3251,0.0375,0.0398,0.9441,0.316,0.0833,0.0441,0.9441,0.0846,-0.0142,-0.072,0.9937,-0.3059,0.0154,-0.0085,0.9519,0.2699,0.0623,-0.078,0.9577,0.0978,0.0366,0.1108,0.9883],[0.0002,0.8916,0.0049,0.122,0.0151,-0.0215,0.9922,0.0942,-0.0252,-0.032,0.9947,0.1153,-0.0157,-0.0247,0.9929,0.1615,0.006,-0.0126,0.9868,0.2365,0.0073,0.0025,0.9716,-0.2386,-0.4803,-0.1584,0.8291,-0.1635,-0.0569,-0.0041,0.9849,0.3004,0.3245,-0.2892,0.849,-0.2519,0.0877,0.2114,0.9403,-0.1855,0.0672,0.0045,0.9803,-0.1243,-0.3242,-0.2339,0.9082,-0.3243,0.0406,0.0506,0.9437,0.3251,0.0905,0.0409,0.9405,0.077,-0.0084,-0.073,0.9943,-0.306,0.0196,-0.0036,0.9518,0.268,0.0649,-0.0727,0.9585,0.1004,0.0449,0.107,0.9882],[0.0042,0.8905,0.0056,0.1193,-0.0036,-0.0281,0.9925,0.0935,-0.0379,-0.0444,0.9939,0.1147,-0.0236,-0.0336,0.9925,0.1605,0.0128,-0.01,0.9869,0.2339,0.0445,-0.0136,0.9711,-0.2739,-0.4986,-0.17,0.8047,-0.1221,-0.0374,-0.0033,0.9918,0.2895,0.2538,-0.3342,0.8603,-0.2284,0.0697,0.1971,0.9508,-0.247,0.0963,0.0057,0.9642,-0.1402,-0.3272,-0.284,0.8903,-0.3229,0.0438,0.0599,0.9435,0.3345,0.0936,0.0405,0.9369,0.069,0.0011,-0.0764,0.9947,-0.3056,0.0231,0.0017,0.9519,0.2661,0.0677,-0.0665,0.9593,0.1032,0.0538,0.1025,0.9879],[0.0079,0.8891,0.0064,0.1166,-0.0229,-0.035,0.9923,0.0921,-0.0512,-0.0565,0.9928,0.1138,-0.0319,-0.0423,0.9921,0.1595,0.0202,-0.0073,0.987,0.2307,0.0842,-0.0315,0.9689,-0.2986,-0.5158,-0.1778,0.783,-0.111,-0.0322,-0.0031,0.9933,0.2769,0.1835,-0.3696,0.8678,-0.2054,0.0524,0.1833,0.9599,-0.3113,0.1269,0.007,0.9418,-0.156,-0.323,-0.3451,0.8673,-0.3216,0.0478,0.0698,0.9431,0.3446,0.0948,0.0397,0.9331,0.0605,0.012,-0.0801,0.9949,-0.3053,0.0279,0.0081,0.9518,0.2648,0.0703,-0.0611,0.9598,0.1057,0.062,0.0987,0.9875],[0.0113,0.8875,0.0074,0.1141,-0.0409,-0.0422,0.9917,0.0893,-0.0641,-0.0674,0.9916,0.112,-0.04,-0.0501,0.9916,0.1596,0.0272,-0.0044,0.9868,0.228,0.1229,-0.0499,0.9646,-0.331,-0.5361,-0.1874,0.7536,-0.0863,-0.0206,-0.0026,0.996,-0.2406,-0.1011,0.3934,-0.8815,-0.1873,0.0288,0.1717,0.9668,-0.3703,0.1549,0.0081,0.9159,-0.1737,-0.2995,-0.4068,0.8453,-0.3205,0.0521,0.0798,0.9425,0.3544,0.0955,0.0388,0.9294,0.0524,0.0219,-0.0837,0.9949,-0.305,0.0326,0.015,0.9517,0.264,0.0725,-0.0562,0.9602,0.1079,0.0697,0.0951,0.9871],[0.0144,0.8859,0.0084,0.1115,-0.0565,-0.0492,0.9909,0.086,-0.0776,-0.0773,0.9903,0.1097,-0.0485,-0.0574,0.9911,0.1607,0.0339,-0.0013,0.9864,0.2252,0.1601,-0.0673,0.9587,-0.3296,-0.5532,-0.1816,0.7432,-0.1365,-0.0442,-0.0036,0.9896,-0.2117,-0.0588,0.4009,-0.8894,-0.1728,0.0038,0.1611,0.9717,-0.4249,0.1811,0.0092,0.8869,-0.1908,-0.2548,-0.4565,0.8308,-0.3191,0.0555,0.0892,0.9419,0.3638,0.0962,0.0378,0.9257,0.0446,0.0304,-0.0868,0.9948,0.3045,-0.0364,-0.0212,-0.9516,-0.2638,-0.0744,0.0514,-0.9603,0.1094,0.0769,0.0917,0.9868],[0.017,0.8842,0.0091,0.1093,-0.0709,-0.0566,0.9899,0.0823,-0.0897,-0.0866,0.9888,-0.1072,0.0561,0.0643,-0.9906,-0.1627,-0.0397,-0.0029,-0.9859,0.222,0.1947,-0.0825,0.9518,0.3258,0.5729,0.1727,-0.732,0.1847,0.0669,0.0045,-0.9805,0.1648,0.0407,-0.4025,0.8995,0.1654,0.0207,-0.1514,-0.9743,-0.47,0.2027,0.0101,0.859,0.2151,0.2004,0.4839,-0.8243,-0.3186,0.0593,0.0991,0.9408,0.3729,0.0966,0.037,0.9221,0.0375,0.0373,-0.0898,0.9946,0.3041,-0.0413,-0.0287,-0.9513,-0.2637,-0.0757,0.0482,-0.9604,0.1109,0.0821,0.0895,0.9864],[0.0192,0.8829,0.0096,0.1067,-0.0831,-0.0632,0.9888,0.0795,-0.1005,-0.0948,0.9872,-0.1053,0.0629,0.0702,-0.99,0.1644,0.0447,0.0063,0.9854,-0.2187,-0.2242,0.0946,-0.9449,0.3171,0.5888,0.1619,-0.7257,0.2384,0.0923,0.0056,-0.9668,0.1045,0.0387,-0.3951,0.9118,0.1641,0.0435,-0.1444,-0.9748,-0.5045,0.2193,0.0107,0.835,-0.2374,-0.1502,-0.506,0.8155,0.317,-0.0631,-0.1079,-0.9401,-0.3801,-0.0968,-0.0362,-0.9191,0.0318,0.0428,-0.0921,0.9943,0.3027,-0.0455,-0.0355,-0.9513,-0.2629,-0.0769,0.0457,-0.9607,0.1126,0.0866,0.0878,0.986],[0.0212,0.8818,0.0099,0.1039,-0.0941,-0.0691,0.9877,0.0767,-0.1093,-0.1009,0.9859,-0.1035,0.0685,0.0745,-0.9895,0.1664,0.0488,0.0086,0.9848,-0.2166,-0.248,0.1051,-0.9384,0.3062,0.6012,0.1482,-0.7231,0.2918,0.1176,0.0066,-0.9492,0.0453,0.0333,-0.3696,0.9275,0.1661,0.0631,-0.1392,-0.9742,-0.5321,0.2326,0.0113,0.814,-0.2532,-0.1097,-0.5275,0.8035,0.3151,-0.0676,-0.1156,-0.9396,-0.3863,-0.0969,-0.0356,-0.9166,0.0268,0.0469,-0.0937,0.9941,0.3007,-0.0494,-0.0417,-0.9515,-0.2617,-0.0779,0.0442,-0.961,0.1142,0.0908,0.0867,0.9855],[0.0238,0.8808,0.0098,0.101,-0.1021,-0.0742,0.9868,0.0744,-0.1168,-0.1059,0.9847,-0.1019,0.0732,0.078,-0.989,0.1688,0.0529,0.0087,0.9842,-0.2113,-0.268,0.1081,-0.9337,0.2967,0.6085,0.1368,-0.7232,0.3363,0.1387,0.0075,-0.9314,0.0158,0.0247,-0.3429,0.9389,0.17,0.0799,-0.1358,-0.9728,-0.5538,0.2431,0.0117,0.7963,-0.2613,-0.0812,-0.5462,0.7917,0.3136,-0.0709,-0.1216,-0.939,-0.3918,-0.097,-0.0349,-0.9143,0.0227,0.0497,-0.0942,0.9941,0.2986,-0.052,-0.0464,-0.9518,-0.2607,-0.0787,0.043,-0.9612,0.1156,0.0941,0.0866,0.985],[0.0272,0.8799,0.0091,0.0986,-0.1063,-0.0781,0.9864,0.0739,-0.1212,-0.1082,0.9839,-0.1017,0.076,0.0797,-0.9887,0.1702,0.0547,0.0115,0.9838,-0.2104,-0.2815,0.1195,-0.9286,0.2838,0.615,0.1262,-0.7248,0.381,0.1601,0.0084,-0.9106,0.0183,0.0271,-0.3292,0.9437,0.1667,0.0986,-0.1349,-0.9717,-0.5778,0.2547,0.0121,0.7753,-0.2635,-0.0655,-0.5556,0.7859,0.3132,-0.0729,-0.1252,-0.9386,-0.3961,-0.0972,-0.0344,-0.9124,0.0198,0.0509,-0.0932,0.9941,0.2967,-0.0523,-0.0486,-0.9523,-0.2595,-0.0796,0.0416,-0.9616,0.117,0.0966,0.087,0.9846],[0.0317,0.879,0.0078,0.096,-0.1066,-0.0806,0.9864,0.0747,-0.1237,-0.1077,0.9836,-0.1022,0.0777,0.0794,-0.9885,0.1718,0.056,0.0119,0.9835,-0.2089,-0.2893,0.1228,-0.9261,0.2844,0.6343,0.1167,-0.7093,0.392,0.1653,0.0086,-0.9049,0.0203,0.0363,-0.2832,0.9582,0.1555,0.1153,-0.1364,-0.9716,-0.5966,0.2639,0.0125,0.7579,-0.2685,-0.0644,-0.5504,0.7879,0.3135,-0.0733,-0.1259,-0.9383,-0.3999,-0.0973,-0.0338,-0.9108,0.0178,0.0508,-0.0903,0.9945,0.2946,-0.0507,-0.0485,-0.9531,-0.2582,-0.0808,0.0414,-0.9618,0.1179,0.0978,0.0893,0.9842],[0.0376,0.8778,0.006,0.0937,-0.1008,-0.0813,0.9871,0.0769,-0.1239,-0.1043,0.9838,-0.1037,0.0781,0.0772,-0.9885,0.1738,0.0557,0.0131,0.9831,-0.2083,-0.2907,0.1244,-0.9256,0.2785,0.6513,0.1057,-0.6979,0.4005,0.1694,0.0087,-0.9005,0.0298,0.0561,-0.2275,0.9717,0.1514,0.1257,-0.1362,-0.9709,-0.6017,0.2664,0.0126,0.7529,-0.2646,-0.0757,-0.5378,0.7969,0.3157,-0.0713,-0.1228,-0.9382,-0.4036,-0.0977,-0.0335,-0.9091,0.0164,0.0481,-0.0852,0.9951,0.293,-0.047,-0.0451,-0.9539,-0.2586,-0.0822,0.0424,-0.9616,0.1171,0.0968,0.0938,0.9839],[0.0446,0.8765,0.0037,0.0908,-0.0883,-0.0799,0.9887,0.0816,-0.1228,-0.0975,0.9843,-0.1069,0.0778,0.0727,-0.9886,0.175,0.054,0.0145,0.983,-0.2086,-0.2853,0.1255,-0.927,0.2718,0.6564,0.103,-0.6961,0.395,0.1667,0.0086,-0.9034,0.0381,0.0843,-0.1896,0.9775,0.144,0.1332,-0.1427,-0.9701,-0.5923,0.2618,0.0124,0.7619,-0.2575,-0.0891,-0.5226,0.8079,0.3182,-0.0658,-0.1159,-0.9386,-0.4064,-0.0984,-0.0324,-0.9078,0.0162,0.0434,-0.0776,0.9959,0.2909,-0.0419,-0.0376,-0.9551,-0.2605,-0.0825,0.0436,-0.961,0.1147,0.0922,0.1004,0.984],[0.0528,0.8754,0.0006,0.0884,-0.0669,-0.0756,0.991,0.0889,-0.1197,-0.0882,0.9849,-0.1118,0.0762,0.0664,-0.9886,0.1755,0.0503,0.0175,0.983,-0.2086,-0.2731,0.1229,-0.931,0.2638,0.6606,0.0937,-0.6966,0.3688,0.1542,0.0081,-0.9166,0.0198,0.127,-0.1836,0.9746,0.1405,0.1287,-0.1564,-0.9692,-0.571,0.2515,0.012,0.7814,-0.2296,-0.0937,-0.5232,0.8153,-0.3218,0.0558,0.1031,0.9395,0.4071,0.0992,0.0315,0.9074,0.018,0.0363,-0.0673,0.9969,0.2877,-0.0342,-0.0266,-0.9567,-0.2622,-0.0824,0.0488,-0.9602,0.1109,0.0839,0.1111,0.984],[0.0619,0.8749,-0.0028,0.0865,-0.0331,-0.068,0.9934,0.0975,-0.1157,-0.0709,0.9859,-0.1176,0.0744,0.0549,-0.9888,0.1759,0.0449,0.0187,0.9832,-0.2096,-0.2497,0.1169,-0.9381,0.263,0.6629,0.1004,-0.6938,0.3048,0.1238,0.0069,-0.9443,-0.0114,0.1583,-0.2199,0.9625,0.1298,0.1161,-0.1678,-0.9703,-0.5528,0.2426,0.0117,0.7971,0.1697,0.0906,0.5397,-0.8196,-0.3257,0.0415,0.0828,0.9409,0.4042,0.0964,0.0307,0.9091,0.0226,0.0274,-0.0539,0.9979,-0.2815,0.0235,0.0117,0.9592,0.2628,0.0819,-0.0591,0.9595,0.1051,0.07,0.1272,0.9838],[0.0703,0.8756,-0.0062,0.0846,0.0121,-0.0568,0.9947,0.1056,-0.1093,-0.0462,0.9873,0.1231,-0.0713,-0.0379,0.9891,0.1765,0.037,0.0183,0.9834,0.2114,0.2125,-0.1079,0.9479,-0.26,-0.6625,-0.1175,0.6926,-0.228,-0.0873,-0.0054,0.9697,0.0149,-0.1807,0.2693,-0.9458,-0.1188,-0.1003,0.1764,0.972,-0.5362,0.2346,0.0114,0.8107,0.0071,0.0776,0.5899,-0.8037,-0.3275,0.0261,0.0515,0.9431,0.3957,0.0871,0.0376,0.9135,0.0314,0.016,-0.0416,0.9985,-0.2701,0.0106,-0.0061,0.9627,0.2612,0.0799,-0.0742,0.9591,0.098,0.0506,0.1477,0.9829],[0.0775,0.8778,-0.0099,0.0825,0.0679,-0.0394,0.9935,0.1111,-0.0988,-0.0169,0.9887,0.127,-0.0656,-0.0177,0.9896,0.176,0.0262,0.0157,0.9839,0.2149,0.1568,-0.0894,0.9598,-0.2347,-0.6534,-0.1264,0.7085,-0.195,-0.0718,-0.0047,0.9782,-0.0223,-0.2203,0.2834,-0.9331,-0.1185,-0.0776,0.1785,0.9737,-0.5036,0.2189,0.0107,0.8357,-0.1892,0.084,0.6022,-0.771,-0.3237,0.0101,0.0103,0.946,0.3789,0.0746,0.0465,0.9212,0.0455,-0.0001,-0.0281,0.9986,-0.2542,-0.0077,-0.0328,0.9666,0.2579,0.0694,-0.0875,0.9597,0.092,0.034,0.1669,0.9811],[0.0831,0.8821,-0.0128,0.0811,0.1305,-0.0156,0.988,0.1117,-0.0867,0.0143,0.9898,0.1276,-0.0588,0.0041,0.9901,0.1765,0.0141,0.0112,0.9841,0.2163,0.0909,-0.0662,0.9698,-0.1938,-0.6291,-0.1209,0.743,-0.2107,-0.0792,-0.005,0.9743,0.0576,0.297,-0.2593,0.9172,-0.1379,-0.0352,0.1809,0.9732,-0.4402,0.1884,0.0095,0.8779,0.3242,-0.1333,-0.5354,0.7684,-0.3115,-0.0026,-0.0371,0.9495,0.3528,0.0538,0.0518,0.9327,0.0642,-0.0163,-0.0126,0.9977,-0.237,-0.0278,-0.0756,0.9682,0.2582,0.0334,-0.086,0.9617,0.0875,0.0337,0.1689,0.9812],[0.0861,0.8877,-0.0149,0.0796,0.1893,0.0088,0.9786,0.1061,-0.0699,0.0412,0.991,0.124,-0.0487,0.0234,0.9908,0.1799,0.0011,0.0073,0.9837,0.219,0.0201,-0.0351,0.9749,-0.1642,-0.592,-0.1144,0.7807,-0.2177,-0.0825,-0.0052,0.9725,0.0665,0.4016,-0.2382,0.8818,-0.1615,0.0163,0.1832,0.9696,-0.3696,0.1546,0.0081,0.9162,0.3629,-0.1724,-0.3822,0.8321,-0.2928,-0.0073,-0.0678,0.9537,0.3243,0.0124,0.022,0.9456,0.0842,-0.012,0.0138,0.9963,-0.218,-0.0446,-0.1153,0.9681,0.262,0.0038,-0.0802,0.9617,0.0817,0.0219,0.1559,0.9841],[0.0871,0.8934,-0.0163,0.0747,0.2433,0.0328,0.9665,0.0965,-0.0511,0.0617,0.9921,0.1177,-0.0369,0.0384,0.9916,0.1854,-0.0124,0.006,0.9826,0.2233,-0.0499,-0.0003,0.9735,-0.1577,-0.5638,-0.0999,0.8045,-0.1976,-0.073,-0.0048,0.9775,0.0693,0.5337,-0.232,0.8103,-0.2142,0.061,0.1934,0.9555,-0.2696,0.107,0.0062,0.957,0.3577,-0.1521,-0.2071,0.8978,-0.2664,-0.009,-0.0944,0.9592,0.292,-0.031,-0.0054,0.9559,0.1068,-0.0082,0.0353,0.9936,-0.1924,-0.0568,-0.1506,0.968,0.2639,-0.0255,-0.0741,0.9614,0.0768,0.0106,0.1414,0.9869],[0.086,0.8962,-0.0169,0.0723,0.2921,0.054,0.9521,0.0852,-0.03,0.0839,0.9924,0.1103,-0.0238,0.0547,0.9921,0.1869,-0.0253,0.0018,0.9821,0.2201,-0.1209,0.0269,0.9676,-0.1321,-0.5052,-0.0789,0.8492,-0.2719,-0.1081,-0.0062,0.9562,0.1488,0.6654,-0.1695,0.7116,-0.264,0.1129,0.1927,0.9383,-0.1957,0.0721,0.0047,0.978,0.3423,-0.1852,-0.0212,0.9209,-0.2456,-0.0154,-0.1186,0.962,0.2672,-0.0685,-0.023,0.9609,0.1258,-0.0059,0.0478,0.9909,-0.1742,-0.0619,-0.1811,0.9659,0.2785,-0.0533,-0.065,0.9567,0.0663,-0.0065,0.1171,0.9909],[0.084,0.8967,-0.0162,0.0686,0.3325,0.0686,0.9381,0.0715,0.0023,0.1055,0.9918,0.1012,-0.0034,0.0704,0.9924,0.1885,-0.0378,0.0007,0.9813,0.209,-0.1855,0.0555,0.9586,-0.1331,-0.457,-0.0637,0.8771,-0.3273,-0.1344,-0.0073,0.9353,0.2388,0.74,-0.0727,0.6246,-0.2865,0.1474,0.2079,0.9236,-0.1784,0.0639,0.0044,0.9819,0.2801,-0.2766,0.1336,0.9095,-0.2306,-0.022,-0.1294,0.9642,0.2537,-0.0788,-0.0394,0.9633,0.1385,-0.0245,0.062,0.9881,-0.1567,-0.0585,-0.1997,0.9655,0.295,-0.0783,-0.0592,0.9505,0.0543,-0.0246,0.0936,0.9938],[0.0852,0.8958,-0.0134,0.0652,0.3781,0.0832,0.9197,0.0522,0.036,0.1263,0.99,0.0883,0.018,0.0849,0.9923,0.1885,-0.0495,0.0027,0.9808,0.1982,-0.2407,0.0827,0.9466,-0.1604,-0.4172,-0.0585,0.8927,-0.3677,-0.1537,-0.0081,0.9171,0.3425,0.7098,0.0046,0.6155,-0.292,0.1857,0.2044,0.9157,-0.1716,0.0607,0.0043,0.9833,0.1368,-0.388,0.1993,0.8894,-0.2159,-0.0356,-0.1411,0.9655,0.2454,-0.0795,-0.0538,0.9647,0.1471,-0.052,0.078,0.9847,-0.1349,-0.0603,-0.2171,0.9649,0.3112,-0.1053,-0.0547,0.9429,0.0409,-0.0432,0.0668,0.996],[0.0875,0.894,-0.0097,0.0596,0.4258,0.0967,0.8977,0.0288,0.0665,0.1462,0.9866,0.0728,0.0375,0.0979,0.9918,0.1868,-0.0592,0.0064,0.9806,0.1872,-0.2814,0.098,0.936,-0.2115,-0.3922,-0.0607,0.8932,-0.3649,-0.1524,-0.008,0.9184,0.3983,0.6377,0.0308,0.6586,-0.3223,0.1637,0.2313,0.9032,-0.1888,0.0688,0.0046,0.9796,0.0495,-0.3894,0.2242,0.892,-0.2003,-0.049,-0.1492,0.9671,0.2419,-0.0815,-0.0717,0.9642,0.153,-0.0809,0.0964,0.9802,-0.1108,-0.0634,-0.2322,0.9642,0.3309,-0.123,-0.0484,0.9344,0.0403,-0.0604,0.0571,0.9957],[0.0929,0.8922,-0.0057,0.0541,0.4737,0.1088,0.8723,0.0045,0.0902,0.1606,0.9829,0.0568,0.0529,0.1066,0.9913,0.1839,-0.0649,0.0083,0.9808,0.175,-0.3052,0.1014,0.9305,-0.2539,-0.3708,-0.0555,0.8916,-0.3573,-0.1488,-0.0079,0.922,0.3837,0.5788,0.023,0.7192,-0.3591,0.1771,0.2478,0.8822,-0.203,0.0755,0.0049,0.9762,0.0026,-0.3798,0.1782,0.9077,-0.1843,-0.0626,-0.164,0.9671,0.2445,-0.0809,-0.0731,0.9635,0.1535,-0.1164,0.1098,0.9751,-0.0845,-0.076,-0.2459,0.9626,0.3463,-0.1304,-0.0432,0.928,0.0502,-0.0741,0.0574,0.9943],[0.1008,0.8916,-0.0016,0.0493,0.5164,0.119,0.8466,-0.0161,0.1098,0.1699,0.9792,0.0433,0.066,0.1123,0.9905,0.1792,-0.0676,0.0083,0.9815,0.1616,-0.3162,0.0924,0.9303,-0.2804,-0.332,-0.0572,0.8988,-0.3643,-0.1521,-0.008,0.9188,0.3221,0.5419,0.0014,0.7762,-0.3927,0.219,0.2372,0.8611,-0.2059,0.0769,0.0049,0.9755,-0.0226,-0.352,0.1399,0.9252,-0.1662,-0.075,-0.1764,0.9673,0.2444,-0.0799,-0.0734,0.9636,0.1536,-0.1499,0.1229,0.9689,-0.0585,-0.094,-0.2532,0.9611,0.3544,-0.1309,-0.0423,0.9249,0.0648,-0.0834,0.0563,0.9928],[0.1102,0.8919,0.0023,0.0447,0.5541,0.1247,0.8219,-0.0345,0.1259,0.1732,0.9762,0.0314,0.077,0.114,0.99,0.1745,-0.0689,0.0086,0.9822,0.1482,-0.3202,0.0825,0.9321,-0.2912,-0.2963,-0.0498,0.9083,-0.3809,-0.16,-0.0084,0.9106,0.2344,0.5389,-0.0313,0.8085,-0.4264,0.2476,0.24,0.8363,-0.2056,0.0768,0.0049,0.9756,-0.0072,-0.2993,0.1087,0.9479,-0.1494,-0.0871,-0.1837,0.9677,0.2445,-0.0793,-0.0731,0.9636,0.1524,-0.1799,0.1347,0.9624,-0.0334,-0.1123,-0.255,0.9598,0.3568,-0.1304,-0.0417,0.9241,0.0849,-0.0888,0.0563,0.9908],[0.1194,0.8931,0.0058,0.0431,0.5836,0.1242,0.8014,-0.0516,0.1398,0.1733,0.9735,0.0202,0.0866,0.1139,0.9895,0.1704,-0.0689,0.0078,0.9829,0.139,-0.3202,0.0734,0.9342,-0.2911,-0.2765,-0.0223,0.9156,-0.3986,-0.1685,-0.0087,0.9015,0.1371,0.5655,-0.0679,0.8104,-0.4459,0.2813,0.2334,0.817,-0.2173,0.0823,0.0052,0.9726,0.0191,-0.2674,0.0795,0.9601,-0.1381,-0.0949,-0.1847,0.9684,0.2438,-0.0789,-0.0726,0.9639,0.1507,-0.2063,0.1449,0.9559,-0.0153,-0.1268,-0.2505,0.9597,0.3547,-0.129,-0.041,0.9251,0.1077,-0.0928,0.0602,0.988],[0.1288,0.8951,0.0096,0.0426,0.608,0.1193,0.7837,-0.0679,0.1516,0.1722,0.971,0.0095,0.0949,0.1132,0.989,0.1676,-0.0687,0.0041,0.9835,0.1365,-0.3233,0.0665,0.934,-0.2885,-0.2755,0.0204,0.9168,-0.4084,-0.1731,-0.0089,0.8962,-0.0488,-0.6022,0.1,-0.7906,-0.457,0.3049,0.2335,0.8023,-0.235,0.0906,0.0055,0.9678,0.0505,-0.2447,0.0442,0.9673,-0.1296,-0.1,-0.1808,0.9698,0.2418,-0.0785,-0.072,0.9645,0.1485,-0.231,0.154,0.9491,-0.0001,-0.14,-0.2406,0.9605,0.3473,-0.1267,-0.0409,0.9283,0.1307,-0.0989,0.0639,0.9844],[0.1379,0.8979,0.0135,0.0411,0.6278,0.1127,0.769,-0.0807,0.1589,0.1673,0.9697,0.0011,0.1002,0.1098,0.9889,0.1666,-0.0693,0.0033,0.9836,0.1338,-0.3266,0.0618,0.9336,-0.2889,-0.2756,0.0631,0.9146,-0.4147,-0.1762,-0.009,0.8927,0.0045,-0.6276,0.1225,-0.7688,-0.4716,0.3235,0.24,0.7844,-0.247,0.0963,0.0057,0.9642,0.0697,-0.2302,0.0068,0.9706,-0.1213,-0.1022,-0.1743,0.9718,0.2392,-0.0831,-0.0709,0.9648,0.1434,-0.2471,0.1592,0.945,0.0148,-0.1497,-0.2266,0.9623,0.3358,-0.1243,-0.0411,0.9328,0.1536,-0.1081,0.0695,0.9797],[0.1455,0.9009,0.0173,0.0394,0.6424,0.105,0.7581,-0.0919,0.1628,0.1621,0.9689,-0.0063,0.1032,0.1061,0.989,0.167,-0.07,0.0047,0.9835,0.1322,-0.3278,0.056,0.9338,-0.2884,-0.2736,0.0996,0.9122,-0.4148,-0.1762,-0.009,0.8927,-0.0316,0.6403,-0.1415,0.7543,-0.4832,0.3972,0.1879,0.7572,-0.231,0.0888,0.0054,0.9689,0.0149,-0.2817,-0.0365,0.9587,-0.1156,-0.1012,-0.1656,0.9742,0.2364,-0.0877,-0.0694,0.9652,0.1385,-0.2474,0.1589,0.9457,0.0265,-0.1551,-0.2107,0.9648,0.3237,-0.122,-0.0417,0.9373,0.1741,-0.118,0.0744,0.9748],[0.152,0.9036,0.021,0.0372,0.6529,0.0978,0.7501,-0.1005,0.1649,0.1573,0.9685,-0.0121,0.105,0.1027,0.9891,0.1663,-0.0702,0.0068,0.9835,0.1346,-0.3255,0.0515,0.9345,-0.2768,-0.2641,0.1313,0.9145,-0.4322,-0.1846,-0.0093,0.8826,-0.0382,0.6502,-0.1472,0.7444,-0.4798,0.4414,0.161,0.741,-0.2395,0.0928,0.0056,0.9664,-0.021,-0.3065,-0.0754,0.9487,-0.1107,-0.0997,-0.1564,0.9764,0.2337,-0.0916,-0.0683,0.9656,0.1339,-0.2484,0.1583,0.9462,0.0365,-0.1591,-0.1959,0.9669,0.3117,-0.12,-0.0425,0.9416,0.1916,-0.126,0.0796,0.9701],[0.1572,0.9058,0.0245,0.034,0.6589,0.0921,0.7458,-0.1053,0.1663,0.1535,0.9683,-0.0153,0.1062,0.1001,0.9892,0.1655,-0.07,0.0091,0.9837,0.1322,-0.3215,0.0481,0.9364,-0.2627,-0.2528,0.1576,0.9177,-0.4538,-0.1949,-0.0098,0.8694,-0.0389,0.658,-0.1398,0.7389,-0.4802,0.4649,0.1561,0.7272,-0.2444,0.0951,0.0057,0.965,-0.0477,-0.3065,-0.0984,0.9456,-0.1063,-0.0971,-0.1475,0.9785,0.2331,-0.0945,-0.067,0.9655,0.1274,-0.2489,0.1571,0.9472,0.045,-0.1622,-0.1843,0.9683,0.3014,-0.1181,-0.0432,0.9452,0.2064,-0.1298,0.0822,0.9663],[0.1609,0.9074,0.0275,0.031,0.6618,0.0864,0.7441,-0.1084,0.1674,0.1498,0.9684,-0.0173,0.1072,0.0974,0.9893,0.1638,-0.0693,0.0122,0.984,0.1301,-0.314,0.0448,0.9394,-0.2504,-0.2444,0.1805,0.9192,-0.4792,-0.2071,-0.0103,0.8529,-0.0341,0.6682,-0.1155,0.7342,-0.4847,0.4742,0.1641,0.7164,-0.2478,0.0967,0.0058,0.964,-0.0669,-0.2966,-0.1031,0.9471,-0.1039,-0.0938,-0.139,0.9804,0.2337,-0.0948,-0.0662,0.9654,0.1207,-0.2493,0.1564,0.9481,0.05,-0.1658,-0.1748,0.9693,0.2934,-0.1167,-0.0436,0.9478,0.2173,-0.1309,0.0844,0.9636],[0.1634,0.9085,0.0299,0.0283,0.6641,0.0814,0.7426,-0.11,0.1676,0.1473,0.9686,-0.0183,0.1076,0.0954,0.9894,0.1623,-0.0688,0.0138,0.9842,0.1264,-0.3095,0.042,0.9415,-0.2529,-0.229,0.1796,0.9227,-0.5009,-0.2175,-0.0107,0.8377,-0.0088,0.6651,-0.0827,0.7421,-0.4851,0.4733,0.1724,0.7148,-0.261,0.103,0.006,0.9598,-0.0789,-0.2884,-0.0906,0.9499,-0.1031,-0.0912,-0.1318,0.9817,0.2358,-0.0951,-0.0654,0.9649,0.1152,-0.2496,0.1548,0.9489,0.0529,-0.1705,-0.1673,0.9696,0.2881,-0.116,-0.0442,0.9495,0.225,-0.1324,0.0853,0.9615],[0.1648,0.9093,0.0317,0.0263,0.6661,0.0775,0.7414,-0.1108,0.1675,0.1452,0.9688,-0.0189,0.1076,0.0939,0.9896,0.1608,-0.0683,0.0144,0.9845,0.1251,-0.306,0.0378,0.943,-0.2541,-0.2152,0.1739,0.9268,-0.5259,-0.2296,-0.0112,0.8189,0.0205,0.6579,-0.0385,0.7518,-0.4862,0.4666,0.1832,0.7158,-0.2724,0.1084,0.0062,0.9561,-0.0898,-0.2822,-0.0646,0.9529,-0.1037,-0.0894,-0.126,0.9825,0.2382,-0.0954,-0.0649,0.9643,0.1141,-0.2504,0.1501,0.9496,0.0542,-0.1747,-0.1614,0.9698,0.2846,-0.1148,-0.0449,0.9507,0.2316,-0.1353,0.0861,0.9595],[0.1653,0.9096,0.0332,0.0255,0.668,0.0745,0.74,-0.1113,0.167,0.1429,0.9692,-0.0192,0.1074,0.0923,0.9897,0.1601,-0.0676,0.0146,0.9847,0.1227,-0.3025,0.0343,0.9446,-0.258,-0.2074,0.1648,0.9291,-0.545,-0.2389,-0.0115,0.8036,0.0492,0.6442,0.0108,0.7632,-0.4871,0.4563,0.1956,0.7185,-0.2803,0.1121,0.0064,0.9533,-0.1032,-0.2764,-0.0295,0.955,-0.1047,-0.0877,-0.1222,0.9831,0.2395,-0.0956,-0.0641,0.964,0.1119,-0.2507,0.1501,0.9498,0.0536,-0.1778,-0.1572,0.97,0.2835,-0.1141,-0.0456,0.9511,0.2358,-0.1379,0.087,0.958],[0.165,0.9097,0.0345,0.0261,0.6695,0.0717,0.7389,-0.1116,0.1667,0.1403,0.9696,-0.0194,0.1072,0.0905,0.9899,0.1593,-0.067,0.0143,0.9849,0.1203,-0.2997,0.0319,0.9459,-0.2614,-0.2022,0.1539,0.9312,-0.5629,-0.2475,-0.0119,0.7885,0.079,0.6255,0.0611,0.7738,-0.4873,0.4478,0.2048,0.7212,-0.2871,0.1154,0.0065,0.9509,-0.1202,-0.2739,0.0067,0.9542,-0.1073,-0.0857,-0.1195,0.9833,0.2408,-0.0959,-0.0636,0.9637,0.1103,-0.2509,0.1499,0.95,0.0512,-0.1795,-0.1537,0.9703,0.2839,-0.1139,-0.0463,0.951,0.2372,-0.1413,0.0876,0.9571],[0.1643,0.9097,0.0354,0.0266,0.6713,0.0696,0.7374,-0.1111,0.1658,0.1382,0.9701,-0.0191,0.1066,0.0889,0.9901,0.1579,-0.0662,0.0135,0.9851,0.1186,-0.2972,0.0307,0.9469,-0.2668,-0.201,0.1418,0.9318,-0.5752,-0.2535,-0.0121,0.7777,0.1061,0.6036,0.1068,0.7829,-0.4879,0.4375,0.2151,0.724,-0.292,0.1177,0.0066,0.9491,-0.1354,-0.269,0.0428,0.9526,-0.1096,-0.0844,-0.1174,0.9834,0.2418,-0.096,-0.0631,0.9635,0.1092,-0.2511,0.1497,0.9501,0.0498,-0.1801,-0.1502,0.9708,0.2838,-0.1136,-0.047,0.951,0.237,-0.1452,0.0888,0.9565],[0.1635,0.9098,0.0361,0.0271,0.673,0.0687,0.7359,-0.1102,0.1645,0.1362,0.9707,-0.0185,0.1058,0.0875,0.9904,0.1569,-0.0655,0.0129,0.9854,0.1166,-0.2943,0.0276,0.9482,-0.2748,-0.2063,0.1305,0.93,-0.5794,-0.2555,-0.0122,0.7738,0.1264,0.5827,0.145,0.7896,-0.4897,0.4222,0.2295,0.7275,-0.2941,0.1187,0.0067,0.9484,-0.1436,-0.2598,0.0784,0.9517,-0.111,-0.084,-0.1163,0.9834,0.2419,-0.0961,-0.063,0.9635,0.1091,-0.2512,0.1493,0.9501,0.0493,-0.1799,-0.1478,0.9713,0.2836,-0.1138,-0.0475,0.951,0.2368,-0.1472,0.09,0.9561],[0.1624,0.91,0.0366,0.0277,0.6739,0.0676,0.7352,-0.1094,0.1634,0.1348,0.9712,-0.0179,0.1051,0.0866,0.9905,0.1565,-0.0645,0.0122,0.9855,0.1147,-0.2905,0.0238,0.9497,-0.2828,-0.2143,0.1213,0.927,-0.5782,-0.255,-0.0122,0.7749,0.1394,0.5664,0.1727,0.7937,-0.4871,0.4036,0.2458,0.7345,-0.3028,0.1228,0.0068,0.9451,-0.1397,-0.2504,0.1075,0.952,-0.1125,-0.0833,-0.1152,0.9834,0.2415,-0.0961,-0.063,0.9636,0.1093,-0.2513,0.1487,0.9502,0.0484,-0.1788,-0.1459,0.9718,0.2833,-0.1158,-0.0479,0.9508,0.2358,-0.1473,0.0893,0.9564],[0.1611,0.9103,0.0369,0.0284,0.6742,0.0669,0.7349,-0.1082,0.1622,0.1338,0.9716,-0.0172,0.1042,0.086,0.9907,0.1561,-0.0633,0.0116,0.9856,0.1129,-0.2858,0.0209,0.9514,-0.2805,-0.2165,0.117,0.9278,-0.5804,-0.256,-0.0122,0.773,0.1443,0.5575,0.1872,0.7958,-0.484,0.4031,0.2443,0.7373,-0.3049,0.1238,0.0069,0.9443,-0.1483,-0.2539,0.1179,0.9485,-0.1137,-0.0818,-0.1142,0.9835,0.2405,-0.0961,-0.0632,0.9638,0.11,-0.2513,0.1481,0.9502,0.0469,-0.1776,-0.145,0.9722,0.2837,-0.1171,-0.0479,0.9505,0.2355,-0.1474,0.0886,0.9565],[0.1597,0.9105,0.0373,0.0292,0.674,0.0665,0.7352,-0.107,0.1614,0.1326,0.9721,-0.0164,0.1036,0.0854,0.9908,0.1557,-0.0625,0.0108,0.9858,0.112,-0.2832,0.0199,0.9523,-0.2772,-0.2178,0.1133,0.9289,-0.583,-0.2573,-0.0122,0.7705,0.1484,0.5543,0.1925,0.796,-0.4808,0.4032,0.2412,0.7403,-0.3064,0.1245,0.0069,0.9437,-0.1525,-0.2579,0.1206,0.9464,-0.1147,-0.08,-0.1135,0.9836,0.2392,-0.096,-0.0636,0.9641,0.1109,-0.2513,0.1474,0.9502,0.0444,-0.1765,-0.1448,0.9726,0.2853,-0.1173,-0.0477,0.9501,0.2354,-0.1484,0.0883,0.9564],[0.1583,0.9107,0.0377,0.0296,0.6735,0.0666,0.7356,-0.1053,0.1602,0.1317,0.9726,-0.0153,0.1027,0.0849,0.991,0.155,-0.0617,0.0098,0.9859,0.1119,-0.2807,0.0182,0.9531,-0.2717,-0.2173,0.11,0.9311,-0.5875,-0.2595,-0.0123,0.7664,0.1521,0.555,0.1919,0.795,-0.4772,0.4035,0.2381,0.7435,-0.3071,0.1248,0.0069,0.9434,-0.1538,-0.2605,0.1188,0.9457,-0.1153,-0.0785,-0.1129,0.9838,0.2382,-0.0959,-0.0638,0.9643,0.1117,-0.2514,0.1467,0.9502,0.0425,-0.1754,-0.1447,0.9729,0.2869,-0.117,-0.0475,0.9496,0.2352,-0.1496,0.0882,0.9563],[0.1568,0.9109,0.0382,0.0298,0.6726,0.0665,0.7364,-0.1037,0.1588,0.131,0.9731,-0.0143,0.1017,0.0846,0.9911,0.1543,-0.0609,0.0087,0.9861,0.1117,-0.2782,0.0169,0.9538,-0.2657,-0.2163,0.1065,0.9334,-0.5911,-0.2612,-0.0124,0.763,0.1544,0.5562,0.1881,0.7946,-0.4727,0.4035,0.2358,0.7471,-0.3076,0.1251,0.0069,0.9433,-0.1543,-0.2618,0.1152,0.9457,-0.1159,-0.0777,-0.1123,0.9838,0.2375,-0.0958,-0.0641,0.9645,0.1126,-0.2514,0.1458,0.9502,0.0407,-0.1739,-0.1444,0.9733,0.2883,-0.1172,-0.0475,0.9492,0.2348,-0.1504,0.0875,0.9563],[0.1554,0.9111,0.0386,0.0301,0.671,0.0665,0.7379,-0.102,0.1575,0.1306,0.9735,-0.0132,0.1007,0.0844,0.9912,0.1542,-0.0601,0.0081,0.9862,0.1096,-0.2752,0.0148,0.955,-0.2594,-0.2157,0.1014,0.9359,-0.5939,-0.2626,-0.0125,0.7603,0.1563,0.5559,0.1851,0.7952,-0.4685,0.4032,0.2336,0.7506,-0.307,0.1248,0.0069,0.9435,-0.1553,-0.2629,0.1123,0.9456,-0.1166,-0.077,-0.1118,0.9839,0.2367,-0.0957,-0.0645,0.9647,0.1135,-0.2515,0.1447,0.9502,0.0388,-0.172,-0.1445,0.9737,0.2896,-0.1177,-0.0474,0.9487,0.2336,-0.1501,0.0864,0.9568],[0.154,0.9112,0.0392,0.0302,0.6689,0.0666,0.7397,-0.1002,0.156,0.1298,0.9741,-0.012,0.0996,0.084,0.9914,0.1533,-0.0591,0.0076,0.9864,0.1082,-0.2712,0.0137,0.9563,-0.2522,-0.2152,0.0975,0.9384,-0.5976,-0.2644,-0.0125,0.7569,0.1589,0.555,0.1837,0.7956,-0.4638,0.4029,0.2317,0.7542,-0.3071,0.1249,0.0069,0.9434,-0.1579,-0.2647,0.1102,0.9449,-0.1173,-0.0762,-0.1112,0.9839,0.2363,-0.0956,-0.0647,0.9648,0.1143,-0.2516,0.1437,0.9503,0.0372,-0.1703,-0.1446,0.974,0.2907,-0.1181,-0.0476,0.9483,0.2321,-0.149,0.085,0.9574],[0.1525,0.9113,0.0399,0.0306,0.6663,0.0666,0.7421,-0.0982,0.1545,0.1289,0.9746,-0.0107,0.0986,0.0835,0.9916,0.1524,-0.0582,0.0074,0.9866,0.1066,-0.2674,0.0121,0.9576,-0.2465,-0.2164,0.0943,0.94,-0.5982,-0.2646,-0.0125,0.7563,0.1596,0.5538,0.1831,0.7964,-0.459,0.4018,0.2309,0.758,-0.3063,0.1245,0.0069,0.9437,-0.1612,-0.2654,0.1104,0.9441,-0.1181,-0.0753,-0.1106,0.9839,0.2356,-0.0955,-0.0651,0.9649,0.1152,-0.2516,0.1425,0.9503,0.0349,-0.1685,-0.1452,0.9743,0.2921,-0.1184,-0.0476,0.9479,0.2302,-0.1478,0.0837,0.9582],[0.151,0.9115,0.0405,0.0309,0.6633,0.0665,0.7447,-0.096,0.153,0.1281,0.9752,-0.0093,0.0975,0.0831,0.9917,0.1515,-0.0574,0.0067,0.9868,0.1046,-0.2642,0.0105,0.9587,-0.2428,-0.2182,0.0901,0.9409,-0.5957,-0.2635,-0.0125,0.7587,0.1591,0.5517,0.1822,0.7982,-0.4538,0.4011,0.2299,0.7618,-0.3055,0.1241,0.0069,0.944,-0.1647,-0.2663,0.1108,0.9432,-0.119,-0.0744,-0.1098,0.984,0.2349,-0.0953,-0.0656,0.9651,0.1162,-0.2517,0.1414,0.9503,0.032,-0.1672,-0.146,0.9745,0.2939,-0.1183,-0.0474,0.9473,0.2291,-0.1466,0.082,0.9588],[0.1496,0.9118,0.0411,0.0309,0.6605,0.0664,0.7473,-0.0937,0.1514,0.128,0.9757,-0.0078,0.0963,0.0831,0.9918,0.1502,-0.0564,0.0056,0.987,0.1033,-0.261,0.0079,0.9598,-0.2391,-0.2209,0.0849,0.9417,-0.593,-0.2621,-0.0124,0.7612,0.1581,0.5498,0.1819,0.7998,-0.4475,0.4016,0.2265,0.7662,-0.3054,0.124,0.0069,0.9441,-0.1687,-0.2683,0.1104,0.942,-0.1193,-0.0735,-0.1087,0.9841,0.2338,-0.0952,-0.066,0.9654,0.1172,-0.2518,0.1402,0.9504,0.0298,-0.166,-0.1462,0.9748,0.2951,-0.1178,-0.0474,0.947,0.2283,-0.1458,0.0808,0.9592],[0.1482,0.9122,0.0418,0.031,0.6575,0.0658,0.75,-0.0921,0.1497,0.1275,0.9761,-0.0068,0.0951,0.0829,0.992,0.1494,-0.0553,0.0053,0.9872,0.1018,-0.2561,0.0054,0.9613,-0.2338,-0.2225,0.0796,0.9431,-0.59,-0.2607,-0.0124,0.7641,0.1562,0.5475,0.1802,0.8021,-0.4412,0.4025,0.2233,0.7704,-0.3045,0.1236,0.0069,0.9444,-0.1731,-0.2705,0.1096,0.9407,-0.1201,-0.0725,-0.1074,0.9843,0.2328,-0.0951,-0.0664,0.9656,0.1182,-0.2519,0.1391,0.9504,0.0273,-0.1641,-0.1461,0.9752,0.2959,-0.1177,-0.0473,0.9467,0.2276,-0.1447,0.0793,0.9597]];
const MOCAP_PUTT = [[0,0.9024,0,0.1296,0.0308,0.0023,0.9911,0.121,0.0266,0.0267,0.9919,0.1338,0.0156,0.0164,0.9908,0.1708,0.0097,0.0188,0.9851,0.2008,0.0703,0.0237,0.9768,-0.105,-0.3592,-0.1771,0.9103,-0.4212,-0.1793,-0.0091,0.889,0.3051,0.4038,0.0972,0.857,-0.2928,0.1405,0.2144,0.9212,-0.1955,0.072,0.0047,0.978,0.1652,-0.2496,0.0318,0.9536,-0.3328,0.0232,-0.0138,0.9426,0.2423,0.0048,0.0544,0.9687,0.1555,-0.0192,-0.0573,0.986,0.3375,0.0493,0.028,-0.9396,-0.2429,-0.0452,-0.0053,-0.969,0.1618,0.0539,0.0213,0.9851],[-0.0002,0.9024,-0.0001,0.1296,0.0305,0.0023,0.9911,0.1211,0.026,0.0263,0.992,0.1338,0.0155,0.0163,0.9908,0.1708,0.0099,0.0186,0.9851,0.2003,0.071,0.0239,0.9769,-0.105,-0.3599,-0.1771,0.91,-0.4212,-0.1793,-0.0091,0.889,0.3045,0.4047,0.0983,0.8567,-0.2925,0.1405,0.214,0.9214,-0.1964,0.0724,0.0047,0.9778,0.166,-0.2496,0.0326,0.9535,-0.3328,0.0233,-0.0136,0.9426,0.2423,0.005,0.0544,0.9687,0.1555,-0.0192,-0.0575,0.986,0.3376,0.0493,0.0278,-0.9396,-0.2429,-0.0455,-0.0054,-0.969,0.1619,0.0539,0.0211,0.9851],[-0.0004,0.9023,-0.0002,0.1296,0.03,0.0021,0.9911,0.1211,0.0254,0.026,0.992,0.1337,0.0153,0.0162,0.9908,0.171,0.0102,0.0184,0.9851,0.1992,0.0717,0.0242,0.977,-0.105,-0.3602,-0.1768,0.9099,-0.4212,-0.1793,-0.0091,0.889,0.3034,0.4056,0.0977,0.8567,-0.2927,0.1402,0.2141,0.9213,-0.1967,0.0725,0.0048,0.9778,0.1668,-0.2486,0.0318,0.9536,-0.333,0.0235,-0.0131,0.9425,0.2426,0.0053,0.0544,0.9686,0.1554,-0.0192,-0.0576,0.986,0.3377,0.0493,0.0275,-0.9395,-0.243,-0.0458,-0.0056,-0.9689,0.1621,0.0539,0.0209,0.9851],[-0.0005,0.9022,-0.0003,0.1296,0.0294,0.0019,0.9911,0.1213,0.0247,0.0256,0.992,0.1338,0.0151,0.0161,0.9908,0.1711,0.0105,0.0184,0.985,0.1978,0.0728,0.0242,0.9772,-0.1051,-0.3605,-0.1758,0.91,-0.421,-0.1792,-0.0091,0.8892,0.3014,0.4066,0.0953,0.8571,-0.2926,0.1406,0.2143,0.9212,-0.1975,0.0729,0.0048,0.9776,0.1677,-0.2481,0.0294,0.9537,-0.3333,0.0237,-0.0126,0.9425,0.243,0.0056,0.0545,0.9685,0.1552,-0.0193,-0.0578,0.986,0.3379,0.0492,0.027,-0.9395,-0.2429,-0.0461,-0.0058,-0.9689,0.1622,0.0538,0.0206,0.9851],[-0.0007,0.9022,-0.0004,0.1296,0.0287,0.0015,0.9912,0.1214,0.0237,0.0251,0.992,0.1337,0.0147,0.016,0.9908,0.1711,0.0108,0.0185,0.985,0.1968,0.0744,0.0241,0.9773,-0.1051,-0.3601,-0.1747,0.9104,-0.4209,-0.1791,-0.0091,0.8892,0.2997,0.4071,0.0913,0.858,-0.2926,0.1417,0.2144,0.9211,-0.198,0.0732,0.0048,0.9774,0.1681,-0.2482,0.0256,0.9537,-0.3336,0.0239,-0.0119,0.9424,0.2435,0.006,0.0545,0.9684,0.1549,-0.0193,-0.058,0.986,0.338,0.0489,0.0264,-0.9395,-0.2428,-0.0465,-0.0059,-0.9689,0.1624,0.0538,0.0205,0.985],[-0.0008,0.9021,-0.0005,0.1296,0.0278,0.001,0.9912,0.1216,0.0227,0.0246,0.992,0.1338,0.0144,0.0159,0.9908,0.1711,0.0111,0.0185,0.985,0.1962,0.0757,0.0243,0.9773,-0.1055,-0.3603,-0.173,0.9106,-0.4206,-0.179,-0.0091,0.8894,0.2984,0.4072,0.0867,0.8589,-0.293,0.1418,0.215,0.9208,-0.1977,0.073,0.0048,0.9775,0.1674,-0.248,0.0214,0.954,-0.3338,0.0242,-0.0111,0.9423,0.244,0.0065,0.0546,0.9682,0.1547,-0.0194,-0.0581,0.9861,0.338,0.0483,0.0255,-0.9396,-0.2426,-0.0466,-0.0056,-0.969,0.1627,0.0538,0.0205,0.985],[-0.0009,0.9021,-0.0005,0.1296,0.0267,0.0005,0.9912,0.1218,0.0214,0.0239,0.992,0.1338,0.014,0.0158,0.9908,0.1711,0.0114,0.0187,0.985,0.1957,0.0775,0.0244,0.9773,-0.1062,-0.3607,-0.1721,0.9105,-0.4196,-0.1785,-0.0091,0.89,0.2982,0.406,0.0826,0.8599,-0.2926,0.1417,0.2152,0.9209,-0.1985,0.0734,0.0048,0.9773,0.1664,-0.2495,0.0181,0.9538,-0.334,0.0245,-0.0102,0.9422,0.2444,0.007,0.0547,0.9681,0.1544,-0.0194,-0.0583,0.9861,0.3379,0.048,0.0246,-0.9396,-0.2421,-0.0472,-0.0057,-0.9691,0.163,0.0538,0.0203,0.9849],[-0.001,0.9022,-0.0005,0.1296,0.0255,-0.0001,0.9912,0.1219,0.0195,0.0232,0.9921,0.1338,0.0133,0.0157,0.9908,0.1709,0.0119,0.0189,0.985,0.1956,0.0802,0.024,0.9771,-0.1075,-0.3614,-0.1713,0.9102,-0.4186,-0.178,-0.0091,0.8905,0.2996,0.4044,0.08,0.8604,-0.2927,0.1422,0.2145,0.9209,-0.1981,0.0732,0.0048,0.9774,0.1638,-0.2525,0.0166,0.9535,-0.3341,0.0248,-0.0092,0.9422,0.2448,0.0077,0.0549,0.968,0.1541,-0.0195,-0.0586,0.9861,0.3377,0.0476,0.0235,-0.9398,-0.2414,-0.0478,-0.0058,-0.9692,0.1635,0.0538,0.0202,0.9849],[-0.001,0.9022,-0.0005,0.1297,0.0241,-0.0008,0.9913,0.1221,0.0173,0.0224,0.9921,0.1338,0.0126,0.0155,0.9908,0.1707,0.0125,0.0193,0.9851,0.1954,0.0837,0.0235,0.9769,-0.109,-0.3627,-0.1708,0.9096,-0.4178,-0.1777,-0.0091,0.8909,0.3022,0.4026,0.0792,0.8604,-0.2933,0.1415,0.2142,0.9209,-0.1974,0.0729,0.0048,0.9776,0.1611,-0.2551,0.0167,0.9532,-0.3343,0.0254,-0.008,0.9421,0.2453,0.0083,0.0548,0.9678,0.1538,-0.0195,-0.0587,0.9862,0.3375,0.0475,0.0224,-0.9399,-0.2405,-0.0487,-0.0061,-0.9694,0.1641,0.0538,0.0199,0.9848],[-0.0009,0.9022,-0.0004,0.1298,0.0225,-0.0016,0.9913,0.1222,0.0153,0.0215,0.9922,0.1338,0.0118,0.0154,0.9908,0.1706,0.013,0.0199,0.9851,0.1948,0.0872,0.023,0.9767,-0.1108,-0.364,-0.1712,0.9088,-0.4165,-0.177,-0.009,0.8917,0.3051,0.4003,0.0794,0.8605,-0.2937,0.1413,0.2129,0.9211,-0.1967,0.0725,0.0048,0.9778,0.1582,-0.2588,0.0179,0.9527,-0.3346,0.0258,-0.0068,0.942,0.2459,0.0092,0.055,0.9677,0.1535,-0.0195,-0.0589,0.9862,0.3373,0.0471,0.0212,-0.94,-0.2396,-0.0495,-0.0062,-0.9696,0.1647,0.0539,0.0197,0.9847],[-0.0009,0.9023,-0.0004,0.1299,0.0208,-0.0024,0.9913,0.1224,0.0128,0.0206,0.9922,0.1338,0.011,0.0152,0.9908,0.1703,0.0136,0.0204,0.9851,0.194,0.0911,0.0222,0.9765,-0.1119,-0.3651,-0.1714,0.9082,-0.4158,-0.1767,-0.009,0.8921,0.3067,0.3993,0.08,0.8603,-0.2947,0.1412,0.2122,0.921,-0.1951,0.0718,0.0047,0.9781,0.1562,-0.2604,0.0191,0.9526,-0.3348,0.0261,-0.0055,0.9419,0.2465,0.0104,0.0553,0.9675,0.1531,-0.0196,-0.0592,0.9862,0.3371,0.0466,0.0202,-0.9401,-0.2387,-0.0494,-0.0066,-0.9698,0.1654,0.0548,0.0193,0.9845],[-0.0008,0.9023,-0.0004,0.13,0.0191,-0.0033,0.9913,0.1225,0.01,0.0196,0.9922,0.1338,0.01,0.0151,0.9908,0.1701,0.0143,0.0209,0.9851,0.1936,0.0951,0.0214,0.9762,-0.1124,-0.3657,-0.1713,0.9079,-0.4154,-0.1765,-0.009,0.8923,0.3064,0.3999,0.0802,0.8601,-0.2956,0.1413,0.2119,0.9207,-0.194,0.0713,0.0047,0.9784,0.156,-0.2601,0.0195,0.9527,-0.3352,0.0267,-0.0042,0.9418,0.2473,0.0113,0.0554,0.9673,0.1526,-0.0197,-0.0593,0.9863,0.3369,0.0462,0.0191,-0.9402,-0.2377,-0.0494,-0.0071,-0.9701,0.1661,0.0558,0.0187,0.9844],[-0.0007,0.9023,-0.0003,0.1301,0.0173,-0.0041,0.9913,0.1226,0.0074,0.0184,0.9923,0.1338,0.009,0.0148,0.9909,0.1697,0.0149,0.0209,0.9852,0.1928,0.0984,0.0209,0.9761,-0.1123,-0.3659,-0.1711,0.9079,-0.4154,-0.1765,-0.009,0.8923,0.3048,0.4012,0.0803,0.8601,-0.2985,0.1437,0.2114,0.9195,-0.1873,0.0681,0.0046,0.9799,0.1525,-0.2584,0.0199,0.9537,-0.3355,0.0273,-0.0028,0.9417,0.248,0.0122,0.0553,0.9671,0.1521,-0.0197,-0.0594,0.9864,0.3367,0.0461,0.0183,-0.9403,-0.2367,-0.0494,-0.0078,-0.9703,0.1668,0.057,0.0179,0.9842],[-0.0005,0.9023,-0.0003,0.1302,0.0157,-0.0049,0.9914,0.1228,0.005,0.0175,0.9923,0.1338,0.0082,0.0146,0.9909,0.1695,0.0155,0.0212,0.9852,0.1922,0.1017,0.0204,0.9759,-0.1122,-0.3658,-0.1713,0.9079,-0.4153,-0.1765,-0.009,0.8923,0.3029,0.4022,0.0802,0.8603,-0.2997,0.1442,0.2114,0.9191,-0.185,0.067,0.0045,0.9804,0.1522,-0.2561,0.0197,0.9544,-0.3357,0.0277,-0.0016,0.9416,0.2486,0.0132,0.0555,0.9669,0.1517,-0.0197,-0.0595,0.9864,0.3364,0.0461,0.0175,-0.9404,-0.2357,-0.0494,-0.0086,-0.9705,0.1675,0.0581,0.0172,0.984],[-0.0004,0.9024,-0.0003,0.1303,0.0142,-0.0055,0.9914,0.1229,0.0035,0.0167,0.9923,0.1338,0.0077,0.0145,0.9909,0.1693,0.0159,0.0219,0.9852,0.1921,0.1047,0.0201,0.9756,-0.1123,-0.3663,-0.1717,0.9076,-0.4145,-0.1761,-0.009,0.8928,0.3008,0.4026,0.0804,0.8608,-0.2997,0.1447,0.2105,0.9192,-0.1853,0.0672,0.0045,0.9804,0.1524,-0.2557,0.0197,0.9545,-0.3359,0.0281,-0.0006,0.9415,0.2491,0.0141,0.0556,0.9668,0.1513,-0.0198,-0.0596,0.9865,0.3362,0.0461,0.0169,-0.9405,-0.2348,-0.0493,-0.0094,-0.9707,0.1682,0.0591,0.0165,0.9838],[-0.0003,0.9024,-0.0002,0.1304,0.0129,-0.006,0.9914,0.123,0.0022,0.0162,0.9923,0.1338,0.0073,0.0144,0.9909,0.1692,0.0163,0.0222,0.9852,0.1923,0.1071,0.0201,0.9753,-0.1125,-0.3669,-0.1721,0.9073,-0.4141,-0.1759,-0.009,0.893,0.2997,0.4028,0.0809,0.861,-0.2994,0.1444,0.2099,0.9195,-0.1863,0.0676,0.0045,0.9802,0.1529,-0.2553,0.0199,0.9545,-0.336,0.0284,0.0003,0.9414,0.2494,0.0148,0.0557,0.9667,0.151,-0.0198,-0.0597,0.9865,0.336,0.0459,0.0163,-0.9406,-0.234,-0.0493,-0.0098,-0.9709,0.1688,0.06,0.016,0.9837],[-0.0002,0.9024,-0.0002,0.1304,0.012,-0.0064,0.9914,0.1231,0.0012,0.0157,0.9923,0.1338,0.007,0.0143,0.9909,0.1691,0.0166,0.0225,0.9852,0.1922,0.1091,0.0198,0.9751,-0.1128,-0.3673,-0.1725,0.907,-0.4137,-0.1757,-0.009,0.8933,0.2993,0.4025,0.0816,0.8613,-0.2995,0.1444,0.2094,0.9196,-0.1862,0.0676,0.0045,0.9802,0.1524,-0.2553,0.0206,0.9546,-0.3361,0.0287,0.0009,0.9414,0.2497,0.0152,0.0556,0.9666,0.1508,-0.0198,-0.0597,0.9866,0.3359,0.0457,0.0158,-0.9407,-0.2334,-0.0494,-0.0099,-0.9711,0.1692,0.0604,0.0159,0.9836],[-0.0001,0.9025,-0.0001,0.1304,0.0114,-0.0066,0.9914,0.1232,0.0006,0.0154,0.9923,0.1339,0.0068,0.0142,0.9909,0.1691,0.0168,0.0227,0.9852,0.1924,0.1105,0.0199,0.9749,-0.113,-0.3678,-0.1728,0.9067,-0.4134,-0.1756,-0.009,0.8934,0.2993,0.4022,0.0824,0.8613,-0.2999,0.1447,0.2089,0.9195,-0.1852,0.0671,0.0045,0.9804,0.1512,-0.2554,0.0214,0.9547,-0.3362,0.0289,0.0013,0.9414,0.2499,0.0155,0.0557,0.9666,0.1506,-0.0199,-0.0597,0.9866,0.3358,0.0458,0.0156,-0.9407,-0.2331,-0.0494,-0.0103,-0.9711,0.1694,0.061,0.0155,0.9835],[0,0.9025,-0.0001,0.1304,0.0113,-0.0066,0.9914,0.1231,0.0004,0.0153,0.9923,0.1339,0.0067,0.0142,0.9909,0.1691,0.0169,0.0229,0.9852,0.1928,0.1113,0.02,0.9747,-0.1133,-0.3677,-0.1734,0.9066,-0.4132,-0.1754,-0.009,0.8936,0.2998,0.4015,0.0829,0.8614,-0.2997,0.1447,0.2084,0.9197,-0.1856,0.0673,0.0045,0.9803,0.151,-0.256,0.022,0.9546,-0.3362,0.0289,0.0013,0.9414,0.25,0.0155,0.0556,0.9665,0.1505,-0.0198,-0.0596,0.9866,0.3358,0.0457,0.0156,-0.9407,-0.2331,-0.0494,-0.0103,-0.9711,0.1694,0.0609,0.0156,0.9835],[0,0.9024,-0.0001,0.1304,0.0117,-0.0065,0.9914,0.1231,0.0007,0.0157,0.9923,0.1338,0.0068,0.0144,0.9909,0.1691,0.0169,0.023,0.9852,0.1932,0.1114,0.0205,0.9746,-0.1136,-0.3676,-0.1739,0.9065,-0.4129,-0.1753,-0.009,0.8937,0.3001,0.4011,0.0831,0.8615,-0.2992,0.1449,0.2078,0.9199,-0.1864,0.0677,0.0046,0.9801,0.1511,-0.2568,0.0221,0.9543,-0.3361,0.0289,0.0011,0.9414,0.25,0.0152,0.0555,0.9665,0.1505,-0.0198,-0.0595,0.9866,0.3358,0.0459,0.0159,-0.9407,-0.2334,-0.0496,-0.0103,-0.9711,0.1692,0.0607,0.0156,0.9836],[0,0.9024,0,0.1303,0.0124,-0.0061,0.9914,0.123,0.0014,0.0162,0.9923,0.1338,0.0071,0.0145,0.9909,0.1691,0.0168,0.0231,0.9852,0.1936,0.1113,0.0211,0.9745,-0.1135,-0.3677,-0.1739,0.9065,-0.4131,-0.1754,-0.009,0.8936,0.3003,0.4015,0.083,0.8613,-0.2988,0.145,0.2076,0.9201,-0.1871,0.068,0.0046,0.98,0.1516,-0.2574,0.0221,0.9541,-0.336,0.0287,0.0005,0.9414,0.2498,0.0149,0.0554,0.9666,0.1506,-0.0198,-0.0594,0.9866,0.3359,0.0462,0.0163,-0.9406,-0.2339,-0.0497,-0.0101,-0.9709,0.1688,0.0602,0.0159,0.9837],[0,0.9024,0,0.1303,0.0136,-0.0056,0.9914,0.123,0.0024,0.0168,0.9923,0.1338,0.0074,0.0147,0.9909,0.1691,0.0168,0.0232,0.9852,0.1941,0.111,0.0217,0.9744,-0.1132,-0.3676,-0.1735,0.9066,-0.4138,-0.1758,-0.009,0.8932,0.3005,0.4022,0.0831,0.8608,-0.2982,0.1454,0.2076,0.9202,-0.1881,0.0685,0.0046,0.9798,0.1522,-0.2578,0.022,0.9539,-0.3359,0.0284,-0.0004,0.9415,0.2495,0.0143,0.0553,0.9667,0.1508,-0.0198,-0.0592,0.9866,0.3361,0.0466,0.0171,-0.9405,-0.2347,-0.0497,-0.01,-0.9707,0.1682,0.0597,0.0161,0.9838],[0,0.9023,0.0001,0.1302,0.0151,-0.0048,0.9914,0.1229,0.0041,0.0177,0.9922,0.1338,0.008,0.0149,0.9909,0.1692,0.0166,0.0235,0.9852,0.1946,0.1106,0.0224,0.9744,-0.1129,-0.3672,-0.1737,0.9068,-0.4144,-0.176,-0.009,0.8929,0.3014,0.4021,0.0834,0.8605,-0.2971,0.1462,0.2071,0.9206,-0.1898,0.0693,0.0046,0.9794,0.1527,-0.2595,0.0221,0.9533,-0.3357,0.028,-0.0016,0.9416,0.2491,0.0135,0.0552,0.9668,0.1511,-0.0197,-0.059,0.9866,0.3364,0.0467,0.0179,-0.9404,-0.2358,-0.0499,-0.0093,-0.9705,0.1674,0.0586,0.0169,0.984],[0,0.9023,0.0001,0.1301,0.0169,-0.0039,0.9913,0.1226,0.0067,0.019,0.9923,0.1338,0.0089,0.0152,0.9909,0.1693,0.0164,0.0237,0.9851,0.1959,0.1099,0.024,0.9742,-0.1126,-0.3666,-0.1744,0.9069,-0.4149,-0.1763,-0.009,0.8926,0.3032,0.4012,0.084,0.8603,-0.2957,0.1458,0.2071,0.9211,-0.1917,0.0702,0.0047,0.9789,0.1532,-0.2606,0.0223,0.9529,-0.3354,0.0273,-0.0031,0.9417,0.2485,0.0127,0.0551,0.967,0.1515,-0.0197,-0.0589,0.9865,0.3367,0.047,0.0191,-0.9402,-0.237,-0.05,-0.0087,-0.9702,0.1665,0.0575,0.0176,0.9842],[0,0.9022,0.0002,0.13,0.0191,-0.0027,0.9913,0.1222,0.01,0.0201,0.9922,0.1338,0.0101,0.0154,0.9908,0.1695,0.016,0.0239,0.9851,0.1968,0.1085,0.0253,0.9741,-0.1122,-0.3665,-0.1748,0.9069,-0.4155,-0.1765,-0.009,0.8923,0.3049,0.4006,0.0851,0.8598,-0.294,0.1448,0.2075,0.9217,-0.1946,0.0716,0.0047,0.9783,0.1546,-0.2619,0.023,0.9523,-0.335,0.0267,-0.0049,0.9418,0.2478,0.0115,0.0548,0.9672,0.1519,-0.0196,-0.0585,0.9865,0.3369,0.0474,0.0205,-0.9401,-0.2384,-0.05,-0.008,-0.9698,0.1654,0.0563,0.0184,0.9844],[0,0.9022,0.0004,0.1297,0.0216,-0.0014,0.9913,0.1225,0.0131,0.0222,0.9921,0.1341,0.0111,0.0159,0.9908,0.1697,0.0156,0.0237,0.9851,0.1977,0.1065,0.0255,0.9741,-0.1116,-0.3651,-0.1752,0.9075,-0.4175,-0.1775,-0.0091,0.8911,0.3068,0.4004,0.0861,0.8591,-0.2907,0.1434,0.2082,0.9228,-0.2022,0.0751,0.0049,0.9765,0.1595,-0.2628,0.0225,0.9513,-0.3343,0.0258,-0.0071,0.9421,0.2467,0.0101,0.0548,0.9675,0.1525,-0.0195,-0.0582,0.9864,0.337,0.0481,0.0222,-0.94,-0.2398,-0.05,-0.0074,-0.9695,0.1643,0.0551,0.0191,0.9847],[-0.0001,0.9023,0.0005,0.1295,0.0247,0.0001,0.9913,0.1224,0.0166,0.0244,0.992,0.1342,0.0123,0.0164,0.9907,0.1697,0.015,0.0239,0.9851,0.1983,0.104,0.0256,0.9743,-0.1106,-0.3642,-0.1748,0.9081,-0.4192,-0.1783,-0.0091,0.8902,0.3075,0.4016,0.0868,0.8583,-0.2891,0.1443,0.2086,0.9231,-0.2048,0.0764,0.0049,0.9758,0.1615,-0.2634,0.0222,0.9508,-0.3334,0.0249,-0.0094,0.9424,0.2453,0.0084,0.0546,0.9679,0.1534,-0.0194,-0.0579,0.9863,0.337,0.0489,0.024,-0.9399,-0.2413,-0.0497,-0.0065,-0.9692,0.163,0.0538,0.0201,0.9849],[-0.0002,0.9024,0.0007,0.1292,0.0283,0.0016,0.9912,0.1219,0.0208,0.0269,0.992,0.1342,0.0136,0.0169,0.9907,0.1698,0.0143,0.0236,0.9851,0.1988,0.0999,0.027,0.9746,-0.1092,-0.3626,-0.1744,0.9089,-0.4212,-0.1793,-0.0091,0.889,0.3085,0.4026,0.0871,0.8574,-0.2881,0.1453,0.2094,0.9231,-0.2059,0.0769,0.0049,0.9755,0.1631,-0.2637,0.0219,0.9505,-0.3324,0.0238,-0.0121,0.9427,0.2436,0.0064,0.0545,0.9683,0.1544,-0.0193,-0.0576,0.9861,0.3369,0.0497,0.0266,-0.9398,-0.2427,-0.0477,-0.0061,-0.9689,0.1618,0.0538,0.0205,0.9851],[-0.0003,0.9025,0.0009,0.129,0.0322,0.0032,0.9911,0.1214,0.0249,0.0296,0.9919,0.1342,0.0149,0.0176,0.9907,0.1702,0.0134,0.0236,0.985,0.1997,0.0955,0.0279,0.9748,-0.1078,-0.3604,-0.174,0.91,-0.4235,-0.1804,-0.0092,0.8877,0.31,0.4035,0.0879,0.8564,-0.287,0.1457,0.2109,0.923,-0.2082,0.078,0.005,0.975,0.166,-0.2635,0.0219,0.95,-0.3315,0.0229,-0.0148,0.9431,0.2417,0.0039,0.054,0.9688,0.1554,-0.0192,-0.0572,0.986,0.3369,0.0506,0.0292,-0.9397,-0.2441,-0.0452,-0.0055,-0.9687,0.1606,0.0539,0.0209,0.9853],[-0.0005,0.9026,0.0011,0.1289,0.0365,0.0049,0.991,0.1208,0.0295,0.0325,0.9917,0.1341,0.0164,0.0183,0.9907,0.17,0.0122,0.0238,0.9851,0.2013,0.0902,0.0279,0.975,-0.1073,-0.3599,-0.173,0.9105,-0.4245,-0.1809,-0.0092,0.8871,0.3115,0.4043,0.0896,0.8553,-0.2867,0.1461,0.212,0.9228,-0.2097,0.0787,0.005,0.9746,0.1678,-0.2645,0.0231,0.9494,-0.3306,0.0216,-0.0178,0.9434,0.2398,0.0015,0.054,0.9693,0.1566,-0.019,-0.057,0.9858,0.3369,0.0515,0.0321,-0.9396,-0.2457,-0.0426,-0.005,-0.9684,0.1592,0.0539,0.0214,0.9855],[-0.0006,0.9026,0.0013,0.1289,0.0408,0.0066,0.9908,0.1199,0.0342,0.0353,0.9916,0.134,0.0178,0.0188,0.9906,0.17,0.0109,0.0237,0.9851,0.2028,0.0841,0.0275,0.9752,-0.1072,-0.3589,-0.1723,0.9111,-0.4258,-0.1815,-0.0092,0.8864,0.315,0.404,0.0921,0.8538,-0.286,0.1483,0.2117,0.9227,-0.2113,0.0794,0.005,0.9742,0.1678,-0.2687,0.0256,0.9481,-0.3298,0.0202,-0.0208,0.9436,0.238,-0.001,0.0539,0.9698,0.1577,-0.0189,-0.0567,0.9857,0.3371,0.0523,0.0351,-0.9394,-0.2475,-0.0398,-0.0043,-0.9681,0.1577,0.0539,0.0221,0.9858],[-0.0007,0.9026,0.0014,0.1289,0.0452,0.0084,0.9906,0.1194,0.0391,0.0384,0.9913,0.1341,0.0193,0.0195,0.9906,0.1701,0.0095,0.0236,0.9851,0.2046,0.0775,0.0263,0.9754,-0.1081,-0.358,-0.172,0.9114,-0.4274,-0.1823,-0.0093,0.8854,0.3198,0.4026,0.0951,0.8524,-0.2858,0.1477,0.2125,0.9227,-0.2138,0.0806,0.0051,0.9735,0.1687,-0.271,0.0283,0.9472,-0.3291,0.0191,-0.0239,0.9438,0.2364,-0.0038,0.0534,0.9702,0.1587,-0.0188,-0.0561,0.9856,0.3373,0.0529,0.0381,-0.9391,-0.2496,-0.0368,-0.0035,-0.9677,0.1561,0.054,0.0228,0.986],[-0.0007,0.9025,0.0016,0.1289,0.0496,0.0102,0.9904,0.1189,0.045,0.0415,0.991,0.1342,0.0213,0.0203,0.9905,0.1696,0.0078,0.0241,0.9852,0.2057,0.0707,0.0254,0.9757,-0.1098,-0.3599,-0.1718,0.9104,-0.4266,-0.1818,-0.0092,0.8859,0.3231,0.4,0.0983,0.852,-0.2854,0.1466,0.2118,0.9232,-0.2167,0.082,0.0051,0.9728,0.167,-0.2754,0.0316,0.9462,-0.3284,0.0172,-0.0273,0.944,0.2346,-0.0059,0.0539,0.9706,0.1598,-0.0187,-0.0561,0.9854,0.3377,0.0536,0.0412,-0.9388,-0.2516,-0.0338,-0.0028,-0.9672,0.1545,0.0541,0.0236,0.9862],[-0.0007,0.9025,0.0016,0.1289,0.0539,0.012,0.9901,0.1186,0.0495,0.0445,0.9907,0.1344,0.0228,0.021,0.9904,0.1696,0.0064,0.0243,0.9852,0.2064,0.0648,0.0244,0.976,-0.1109,-0.361,-0.1715,0.9099,-0.4264,-0.1818,-0.0092,0.886,0.3264,0.3957,0.1024,0.8523,-0.2843,0.1466,0.211,0.9237,-0.2196,0.0834,0.0052,0.972,0.1632,-0.2801,0.0353,0.9453,-0.3279,0.016,-0.0305,0.9441,0.2331,-0.0085,0.0535,0.9709,0.1609,-0.0185,-0.0556,0.9852,0.3381,0.0545,0.0444,-0.9385,-0.2536,-0.0312,-0.0022,-0.9668,0.153,0.0542,0.0242,0.9864],[-0.0005,0.9024,0.0016,0.1291,0.058,0.0138,0.9898,0.1183,0.0536,0.0474,0.9904,0.1346,0.0241,0.0218,0.9904,0.1697,0.005,0.024,0.9852,0.2072,0.0577,0.0248,0.9763,-0.1119,-0.361,-0.1721,0.9097,-0.4264,-0.1818,-0.0092,0.886,0.3308,0.3886,0.1064,0.8534,-0.2828,0.1464,0.2103,0.9243,-0.2224,0.0847,0.0053,0.9713,0.1572,-0.2851,0.0388,0.9447,-0.3274,0.0148,-0.0336,0.9442,0.2315,-0.0108,0.0533,0.9713,0.162,-0.0184,-0.0552,0.9851,0.3385,0.0554,0.0474,-0.9381,-0.2554,-0.0288,-0.0017,-0.9664,0.1517,0.0542,0.0249,0.9866],[-0.0003,0.9024,0.0016,0.1294,0.0617,0.0154,0.9896,0.1179,0.0574,0.0502,0.9901,0.1347,0.0253,0.0226,0.9903,0.1698,0.0038,0.0244,0.9852,0.2091,0.0526,0.0254,0.9761,-0.113,-0.3621,-0.1719,0.9092,-0.4255,-0.1813,-0.0092,0.8866,0.334,0.3823,0.1096,0.8546,-0.2808,0.146,0.2096,0.9251,-0.2259,0.0864,0.0053,0.9703,0.1514,-0.2904,0.0417,0.9439,-0.327,0.0133,-0.0365,0.9442,0.2298,-0.0126,0.0533,0.9717,0.1631,-0.0183,-0.0549,0.9849,-0.339,-0.0563,-0.0503,0.9378,0.2568,0.0266,0.0012,0.9661,0.1506,0.0543,0.0257,0.9868],[0,0.9024,0.0016,0.1297,0.0651,0.0168,0.9893,0.1175,0.0611,0.053,0.9898,0.1348,0.0265,0.0233,0.9902,0.1698,0.0026,0.0246,0.9852,0.2101,0.0474,0.0251,0.9762,-0.1143,-0.3634,-0.1712,0.9086,-0.4249,-0.1811,-0.0092,0.8869,0.3364,0.3776,0.1111,0.8555,-0.2793,0.1461,0.2088,0.9258,-0.2288,0.0877,0.0054,0.9695,0.1464,-0.2952,0.043,0.9432,-0.3266,0.0115,-0.0394,0.9443,0.228,-0.0139,0.0539,0.9721,0.1642,-0.0182,-0.0548,0.9847,-0.3394,-0.0574,-0.053,0.9374,0.2579,0.0249,0.001,0.9659,0.1498,0.0544,0.0262,0.9869],[0.0003,0.9025,0.0015,0.1302,0.0679,0.018,0.989,0.1169,0.0648,0.0552,0.9895,0.1349,0.0277,0.0239,0.9902,0.1696,0.0016,0.0246,0.9852,0.211,0.0427,0.0257,0.9762,-0.1157,-0.3645,-0.1702,0.9082,-0.4243,-0.1808,-0.0092,0.8872,0.3382,0.375,0.1114,0.8559,-0.2785,0.1465,0.2081,0.9261,-0.231,0.0888,0.0054,0.9689,0.1436,-0.299,0.0433,0.9424,-0.3263,0.01,-0.0418,0.9443,0.2263,-0.015,0.0542,0.9724,0.1652,-0.0181,-0.0547,0.9846,-0.3397,-0.0583,-0.0553,0.9371,0.2586,0.0235,0.0008,0.9657,0.1492,0.0545,0.0267,0.9869],[0.0007,0.9026,0.0015,0.1306,0.0702,0.0189,0.9888,0.1166,0.0677,0.057,0.9892,0.135,0.0286,0.0243,0.9901,0.1695,0.0009,0.0248,0.9852,0.2113,0.0395,0.0258,0.9763,-0.1171,-0.3648,-0.1695,0.908,-0.4242,-0.1807,-0.0092,0.8873,0.3396,0.3739,0.1114,0.8558,-0.2786,0.147,0.2078,0.9261,-0.2326,0.0895,0.0055,0.9684,0.1428,-0.3012,0.0434,0.9418,-0.326,0.0089,-0.0438,0.9443,0.2247,-0.0161,0.0544,0.9728,0.1661,-0.018,-0.0545,0.9844,-0.3399,-0.0592,-0.0571,0.9368,0.2589,0.0224,0.0007,0.9657,0.1488,0.0545,0.0272,0.987],[0.001,0.9027,0.0016,0.1309,0.0721,0.0196,0.9886,0.1164,0.07,0.0586,0.989,0.1351,0.0293,0.0247,0.9901,0.1693,0.0004,0.0251,0.9852,0.2113,0.0381,0.0257,0.9763,-0.1186,-0.3643,-0.1698,0.908,-0.4241,-0.1807,-0.0092,0.8874,0.3414,0.3725,0.1117,0.8557,-0.2792,0.1471,0.2077,0.9259,-0.2336,0.09,0.0055,0.9682,0.1431,-0.3025,0.0437,0.9413,-0.3257,0.0083,-0.0453,0.9444,0.2235,-0.0172,0.0544,0.973,0.1669,-0.0179,-0.0542,0.9843,-0.34,-0.0597,-0.0586,0.9367,0.259,0.0212,0.0006,0.9656,0.1485,0.0546,0.0277,0.987],[0.0014,0.9028,0.0017,0.1311,0.0738,0.0201,0.9884,0.1162,0.0719,0.0598,0.9888,0.1352,0.0299,0.025,0.99,0.1692,0,0.0256,0.9852,0.2108,0.0368,0.0261,0.9765,-0.1199,-0.3639,-0.1703,0.9079,-0.4236,-0.1804,-0.0092,0.8876,0.3427,0.3711,0.1124,0.8557,-0.2798,0.1468,0.2078,0.9257,-0.2344,0.0904,0.0055,0.9679,0.1436,-0.3035,0.0445,0.9409,-0.3254,0.0078,-0.0465,0.9444,0.2226,-0.0181,0.0544,0.9732,0.1674,-0.0178,-0.0539,0.9843,-0.3399,-0.0603,-0.0598,0.9366,0.2591,0.0204,0.0005,0.9656,0.1482,0.0547,0.0281,0.987],[0.0018,0.9028,0.0018,0.1312,0.0751,0.0204,0.9883,0.1162,0.0733,0.0608,0.9887,0.1354,0.0303,0.0253,0.99,0.169,-0.0004,0.026,0.9853,0.2108,0.0356,0.0262,0.9765,-0.1208,-0.3635,-0.1706,0.9078,-0.4237,-0.1805,-0.0092,0.8876,0.343,0.3699,0.1126,0.8561,-0.2804,0.1467,0.2079,0.9256,-0.2347,0.0905,0.0055,0.9678,0.1437,-0.3045,0.0452,0.9405,-0.3252,0.0073,-0.0475,0.9444,0.2221,-0.0188,0.0543,0.9733,0.1677,-0.0178,-0.0536,0.9842,-0.3398,-0.0611,-0.0609,0.9365,0.2594,0.0199,0.0006,0.9656,0.1478,0.0547,0.0283,0.9871],[0.0022,0.9028,0.002,0.1313,0.0762,0.0207,0.9882,0.1161,0.0742,0.0615,0.9886,0.1354,0.0306,0.0255,0.99,0.169,-0.0008,0.0261,0.9853,0.2101,0.0338,0.0266,0.9767,-0.1212,-0.3633,-0.1707,0.9079,-0.4238,-0.1805,-0.0092,0.8875,0.3432,0.3689,0.1129,0.8563,-0.2803,0.147,0.2077,0.9256,-0.2355,0.0909,0.0055,0.9676,0.1436,-0.3059,0.0458,0.9401,-0.3252,0.0069,-0.0484,0.9444,0.2221,-0.0194,0.0542,0.9733,0.1677,-0.0177,-0.0532,0.9842,-0.3397,-0.0612,-0.0617,0.9365,0.2598,0.0192,0.0003,0.9655,0.1474,0.0548,0.0288,0.9871],[0.0027,0.9027,0.0022,0.1314,0.0771,0.0209,0.9881,0.116,0.0748,0.0622,0.9885,0.1354,0.0308,0.0257,0.99,0.169,-0.0012,0.0258,0.9853,0.2086,0.0309,0.0268,0.9771,-0.1214,-0.3629,-0.171,0.9079,-0.4239,-0.1806,-0.0092,0.8875,0.3435,0.3683,0.1129,0.8565,-0.2793,0.1482,0.2068,0.9259,-0.237,0.0916,0.0055,0.9672,0.1433,-0.308,0.0458,0.9394,-0.3252,0.0064,-0.0491,0.9443,0.2222,-0.0197,0.0542,0.9733,0.1676,-0.0176,-0.053,0.9843,-0.3398,-0.0614,-0.0624,0.9364,0.2602,0.0186,0,0.9654,0.1469,0.0549,0.0293,0.9872],[0.0032,0.9026,0.0023,0.1315,0.0777,0.021,0.988,0.116,0.0755,0.0628,0.9884,0.1354,0.0311,0.0259,0.99,0.1688,-0.0016,0.0258,0.9853,0.2072,0.0289,0.0269,0.9775,-0.1218,-0.3631,-0.1712,0.9077,-0.4234,-0.1803,-0.0092,0.8878,0.3436,0.3682,0.1127,0.8566,-0.2775,0.1499,0.2052,0.9265,-0.2397,0.0929,0.0056,0.9664,0.1432,-0.3109,0.0453,0.9385,-0.3254,0.0059,-0.0496,0.9443,0.2225,-0.0198,0.0543,0.9732,0.1674,-0.0176,-0.0528,0.9843,-0.3398,-0.0615,-0.0629,0.9364,0.2605,0.0183,-0.0001,0.9653,0.1466,0.055,0.0297,0.9872],[0.0037,0.9026,0.0024,0.1317,0.078,0.0209,0.988,0.1162,0.0761,0.0631,0.9883,0.1355,0.0314,0.026,0.9899,0.1687,-0.0018,0.0261,0.9853,0.2061,0.0284,0.0275,0.9777,-0.1223,-0.3629,-0.1715,0.9077,-0.4233,-0.1803,-0.0092,0.8879,0.3438,0.3681,0.1123,0.8566,-0.2765,0.1517,0.2039,0.9268,-0.2413,0.0936,0.0056,0.9659,0.143,-0.3131,0.0446,0.9378,-0.3256,0.0057,-0.0499,0.9442,0.2227,-0.0199,0.0543,0.9732,0.1673,-0.0176,-0.0525,0.9843,-0.3399,-0.0616,-0.0632,0.9363,0.2605,0.0181,-0.0002,0.9653,0.1465,0.055,0.03,0.9872],[0.0041,0.9026,0.0025,0.132,0.0781,0.0208,0.988,0.1164,0.0764,0.0631,0.9882,0.1356,0.0315,0.026,0.9899,0.1685,-0.0018,0.0264,0.9854,0.2055,0.0289,0.0275,0.9778,-0.1227,-0.3622,-0.1715,0.9079,-0.4236,-0.1804,-0.0092,0.8877,0.344,0.368,0.1116,0.8566,-0.2768,0.1528,0.2036,0.9266,-0.2414,0.0937,0.0056,0.9659,0.1432,-0.314,0.044,0.9375,-0.3258,0.0057,-0.05,0.9441,0.2227,-0.0199,0.0542,0.9732,0.1673,-0.0175,-0.0522,0.9844,-0.3399,-0.0618,-0.0633,0.9363,0.2601,0.0182,-0.0002,0.9654,0.1466,0.0551,0.0303,0.9872],[0.0044,0.9028,0.0025,0.1323,0.0781,0.0205,0.9879,0.1166,0.0765,0.063,0.9882,0.1357,0.0315,0.026,0.9899,0.1683,-0.0017,0.0266,0.9854,0.2053,0.0299,0.027,0.9779,-0.1231,-0.3619,-0.1707,0.9081,-0.424,-0.1806,-0.0092,0.8874,0.3441,0.3686,0.1106,0.8564,-0.2775,0.1537,0.2036,0.9262,-0.2411,0.0936,0.0056,0.966,0.1437,-0.3148,0.0434,0.9372,-0.326,0.0058,-0.0499,0.944,0.2225,-0.02,0.054,0.9732,0.1675,-0.0175,-0.0519,0.9844,-0.3398,-0.062,-0.0633,0.9363,0.2595,0.0182,-0.0001,0.9656,0.1469,0.0551,0.0304,0.9871],[0.0047,0.9029,0.0026,0.1325,0.0782,0.0203,0.9879,0.1168,0.0763,0.0631,0.9882,0.1358,0.0314,0.026,0.9899,0.1682,-0.0016,0.0268,0.9854,0.2053,0.0304,0.026,0.9779,-0.1233,-0.3617,-0.1698,0.9084,-0.4244,-0.1808,-0.0092,0.8872,0.3443,0.3692,0.1095,0.8562,-0.2783,0.1543,0.204,0.9258,-0.2407,0.0934,0.0056,0.9661,0.1441,-0.3152,0.0426,0.9371,-0.326,0.0058,-0.0499,0.944,0.222,-0.0201,0.0541,0.9733,0.1677,-0.0175,-0.0518,0.9843,-0.3396,-0.0623,-0.0632,0.9364,0.2587,0.0183,0.0001,0.9658,0.1472,0.0551,0.0305,0.9871],[0.005,0.9031,0.0027,0.1328,0.0783,0.02,0.9878,0.117,0.076,0.0632,0.9882,0.1358,0.0312,0.026,0.9899,0.1681,-0.0017,0.0269,0.9854,0.2055,0.0306,0.0252,0.9779,-0.1232,-0.3615,-0.1689,0.9086,-0.425,-0.1811,-0.0092,0.8868,0.3446,0.3693,0.1087,0.8562,-0.2785,0.1552,0.2042,0.9255,-0.2406,0.0933,0.0056,0.9661,0.1437,-0.3162,0.042,0.9368,-0.3259,0.0057,-0.05,0.9441,0.2215,-0.0202,0.0542,0.9734,0.1679,-0.0174,-0.0517,0.9843,-0.3394,-0.0626,-0.0632,0.9364,0.2579,0.0183,0.0002,0.966,0.1476,0.0552,0.0306,0.987],[0.0053,0.9032,0.0028,0.1329,0.0786,0.0199,0.9878,0.1171,0.0759,0.0632,0.9882,0.1359,0.0311,0.026,0.9899,0.1681,-0.0017,0.027,0.9854,0.2054,0.0306,0.0251,0.9779,-0.1229,-0.3611,-0.1687,0.9089,-0.4256,-0.1814,-0.0092,0.8865,0.345,0.3682,0.1084,0.8565,-0.2784,0.155,0.2047,0.9255,-0.2409,0.0935,0.0056,0.966,0.1432,-0.3166,0.0417,0.9367,-0.3259,0.0059,-0.05,0.9441,0.2212,-0.0205,0.0539,0.9735,0.1681,-0.0174,-0.0513,0.9843,-0.3392,-0.0627,-0.0633,0.9365,0.2574,0.0182,0.0002,0.9661,0.1477,0.0552,0.0308,0.987],[0.0055,0.9032,0.0029,0.133,0.0789,0.0199,0.9878,0.1171,0.076,0.0632,0.9882,0.1359,0.0312,0.026,0.9899,0.1679,-0.0019,0.0274,0.9854,0.2051,0.0305,0.0251,0.978,-0.1228,-0.3614,-0.1687,0.9088,-0.4253,-0.1813,-0.0092,0.8866,0.3454,0.367,0.1087,0.8569,-0.2777,0.1551,0.2044,0.9258,-0.2416,0.0938,0.0056,0.9658,0.142,-0.3181,0.042,0.9364,-0.3257,0.0055,-0.0503,0.9441,0.2209,-0.0205,0.0541,0.9736,0.1682,-0.0173,-0.0514,0.9843,-0.339,-0.0629,-0.0635,0.9365,0.2572,0.018,0.0001,0.9662,0.1477,0.0553,0.031,0.987],[0.0057,0.9032,0.003,0.1329,0.0793,0.02,0.9877,0.1171,0.076,0.0633,0.9882,0.1358,0.0312,0.026,0.9899,0.1677,-0.0019,0.0275,0.9854,0.2048,0.0304,0.0252,0.978,-0.1228,-0.3623,-0.1686,0.9084,-0.4245,-0.1808,-0.0092,0.8871,0.3453,0.3668,0.1091,0.8569,-0.2767,0.1551,0.204,0.9262,-0.2426,0.0942,0.0057,0.9655,0.1412,-0.3192,0.0421,0.9362,-0.3256,0.0056,-0.0505,0.9441,0.221,-0.0209,0.0539,0.9736,0.1682,-0.0173,-0.0511,0.9843,-0.3389,-0.0629,-0.0637,0.9366,0.2574,0.0178,0,0.9661,0.1475,0.0553,0.0312,0.987],[0.0059,0.9032,0.0032,0.1327,0.0797,0.02,0.9877,0.1173,0.0759,0.0634,0.9882,0.1359,0.0312,0.0261,0.9899,0.1675,-0.0019,0.0276,0.9855,0.2043,0.0306,0.0251,0.9781,-0.1224,-0.3623,-0.1687,0.9085,-0.425,-0.1811,-0.0092,0.8868,0.3453,0.3665,0.1093,0.857,-0.2763,0.1549,0.204,0.9263,-0.243,0.0944,0.0057,0.9654,0.1412,-0.3193,0.0423,0.9361,-0.3255,0.0052,-0.0508,0.9442,0.2212,-0.0209,0.0541,0.9735,0.1681,-0.0173,-0.0512,0.9843,-0.3387,-0.0629,-0.0639,0.9366,0.2577,0.0175,-0.0003,0.9661,0.1471,0.0553,0.0314,0.9871],[0.0059,0.9031,0.0033,0.1325,0.0801,0.0201,0.9877,0.1174,0.0758,0.0636,0.9881,0.1359,0.0311,0.0261,0.9899,0.1675,-0.0018,0.0278,0.9855,0.2043,0.0313,0.0249,0.9781,-0.1222,-0.3625,-0.1687,0.9084,-0.425,-0.1811,-0.0092,0.8869,0.3451,0.3668,0.1095,0.8569,-0.2763,0.1548,0.204,0.9263,-0.2428,0.0944,0.0057,0.9655,0.1413,-0.3191,0.0425,0.9362,-0.3253,0.0049,-0.0511,0.9442,0.2215,-0.0211,0.0543,0.9734,0.168,-0.0173,-0.0512,0.9843,-0.3385,-0.0629,-0.0641,0.9367,0.2581,0.0171,-0.0005,0.966,0.1468,0.0554,0.0316,0.9871],[0.0059,0.9031,0.0034,0.1322,0.0806,0.0201,0.9877,0.1175,0.0757,0.0637,0.9881,0.1359,0.0311,0.0262,0.9899,0.1675,-0.0018,0.0279,0.9855,0.2043,0.0317,0.0245,0.9781,-0.1221,-0.3622,-0.169,0.9085,-0.425,-0.1811,-0.0092,0.8868,0.3451,0.3666,0.1098,0.857,-0.2762,0.1548,0.204,0.9264,-0.243,0.0944,0.0057,0.9654,0.1415,-0.3189,0.0425,0.9362,-0.325,0.0048,-0.0513,0.9443,0.2216,-0.0215,0.0543,0.9734,0.1679,-0.0173,-0.0512,0.9843,-0.3382,-0.0629,-0.0642,0.9368,0.2584,0.0167,-0.0007,0.9659,0.1465,0.0554,0.0317,0.9871]];
const MOCAP_PUTT2 = [[0,0.9024,0,0.1296,0.0646,-0.0022,0.9895,0.121,0.0266,0.0267,0.9919,0.1338,0.0156,0.0164,0.9908,0.1708,0.0097,0.0188,0.9851,0.2008,0.0703,0.0237,0.9768,-0.105,-0.3592,-0.1771,0.9103,-0.4212,-0.1793,-0.0091,0.889,0.3051,0.4038,0.0972,0.857,-0.2928,0.1405,0.2144,0.9212,-0.1955,0.072,0.0047,0.978,0.1652,-0.2496,0.0318,0.9536,-0.3328,0.0232,-0.0138,0.9426,0.2423,0.0048,0.0544,0.9687,0.1555,-0.0192,-0.0573,0.986,-0.3375,-0.0493,-0.028,0.9396,0.2429,0.0452,0.0053,0.969,0.1618,0.0539,0.0213,0.9851],[-0.0008,0.9025,0.0002,0.1296,0.0637,-0.0024,0.9895,0.1212,0.0266,0.0265,0.9919,0.1339,0.0156,0.0163,0.9907,0.1707,0.01,0.0182,0.9851,0.2013,0.0706,0.0231,0.9767,-0.1043,-0.3615,-0.1756,0.9097,-0.4225,-0.1799,-0.0092,0.8883,0.3035,0.4078,0.0986,0.8555,-0.2916,0.141,0.2136,0.9216,-0.1978,0.0731,0.0048,0.9775,0.1671,-0.2497,0.0322,0.9532,-0.3326,0.024,-0.0128,0.9427,0.2421,0.0049,0.0542,0.9687,0.1555,-0.0192,-0.0577,0.986,-0.3374,-0.0485,-0.027,0.9397,0.2425,0.0452,0.005,0.9691,0.1621,0.0539,0.021,0.9851],[-0.0015,0.9026,0.0004,0.1297,0.0625,-0.0027,0.9896,0.1212,0.0256,0.0263,0.992,0.1338,0.0153,0.0163,0.9908,0.1705,0.0103,0.018,0.9851,0.2013,0.0719,0.0218,0.9766,-0.1043,-0.3651,-0.1726,0.9089,-0.4229,-0.1801,-0.0092,0.8881,0.3021,0.4121,0.0973,0.8541,-0.2897,0.1419,0.2124,0.9224,-0.2012,0.0747,0.0048,0.9767,0.1682,-0.2525,0.0313,0.9524,-0.3325,0.0246,-0.0116,0.9427,0.2419,0.0053,0.0543,0.9688,0.1555,-0.0193,-0.0582,0.9859,-0.3372,-0.0474,-0.0256,0.9399,0.2419,0.0452,0.0044,0.9692,0.1624,0.0538,0.0209,0.985],[-0.0021,0.9027,0.0007,0.1299,0.0609,-0.0033,0.9896,0.1209,0.0234,0.0255,0.9921,0.1336,0.0146,0.0163,0.9908,0.1706,0.0109,0.0175,0.9851,0.201,0.0742,0.021,0.9765,-0.1048,-0.3669,-0.1704,0.9085,-0.4228,-0.1801,-0.0092,0.8881,0.3038,0.4133,0.0935,0.8533,-0.288,0.143,0.2116,0.923,-0.203,0.0755,0.0049,0.9762,0.1671,-0.2572,0.0287,0.9514,-0.3324,0.0251,-0.0102,0.9427,0.2418,0.0061,0.0544,0.9688,0.1553,-0.0194,-0.0588,0.9859,-0.337,-0.0465,-0.0241,0.9401,0.241,0.0456,0.0041,0.9694,0.1629,0.0539,0.0206,0.985],[-0.0027,0.9029,0.001,0.13,0.0586,-0.0042,0.9898,0.1208,0.0206,0.0244,0.9922,0.1334,0.0137,0.0162,0.9908,0.1705,0.0116,0.0174,0.9851,0.2008,0.0773,0.0199,0.9764,-0.1068,-0.3681,-0.1691,0.908,-0.4216,-0.1795,-0.0091,0.8888,0.3086,0.4106,0.0872,0.8536,-0.2868,0.1416,0.2117,0.9235,-0.2049,0.0764,0.0049,0.9758,0.1654,-0.263,0.024,0.9502,-0.3324,0.0257,-0.0083,0.9428,0.2421,0.0075,0.0547,0.9687,0.1549,-0.0196,-0.0595,0.9859,-0.3366,-0.0457,-0.0221,0.9403,0.2397,0.0463,0.0041,0.9697,0.1636,0.0543,0.02,0.9848],[-0.003,0.903,0.0014,0.1301,0.0555,-0.0056,0.9899,0.1209,0.0162,0.0229,0.9923,0.1333,0.0122,0.0161,0.9909,0.1705,0.0125,0.0173,0.9851,0.2008,0.0819,0.0177,0.9761,-0.1098,-0.3684,-0.1686,0.9077,-0.4198,-0.1786,-0.0091,0.8898,0.3156,0.4048,0.0795,0.8545,-0.2868,0.1389,0.2126,0.9237,-0.205,0.0765,0.0049,0.9758,0.1621,-0.269,0.0184,0.9492,-0.3326,0.0267,-0.0056,0.9427,0.2431,0.0093,0.0548,0.9684,0.154,-0.0197,-0.0601,0.986,-0.3361,-0.0448,-0.0195,0.9406,0.2381,0.0475,0.0041,0.9701,0.1645,0.0548,0.0194,0.9847],[-0.0032,0.9031,0.0018,0.1302,0.0513,-0.0076,0.9901,0.1209,0.0102,0.021,0.9924,0.1331,0.0102,0.016,0.9909,0.1702,0.0137,0.0179,0.9851,0.2007,0.0888,0.0143,0.9755,-0.1137,-0.3705,-0.1675,0.9065,-0.4165,-0.177,-0.009,0.8917,0.3221,0.399,0.0714,0.8555,-0.2865,0.1372,0.2118,0.9242,-0.2051,0.0765,0.0049,0.9757,0.1569,-0.2777,0.0136,0.9477,-0.3331,0.0277,-0.0022,0.9425,0.2448,0.0118,0.0552,0.9679,0.1527,-0.0199,-0.0609,0.9862,-0.3355,-0.0436,-0.0161,0.9409,0.2362,0.0491,0.0043,0.9705,0.1657,0.0554,0.0187,0.9844],[-0.0032,0.903,0.0021,0.1303,0.046,-0.0102,0.9903,0.1212,0.0028,0.0186,0.9925,0.133,0.0077,0.0159,0.991,0.17,0.015,0.0184,0.9852,0.2005,0.0966,0.0104,0.9749,-0.1179,-0.3742,-0.166,0.9047,-0.4124,-0.1751,-0.009,0.894,0.3266,0.3941,0.0639,0.8567,-0.2862,0.1353,0.2105,0.9249,-0.2055,0.0767,0.0049,0.9756,0.1512,-0.286,0.0097,0.9462,-0.334,0.0291,0.0021,0.9421,0.2473,0.0149,0.0556,0.9672,0.1509,-0.0201,-0.0616,0.9864,-0.3349,-0.0424,-0.012,0.9412,0.2339,0.051,0.0048,0.9709,0.1673,0.0566,0.0177,0.9841],[-0.0029,0.903,0.0024,0.1307,0.0397,-0.0133,0.9905,0.1213,-0.0057,0.0155,0.9925,0.1328,0.0048,0.0156,0.991,0.1695,0.0166,0.0193,0.9852,0.2,0.1063,0.0051,0.974,-0.1222,-0.3774,-0.1654,0.9029,-0.4077,-0.1728,-0.0089,0.8965,0.3291,0.3892,0.0569,0.8585,-0.288,0.1331,0.2095,0.9249,-0.2022,0.0752,0.0049,0.9764,0.1445,-0.2906,0.0062,0.9459,-0.3353,0.0307,0.0071,0.9416,0.2504,0.0188,0.0559,0.9663,0.1488,-0.0204,-0.0623,0.9867,-0.3345,-0.0409,-0.0073,0.9415,0.2311,0.0534,0.0053,0.9715,0.1692,0.0579,0.0169,0.9837],[-0.0023,0.9029,0.0026,0.1311,0.0324,-0.0165,0.9907,0.1214,-0.0152,0.0121,0.9924,0.1328,0.0017,0.0154,0.991,0.1694,0.0186,0.0204,0.9852,0.1996,0.1182,0,0.9727,-0.1267,-0.3806,-0.1646,0.9011,-0.4033,-0.1707,-0.0088,0.899,0.3282,0.3866,0.0491,0.8605,-0.2907,0.1303,0.2089,0.9246,-0.2003,0.0743,0.0048,0.9769,0.1416,-0.2915,0.0011,0.946,-0.3366,0.032,0.0123,0.941,0.2538,0.0237,0.0568,0.9653,0.1465,-0.0206,-0.0633,0.987,0.334,0.0397,0.0026,-0.9417,-0.228,-0.0562,-0.0063,-0.972,0.1715,0.0599,0.0156,0.9832],[-0.0015,0.9028,0.0028,0.1315,0.0244,-0.0198,0.9908,0.1213,-0.0254,0.0085,0.9922,0.1329,-0.0016,0.0153,0.991,0.1692,0.0209,0.0218,0.9851,0.1991,0.1318,-0.0045,0.9711,-0.1314,-0.3843,-0.1629,0.8992,-0.3985,-0.1684,-0.0087,0.9015,0.3229,0.3874,0.0398,0.8626,-0.2945,0.1266,0.2092,0.9238,-0.199,0.0736,0.0048,0.9772,0.1426,-0.2877,-0.0065,0.947,-0.338,0.0333,0.0177,0.9404,0.2573,0.0293,0.0578,0.9642,0.1441,-0.0209,-0.0644,0.9872,0.3334,0.0384,-0.0023,-0.942,-0.2244,-0.0591,-0.0074,-0.9727,0.1741,0.0624,0.0144,0.9826],[-0.0005,0.9027,0.003,0.132,0.0159,-0.0232,0.9908,0.1212,-0.0356,0.0042,0.992,0.1329,-0.005,0.0149,0.991,0.1692,0.0232,0.0237,0.985,0.1982,0.1469,-0.0089,0.969,-0.1358,-0.3867,-0.1616,0.8977,-0.3943,-0.1664,-0.0086,0.9037,0.316,0.3888,0.0302,0.8649,-0.2988,0.1244,0.2093,0.9228,-0.1987,0.0735,0.0048,0.9773,0.1462,-0.283,-0.0154,0.9478,-0.3392,0.0348,0.0234,0.9398,0.2607,0.0352,0.0588,0.963,0.1417,-0.0212,-0.0654,0.9875,0.3327,0.0372,-0.0073,-0.9423,-0.2203,-0.0622,-0.0086,-0.9734,0.1771,0.0652,0.0132,0.9819],[0.0006,0.9027,0.0031,0.1325,0.0072,-0.0268,0.9908,0.121,-0.0452,-0.0006,0.9916,0.1331,-0.008,0.0143,0.991,0.169,0.0258,0.0258,0.9849,0.1973,0.1628,-0.0124,0.9667,-0.1404,-0.3897,-0.1596,0.8961,-0.3905,-0.1646,-0.0085,0.9057,0.3085,0.3907,0.0213,0.867,-0.3032,0.1231,0.2087,0.9216,-0.1989,0.0736,0.0048,0.9772,0.1495,-0.2789,-0.0239,0.9483,-0.3404,0.0365,0.0291,0.9391,0.2641,0.041,0.0598,0.9618,0.1393,-0.0214,-0.0663,0.9878,0.3317,0.0356,-0.0124,-0.9426,-0.2157,-0.0645,-0.0095,-0.9743,0.1803,0.0688,0.012,0.9811],[0.0018,0.9027,0.0032,0.133,-0.0015,-0.0306,0.9906,0.1198,-0.0571,-0.0047,0.9911,0.133,-0.0122,0.0138,0.9909,0.1692,0.0287,0.0266,0.9848,0.1967,0.1784,-0.0158,0.964,-0.1438,-0.388,-0.1579,0.8966,-0.3908,-0.1647,-0.0085,0.9056,0.3037,0.3928,0.0136,0.8679,-0.3136,0.1257,0.2096,0.9176,-0.1847,0.0669,0.0045,0.9805,0.1457,-0.2699,-0.0305,0.9513,-0.3414,0.0374,0.0349,0.9385,0.2673,0.0475,0.0614,0.9605,0.1371,-0.0217,-0.0677,0.988,0.3304,0.0351,-0.0173,-0.943,-0.2107,-0.0674,-0.0115,-0.9752,0.1839,0.0724,0.0103,0.9802],[0.0029,0.9027,0.0033,0.1336,-0.01,-0.0344,0.9904,0.1191,-0.0663,-0.0082,0.9906,0.1331,-0.0153,0.0134,0.9909,0.1687,0.0312,0.0282,0.9848,0.1958,0.1929,-0.0189,0.9613,-0.1481,-0.3889,-0.1573,0.8956,-0.3893,-0.164,-0.0085,0.9064,0.2995,0.392,0.0083,0.8698,-0.3195,0.125,0.2092,0.9157,-0.1811,0.0652,0.0044,0.9813,0.1445,-0.2654,-0.0355,0.9526,-0.3424,0.0386,0.0405,0.9379,0.2703,0.0534,0.0629,0.9592,0.135,-0.0221,-0.0689,0.9882,0.329,0.0336,-0.0219,-0.9435,-0.2055,-0.0674,-0.013,-0.9763,0.1875,0.0779,0.0086,0.9791],[0.0041,0.9028,0.0034,0.1341,-0.0179,-0.038,0.9901,0.1182,-0.0743,-0.0121,0.9901,0.1331,-0.018,0.0127,0.9909,0.1686,0.0334,0.0296,0.9847,0.1943,0.206,-0.0218,0.9588,-0.152,-0.3901,-0.1565,0.8946,-0.3883,-0.1636,-0.0085,0.9069,0.2972,0.3904,0.0054,0.8714,-0.3251,0.1241,0.2087,0.914,-0.177,0.0632,0.0044,0.9822,0.1412,-0.2623,-0.0379,0.9538,-0.3432,0.0398,0.0459,0.9373,0.2729,0.0589,0.0641,0.9581,0.1331,-0.0223,-0.07,0.9884,0.3275,0.0327,-0.026,-0.9439,-0.2001,-0.0669,-0.0148,-0.9774,0.1912,0.0838,0.0066,0.9779],[0.0053,0.9029,0.0035,0.1345,-0.0249,-0.0411,0.9897,0.1174,-0.0809,-0.0154,0.9897,0.1332,-0.0201,0.0122,0.9908,0.1684,0.0352,0.0309,0.9846,0.193,0.2167,-0.0247,0.9566,-0.1554,-0.3912,-0.1564,0.8935,-0.3874,-0.1631,-0.0085,0.9073,0.295,0.3882,0.0033,0.8731,-0.3287,0.1213,0.209,0.913,-0.1766,0.0631,0.0044,0.9823,0.1397,-0.2584,-0.0401,0.955,-0.3438,0.041,0.0506,0.9368,0.2751,0.0636,0.0653,0.9571,0.1315,-0.0226,-0.0709,0.9885,0.3259,0.0318,-0.0297,-0.9444,-0.195,-0.0668,-0.0162,-0.9784,0.1946,0.0889,0.0051,0.9768],[0.0064,0.9029,0.0036,0.135,-0.0308,-0.0437,0.9894,0.1164,-0.0868,-0.0182,0.9892,0.1332,-0.0221,0.0118,0.9908,0.1681,0.0366,0.0321,0.9846,0.1922,0.2256,-0.0277,0.9547,-0.1575,-0.3913,-0.1564,0.8931,-0.3868,-0.1628,-0.0085,0.9076,0.2918,0.3874,0.0009,0.8745,-0.3325,0.1199,0.2093,0.9117,-0.1742,0.062,0.0043,0.9827,0.1391,-0.2534,-0.0427,0.9564,-0.3444,0.0421,0.0553,0.9362,0.2774,0.0666,0.0639,0.9563,0.1298,-0.0213,-0.0707,0.9888,0.3245,0.0315,-0.0325,-0.9448,-0.1906,-0.0666,-0.0177,-0.9793,0.1976,0.0936,0.0037,0.9758],[0.0075,0.903,0.0037,0.1354,-0.0351,-0.0456,0.9891,0.1157,-0.0913,-0.0203,0.9889,0.1332,-0.0236,0.0114,0.9907,0.168,0.0376,0.033,0.9845,0.1921,0.2324,-0.0292,0.953,-0.159,-0.3907,-0.1566,0.8931,-0.3866,-0.1627,-0.0085,0.9077,0.2884,0.3879,-0.0025,0.8754,-0.335,0.1193,0.2097,0.9108,-0.1738,0.0617,0.0043,0.9828,0.1412,-0.2482,-0.0467,0.9572,-0.345,0.043,0.0586,0.9358,0.2793,0.0688,0.0627,0.9557,0.1284,-0.0203,-0.0703,0.989,0.3237,0.0295,-0.0354,-0.945,-0.1875,-0.0662,-0.0163,-0.9799,0.1994,0.0962,0.0045,0.9752],[0.0086,0.9029,0.0036,0.1358,-0.0378,-0.0467,0.9889,0.1147,-0.0944,-0.0217,0.9887,0.1331,-0.0247,0.0112,0.9907,0.168,0.0383,0.0337,0.9845,0.1919,0.2367,-0.0299,0.952,-0.1597,-0.3901,-0.1564,0.8932,-0.3864,-0.1626,-0.0085,0.9078,0.2849,0.3902,-0.0066,0.8755,-0.3376,0.1194,0.2103,0.9097,-0.1713,0.0605,0.0043,0.9834,0.1437,-0.2434,-0.0512,0.9578,-0.3456,0.0434,0.0605,0.9354,0.2806,0.0703,0.0619,0.9552,0.1275,-0.0197,-0.0699,0.9892,0.3234,0.0284,-0.0368,-0.9451,-0.1856,-0.0659,-0.0155,-0.9803,0.2005,0.0981,0.0051,0.9747],[0.0097,0.9028,0.0035,0.1361,-0.0387,-0.047,0.9888,0.1143,-0.0959,-0.0223,0.9886,0.1331,-0.0251,0.0111,0.9907,0.1679,0.0385,0.0347,0.9844,0.1915,0.2393,-0.0303,0.9514,-0.16,-0.3899,-0.156,0.8933,-0.3861,-0.1625,-0.0085,0.908,0.2822,0.3924,-0.0094,0.8754,-0.3388,0.1191,0.2108,0.9091,-0.1713,0.0606,0.0043,0.9833,0.1473,-0.241,-0.0548,0.9577,-0.3463,0.0434,0.0608,0.9351,0.2814,0.0711,0.0616,0.955,0.127,-0.0194,-0.0693,0.9893,0.3236,0.0302,-0.036,-0.945,-0.1848,-0.0666,-0.0177,-0.9804,0.2014,0.0996,0.0041,0.9744],[0.0107,0.9027,0.0033,0.1364,-0.0379,-0.0466,0.9888,0.1142,-0.0959,-0.022,0.9886,0.1331,-0.0251,0.0112,0.9907,0.168,0.0383,0.0353,0.9844,0.1913,0.2394,-0.0299,0.9514,-0.1598,-0.3891,-0.1564,0.8937,-0.3866,-0.1627,-0.0085,0.9078,0.2826,0.3927,-0.01,0.8751,-0.3389,0.1191,0.2111,0.9091,-0.1717,0.0607,0.0043,0.9833,0.1487,-0.2412,-0.0558,0.9574,-0.347,0.0428,0.0595,0.935,0.2817,0.0711,0.0616,0.9549,0.127,-0.0194,-0.0686,0.9893,0.3242,0.0315,-0.0347,-0.9448,-0.1853,-0.0671,-0.0184,-0.9802,0.2012,0.0995,0.0043,0.9745],[0.0117,0.9025,0.003,0.1364,-0.0352,-0.0455,0.989,0.1149,-0.0936,-0.0206,0.9887,0.1332,-0.0244,0.0115,0.9907,0.1684,0.0378,0.0354,0.9844,0.1911,0.237,-0.0286,0.9521,-0.1596,-0.3877,-0.1581,0.894,-0.3876,-0.1632,-0.0085,0.9072,0.2869,0.3893,-0.0081,0.8752,-0.3363,0.1185,0.2109,0.9102,-0.1749,0.0623,0.0043,0.9826,0.1479,-0.2442,-0.054,0.9569,-0.3474,0.0421,0.0566,0.9351,0.2813,0.0701,0.0622,0.955,0.1274,-0.0199,-0.0678,0.9893,0.3252,0.0323,-0.0324,-0.9445,-0.1871,-0.0673,-0.018,-0.9799,0.2001,0.098,0.0056,0.9749],[0.0127,0.9024,0.0028,0.1361,-0.0304,-0.0435,0.9893,0.1151,-0.089,-0.0183,0.9892,0.1331,-0.0228,0.0118,0.9908,0.169,0.0367,0.0358,0.9843,0.191,0.2322,-0.026,0.9534,-0.1587,-0.387,-0.1605,0.894,-0.3865,-0.1627,-0.0085,0.9078,0.2921,0.3839,-0.0053,0.8759,-0.3318,0.1182,0.2097,0.9121,-0.1785,0.064,0.0044,0.9818,0.1452,-0.2506,-0.0497,0.9559,-0.3474,0.0406,0.0518,0.9354,0.2801,0.0684,0.0635,0.9554,0.1284,-0.0208,-0.0669,0.9892,0.3263,0.0336,-0.029,-0.9442,-0.1902,-0.0679,-0.0174,-0.9792,0.1979,0.0949,0.0074,0.9756],[0.0136,0.9023,0.0025,0.1353,-0.0235,-0.0406,0.9897,0.1169,-0.0816,-0.0153,0.9897,0.1335,-0.0204,0.0121,0.9908,0.17,0.0351,0.0361,0.9842,0.1914,0.2249,-0.022,0.9552,-0.1569,-0.3848,-0.1639,0.8947,-0.3874,-0.1631,-0.0085,0.9073,0.3015,0.3759,-0.0013,0.8762,-0.3248,0.1184,0.2083,0.9149,-0.1861,0.0675,0.0045,0.9802,0.1421,-0.2611,-0.0448,0.9537,-0.3467,0.0382,0.0453,0.9361,0.2781,0.0658,0.0651,0.9561,0.1299,-0.0218,-0.066,0.9891,0.3273,0.036,-0.0244,-0.9439,-0.1946,-0.0684,-0.0165,-0.9784,0.1949,0.091,0.0094,0.9765],[0.0143,0.9022,0.0023,0.134,-0.0142,-0.037,0.9902,0.1194,-0.0719,-0.0111,0.9902,0.1342,-0.017,0.0128,0.9907,0.171,0.0327,0.0374,0.984,0.1924,0.2152,-0.0166,0.9573,-0.1536,-0.385,-0.1653,0.8949,-0.388,-0.1634,-0.0085,0.907,0.3096,0.3715,0.0038,0.8753,-0.315,0.1193,0.2067,0.9186,-0.1986,0.0735,0.0048,0.9773,0.1432,-0.2751,-0.0414,0.9498,-0.3454,0.0344,0.0379,0.9371,0.2754,0.0616,0.0655,0.9571,0.1319,-0.0216,-0.0647,0.9889,0.3281,0.0392,-0.0186,-0.9437,-0.1999,-0.0696,-0.0154,-0.9772,0.1911,0.0854,0.0119,0.9778],[0.0149,0.9023,0.002,0.1325,-0.0024,-0.0325,0.9907,0.1214,-0.0585,-0.0044,0.9909,0.1342,-0.0127,0.0138,0.9908,0.1715,0.0303,0.0354,0.9841,0.1924,0.1997,-0.0108,0.9607,-0.1484,-0.3806,-0.1683,0.8971,-0.3944,-0.1665,-0.0086,0.9037,0.3253,0.3682,0.0096,0.8709,-0.3039,0.1238,0.204,0.9223,-0.2078,0.0778,0.005,0.9751,0.1431,-0.2919,-0.0382,0.9449,-0.3434,0.031,0.0291,0.9382,0.2719,0.0549,0.0649,0.9586,0.1344,-0.0212,-0.0626,0.9887,0.3286,0.0418,-0.0117,-0.9435,-0.2062,-0.0705,-0.0134,-0.9759,0.1862,0.0778,0.0157,0.9793],[0.0153,0.9024,0.0018,0.1306,0.0122,-0.027,0.991,0.1236,-0.0418,0.0035,0.9914,0.1347,-0.0072,0.0149,0.9907,0.1732,0.0267,0.0348,0.9839,0.1945,0.1815,-0.0061,0.9639,-0.1424,-0.3786,-0.1697,0.8987,-0.4003,-0.1693,-0.0087,0.9006,0.3388,0.3682,0.0203,0.8656,-0.2915,0.1272,0.2029,0.9261,-0.2203,0.0837,0.0052,0.9718,0.1458,-0.3068,-0.0314,0.94,-0.3408,0.0297,0.0188,0.9395,0.2673,0.044,0.0623,0.9606,0.1375,-0.0205,-0.0589,0.9885,0.3288,0.0438,-0.0027,-0.9434,-0.2131,-0.0665,-0.0105,-0.9747,0.1807,0.0719,0.0196,0.9807],[0.0155,0.9028,0.0016,0.1282,0.0299,-0.0202,0.9911,0.1236,-0.0253,0.0126,0.9919,0.1346,-0.002,0.0164,0.9908,0.1748,0.0225,0.0331,0.9838,0.197,0.1579,0.0013,0.9676,-0.1336,-0.3758,-0.1678,0.9015,-0.4098,-0.1738,-0.0089,0.8954,0.3488,0.3743,0.0347,0.8585,-0.2845,0.1323,0.2047,0.9272,-0.224,0.0854,0.0053,0.9708,0.1476,-0.3139,-0.0176,0.9377,-0.3369,0.0262,0.0067,0.9411,0.2611,0.0324,0.0595,0.9629,0.1416,-0.0197,-0.0552,0.9882,0.3283,0.0479,0.0085,-0.9433,-0.2208,-0.0617,-0.0082,-0.9733,0.1746,0.0662,0.0232,0.9821],[0.0154,0.9031,0.0016,0.1254,0.0508,-0.0121,0.9907,0.1235,-0.0068,0.0232,0.9921,0.1346,0.0036,0.0178,0.9907,0.1766,0.0173,0.0301,0.9837,0.1982,0.1273,0.0094,0.9718,-0.1248,-0.3726,-0.1655,0.9045,-0.4207,-0.179,-0.0091,0.8893,0.3548,0.3783,0.0516,0.8534,-0.2807,0.1403,0.2057,0.9269,-0.226,0.0864,0.0053,0.9703,0.1471,-0.3221,0.0007,0.9352,-0.3316,0.0225,-0.0075,0.9431,0.2534,0.0183,0.0566,0.9655,0.1466,-0.0189,-0.0514,0.9877,-0.3271,-0.0517,-0.0211,0.9433,0.2297,0.0565,0.0046,0.9716,0.1671,0.0584,0.0283,0.9838],[0.0151,0.9032,0.0017,0.1222,0.0745,-0.0025,0.9897,0.1225,0.014,0.0357,0.9917,0.1349,0.01,0.0199,0.9906,0.1777,0.0112,0.0273,0.9836,0.1999,0.0918,0.0178,0.9753,-0.1184,-0.3684,-0.1656,0.9071,-0.4313,-0.1841,-0.0093,0.8832,0.358,0.3756,0.0671,0.8522,-0.279,0.1456,0.206,0.9266,-0.2305,0.0885,0.0054,0.969,0.148,-0.3328,0.0165,0.9312,-0.3253,0.0178,-0.0239,0.9451,0.2452,0.0025,0.054,0.968,0.1521,-0.0182,-0.0479,0.987,-0.3257,-0.0557,-0.036,0.9431,0.2406,0.0467,0.0003,0.9695,0.1584,0.0533,0.0334,0.9854],[0.0147,0.9031,0.0019,0.1187,0.1,0.0081,0.9878,0.1204,0.0361,0.0481,0.9909,0.1354,0.0169,0.0218,0.9904,0.1783,0.0048,0.0239,0.9837,0.2012,0.0542,0.0275,0.9777,-0.1155,-0.3707,-0.1617,0.9073,-0.437,-0.1869,-0.0094,0.8798,0.3534,0.3721,0.081,0.8544,-0.2826,0.1498,0.206,0.9248,-0.2308,0.0887,0.0054,0.9689,0.1441,-0.3457,0.0309,0.9267,-0.3182,0.0132,-0.0414,0.947,0.2371,-0.0149,0.0509,0.97,0.1577,-0.0174,-0.044,0.9864,-0.3236,-0.0596,-0.0537,0.9428,0.2526,0.0298,-0.0039,0.9671,0.1492,0.0537,0.0376,0.9866],[0.0145,0.9026,0.0021,0.1151,0.1261,0.0192,0.9851,0.1165,0.0596,0.0607,0.9895,0.1358,0.0245,0.0239,0.9901,0.1783,-0.0017,0.0221,0.9837,0.2029,0.0191,0.0353,0.9784,-0.117,-0.3734,-0.157,0.9068,-0.4428,-0.1896,-0.0096,0.8763,0.3517,0.3632,0.0939,0.8576,-0.2899,0.1527,0.2034,0.9226,-0.2318,0.0891,0.0054,0.9687,0.1388,-0.362,0.0487,0.9205,-0.3107,0.0077,-0.0593,0.9486,0.2299,-0.0322,0.0477,0.9715,0.1629,-0.0165,-0.0404,0.9857,-0.321,-0.063,-0.0718,0.9423,0.2654,0.0123,-0.0094,0.964,0.1395,0.0543,0.0431,0.9878],[0.0147,0.9017,0.0024,0.1113,0.1519,0.0302,0.9816,0.1121,0.0806,0.0736,0.9877,0.1362,0.0312,0.0264,0.9898,0.1771,-0.0072,0.0205,0.984,0.2027,-0.0109,0.0424,0.9783,-0.1239,-0.3749,-0.1513,0.9062,-0.4475,-0.1919,-0.0096,0.8734,0.3514,0.3513,0.1069,0.8612,-0.3037,0.154,0.2032,0.918,-0.2272,0.087,0.0054,0.9699,0.1338,-0.3716,0.0695,0.9161,-0.3031,0.001,-0.0772,0.9498,0.224,-0.0485,0.0456,0.9723,0.1676,-0.0159,-0.0374,0.985,-0.3176,-0.0663,-0.0893,0.9417,0.2783,-0.0048,-0.0159,0.9604,0.1298,0.0552,0.0498,0.9887],[0.0153,0.9007,0.0027,0.1074,0.1769,0.0407,0.9775,0.1079,0.098,0.0854,0.9856,0.1369,0.0366,0.0288,0.9895,0.175,-0.0115,0.019,0.9843,0.202,-0.0338,0.0456,0.9777,-0.1345,-0.3749,-0.1428,0.9061,-0.4533,-0.1947,-0.0098,0.8698,0.3521,0.3396,0.1193,0.864,-0.3213,0.1563,0.2061,0.911,-0.2185,0.0829,0.0052,0.9723,0.1254,-0.3728,0.0855,0.9154,-0.2954,-0.0058,-0.0944,0.9507,0.2191,-0.0639,0.0439,0.9726,0.1716,-0.0153,-0.0346,0.9844,-0.3131,-0.069,-0.1058,0.9413,0.29,-0.0216,-0.0231,0.9565,0.1208,0.0564,0.0573,0.9894],[0.0162,0.8996,0.003,0.1036,0.2004,0.0502,0.9729,0.1035,0.1136,0.0969,0.9834,0.1378,0.0413,0.0315,0.9891,0.1735,-0.0153,0.0184,0.9845,0.1998,-0.0537,0.0486,0.9772,-0.1482,-0.3775,-0.1316,0.9046,-0.457,-0.1964,-0.0098,0.8675,0.353,0.3328,0.1267,0.8652,-0.3313,0.16,0.2063,0.9067,-0.2263,0.0866,0.0053,0.9702,0.1186,-0.3755,0.0881,0.915,-0.2887,-0.0114,-0.1068,0.9514,0.2159,-0.0668,0.0387,0.9733,0.1752,-0.0261,-0.0266,0.9838,-0.3076,-0.0715,-0.1212,0.9411,0.3004,-0.0374,-0.0294,0.9526,0.1127,0.0573,0.0648,0.9899],[0.0174,0.8986,0.0035,0.0998,0.2223,0.0587,0.9681,0.0988,0.1257,0.1074,0.9813,0.1383,0.045,0.0343,0.9888,0.1722,-0.0185,0.0183,0.9847,0.1966,-0.0693,0.0522,0.9766,-0.1618,-0.3778,-0.1206,0.9036,-0.4592,-0.1975,-0.0099,0.866,0.353,0.3306,0.1263,0.8661,-0.3362,0.1673,0.2051,0.9038,-0.2427,0.0943,0.0057,0.9655,0.1152,-0.3786,0.0786,0.915,-0.2822,-0.017,-0.1174,0.952,0.2134,-0.0662,0.0337,0.9741,0.1784,-0.039,-0.0183,0.983,-0.3008,-0.074,-0.1395,0.9405,0.3099,-0.0467,-0.0241,0.9493,0.1047,0.0508,0.0682,0.9909],[0.0188,0.8979,0.004,0.0961,0.2419,0.0661,0.9633,0.0945,0.1362,0.1166,0.9793,0.1388,0.0483,0.037,0.9885,0.1717,-0.0214,0.0189,0.9847,0.1936,-0.0827,0.0551,0.976,-0.1734,-0.3768,-0.1103,0.9032,-0.4625,-0.1991,-0.0099,0.8639,0.353,0.3338,0.1187,0.8659,-0.341,0.169,0.2086,0.9009,-0.2602,0.1026,0.006,0.9601,0.1209,-0.3736,0.0624,0.9175,-0.2756,-0.022,-0.1267,0.9526,0.211,-0.0652,0.0294,0.9749,0.1811,-0.0513,-0.0105,0.9821,-0.293,-0.076,-0.1557,0.9403,0.3176,-0.0549,-0.0191,0.9465,0.0978,0.0445,0.0718,0.9916],[0.0203,0.8974,0.0046,0.0925,0.2589,0.0725,0.9587,0.0903,0.1452,0.1234,0.9775,0.139,0.0512,0.039,0.9882,0.1712,-0.0233,0.0197,0.9848,0.1921,-0.0905,0.0558,0.9756,-0.1827,-0.3762,-0.0993,0.9029,-0.4654,-0.2005,-0.01,0.862,0.352,0.3436,0.1079,0.864,-0.3455,0.1734,0.2101,0.898,-0.2738,0.109,0.0063,0.9556,0.1278,-0.3696,0.0467,0.9192,-0.2689,-0.0264,-0.1351,0.9533,0.2087,-0.065,0.0261,0.9755,0.1834,-0.0612,-0.0041,0.9811,-0.285,-0.078,-0.1694,0.9402,0.3233,-0.0617,-0.015,0.9442,0.0919,0.0391,0.0752,0.9921],[0.022,0.897,0.0053,0.0891,0.2729,0.078,0.9547,0.087,0.1523,0.1284,0.9761,0.1395,0.0534,0.0405,0.9879,0.1711,-0.0242,0.0206,0.9847,0.1919,-0.093,0.0545,0.9755,-0.1896,-0.3755,-0.0891,0.9028,-0.469,-0.2022,-0.0101,0.8597,0.3502,0.3565,0.0983,0.8606,-0.3525,0.1766,0.2132,0.8939,-0.2807,0.1123,0.0064,0.9532,0.1388,-0.36,0.033,0.922,-0.2625,-0.0303,-0.1422,0.9539,0.2066,-0.0643,0.0238,0.976,0.1852,-0.0699,0.0012,0.9802,-0.2772,-0.08,-0.1806,0.9403,0.3275,-0.067,-0.0118,0.9424,0.0872,0.0348,0.0784,0.9925],[0.0237,0.8968,0.0059,0.086,0.2842,0.0823,0.9513,0.0849,0.1558,0.1324,0.9752,0.1398,0.0544,0.0419,0.9878,0.1707,-0.024,0.0227,0.9848,0.1898,-0.0888,0.0503,0.9765,-0.1931,-0.374,-0.0802,0.9036,-0.4729,-0.2041,-0.0101,0.8571,0.3461,0.3702,0.0935,0.857,-0.3578,0.18,0.2166,0.8903,-0.2853,0.1145,0.0065,0.9515,0.1481,-0.35,0.0236,0.9247,-0.2568,-0.0331,-0.1478,0.9545,0.2052,-0.0639,0.0217,0.9764,0.1863,-0.077,0.006,0.9795,-0.27,-0.0824,-0.1894,0.9404,0.3304,-0.0713,-0.0095,0.9411,0.0835,0.0322,0.081,0.9927],[0.0254,0.8966,0.0065,0.0834,0.2929,0.0855,0.9487,0.0828,0.1594,0.136,0.9743,0.1401,0.0554,0.0431,0.9876,0.1703,-0.0229,0.0261,0.9848,0.1851,-0.0773,0.0429,0.9787,-0.1967,-0.3749,-0.0749,0.9029,-0.474,-0.2046,-0.0102,0.8564,0.3415,0.3798,0.0923,0.8548,-0.3603,0.1845,0.2151,0.8888,-0.29,0.1167,0.0066,0.9499,0.1531,-0.3453,0.0177,0.9257,-0.2524,-0.0348,-0.1514,0.9551,0.2048,-0.0631,0.019,0.9766,0.1868,-0.0831,0.0105,0.9788,-0.2642,-0.0847,-0.1953,0.9407,0.3324,-0.0718,-0.0083,0.9403,0.0805,0.028,0.084,0.9928],[0.027,0.8964,0.0069,0.0813,0.2995,0.0876,0.9466,0.0814,0.1605,0.1378,0.974,0.1398,0.0559,0.0439,0.9876,0.1693,-0.0204,0.0308,0.9849,0.1764,-0.0573,0.0332,0.9821,-0.1976,-0.3764,-0.0701,0.9024,-0.4756,-0.2054,-0.0102,0.8553,0.3365,0.3874,0.0953,0.853,-0.3596,0.1885,0.2136,0.8885,-0.2965,0.1198,0.0067,0.9475,0.1577,-0.343,0.0149,0.9259,-0.2492,-0.0362,-0.154,0.9554,0.2054,-0.0631,0.0169,0.9765,0.1867,-0.087,0.014,0.9785,-0.2598,-0.0873,-0.199,0.9409,0.334,-0.0718,-0.0083,0.9398,0.0782,0.0254,0.0866,0.9928],[0.0284,0.8961,0.0073,0.0796,0.3044,0.0889,0.945,0.0806,0.1604,0.1387,0.9739,0.1396,0.056,0.0444,0.9876,0.1691,-0.0171,0.0356,0.9848,0.1681,-0.0334,0.0218,0.985,-0.197,-0.3771,-0.067,0.9025,-0.4782,-0.2066,-0.0102,0.8536,0.3329,0.3911,0.0996,0.8522,-0.3577,0.1911,0.2132,0.8889,-0.3032,0.123,0.0068,0.9449,0.1613,-0.3415,0.0136,0.9258,-0.2471,-0.0372,-0.1558,0.9557,0.2065,-0.0633,0.0153,0.9763,0.1863,-0.0897,0.0167,0.9783,-0.2566,-0.09,-0.2017,0.941,0.3352,-0.0721,-0.0086,0.9394,0.0765,0.0244,0.0885,0.9928],[0.0296,0.8959,0.0075,0.0782,0.3082,0.0898,0.9438,0.0802,0.1599,0.1395,0.9739,0.1394,0.0559,0.0449,0.9876,0.1699,-0.0138,0.0405,0.9845,0.1557,-0.0098,0.0084,0.9877,-0.1963,-0.3785,-0.0643,0.9023,-0.4801,-0.2076,-0.0103,0.8522,0.3299,0.3932,0.1024,0.8521,-0.3549,0.1945,0.2112,0.8897,-0.3086,0.1256,0.0069,0.9429,0.161,-0.3436,0.0125,0.9251,-0.2456,-0.038,-0.1568,0.9558,0.2077,-0.0632,0.0136,0.9761,0.1858,-0.0919,0.0191,0.9781,-0.2539,-0.0922,-0.2036,0.9411,0.3361,-0.0718,-0.0086,0.9391,0.0752,0.0232,0.09,0.9928],[0.0306,0.8957,0.0077,0.0769,0.3113,0.0905,0.9429,0.0801,0.1589,0.1402,0.974,0.1392,0.0556,0.0453,0.9877,0.1722,-0.0105,0.045,0.984,0.1406,0.0127,-0.004,0.99,-0.1956,-0.3798,-0.0614,0.9021,-0.4821,-0.2085,-0.0103,0.8509,0.3284,0.3945,0.1034,0.852,-0.3517,0.1988,0.2084,0.8907,-0.3131,0.1277,0.007,0.9411,0.1583,-0.3485,0.0109,0.9238,-0.2442,-0.0382,-0.1576,0.9561,0.2086,-0.0632,0.0122,0.9759,0.1855,-0.0941,0.0212,0.9779,-0.2516,-0.0941,-0.205,0.9412,0.3367,-0.0716,-0.0087,0.9388,0.0741,0.0223,0.0911,0.9928],[0.0314,0.8956,0.0078,0.0757,0.3141,0.091,0.942,0.0803,0.1572,0.1403,0.9743,0.139,0.0551,0.0454,0.9877,0.1745,-0.0075,0.0503,0.9833,0.1284,0.0353,-0.0181,0.9909,-0.1944,-0.3799,-0.0591,0.9024,-0.4841,-0.2095,-0.0103,0.8495,0.3289,0.3941,0.1035,0.8519,-0.3494,0.2024,0.2071,0.8911,-0.3148,0.1285,0.0071,0.9404,0.1539,-0.3527,0.0096,0.9229,-0.2428,-0.0384,-0.1582,0.9563,0.2093,-0.0633,0.0109,0.9757,0.1853,-0.096,0.023,0.9777,-0.2495,-0.0957,-0.2062,0.9413,0.3371,-0.072,-0.0089,0.9387,0.0733,0.022,0.0922,0.9928],[0.032,0.8955,0.0079,0.0747,0.3168,0.0915,0.9411,0.0804,0.1552,0.1402,0.9746,0.1387,0.0544,0.0455,0.9878,0.1765,-0.0048,0.0536,0.9828,0.119,0.0534,-0.0262,0.9911,-0.1935,-0.3797,-0.0574,0.9028,-0.4853,-0.21,-0.0104,0.8487,0.3304,0.393,0.1026,0.852,-0.3484,0.205,0.2063,0.8911,-0.3152,0.1287,0.0071,0.9402,0.15,-0.3568,0.0087,0.922,-0.2415,-0.0384,-0.1586,0.9566,0.2097,-0.0633,0.0095,0.9757,0.1852,-0.0979,0.0248,0.9775,-0.2474,-0.0966,-0.2073,0.9415,0.3375,-0.0721,-0.009,0.9385,0.0725,0.0208,0.0933,0.9928],[0.0325,0.8954,0.008,0.0738,0.3195,0.0921,0.9402,0.0805,0.1536,0.1403,0.9748,0.1385,0.0539,0.0456,0.9878,0.1776,-0.0025,0.0557,0.9825,0.112,0.0679,-0.0343,0.9908,-0.1933,-0.3797,-0.0558,0.903,-0.4861,-0.2104,-0.0104,0.8481,0.3325,0.3921,0.1008,0.8518,-0.3476,0.2072,0.2049,0.8912,-0.3152,0.1287,0.0071,0.9402,0.1459,-0.361,0.0076,0.921,-0.2403,-0.0389,-0.1593,0.9567,0.21,-0.0635,0.0086,0.9756,0.1853,-0.0995,0.0261,0.9773,-0.2454,-0.0972,-0.2084,0.9417,0.338,-0.072,-0.0088,0.9384,0.0717,0.019,0.0944,0.9928],[0.0328,0.8953,0.0081,0.0729,0.3223,0.0929,0.9392,0.0804,0.1527,0.1403,0.975,0.1383,0.0536,0.0457,0.9879,0.1779,-0.0008,0.0573,0.9824,0.1068,0.0788,-0.0403,0.9903,-0.1933,-0.3801,-0.0549,0.9029,-0.4862,-0.2105,-0.0104,0.8481,0.3344,0.3909,0.0989,0.8518,-0.3464,0.2084,0.2039,0.8916,-0.3166,0.1293,0.0071,0.9397,0.1434,-0.3649,0.0059,0.9199,-0.2392,-0.0398,-0.1603,0.9568,0.2101,-0.0636,0.0083,0.9756,0.1854,-0.101,0.027,0.9771,-0.2437,-0.098,-0.2096,0.9418,0.3386,-0.0721,-0.0088,0.9381,0.0708,0.0176,0.0954,0.9928],[0.033,0.8952,0.0081,0.0722,0.3252,0.0938,0.9382,0.0803,0.1519,0.1403,0.9751,0.1382,0.0534,0.0458,0.9879,0.1778,0.0007,0.0585,0.9823,0.103,0.0879,-0.045,0.9898,-0.1931,-0.3803,-0.0535,0.9029,-0.4871,-0.2109,-0.0104,0.8475,0.3363,0.3908,0.0972,0.8513,-0.3455,0.2098,0.2028,0.8919,-0.3179,0.13,0.0071,0.9391,0.1415,-0.3683,0.0043,0.9189,-0.2381,-0.0408,-0.1615,0.9569,0.2103,-0.0633,0.0079,0.9756,0.1855,-0.1028,0.0279,0.9768,-0.2422,-0.0995,-0.211,0.9418,0.3394,-0.0721,-0.0088,0.9378,0.0699,0.0166,0.0962,0.9928],[0.0332,0.895,0.0082,0.0714,0.328,0.0948,0.9372,0.0803,0.1517,0.1405,0.9751,0.1382,0.0534,0.0459,0.9879,0.1774,0.0017,0.0593,0.9823,0.1001,0.0939,-0.0482,0.9894,-0.1926,-0.3808,-0.0522,0.9029,-0.4879,-0.2113,-0.0104,0.8469,0.3373,0.3911,0.0959,0.8509,-0.3443,0.2112,0.2015,0.8923,-0.3197,0.1309,0.0072,0.9384,0.1401,-0.3713,0.0027,0.9179,-0.237,-0.042,-0.1628,0.9568,0.2104,-0.0628,0.0079,0.9756,0.1856,-0.1047,0.0287,0.9766,-0.2408,-0.101,-0.2127,0.9416,0.3404,-0.0717,-0.0085,0.9375,0.0688,0.0153,0.0969,0.9928],[0.0334,0.8948,0.0084,0.0707,0.3309,0.0959,0.9361,0.0801,0.1518,0.1402,0.9751,0.1381,0.0535,0.0459,0.9879,0.1769,0.0022,0.0597,0.9824,0.0987,0.0972,-0.0506,0.9891,-0.1915,-0.3816,-0.0503,0.9029,-0.4891,-0.2119,-0.0104,0.8461,0.3382,0.3922,0.0958,0.8501,-0.3429,0.2125,0.2001,0.8929,-0.3217,0.1318,0.0072,0.9376,0.1386,-0.3743,0.0021,0.9169,-0.2359,-0.0443,-0.1648,0.9567,0.2106,-0.0623,0.0092,0.9755,0.1855,-0.1059,0.0284,0.9765,-0.2392,-0.1021,-0.2143,0.9415,0.3414,-0.0723,-0.0085,0.9371,0.0677,0.0148,0.0976,0.9928],[0.0334,0.8946,0.0087,0.07,0.3337,0.097,0.935,0.0798,0.1519,0.1402,0.9751,0.138,0.0536,0.046,0.9879,0.1767,0.0025,0.0598,0.9824,0.097,0.0983,-0.051,0.9891,-0.1895,-0.3834,-0.0473,0.9027,-0.4904,-0.2125,-0.0105,0.8451,0.3378,0.3951,0.0964,0.8488,-0.3414,0.2139,0.1989,0.8934,-0.3232,0.1325,0.0072,0.937,0.1372,-0.3766,0.0022,0.9162,-0.2346,-0.046,-0.1665,0.9566,0.2105,-0.062,0.01,0.9756,0.1854,-0.1073,0.0285,0.9764,-0.2375,-0.1024,-0.2158,0.9416,0.3423,-0.0728,-0.0085,0.9367,0.0666,0.0133,0.0987,0.9928],[0.0334,0.8946,0.0091,0.0692,0.3367,0.0982,0.9339,0.0795,0.1516,0.1407,0.9752,0.1379,0.0535,0.0461,0.9879,0.176,0.0026,0.0597,0.9826,0.0967,0.0985,-0.051,0.9891,-0.1871,-0.3838,-0.0463,0.9031,-0.4918,-0.2132,-0.0105,0.8441,0.3375,0.3961,0.0978,0.8483,-0.3404,0.2138,0.1992,0.8937,-0.3238,0.1328,0.0072,0.9368,0.1369,-0.3764,0.003,0.9163,-0.233,-0.0463,-0.1675,0.9568,0.2101,-0.0619,0.0093,0.9757,0.1857,-0.1098,0.0297,0.976,-0.2355,-0.1023,-0.217,0.9418,0.343,-0.0734,-0.0087,0.9364,0.0655,0.0112,0.0999,0.9928],[0.0332,0.8947,0.0095,0.0686,0.3398,0.0994,0.9327,0.0792,0.1516,0.141,0.9751,0.1378,0.0535,0.0462,0.9879,0.1752,0.0024,0.0593,0.9827,0.0965,0.0966,-0.05,0.9894,-0.1856,-0.3829,-0.0483,0.9036,-0.4924,-0.2135,-0.0105,0.8437,0.3385,0.3939,0.0997,0.8487,-0.3393,0.2129,0.1993,0.8943,-0.3246,0.1332,0.0073,0.9364,0.1366,-0.3762,0.0045,0.9164,-0.2312,-0.0464,-0.1684,0.9571,0.2089,-0.0619,0.0083,0.9759,0.1864,-0.1125,0.031,0.9755,-0.2334,-0.1026,-0.2183,0.942,0.3434,-0.074,-0.0088,0.9362,0.0646,0.0094,0.1009,0.9927]];
const mclip = (D, top, imp, fin, pf, hg, rt) => ({D, n:D.length, top, imp, fin, pf, hg, rt:rt ?? top}); /* rt: the recording's own top, where its downswing starts */
const MOCS = {wood:mclip(MOCAP_WOOD, 26.5, 33.3, 70, 1, 1.35), iron:mclip(MOCAP_IRON, 27, 33.2, 78, 1, 1.4), pitch:mclip(MOCAP_PITCH, 17.5, 28.1, 36.5, .62, 1.1, 20.5), chip:mclip(MOCAP_CHIP, 15, 29.3, 34, .45, .55, 21.5), putt:mclip(MOCAP_PUTT, 18, 28, 46, .4, 0), putt2:mclip(MOCAP_PUTT2, 20, 29.6, 36, 1, 0)};
const MPITCH = new Set(['half','punch']), MCHIP = new Set(['chip','bump','flop','splash']);
const mocClip = () => { const k = S && S.swing && S.swing.k, c = GS.club;
  if (GS.putt) return MOCS[S && S.ball && Math.hypot(S.ball[0] - H.pin[0], S.ball[2] - H.pin[1]) < 4.5 ? 'putt' : 'putt2'];
  return MOCS[MCHIP.has(k) ? 'chip' : MPITCH.has(k) ? 'pitch' : c && (c.wood || /H$/.test(c.k)) ? 'wood' : 'iron']; };
let MOC_ON = store.get('mocap', true);
const mocOn = putt => MOC_ON;
function mocSample(f){ const MOC = mocClip(); f = clamp(f, 0, MOC.n - 1.001); const i = Math.floor(f), t = f - i, A = MOC.D[i], Bf = MOC.D[i+1], q = [];
  for (let j=0;j<17;j++){ const o = 3 + j*4; q.push(new THREE.Quaternion(A[o], A[o+1], A[o+2], A[o+3]).slerp(new THREE.Quaternion(Bf[o], Bf[o+1], Bf[o+2], Bf[o+3]), t)); }
  return {hp:[lerp(A[0], Bf[0], t), lerp(A[1], Bf[1], t), lerp(A[2], Bf[2], t)], q}; }
function mocAt(ph, x, p){
  const MOC = mocClip(), pp = clamp((p ?? 1)/MOC.pf, .05, 1), e = Math.pow(pp, .75), ft = MOC.top*e, fin = MOC.imp + (MOC.fin - MOC.imp)*e;
  if (ph === 'addr' || ph === undefined) return {moc:1, f:0};
  if (ph === 'back') return {moc:1, f:ft*clamp(x ?? 1, 0, 1), top:ft};
  if (ph === 'down'){ const fd0 = MOC.imp - (MOC.imp - MOC.rt)*Math.pow(ft/MOC.top, 1.5)*Math.pow(MOC.top/MOC.rt, 2.2); return {moc:1, f:ft, f2:lerp(fd0, MOC.imp, Math.pow(clamp(x, 0, 1), 1.1)), /* the club gathers speed into the ball */ t:smooth(0, .4, x), top:ft}; }
  /* through the ball into the finish over the first ~45% (about real speed: the recorded follow-through takes ~9 frames),
     easing out as the body turns up, then a slow settle into the held finish */
  const xf = clamp(x, 0, 1), T1 = MOC.imp + Math.min(9, (fin - MOC.imp)*.6), K = .45;
  return {moc:1, f:xf < K ? lerp(MOC.imp, T1, 1 - Math.pow(1 - xf/K, 1.45)) : lerp(T1, fin, smooth(0, 1, (xf - K)/(1 - K))), top:ft};
}
function mocPose(st){
  if (!st || !st.moc) st = {moc:1, f:0};
  const T = GS.T, yaw = Math.atan2(-T[1], T[0]), r = golfer.root, Bn = golfer.bones;
  const a = mocSample(st.f), b = st.f2 !== undefined ? mocSample(st.f2) : null, t = b ? st.t : 0;
  r.position.set(GS.root[0], GS.root[1], GS.root[2]); r.rotation.set(0, yaw, 0);
  Bn[0].position.set(lerp(a.hp[0], b ? b.hp[0] : 0, t), lerp(a.hp[1], b ? b.hp[1] : 0, t), lerp(a.hp[2], b ? b.hp[2] : 0, t));
  for (let j=0;j<17;j++){ Bn[j].quaternion.copy(a.q[j]); if (b) Bn[j].quaternion.slerp(b.q[j], t); }
  r.updateMatrixWorld(true);
  const club = GS.club, cg = clubGs[club.k], hd = golfer.B.L_hand, tw = V3(T[0], 0, T[1]);
  /* the recorded hands sit tight to the body: at address they move out toward the ball (a steeper, more natural shaft),
     and at the top they go up and away from the head instead of beside the ear */
  const hOff = (() => { const M0 = mocClip(), f0 = b ? lerp(st.f, st.f2, t) : st.f, fw0 = V3(Math.sin(yaw), 0, Math.cos(yaw)), o = V3(); if (GS.putt) return o.addScaledVector(fw0, .04);
    const wA = 1 - smooth(1, M0.top*.75, f0), wT0 = smooth(M0.top*.5, M0.top - 1, f0)*(1 - smooth(M0.top + 1, M0.imp - 1, f0));
    o.addScaledVector(fw0, .13*wA - .14*wT0).add(V3(0, .05*wA + .08*wT0, 0)).addScaledVector(tw, -.04*wT0); return o; })();
  const handW = () => golfer.handWorld('L').add(hOff);
  const clip = mocClip(); if (GS.mClip && GS.mClip !== clip && st.f === 0 && !b){ GS.mClip = clip; GS.mRel = null;
    for (let i=0;i<5;i++){ const h = mocPose(st); GS.root[0] += GS.B[0] - h.x; GS.root[2] += GS.B[2] - h.z; GS.root[1] = H.height(GS.root[0], GS.root[2]); } }
  GS.mClip = clip;
  if ((st.f === 0 && !b) || !GS.mRel){
    const gw = handW(), gy = gw.y - (GS.B[1] - BR + .03), L = club.len + .02, ph = Math.asin(clamp(gy/L, .55, .985));
    GS.ph = ph; setClubLie(cg, club.len, ph);
    const fw = V3(Math.sin(yaw), 0, Math.cos(yaw)), dw = fw.multiplyScalar(Math.cos(ph)).add(V3(0, -Math.sin(ph), 0)).addScaledVector(tw, GS.putt ? -.03 : -.08).normalize();
    const zAx = tw.clone().addScaledVector(dw, -tw.dot(dw)).normalize(), xAx = new THREE.Vector3().crossVectors(dw, zAx).normalize();
    const cw = new THREE.Matrix4().makeBasis(xAx, dw, zAx).setPosition(gw);
    GS.mRel = golfer.B.L_fore.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(new THREE.Quaternion().setFromRotationMatrix(cw)); }
  /* the club rides with the lead forearm (the recorded wrists hold no club), plus a modelled wrist hinge */
  const fo = golfer.B.L_fore; cg.position.copy(handW()); cg.quaternion.copy(fo.getWorldQuaternion(new THREE.Quaternion())).multiply(GS.mRel);
  { const M = mocClip(), fe = b ? lerp(st.f, st.f2, t) : st.f, ftop = Math.min(M.top, st.top || M.top), pr = ftop/M.top;
    let h = fe <= ftop ? smooth(6, M.top, fe)*pr : fe <= M.imp ? pr*(1 - smooth(lerp(ftop, M.imp, .45), M.imp, fe)) : .8*smooth(M.imp + 3, M.imp + 12, fe);
    h *= M.hg; if (h > 0){ const fd = hd.getWorldPosition(V3()).sub(fo.getWorldPosition(V3())).normalize(), sh = V3(0, 1, 0).applyQuaternion(cg.quaternion), ax = new THREE.Vector3().crossVectors(fd, sh);
      if (ax.lengthSq() > 1e-6) cg.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(ax.normalize(), h)); } }
  /* the recorded hands hold no club, so the wrists don't set it quite right at the top and the finish: steer the shaft there */
  const M = mocClip(), fe = b ? lerp(st.f, st.f2, t) : st.f, rq = r.quaternion;
  const wT = smooth(M.top - 5, M.top, fe)*(1 - smooth(M.top + 1, M.top + 5.5, fe)), wF = smooth(M.imp + 5, M.imp + 13, fe);
  const steer = (v, w) => { if (w <= 0) return; const cur = V3(0, 1, 0).applyQuaternion(cg.quaternion), des = V3(...v).normalize().applyQuaternion(rq);
    cg.quaternion.premultiply(new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(cur, des), w)); };
  if (!GS.putt){ steer([.95, .02, -.3], wT*.6); steer(window.__fv || [-.55, -.5, .65], wF*.9); }
  /* through impact the shaft returns to its address line and the head to the ball */
  const isAddr = st.f === 0 && !b;
  if (!isAddr && GS.mDir0){ const wI = smooth(M.imp - 4, M.imp - .5, fe)*(1 - smooth(M.imp + .5, M.imp + 4, fe));
    if (wI > 0){ const cur = V3(0, 1, 0).applyQuaternion(cg.quaternion); cg.quaternion.premultiply(new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(cur, GS.mDir0), wI));
      cg.updateMatrixWorld(); const hp = cg.localToWorld(cg.userData.head.position.clone()); cg.position.addScaledVector(GS.mHead0.clone().sub(hp), wI); } }
  cg.updateMatrixWorld();
  /* both hands back on the grip: the recorded hands held no club and drift apart, so the arms are solved onto it */
  { const sd = V3(0, 1, 0).applyQuaternion(cg.quaternion), ch = golfer.B.chest, tl = ch.worldToLocal(cg.position.clone()), tr = ch.worldToLocal(cg.position.clone().addScaledVector(sd, .085));
    golfer.ik('L', {t:[tl.x, tl.y, tl.z], pole:GPOLE.L}); golfer.ik('R', {t:[tr.x, tr.y, tr.z], pole:GPOLE.R}); }
  if (isAddr){ GS.mDir0 = V3(0, 1, 0).applyQuaternion(cg.quaternion); GS.mHead0 = cg.localToWorld(cg.userData.head.position.clone()); }
  return cg.localToWorld(cg.userData.head.position.clone()).addScaledVector(tw, .0214 + cg.userData.fd);
}
window.__moc = v => { MOC_ON = v; store.set('mocap', v); };

/* ======================= Remy =======================
   A professionally made character (Mixamo, free to use in games), driven every frame by our golfer's skeleton:
   each body bone copies our bone's rotation (after both are put in the same rest pose), the arms are then
   reached onto our wrists so his hands sit on the grip, and the fingers curl round it. */
const REMY = {ok:false, on:true, uFP:{value:0}, uPants:{value:new THREE.Color('#2a2c31')}, uGlove:{value:new THREE.Color('#f2f2ee')}, uGloveOn:{value:1}};
(async () => { try {
  const base = 'remy/', D = await (await fetch(base + 'remy.json')).json(), bin = await (await fetch(base + 'remy.bin')).arrayBuffer();
  const TL = new THREE.TextureLoader(), tex = (f, srgb) => { if (!f) return null; const t = TL.load(base + f); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const wrap = new THREE.Group(), arm = new THREE.Group(); wrap.add(arm);
  const bones = D.B.map(b => { const o = new THREE.Bone(); o.name = b.n; o.position.fromArray(b.pos); o.quaternion.fromArray(b.q); o.scale.fromArray(b.s); return o; });
  D.B.forEach((b, i) => { (b.p >= 0 ? bones[b.p] : arm).add(bones[i]); });
  const skel = new THREE.Skeleton(bones, D.inv.map(a => new THREE.Matrix4().fromArray(a)));
  const M = {}; for (const [k, t] of Object.entries(D.tex)){
    const skin = k === 'Body', hair = k === 'Hair' || k === 'Eyelash';
    M[k] = new THREE.MeshStandardMaterial({map:tex(t.d, true), normalMap:tex(t.n, false), roughness:skin ? .52 : hair ? .55 : .86, metalness:0, alphaTest:t.alpha ? .45 : 0, side:hair ? THREE.DoubleSide : THREE.FrontSide});
    if (k === 'Body'){ /* golf trousers: the bare legs between the shoes and the shorts become the same cloth; the lead hand can wear a glove */
      M[k].onBeforeCompile = sh => { sh.uniforms.uPants = REMY.uPants; sh.uniforms.uGlove = REMY.uGlove; sh.uniforms.uGloveOn = REMY.uGloveOn;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vRy; attribute float glove; varying float vGl;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRy = position.y; vGl = glove;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRy; varying float vGl; uniform vec3 uPants; uniform vec3 uGlove; uniform float uGloveOn;').replace('#include <map_fragment>', `#include <map_fragment>
          float tr = smoothstep(24., 29., vRy)*(1. - smoothstep(96., 101., vRy)); if (tr > 0.){ float l = dot(diffuseColor.rgb, vec3(.33)); diffuseColor.rgb = mix(diffuseColor.rgb, uPants*(.9 + .2*l), tr); }
          float gv = smoothstep(.85, .97, vGl)*uGloveOn; if (gv > 0.){ float l2 = dot(diffuseColor.rgb, vec3(.33)); diffuseColor.rgb = mix(diffuseColor.rgb, uGlove*(.75 + .5*l2), gv); }`)
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, .88, smoothstep(24., 29., vRy)*(1. - smoothstep(96., 101., vRy)));'); }; } }
  for (const k of Object.keys(M)){ const prev = M[k].onBeforeCompile; M[k].onBeforeCompile = (sh, r) => { if (prev) prev.call(M[k], sh, r); sh.uniforms.uFP = REMY.uFP;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float fpk; varying float vFk;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFk = fpk;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFP; varying float vFk;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if (uFP > .5 && vFk < .5) discard;'); };
    M[k].customProgramCacheKey = () => 'remy-fp-' + k; }
  for (const e of D.meshes){ const g = new THREE.BufferGeometry(), A = (o, n, T) => new T(bin, o, n);
    g.setAttribute('position', new THREE.BufferAttribute(A(e.pos, e.nv*3, Float32Array), 3)); g.setAttribute('normal', new THREE.BufferAttribute(A(e.nrm, e.nv*3, Float32Array), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(A(e.uv, e.nv*2, Float32Array), 2)); g.setAttribute('skinIndex', new THREE.BufferAttribute(A(e.si, e.nv*4, Uint8Array), 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(A(e.sw, e.nv*4, Uint8Array), 4, true)); g.setIndex(new THREE.BufferAttribute(A(e.idx, e.ni, e.i32 ? Uint32Array : Uint16Array), 1));
    { const si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array, gl = new Float32Array(e.nv); for (let v = 0; v < e.nv; v++){ let t = 0; for (let q = 0; q < 4; q++) if (/^LeftHand/.test(D.B[si[v*4+q]].n)) t += sw[v*4+q]/255; gl[v] = t; } g.setAttribute('glove', new THREE.BufferAttribute(gl, 1));
      /* golfer's eyes: only his forearms, hands, lower legs and shoes stay; the chest, shoulders and hips right under the lens are cut away */
      const fk = new Float32Array(e.nv), KEEP = /^(Left|Right)(ForeArm|Hand|Leg|Foot|Toe)/; for (let v = 0; v < e.nv; v++){ let t = 0; for (let q = 0; q < 4; q++) if (KEEP.test(D.B[si[v*4+q]].n)) t += sw[v*4+q]/255; fk[v] = t; } g.setAttribute('fpk', new THREE.BufferAttribute(fk, 1)); }
    const m = new THREE.SkinnedMesh(g, M[e.mat]); m.name = e.n; new THREE.Matrix4().fromArray(e.world).decompose(m.position, m.quaternion, m.scale); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
    wrap.add(m); m.bind(skel, new THREE.Matrix4().fromArray(e.bind)); }
  wrap.updateMatrixWorld(true);
  const N = {}; for (const b of bones) if (!N[b.name]) N[b.name] = b;
  /* size him to our golfer: hip height */
  const J = golfer.T.J, rs = golfer.root.scale.y, hipR = N.Hips.getWorldPosition(new THREE.Vector3()).y;
  REMY.s = J.hips[1]*rs/hipR;
  /* his arms are shorter than our golfer's: lengthen the upper arm and forearm to match, so his hands reach the grip all through the swing */
  for (const [sd, k] of [['Left', 'L'], ['Right', 'R']]){ const seg = (p, c) => Math.hypot(J[c][0] - J[p][0], J[c][1] - J[p][1], J[c][2] - J[p][2])*rs/REMY.s;
    for (const [bn, pj, cj] of [[sd + 'ForeArm', k + '_up', k + '_fore'], [sd + 'Hand', k + '_fore', k + '_hand']]){ const b = N[bn], L0 = b.position.length()*b.parent.getWorldScale(new THREE.Vector3()).x; b.position.multiplyScalar(seg(pj, cj)/L0); } }
  wrap.updateMatrixWorld(true);
  /* put him in our rest pose (arms hanging, legs as ours) so rotations can be copied straight across */
  const align = (bn, cn, a, b) => { const bo = N[bn], ch = N[cn]; wrap.updateMatrixWorld(true); const p0 = bo.getWorldPosition(new THREE.Vector3()), p1 = ch.getWorldPosition(new THREE.Vector3()), d = p1.sub(p0).normalize(), t = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(d, t), wq = bo.getWorldQuaternion(new THREE.Quaternion()), pq = bo.parent.getWorldQuaternion(new THREE.Quaternion()); bo.quaternion.copy(pq.invert().multiply(q.multiply(wq))); };
  /* spine, neck and head stand upright like ours (his lean slightly forward at rest) */
  align('Spine', 'Spine1', J.spine, J.chest); align('Spine1', 'Spine2', J.spine, J.chest); align('Spine2', 'Neck', J.chest, J.neck); align('Neck', 'Head', J.neck, J.head); if (N.HeadTop_End) align('Head', 'HeadTop_End', J.head, J.headTop);
  for (const [s, k] of [['Left', 'L'], ['Right', 'R']]){ align(s + 'Arm', s + 'ForeArm', J[k + '_up'], J[k + '_fore']); align(s + 'ForeArm', s + 'Hand', J[k + '_fore'], J[k + '_hand']); align(s + 'Hand', s + 'HandMiddle1', J[k + '_hand'], J[k + '_tip']);
    align(s + 'UpLeg', s + 'Leg', J[k + '_thigh'], J[k + '_shin']); align(s + 'Leg', s + 'Foot', J[k + '_shin'], J[k + '_foot']); if (N[s + 'ToeBase']) align(s + 'Foot', s + 'ToeBase', J[k + '_foot'], J[k + '_toe']); }
  wrap.updateMatrixWorld(true);
  const MAP = [['Hips', 'hips'], ['Spine', 'spine'], ['Spine1', null], ['Spine2', 'chest'], ['Neck', 'neck'], ['Head', 'head'],
    ['LeftArm', 'L_up'], ['LeftForeArm', 'L_fore'], ['LeftHand', 'L_hand'], ['RightArm', 'R_up'], ['RightForeArm', 'R_fore'], ['RightHand', 'R_hand'],
    ['LeftUpLeg', 'L_thigh'], ['LeftLeg', 'L_shin'], ['LeftFoot', 'L_foot'], ['RightUpLeg', 'R_thigh'], ['RightLeg', 'R_shin'], ['RightFoot', 'R_foot']];
  REMY.rest = Object.fromEntries(MAP.map(([n]) => [n, N[n].getWorldQuaternion(new THREE.Quaternion())]));
  /* finger curl: each finger joint bends toward the palm (palm faces down in his T-pose, i.e. -y before our arm alignment) */
  REMY.curl = [];
  { const tmp = new THREE.Group(); /* re-derive in the original T-pose */
    const B0 = D.B.map(b => { const o = new THREE.Bone(); o.position.fromArray(b.pos); o.quaternion.fromArray(b.q); o.scale.fromArray(b.s); return o; }); D.B.forEach((b, i) => { (b.p >= 0 ? B0[b.p] : tmp).add(B0[i]); }); tmp.updateMatrixWorld(true);
    for (const sd of ['Left', 'Right']){ const hi = D.B.findIndex(b => b.n === sd + 'Hand'), mi = D.B.findIndex(b => b.n === sd + 'HandMiddle1');
      REMY['q0' + sd] = B0[hi].getWorldQuaternion(new THREE.Quaternion()); REMY['palm' + sd] = B0[hi].getWorldPosition(new THREE.Vector3()).distanceTo(B0[mi].getWorldPosition(new THREE.Vector3())); }
    D.B.forEach((b, i) => { const m = /^(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)([123])$/.exec(b.n); if (!m || N[b.n] !== bones[i]) return;
      const bo = B0[i], ch = B0.find((c, j) => D.B[j].p === i && c.position.lengthSq() > 1e-6); if (!ch) return;
      const p0 = bo.getWorldPosition(new THREE.Vector3()), p1 = ch.getWorldPosition(new THREE.Vector3()), dir = p1.sub(p0).normalize(), thumb = m[2] === 'Thumb';
      const palm = thumb ? new THREE.Vector3(0, -.5, m[1] === 'Left' ? -.0 : 0).add(new THREE.Vector3(0, 0, 1)).normalize() : new THREE.Vector3(0, -1, 0);
      const ax = new THREE.Vector3().crossVectors(dir, palm).normalize().applyQuaternion(bo.getWorldQuaternion(new THREE.Quaternion()).invert());
      const ang = thumb ? [.55, .7, .55][+m[3] - 1] : [1.3, 1.5, 1.05][+m[3] - 1]*(m[2] === 'Index' ? .85 : 1);
      REMY.curl.push({b:bones[i], q0:bones[i].quaternion.clone(), ax, ang, th:thumb, L:m[1] === 'Left', j:+m[3]}); }); }
  /* a tour cap over his hair */
  { let hb = null, hm = null; for (const m of wrap.children) if (m.isSkinnedMesh && m.material === M.Hair){ m.geometry.computeBoundingBox(); hb = m.geometry.boundingBox; hm = m; }
    /* bind space -> head bone space: hats sit on the head as it was modelled, whatever pose he is in now */
    const hInv = hm ? hm.skeleton.boneInverses[hm.skeleton.bones.indexOf(N.Head)].clone().multiply(hm.bindMatrix) : null, hRot = hInv ? new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(hInv)) : null;
    if (hb){ const c = hb.getCenter(new THREE.Vector3()), sz = hb.getSize(new THREE.Vector3()), r = Math.max(sz.x, sz.z)*.5*1.0, top = hb.max.y;
      const capM = new THREE.MeshStandardMaterial({color:'#f2f2ee', roughness:.78}), capU = new THREE.MeshStandardMaterial({color:'#1f3d66', roughness:.8});
      const cap = new THREE.Group(); cap.scale.setScalar(.93); const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 12, 0, Math.PI*2, 0, Math.PI*.5), capM); dome.scale.set(1, .74, 1.06); dome.castShadow = true; cap.add(dome);
      const bg = new THREE.CylinderGeometry(r*.92, r*.92, r*.05, 28, 1, false, -Math.PI*.42, Math.PI*.84); bg.scale(1, 1, 1.15); const brim = new THREE.Mesh(bg, capU); brim.position.set(0, r*.04, r*.5); brim.rotation.x = .1; brim.castShadow = true; cap.add(brim);
      const btn = new THREE.Mesh(new THREE.SphereGeometry(r*.07, 10, 6), capM); btn.position.y = r*.74; cap.add(btn);
      /* visor: brim plus a band, no crown */ const visor = new THREE.Group(); { const vb = new THREE.Mesh(bg.clone(), capU), band = new THREE.Mesh(new THREE.CylinderGeometry(r*1.01, r*1.01, r*.22, 28, 1, true), capM); band.material = capM; vb.position.set(0, r*.04, r*.5); vb.rotation.x = .1; band.position.y = r*.1; band.scale.z = 1.06; visor.add(vb, band); }
      /* bucket hat */ const bucket = new THREE.Group(); { const cr = new THREE.Mesh(new THREE.CylinderGeometry(r*.86, r*1.02, r*.62, 28, 1), capM), br = new THREE.Mesh(new THREE.CylinderGeometry(r*1.5, r*1.08, r*.16, 28, 1, true), capM); cr.position.y = r*.34; br.position.y = r*.02; cr.castShadow = br.castShadow = true; capM.side = THREE.DoubleSide; bucket.add(cr, br); }
      /* flat cap */ const flat = new THREE.Group(); { const fc = new THREE.Mesh(new THREE.SphereGeometry(r*1.04, 24, 10, 0, Math.PI*2, 0, Math.PI*.5), capM); fc.scale.set(1, .42, 1.22); fc.position.z = r*.12; const fb = new THREE.Mesh(bg.clone(), capU); fb.scale.set(.75, 1, .7); fb.position.set(0, r*.02, r*.62); fb.rotation.x = .3; flat.add(fc, fb); }
      for (const h of [visor, bucket, flat]){ h.visible = false; cap.add(h); }
      REMY.hats = {cap:[dome, brim, btn], visor, bucket, flat};
      const hsc = new THREE.Vector3().setFromMatrixScale(hInv).x; cap.position.set(c.x, top - r*.74 + r*.02, c.z + r*.04).applyMatrix4(hInv); cap.quaternion.copy(hRot); cap.scale.multiplyScalar(hsc); N.Head.add(cap); REMY.cap = cap; REMY.capM = capM; REMY.capU = capU;
      /* sunglasses: a wrap lens across the eyes */
      let eb = null; for (const m of wrap.children) if (m.isSkinnedMesh && m.name === 'Eyes'){ m.geometry.computeBoundingBox(); eb = m.geometry.boundingBox; }
      if (!eb) for (const m of wrap.children) if (m.isSkinnedMesh && m.material === M.Eyelash){ m.geometry.computeBoundingBox(); eb = m.geometry.boundingBox; }
      if (eb){ const ec = eb.getCenter(new THREE.Vector3()), ew = eb.max.x - eb.min.x; const lensM = new THREE.MeshPhysicalMaterial({color:'#101214', roughness:.08, metalness:.4, clearcoat:1}), frM = new THREE.MeshStandardMaterial({color:'#1b1c1f', roughness:.4});
        const sg = new THREE.Group(), lg = new THREE.CylinderGeometry(ew*.95, ew*.95, ew*.28, 24, 1, true, -Math.PI*.36, Math.PI*.72); const lens = new THREE.Mesh(lg, lensM); lens.scale.set(1, 1, .78); lens.position.z = -ew*.62; sg.add(lens);
        const tg = new THREE.BoxGeometry(ew*.04, ew*.05, ew*1.1); for (const sx of [-1, 1]){ const t = new THREE.Mesh(tg, frM); t.position.set(sx*ew*.9, ew*.03, -ew*.9); sg.add(t); }
        sg.position.set(ec.x, ec.y, ec.z).applyMatrix4(hInv); sg.quaternion.copy(hRot); sg.scale.setScalar(hsc); N.Head.add(sg); REMY.shades = sg; REMY.lensM = lensM; REMY.frM = frM; } } }
  REMY.wrap = wrap; REMY.N = N; REMY.ours = []; golfer.root.traverse(o => { if (o.isMesh) REMY.ours.push(o); });
  REMY.M = M; if (M.Shoes){ REMY.shoeBase = M.Shoes.color.clone(); } scene.add(wrap); REMY.ok = true; lockerApply();
} catch(e){ console.warn('remy', e); } })();
const rq = new THREE.Quaternion(), rq2 = new THREE.Quaternion(), rv = new THREE.Vector3(), rv2 = new THREE.Vector3(), rv3 = new THREE.Vector3(), rv4 = new THREE.Vector3();
function rSetW(bo, q){ bo.parent.getWorldQuaternion(rq2); bo.quaternion.copy(rq2.invert().multiply(q)); bo.updateMatrixWorld(true); }
/* two-bone reach: bend the elbow to the right distance, then swing the arm so the wrist lands on t */
function rReach(up, fo, ha, t){ const a = up.getWorldPosition(new THREE.Vector3()), b = fo.getWorldPosition(new THREE.Vector3()), c = ha.getWorldPosition(new THREE.Vector3());
  const l1 = a.distanceTo(b), l2 = b.distanceTo(c), d = clamp(a.distanceTo(t), Math.abs(l1 - l2) + 1e-4, l1 + l2 - 1e-4);
  const cur = Math.acos(clamp(rv.subVectors(a, b).normalize().dot(rv2.subVectors(c, b).normalize()), -1, 1)), want = Math.acos(clamp((l1*l1 + l2*l2 - d*d)/(2*l1*l2), -1, 1));
  const n = rv3.crossVectors(rv.subVectors(b, a), rv2.subVectors(c, b)); if (n.lengthSq() > 1e-10){ n.normalize(); const hw = ha.getWorldQuaternion(new THREE.Quaternion());
    fo.getWorldQuaternion(rq); rSetW(fo, new THREE.Quaternion().setFromAxisAngle(n, cur - want).multiply(rq)); rSetW(ha, hw); }
  const c2 = ha.getWorldPosition(new THREE.Vector3()), hw2 = ha.getWorldQuaternion(new THREE.Quaternion());
  up.getWorldQuaternion(rq); rSetW(up, new THREE.Quaternion().setFromUnitVectors(rv.subVectors(c2, a).normalize(), rv2.subVectors(t, a).normalize()).multiply(rq)); rSetW(ha, hw2); }
function remyTick(){ if (!REMY.ok) return; const W = REMY.wrap, fpG = typeof FP !== 'undefined' && FP.hid === 'golfer';
  /* golfer's eyes: you see his real arms and hands on the grip; his head shrinks away so it never blocks the lens */
  const fpF = typeof FP !== 'undefined' && FP.hid === 'golferF', show = REMY.on && golfer.root.visible && !fpF; W.visible = show; if (REMY.N && REMY.N.Head) REMY.N.Head.scale.setScalar(fpG ? .001 : 1); REMY.uFP.value = fpG ? 1 : 0;
  if (REMY.on) for (const m of REMY.ours) if (m.visible) m.visible = false;
  if (!show) return;
  golfer.root.updateMatrixWorld(true); golfer.root.getWorldPosition(W.position); golfer.root.getWorldQuaternion(W.quaternion); const LK = LOCKER, hf = LK.h || 1, bw = LK.w || 1; W.scale.setScalar(REMY.s*hf); W.updateMatrixWorld(true);
  const N = REMY.N, B = golfer.B;
  /* hips: same place as ours */
  const hp = B.hips.getWorldPosition(rv4), gy = golfer.root.getWorldPosition(rv3).y; hp.y = gy + (hp.y - gy)*hf; N.Hips.parent.worldToLocal(hp); N.Hips.position.copy(hp);
  for (const n of ['Spine', 'Spine1', 'Spine2']) N[n].scale.set(bw, 1, bw*(1 + (bw - 1)*.6)); for (const n of ['Neck', 'LeftShoulder', 'RightShoulder']) N[n].scale.set(1/bw, 1, 1/(bw*(1 + (bw - 1)*.6)));
  for (const [n, o] of [['Hips', 'hips'], ['Spine', 'spine'], ['Spine1', null], ['Spine2', 'chest'], ['Neck', 'neck'], ['Head', 'head'], ['LeftArm', 'L_up'], ['LeftForeArm', 'L_fore'], ['LeftHand', 'L_hand'], ['RightArm', 'R_up'], ['RightForeArm', 'R_fore'], ['RightHand', 'R_hand'],
    ['LeftUpLeg', 'L_thigh'], ['LeftLeg', 'L_shin'], ['LeftFoot', 'L_foot'], ['RightUpLeg', 'R_thigh'], ['RightLeg', 'R_shin'], ['RightFoot', 'R_foot']]){
    const ow = o ? B[o].getWorldQuaternion(new THREE.Quaternion()) : B.spine.getWorldQuaternion(new THREE.Quaternion()).slerp(B.chest.getWorldQuaternion(rq), .5);
    golfer.root.getWorldQuaternion(rq); /* ours rests at identity under the root, his at rest[n] under the wrap (same facing) */
    rSetW(N[n], ow.multiply(rq.invert()).premultiply(new THREE.Quaternion()).multiply(W.quaternion).multiply(REMY.rest[n])); }
  /* hands: with a club, palm against the grip and fingers across it (built from the club, not copied); otherwise onto our wrists */
  const cg = GS && GS.club && clubGs[GS.club.k], hold = !!(cg && cg.visible && golfer.handWorld('L').distanceTo(cg.getWorldPosition(rv)) < .13);
  if (hold){ cg.updateMatrixWorld(); const yL = clamp(cg.worldToLocal(golfer.handWorld('L')).y + .03, .03, .1), yR = clamp(cg.worldToLocal(golfer.handWorld('R')).y + .03, yL + .066, yL + .085), cq = cg.getWorldQuaternion(new THREE.Quaternion()), SG = window.__rf || [-1, -1];
    /* the trail hand only joins the grip when it is actually there (swings, putts, address); in a fist pump, a wave or a walk it stays free */
    const holdR = golfer.handWorld('R').distanceTo(cg.getWorldPosition(new THREE.Vector3())) < .2;
    for (const [s, k, y, sg] of [['Left', 'L', yL, SG[0]], ['Right', 'R', yR, SG[1]]]){ if (k === 'R' && !holdR) continue;
      const w = cg.worldToLocal(B[k + '_hand'].getWorldPosition(new THREE.Vector3())), a = Math.atan2(-w.z, w.x), S = cg.localToWorld(new THREE.Vector3(0, y, 0));
      /* the palms face each other along the clubface direction (lead palm away from the target, trail palm toward it); the fingers run across the shaft */
      const cx = new THREE.Vector3(1, 0, 0).applyQuaternion(cq), cz = new THREE.Vector3(0, 0, 1).applyQuaternion(cq);
      /* a real grip: the hand runs on from the forearm (a little hinge only), the palm faces the shaft and the shaft crosses the fingers */
      const NS = window.__ns || [-1, 1], nC = cz.clone().multiplyScalar((s === 'Left' ? -1 : 1)*NS[s === 'Left' ? 0 : 1]), fC = cx.clone().multiplyScalar(sg), f0 = new THREE.Vector3(s === 'Left' ? 1 : -1, 0, 0), n0 = new THREE.Vector3(0, -1, 0), pl = REMY['palm' + s]*REMY.s, HW = window.__hw ?? .04;
      const M0t = new THREE.Matrix4().makeBasis(f0, n0, f0.clone().cross(n0)).transpose();
      const place = (fd, n) => { const R = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(fd, n, fd.clone().cross(n)).multiply(M0t)), hq = R.multiply(REMY['q0' + s]);
        const wr = S.clone().addScaledVector(n, -(.0118 + .014)).addScaledVector(fd, -pl*(window.__pf || .95)); rReach(N[s + 'Arm'], N[s + 'ForeArm'], N[s + 'Hand'], wr); rSetW(N[s + 'Hand'], hq); return hq; };
      /* the shaft lies against the palm (palm normal square to both the shaft and the hand), and each thumb points down the shaft */
      const sa = new THREE.Vector3(0, 1, 0).applyQuaternion(cq), palmN = fd => fd.clone().cross(sa).normalize().multiplyScalar((s === 'Left' ? -1 : 1)*NS[s === 'Left' ? 0 : 1]);
      let hq = place(fC, palmN(fC));
      for (let it = 0; it < 3; it++){ const fa = N[s + 'Hand'].getWorldPosition(new THREE.Vector3()).sub(N[s + 'ForeArm'].getWorldPosition(new THREE.Vector3())).normalize();
        const fd = fa.clone().lerp(fC, HW).normalize(); hq = place(fd, palmN(fd)); }
      rWrist(N[s + 'ForeArm'], N[s + 'Hand'], hq); } }
  else for (const [s, k] of [['Left', 'L'], ['Right', 'R']]) rReach(N[s + 'Arm'], N[s + 'ForeArm'], N[s + 'Hand'], B[k + '_hand'].getWorldPosition(new THREE.Vector3()));
  /* fingers */
  const TH = window.__th || (hold ? [{ax:[0, 0, -1], a:[.9, .3, .2]}, {ax:[0, 1, 0], a:[.9, .3, .2]}] : null); for (const c of REMY.curl){ c.b.quaternion.copy(c.q0); const FS = window.__fs || [1.55, 1.55], fsg = FS[c.L ? 0 : 1]; if (c.th && TH){ const t = TH[c.L ? 0 : 1]; c.b.quaternion.multiply(rq.setFromAxisAngle(t.ax ? new THREE.Vector3(...t.ax) : c.ax, (t.a[c.j - 1] ?? 0))); continue; } if (hold) c.b.quaternion.multiply(rq.setFromAxisAngle(c.ax, c.ang*(c.th ? 1 : fsg))); else c.b.quaternion.multiply(rq.setFromAxisAngle(c.ax, c.ang*.25)); }
  W.updateMatrixWorld(true); }
window.__remy = REMY;

/* ======================= locker: customize the golfer and ball ======================= */
const LOCKER_OPTS = {
  shirt:[['Navy', '#2d4a80'], ['White', '#f1f1ee'], ['Black', '#2a2a2e'], ['Red', '#b8333a'], ['Sky', '#7fb0dc'], ['Green', '#2f6b45'], ['Pink', '#e59ab4']],
  pants:[['Charcoal', '#2a2c31'], ['Khaki', '#a8987a'], ['White', '#dcdcd6'], ['Navy', '#1e2a44'], ['Black', '#161618'], ['Grey', '#7c7f86']],
  hat:[['Cap', 'cap'], ['Visor', 'visor'], ['None', null]],
  cap:[['White', '#f2f2ee'], ['Navy', '#1f3d66'], ['Black', '#222226'], ['Red', '#b8333a'], ['Tan', '#c8b48e']],
  shades:[['None', null], ['Black', '#101214'], ['Blue mirror', '#2f5fa8'], ['Gold mirror', '#b8892a']],
  shoes:[['White', '#ffffff'], ['Black', '#3a3a3e'], ['Grey', '#9a9ca2'], ['Brown', '#8a5a36'], ['Navy', '#4a5f8a']],
  bag:[['Navy', '#1f3d66', '#e8c547'], ['Black', '#1a1b1e', '#d9d9d9'], ['White', '#eeeeea', '#1f3d66'], ['Red', '#9e2a30', '#f2f2ee'], ['Green', '#1f5a33', '#e8c547']],
  glove:[['White', '#f2f2ee'], ['Black', '#222226'], ['Tan', '#c9a679'], ['None', null]],
  ball:[['White', '#ffffff'], ['Yellow', '#f4e64a'], ['Orange', '#ff8a2a'], ['Pink', '#ff7fb2'], ['Green', '#7dff6a']],
  height:[["5'8\"", .955], ["5'11\"", 1], ["6'1\"", 1.03], ["6'3\"", 1.06], ["6'5\"", 1.09]],
  build:[['Slim', .93], ['Athletic', 1], ['Solid', 1.07], ['Heavy', 1.15]] };
const LK_KEYS = ['shirt', 'pants', 'hat', 'cap', 'shades', 'shoes', 'glove', 'ball', 'bag', 'height', 'build'];
const LOCKER = Object.assign({shirt:0, pants:0, hat:0, cap:0, shades:0, shoes:0, glove:0, ball:0, bag:0, height:1, build:1}, store.get('locker', {}));
if (LOCKER.cap > 4){ LOCKER.cap = 0; LOCKER.hat = 2; } if (LOCKER.hat > 2) LOCKER.hat = 0;
function lockerApply(){ const O = LOCKER_OPTS, L = LOCKER; L.h = O.height[L.height][1]; L.w = O.build[L.build][1];
  if (typeof ballM !== 'undefined') ballM.material.color.set(O.ball[L.ball][1]);
  if (typeof bag !== 'undefined' && bag.userData.mats && bag.userData.mats.navy){ bag.userData.mats.navy.color.set(O.bag[L.bag][1]); bag.userData.mats.gold.color.set(O.bag[L.bag][2]); }
  if (!REMY.ok) return; REMY.M.Top.color.set(O.shirt[L.shirt][1]); REMY.M.Bottom.color.set(O.pants[L.pants][1]); REMY.uPants.value.set(O.pants[L.pants][1]).multiplyScalar(.82);
  const c = O.cap[L.cap][1], hs = O.hat[L.hat][1]; if (REMY.cap){ REMY.cap.visible = !!hs; REMY.capM.color.set(c); REMY.capU.color.set(c === '#f2f2ee' ? '#1f3d66' : c);
    for (const m of REMY.hats.cap) m.visible = hs === 'cap'; for (const k of ['visor', 'bucket', 'flat']) REMY.hats[k].visible = hs === k; }
  const sd = O.shades[L.shades][1]; if (REMY.shades){ REMY.shades.visible = !!sd; if (sd) REMY.lensM.color.set(sd); }
  if (REMY.M.Shoes) REMY.M.Shoes.color.set(O.shoes[L.shoes][1]);
  const g = O.glove[L.glove][1]; REMY.uGloveOn.value = g ? 1 : 0; if (g) REMY.uGlove.value.set(g); }
function lockerUI(){ const box = document.getElementById('lkBody'); if (!box) return; const lab = {shirt:'Shirt', pants:'Trousers', hat:'Hat', cap:'Hat color', shades:'Sunglasses', shoes:'Shoes', glove:'Glove', ball:'Ball', bag:'Bag', height:'Height', build:'Build'};
  box.innerHTML = LK_KEYS.map(k => `<div class="lkRow"><b>${lab[k]}</b><div class="chips">${LOCKER_OPTS[k].map(([n, v], i) => `<button data-k="${k}" data-i="${i}" class="${LOCKER[k] === i ? 'on' : ''}" ${typeof lkLocked === 'function' && lkLocked(k, i) ? `disabled title="${typeof lkWhy === 'function' ? lkWhy(k, i) : 'Win it in Beat the Legend'}"` : ''}>${typeof v === 'string' && v[0] === '#' ? `<span class="sw" style="background:${v}"></span>` : ''}${typeof lkLocked === 'function' && lkLocked(k, i) ? '🔒 ' : ''}${n}</button>`).join('')}</div></div>`).join('');
  box.querySelectorAll('button').forEach(b => b.onclick = () => { LOCKER[b.dataset.k] = +b.dataset.i; store.set('locker', Object.fromEntries(LK_KEYS.map(k => [k, LOCKER[k]]))); lockerApply(); lockerUI(); }); }
{ const b = document.getElementById('bLocker'); if (b) b.onclick = () => { lockerUI(); document.getElementById('lockerM').classList.remove('hide'); };
  const c = document.getElementById('lkClose'); if (c) c.onclick = () => document.getElementById('lockerM').classList.add('hide'); }
lockerApply();

/* a real forearm turns with the hand: give the forearm most of the hand's twist (about the forearm's own axis, so nothing moves),
   and never let the wrist bend past what a wrist can do */
const rwA = new THREE.Vector3(), rwQ = new THREE.Quaternion(), rwT = new THREE.Quaternion(), rwS = new THREE.Quaternion();
function rWrist(F, Hd, hq){ rwA.copy(Hd.position).normalize(); const q = Hd.quaternion;
  const p = rwA.clone().multiplyScalar(q.x*rwA.x + q.y*rwA.y + q.z*rwA.z); rwT.set(p.x, p.y, p.z, q.w).normalize(); /* twist of the hand about the forearm axis */
  const share = rwT.clone().slerp(new THREE.Quaternion(), .3); F.quaternion.multiply(share); F.updateMatrixWorld(true); rSetW(Hd, hq);
  /* limit the bend */ const q2 = Hd.quaternion, p2 = rwA.clone().multiplyScalar(q2.x*rwA.x + q2.y*rwA.y + q2.z*rwA.z); rwT.set(p2.x, p2.y, p2.z, q2.w).normalize();
  rwS.copy(rwT).invert().premultiply(q2); /* swing = q * twist^-1 */ const ang = 2*Math.acos(Math.min(1, Math.abs(rwS.w))), lim = 1.15;
  if (ang > lim){ rwS.slerp(new THREE.Quaternion(), 1 - lim/ang); q2.copy(rwS).multiply(rwT); } Hd.updateMatrixWorld(true); }
window.__wristAng = () => { const N = REMY.N, o = {}; for (const s of ['Left', 'Right']){ const e = N[s + 'ForeArm'].getWorldPosition(new THREE.Vector3()), w = N[s + 'Hand'].getWorldPosition(new THREE.Vector3()), m = N[s + 'HandMiddle1'].getWorldPosition(new THREE.Vector3());
  o[s] = Math.round(w.clone().sub(e).angleTo(m.clone().sub(w))*57.3); } return o; };
window.__holdDbg = () => { const cg = GS && GS.club && clubGs[GS.club.k]; return cg ? +golfer.handWorld('L').distanceTo(cg.getWorldPosition(new THREE.Vector3())).toFixed(3) : null; };
window.__gripY = () => { const cg = GS && GS.club && clubGs[GS.club.k]; if (!cg || !REMY.N) return null; cg.updateMatrixWorld(true); const N = REMY.N, o = {};
  for (const s of ['Left', 'Right']){ const v = new THREE.Vector3(); const ys = []; for (const nm of [s + 'Hand', s + 'HandMiddle1', s + 'HandMiddle3', s + 'HandIndex1', s + 'HandPinky1']){ const b = N[nm]; if (!b) continue; b.getWorldPosition(v); const l = cg.worldToLocal(v.clone()); ys.push(nm.replace(s + 'Hand', '') + ':' + l.y.toFixed(3) + '/' + Math.hypot(l.x, l.z).toFixed(3)); } o[s] = ys.join(' '); } return o; };

/* ======================= Hole-in-One Challenge =======================
   One par 3 a day, from the courses' real par 3s, with the same pin, wind and weather for everyone, and 5 balls.
   The closest ball is today's score. An ace has to be earned: it only drops off a great swing (power on the mark, a straight
   path, perfect tempo, measured before any easy-mode help). Anything else that finds the hole catches the lip.
   Saved: today's balls (so a quit doesn't re-roll them), the daily streak, the best distance ever and total aces. */
/* the challenge's shot spread, as a share of normal: great swing, clean and on the mark, one of the two, neither (tuned by simulation) */
const HIO_Q = [.12, .55, .8, 1, .3];
const HIO_BALLS = 5, HIO_URL = 'https://clutchbuyer0.github.io/pocket-read/golf/';
const HIO_P3 = (() => { const L = []; for (const k of COURSE_KEYS) COURSES[k].holes.forEach((h, i) => { if (h[0] === 3) L.push([k, i]); }); return L; })();
let HIO = store.get('hio', {streak:0, last:null, best:null, aces:0, days:{}}), hioPrevRole = null, hioPractice = false;
function hioSave(){ store.set('hio', HIO); }
const dayOff = (d, n) => { const t = new Date(d + 'T12:00:00'); t.setDate(t.getDate() + n); return t.toISOString().slice(0, 10); };
function hioToday(){ const d = today(), seed = hashS('hio-v1/' + d), r = rngF(seed), pick = HIO_P3[seed % HIO_P3.length];
  return {d, seed, course:pick[0], hi:pick[1], windBase:(2 + r()*12)*(COURSES[pick[0]].wind || 1), windDir:r()*Math.PI*2, wx:['clear', 'clear', 'golden', 'overcast', 'evening'][Math.floor(r()*5)]}; }
const hioDay = () => { const t = store.get('hioDay', null); return t && t.d === today() ? t : null; };
/* feet and inches, or yards when it is a long way off */
function hioDist(m){ if (m == null) return '–'; if (m <= 0) return 'IN THE HOLE'; const f = m*3.28084; if (f >= 99.5) return Math.round(m*YD) + ' yds';
  const ft = Math.floor(f), inch = Math.round((f - ft)*12); return inch === 12 ? `${ft + 1} ft` : ft ? `${ft} ft ${inch} in` : `${inch} in`; }
function startHio(practice){ ac(); startAmb(); const T = hioToday(), day = hioDay();
  hioPractice = !!practice || !!(day && day.done); if (hioPrevRole == null){ hioPrevRole = role; } role = 'both';
  ROUND = {hio:true, practice:hioPractice, daily:true, seed:T.seed, course:T.course, holeIdx:[T.hi], pars:[3], scores:[], hole:0, date:T.d, windBase:T.windBase, windDir:T.windDir, good:0, wx:T.wx,
    shots:hioPractice ? [] : (day ? day.shots.slice() : []), balls:0};
  ROUND.balls = ROUND.shots.length; $('menu').classList.add('hide'); $('over').classList.add('hide'); $('hioM').classList.add('hide');
  if (ROUND.balls >= HIO_BALLS) return hioEnd(); startHole(0); }
function hioLeave(){ if (hioPrevRole != null){ role = hioPrevRole; hioPrevRole = null; } $('coach').classList.add('hide'); }
const hioBest = R => { const v = R.shots.filter(s => s != null); return v.length ? Math.min(...v) : null; };
function hioFresh(){ if (!ROUND || !ROUND.hio) return; S.ball = [H.tee[0], H.height(H.tee[0], H.tee[1]) + BR + .03, H.tee[1]]; S.strokes = 0; S.tee = true; S.lie = 5; S.prev = null;
  ballM.visible = true; ballM.scale.setScalar(1); tracer.visible = false; hud(); callout(`Ball ${ROUND.balls + 1} of ${HIO_BALLS}`, ROUND.balls ? `Best so far: ${hioDist(hioBest(ROUND))}` : '', 'gold');
  if (ROUND.balls === HIO_BALLS - 1) say('w_hio_last', {}, true); prepareShot(); }
/* a ball is done: how close, the commentary, then the next ball or the results */
function hioFinish(res){ const R = ROUND, ace = res.type === 'holed', wet = res.type === 'water' || res.type === 'ob';
  const d = ace ? 0 : wet ? null : Math.hypot(res.x - H.pin[0], res.z - H.pin[1]), prev = hioBest(R);
  R.shots.push(d); R.balls = R.shots.length; hud(); if (!R.practice) store.set('hioDay', {d:R.date, shots:R.shots, done:R.balls >= HIO_BALLS});
  const best = d != null && (prev == null || d < prev), f = d != null ? Math.max(1, Math.round(d*3.28084)) : 0; mode = 'wait';
  if (ace){ mode = 'holed'; crowdReact('cheer', 1.9); SND.roar(1.3); try { navigator.vibrate && navigator.vibrate([90, 60, 140, 60, 260]); } catch(e){}
    callout('HOLE IN ONE!', 'A perfect read and a perfect swing.', 'gold'); say('w_hio_ace', {}, true); say('j_hio_ace');
    if (!R.practice){ HIO.aces = (HIO.aces || 0) + 1; hioSave(); }
    /* the slow-motion replay, then the celebration, then on */
    setTimeout(() => { replayStart(); if (REPLAY){ REPLAY.slow = .42; REPLAY.cele = 3; $('replayTag').textContent = '▶ SLOW-MO REPLAY'; } }, 2600); }
  else { const lip = shot && shot.sim.ev && shot.sim.ev.some(e => e.type === 'lip') && d != null && d < 1.5;
    callout(wet ? (res.type === 'water' ? 'WET' : 'OUT OF BOUNDS') : hioDist(d), wet ? `Ball ${R.balls} of ${HIO_BALLS} gone` : `${lip ? 'Caught the lip! ' : ''}Ball ${R.balls} of ${HIO_BALLS}${best && prev != null ? ' · new best!' : prev != null ? ' · best ' + hioDist(Math.min(prev, d)) : ''}`, wet ? 'bad' : d < 3 ? 'good' : d < 9 ? 'gold' : 'bad');
    if (wet) say('w_hio_wet', {}, true); else if (lip) say('j_hio_lip', {}, true); else if (f <= 8) say('w_hio_close', {f}, true); else if (f < 100) say('w_hio_good', {f}, true); else say('w_hio_far', {}, true);
    if (best && prev != null) say('j_hio_best');
    if (d != null && d < 3) crowdReact('cheer', d < 1 ? 1.2 : .8); else if (d != null && d < 9) crowdReact('clap', .6); }
  later(() => { if (!ROUND || !ROUND.hio) return; if (R.balls >= HIO_BALLS) hioEnd(); else hioFresh(); }, ace ? 3000 : 3200); }
/* the day's result: stats, the five balls, share */
function hioEnd(){ const R = ROUND, best = hioBest(R), first = !store.get('onboarded2', false); hioLeave(); mode = 'over'; camMode = 'menu'; hideCard(); aimVis(false); $('hud').classList.add('hide');
  if (!R.practice && !(HIO.days || {})[R.date]){ HIO.days = HIO.days || {}; HIO.days[R.date] = best == null ? -1 : best;
    HIO.streak = HIO.last === dayOff(R.date, -1) ? (HIO.streak || 0) + 1 : HIO.last === R.date ? HIO.streak : 1; HIO.last = R.date;
    if (best != null && (HIO.best == null || best < HIO.best)) HIO.best = best; hioSave(); }
  store.set('onboarded2', true);
  const T = hioToday(), C = COURSES[T.course], hn = T.hi + 1, yds = Math.round(C.holes[T.hi][1]);
  $('hioT').textContent = best === 0 ? 'HOLE IN ONE!' : R.practice ? 'Practice done' : 'Today’s challenge';
  $('hioS').textContent = `${C.short || C.n} · hole ${hn} · ${yds} yds${R.practice ? ' · practice (doesn’t count)' : ''}`;
  $('hioBig').innerHTML = `<small>Closest</small><b>${best == null ? 'No ball on' : hioDist(best)}</b>`;
  $('hioBalls').innerHTML = R.shots.map((s, i) => `<div class="${s === best && s != null ? 'best' : ''}"><small>Ball ${i + 1}</small><b>${s == null ? 'Wet' : hioDist(s)}</b></div>`).join('');
  $('hioStats').innerHTML = `<div><small>Daily streak</small><b>${HIO.streak || 0}</b><em>day${HIO.streak === 1 ? '' : 's'}</em></div><div><small>Best ever</small><b>${HIO.best == null ? '–' : hioDist(HIO.best)}</b></div><div><small>Aces</small><b>${HIO.aces || 0}</b></div>`;
  $('hioShare').classList.toggle('hide', R.practice); $('hioCareer').classList.toggle('big', first); $('hioCareer').classList.toggle('ghost', !first);
  $('hioNote').textContent = first ? 'Nice start. Ready for the real thing? In Career mode you caddie a pro from the mini-tour to the big time.' : 'A new hole every day. Come back tomorrow to keep your streak.';
  $('hioM').classList.remove('hide'); }
function hioShareTxt(){ const day = hioDay(), shots = day ? day.shots : [], best = shots.filter(s => s != null).length ? Math.min(...shots.filter(s => s != null)) : null, T = hioToday(), C = COURSES[T.course];
  const em = shots.map(s => s == null ? '💧' : s === 0 ? '🕳️' : s < .91 ? '🟩' : s < 3 ? '🟨' : s < 9 ? '🟧' : '⬜').join('');
  const dt = new Date(T.d + 'T12:00:00').toLocaleDateString('en-US', {month:'short', day:'numeric'});
  return `⛳ Caddie Hole-in-One Challenge · ${dt}\n${best === 0 ? '🕳️ HOLE IN ONE!' : '🎯 Closest: ' + (best == null ? 'no ball on' : hioDist(best))} · ${C.short || C.n} #${T.hi + 1}\n${em}${HIO.streak > 1 ? `  🔥 ${HIO.streak}-day streak` : ''}${window.CRAZY ? '' : '\n' + HIO_URL}`; }
function copyText(t, btn, label){ const done = () => { btn.textContent = 'Copied!'; setTimeout(() => btn.textContent = label, 1600); };
  const fall = () => { try { const ta = document.createElement('textarea'); ta.value = t; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); if (ok) return done(); } catch(e){} prompt('Copy your result:', t); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, fall); else fall(); }
$('hioShare').onclick = () => copyText(hioShareTxt(), $('hioShare'), 'Share result');
$('hioAgain').onclick = () => startHio(true);
$('hioCareer').onclick = () => { $('hioM').classList.add('hide'); ac(); carHub(); };
$('hioMenu').onclick = () => { $('hioM').classList.add('hide'); showMenu(); };
$('bHio').onclick = () => { const day = hioDay(); if (day && day.done){ ROUND = {hio:true, practice:false, date:today(), shots:day.shots}; hioPrevRole = role; hioEnd(); } else startHio(false); };
function hioMenuTxt(){ const day = hioDay(), b = $('bHio'); if (!b) return; const best = day && day.shots.filter(s => s != null).length ? Math.min(...day.shots.filter(s => s != null)) : null;
  b.innerHTML = `Hole-in-One Challenge<small>${day && day.done ? `Today: ${best == null ? 'no ball on' : hioDist(best)} · see result` : day ? `Ball ${day.shots.length + 1} of ${HIO_BALLS} next` : 'New hole today · 5 balls'}${HIO.streak ? ` · 🔥 ${HIO.streak}` : ''}</small>`; }
/* ---- the first time: straight into today's challenge, club picked, two short tips ---- */
const firstTime = (() => { try { return !store.get('onboarded2', false) && !Object.keys(localStorage).some(k => k.startsWith('pocketread.golf.') && !/\.(gfx|mute|talk)$/.test(k)); } catch(e){ return false; } })();
let coachStep = 0;
function coach(txt){ const el = $('coach'); if (!txt){ el.classList.add('hide'); return; } el.innerHTML = `<i>Tip ${coachStep}/2</i><span>${txt}</span>`; el.classList.remove('hide'); }
let coachTick = function(){ if (!ROUND || !ROUND.hio || !ROUND.coach) return; if (mode === 'aim' && coachStep === 0){ coachStep = 1; coach('Your caddie already picked the club and the line for the wind. Tap <b>Address the ball</b> when you’re ready.'); }
  else if (mode === 'address' && coachStep <= 1){ coachStep = 2; coach(swingMode === 'meter' ? 'Tap to start, tap at the top, then tap again right on the <b>yellow mark</b>. Smooth and even goes straight.' : swingMode === 'hold' ? 'Hold to swing back, let go right at the <b>yellow mark</b>. Smooth and even goes straight.' : 'Pull your thumb <b>down</b> to the yellow mark, then push straight <b>up</b> in one smooth move. Straight up goes straight.'); }
  else if ((mode === 'flight' || mode === 'roll') && coachStep === 2){ coachStep = 3; coach(null); ROUND.coach = false; } };
setInterval(() => coachTick(), 300);
window.__hio = {startHio, hioEnd, hioShareTxt, hioToday, get HIO(){ return HIO; }, HIO_P3, firstTime};
function hioWelcome(){ mode = 'menu'; camMode = 'menu'; $('menu').classList.add('hide'); $('hud').classList.add('hide'); hideCard(); aimVis(false); const T = hioToday(), C = COURSES[T.course];
  $('hwHole').textContent = `${C.short || C.n} · hole ${T.hi + 1} · ${Math.round(C.holes[T.hi][1])} yds · par 3`; $('hioW').classList.remove('hide'); }
$('hwGo').onclick = () => { $('hioW').classList.add('hide'); coachStep = 0; startHio(false); if (ROUND) ROUND.coach = true; };
$('hwSkip').onclick = () => { $('hioW').classList.add('hide'); store.set('onboarded2', true); showMenu(); };
/* test hooks: play the challenge on a chosen par 3, and drive shots directly */
function startHioAt(k, hi){ const T = hioToday(); startHio(true); ROUND.course = k; ROUND.holeIdx = [hi]; ROUND.windBase = T.windBase*(COURSES[k].wind || 1)/(COURSES[T.course].wind || 1); startHole(0); }
window.__hio.startHioAt = startHioAt;
window.__sim = {get S(){ return S; }, get H(){ return H; }, get ROUND(){ return ROUND; }, get shot(){ return shot; }, cadApply, hit, targetP, setMode: m => { mode = m; }, get mode(){ return mode; }, endIntro};
window.__CLUBS = CLUBS;
window.__hioShare = () => hioShareTxt();

/* ======================= the big moment =======================
   When the ball is struck the physics already knows the whole path. If it will drop, catch the lip, or pass or finish
   within about a foot, the last stretch to the cup plays in slow motion: a low camera behind the ball closes in, the
   gallery goes quiet and a heartbeat quickens. Only the playback speed and the camera change, never the ball.
   In: snap to full speed with a roar. Out: a groan. Near misses get it too, so it never gives the result away. */
let dramaOn = store.get('drama', true), DRAMA = null;
const DR = {slow:.33, lead:.95, post:.32, near:.3, pass:.15};
/* short putts only when it is to win: the last hole of an event's final round, or a playoff */
function dramaWin(){ const C = ROUND && ROUND.career; if (!C) return false; if (ROUND.po) return true; return C.rnd === C.rounds - 1 && ROUND.hole === ROUND.pars.length - 1; }
function dramaPlan(sh){ if (!dramaOn || !sh || !H || !ROUND || ROUND.range || (ROUND.lg && (ROUND.lg.turn === 'riv' || ROUND.lg.sim))) return null;
  const P = sh.sim.pts, pin = H.pin, res = sh.sim.res, ev = sh.sim.ev, cupE = ev.find(e => e.type === 'cup'), lipE = ev.find(e => e.type === 'lip');
  const t0 = sh.putt ? 0 : (sh.sim.landed ? sh.sim.landed[3] : 0); let best = 1e9, bt = null;
  for (const q of P){ if (q[3] < t0) continue; if (q[1] - H.height(q[0], q[2]) > .3) continue; const d = Math.hypot(q[0] - pin[0], q[2] - pin[1]); if (d < best){ best = d; bt = q[3]; } }
  const fin = res.type === 'holed' ? 0 : Math.hypot(res.x - pin[0], res.z - pin[1]);
  const kind = res.type === 'holed' ? 'in' : lipE ? 'lip' : (fin < DR.near || best < DR.pass) && res.type === 'stop' ? 'near' : null; if (!kind) return null;
  const d0 = Math.hypot(pin[0] - sh.start[0], pin[1] - sh.start[2]); if (sh.putt && d0 < 4.6 && !dramaWin()) return null;
  /* the moment of truth: the drop, the lip, or the closest it comes (or where it stops, if it dies beside the hole) */
  let tc = cupE ? cupE.t : lipE ? lipE.t : bt; if (tc == null) return null; if (kind === 'near' && fin < DR.near && fin <= best + .02) tc = Math.min(sh.sim.T, Math.max(tc, sh.sim.T - .25));
  const ts = Math.max(.12, tc - DR.lead); return {kind, ts, tc, te:tc + DR.post, on:false, done:false, beat:0}; }
function dramaStart(){ const D = shot.drama; D.on = true; DRAMA = D; talkStop(); $('skip').classList.remove('hide'); $('drBars').classList.add('on');
  D.amb0 = amb ? amb.gain.value : 0; const a = ac(); if (a && amb && !muted){ amb.gain.cancelScheduledValues(a.currentTime); amb.gain.setTargetAtTime(.05, a.currentTime, .25); }
  if (typeof CROWD !== 'undefined') CROWD.hush = 1; D.fov0 = cam.fov; }
function dramaStop(){ const D = DRAMA; if (!D) return; D.on = false; D.done = true; DRAMA = null; $('skip').classList.add('hide'); $('drBars').classList.remove('on');
  const a = ac(); if (a && amb && !muted){ amb.gain.cancelScheduledValues(a.currentTime); amb.gain.setTargetAtTime(D.amb0 || .5, a.currentTime, .35); }
  if (typeof CROWD !== 'undefined') CROWD.hush = 0; if (D.fov0 && !fpActive()){ cam.fov = D.fov0; cam.updateProjectionMatrix(); } }
/* the payoff, at the moment the ball drops or slides by */
function dramaPay(D){ if (D.paid) return; D.paid = true; if (D.kind === 'in'){ SND.roar(1.5); crowdReact('cheer', 1.6); } else { crowdReact('groan', 1); shot.groaned = true; } }
function heartbeat(k){ tone(58, .11, .55*k, 'sine', 38); setTimeout(() => tone(52, .1, .38*k, 'sine', 34), 150); }
/* called every frame of a live shot: returns the playback rate */
function dramaRate(rate, dt){ const D = shot && shot.drama; if (!D || D.done) return rate; const t = shot.t;
  if (!D.on){ if (t >= D.ts) dramaStart(); else return rate; }
  if (D.kind === 'in' && t >= D.tc){ dramaPay(D); dramaStop(); return 1; }
  if (t >= D.te){ dramaPay(D); dramaStop(); return rate; }
  if (D.kind !== 'in' && t >= D.tc + .08) dramaPay(D);
  /* the heart speeds up as the ball closes in */
  const u = clamp((t - D.ts)/Math.max(.01, D.tc - D.ts), 0, 1), now = performance.now()/1000, bpm = 72 + 88*u*u;
  if (now >= D.beat){ heartbeat(.6 + .4*u); D.beat = now + 60/bpm; }
  return lerp(1, DR.slow, smooth(D.ts, D.ts + .12, t)); }
/* the camera: low behind the ball, closing in on the cup (TV view; the eyes views keep their own) */
function dramaCam(dt){ const D = DRAMA; if (!D || !D.on || fpActive()) return false; const p = ballAt(shot.t), pin = H.pin;
  let dx = pin[0] - p[0], dz = pin[1] - p[2], l = Math.hypot(dx, dz); if (l < .25){ dx = shot.T[0]; dz = shot.T[1]; l = 1; } dx /= l; dz /= l;
  const u = clamp((shot.t - D.ts)/Math.max(.01, D.tc - D.ts), 0, 1), back = lerp(2.4, 1.05, u), rx = -dz, rz = dx;
  const cx = p[0] - dx*back + rx*.18, cz = p[2] - dz*back + rz*.18, gy = H.height(cx, cz), air = p[1] - H.height(p[0], p[2]);
  const py = H.height(pin[0], pin[1]); camT.p.set(cx, gy + .16, cz); camT.l.set(lerp(p[0], pin[0], .55), lerp(p[1], py, .55) + .02, lerp(p[2], pin[1], .55));
  /* still in the air: sit low beside the cup, short of it, and let the ball drop into the frame */
  const wa = smooth(.12, .7, air); if (wa > 0){ const T = shot.T, sx = -T[1], sz = T[0], ax = pin[0] - T[0]*2.6 + sx*1.5, az = pin[1] - T[1]*2.6 + sz*1.5;
    camT.p.lerp(V3(ax, H.height(ax, az) + .28, az), wa); camT.l.lerp(V3(lerp(pin[0], p[0], .35), lerp(py + .1, p[1], .4), lerp(pin[1], p[2], .35)), wa); }
  const f = (D.fov0 || 60)*lerp(1, .62, smooth(0, 1, u)); if (Math.abs(cam.fov - f) > .05){ cam.fov = f; cam.updateProjectionMatrix(); }
  return true; }
function dramaSkip(){ const D = DRAMA; if (!D) return; D.skipped = true; dramaStop(); }
$('skip').addEventListener('click', () => { if (DRAMA) dramaSkip(); });
document.addEventListener('pointerdown', e => { if (DRAMA && !e.target.closest('#pauseM, #pause, #mute, #fs, #view')) dramaSkip(); }, true);
$('pDrama').onclick = () => { dramaOn = !dramaOn; store.set('drama', dramaOn); pauseLbls(); };
window.__drama = {dramaPlan, get DRAMA(){ return DRAMA; }, DR};

/* ======================= Beat the Legend =======================
   A ladder of ten original, fictional rivals. Every rival shot goes through the same shot setup, the same caddie read
   and hit() as yours: only his swing (how close he gets to the mark, his path, his tempo) and the error in his read come
   from his skill. Nothing is rigged; skipping just plays his remaining shots instantly with the same physics. */
const LG_LIVE = 10; /* rivals open in this build */
const hBy = (k, par, yds) => { const i = COURSES[k].holes.findIndex(h => h[0] === par && Math.round(h[1]) === yds); return i < 0 ? COURSES[k].holes.findIndex(h => h[0] === par) : i; };
const RIVALS = [
  {n:'Benny Pruitt', nick:'The Weekend Hacker', pers:'showman', str:'Big talk, loose swing', kind:'ctp', s:.06, course:'pacific', hole:[3, 106], balls:3,
    look:{shirt:3, pants:1, hat:0, cap:3, shades:2, shoes:3, ball:2}, prize:['ball', 'Sunburst', '#ffb02e'],
    talk:{intro:["I've had two lessons, so you're in trouble.", "Short hole, big moment. My kind of hole."], lead:["Beat that, rookie!", "Did you see that? Did EVERYONE see that?"], trail:["Warming up, warming up.", "Lucky bounce. Totally lucky."], win:["Tell your friends Benny got you!"], lose:["Fine. You can have the next one, too. Wait, no."]}},
  {n:'Marla Quince', nick:'The Metronome', pers:'steady', str:'Putting', bonus:{putt:.05}, kind:'putt', s:.1, course:'magnolia', hole:[3, 155], spots:[12, 25, 40],
    look:{shirt:1, pants:3, hat:1, cap:1, shades:0, shoes:0, ball:0}, prize:['shades', 'Green mirror', '#2f8a5a'],
    talk:{intro:["Same stroke, every time. Let's see yours.", "Greens don't lie."], lead:["Pace is everything.", "Tick, tock."], trail:["Hm. Good roll.", "Still plenty of putts left."], win:["Practice your lag putting."], lose:["Well rolled. Truly."]}},
  {n:'Tank Okafor', nick:'The Cannon', pers:'fiery', str:'Driving', bonus:{drive:.12}, kind:'drive', s:.25, course:'magnolia', hole:[4, 445], balls:3,
    look:{shirt:2, pants:4, hat:0, cap:2, shades:1, shoes:1, ball:4}, prize:['shoes', 'Gold', '#c9a23a'],
    talk:{intro:["Grip it and rip it. Fairway's optional.", "I hit it so far I need a passport."], lead:["Ha! That one's still rolling!", "You hit it like you're scared of it."], trail:["I'll find the fairway this time. Probably.", "Okay, okay. Now I'm angry."], win:["Hit the gym, then call me."], lose:["You out-drove THE CANNON? Rematch. Soon."]}},
  {n:'Reggie Fairweather', nick:'The Professor', pers:'thinker', str:'Reading the wind', bonus:{read:.25}, kind:'ctp', s:.2, course:'magnolia', hole:[3, 170], balls:3,
    look:{shirt:4, pants:1, hat:1, cap:4, shades:0, shoes:3, ball:0}, prize:['cap', 'Purple', '#5b3d8a'],
    talk:{intro:["Wind's at nine miles an hour, quartering. You did know that?", "Golf is geometry. You bring the swing, I bring the math."], lead:["As calculated.", "Physics never misses."], trail:["Interesting. An outlier.", "My numbers were right. My hands were not."], win:["Study the flag. Every time."], lose:["Your read was better than mine. Remarkable."]}},
  {n:'Lotte Brandvold', nick:'The Grinder', pers:'grinder', str:'Scrambling', bonus:{short:.2}, kind:'match', s:.2, course:'magnolia', holes:[2, 3, 4],
    look:{shirt:5, pants:0, hat:2, cap:0, shades:3, shoes:2, ball:0}, prize:['glove', 'Red', '#b8333a'],
    talk:{intro:["I don't do pretty. I do par.", "Miss a green against me and I'll still beat you."], lead:["Up-and-down. Again.", "Every hole is a fight."], trail:["I've come back from worse.", "Long way to go."], win:["Scrappy wins."], lose:["Good. You earned that one."]}},
  {n:'Nico Sarabia', nick:'Silk', pers:'nervy', str:'Long putts', bonus:{putt:.05}, kind:'putt', s:.45, course:'saguaro', hole:[3, 185], spots:[15, 30, 45],
    look:{shirt:6, pants:2, hat:1, cap:0, shades:2, shoes:0, ball:3}, prize:['shirt', 'Gold', '#c9a23a'],
    talk:{intro:["Long putts are like music. Smooth.", "Lag it close and pray. That's your plan, right?"], lead:["Silky.", "Feel it. Don't think it."], trail:["My hands are shaking, a little.", "Don't look at me."], win:["Smooth wins."], lose:["You've got touch. I hate that."]}},
  {n:'Ike Hollister', nick:'Hurricane', pers:'fiery', str:'Driving into the wind', bonus:{drive:.05}, kind:'drive', s:.58, course:'strand', hole:[5, 570], balls:3,
    look:{shirt:3, pants:4, hat:0, cap:2, shades:1, shoes:1, ball:1}, prize:['bag', 'Camo', '#4b5a3a', '#c8b48e'],
    talk:{intro:["Wind? I AM the wind.", "Links golf, baby. Keep it low or keep it home."], lead:["Through the wind like it wasn't there!", "That's a hurricane."], trail:["Gust got it.", "Next one's going to the moon."], win:["Learn to flight it."], lose:["You beat me in my own weather."]}},
  {n:'Priya Castellane', nick:'Ice', pers:'steady', str:'Iron play', bonus:{irons:.25}, kind:'match', s:.44, course:'pacific', holes:[15, 16, 17],
    look:{shirt:1, pants:4, hat:1, cap:2, shades:1, shoes:1, ball:0}, prize:['pants', 'Burgundy', '#6e2430'],
    talk:{intro:["Fairway, green, two putts. Repeat.", "I don't get nervous. I get greens."], lead:["Green in regulation.", "Cold."], trail:["Fine. One bad hole.", "I'll settle."], win:["Fairways and greens."], lose:["Impressive. Ice cracks, apparently."]}},
  {n:'Juno Varga', nick:'Showtime', pers:'showman', str:'Short irons', bonus:{irons:.25, putt:.1}, kind:'match', s:.6, course:'ponte', holes:[15, 16, 17],
    look:{shirt:6, pants:2, hat:0, cap:3, shades:3, shoes:4, ball:3}, prize:['ball', 'Midnight', '#202024'],
    talk:{intro:["Island green, big crowd. It's showtime.", "Three holes, one island. Try not to get wet."], lead:["Take a picture!", "Crowd loves me."], trail:["The water's just for drama.", "Wait for the encore."], win:["Thank you, thank you!"], lose:["You stole my show!"]}},
  {n:'Silas Thorne', nick:'The Legend', pers:'steady', str:'Everything', bonus:{putt:.1, irons:.1, short:.1}, kind:'match', s:.64, course:'strand', holes:'nine',
    look:{shirt:5, pants:1, hat:0, cap:0, shades:0, shoes:3, ball:0}, prize:['bag', 'Legend', '#0e3b24', '#e8c547'],
    talk:{intro:["Forty years on tour. I've seen every shot you've got.", "Nine holes, son. Show me who you are."], lead:["That's how it's done.", "Experience, kid."], trail:["Now it's a match.", "Good. Make me work."], win:["Come back when you're ready."], lose:["Well played. The ladder is yours."]}}];
const LG_KIND = {ctp:'Closest to the pin', putt:'Putting contest', drive:'Long drive', match:'3-hole match'};
const lgKindTxt = R => R.holes === 'nine' ? '9-hole match' : LG_KIND[R.kind];
let LGP = Object.assign({beat:0, tries:{}, wins:{}}, store.get('legend', {}));
function lgSave(){ store.set('legend', LGP); }
/* the prizes go in the Locker, locked until won */
const LK_LOCKED = {};
RIVALS.forEach((R, i) => { const [k, n, ...v] = R.prize; LOCKER_OPTS[k].push([n, ...v]); LK_LOCKED[k + ':' + (LOCKER_OPTS[k].length - 1)] = i; });
let lkLocked = (k, i) => { const r = LK_LOCKED[k + ':' + i]; return r != null && LGP.beat <= r; };
for (const k of LK_KEYS) if (lkLocked(k, LOCKER[k])) LOCKER[k] = 0;

/* ---- swings: skill to swing error. s = 0 is a hacker, 1 a machine ---- */
const gss = () => { let u = 0; while (!u) u = Math.random(); return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*Math.random()); };
const skSd = s => ({p:.08*Math.pow(.1, s), path:.06*Math.pow(.1, s), te:.5*Math.pow(.16, s), read:lerp(2.6, .5, s), cup:lerp(5, 1.2, s)});
function lgSkill(who, cat){ const L = ROUND.lg; if (who === 'you') return L.youS; const R = RIVALS[L.ri]; return clamp(R.s + ((R.bonus || {})[cat] || 0), 0, 1); }
const shotCat = () => S.putt ? 'putt' : S.club.k === 'Dr' ? 'drive' : Math.hypot(H.pin[0] - S.ball[0], H.pin[1] - S.ball[2])*YD < 60 ? 'short' : 'irons';
/* the read: the same caddie advice you get, with this player's own error in it */
function lgRead(who){ const cat = shotCat(), s = lgSkill(who, cat === 'putt' ? 'putt' : 'read'), sd = skSd(s);
  if (S.putt){ const best = puttReadBest(); S.cups = Math.round((best + gss()*sd.cup*(.2 + Math.hypot(H.pin[0] - S.ball[0], H.pin[1] - S.ball[2])/9)*.5)*2)/2; S.cupsManual = true; return; }
  if (S.swing.k === 'full'){ S.cadErr = {w:1 + gss()*.12*sd.read*.55, d:gss()*.012*sd.read*.55}; cadApply(); } }
function lgSwing(who){ const cat = shotCat(), s = lgSkill(who, cat), sd = skSd(s), R = RIVALS[ROUND.lg.ri], pv = who === 'you' ? 1 : (PERS[R.pers] || PERS.steady).var || 1;
  const last = ROUND.lg.pressure && who !== 'you' && R.pers === 'nervy' ? 1.35 : 1, k = pv*last, tp = targetP() + (cat === 'drive' && who !== 'you' ? (R.aggr || 0) : 0);
  return {p:Math.max(.05, tp*(1 + gss()*sd.p*k*(S.putt ? 1.2 : 1))), tb:.8, td:.8/(3*Math.exp(gss()*sd.te*k)), path:gss()*sd.path*k*(S.putt ? .6 : 1)}; }

/* ---- the contest ---- */
function lgHoles(R){ if (R.holes === 'nine') return courseHoles(R.course, 9); if (R.holes) return R.holes; return [hBy(R.course, R.hole[0], R.hole[1])]; }
function lgStart(ri, opt = {}){ const R = RIVALS[ri], hs = lgHoles(R), seed = hashS('legend-v1/' + ri), r = rngF(seed); ac(); startAmb();
  LGP.tries[ri] = (LGP.tries[ri] || 0) + 1; if (!opt.sim) lgSave(); lgDress(null);
  ROUND = {lg:{ri, kind:R.kind, att:LGP.tries[ri], k:0, you:[], riv:[], hole:0, up:0, turn:'you', youS:opt.youS == null ? null : opt.youS, sim:!!opt.sim, po:0},
    seed, course:R.course, holeIdx:hs.slice(), pars:hs.map(i => COURSES[R.course].holes[i][0]), scores:[], hole:0, date:today(), windBase:(R.kind === 'drive' && R.course === 'strand' ? 9 : 3) + r()*8, windDir:r()*Math.PI*2, good:0, wx:'clear'};
  if (R.kind === 'drive') ROUND.windDir = hashS('wd' + ri) % 2 ? ROUND.windDir : ROUND.windDir + Math.PI;
  ROUND.lg.spots = R.kind === 'putt' ? null : null; $('menu').classList.add('hide'); $('lgM').classList.add('hide'); $('lgRes').classList.add('hide');
  if (opt.sim){ lgLoadSim(0); return lgSimRun(); }
  startHole(0); }
/* physics-only load for simulations: same hole, same wind, no drawing */
const LG_HC = {};
function lgLoadSim(i){ const C = COURSES[ROUND.course], hi = ROUND.holeIdx[i], key = ROUND.course + '#' + hi + '#' + ROUND.lg.ri; ROUND.hole = i;
  H = LG_HC[key] || (LG_HC[key] = (() => { const h = makeHole(hashS(ROUND.course + '#' + hi), ROUND.pars[i], hi + 1, 1, C.holes[hi], C.th); h.wind = holeWind(rngF(ROUND.seed + i*31)); h.cupTop = h.height(h.pin[0], h.pin[1]); return h; })()); }
/* where each attempt starts */
function lgSpot(){ const L = ROUND.lg, R = RIVALS[L.ri];
  if (R.kind === 'putt'){ const n = Math.floor(L.k/2), d = R.spots[n]/FT; if (!L.spotXY) L.spotXY = [];
    if (!L.spotXY[n]){ let pick = null; for (let a = 0; a < 64 && !pick; a++){ const t = (hashS('sp' + L.ri + n) % 628)/100 + a*.7, x = H.pin[0] + Math.cos(t)*d, z = H.pin[1] + Math.sin(t)*d; if (H.lie(x, z) === 2) pick = [x, z]; } L.spotXY[n] = pick || [H.pin[0] - d, H.pin[1]]; }
    const p = L.spotXY[n]; return {ball:[p[0], H.height(p[0], p[1]) + BR, p[1]], tee:false}; }
  return {ball:[H.tee[0], H.height(H.tee[0], H.tee[1]) + BR + .03, H.tee[1]], tee:true}; }
function lgFresh(who){ const L = ROUND.lg, sp = lgSpot(); L.tap = 0; L.turn = who; S.ball = sp.ball; S.tee = sp.tee; S.strokes = 0; S.prev = null; S.lie = S.tee ? 5 : 2; S.aim = null; L.pressure = lgPressure(); ROUND.rs = (L.att*7919 + L.k*104729 + (who === 'you' ? 0 : 52361) + (L.hole + L.po*31)*613) >>> 0; }
function lgPressure(){ const L = ROUND.lg, R = RIVALS[L.ri]; if (R.kind === 'match') return L.hole >= ROUND.pars.length - 1 || L.po > 0; return L.k >= lgAttempts()*2 - 2; }
const lgAttempts = () => { const R = RIVALS[ROUND.lg.ri]; return R.kind === 'putt' ? R.spots.length : R.balls || 3; };

/* ---- one shot by the rival, or by the simulated you ---- */
function lgAuto(who){ S.markP = null; shotSetup(); if (S.putt) S.pace = PACES[RIVALS[ROUND.lg.ri].kind === 'putt' ? 0 : 1]; lgRead(who); if (!S.putt && S.swing.k !== 'full' && typeof shortMark === 'function') shortMark(); return lgSwing(who); }
/* a shot has finished: score it and move on */
function lgResolve(res){ const L = ROUND.lg, R = RIVALS[L.ri], who = L.turn;
  if (R.kind === 'ctp'){ L[who].push(res.type === 'holed' ? 0 : res.type === 'water' || res.type === 'ob' ? null : Math.hypot(res.x - H.pin[0], res.z - H.pin[1])); return 'next'; }
  if (R.kind === 'putt'){ L[who].push(res.type === 'holed' ? 0 : Math.hypot(res.x - H.pin[0], res.z - H.pin[1])); return 'next'; }
  if (R.kind === 'drive'){ const lie = H.lie(res.x, res.z), ok = res.type === 'stop' && (lie === 1 || lie === 6); L[who].push(ok ? Math.hypot(res.x - H.tee[0], res.z - H.tee[1]) : null); return 'next'; }
  /* match play: play the ball out */
  if (res.type === 'holed') return 'holed';
  if (res.type === 'water'){ S.strokes++; const Lp = res.landed || [res.x, res.z]; let x = Lp[0], z = Lp[1]; const dx = S.prev[0] - x, dz = S.prev[2] - z, l = Math.hypot(dx, dz) || 1;
    for (let k = 0; k < 200; k++){ x += dx/l; z += dz/l; if (H.lie(x, z) !== 4 && !H.water.some(w => H.ell(w, x, z) < 1.08)){ x += dx/l*2; z += dz/l*2; break; } } S.ball = [x, H.height(x, z) + BR, z]; }
  else if (res.type === 'ob'){ S.strokes++; S.ball = [...S.prev]; S.tee = S.prevLie === 5; }
  else { S.ball = [res.x, res.y, res.z]; S.tee = false; if (Math.hypot(res.x - H.pin[0], res.z - H.pin[1]) < .46 && H.lie(res.x, res.z) === 2){ S.strokes++; L.tap = 1; return 'holed'; } }
  if (S.strokes >= ROUND.pars[L.hole] + 4) return 'pickup'; return 'again'; }
/* the score of a contest so far: + means you lead */
function lgBest(a, hi){ const v = a.filter(x => x != null); return v.length ? (hi ? Math.max(...v) : Math.min(...v)) : null; }
function lgMargin(){ const L = ROUND.lg, R = RIVALS[L.ri];
  if (R.kind === 'ctp'){ const y = lgBest(L.you), r = lgBest(L.riv); return y == null ? (r == null ? 0 : -1) : r == null ? 1 : r - y; }
  if (R.kind === 'drive'){ const t = a => a.reduce((s, v) => s + (v || 0), 0); return t(L.you) - t(L.riv); }
  if (R.kind === 'putt'){ const n = Math.min(L.you.length, L.riv.length); let y = 0, r = 0; for (let i = 0; i < n; i++){ y += L.you[i]; r += L.riv[i]; } return r - y; }
  return L.up; }
/* what happens next, after a shot is scored */
function lgAfter(out, live){ const L = ROUND.lg, R = RIVALS[L.ri]; if (window.__lgLog && window.__lgLog.length < 40) window.__lgLog.push([L.turn, out, S.strokes, S.lie, S.putt, S.club && S.club.k, Math.round(Math.hypot(H.pin[0] - S.ball[0], H.pin[1] - S.ball[2])*10)/10, shot && shot.sim.res.type].join(','));
  if (R.kind !== 'match'){ L.k++; const n = lgAttempts()*2; if (L.k >= n) return lgDone(); return lgTurn(L.k % 2 ? 'riv' : 'you', live); }
  if (out === 'again') return lgTurn(L.turn, live, true);
  /* the hole is over for this player */
  L[L.turn][L.hole + L.po] = S.strokes + (out === 'pickup' ? 1 : 0);
  if (L.turn === 'you') return lgTurn('riv', live, false, true);
  const y = L.you[L.hole + L.po], r = L.riv[L.hole + L.po]; L.up += y < r ? 1 : y > r ? -1 : 0; L.last = y < r ? 'you' : y > r ? 'riv' : 'half';
  const N = ROUND.pars.length, left = N - 1 - L.hole; if (!L.po && (Math.abs(L.up) > left || left === 0) && L.up !== 0){ L.left = left; return lgDone(); }
  if (!L.po && left === 0 && L.up === 0){ L.po = 1; return lgNewHole(L.hole, live); }
  if (L.po){ if (L.up !== 0) return lgDone(); L.po++; return lgNewHole((L.hole + L.po - 1) % N, live); }
  return lgNewHole(L.hole + 1, live); }
function lgNewHole(i, live){ const L = ROUND.lg; if (!L.po) L.hole = i; L.k = 0;
  if (!live){ lgLoadSim(i); return lgTurn('you', false, false, true); }
  L.pendTurn = 'you'; lgDress(null); startHole(i); }
function lgTurn(who, live, cont, newBall){ const L = ROUND.lg; if (!cont){ lgFresh(who); } else L.turn = who;
  if (!live){ if (L.sim || who === 'riv'){ L.nextSim = () => { const M = lgAuto(who); hit(M); const sh = shot; sh.done = 1; lgAfter(lgResolve(sh.sim.res), false); }; } return; }
  lgDress(who === 'riv' ? RIVALS[L.ri] : null); lgBar();
  if (who === 'riv'){ lgSay(lgMargin() < 0 ? 'lead' : lgMargin() > 0 ? 'trail' : 'intro', .5); $('lgSkip').classList.remove('hide'); later(() => { if (!ROUND || !ROUND.lg || L.turn !== 'riv') return; const M = lgAuto('riv'); placeGolfer(S.ball, shotDir(), S.club, S.putt); hit(M); $('fb').classList.add('hide'); }, cont ? 700 : 1100); hidePlayUI(); return; }
  $('lgSkip').classList.add('hide'); prepareShot(); }
function hidePlayUI(){ mode = 'wait'; hideCard(); aimVis(false); const B = S.ball; shotSetup(); placeGolfer(B, shotDir(), S.club, S.putt); golfer.root.visible = true; ballM.visible = true; ballM.position.set(B[0], B[1], B[2]); camMode = 'caddie'; }
/* finishShot hands lg shots here */
function lgFinish(res){ const L = ROUND.lg, who = L.turn, out = lgResolve(res); lgBar(); lgCallout(res, who, out); mode = 'wait';
  later(() => { if (!ROUND || !ROUND.lg) return; if (L.skipping) return; lgAfter(out, true); }, who === 'riv' ? 1500 : 2400); }
function lgCallout(res, who, out){ const L = ROUND.lg, R = RIVALS[L.ri], nm = who === 'you' ? 'You' : R.n.split(' ')[0], last = L[who][L[who].length - 1];
  if (R.kind === 'ctp') callout(last == null ? 'WET' : last === 0 ? 'IN THE HOLE!' : hioDist(last), nm, last != null && last < 1 ? 'good' : 'gold');
  else if (R.kind === 'putt') callout(last === 0 ? 'HOLED!' : hioDist(last), `${nm} · putt ${Math.ceil(L[who].length)} of ${R.spots.length}`, last === 0 ? 'good' : 'gold');
  else if (R.kind === 'drive') callout(last == null ? 'NOT IN PLAY' : Math.round(last*YD) + ' YDS', nm + (last == null ? ' · must finish in the fairway' : ''), last == null ? 'bad' : 'gold');
  else if (out === 'holed' || out === 'pickup') callout(out === 'pickup' ? 'PICKED UP' : (L.tap ? 'TAP-IN · ' : '') + `${S.strokes} ${S.strokes === 1 ? 'stroke' : 'strokes'}`, `${nm} · hole ${L.hole + 1}`, 'gold');
  if (res.type === 'holed') { SND.roar(.8); crowdReact('cheer', 1); } }
/* skip: his remaining shots, instantly, with the same physics */
function lgSkip(){ const L = ROUND && ROUND.lg; if (!L || L.turn !== 'riv') return; L.skipping = true; if (DRAMA) dramaSkip(); if (REPLAY) replayEnd(); $('lgSkip').classList.add('hide');
  let out; if (mode === 'flight' && shot && !shot.done){ shot.done = 1; out = lgResolve(shot.sim.res); } else out = null;
  const goOn = () => { L.skipping = false; const R = RIVALS[L.ri];
    if (out == null){ const M = lgAuto('riv'); hit(M); shot.done = 1; out = lgResolve(shot.sim.res); }
    while (out === 'again'){ const M = lgAuto('riv'); hit(M); shot.done = 1; out = lgResolve(shot.sim.res); }
    tracer.visible = false; ballM.position.set(S.ball[0], S.ball[1], S.ball[2]); lgBar(); lgCallout(shot.sim.res, 'riv', out); mode = 'wait'; setTimeout(() => lgAfter(out, true), 900); };
  goOn(); }
$('lgSkip').onclick = lgSkip;
function lgDone(){ const L = ROUND.lg, R = RIVALS[L.ri], m = lgMargin(), win = m > 0 || (m === 0 && R.kind !== 'match' && R.kind !== 'drive' && lgTieWin()); L.win = win;
  if (L.sim) return win;
  if (win){ LGP.wins[L.ri] = (LGP.wins[L.ri] || 0) + 1; if (LGP.beat === L.ri) LGP.beat = L.ri + 1; lgSave(); } lgDress(null);
  later(() => lgResult(win), 1600); return win; }
/* a dead heat in a contest goes to the second-best effort */
function lgTieWin(){ const L = ROUND.lg, R = RIVALS[L.ri], s = a => a.filter(x => x != null).sort((p, q) => R.kind === 'drive' ? q - p : p - q);
  const y = s(L.you), r = s(L.riv); for (let i = 1; i < Math.max(y.length, r.length); i++){ if (y[i] == null) return false; if (r[i] == null) return true; if (y[i] !== r[i]) return R.kind === 'drive' ? y[i] > r[i] : y[i] < r[i]; } return false; }
function lgQuiet(on){ if (on){ if (lgQuiet.s) return; lgQuiet.s = {snd:{...SND}, cr:window.crowdReact, hud:window.hud}; for (const k in SND) if (typeof SND[k] === 'function') SND[k] = () => {}; }
  else if (lgQuiet.s){ Object.assign(SND, lgQuiet.s.snd); lgQuiet.s = null; } }
function lgSimRun(){ const L = ROUND.lg; L.nextSim = null; lgQuiet(true); lgTurn('you', false); let n = 0; while (L.nextSim && n++ < 3000){ const f = L.nextSim; L.nextSim = null; f(); } lgQuiet(false); L.simShots = n; return L.win; }

/* ---- what you see ---- */
function lgDress(R){ if (!R){ if (lgDress.saved){ Object.assign(LOCKER, lgDress.saved); lgDress.saved = null; lockerApply(); } return; }
  if (!lgDress.saved) lgDress.saved = Object.fromEntries(LK_KEYS.map(k => [k, LOCKER[k]])); Object.assign(LOCKER, lgDress.saved, R.look); lockerApply(); }
function lgSay(k, delay = 0){ const L = ROUND.lg, R = RIVALS[L.ri], a = R.talk[k]; if (!a) return; const t = a[Math.floor(Math.random()*a.length)], el = $('lgTalk');
  setTimeout(() => { el.innerHTML = `<b>${R.n}</b><span>“${t}”</span>`; el.classList.add('on'); clearTimeout(lgSay.t); lgSay.t = setTimeout(() => el.classList.remove('on'), 3200); }, delay*1000); }
function lgFmt(v, kind){ return v == null ? (kind === 'drive' ? 'Missed' : 'Wet') : kind === 'drive' ? Math.round(v*YD) + ' yds' : hioDist(v); }
function lgBar(){ const L = ROUND.lg, R = RIVALS[L.ri], el = $('lgBar'); if (!el) return; const fn = R.n.split(' ')[0]; let y, r, mid;
  if (R.kind === 'match'){ const N = ROUND.pars.length; mid = L.up === 0 ? 'All square' : `${L.up > 0 ? 'You' : fn} ${Math.abs(L.up)} up`; y = L.po ? `Sudden death · hole ${L.po}` : `Hole ${L.hole + 1} of ${N}`; r = L.turn === 'riv' ? fn + ' to play' : 'You to play'; }
  else if (R.kind === 'putt'){ const n = Math.min(L.you.length, L.riv.length); let ys = 0, rs = 0; for (let i = 0; i < L.you.length; i++) ys += L.you[i]; for (let i = 0; i < L.riv.length; i++) rs += L.riv[i]; y = `You ${hioDist(ys) === 'IN THE HOLE' ? '0 ft' : hioDist(ys)}`; r = `${fn} ${hioDist(rs) === 'IN THE HOLE' ? '0 ft' : hioDist(rs)}`; mid = `Putt ${Math.min(Math.floor(L.k/2) + 1, R.spots.length)} of ${R.spots.length} · ${R.spots[Math.min(Math.floor(L.k/2), R.spots.length - 1)]} ft · total left`; }
  else if (R.kind === 'drive'){ const t = a => Math.round(a.reduce((s, v) => s + (v || 0), 0)*YD); y = `You ${t(L.you)} yds`; r = `${fn} ${t(L.riv)} yds`; mid = `Drive ${Math.min(Math.floor(L.k/2) + 1, lgAttempts())} of ${lgAttempts()} · fairway yards add up`; }
  else { y = `You ${L.you.length ? lgFmt(lgBest(L.you), R.kind) : '–'}`; r = `${fn} ${L.riv.length ? lgFmt(lgBest(L.riv), R.kind) : '–'}`; mid = `Ball ${Math.min(Math.floor(L.k/2) + 1, lgAttempts())} of ${lgAttempts()} · closest wins`; }
  document.body.classList.add('lgOn'); el.innerHTML = `<div class="${L.turn === 'you' ? 'on' : ''}">${y}</div><em>${mid}</em><div class="${L.turn === 'riv' ? 'on' : ''}">${r}</div>`; el.classList.remove('hide'); }
function lgResult(win){ const L = ROUND.lg, R = RIVALS[L.ri], nxt = RIVALS[L.ri + 1]; if (win && L.ri === RIVALS.length - 1){ SND.roar(1.6); crowdReact('cheer', 2); } mode = 'over'; camMode = 'menu'; hideCard(); aimVis(false); $('hud').classList.add('hide'); $('lgBar').classList.add('hide'); document.body.classList.remove('lgOn'); $('lgSkip').classList.add('hide');
  $('lrT').textContent = win ? (L.ri === RIVALS.length - 1 ? 'You beat The Legend!' : `You beat ${R.n.split(' ')[0]}!`) : `${R.n.split(' ')[0]} wins`; $('lrS').textContent = `${R.nick} · ${lgKindTxt(R)}`;
  const fn = R.n.split(' ')[0];
  if (R.kind === 'match') $('lrBody').innerHTML = `<table class="sc"><tr><th>Hole</th>${L.you.map((_, i) => `<th>${i < ROUND.pars.length ? i + 1 : 'PO'}</th>`).join('')}</tr><tr><td>You</td>${L.you.map((v, i) => `<td class="${v < L.riv[i] ? 'w' : ''}">${v}</td>`).join('')}</tr><tr><td>${fn}</td>${L.riv.map((v, i) => `<td class="${v < L.you[i] ? 'w' : ''}">${v ?? '–'}</td>`).join('')}</tr></table><p>${(L.up > 0 ? 'You won ' : fn + ' won ') + (L.po ? `on hole ${L.po} of sudden death` : L.left ? `${Math.abs(L.up)} & ${L.left}` : Math.abs(L.up) + ' up')}</p>`;
  else $('lrBody').innerHTML = `<table class="sc"><tr><th></th>${L.you.map((_, i) => `<th>${R.kind === 'putt' ? R.spots[i] + ' ft' : 'Ball ' + (i + 1)}</th>`).join('')}</tr><tr><td>You</td>${L.you.map(v => `<td>${lgFmt(v, R.kind)}</td>`).join('')}</tr><tr><td>${fn}</td>${L.riv.map(v => `<td>${lgFmt(v, R.kind)}</td>`).join('')}</tr></table>`;
  const [pk, pn] = R.prize; $('lrPrize').innerHTML = win ? `🏆 New in your Locker: <b>${pn} ${({ball:'ball', shades:'sunglasses', shoes:'shoes', cap:'hat', glove:'glove', shirt:'shirt', bag:'bag', pants:'trousers'})[pk]}</b>${nxt && L.ri + 1 < LG_LIVE ? `<br>Next up: <b>${nxt.n}</b>, ${nxt.nick}` : L.ri === RIVALS.length - 1 ? '<br><b>You beat The Legend. The ladder is yours.</b>' : ''}` : `“${R.talk.win[0]}”`;
  $('lrRetry').classList.toggle('hide', win); $('lrNext').classList.toggle('hide', !win || !nxt || L.ri + 1 >= LG_LIVE); if (nxt) $('lrNext').textContent = `Next: ${nxt.n.split(' ')[0]}`;
  lgSay(win ? 'lose' : 'win', .3); $('lgRes').classList.remove('hide'); }
$('lrRetry').onclick = () => lgStart(ROUND.lg.ri);
$('lrNext').onclick = () => lgIntro(ROUND.lg.ri + 1);
$('lrLadder').onclick = () => { $('lgRes').classList.add('hide'); lgLadder(); };
function lgLadder(){ lgLeave(); mode = 'menu'; camMode = 'menu'; $('menu').classList.add('hide'); $('hud').classList.add('hide'); hideCard(); aimVis(false);
  $('lgList').innerHTML = RIVALS.map((R, i) => { const open = i < LG_LIVE, beat = LGP.beat > i, cur = LGP.beat === i && open;
    return `<button class="lgRow ${beat ? 'beat' : cur ? 'cur' : 'lock'}" data-i="${i}" ${open && i <= LGP.beat ? '' : 'disabled'}><span class="n">${i + 1}</span><span class="t"><b>${R.n}</b><small>${R.nick} · ${lgKindTxt(R)}</small><small>${(PERS[R.pers] || {}).n || ''} · strength: ${R.str}</small></span><span class="st">${beat ? '✓' : cur ? 'Play' : open ? '🔒' : 'Soon'}</span></button>`; }).join('');
  $('lgList').querySelectorAll('button').forEach(b => b.onclick = () => lgIntro(+b.dataset.i)); $('lgM').classList.remove('hide'); }
function lgIntro(i){ const R = RIVALS[i]; $('lgRes').classList.add('hide'); $('lgM').classList.add('hide'); $('liName').textContent = R.n; $('liNick').textContent = R.nick;
  $('liInfo').innerHTML = `<p><b>${lgKindTxt(R)}</b> · ${R.kind === 'ctp' ? `${R.balls} balls each on a ${COURSES[R.course].holes[lgHoles(R)[0]][1]}-yard par 3. Closest ball wins.` : R.kind === 'putt' ? `One putt each from ${R.spots.join(', ')} feet. Least total distance left wins.` : R.kind === 'drive' ? `${R.balls} drives each. Every drive that finishes in the fairway adds its yards; a miss scores zero. Most total yards wins.` : `Match play: win the most holes. All square goes to sudden death.`}</p><p>${(PERS[R.pers] || {}).n} · strength: ${R.str}</p><p class="quote">“${R.talk.intro[Math.floor(Math.random()*R.talk.intro.length)]}”</p><p class="pz">Win: ${R.prize[1]} ${({ball:'ball', shades:'sunglasses', shoes:'shoes', cap:'hat', glove:'glove', shirt:'shirt', bag:'bag', pants:'trousers'})[R.prize[0]]} for your Locker</p>`;
  $('liGo').onclick = () => { $('lgI').classList.add('hide'); lgStart(i); }; $('lgI').classList.remove('hide'); }
$('liBack').onclick = () => { $('lgI').classList.add('hide'); lgLadder(); };
$('lgBack').onclick = () => { $('lgM').classList.add('hide'); showMenu(); };
$('lrMenu').onclick = () => { $('lgRes').classList.add('hide'); showMenu(); };
$('bLegend').onclick = () => lgLadder();
function lgLeave(){ document.body.classList.remove('lgOn'); lgDress(null); $('lgBar').classList.add('hide'); $('lgSkip').classList.add('hide'); $('lgTalk').classList.remove('on'); }
function lgMenuTxt(){ const b = $('bLegend'); if (b) b.innerHTML = `Beat the Legend<small>${LGP.beat >= RIVALS.length ? 'Ladder complete 🏆' : `Rival ${LGP.beat + 1} of ${RIVALS.length}: ${RIVALS[Math.min(LGP.beat, RIVALS.length - 1)].n}`}</small>`; }
window.__lg = {RIVALS, lgStart, get LGP(){ return LGP; }, lgLadder, lgSkip, lgMargin, skSd, get L(){ return ROUND && ROUND.lg; }};

/* ======================= laptops: keyboard and the landscape side panel ======================= */
const LANDQ = matchMedia('(orientation:landscape) and (min-width:760px) and (min-height:400px)');
let HOFF = 0;
/* keys that would scroll the page (and the site hosting the game) */
const SCROLLK = new Set([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End']);
const openScreen = () => [...document.querySelectorAll('#pauseM, .screen, #book, #rf')].find(el => !el.classList.contains('hide') && el.getClientRects().length > 0 && el.id !== 'boot');
const typing = t => t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
const kev = {preventDefault(){}, pointerId:1, currentTarget:{setPointerCapture(){}}};
function kbAim(dir){ if (mode !== 'aim' || !S) return;
  if (S.putt) return $(dir < 0 ? 'aL' : 'aR').click();
  const B = S.ball, a = S.aim || [H.pin[0], H.pin[1]], dx = a[0] - B[0], dz = a[1] - B[2], r = -dir*.026, c = Math.cos(r), s = Math.sin(r);
  setAim(B[0] + dx*c - dz*s, B[2] + dx*s + dz*c); }
function kbStep(boxId, dir){ const bs = [...$(boxId).querySelectorAll('button')].filter(b => !b.disabled && !b.classList.contains('dim') && b.offsetParent !== null), i = bs.findIndex(b => b.classList.contains('on'));
  const n = bs[clamp((i < 0 ? 0 : i) + dir, 0, bs.length - 1)]; if (n && n !== bs[i]) n.click(); }
addEventListener('keydown', e => {
  if (typing(e.target)) return;
  const scr = openScreen();
  if (SCROLLK.has(e.key)){
    if (scr){ /* menus: scroll the menu itself, and let Space press a focused button */
      if (e.key === ' ' && e.target && e.target.tagName === 'BUTTON') return;
      e.preventDefault(); const el = scr.scrollHeight > scr.clientHeight ? scr : scr.querySelector('.in') || scr, step = {ArrowUp:-60, ArrowDown:60, PageUp:-el.clientHeight*.85, PageDown:el.clientHeight*.85, ' ':el.clientHeight*.85, Home:-1e6, End:1e6}[e.key];
      if (step) el.scrollBy({top:step, behavior:'smooth'}); return; }
    e.preventDefault(); }
  if (e.repeat && e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (scr){ if (k === 'Escape' && scr.id === 'pauseM') pauseClose(); else if (k === 'Escape' && scr.id === 'book') $('bkClose') && $('bkClose').click(); else if (k === 'Escape' && scr.id === 'rf') typeof rfClose === 'function' && rfClose();
    else if (k === 'Enter' && (!e.target || e.target.tagName !== 'BUTTON')){ const b = [...scr.querySelectorAll('button.big')].find(b => b.offsetParent !== null && !b.disabled); if (b){ e.preventDefault(); b.click(); } } return; }
  if (PAUSED) return;
  if (k === 'Escape' || k === 'p'){ if (mode === 'address' && k === 'Escape') return leaveAddress(); return inRound() && pauseOpen(); }
  if (k === 'm') return $('mute') && $('mute').click();
  if (k === 'v') return inRound() && $('view').click();
  if (DRAMA && (k === ' ' || k === 'Enter')) return dramaSkip();
  if (mode === 'intro' && (k === ' ' || k === 'Enter')) return endIntro();
  if (mode === 'flight' && shot && (k === ' ' || k === 'Enter')){ if (ROUND && ROUND.lg && ROUND.lg.turn === 'riv') return lgSkip(); shot.t = Math.max(shot.t, shot.sim.T - .05); return; }
  if (mode === 'aim'){
    if (k === ' ' || k === 'Enter') return enterAddress();
    if (k === 'ArrowLeft' || k === 'a') return kbAim(-1); if (k === 'ArrowRight' || k === 'd') return kbAim(1);
    if (k === 'ArrowUp' || k === 'w') return S.putt ? kbStep('paces', 1) : kbStep('clubs', -1);
    if (k === 'ArrowDown' || k === 's') return S.putt ? kbStep('paces', -1) : kbStep('clubs', 1);
    if (window.__nbHidden && __nbHidden(k)) return; if (k === 'b') return openBook(); if (k === 'r') return rfOpen(); return; }
  if (mode === 'address' && k === ' '){ ac(); if (swingMode === 'meter') return meterDown(kev); if (swingMode === 'hold') return holdDown(kev); return autoStart(); }
}, true);
addEventListener('keyup', e => { if (typing(e.target)) return; if (e.key === ' ' && mode === 'address' && !openScreen()){ e.preventDefault(); if (swingMode === 'hold') holdUp(kev); else if (swingMode === 'swipe') autoRelease(); } }, true);
/* landscape: while the side panel is open, centre the picture in the space beside it */
function landTick(dt){ const cd = $('card'), on = LANDQ.matches && (mode === 'aim' || mode === 'address') && !cd.classList.contains('hide'), tgt = on ? (cd.getBoundingClientRect().right + 4)/2 : 0; HOFF += (tgt - HOFF)*Math.min(1, dt*6); return HOFF; }

/* ======================= menu: four modes up front, the rest one tap away ======================= */
let SUB = null;
function subOpen(id){ SUB = id; for (const k of ['qrM', 'setM']) $(k).classList.toggle('hide', k !== id); $('menu').classList.add('hide'); $(id).scrollTop = 0; }
function subClose(){ SUB = null; $('qrM').classList.add('hide'); $('setM').classList.add('hide'); }
$('bQR').onclick = () => { showMenu(); subOpen('qrM'); };
$('bSet').onclick = () => { showMenu(); subOpen('setM'); };
$('qrBack').onclick = $('setBack').onclick = () => { subClose(); showMenu(); };
/* starting anything from a sub screen closes it */
for (const id of ['bDaily', 'bQuick', 'bRange', 'bResume']) $(id).addEventListener('click', () => subClose(), true);

/* ======================= switching tabs: everything stops, and comes back paused ======================= */
document.addEventListener('visibilitychange', () => {
  if (document.hidden){ try { if (AC && AC.state === 'running') AC.suspend(); } catch(e){} talkStop(); if (DRAMA) dramaSkip(); if (inRound() && !PAUSED) pauseOpen(); }
  else { last = performance.now(); try { if (AC && AC.state === 'suspended') AC.resume(); } catch(e){} } });
window.addEventListener('blur', () => { /* a lost focus mid-swing (e.g. alt-tab with Space held) drops the swing back to the bag */ if (mode === 'address' && SWG.ph !== 'addr') leaveAddress(); });
window.__audio = () => AC ? AC.state : 'none';

/* ======================= a new player's first 30 seconds =======================
   First visit: one tap on Play puts them on the shortest par 3 in the challenge, on Easy, with the club and the line picked.
   The card shows only the distance; the one hint is how to swing. Wind, elevation, lie, the yardage book and the
   rangefinder come back one per ball from ball 3 (the count carries into Try again). It is a practice ball set: today's
   real challenge stays fresh for later. After 5 balls: the closest one, a big Try again, and the full menu. */
const NB_ITEMS = [['nbW', 'Wind', '#card .info > div:nth-child(2)'], ['nbE', 'Elevation', '#card .info > div:nth-child(3)'], ['nbL', 'Lie', '#card .info > div:nth-child(4)'], ['nbB', 'Yardage book', '#bBook'], ['nbR', 'Rangefinder', '#bRF']];
const NB_HOLE = (() => { const pick = HIO_P3.find(([k, i]) => k === 'magnolia' && i === 11); if (pick) return [pick[0], pick[1], COURSES.magnolia.holes[11][1]]; let best = null; for (const [k, i] of HIO_P3){ const y = COURSES[k].holes[i][1]; if (!best || y < best[2]) best = [k, i, y]; } return best; })();
let NB = null; /* {prevDiff} while a first-time round is on */
const nbOn = () => !!(NB && ROUND && ROUND.hio && ROUND.nb);
function nbReveal(announce){ const n = store.get('nbBalls', 0), B = document.body; let fresh = null;
  NB_ITEMS.forEach(([cls, name, sel], i) => { const show = n >= 2 + i; if (show && !B.classList.contains(cls)){ B.classList.add(cls); if (announce) fresh = [name, sel]; } });
  if (fresh){ const el = document.querySelector(fresh[1]); if (el){ el.classList.remove('nbNew'); void el.offsetWidth; el.classList.add('nbNew'); setTimeout(() => el.classList.remove('nbNew'), 4200); }
    setTimeout(() => callout('New: ' + fresh[0], fresh[0] === 'Wind' ? 'Your caddie already aims for it' : fresh[0] === 'Yardage book' || fresh[0] === 'Rangefinder' ? 'Tap it any time to look closer' : 'Shown on your card from now on', 'gold'), 1400); } }
function nbClear(){ document.body.classList.remove('nb', ...NB_ITEMS.map(x => x[0])); if (NB){ diff = NB.prevDiff; NB = null; } }
function startNb(){ nbClear(); NB = {prevDiff:diff}; diff = 'easy'; document.body.classList.add('nb'); nbReveal(false);
  startHio(true); ROUND.nb = true; ROUND.course = NB_HOLE[0]; ROUND.holeIdx = [NB_HOLE[1]]; ROUND.windBase = Math.min(ROUND.windBase, 6); startHole(0);
  /* no fly-over: straight to the tee */
  const skip = () => { if (mode === 'intro') endIntro(); else if (mode !== 'aim') setTimeout(skip, 120); }; setTimeout(skip, 150); }
/* count each ball as it is hit, and bring in the next card item for the ball after */
{ const f0 = hioFinish; hioFinish = function(res){ if (nbOn()) store.set('nbBalls', store.get('nbBalls', 0) + 1); return f0(res); }; }
{ const f0 = hioFresh; hioFresh = function(){ const r = f0(); if (nbOn()) nbReveal(true); return r; }; }
/* the results: closest ball, Try again, full menu */
{ const f0 = hioEnd; hioEnd = function(){ const nb = nbOn(), R = ROUND; const r = f0(); document.body.classList.toggle('nbEnd', nb);
    if (nb){ const best = hioBest(R); $('hioT').textContent = best === 0 ? 'HOLE IN ONE!' : best != null && best < 3 ? 'Great shot!' : 'Nice hitting!';
      $('hioS').textContent = `Five balls · ${Math.round(NB_HOLE[2])}-yard par 3`; $('hioAgain').textContent = 'Try again'; $('hioMenu').textContent = 'Full menu'; }
    else { $('hioAgain').textContent = 'Practice this hole'; $('hioMenu').textContent = 'Menu'; }
    return r; }; }
{ const a0 = $('hioAgain').onclick, m0 = $('hioMenu').onclick;
  $('hioAgain').onclick = () => { if (document.body.classList.contains('nbEnd')){ document.body.classList.remove('nbEnd'); $('hioM').classList.add('hide'); startNb(); } else a0(); };
  $('hioMenu').onclick = () => { document.body.classList.remove('nbEnd'); nbClear(); m0(); }; }
/* the one hint: how to swing, shown only once he is over the ball */
coachTick = function(){ if (!nbOn()) return; const fine = matchMedia('(hover:hover) and (pointer:fine)').matches;
  if (mode === 'address' && SWG.ph === 'addr' && store.get('nbBalls', 0) < 2){ const t = swingMode === 'meter' ? 'Tap to start, tap at the top, then tap right on the <b>yellow mark</b>.' : swingMode === 'hold' ? 'Hold to swing back and let go at the <b>yellow mark</b>.' : fine ? 'Drag the mouse <b>down</b> to the yellow mark, then straight <b>up</b>. Or hold <b>Space</b>.' : 'Pull your thumb <b>down</b> to the yellow mark, then push straight <b>up</b>.';
    $('coach').innerHTML = `<i>How to swing</i><span>${t}</span>`; $('coach').classList.remove('hide'); }
  else $('coach').classList.add('hide'); };
/* quitting a first round from pause puts the normal game back */
{ const q0 = $('pQuit').onclick; $('pQuit').onclick = e => { if (nbOn()){ store.set('onboarded2', true); nbClear(); } return q0 && q0(e); }; }
/* keyboard shortcuts respect what is hidden */
window.__nbHidden = k => nbOn() && ((k === 'b' && !document.body.classList.contains('nbB')) || (k === 'r' && !document.body.classList.contains('nbR')));
$('hwGo').onclick = () => { $('hioW').classList.add('hide'); startNb(); };
window.__nb = {startNb, NB_HOLE, get on(){ return nbOn(); }};

/* ======================= caddie tips =======================
   On Normal and Pro the caddie explains what the wind and the green will do, worked out from the same
   flight and roll physics the shot uses. Normal gets numbers, Pro gets words only, so reading it is still
   your job. A "How it works" button opens a short explainer. Easy already aims everything for you. */
const tipOn = () => S && H && diff !== 'easy' && !(ROUND && ROUND.nb) && mode === 'aim';
const TIPC = {};
function windTipTxt(){ const B = S.ball, a = S.aim || [H.pin[0], H.pin[1]], el = H.height(a[0], a[1]) - (B[1] - BR), spec = curSpec(), shp = S.shape || SHAPES[0];
  const key = [diff, B.join(), a.join(), S.club.k, S.swing.k, S.height && S.height.k, shp.k, H.wind.mph, H.wind.dir].join('|'); if (TIPC.wk === key) return TIPC.w; TIPC.wk = key;
  const W = H.wind.v; const withW = cadFly(S.club, spec, shp, el); H.wind.v = [0, 0]; const calm = cadFly(S.club, spec, shp, el), flat = cadFly(S.club, spec, shp, 0); H.wind.v = W;
  const dC = Math.round((withW.carry - calm.carry)*YD), dS = Math.round((withW.side - calm.side)*YD), dE = Math.round((flat.carry - calm.carry)*YD), mph = Math.round(H.wind.mph), pro = diff === 'pro', parts = [];
  if (mph >= 3 && (Math.abs(dC) >= 2 || Math.abs(dS) >= 2)){
    const lng = dC <= -2 ? (pro ? 'knocks it down' : `costs about ${-dC} yds`) : dC >= 2 ? (pro ? 'carries it farther' : `adds about ${dC} yds`) : '';
    const sd = Math.abs(dS) >= 2 ? (pro ? `pushes it ${dS > 0 ? 'right' : 'left'}` : `drifts it ${Math.abs(dS)} yds ${dS > 0 ? 'right' : 'left'}`) : '';
    const reach = Math.hypot(a[0] - B[0], a[1] - B[2])*YD < 250 && S.club.k !== 'Dr'; /* club advice only when you are going at a target */
    const fix = [reach && dC <= -4 ? 'club up' : reach && dC >= 4 ? 'club down' : '', Math.abs(dS) >= 2 ? `start it ${dS > 0 ? 'left' : 'right'}` : ''].filter(Boolean).join(' and ');
    parts.push(`Wind ${[lng, sd].filter(Boolean).join(' and ')}${fix ? ' · ' + fix : ''}.`);
    if (dC <= -6 && S.height && S.height.k !== 'low' && !FIXH.includes(S.swing.k)) parts.push('A lower shot fights it.'); }
  else if (mph >= 3) parts.push('Wind barely moves this one.');
  if (Math.abs(dE) >= 3 && S.swing.k === 'full') parts.push(el > 0 ? `Uphill${pro ? ': plays longer' : `: plays ${dE} yds longer`}.` : `Downhill${pro ? ': plays shorter' : `: plays ${-dE} yds shorter`}.`);
  return TIPC.w = parts.join(' '); }
function puttTipTxt(){ const B = S.ball, d = Math.hypot(H.pin[0] - B[0], H.pin[1] - B[2]), key = diff + B.join() + '|' + S.pace.k; if (TIPC.pk === key) return TIPC.p; TIPC.pk = key;
  if (ft(d) < 3) return TIPC.p = ''; const T = shotDir(), rgt = [-T[1], T[0]], u = puttDir(0), D = d + S.pace.e, P = rollTo(u, solvePutt(0, D), false).pts; let lat = 0;
  for (const p of P){ const al = (p[0] - B[0])*u[0] + (p[2] - B[2])*u[1]; lat = (p[0] - B[0])*rgt[0] + (p[2] - B[2])*rgt[1]; if (al >= d) break; }
  const inch = Math.round(Math.abs(lat)*39.37), g = H.grad((B[0] + H.pin[0])/2, (B[2] + H.pin[1])/2), along = (g[0]*T[0] + g[1]*T[1])*100, pro = diff === 'pro', parts = [];
  if (inch < 2) parts.push('Plays straight: hit it at the hole.');
  else { const dir = lat > 0 ? 'right' : 'left', amt = inch < 6 ? 'a little' : inch < 16 ? 'a fair bit' : 'a lot';
    parts.push(`Falls ${dir}: it breaks ${pro ? amt : 'about ' + (inch < 24 ? inch + ' in' : Math.round(inch/12) + ' ft')} to the ${dir}, so start it ${lat > 0 ? 'left' : 'right'} of the hole.`); }
  if (Math.abs(along) >= .5){ const k = Math.abs(along) < 1.5 ? 'a touch' : Math.abs(along) < 3 ? 'a bit' : 'a lot';
    parts.push(along > 0 ? `Uphill: hit it ${k} firmer.` : `Downhill: hit it ${k} softer, it will run out.`); }
  if (inch >= 6 && d > 4) parts.push('Firmer putts break less.');
  return TIPC.p = parts.join(' '); }
function readTip(){ const el = $('readTip'); if (!el) return; if (!tipOn()){ el.classList.add('hide'); return; }
  let t = ''; try { t = S.putt ? puttTipTxt() : windTipTxt(); } catch(e){ t = ''; }
  $('rtTxt').textContent = t; el.dataset.k = S.putt ? 'green' : 'wind'; el.classList.toggle('hide', !t); }
updateCard = (f => function(){ f.apply(this, arguments); readTip(); })(updateCard);
const TIP_HELP = {
  wind:['How wind moves the ball', [
    '<b>Into you</b> the ball balloons and comes up short. Take more club.',
    '<b>Helping</b> it carries farther and lands softer. Take less club.',
    '<b>Across</b> it drifts the way the wind blows, more the longer it is in the air. Start it into the wind.',
    'High shots get pushed around most. A <b>knockdown</b> or <b>stinger</b> stays under it.',
    '<b>Uphill</b> greens play longer, <b>downhill</b> greens play shorter.']],
  green:['How to read a green', [
    'Water runs downhill, and so does the ball. Find the low side: the putt curls toward it.',
    'Start the ball on the <b>high side</b> of the hole and let it fall in.',
    '<b>Uphill</b> putts need a firmer hit and break less. <b>Downhill</b> putts need a softer touch and break more.',
    'Most of the break happens near the hole, as the ball slows down.',
    'Hit it firmer and it breaks less, but a miss runs farther past.']]};
$('rtWhy').addEventListener('click', e => { e.stopPropagation(); const k = $('readTip').dataset.k || 'wind', [h, L] = TIP_HELP[k];
  $('tipHelpH').textContent = h; $('tipHelpL').innerHTML = L.map(x => `<li>${x}</li>`).join(''); $('tipHelp').classList.remove('hide'); });
$('tipHelpX').addEventListener('click', () => $('tipHelp').classList.add('hide'));
window.__tips = {windTipTxt, puttTipTxt, readTip, get diff(){ return diff; }, setDiff(d){ diff = d; updateCard(); },
  green(a){ const r = 7.6, x = H.pin[0] + Math.cos(a)*r, z = H.pin[1] + Math.sin(a)*r; S.ball = [x, H.height(x, z) + BR, z]; S.tee = false; shotSetup(); showCard(); }};

/* ======================= goals =======================
   22 things to go after, each one earned in real play and each one unlocking something new in the Locker.
   They hang off moments the game already has: every shot, every hole, every round, the daily challenge,
   the rival ladder and the career. Saved as {id: date}. */
const GOALS = [
  ['fairway', 'First fairway', 'Hit the fairway off the tee.', ['ball', 'Sky', '#8fd3ff']],
  ['green', 'On the dance floor', 'Hit a green from 100+ yards.', ['cap', 'Green', '#2f6b45']],
  ['birdie', 'Birdie', 'Make a birdie.', ['shirt', 'Teal', '#1f8a8a']],
  ['close', 'Stick it', 'Finish within 3 ft in the Hole-in-One Challenge.', ['glove', 'Blue', '#2f5fa8']],
  ['dart', 'Dart thrower', 'From 100+ yards, finish within 10 ft of the hole.', ['shoes', 'Red', '#b8333a']],
  ['bigstick', 'Big stick', 'Drive it 300 yards.', ['bag', 'Orange', '#e0782a', '#1a1b1e']],
  ['wind', 'Wind cheater', 'Hit a fairway or green in a 15+ mph wind.', ['shades', 'Ice mirror', '#9fd8ff']],
  ['lag', 'Lag master', 'From 40+ feet, putt it within 3 ft.', ['pants', 'Olive', '#5a5f3a']],
  ['downtown', 'From downtown', 'Hole a putt from 30+ feet.', ['ball', 'Red', '#e8343b']],
  ['chipin', 'Chip-in', 'Hole out from off the green.', ['cap', 'Orange', '#e0782a']],
  ['sandsave', 'Sand save', 'Make par or better on a hole after finding a bunker.', ['shirt', 'Sand', '#d8c39a']],
  ['underpar', 'Under par', 'Finish a round under par.', ['shoes', 'Onyx', '#1c1c1e']],
  ['bogeyfree', 'Clean card', 'Play 9 or more holes without a bogey.', ['glove', 'Gold', '#c9a23a']],
  ['streak', 'Hot streak', 'Three birdies or better in a row.', ['shades', 'Fire mirror', '#e0602a']],
  ['eagle', 'Eagle', 'Make an eagle.', ['bag', 'Sky', '#7fb0dc', '#ffffff']],
  ['slayer', 'Giant killer', 'Beat 3 rivals in Beat the Legend.', ['shirt', 'Purple', '#5b3d8a']],
  ['cut', 'Made the cut', 'Make a cut in Career mode.', ['pants', 'Sand', '#cdb88f']],
  ['low', 'Going low', 'Shoot 5 under or better over 18 holes.', ['cap', 'Gold', '#c9a23a']],
  ['daily3', 'Regular', 'Play the Hole-in-One Challenge 3 days in a row.', ['ball', 'Purple', '#8a5bd6']],
  ['champ', 'Champion', 'Win a Career event.', ['bag', 'Champion', '#f2f2ee', '#c9a23a']],
  ['ace', 'Hole in one', 'Make an ace.', ['ball', 'Gold', '#e8c547']],
  ['legend', 'The Legend', 'Beat The Legend.', ['shirt', 'Legend green', '#0e3b24']]];
let GOT = store.get('goals', {});
/* each reward joins the Locker, locked until its goal is done */
const GOAL_ITEM = {}; for (const [id, , , [k, n, ...v]] of GOALS){ LOCKER_OPTS[k].push([n, ...v]); GOAL_ITEM[k + ':' + (LOCKER_OPTS[k].length - 1)] = id; }
lkLocked = (f => (k, i) => f(k, i) || (GOAL_ITEM[k + ':' + i] != null && !GOT[GOAL_ITEM[k + ':' + i]]))(lkLocked);
function lkWhy(k, i){ const g = GOAL_ITEM[k + ':' + i]; return g ? 'Goal: ' + GOALS.find(x => x[0] === g)[2] : 'Win it in Beat the Legend'; }
for (const k of LK_KEYS) if (lkLocked(k, LOCKER[k])) LOCKER[k] = 0;
const WEAR = {ball:'ball', shades:'sunglasses', shoes:'shoes', cap:'hat', glove:'glove', shirt:'shirt', bag:'bag', pants:'trousers'};
const goalQ = []; let goalShowing = false;
function goalToast(){ if (goalShowing || !goalQ.length) return; goalShowing = true; const [g, k, n] = goalQ.shift(), el = $('goalToast');
  el.innerHTML = `<b>🏅 ${g}</b><small>New in your Locker: ${n} ${WEAR[k]}</small>`; el.classList.add('on'); try { SND.cup && 0; } catch(e){}
  setTimeout(() => { el.classList.remove('on'); setTimeout(() => { goalShowing = false; goalToast(); }, 450); }, 3800); }
function goal(id){ if (GOT[id] || (ROUND && ROUND.lg && ROUND.lg.sim)) return; const G = GOALS.find(x => x[0] === id); if (!G) return;
  GOT[id] = new Date().toISOString().slice(0, 10); store.set('goals', GOT); goalQ.push([G[1], G[3][0], G[3][1]]); goalToast(); goalMenuTxt();
  try { window.CG && window.CG.game && window.CG.game.happytime(); } catch(e){} }
/* ---- what happened on a shot ---- */
finishShot = (f => function(){ const r = ROUND, sh = shot; let info = null;
  try { if (r && !r.range && !r.lg && !r.hio && sh && sh.sim && S.prev){ const res = sh.sim.res, from = S.prev, fromLie = S.prevLie, d0 = Math.hypot(H.pin[0] - from[0], H.pin[1] - from[2]);
      info = {res, putt:!!sh.putt, fromLie, d0, mph:H.wind.mph || 0, len:Math.hypot(res.x - from[0], res.z - from[2]), par:H.par, hole:r.hole}; } } catch(e){}
  const out = f.apply(this, arguments);
  try { if (info){ const {res} = info, wet = res.type === 'water' || res.type === 'ob', holed = res.type === 'holed', dp = holed ? 0 : Math.hypot(H.pin[0] - res.x, H.pin[1] - res.z), lie = wet ? -1 : holed ? 2 : H.lie(res.x, res.z);
      if (!info.putt && info.fromLie === 5 && info.par > 3 && lie === 1) goal('fairway');
      if (!info.putt && info.fromLie === 5 && info.par > 3 && !wet && info.len*YD >= 300) goal('bigstick');
      if (!info.putt && info.d0*YD >= 100 && lie === 2) goal('green');
      if (!info.putt && info.d0*YD >= 100 && !wet && dp*FT <= 10) goal('dart');
      if (!info.putt && info.mph >= 15 && (lie === 1 || lie === 2)) goal('wind');
      if (info.putt && info.d0*FT >= 40 && dp*FT <= 3) goal('lag');
      if (info.putt && holed && info.d0*FT >= 30) goal('downtown');
      if (!info.putt && holed && info.fromLie !== 5) goal('chipin');
      if (lie === 3) ROUND.gBunk = info.hole; } } catch(e){}
  return out; })(finishShot);
/* ---- a hole, a round ---- */
holeOut = (f => function(pick){ const out = f.apply(this, arguments);
  try { const r = ROUND; if (r && !r.range && !r.po && !r.lg && !r.hio && !pick){ const d = S.strokes - H.par;
      if (d === -1) goal('birdie'); if (d <= -2 && S.strokes > 1) goal('eagle'); if (S.strokes === 1) goal('ace'); if (r.gBunk === r.hole && d <= 0) goal('sandsave');
      let run = 0; for (let i = r.hole; i >= 0 && r.scores[i] != null && r.scores[i] < r.pars[i]; i--) run++; if (run >= 3) goal('streak'); } } catch(e){}
  return out; })(holeOut);
endRound = (f => function(){ try { const r = ROUND; if (r && !r.range && !r.lg && !r.hio){ const {t, n} = toPar();
      if (n >= 9 && t < 0) goal('underpar'); if (n >= 18 && t <= -5) goal('low'); if (n >= 9 && r.scores.every((s, i) => s == null || s <= r.pars[i])) goal('bogeyfree'); } } catch(e){}
  return f.apply(this, arguments); })(endRound);
/* ---- the other modes ---- */
hioFinish = (f => function(res){ try { if (res.type === 'holed') goal('ace'); else if (res.type !== 'water' && res.type !== 'ob' && Math.hypot(H.pin[0] - res.x, H.pin[1] - res.z)*FT <= 3) goal('close'); } catch(e){}
  return f.apply(this, arguments); })(hioFinish);
hioEnd = (f => function(){ const out = f.apply(this, arguments); try { if ((HIO.streak || 0) >= 3) goal('daily3'); } catch(e){} return out; })(hioEnd);
lgResult = (f => function(win){ const out = f.apply(this, arguments); try { if (!(ROUND && ROUND.lg && ROUND.lg.sim)){ if (LGP.beat >= 3) goal('slayer'); if (win && ROUND.lg.ri === RIVALS.length - 1) goal('legend'); } } catch(e){} return out; })(lgResult);
carCut = (f => function(V){ const out = f.apply(this, arguments); try { if (V.made) goal('cut'); } catch(e){} return out; })(carCut);
new MutationObserver(() => { if ($('crT').textContent === 'Winner!') goal('champ'); }).observe($('crT'), {childList:true, characterData:true, subtree:true});
/* ---- the Goals screen ---- */
function goalMenuTxt(){ const b = $('bGoals'); if (b) b.innerHTML = `Goals <small>${Object.keys(GOT).filter(k => GOALS.some(g => g[0] === k)).length}/${GOALS.length}</small>`; }
function goalsOpen(){ const n = GOALS.filter(g => GOT[g[0]]).length;
  $('glSum').textContent = `${n} of ${GOALS.length} done. Each one unlocks something new in your Locker.`;
  $('glBody').innerHTML = GOALS.map(([id, nm, d, [k, it, c]]) => `<div class="gl ${GOT[id] ? 'done' : ''}"><span class="ic">${GOT[id] ? '✓' : '○'}</span><span class="t"><b>${nm}</b><small>${d}</small></span><span class="rw">${typeof c === 'string' && c[0] === '#' ? `<i style="background:${c}"></i>` : ''}${it} ${WEAR[k]}</span></div>`).join('');
  $('goalsM').classList.remove('hide'); }
$('bGoals').onclick = goalsOpen; $('glClose').onclick = () => $('goalsM').classList.add('hide');
goalMenuTxt();
window.__goals = {GOALS, get GOT(){ return GOT; }, goal, reset(){ GOT = {}; store.set('goals', GOT); goalMenuTxt(); }};
window.__goals.aimVis = aimVis;
window.__goals.holdDist = () => { const cg = GS && GS.club && clubGs[GS.club.k]; return cg ? [golfer.handWorld('L').distanceTo(cg.getWorldPosition(new THREE.Vector3())), cg.visible] : null; };

/* ======================= divots =======================
   Irons, wedges and hybrids off the turf take a divot: a torn strip of turf flies out toward the target with a puff of
   soil, and a scraped mark stays in the ground just past where the ball sat, for the rest of the hole. Out of a bunker
   the club throws a spray of sand instead. Woods off a tee and putts leave nothing. */
const divotTex = (() => { const S = 128, [c, g] = mkC(S, S*2), r = rngF(77);
  /* a ragged oval of bare soil, darker in the middle, torn grass round the rim */
  g.translate(S/2, S); for (let k=0;k<3;k++){ g.beginPath(); for (let i=0;i<=40;i++){ const a = i/40*Math.PI*2, rr = 1 - k*.18 + (r() - .5)*.12;
      g.lineTo(Math.cos(a)*S*.42*rr, Math.sin(a)*S*.92*rr); } g.closePath(); g.fillStyle = ['rgba(132,104,70,.95)', 'rgba(116,90,60,.95)', 'rgba(100,78,52,.9)'][k]; g.fill(); }
  for (let i=0;i<260;i++){ const a = r()*Math.PI*2, d = Math.sqrt(r()), x = Math.cos(a)*S*.38*d, y = Math.sin(a)*S*.86*d, v = 40 + r()*70; g.fillStyle = `rgba(${v + 30|0},${v + 12|0},${v*.6|0},.7)`; g.fillRect(x, y, 1 + r()*2, 1 + r()*2); }
  for (let i=0;i<70;i++){ const a = r()*Math.PI*2, x = Math.cos(a)*S*.42, y = Math.sin(a)*S*.92, v = 90 + r()*80; g.strokeStyle = `rgba(${v*.5|0},${v|0},${v*.35|0},.9)`; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x*(.85 + r()*.1), y*(.85 + r()*.1)); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; })();
const divotMat = new THREE.MeshStandardMaterial({map:divotTex, transparent:true, depthWrite:false, roughness:1, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2});
const DIVOT_GEO = new THREE.PlaneGeometry(1, 1); DIVOT_GEO.rotateX(-Math.PI/2);
/* the flying turf: a thin slab, grass on top and soil underneath */
const CHUNK_GEO = new THREE.BoxGeometry(1, 1, 1), chunkMats = [0, 1, 2, 3, 4, 5].map(i => new THREE.MeshStandardMaterial({color:i === 2 ? '#4f8a35' : '#7a5c3c', roughness:1}));
const BITS_N = 90, bitGeo = new THREE.TetrahedronGeometry(1, 0), bitMat = new THREE.MeshStandardMaterial({color:'#ffffff', roughness:1}), bits = new THREE.InstancedMesh(bitGeo, bitMat, BITS_N);
bits.frustumCulled = false; bits.count = 0; scene.add(bits);
let DIVOTS = [], DIVOT_H = null, DFX = null;
function groundAt(x, z){ let y = H.height(x, z); try { y = Math.max(y, meshY(x, z)); } catch(e){} return y; }
function divotClear(){ for (const d of DIVOTS){ scene.remove(d); } DIVOTS = []; DIVOT_H = H; }
function takeDivot(B, lie, club, T, kind){
  if (DIVOT_H !== H) divotClear();
  const wood = club.k === 'Dr' || club.k === '3W' || club.k === '5W', sand = lie === 3;
  if (club.putter || lie === 2 || lie === 4 || (wood && lie === 5) || (wood && !sand && kind !== 'chip')) return;
  const small = kind === 'chip' || kind === 'bump' || lie === 6, rough = lie === 0 || lie === 7, yaw = Math.atan2(T[0], T[1]), fw = V3(T[0], 0, T[1]);
  const len = sand ? 0 : small ? .14 : club.k.endsWith('W') && !wood ? .3 : club.k.endsWith('H') ? .2 : .25, wid = len*.38;
  /* the mark: starts at the ball and runs toward the target; laid on the slope */
  if (len && lie !== 5 || (len && lie === 5 && !wood)){ const cx = B[0] + T[0]*(len*.5 + .01), cz = B[2] + T[1]*(len*.5 + .01), e = .25;
    const nx = groundAt(cx - e, cz) - groundAt(cx + e, cz), nz = groundAt(cx, cz - e) - groundAt(cx, cz + e), n = V3(nx, 2*e, nz).normalize();
    const m = new THREE.Mesh(DIVOT_GEO, divotMat); m.scale.set(wid*(rough ? .8 : 1), 1, len*(rough ? .7 : 1)); m.position.set(cx, groundAt(cx, cz) + .012, cz);
    m.quaternion.setFromUnitVectors(V3(0, 1, 0), n).multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), yaw)); m.receiveShadow = true; m.renderOrder = 1;
    scene.add(m); DIVOTS.push(m); while (DIVOTS.length > 40) scene.remove(DIVOTS.shift()); }
  /* what flies: a turf slab and soil crumbs, or a spray of sand */
  const y0 = groundAt(B[0], B[2]), P = [], N = sand ? 80 : rough ? 26 : small ? 14 : 34, r = Math.random;
  for (let i=0;i<Math.min(N, BITS_N);i++){ const sp = sand ? 1.5 + r()*3.5 : 1.5 + r()*3.5, a = (r() - .5)*(sand ? 1.4 : .9), up = sand ? 2 + r()*3.5 : 1.2 + r()*2.8;
    const d = V3(T[0]*Math.cos(a) - T[1]*Math.sin(a), 0, T[0]*Math.sin(a) + T[1]*Math.cos(a));
    P.push({p:V3(B[0] + (r() - .5)*.05, y0 + .02, B[2] + (r() - .5)*.05), v:d.multiplyScalar(sp).setY(up), s:sand ? .016 + r()*.018 : .01 + r()*.014, w:V3(r()*9, r()*9, r()*9), q:new THREE.Euler(r()*6, r()*6, r()*6), done:0}); }
  const col = new THREE.Color(); for (let i=0;i<P.length;i++){ col.set(sand ? (H.theme && H.theme.sand ? new THREE.Color().fromArray(H.theme.sand).multiplyScalar(.82) : '#b9a378') : r() < .3 ? '#4f7f33' : '#80613f'); col.offsetHSL(0, 0, (r() - .5)*.1); bits.setColorAt(i, col); }
  if (bits.instanceColor) bits.instanceColor.needsUpdate = true;
  let chunk = null; if (!sand && len && !rough){ chunk = new THREE.Mesh(CHUNK_GEO, chunkMats); chunk.scale.set(wid*.9, .025, len*.8); chunk.castShadow = true;
    chunk.position.set(B[0] + T[0]*.1, y0 + .02, B[2] + T[1]*.1); chunk.rotation.y = yaw; scene.add(chunk); }
  DFX = {P, chunk, cv:V3(T[0]*(3 + r()*2), 2.5 + r()*1.5, T[1]*(3 + r()*2)), cw:V3((r() - .5)*12, (r() - .5)*4, (r() - .5)*12), t:0, last:performance.now()};
  bits.count = P.length; requestAnimationFrame(divotTick); }
const dM = new THREE.Matrix4(), dQ = new THREE.Quaternion(), dS = new THREE.Vector3();
function divotTick(now, manual){ const F = DFX; if (!F) return; const dt = Math.min(.05, (now - F.last)/1000); F.last = now; F.t += dt;
  for (let i=0;i<F.P.length;i++){ const b = F.P[i]; if (!b.done){ b.v.y -= 9.8*dt; b.p.addScaledVector(b.v, dt); b.q.x += b.w.x*dt; b.q.y += b.w.y*dt; const g = groundAt(b.p.x, b.p.z);
      if (b.v.y < 0 && b.p.y < g + b.s){ b.p.y = g + b.s; b.done = 1; } }
    const fade = clamp(1 - (F.t - 2.2)/.8, 0, 1); dM.compose(b.p, dQ.setFromEuler(b.q), dS.setScalar(b.s*fade)); bits.setMatrixAt(i, dM); }
  bits.instanceMatrix.needsUpdate = true;
  if (F.chunk){ const c = F.chunk; if (!F.cDone){ F.cv.y -= 9.8*dt; c.position.addScaledVector(F.cv, dt); c.rotation.x += F.cw.x*dt; c.rotation.z += F.cw.z*dt; const g = groundAt(c.position.x, c.position.z);
      if (c.position.y < g + .015 && F.cv.y < 0){ c.position.y = g + .015; if (Math.abs(F.cv.y) > 1.2){ F.cv.y *= -.25; F.cv.x *= .4; F.cv.z *= .4; F.cw.multiplyScalar(.3); } else { F.cDone = 1; c.rotation.x = c.rotation.z = 0; } } } }
  if (F.t < 3){ if (!manual) requestAnimationFrame(divotTick); return; }
  bits.count = 0; if (F.chunk){ /* the slab stays where it landed, flat on the grass, for the rest of the hole */ DIVOTS.push(F.chunk); } DFX = null; }
{ const hitD = hit; hit = function(M){ const B0 = S.ball ? [...S.ball] : null, lie = S.lie, putt = S.putt, T = shotDir(); hitD.apply(this, arguments);
    try { if (B0 && !putt && shot && shot.club) takeDivot(B0, lie, shot.club, T, shot.kind); } catch(e){ console.warn('divot', e); } }; }
window.__divot = {adv(sec){ for (let k = 0; k < sec*60 && DFX; k++) divotTick(DFX.last + 1000/60, true); }, takeDivot, list:() => DIVOTS.length, fx:() => DFX && {n:DFX.P.length, p0:DFX.P[0].p.toArray(), s:DFX.P[0].s, cnt:bits.count, vis:bits.visible, par:!!bits.parent}};

/* ======================= recorded sounds =======================
   Real recordings in sfx/ (rain, course birds and breeze, crowd claps, cheers, roar, groan).
   They load after the game is ready so they never slow the start; until a file arrives,
   or if it is missing, the code-made sound plays instead. */
const REC = {buf:{}, loading:false,
  names:['rain', 'amb', 'murmur', 'clap1', 'clap2', 'clap3', 'cheer1', 'cheer2', 'roar1', 'roar2', 'groan1', 'groan2']};
function recLoad(){ const a = typeof AC !== 'undefined' && AC; if (REC.loading || !a) return; REC.loading = true;
  for (const n of REC.names) fetch(`sfx/${n}.mp3`).then(r => r.ok ? r.arrayBuffer() : Promise.reject(n))
    .then(b => new Promise((ok, no) => a.decodeAudioData(b, ok, no))).then(buf => { REC.buf[n] = buf;
      if (n === 'rain'){ RAIN_VOL = .62; if (rainG){ recSwap(rainG, buf, 'rain'); if (!muted) rainG.g.gain.setTargetAtTime(RAIN_VOL, AC.currentTime, .5); } } if (n === 'amb') recAmb(); }).catch(() => {}); }
{ const go = () => window.__booted && typeof AC !== 'undefined' && AC ? recLoad() : setTimeout(go, 400); go(); }
/* put a freshly loaded loop in place of the code-made one without a gap */
/* loops are stored with .15 s of wrapped sound on each side, so the seam never lands on the mp3's padding */
const LOOPS = {rain:42, amb:40, murmur:22};
function recLoopSrc(a, n){ const s = a.createBufferSource(); s.buffer = REC.buf[n]; s.loop = true; s.loopStart = .15; s.loopEnd = .15 + LOOPS[n]; return s; }
function recSwap(node, buf, n){ const a = AC; if (!a || !node || !node.s) return; const old = node.s, s = recLoopSrc(a, n);
  s.connect(node.lo || node.f || node.g); s.start(a.currentTime, .15); try { old.stop(); } catch(e){} node.s = s; }
const AMB_VOL = .5;
function recAmb(){ const b = REC.buf.amb; if (!b || !amb || amb.rec) return; amb.rec = true; amb.f.frequency.value = 12000;
  const nd = {s:amb.src, f:amb.f}; recSwap(nd, b, 'amb'); amb.src = nd.s; }
const recVar = (base, k) => { const v = REC.names.filter(n => n.startsWith(base) && REC.buf[n]); if (!v.length) return null;
  let pick = v[Math.floor(Math.random()*v.length)]; if (v.length > 1 && pick === REC['last' + base]) pick = v[(v.indexOf(pick) + 1) % v.length]; REC['last' + base] = pick; return pick; };
function recPlay(n, vol, delay = 0){ const a = ac(), b = REC.buf[n]; if (!a || !b || muted) return false;
  const s = a.createBufferSource(), g = a.createGain(); s.buffer = b; s.playbackRate.value = .96 + Math.random()*.08; g.gain.value = vol;
  s.connect(g); g.connect(a.destination); s.start(a.currentTime + delay); return true; }
{ const sc = SND.clap, sr = SND.roar, sg = SND.groan;
  SND.clap = (k = 1) => { const n = recVar('clap'); if (n) return recPlay(n, .25 + .25*Math.min(k, 1.6)); sc(k); };
  SND.roar = (k = 1) => { const n = recVar(k >= 1 ? 'roar' : 'cheer') || recVar(k >= 1 ? 'cheer' : 'roar'); if (n) return recPlay(n, .22 + .26*Math.min(k, 1.8)); sr(k); };
  SND.groan = (k = 1) => { const n = recVar('groan'); if (n) return recPlay(n, .3 + .25*Math.min(k, 1.4)); sg(k); }; }
/* the gallery's low chatter, only on holes with a crowd and never while muted */
const MUR = {g:null, s:null};
setInterval(() => { const a = typeof AC !== 'undefined' && AC; if (!a || !REC.buf.murmur) return;
  if (!MUR.g){ MUR.g = a.createGain(); MUR.g.gain.value = 0; MUR.g.connect(a.destination); MUR.s = recLoopSrc(a, 'murmur'); MUR.s.connect(MUR.g); MUR.s.start(a.currentTime, .15); }
  const crowd = typeof H !== 'undefined' && H && H.gallery && (H.gallery.fans || []).length && !(typeof ROUND !== 'undefined' && ROUND && ROUND.range);
  MUR.g.gain.setTargetAtTime(muted || !crowd ? 0 : .26, a.currentTime, 1.2); }, 700);
window.__rec = REC;
window.__snd = {SND, rainSnd, ac, get rainG(){ return rainG; }, get amb(){ return amb; }, get AC(){ return AC; }, get RAIN_VOL(){ return RAIN_VOL; }, MUR};
let VOFF = 0, PAUSED = false;

/* ======================= main loop ======================= */
let last = performance.now(), perf = {t:0, n:0, w:0};
let gfxMode = store.get('gfx', 'auto');
function applyGfx(){ setQuality(gfxMode === 'auto' ? store.get('gfxAuto', COARSE ? 1 : 2) : {high:2, med:1, low:0}[gfxMode]); $('bGfx').textContent = 'Graphics: ' + {auto:'Auto', high:'High', med:'Medium', low:'Low'}[gfxMode]; }
function frame(now){
  const dt = PAUSED ? 0 : clamp((now - last)/1000, 0, .05); last = now; TU.uTime.value = now/1000; su.time.value = now/1000;
  if (gfxMode === 'auto' && !document.hidden){ const rdt = Math.min(.25, (now - (frame.lt || now))/1000); frame.lt = now; if (!PAUSED){ perf.t += rdt; perf.n++; } if (perf.t > 2.5){ const fps = perf.n/perf.t; perf.t = 0; perf.n = 0; perf.w++; if (perf.w > 1 && fps < 48 && QL > 0){ store.set('gfxAuto', QL - 1); setQuality(QL - 1); if (H && S) buildBlades(H, S.ball[0], S.ball[2]); perf.w = 0; } } }
  { const pr = inRound() && !PAUSED; if (pr !== frame.pv){ frame.pv = pr; $('pause').classList.toggle('hide', !pr); $('view').classList.toggle('hide', !pr); } }
  /* game time */
  if (mode === 'intro'){ introT += dt; introCam(introT); if (introT > 6) endIntro(); }
  if (mode === 'address' && S){ autoTick(now); altTick(now); golferPose(SWG.ph === 'back' ? swingAt('back', 1, SWG.p, S.putt) : SWG.ph === 'down' ? swingAt('down', SWG.x, SWG.p, S.putt) : swingAt('addr')); }
  if (WALK) walkTick(dt, now);
  if (REPLAY && shot) replayTick(dt);
  else if (mode === 'flight' && shot){
    let rate = 1; if (shot.sim.landed && shot.t > shot.sim.landed[3] + 2.5 && !(shot.drama && !shot.drama.done)) rate = 2.2; rate = dramaRate(rate, dt); if (ROUND && ROUND.lg && ROUND.lg.turn === 'riv') rate *= 2.4; shot.t += dt*rate;
    while (shot.evI < shot.sim.ev.length && shot.sim.ev[shot.evI].t <= shot.t){ const e = shot.sim.ev[shot.evI++]; if (e.type === 'splash') SND.splash(); else if (e.type === 'tree') SND.tree(); else if (e.type === 'land'){ if (!shot.putt) showLM(e); const q = ballAt(shot.t); SND.land(H.lie(q[0], q[2])); } else if (e.type === 'cup') SND.cup(); }
    golferPose(swingAt('follow', clamp(shot.t/(shot.putt ? .7 : 1.0), 0, 1), shot.p, shot.putt, shot.kind));
    { const p = ballAt(shot.t); ballM.position.set(p[0], p[1], p[2]); if (!shot.putt) drawTracer(shot.sim.pts, shot.t); camMode = 'flight'; }
    if (shot.t > shot.sim.T + .7 && !shot.done){ shot.done = 1; finishShot(); }
  } else if (mode === 'aim' && S){ if (S.putt) readPose(now/1000); else golferPose(ADDR); }
  if (!REPLAY && (mode === 'wait' || mode === 'holed') && REACT && REACT.k !== 'none' && S){ reactPose(REACT.k, window.__rt ?? (now - REACT.t0)/1000); }
  if (CELE) celeTick(now);
  if (!REPLAY && mode === 'wait' && shot && !shot.putt) drawTracer(shot.sim.pts, 1e9);
  crowdTick(dt); rainTick();
  if (window.__ph && S) golferPose(window.__ph);
  if (window.__rp && S) window.__rp(now);
  /* camera */
  if (window.__cam){ const c = window.__cam; camT.p.set(c[0], c[1], c[2]); camT.l.set(c[3], c[4], c[5]); camC.p.copy(camT.p); camC.l.copy(camT.l); camMode = 'dbg'; }
  let k = 1 - Math.exp(-dt*4);
  if (camMode === 'menu'){ const a = now/1000*.05, P = H ? H.pin : [0, 300], y = H ? H.height(P[0], P[1]) : 0; camT.p.set(P[0] + Math.sin(a)*70, y + 22, P[1] + Math.cos(a)*70); camT.l.set(P[0], y + 2, P[1]); k = 1; }
  else if (camMode === 'intro') k = 1 - Math.exp(-dt*3);
  else if (camMode === 'rf'){ rfCam(); k = 1; if (RFD.on) rfRead(); }
  else if (camMode === 'caddie') caddieCam();
  else if (camMode === 'cele') celeCam(now);
  else if (camMode === 'flight' && shot){ const pre = shot.cutDone; flightCam(Math.max(0, shot.t)); k = shot.cutDone && !pre ? 1 : 1 - Math.exp(-dt*(shot.putt ? 3 : 2.2)); if (!REPLAY && dramaCam(dt)) k = 1 - Math.exp(-dt*4.5); }
  const fpNow = fpActive(); if (fpNow){ FP.on = true; fpCam(dt); } else fpOff();
  if (camMode === 'replay') k = 1;
  if (!fpNow){ camC.p.lerp(camT.p, k);
  if (camMode !== 'replay') camC.l.lerp(camT.l, camMode === 'flight' ? 1 - Math.exp(-dt*10) : k); }
  { const gy = H ? H.height(camC.p.x, camC.p.z) + (camMode === 'flight' && shot && (shot.putt || DRAMA) ? .1 : .4) : 0; if (camC.p.y < gy) camC.p.y = gy; }
  /* behind the golfer: if a hump or tee edge sits between the camera and him, rise until it can see over it */
  if (H && S && S.ball && (camMode === 'caddie' || camMode === 'address' || camMode === 'walk') && VIEW === 'tv'){ const B = S.ball, wk = camMode === 'walk', gp = golfer.root.position, tx = wk ? gp.x : B[0], tz = wk ? gp.z : B[2], ty = (wk ? gp.y : B[1]) + (wk ? .5 : .9); let need = 0;
    /* deep rough: tall grass right at the lens would fill the screen, so sit a little higher there */
    if (!wk && H.lie(camC.p.x, camC.p.z) === 7){ const gy = H.height(camC.p.x, camC.p.z) + 1.6; if (camC.p.y < gy) camC.p.y = gy; }
    for (let k = 1; k < 8; k++){ const f = k/8, x = camC.p.x + (tx - camC.p.x)*f, z = camC.p.z + (tz - camC.p.z)*f, ly = camC.p.y + (ty - camC.p.y)*f, g = H.height(x, z) + (H.lie(x, z) === 7 ? .6 : .3); if (g > ly) need = Math.max(need, (g - ly)/(1 - f)); }
    if (need > 0) camC.p.y += Math.min(need, 8); }
  if (H && H.treeGrid && !fpNow){ const P = camC.p; for (let gx = -1; gx <= 1; gx++) for (let gz = -1; gz <= 1; gz++){ const tk = H.treeGrid.get((Math.floor(P.x/10) + gx) + ',' + (Math.floor(P.z/10) + gz)); if (!tk) continue;
      for (const tr of tk){ const top = tr.y + (tr.kind ? 14 : 11)*tr.s; if (P.y > top + .5) continue; const rad = ((tr.kind ? 3 : 4.2) + 1.2)*tr.s, dx = P.x - tr.x, dz = P.z - tr.z, d = Math.hypot(dx, dz);
        if (d < rad){ const ux = d > .01 ? dx/d : 1, uz = d > .01 ? dz/d : 0; P.x = tr.x + ux*rad; P.z = tr.z + uz*rad; } } } }
  cam.position.copy(camC.p); cam.lookAt(camC.l);
  /* the ball rolls: turn it by the distance it travelled, around the axis across its path */
  { const L = ballM.userData.last || (ballM.userData.last = ballM.position.clone()), d = ballM.position.clone().sub(L); const m = d.length();
    if (m > 1e-4 && m < 3){ const ax = new THREE.Vector3(d.z, 0, -d.x); if (ax.lengthSq() > 1e-10){ ax.normalize(); ballM.rotateOnWorldAxis(ax, m/BR); } } L.copy(ballM.position); }
  /* ball size so it reads on screen, flag, shadows */
  { const d = cam.position.distanceTo(ballM.position); const nearG = H && S && (S.putt || (shot && shot.putt && mode === 'flight') || H.lie(ballM.position.x, ballM.position.z) === 2); ballM.scale.setScalar(Math.hypot(ballM.position.x - H.pin[0], ballM.position.z - H.pin[1]) < CUP + .03 ? 1 : Math.max(1, d/40, nearG ? Math.min(1.35, d/4.5) : 0)); }
  if (H){ const w = H.wind; pinG.getObjectByName('flag').rotation.y = Math.atan2(-Math.cos(w.dir), Math.sin(w.dir)); flagU.uWind.value.set(w.mph, 0); }
  const f = (mode === 'flight' && shot) ? ballM.position : S ? V3(S.ball[0], S.ball[1], S.ball[2]) : camC.l;
  const fx = lerp(f.x, camC.l.x, .3), fz = lerp(f.z, camC.l.z, .3); sun.target.position.set(fx, H ? H.height(fx, fz) : 0, fz); sun.position.copy(sun.target.position).addScaledVector(SUN, 200); sun.target.updateMatrixWorld();
  /* while the caddie card covers the bottom of the screen, slide the picture up so the hole shows above it */
  { const cd = $('card'), on = !LANDQ.matches && mode === 'aim' && S && !S.putt && !cd.classList.contains('hide'), tgt = on ? Math.min(cd.offsetHeight*.55, Hh*.32) : 0; VOFF += (tgt - VOFF)*Math.min(1, dt*5); const hx = landTick(PAUSED ? .016 : dt);
    if (VOFF > .5 || hx > .5) cam.setViewOffset(W, Hh, -hx, VOFF, W, Hh); else if (cam.view && cam.view.enabled) cam.clearViewOffset(); }
  reflTick();
  /* low graphics: draw straight to the screen (no post effects, no extra anti-alias buffer) and refresh shadows every third frame */
  ballOnMesh(); handsTick(); remyTick();
  if (QL <= 1){ if (QL === 0){ R.shadowMap.autoUpdate = false; if (RF.f % 3 === 0) R.shadowMap.needsUpdate = true; } else R.shadowMap.autoUpdate = true; R.setRenderTarget(null); R.render(scene, cam); } else { R.shadowMap.autoUpdate = true; composer.render(); }
  overlay();
  requestAnimationFrame(frame);
}

/* ======================= menu ======================= */
function showMenu(){ hioLeave(); if (typeof lgLeave === 'function') lgLeave(); setTimeout(() => typeof lgMenuTxt === 'function' && lgMenuTxt(), 0); setTimeout(hioMenuTxt, 0); mode = 'menu'; camMode = 'menu'; $('menu').classList.remove('hide'); $('over').classList.add('hide'); $('hud').classList.add('hide'); hideCard(); aimVis(false); tracer.visible = false;
  const d = store.get('daily', null), dd = d && d.date === today();
  $('dTitle').textContent = `Today's round · ${new Date().toLocaleDateString(undefined, {weekday:'short', month:'short', day:'numeric'})}`;
  $('dDesc').textContent = dd ? `You shot ${d.tot} (${parTxt(d.t)}) on ${d.n} holes today. Play it again or try a random course.` : `${COURSES[dailyCourse()].n}, ${nHoles === 18 ? 'all 18' : 'the signature nine'}. Same course and wind for everyone today. ${COURSES[dailyCourse()].desc}`;
  document.querySelectorAll('#coursePick button').forEach(b => b.classList.toggle('on', b.dataset.c === courseSel));
  document.querySelectorAll('#holesPick button').forEach(b => b.classList.toggle('on', +b.dataset.n === nHoles)); document.querySelectorAll('#rolePick button').forEach(b => b.classList.toggle('on', b.dataset.r === role));
  document.querySelectorAll('#swingPick button').forEach(b => b.classList.toggle('on', b.dataset.s === swingMode)); document.querySelectorAll('#diffPick button').forEach(b => b.classList.toggle('on', b.dataset.d === diff));
  $('swingPick').classList.toggle('dimRow', role === 'caddie'); $('diffPick').classList.toggle('dimRow', role === 'caddie');
  const si = savedInfo(); $('bResume').classList.toggle('hide', !si); if (si) $('bResume').innerHTML = `Resume round<small>${si.txt}</small>`;
  if (typeof SUB !== 'undefined' && SUB){ $('menu').classList.add('hide'); $(SUB).classList.remove('hide'); } }
$('bResume').onclick = () => { ac(); startAmb(); $('menu').classList.add('hide'); $('over').classList.add('hide'); resumeRound(); };
/* pause menu */
const inRound = () => ['intro', 'walk', 'aim', 'address', 'flight', 'holed', 'wait'].includes(mode) && !!ROUND;
function pauseLbls(){ $('pView').textContent = 'Camera: ' + VIEWS[VIEW]; $('pSwing').innerHTML = `Swing: ${{swipe:'Swipe', meter:'Tap meter', hold:'Hold'}[swingMode]}`; $('pDiff').innerHTML = `Difficulty: ${{easy:'Easy', normal:'Normal', pro:'Pro'}[diff]}`;
  dramaLbl(); $('pRole').innerHTML = role === 'caddie' ? 'Mode: Caddie only' : 'Mode: Caddie &amp; player'; $('pTalk').textContent = 'Commentary: ' + {voice:'Voice', captions:'Captions', off:'Off'}[talkMode]; $('pGfx').textContent = $('bGfx').textContent; $('pWalk').textContent = 'Walk-up before shots: ' + (walkOn ? 'On' : 'Off'); }
function pauseOpen(){ if (!inRound()) return; if (WALK) walkEnd(); PAUSED = true; $('pLb').classList.toggle('hide', !ROUND.career); if (mode === 'address') leaveAddress(); talkStop(); pauseLbls(); $('pauseM').classList.remove('hide'); }
function pauseClose(){ PAUSED = false; last = performance.now(); $('pauseM').classList.add('hide'); if (mode === 'aim') showCard(); }
$('pause').onclick = pauseOpen; $('pResume').onclick = pauseClose;
$('pCard').onclick = () => cardOpen(); $('pLb').onclick = () => lbOpen(); $('lbClose').onclick = () => $('lbM').classList.add('hide'); $('scClose').onclick = () => $('scoreM').classList.add('hide');
$('bStats').onclick = () => { $('stBody').innerHTML = stLifeHTML(); $('statsM').classList.remove('hide'); }; $('stClose').onclick = () => $('statsM').classList.add('hide');
$('pSwing').onclick = () => { const o = ['swipe', 'meter', 'hold']; swingMode = o[(o.indexOf(swingMode) + 1) % 3]; store.set('swing', swingMode); pauseLbls(); };
$('pDiff').onclick = () => { const o = ['easy', 'normal', 'pro']; diff = o[(o.indexOf(diff) + 1) % 3]; store.set('diff', diff); PRV.key = ''; pauseLbls(); };
$('pRole').onclick = () => { role = role === 'caddie' ? 'both' : 'caddie'; store.set('role', role); pauseLbls(); };
$('view').onclick = e => { e.stopPropagation(); viewNext(); };
$('pView').onclick = () => { viewNext(); pauseLbls(); };
viewSet(VIEW);
function dramaLbl(){ $('pDrama').textContent = 'Big moments: ' + (dramaOn ? 'On' : 'Off'); }
$('pWalk').onclick = () => { walkOn = !walkOn; store.set('walk', walkOn); pauseLbls(); };
$('pTalk').onclick = () => { $('bTalk').onclick(); talkStop(); pauseLbls(); };
$('pGfx').onclick = () => { $('bGfx').onclick(); pauseLbls(); };
$('pRestart').onclick = () => { if (!ROUND) return; PAUSED = false; $('pauseM').classList.add('hide'); voiceStop && voiceStop(); startHole(ROUND.hole); };
$('pQuit').onclick = () => { saveRound(); PAUSED = false; $('pauseM').classList.add('hide'); talkStop(); showMenu(); };
function begin(daily){ ac(); startAmb(); $('menu').classList.add('hide'); $('over').classList.add('hide'); newRound(daily); }
$('bCareer').onclick = () => { ac(); startAmb(); carHub(); }; $('bDaily').onclick = () => begin(true); $('bRange').onclick = () => { ac(); startAmb(); $('menu').classList.add('hide'); $('over').classList.add('hide'); startRange(); }; $('bQuick').onclick = () => begin(false);
$('swingPick').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; swingMode = b.dataset.s; store.set('swing', swingMode); role = 'both'; store.set('role', role); showMenu(); });
let simple = store.get('simple', false); document.body.classList.toggle('simple', simple);
function cardPickUI(){ document.querySelectorAll('#cardPick button').forEach(b => b.classList.toggle('on', (b.dataset.k === 'simple') === simple)); document.body.classList.toggle('simple', simple); $('moreShots').textContent = simple ? 'Shape the shot: draw, fade, stinger, flop ▸' : 'Back to the simple card ▴'; }
$('moreShots').onclick = () => { simple = !simple; store.set('simple', simple); cardPickUI(); };
$('cardPick').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; simple = b.dataset.k === 'simple'; store.set('simple', simple); cardPickUI(); });
cardPickUI();
$('diffPick').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; diff = b.dataset.d; store.set('diff', diff); role = 'both'; store.set('role', role); showMenu(); });
$('rolePick').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; role = b.dataset.r; store.set('role', role); showMenu(); });
$('coursePick').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; courseSel = b.dataset.c; store.set('course', courseSel); showMenu(); });
$('holesPick').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; nHoles = +b.dataset.n; store.set('holes', nHoles); showMenu(); });
const talkLbl = () => $('bTalk').textContent = 'Commentary: ' + {voice:'Voice', captions:'Captions', off:'Off'}[talkMode]; talkLbl();
$('bTalk').onclick = () => { const o = ['voice', 'captions', 'off']; talkMode = o[(o.indexOf(talkMode) + 1) % 3]; store.set('talk', talkMode); talkLbl(); if (talkMode !== 'voice') talkStop(); else say('w_welcome', {}, true); };
$('bGfx').onclick = () => { const order = ['auto', 'high', 'med', 'low']; gfxMode = order[(order.indexOf(gfxMode) + 1) % 4]; store.set('gfx', gfxMode); applyGfx(); if (H){ buildWater(H); if (S) buildBlades(H, S.ball[0], S.ball[2]); } };
const fsToggle = () => { const d = document; if (!d.fullscreenElement) d.documentElement.requestFullscreen?.().catch(() => {}); else d.exitFullscreen?.(); };
$('fs').onclick = fsToggle; $('bFs2').onclick = fsToggle;
if (window.CRAZY){ $('fs').remove(); $('bFs2').remove(); } /* the portal has its own full screen */
$('mute').onclick = () => { muted = !muted; store.set('mute', muted); if (muted) talkStop(); if (amb) amb.gain.value = muted ? 0 : .5; if (rainG) rainG.g.gain.value = muted ? 0 : RAIN_VOL; $('mute').style.opacity = muted ? .5 : 1; };
$('mute').style.opacity = muted ? .5 : 1;
$('oMenu').onclick = showMenu;
$('oShare').onclick = () => { const t = shareTxt(); (navigator.clipboard?.writeText(t) || Promise.reject()).then(() => { $('oShare').textContent = 'Copied!'; setTimeout(() => $('oShare').textContent = 'Copy result', 1500); }).catch(() => prompt('Copy your result', t)); };

/* boot: show the first hole of today's course behind the menu */
applyGfx(); resize();
{ const seed = hashS('caddie' + today() + nHoles), r = rngF(seed); ROUND = useCourse({daily:true, seed, pars:roundPars(r, nHoles), scores:[], hole:0, windBase:4 + r()*10, windDir:r()*Math.PI*2}, dailyCourse()); loadHole(ROUND.holeIdx ? ROUND.holeIdx.findIndex(h => COURSES[ROUND.course].holes[h][3].isl || COURSES[ROUND.course].holes[h][3].o || COURSES[ROUND.course].holes[h][3].stadium) >= 0 ? ROUND.holeIdx.findIndex(h => COURSES[ROUND.course].holes[h][3].isl || COURSES[ROUND.course].holes[h][3].o || COURSES[ROUND.course].holes[h][3].stadium) : 0 : 0); ballM.visible = false; golfer.root.visible = false; bag.visible = false; for (const k in clubGs) clubGs[k].visible = false; }
if (firstTime) hioWelcome(); else showMenu();
requestAnimationFrame(frame);
window.__course = (key, hi) => { nHoles = 18; ROUND = useCourse({daily:false, seed:5, pars:roundPars(rngF(5), 18), scores:[], hole:0, windBase:6, windDir:1, good:0}, key); $('menu').classList.add('hide'); startHole(hi); };
window.__g = {TOPK, GPOLE, R, FP, bag, fpActive, caddieA, applyWx, lbShow, lbOpen, ballPos: () => ballM.position.toArray(), camPos: () => cam.position.toArray(), get camMode(){ return camMode; }, replayStart, get REPLAY(){ return REPLAY; }, cardOpen, endRound, get ROUND(){ return ROUND; }, reactPose, readPose, crowdReact, puttSolve, puttReadBest, puttSpeed, rollTo, puttDir, PSV, PACES, simulate, shapeAim, clubGs, setClubLie, scene, lineOf, speakLine, loadVoices, endRound, get ROUND(){ return ROUND; }, CROWD, crowdU, crowd:crowdReact, THREE, golfer, swingAt, GS, placeGolfer, dbg(){ const v = new THREE.Vector3(), w = o => (o.getWorldPosition(v), [v.x, v.y, v.z]); const hb = golfer.B.head; const nose = hb.localToWorld(new THREE.Vector3(0, .08, .2)); const cg = clubGs[GS.club.k]; return {root:[golfer.root.position.x, 0, golfer.root.position.z], headBone:w(hb), nose:[nose.x, nose.y, nose.z], cam:[cam.position.x, 0, cam.position.z], ch:w(cg.children[cg.children.length-1])}; }, snap(){ caddieCam(); camC.p.copy(camT.p); camC.l.copy(camT.l); }, golferHead(){ const h = golferPose(ADDR); return [h.x, h.y, h.z]; }, shotDir, get H(){ return H; }, get S(){ return S; }, get mode(){ return mode; }, get shot(){ return shot; }, begin, hit, setAim, endIntro, prepareShot, look, CLUBS, speedFor, SWINGS};

/* ready: drop the loading screen */
window.__booted = true; { const bt = document.getElementById('boot'); if (bt && !window.__bootFailed){ bt.style.opacity = '0'; setTimeout(() => bt.remove(), 400); } try { localStorage.setItem('pocketread.golf.booted', '1'); } catch(e){} }
window.__g.golferPose = golferPose;

/* ======================= CrazyGames portal =======================
   Only does anything when the CrazyGames SDK is on the page (the CrazyGames build). It tells the portal when
   loading ends and when the player is actually playing, takes ad breaks between holes and before a retry,
   pauses the game and silences it for the length of an ad, offers one mulligan a round for a rewarded ad,
   celebrates big moments, and follows the portal's mute setting. Saving through the portal is in store (g1). */
{ const CG = window.CG || null, SDK = CG && CG.game, AD = CG && CG.ad;
  const call = (o, f, ...a) => { try { return o && typeof o[f] === 'function' ? o[f](...a) : undefined; } catch(e){ return undefined; } };
  let adOn = false, lastAd = 0, playing = false;
  /* one ad at a time; the game sits paused and silent until it is over, and goes on whatever happens */
  window.cgAd = (type, done, fail) => {
    if (!AD || adOn || (type === 'midgame' && performance.now() - lastAd < 150000)){ if (type === 'rewarded') (fail || (() => {}))(); else done && done(); return; }
    let ended = false; const wasPaused = typeof PAUSED !== 'undefined' && PAUSED;
    const finish = ok => { if (ended){ /* an ad that started late has ended: just let the game go on */ if (adOn){ adOn = window.__adOn = false; lastAd = performance.now(); if (!wasPaused) PAUSED = false; last = performance.now(); if (AC && AC.state === 'suspended' && !document.hidden) AC.resume(); } return; } ended = true; adOn = window.__adOn = false; lastAd = performance.now(); if (!wasPaused) PAUSED = false; last = performance.now();
      if (AC && AC.state === 'suspended' && !document.hidden) AC.resume(); if (ok || type !== 'rewarded') done && done(); else fail && fail(); };
    const start = () => { adOn = window.__adOn = true; PAUSED = true; talkStop && talkStop(); if (AC && AC.state === 'running') AC.suspend(); };
    try { AD.requestAd(type, {adStarted:start, adFinished:() => finish(true), adError:() => finish(false)}); } catch(e){ finish(false); }
    setTimeout(() => { if (!adOn) finish(false); }, 8000); /* the ad never started: carry on */ };
  if (CG){
    call(SDK, 'loadingStop');
    /* playing = on the course, not paused, not behind an ad, tab visible */
    setInterval(() => { const on = inRound() && !PAUSED && !adOn && !document.hidden; if (on !== playing){ playing = on; call(SDK, on ? 'gameplayStart' : 'gameplayStop'); } }, 500);
    /* big moments */
    callout = (f => function(msg){ if (/HOLE IN ONE|EAGLE|ALBATROSS/i.test(String(msg))) call(SDK, 'happytime'); return f.apply(this, arguments); })(callout);
    lgResult = (f => function(win){ if (win) call(SDK, 'happytime'); return f.apply(this, arguments); })(lgResult);
    /* ad breaks before a retry and on the way back to the menu after a round */
    for (const id of ['lrRetry', 'hioAgain', 'oMenu']){ const b = $(id), f = b && b.onclick; if (f) b.onclick = function(e){ cgBreak(() => f.call(this, e)); }; }
    /* the portal's mute setting */
    const st = SDK && SDK.settings; const applyMute = s => { if (s && typeof s.muteAudio === 'boolean' && s.muteAudio !== muted) $('mute').onclick(); };
    applyMute(st); call(SDK, 'addSettingsChangeListener', applyMute);
  }
  /* ---- mulligan: replay the last shot from where it was played, once a round, for a rewarded ad ---- */
  let snap = null;
  hit = (f => function(){ if (S && ROUND && H) snap = {hole:ROUND.hole, ball:S.ball.slice(), strokes:S.strokes, tee:S.tee, round:ROUND}; return f.apply(this, arguments); })(hit);
  const mullOk = () => !!(AD && S && ROUND && snap && snap.round === ROUND && snap.hole === ROUND.hole && mode === 'aim' && !ROUND.mull && !ROUND.hio && !ROUND.lg && !ROUND.range && !ROUND.nb && !ROUND.practice && S.strokes > snap.strokes);
  const mullUI = () => { const b = $('bMull'); if (b) b.classList.toggle('hide', !mullOk()); };
  updateCard = (f => function(){ f.apply(this, arguments); mullUI(); })(updateCard);
  $('bMull').onclick = () => { if (!mullOk()) return; const sp = snap; $('bMull').textContent = 'Loading…';
    window.cgAd('rewarded', () => { $('bMull').textContent = '↺ Mulligan: replay that shot'; if (ROUND !== sp.round || ROUND.hole !== sp.hole) return; ROUND.mull = true;
      S.ball = sp.ball.slice(); S.strokes = sp.strokes; S.tee = sp.tee; callout('MULLIGAN', 'Play it again', 'gold'); prepareShot(); },
    () => { $('bMull').textContent = '↺ Mulligan: replay that shot'; callout('No ad right now', 'Try again later', ''); }); };
  window.__cg = {get snap(){ return snap; }, mullOk, get playing(){ return playing; }, get paused(){ return PAUSED; }, get ac(){ return AC && AC.state; }, hit: (...a) => hit(...a), adClock(){ lastAd = -1e9; }};
}
