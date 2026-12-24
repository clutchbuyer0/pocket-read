/* Pocket Read: Caddie. You carry the bag; the golfer hits what you hand him. Three.js, procedural course. */
import * as THREE from '../vendor/three.bundle.js';
import {Athlete, primeBodies} from '../shared/athlete.js?v=8fd57615';
await primeBodies();

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a)*t;
const smooth = (a, b, x) => { const t = clamp((x - a)/(b - a), 0, 1); return t*t*(3 - 2*t); };
const YD = 1.0936, FT = 3.2808;
const yd = m => Math.round(m*YD), ft = m => m*FT;
const store = {get(k, d){ try { const v = localStorage.getItem('pocketread.golf.' + k); return v == null ? d : JSON.parse(v); } catch(e){ return d; } }, set(k, v){ try { localStorage.setItem('pocketread.golf.' + k, JSON.stringify(v)); } catch(e){} }};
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
  {k:'Dr', n:'Driver', c:255, la:10.9, rpm:2686, cl:.16, sp:.0, len:1.12, wood:1, roll:.5, sd:.06},
  {k:'3W', n:'3 wood', c:232, la:9.4, rpm:3655, cl:.17, sp:.05, len:1.07, wood:1, roll:.45, sd:.055},
  {k:'5W', n:'5 wood', c:216, la:10.2, rpm:4350, cl:.18, sp:.08, len:1.04, wood:1, roll:.4, sd:.05},
  {k:'4H', n:'4 hybrid', c:202, la:10.8, rpm:4437, cl:.19, sp:.1, len:1.0, wood:1, roll:.36, sd:.05},
  {k:'5i', n:'5 iron', c:189, la:12.1, rpm:5361, cl:.2, sp:.14, len:.97, roll:.32, sd:.045},
  {k:'6i', n:'6 iron', c:177, la:14.1, rpm:6231, cl:.21, sp:.17, len:.96, roll:.28, sd:.043},
  {k:'7i', n:'7 iron', c:165, la:16.3, rpm:7097, cl:.22, sp:.2, len:.95, roll:.24, sd:.04},
  {k:'8i', n:'8 iron', c:153, la:18.1, rpm:7998, cl:.23, sp:.24, len:.94, roll:.2, sd:.038},
  {k:'9i', n:'9 iron', c:141, la:20.4, rpm:8647, cl:.24, sp:.28, len:.93, roll:.16, sd:.037},
  {k:'PW', n:'Pitching wedge', c:128, la:24.2, rpm:9304, cl:.25, sp:.33, len:.92, roll:.12, sd:.036},
  {k:'GW', n:'Gap wedge', c:113, la:27.5, rpm:9700, cl:.26, sp:.37, len:.91, roll:.1, sd:.036},
  {k:'SW', n:'Sand wedge', c:97, la:31, rpm:10100, cl:.27, sp:.42, len:.9, roll:.08, sd:.037},
  {k:'LW', n:'Lob wedge', c:78, la:35, rpm:10400, cl:.28, sp:.46, len:.89, roll:.06, sd:.04},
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
    if (ex.el != null) H.elev = ex.el;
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
        if (k > .22) h[ix] = y0 + ((a + b + c + d)/4 - y0)*Math.min(1, (k - .22)/.4 + .35); } } }
  /* water level per pond: rim height - .35 */
  for (const w of H.water){ let mn = 1e9; if (w.ocean){ for (let j=0;j<nz;j+=2) for (let i=0;i<nx;i+=2){ const e = ell(w, H.x0 + i, H.z0 + j); if (e > 1.006 && e < 1.03) mn = Math.min(mn, h[j*nx + i]); } w.lvl = (mn < 1e8 ? mn : 0) - 6.5;
      for (let j=0;j<nz;j++) for (let i=0;i<nx;i++){ const ix = j*nx + i; const hx = H.x0 + i, hz = H.z0 + j, sz = Math.max(w.a, w.b)*1.7, inPlane = Math.abs(hx - w.x) < sz && Math.abs(hz - w.z) < sz;
        /* the sea is drawn as a big flat plane: anything below its surface is in the sea, and the shore just above it stays dry */
        if (inPlane && h[ix] < w.lvl + .05 && (cls[ix] === 2 || cls[ix] === 6)) h[ix] = w.lvl + .12; else if (inPlane && h[ix] < w.lvl + .05) cls[ix] = 4; else if (cls[ix] === 4 && h[ix] >= w.lvl + .05) cls[ix] = 0; } continue; }
    for (let k=0;k<64;k++){ const a = k/64*Math.PI*2, c = Math.cos(w.rot), s2 = Math.sin(w.rot), u = Math.cos(a)*w.a*1.5, v = Math.sin(a)*w.b*1.5, px = w.x + u*s2 + v*c, pz = w.z + u*c - v*s2; mn = Math.min(mn, sampleArr(H, h, px, pz)); } w.lvl = mn - .3;
    for (let j=0;j<nz;j++) for (let i=0;i<nx;i++){ const ix = j*nx + i; if (h[ix] < w.lvl && ell(w, H.x0 + i, H.z0 + j) < 1.5 && cls[ix] !== 2 && cls[ix] !== 6) cls[ix] = 4; }
    /* dry ground (greens, fringes, banks) never sits under the water surface: lift it just above the pond's level */
    for (let j=0;j<nz;j++) for (let i=0;i<nx;i++){ const ix = j*nx + i; if (cls[ix] === 4) continue; const e = ell(w, H.x0 + i, H.z0 + j); if (e < 1.6 && h[ix] < w.lvl + .18) h[ix] = w.lvl + .18; } }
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
  strand:{n:'Old Strand Links', short:'Old Strand', nine:9, wind:1.5, th:{hills:.75, bumps:2.2, trees:.03, pine:0, potsAll:1, noWater:1, rough:[.56,.52,.3], deep:[.62,.55,.32], sand:[.74,.66,.5]},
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
        else if (y <= base && d < .45*tr.s && !tr.hit){ tr.hit = 1; vx = -vx*.4; vz = -vz*.4; ev.push({t, type:'tree'}); } }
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
      const pd = Math.hypot(x - H.pin[0], z - H.pin[1]);
      if (pd < CUP && !o.noCup){ const s2 = Math.hypot(vx, vz); if (s2 < 1.55){ x = H.pin[0]; z = H.pin[1]; y = H.height(x, z) - .06; push(); ev.push({t, type:'cup'}); res = {type:'holed', x, z, y}; break; }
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
R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = .9; R.outputColorSpace = THREE.SRGBColorSpace;
R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(50, 1, .1, 6000);
const SUN = new THREE.Vector3(.86, .42, -.12).normalize();
const FOGC = new THREE.Color('#9fb6c4');
scene.fog = new THREE.FogExp2(FOGC, .00042);
const sky = new THREE.Sky(); sky.scale.setScalar(5000); sky.material.fragmentShader = sky.material.fragmentShader.replace('760.0 * sundisc', '22.0 * sundisc');
const su = sky.material.uniforms; su.turbidity.value = 2.8; su.rayleigh.value = 1.4; su.mieCoefficient.value = .0028; su.mieDirectionalG.value = .8; su.sunPosition.value.copy(SUN);
su.cloudCoverage.value = .45; su.cloudDensity.value = .5; su.cloudElevation.value = .55;
scene.add(sky);
function buildEnv(){ const pm = new THREE.PMREMGenerator(R), es = new THREE.Scene(), sk = new THREE.Sky(); sk.scale.setScalar(5000); for (const k in su) if (sk.material.uniforms[k]) sk.material.uniforms[k].value = su[k].value; sk.material.uniforms.showSunDisc.value = 0; es.add(sk);
  const gnd = new THREE.Mesh(new THREE.CircleGeometry(4000, 32), new THREE.MeshBasicMaterial({color:'#2e4a22'})); gnd.rotation.x = -Math.PI/2; gnd.position.y = -2; es.add(gnd);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(300, 300, 50, 48, 1, true), new THREE.MeshBasicMaterial({color:'#1d3318', side:THREE.BackSide})); ring.position.y = 22; es.add(ring);
  scene.environment = pm.fromScene(es, 0, .1, 8000).texture; scene.environmentIntensity = .55; pm.dispose(); }
buildEnv();
const sun = new THREE.DirectionalLight('#fff0d8', 3.5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
const shc = sun.shadow.camera; shc.near = 1; shc.far = 400; shc.left = -55; shc.right = 55; shc.top = 55; shc.bottom = -55; sun.shadow.bias = -.0003; sun.shadow.normalBias = .05;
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
const TU = {uCls:{value:null}, uBox:{value:new THREE.Vector4()}, uTime:{value:0}, uRough:{value:new THREE.Vector3(.25,.37,.13)}, uDeep:{value:new THREE.Vector3(.29,.33,.14)}, uSand:{value:new THREE.Vector3(.76,.67,.5)}};
const terrMat = new THREE.MeshStandardMaterial({color:'#ffffff', roughness:.95, metalness:0});
terrMat.onBeforeCompile = sh => {
  Object.assign(sh.uniforms, TU);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix*vec4(transformed,1.)).xyz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
    varying vec3 vWp; uniform sampler2D uCls; uniform vec4 uBox; uniform float uTime; uniform vec3 uRough; uniform vec3 uDeep; uniform vec3 uSand; uniform float uWet;` + GLN)
  .replace('#include <map_fragment>', `
    vec2 cuv = (vWp.xz - uBox.xy + .5)/uBox.zw; vec4 K = texture2D(uCls, cuv);
    float dist = length(vWp - cameraPosition), near = 1. - smoothstep(3., 40., dist);
    float n1 = fbm(vWp.xz*.06), n2 = fbm(vWp.xz*.45), n3 = vn(vWp.xz*3.1), blade = h2(floor(vWp.xz*vec2(55., 61.)));
    vec3 rough = s2l(uRough)*(.78 + .4*n1)*(.9 + .2*n2); rough = mix(rough, s2l(uRough*vec3(1.4,1.03,1.3)), smoothstep(.55,.8,n1)*.45);
    vec3 deep = s2l(uDeep)*(.8 + .35*n2);
    rough = mix(rough, deep, smoothstep(.5, .9, K.a)*(1. - K.r)*(1. - K.g));
    float stripe = step(.5, K.a);
    vec3 fair = s2l(vec3(.33,.52,.18))*(.9 + .14*n1 + .08*n2)*mix(.9, 1.09, stripe);
    vec3 fringe = s2l(vec3(.31,.5,.18))*(.92 + .1*n2);
    vec3 grn = s2l(vec3(.31,.56,.2))*(.94 + .08*n1 + .04*n2)*mix(.95, 1.05, stripe);
    float nr2 = 1. - smoothstep(2., 16., dist), rk = sin(dot(vWp.xz, vec2(.83, .56))*24. + vn(vWp.xz*.35)*9.), gr = h2(floor(vWp.xz*190.));
    vec3 sand = s2l(uSand)*(.8 + .12*n2 + .06*n3)*(1. + rk*.07*nr2 + (gr - .5)*.1*near);
    float sEdge = smoothstep(.22, .4, K.b)*(1. - smoothstep(.48, .66, K.b));
    vec3 c = rough;
    float fw = smoothstep(.15, .9, K.r), fr = smoothstep(.45, .75, K.r)*(1. - smoothstep(.75, .95, K.r));
    c = mix(c, fair, fw); c = mix(c, fringe, fr*(1. - K.g)); c = mix(c, grn, smoothstep(.3, .8, K.g)); c = mix(c, sand, smoothstep(.35, .7, K.b)); c = mix(c, s2l(vec3(.36, .3, .2))*.55, sEdge*.75);
    float grassy = 1. - smoothstep(.3, .7, K.b);
    c *= 1. + (blade - .5)*.28*near*grassy*(1. - .7*K.g) + (n3 - .5)*.08;
    c *= 1. - .3*uWet; diffuseColor.rgb = c;`)
  .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
    roughnessFactor = mix(.92, .8, smoothstep(.3,.8,K.g)); roughnessFactor = mix(roughnessFactor, 1., smoothstep(.35,.7,K.b)); roughnessFactor = mix(roughnessFactor, .9, uWet*.6);`)
  .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
    { float b1 = h2(floor(vWp.xz*vec2(55., 61.))), b2 = h2(floor(vWp.xz*vec2(61., 53.)) + 3.);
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
  const st = QL >= 2 ? 1 : 2, nx = Math.floor((H.nx - 1)/st) + 1, nz = Math.floor((H.nz - 1)/st) + 1, pos = new Float32Array(nx*nz*3), idx = [];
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
const BLOB = blobGeo(3, 1), BLOB_FAR = blobGeo(5, 0), PINE = (() => { const gs = []; for (let i=0;i<4;i++){ const c = new THREE.ConeGeometry(1 - i*.2, 1.3, 9, 1, true); c.translate(0, i*.85, 0); gs.push(c); } return THREE.BufferGeometryUtils.mergeGeometries(gs); })();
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
    a.setMatrixAt(t.i, near ? t.near : ZERO4); b.setMatrixAt(t.i, near || gone ? ZERO4 : t.far); if (!t.p && L.inner) L.inner.setMatrixAt(t.i, gone ? ZERO4 : t.inM); }
  if (L.inner) L.inner.instanceMatrix.needsUpdate = true;
  for (const im of [L.blobs, L.pines, L.farB, L.farP]){ im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); } }
function buildTrees(H){
  for (const m of treeMeshes){ holeObjs.remove(m); m.dispose(); } treeMeshes = [];
  const FL = H.trees.filter(t => t.kind === 2), T = H.trees.filter(t => t.kind !== 2), nB = T.filter(t => !t.kind).length, nP = T.length - nB;
  const trunks = new THREE.InstancedMesh(LIMBS, barkMat, nB), ptrunks = new THREE.InstancedMesh(TRUNK, barkMat, nP), blobs = new THREE.InstancedMesh(CROWN, canopyMat, nB), inner = new THREE.InstancedMesh(BLOB, leafMat, nB), pines = new THREE.InstancedMesh(PINE2, pineMat, nP);
  /* far versions: plain shaded shapes; setTreeLOD swaps each tree between the two */
  const farB = new THREE.InstancedMesh(BLOB, leafMat, nB), farP = new THREE.InstancedMesh(PINE, leafMat, nP);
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
      c.setHSL(.2 + t.c*.08, .38 + t.c*.2, .24 + t.c*.09); blobs.setColorAt(ib, c); c.setHSL(.2 + t.c*.09, .5 + t.c*.25, .09 + t.c*.06); farB.setColorAt(ib, c);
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
  const cx = H.x0 + H.nx/2, cz = H.z0 + H.nz/2, rad = Math.hypot(H.nx, H.nz)/2 + 40, nF = 900, far = new THREE.InstancedMesh(BLOB_FAR, leafMat, nF);
  const oc = H.water.find(w => w.ocean); for (let i=0;i<nF;i++){ const a = i/nF*Math.PI*2 + r()*.01, rr = rad + r()*160, s = 6 + r()*7; if ((oc && H.ell(oc, cx + Math.cos(a)*rr, cz + Math.sin(a)*rr) < 1.05) || (H.theme && H.theme.trees < .1 && r() < .93)){ m.makeScale(0, 0, 0); far.setMatrixAt(i, m); continue; } m.compose(new THREE.Vector3(cx + Math.cos(a)*rr, H.height(cx, cz) - 4 + s*.6 + r()*6, cz + Math.sin(a)*rr), q.identity(), new THREE.Vector3(s, s*1.2, s)); far.setMatrixAt(i, m); c.setHSL(.22 + r()*.08, .26, .08 + r()*.04); far.setColorAt(i, c); }
  far.instanceMatrix.needsUpdate = true; far.instanceColor.needsUpdate = true; far.computeBoundingSphere(); holeObjs.add(far); treeMeshes.push(far);
  farGround.position.set(cx, oc ? oc.lvl - 2 : H.height(cx, cz) - 3.5, cz); farGround.material.color.set(H.theme && H.theme.scrub ? '#8a7656' : H.theme && H.theme.potsAll ? '#7d7748' : '#3a5a26');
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
    if (QL >= 1){ wm = new THREE.Water(geo, {textureWidth:QL >= 2 ? 320 : 192, textureHeight:QL >= 2 ? 320 : 192, waterNormals:WN, sunDirection:SUN.clone(), sunColor:0xfff0d8, waterColor:0x1d3a3a, distortionScale:1.2, fog:true}); wm.material.uniforms.size.value = 3.5; }
    else wm = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({color:'#20403f', roughness:.08, metalness:.1, transparent:true, opacity:.9}));
    wm.rotation.x = -Math.PI/2; wm.position.set(p.x, p.lvl, p.z); holeObjs.add(wm); waters.push(wm);
    if (wm.isWater){ const ob = wm.onBeforeRender; wm.userData.k = waters.length; wm.onBeforeRender = function(r, s, c){ if (RF.in || !wm.userData.allow) return; RF.in = true; reflHide(true); try { ob.call(this, r, s, c); } catch(e){ wm.userData.bad = (wm.userData.bad || 0) + 1; if (wm.userData.bad > 3) wm.userData.allow = false; } finally { reflHide(false); RF.in = false; } }; } }
}
/* Each pond's reflection means drawing the course a second time, which was the big cost on tee shots and drives.
   So: only the nearest pond on screen refreshes every frame (others take turns), a pond's reflection never
   draws other ponds' reflections, and small or busy things (grass blades, the crowd, the players) are left out
   of the reflection, where you could never pick them out anyway. */
const RF = {f:0, in:false}, rfFr = new THREE.Frustum(), rfM = new THREE.Matrix4();
function reflHide(h){ const v = !h; if (terrain && terrLo){ terrain.visible = v; terrLo.visible = h; } const TL = treeLOD; if (TL){ TL.blobs.visible = v; TL.pines.visible = v; } const L = [blades, golfer.root, caddieA.root, bag, ballM, teeM, tracer]; if (h) RF.keep = L.map(o => o && o.visible);
  L.forEach((o, i) => { if (o) o.visible = h ? false : RF.keep[i]; }); for (const g of galleryObjs) g.visible = v; for (const k in clubGs){ if (h){ clubGs[k].userData.v = clubGs[k].visible; clubGs[k].visible = false; } else clubGs[k].visible = clubGs[k].userData.v; } }
function reflTick(){ RF.f++; sceneryTick(); if (!RF.in && terrain && terrLo && (!terrain.visible || terrLo.visible)){ terrain.visible = true; terrLo.visible = false; if (blades) blades.visible = true; } if (!waters.length || !waters[0].isWater) return; cam.updateMatrixWorld(); rfFr.setFromProjectionMatrix(rfM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  let best = null, bd = 1e9; for (const w of waters){ const vis = w.visible && rfFr.intersectsObject(w); w.userData.vis = vis; if (vis){ const d = cam.position.distanceTo(w.position); if (d < bd){ bd = d; best = w; } } }
  for (const w of waters) w.userData.allow = w.userData.vis && !(w.userData.bad > 3) && (w === best || (RF.f + w.userData.k) % 4 === 0); }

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
  const cup = new THREE.Mesh(new THREE.CircleGeometry(CUP, 24), new THREE.MeshBasicMaterial({color:'#0b0b0b'})); cup.rotation.x = -Math.PI/2; cup.position.y = .004; pinG.add(cup);
  const lip = new THREE.Mesh(new THREE.RingGeometry(CUP, CUP + .008, 24), new THREE.MeshStandardMaterial({color:'#e8e8e8', roughness:.4})); lip.rotation.x = -Math.PI/2; lip.position.y = .005; pinG.add(lip);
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
  const pts = []; for (const p of path){ if (p[3] > upto) break; pts.push(p); } const stride = Math.max(1, Math.ceil(pts.length/TRN));
  const use = []; for (let i=0;i<pts.length;i+=stride) use.push(pts[i]); if (pts.length) use.push(pts[pts.length-1]);
  for (let i=0;i<use.length && n < TRN;i++){ const p = use[i], q = use[Math.min(use.length-1, i+1)], q0 = use[Math.max(0, i-1)];
    d.set(q[0]-q0[0], q[1]-q0[1], q[2]-q0[2]); v.set(p[0]-cp.x, p[1]-cp.y, p[2]-cp.z); const w = v.length()*.0024 + .02; s.crossVectors(d, v); const sl = s.length(), al = sl/Math.max(1e-6, d.length()*v.length()); s.multiplyScalar(sl > 1e-9 ? w/sl : 0);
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
    blk = new THREE.MeshStandardMaterial({color:'#15171b', roughness:.65}), gold = new THREE.MeshStandardMaterial({color:'#e8c547', roughness:.5}),
    chrome = new THREE.MeshStandardMaterial({color:'#e4e7ea', metalness:.7, roughness:.3}), faceM = new THREE.MeshStandardMaterial({color:'#b9bdc2', metalness:.6, roughness:.45}), knitM = (c) => new THREE.MeshStandardMaterial({color:c, roughness:.95});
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
function resize(){ W = innerWidth; Hh = innerHeight; const dpr = Math.min(devicePixelRatio || 1, QL >= 2 ? (COARSE ? 2 : 3) : QL === 1 ? 1.5 : 1), budget = QL >= 2 ? (COARSE ? 4.2e6 : 9e6) : QL === 1 ? 2.2e6 : 1.1e6, pr = Math.min(dpr, Math.sqrt(budget/(W*Hh)));
  R.setPixelRatio(pr); R.setSize(W, Hh, false); composer.setPixelRatio(pr); composer.setSize(W, Hh); if (sharpP){ sharpP.uniforms.uPx.value.set(1/(W*pr), 1/(Hh*pr)); sharpP.enabled = QL >= 1; } cam.aspect = W/Hh; cam.fov = W < Hh ? 62 : 46; cam.updateProjectionMatrix();
  const cv = $('cv'); cv.width = W*pr; cv.height = Hh*pr; lastPR = pr; }
addEventListener('resize', resize);
function setQuality(q){ QL = clamp(q, 0, 2); const e = QL >= 2 ? 40 : 55; shc.left = shc.bottom = -e; shc.right = shc.top = e; shc.updateProjectionMatrix(); { const ms = QL >= 2 ? (COARSE ? 2048 : 4096) : QL === 1 ? (COARSE ? 1536 : 2048) : 1024; sun.shadow.mapSize.set(ms, ms); } if (sun.shadow.map){ sun.shadow.map.dispose(); sun.shadow.map = null; } resize(); }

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
  for (const k of fanClumps){ const near = Math.hypot(cam.position.x - k.x, cam.position.z - k.z) - k.rad < 45; k.hi.visible = near; k.lo.visible = !near; } }

/* ======================= weather =======================
   Each round gets its own sky: clear, overcast, evening light, or rain. */
const WX0 = {sun:SUN.clone(), sunC:sun.color.clone(), sunI:sun.intensity, fog:FOGC.clone(), fogD:scene.fog.density, exp:R.toneMappingExposure, envI:scene.environmentIntensity,
  tu:su.turbidity.value, ra:su.rayleigh.value, mc:su.mieCoefficient.value, cc:su.cloudCoverage.value, cd:su.cloudDensity.value};
const hemiL = scene.children.find(o => o.isHemisphereLight), WX0h = hemiL ? hemiL.intensity : 0;
const WXS = {
  clear:{n:'Clear'},
  overcast:{n:'Overcast', grey:.7, greyK:.9, sunI:1.1, hemi:.5, envI:.7, exp:.8, fog:'#9aa4aa', fogD:.0007, tu:10, ra:1.6, mc:.01, cc:.8, cd:.7},
  evening:{n:'Evening', sun:[.72, .14, -.68], sunC:'#ffb27a', sunI:3.6, hemi:.45, envI:.65, exp:1.08, fog:'#c7a993', fogD:.0006, tu:4.5, ra:2.6, mc:.004, cc:.35, cd:.45},
  golden:{n:'Golden hour', sun:[.82, .085, -.57], sunC:'#ffc488', sunI:4.4, hemi:.42, envI:.6, exp:1.12, fog:'#e3b98e', fogD:.00055, tu:3.5, ra:2.2, mc:.0045, cc:.25, cd:.4},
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
const RAIN_VOL = .38;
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
  if (on && !rainG){ const s = a.createBufferSource(); s.buffer = rainSnd.buf || (rainSnd.buf = rainBuf(a)); s.loop = true;
    const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4200; lp.Q.value = .5;
    const lo = a.createBiquadFilter(); lo.type = 'highpass'; lo.frequency.value = 90;
    const g = a.createGain(); g.gain.value = 0; s.connect(lo); lo.connect(lp); lp.connect(g); g.connect(a.destination); s.start();
    g.gain.setTargetAtTime(muted ? 0 : RAIN_VOL, a.currentTime, .8); rainG = {g, s}; }
  else if (!on && rainG){ const r = rainG; rainG = null; r.g.gain.setTargetAtTime(0, a.currentTime, .5); setTimeout(() => { try { r.s.stop(); } catch(e){} }, 3000); } }

/* ======================= scenery =======================
   Course dressing that only looks, never plays: red rock and saguaro cactus in the desert, sea stacks, cliff rock
   and surf foam by the ocean. All instanced and low-poly, so it costs a handful of draw calls. */
function rockGeo(seg, h, wob, seed){ const g = new THREE.CylinderGeometry(.82, 1, 1, seg, 6, false), P = g.attributes.position, N = mkNoise(seed), v = new THREE.Vector3();
  for (let i=0;i<P.count;i++){ v.fromBufferAttribute(P, i); const a = Math.atan2(v.z, v.x), y = v.y + .5, r = Math.hypot(v.x, v.z);
    if (r > .01){ const k = 1 + wob*(N(Math.cos(a)*2 + 3, y*3, 2) - .5) + .08*Math.sin(y*22 + a*3); v.x *= k; v.z *= k; }
    if (v.y > .49) v.y += (N(v.x*3, v.z*3, 2) - .5)*.08; v.y += .5; P.setXYZ(i, v.x, v.y*h, v.z); }
  g.computeVertexNormals(); return g.toNonIndexed(); }
function boulderGeo(seed){ const g = new THREE.IcosahedronGeometry(1, 1), P = g.attributes.position, N = mkNoise(seed), v = new THREE.Vector3();
  for (let i=0;i<P.count;i++){ v.fromBufferAttribute(P, i); const k = .75 + .5*N(v.x*1.7 + 5, v.y*1.7, 2); v.multiplyScalar(k); v.y *= .7; P.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return g; }
function mergeG(list){ const out = list.map(([g, m]) => { const n = (g.index ? g.toNonIndexed() : g.clone()); n.applyMatrix4(m); n.deleteAttribute('uv'); return n; });
  let n = 0; for (const g of out) n += g.attributes.position.count; const p = new Float32Array(n*3), q = new Float32Array(n*3); let o = 0;
  for (const g of out){ p.set(g.attributes.position.array, o*3); q.set(g.attributes.normal.array, o*3); o += g.attributes.position.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(q, 3)); return g; }
function cactusGeo(){ const M = new THREE.Matrix4(), T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
  const trunk = new THREE.CapsuleGeometry(.32, 6, 3, 10), arm = new THREE.CapsuleGeometry(.22, 2.2, 3, 8), elb = new THREE.CapsuleGeometry(.22, .9, 3, 8);
  return mergeG([[trunk, T(0, 3.3, 0)], [elb, T(.6, 3.0, 0).multiply(M.makeRotationZ(Math.PI/2))], [arm, T(1.05, 4.1, 0)], [elb, T(-.55, 3.9, 0).multiply(new THREE.Matrix4().makeRotationZ(Math.PI/2))], [arm, T(-.95, 4.8, 0).multiply(new THREE.Matrix4().makeScale(1, .7, 1))]]); }
const MESA = rockGeo(11, 1, .28, 41), BUTTE = rockGeo(8, 1, .4, 77), BOULD = boulderGeo(13), CACT = cactusGeo();
const rockMat = new THREE.MeshStandardMaterial({color:'#ffffff', roughness:.95, metalness:0, flatShading:true});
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
    inst(MESA, rockMat, far.filter(o => o.b)); inst(BUTTE, rockMat, far.filter(o => !o.b));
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
      else if (e > .955 && e < .99 && fm.length < 160){ const s = 2.5 + r()*4; fm.push({x, y:oc.lvl + .06, z, tx:-Math.PI/2, tz:r()*6, sx:s*1.6, sy:s, sz:1}); } }
    inst(BOULD, rockMat, cl, true); FOAM = inst(new THREE.CircleGeometry(1, 10), foamMat, fm);
    if (FOAM){ FOAM.receiveShadow = false; } }
}
let FOAM = null;
/* surf: foam patches breathe in and out with the swell */
function sceneryTick(){ if (!FOAM) return; const t = performance.now()/1000; foamMat.opacity = .14 + .1*Math.sin(t*.9)*Math.sin(t*.37 + 1); }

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
  const top = topPose(p, putt);
  if (ph === 'addr') return {...ADDR};
  if (ph === 'back') return {arm:top.arm*smooth(0, 1, x), torso:top.torso*smooth(0, .95, x), hips:top.hips*smooth(.15, 1, x), hinge:top.hinge*smooth(.18, .9, x), sway:top.sway*x, fin:0};
  if (ph === 'down'){ const imp = impPose(putt), e = Math.pow(x, 1.35); return {hips:lerp(top.hips, imp.hips, smooth(0, .62, x)), torso:lerp(top.torso, imp.torso, smooth(.08, .92, x)), arm:lerp(top.arm, imp.arm, smooth(.12, 1, e)), hinge:top.hinge*(1 - smooth(.55, 1, x)), sway:lerp(top.sway, imp.sway, smooth(0, .5, x)), fin:0}; }
  const imp = impPose(putt), fin = finPose(p, putt, kind);
  return {arm:lerp(imp.arm, fin.arm, smooth(0, .75, x)), hinge:lerp(0, fin.hinge, smooth(.04, .55, x)), hips:lerp(imp.hips, fin.hips, smooth(0, .7, x)), torso:lerp(imp.torso, fin.torso, smooth(0, .85, x)), sway:lerp(imp.sway, fin.sway, smooth(0, .8, x)), fin:fin.fin*smooth(.15, 1, x)};
}
function golferPose(st){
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
function placeGolfer(B, T, club, putt){
  for (const k in clubGs) clubGs[k].visible = false; clubGs[club.k].visible = true;
  GS.B = B; GS.T = T; GS.club = club; GS.putt = putt; GS.qRel = null; GS.DcL = null; GS.root = [B[0] + T[1]*.6, H.height(B[0], B[2]), B[2] - T[0]*.6];
  for (let i=0;i<6;i++){ const h2 = golferPose(0, 0); GS.root[0] += B[0] - h2.x; GS.root[2] += B[2] - h2.z; GS.root[1] = H.height(GS.root[0], GS.root[2]); }
  golferPose(0, 0);
}
/* ======================= audio ======================= */
let AC = null, muted = store.get('mute', false), amb = null;
function ac(){ if (!AC){ try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch(e){} } if (AC && AC.state === 'suspended') AC.resume(); return AC; }
function noise(dur, f0, q, vol, type = 'bandpass'){ const a = ac(); if (!a || muted) return; const n = Math.floor(a.sampleRate*dur), b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0); for (let i=0;i<n;i++) d[i] = (Math.random()*2 - 1)*Math.pow(1 - i/n, 3);
  const s = a.createBufferSource(); s.buffer = b; const f = a.createBiquadFilter(); f.type = type; f.frequency.value = f0; f.Q.value = q; const g = a.createGain(); g.gain.value = vol; s.connect(f); f.connect(g); g.connect(a.destination); s.start(); }
function tone(f, dur, vol, type = 'sine', f2){ const a = ac(); if (!a || muted) return; const o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.value = f; if (f2) o.frequency.exponentialRampToValueAtTime(f2, a.currentTime + dur); g.gain.setValueAtTime(vol, a.currentTime); g.gain.exponentialRampToValueAtTime(.0001, a.currentTime + dur); o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + dur); }
const SND = {hit(c){ if (c.putter){ tone(1800, .05, .15, 'triangle'); noise(.03, 3000, 2, .3); } else { noise(.07, c.wood ? 1400 : 2600, 1.2, .9); tone(c.wood ? 520 : 900, .06, .2, 'triangle'); } },
  land(){ noise(.08, 500, .8, .25); }, cup(){ [0, 90, 170].forEach((d, i) => setTimeout(() => tone(2200 - i*300, .07, .2, 'triangle'), d)); }, splash(){ noise(.6, 900, .5, .6, 'lowpass'); }, tree(){ noise(.35, 2600, .6, .35); },
  clap(){ for (let i=0;i<40;i++) setTimeout(() => noise(.03, 1800 + Math.random()*1500, 1, .12), Math.random()*1400); }};
function startAmb(){ const a = ac(); if (a && rainSnd.want){ rainSnd.want = false; rainSnd(true); } if (!a || amb) return; const n = a.sampleRate*4, b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0); let l = 0; for (let i=0;i<n;i++){ l = l*.995 + (Math.random()*2 - 1)*.02; d[i] = l; }
  const s = a.createBufferSource(); s.buffer = b; s.loop = true; const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600; const g = a.createGain(); g.gain.value = muted ? 0 : .5; s.connect(f); f.connect(g); g.connect(a.destination); s.start(); amb = g;
  setInterval(() => { if (!muted && Math.random() < .5){ const f0 = 2500 + Math.random()*2500; for (let i=0;i<2 + Math.floor(Math.random()*3);i++) setTimeout(() => tone(f0, .09, .025, 'sine', f0*1.3), i*130); } }, 3200); }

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
  H = C ? makeHole(hashS(ROUND.course + '#' + hi), ROUND.pars[i], hi + 1, ROUND.lenMul || 1, C.holes[hi], C.th) : makeHole(ROUND.seed + i*7919, ROUND.pars[i], i + 1, ROUND.lenMul || 1); H.wind = holeWind(rngF(ROUND.seed + i*31)); buildTerrain(H); planGallery(H, QL); buildTrees(H); buildWater(H); buildGallery(H);
  pinG.position.set(H.pin[0], H.height(H.pin[0], H.pin[1]), H.pin[1]); flagTex.draw(ROUND && ROUND.hole != null ? ROUND.hole + 1 : 1); }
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
  const hc = $('holecard'); hc.innerHTML = `${ROUND.course ? `<small>${COURSES[ROUND.course].n}</small>` : ''}<div>HOLE ${H.num}</div><small>Par ${H.par} · ${H.yards} yds · ${ROUND.wx && ROUND.wx !== 'clear' ? WXS[ROUND.wx].n + ' · ' : ''}${windTxt(H.wind).short}</small>`; hc.classList.remove('hide'); $('skip').classList.remove('hide');
  if (ROUND.career && ROUND.hole > 0) lbShow(5500);
  ballM.visible = false; golfer.root.visible = false; caddieA.root.visible = false; for (const k in clubGs) clubGs[k].visible = false; bag.visible = false; tracer.visible = false; aimVis(false); setTimeout(() => { if (mode === 'intro' || mode === 'aim') TALK.hole(); }, 600); }
function endIntro(){ $('lb').classList.add('hide'); $('holecard').classList.add('hide'); $('skip').classList.add('hide'); prepareShot(); }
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
    return; }
  const tl = sh.sim.landed ? sh.sim.landed[3] : sh.sim.T, cut = carry > 55 ? tl*.62 : 1e9;
  if (t < cut){ const u = smooth(.5, 2.6, t), gy = H.height(p[0], p[2]), rxF = -sh.T[1], rzF = sh.T[0], ch = V3(p[0] - sh.T[0]*16 + rxF*2.5, Math.max(gy + 3, lerp(gy + 3, p[1] + 2.5, .4)), p[2] - sh.T[1]*16 + rzF*2.5);
    /* keep the landing area in frame: look between the ball and where it is coming down, so the shot reads against the fairway, not empty sky */
    const ly = H.height(L[0], L[1]), w = .7 - .25*smooth(.8, 2.2, t);
    camT.p.copy(sh.cam0).lerp(ch, u*.85); camT.l.set(lerp(p[0], L[0], w), lerp(p[1], ly, w), lerp(p[2], L[1], w));
    { const dx = camT.l.x - camT.p.x, dz = camT.l.z - camT.p.z, hz = Math.hypot(dx, dz), mx = camT.p.y - hz*Math.tan(.07); if (camT.l.y > mx) camT.l.y = mx; } return; }
  const e = sh.lcam || (sh.lcam = (() => { const T = sh.T, rx = -T[1], rz = T[0]; let best = null, bs = -1;
    for (const side of [1, -1]) for (const fwd of [22, 12]){ const x = L[0] + T[0]*fwd + rx*16*side, z = L[1] + T[1]*fwd + rz*16*side; let near = 1e9;
      for (const tr of H.trees){ const d = Math.hypot(tr.x - x, tr.z - z); if (d < near) near = d; } if (near > bs){ bs = near; best = [x, z]; } }
    return V3(best[0], H.height(best[0], best[1]) + 5.5, best[1]); })());
  /* landing camera: frame the landing spot and let the ball drop into the picture, instead of staring up into the sky */
  { const ly = H.height(L[0], L[1]), up = Math.max(0, p[1] - ly), w = clamp((up - 4)/30, 0, .75); camT.p.copy(e); camT.l.set(lerp(p[0], L[0], w), lerp(p[1], ly + 1, w), lerp(p[2], L[1], w)); }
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
  return {c:club.k === 'Dr' ? .93 : 1, sp:1, sd:club.k === 'Dr' ? 1.3 : 1, la:0};
}
function stockCarry(club, sw){ return club.c*sw.p; }
const curSpec = () => shotSpec(S.swing, S.height);
function prepareShot(){ REACT = null;
  setTreeLOD([[S.ball[0], S.ball[2], 70], [H.pin[0], H.pin[1], 45]]);
  setTimeout(saveRound, 0); mode = 'aim'; camMode = 'caddie'; look.yaw = look.pitch = 0;
  const B = S.ball, dPin = Math.hypot(H.pin[0] - B[0], H.pin[1] - B[2]);
  S.lie = S.tee ? 5 : H.lie(B[0], B[2]);
  S.putt = S.lie === 2 || (S.lie === 6 && dPin < 22) || (S.lie === 1 && dPin < 9 && H.gq(B[0], B[2]) < 1.6);
  S.cups = 0; S.pace = PACES[1];
  if (S.putt){ S.club = CLUBS[CLUBS.length-1]; S.aim = null; }
  else {
    const lf = lieFactor(S.lie, CLUBS[6], dPin);
    let best = null; for (const c of CLUBS) if (!c.putter && (S.lie !== 5 || true)){ if (S.lie !== 5 && c.k === 'Dr') continue; const cr = c.c/YD*lf.c; if (!best || Math.abs(cr - dPin) < Math.abs(best.c/YD*lf.c - dPin)) best = c; }
    S.swing = SWINGS[0]; S.shape = SHAPES[0]; S.height = HEIGHTS[1]; S.windAim = diff === 'easy'; { const rr = Math.random, gs = () => (rr() + rr() + rr() - 1.5)*1.15, k = diff === 'easy' ? 1 : 1.8; S.cadErr = {w:1 + gs()*.12*k, d:gs()*.012*k}; }
    if (dPin*YD < 60){ best = CLUBS.find(c => c.k === 'LW'); S.swing = dPin*YD < 25 ? SWINGS.find(s => s.k === 'chip') : SWINGS.find(s => s.k === 'half'); }
    if (S.lie === 3 && dPin*YD < 45){ best = CLUBS.find(c => c.k === 'SW'); S.swing = SWINGS.find(s => s.k === 'splash'); }
    if (best.c/YD*lf.c < dPin - 25 && H.par > 3 && S.tee) best = CLUBS[0];
    S.club = best;
    const carry = best.c*S.swing.p/YD*lf.c;
    if (carry < dPin - 15){ let p = null, bd = 1e9; for (let s=0; s<=H.L - 25; s+=1.5){ const q = H.atS(s, 0), dd = Math.abs(Math.hypot(q[0] - B[0], q[1] - B[2]) - carry), toPin = Math.hypot(q[0] - H.pin[0], q[1] - H.pin[1]); if (toPin < dPin && dd < bd){ bd = dd; p = q; } }
      S.aim = p && bd < 25 ? [p[0], p[1]] : [B[0] + (H.pin[0] - B[0])*carry/dPin, B[2] + (H.pin[1] - B[2])*carry/dPin]; }
    else S.aim = [H.pin[0], H.pin[1]];
  }
  const T = shotDir(); placeGolfer(B, T, S.club, S.putt);
  teeM.visible = S.lie === 5 && !S.putt && S.swing && S.swing.k !== 'chip'; teeM.position.set(B[0], H.height(B[0], B[2]), B[2]); teeM.rotation.set((Math.random() - .5)*.06, 0, (Math.random() - .5)*.06); golfer.root.visible = true; bag.visible = !S.putt; caddieA.root.visible = !S.putt; ballM.visible = true; ballM.position.set(B[0], B[1], B[2]); tracer.visible = false;
  buildBlades(H, B[0], B[2]);
  hud(); const go = () => { if (diff !== 'pro' && !S.putt && S.swing.k === 'full') cadApply(); showCard(); aimVis(true); setTimeout(() => { if (mode === 'aim') TALK.setup(); }, 500); };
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
function puttSpeed(p){ const s = puttSolve(); return s.v*Math.sqrt(Math.max(0, p)*s.M/s.D); }
function targetP(){ return S.putt ? puttTargetP() : (S.markP || S.swing.p); }
function grade(M){ const ratio = M.tb/Math.max(.04, M.td), te = Math.log(ratio/3), slow = M.td > .42;
  const tempo = slow ? 'Slow' : te > .45 ? 'Quick' : te < -.45 ? 'Lazy' : Math.abs(te) < .2 ? 'Perfect' : 'Good';
  const pd = M.path*180/Math.PI, path = Math.abs(pd) < 3 ? 'Straight' : pd > 0 ? (pd > 9 ? 'Way in-to-out' : 'In-to-out') : (pd < -9 ? 'Way out-to-in' : 'Out-to-in');
  return {ratio, te, slow, tempo, pd, path}; }
let shot0 = null;
function hit(M){
  hideCard(); aimVis(false); ac(); startAmb(); M = easeSwing({...M});
  const r = rngF((ROUND.seed ^ (ROUND.hole*977 + S.strokes*131 + 7)) >>> 0), B = S.ball, T = shotDir(), c = S.club, dPin = Math.hypot(H.pin[0] - B[0], H.pin[1] - B[2]);
  const Gd = easeGrade(grade(M)), kS = (ROUND.kS || 1)*DF().kS; let v, o;
  const wv = H.wind.v, gust = 1 + gauss(r)*.12, wd = (gauss(r))*.12, cw = Math.cos(wd), sw2 = Math.sin(wd), wind = [(wv[0]*cw - wv[1]*sw2)*gust, (wv[0]*sw2 + wv[1]*cw)*gust];
  if (S.putt){
    const dec = SURF[H.lie(B[0], B[2])].dec;
    const dist = Math.hypot(H.pin[0] - B[0], H.pin[1] - B[2]), rgt = [-T[1], T[0]], off = S.cups*.108; /* + = right of the hole as the golfer looks */
    const tx = H.pin[0] + rgt[0]*off, tz = H.pin[1] + rgt[1]*off;
    let dx = tx - B[0], dz = tz - B[2]; const l = Math.hypot(dx, dz); dx /= l; dz /= l;
    const ang = gauss(r)*.0025*kS + clamp(M.path, -.3, .3)*.06 - Gd.te*.004, ca = Math.cos(ang), sa = Math.sin(ang), ddx = dx*ca - dz*sa, ddz = dx*sa + dz*ca;
    const sp = puttSpeed(clamp(M.p, 0, 1.1))*(1 + gauss(r)*.01*kS)*(Gd.slow ? .985 : 1);
    v = [ddx*sp, 0, ddz*sp]; o = {roll:true, wind:[0, 0], cl:0, spin:0, r};
  } else {
    const sw = curSpec(), shp = S.shape || SHAPES[0], lf = lieFactor(S.lie, c, dPin), base = speedFor(c, sw)/Math.pow(sw.p, .82), mis = r() < .02*kS + Math.max(0, M.p - 1)*.25 + Math.abs(Gd.te)*.03;
    const pw = M.p <= sw.p ? Math.pow(Math.max(.05, M.p), .82) : Math.pow(sw.p, .82)*(1 + (M.p/sw.p - 1)*.32), over = 1 + Math.max(0, M.p - 1)*5;
    const sp = base*pw*Math.pow(lf.c, .78)*(1 + gauss(r)*c.sd*.2*lf.sd*over*kS)*(mis ? .86 : 1)*(Gd.slow ? .95 : 1);
    const la = (c.la + (sw.la || 0) + lf.la + gauss(r)*.8*kS + (mis ? -3 : 0) + (1 - Math.min(1, M.p))*3)*Math.PI/180;
    const rpm0 = shotRpm(c, sw)*lf.sp, shA = shp.t ? shapeAim(base*Math.pow(sw.p, .82)*Math.pow(lf.c, .78), (c.la + (sw.la || 0) + lf.la)*Math.PI/180, rpm0, shp.t) : [0], yawOff = shA[0] + windYaw() + M.path*.42 - Gd.te*.025 + gauss(r)*c.sd*.15*lf.sd*over*kS + (mis ? (r() < .5 ? -1 : 1)*.04 : 0), cy = Math.cos(yawOff), sy = Math.sin(yawOff), dx = T[0]*cy - T[1]*sy, dz = T[0]*sy + T[1]*cy;
    v = [dx*Math.cos(la)*sp, Math.sin(la)*sp, dz*Math.cos(la)*sp];
    const tilt = shp.t - M.path*2.1 - Gd.te*.2 + gauss(r)*c.sd*1.6*lf.sd*over*kS + (mis ? (r() < .5 ? -.3 : .3) : 0);
    o = {wind, rpm:rpm0*(1 + gauss(r)*.06*kS)*(mis ? .7 : 1)*(1 - Math.max(0, M.p - 1)*1.5), tilt:clamp(tilt, -1.1, 1.1), r}; shot0 = {mph:Math.hypot(...v)*2.237, la:Math.atan2(v[1], Math.hypot(v[0], v[2]))*180/Math.PI, rpm:o.rpm};
  }
  const sim = simulate(H, [B[0], B[1], B[2]], v, o);
  shot = {sim, t:0, start:[...B], T, putt:S.putt, cam0:camC.p.clone(), sideSign:r() < .5 ? -1 : 1, evI:0, club:c, p:M.p, kind:S.swing.k === 'flop' ? 'full' : S.swing.k === 'bump' ? 'chip' : S.swing.k === 'punch' || S.swing.k === 'sting' ? 'knock' : S.swing.k};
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
    setTimeout(() => { if (mode !== 'address') return; autoStart(); const kS = ROUND.kS || 1; SWG.auto.target = targetP()*(1 + g()*(S.putt ? .035 : .025)*kS); SWG.auto.npc = {tb:.8*(1 + g()*.08), td:.27*(1 + g()*.12), path:g()*(S.putt ? .03 : .045)*kS}; }, 900); return; }
  $('pad').classList.remove('hide'); padLayout(); }
function leaveAddress(){ if (mode !== 'address') return; $('pad').classList.add('hide'); mode = 'aim'; showCard(); aimVis(true); }
let FULL = 220, padTop = 200;
function padLayout(){ FULL = clamp(Hh*.34, 150, 300); padTop = clamp(Hh*.3, 120, Hh - FULL - 90); const trk = $('trk'); trk.style.top = padTop + 'px'; trk.style.height = (FULL*1.2 + 30) + 'px';
  $('mkFull').style.top = (FULL + 15) + 'px'; $('mkTgt').style.top = (targetP()/PSc()*FULL + 15) + 'px'; $('mkTgt').dataset.t = S.putt ? `${S.pace.n}` : S.swing.k === 'full' ? '' : S.swing.n; $('knob').style.top = '15px'; $('padTxt').textContent = padHelp(); altLayout(); }
/* power scale of the swing track: for a short chip the whole track covers a smaller swing, so the mark sits mid-track instead of a finger-width from the top */
function PSc(){ return S && !S.putt && S.markP ? clamp(S.markP*2.2, .22, 1) : 1; }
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
  if (SWG.ph === 'back'){ SWG.p = clamp((t - a.t0)/.95, 0, 1.2); if (a.target != null && SWG.p >= a.target){ SWG.p = a.target; autoRelease(); } knob(SWG.p/PSc()*FULL); }
  else if (SWG.ph === 'down'){ SWG.x = clamp((t - a.td0)/.27, 0, 1); knob(SWG.p/PSc()*FULL*(1 - SWG.x)); if (SWG.x >= 1){ SWG.ph = 'imp'; $('pad').classList.add('hide'); const r = Math.random; hit(a.npc ? {p:SWG.p, tb:a.npc.tb, td:a.npc.td, path:a.npc.path} : {p:SWG.p, tb:a.tb, td:.27*(1 + (r() - .5)*.1), path:(r() - .5)*.04}); } } }
function finishShot(){
  const res = shot.sim.res; let msg = '', sub = '', cls = '';
  const yToPin = m => yd(m);
  if (res.type === 'holed'){ ballM.visible = false; stShot(2, !!shot.putt, S.prevLie === 5); if (replayWorthy(res)) setTimeout(replayStart, 2300); return holeOut(); }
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
      if (k) crowdReact('groan', dp2 < .9 ? 1 : .5); }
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
function holeOut(pick){ mode = 'holed'; const d = S.strokes - H.par; react(pick ? 'slump' : d <= -2 || S.strokes === 1 ? 'arms' : d === -1 ? 'pump' : d === 0 ? 'tip' : 'slump'); ROUND.scores[ROUND.hole] = S.strokes; stHole(); hud();
  if (!pick){ SND.cup(); if (d < 0 || S.strokes === 1) crowdReact('cheer', d <= -2 || S.strokes === 1 ? 1.3 : 1); else crowdReact('clap', d === 0 ? .7 : .35); }
  TALK.holed(d, S.strokes, pick); carHole(d); setTimeout(() => lbShow(5200), 1400);
  callout(pick ? 'PICKED UP' : S.strokes === 1 ? 'HOLE IN ONE!' : SCN(d), pick ? 'Max score: ' + S.strokes : (d < 0 ? 'Great read.' : d === 0 ? 'Solid.' : 'Shake it off.') + ` ${S.strokes} on the par ${H.par}.`, d < 0 ? 'good' : d === 0 ? 'gold' : 'bad');
  later(() => { if (ROUND.hole + 1 < ROUND.pars.length) startHole(ROUND.hole + 1); else endRound(); }, 3000); }
function toPar(){ let t = 0, n = 0; ROUND.scores.forEach((s, i) => { if (s != null){ t += s - ROUND.pars[i]; n++; } }); return {t, n}; }
const parTxt = t => t === 0 ? 'E' : t > 0 ? '+' + t : String(t);
function endRound(){ clearSaved(); stRecord(); if (ROUND.career) return carFinish(); mode = 'over'; camMode = 'menu'; const {t} = toPar(), tot = ROUND.scores.reduce((a, b) => a + b, 0), par = ROUND.pars.reduce((a, b) => a + b, 0);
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
function hud(){ if (!H) return; $('hHole').textContent = `Hole ${H.num}`; $('hPar').textContent = `Par ${H.par} · ${H.yards} yds`; const {t, n} = toPar(); $('hTot').textContent = parTxt(t); $('hThru').textContent = `Thru ${n}` + (ROUND?.career && n ? ' · ' + posTxt(carLive()) : '');
  $('hShot').textContent = mode === 'holed' ? 'Holed' : `Shot ${S ? S.strokes + (mode === 'flight' ? 0 : 1) : 1}`; $('hLie').textContent = S ? LIE[S.tee ? 5 : H.lie(S.ball[0], S.ball[2])] : ''; }
function windTxt(w, T){ const mph = Math.round(w.mph); if (mph < 2) return {short:'Calm', rel:'Calm'}; if (!T) return {short:`Wind ${mph} mph`};
  const wx = Math.sin(w.dir), wz = Math.cos(w.dir), along = wx*T[0] + wz*T[1], cross = wx*(-T[1]) + wz*T[0]; /* + cross = pushing to the golfer's right */
  const a = Math.abs(along) > .38 ? (along > 0 ? 'Helping' : 'Into') : '', c = Math.abs(cross) > .38 ? (cross > 0 ? 'left to right' : 'right to left') : '';
  return {short:`${mph} mph`, rel:[a, c].filter(Boolean).join(', ') || 'Swirling', ang:Math.atan2(cross, along)}; }
function arrowSvg(ang){ return `<svg class="wind" viewBox="-10 -10 20 20" style="transform:rotate(${ang*180/Math.PI}deg)"><path d="M0 -8 L6 4 L0 1 L-6 4Z" fill="#ffe27a"/></svg>`; }
function showCard(){ $('card').classList.remove('hide'); $('shotUI').classList.toggle('hide', S.putt); $('puttUI').classList.toggle('hide', !S.putt); $('bBook').classList.toggle('hide', S.putt); $('bRF').classList.toggle('hide', S.putt); $('bGo').textContent = role === 'caddie' ? (S.putt ? 'Hand him the putter' : 'Hand him the club') : (S.putt ? 'Over the putt' : 'Address the ball');
  if (!S.putt){ const lf = lieFactor(S.lie, CLUBS[6], 1e9), allow = c => !c.putter && !(c.k === 'Dr' && S.lie !== 5) || (c.putter && (S.lie === 1 || S.lie === 6) && Math.hypot(H.pin[0] - S.ball[0], H.pin[1] - S.ball[2]) < 30);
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
    $('aimTxt').textContent = cupTxt(S.cups);
    /* the caddie's read, except on Pro */
    const rd = diff === 'pro' ? null : puttReadBest(); $('aimRead').textContent = rd === null ? '' : rd === S.cups ? 'Aimed on the caddie read ✓' : `Caddie read: ${cupTxt(rd).toLowerCase()} · tap to aim`; $('aimRead').dataset.c = rd ?? '';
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
$('aimRead').onclick = () => { const c = parseFloat($('aimRead').dataset.c); if (!isNaN(c)){ S.cups = c; updateCard(); } };
$('paces').addEventListener('click', () => setTimeout(updateCard, 0));
$('aL').onclick = () => { S.cups = Math.max(-40, S.cups - .5); updateCard(); }; $('aR').onclick = () => { S.cups = Math.min(40, S.cups + .5); updateCard(); };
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
addEventListener('keydown', e => { if (e.repeat) return; if (mode === 'aim' && e.key === 'Enter'){ e.preventDefault(); enterAddress(); } else if (mode === 'address' && e.key === ' '){ e.preventDefault(); autoStart(); } else if (mode === 'address' && e.key === 'Escape') leaveAddress(); if (e.key === 'b' && mode === 'aim') openBook(); });
addEventListener('keyup', e => { if (e.key === ' ' && mode === 'address'){ e.preventDefault(); autoRelease(); } });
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
  if (mode === 'flight' && shot && !shot.putt){ const b = ballM.position, q = proj(b.x, b.y, b.z); if (q && q[0] > -20 && q[0] < W + 20 && q[1] > -20 && q[1] < Hh + 20){ const t = performance.now()/1000, rr = 11 + Math.sin(t*8)*1.5;
    ov.lineWidth = 4; ov.strokeStyle = 'rgba(0,0,0,.35)'; ov.beginPath(); ov.arc(q[0], q[1], rr, 0, 7); ov.stroke(); ov.lineWidth = 2; ov.strokeStyle = 'rgba(255,255,255,.95)'; ov.beginPath(); ov.arc(q[0], q[1], rr, 0, 7); ov.stroke(); } }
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
"w_welcome":["Welcome to the Caddie Invitational. A gorgeous day for it, and a big gallery out here.","Good afternoon, everyone, and welcome. The galleries are packed today."],
"w_wel_t0":["Welcome to another week on the mini-tour. Small purse, big dreams out here.","Another stop on the mini-tour. Every dollar counts at this level."],
"w_wel_t1":["Welcome to qualifying school. Careers are on the line today."],
"w_wel_t2":["Welcome to the Challenger Tour. The best players here are one step from the big time."],
"w_wel_t3":["Welcome to the Premier Tour. The best players in the world are here this week."],
"w_wel_major":["Welcome to The Championship. This is the one they all want to win."],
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
"w_r_water":["Oh, that is wet.","Oh no. That finds the water."],
"w_r_ob":["That is gone. Out of bounds."],
"w_r_trees":["Clips the trees!","Into the trees, and knocked down."],
"w_r_close":["What a shot! Inside {f} feet!","Oh, that is beautiful. {f} feet."],
"w_r_green":["On the green, {f} feet away."],
"w_r_fw":["Right down the middle.","Found the short grass.","That is in the fairway."],
"w_r_leaves":["Leaves {y} in."],
"w_r_sand":["Into the sand.","That finds the bunker."],
"w_r_rough":["Into the rough.","Just off the fairway, in the rough."],
"w_r_deep":["Way off line, into the deep stuff."],
"w_r_fringe":["Just on the fringe, {f} feet from the hole."],
"w_r_short":["Never gave it a chance.","Left it short."],
"w_r_long":["Rolls it by. {f} feet coming back."],
"w_r_lip":["Burns the edge!","Lips out!"],
"w_r_missl":["Slides by on the left side."],
"w_r_missr":["Slides by on the right side."],
"w_h_ace":["In the hole! A hole in one!"],
"w_h_eagle":["It drops! Eagle!"],
"w_h_birdie":["Drains it for birdie!","In it goes. Birdie!"],
"w_h_par":["That is par.","Rolls it in for par."],
"w_h_bogey":["Bogey there."],
"w_h_double":["That is a double."],
"w_h_worse":["A big number there."],
"w_h_pick":["He picks it up. On to the next."],
"w_end_under":["That will do it. He finishes at {n} under."],
"w_end_over":["That will do it. He finishes at {n} over."],
"w_end_even":["That will do it. He finishes at even par."],
"w_pos_lead":["That puts him in the lead!","He is leading the tournament!"],
"w_pos_tlead":["He is tied for the lead!"],
"w_pos":["That moves him to {o}.","He is in {o} place."],
"w_pos_t":["He is tied for {o}."],
"w_fin_win":["He wins! What a week for this team!"],
"w_fin":["He finishes {o}."],
"w_fin_t":["He finishes tied for {o}."],
"j_first_calm":["Hardly a breath of wind today."],
"j_water":["Water is very much in play here.","There is water to think about on this one."],
"j_fwbunk":["Fairway bunkers pinch the landing area."],
"j_nowind":["Not much wind to deal with here."],
"j_s_sand":["Has to be clean contact out of the sand."],
"j_s_deep":["Tough lie. Just getting it out is the priority."],
"j_s_gen":["Good number for him.","He has to commit to this one.","Middle of the green is never a bad play."],
"j_p_straight":["This one looks pretty straight.","Not much break in this one."],
"j_p_rl":["This one should break right to left.","It will want to fall to the left."],
"j_p_lr":["This one wants to move left to right.","It should feed to the right."],
"j_p_up":["And it is uphill."],
"j_p_down":["Quick. Downhill."],
"j_r_water":["Penalty stroke. He takes his drop and moves on."],
"j_r_ob":["Stroke and distance. He has to hit it again."],
"j_r_trees":["That one got away from him.","He will have to scramble from here."],
"j_r_close":["That is the shot of the day so far.","Perfect number, perfect club. The caddie earned his pay there."],
"j_r_green":["Safely on.","Two-putt territory.","He will take that."],
"j_r_sand":["Tough spot. He needs to get this one up and down."],
"j_r_rough":["He will have to be careful with the lie."],
"j_r_deep":["That is trouble."],
"j_r_short":["Never up, never in."],
"j_r_lip":["Oh, so close."],
"j_h_ace":["Unbelievable! Listen to this crowd!"],
"j_h_eagle":["What a hole that was."],
"j_h_birdie":["Great read.","He saw that line perfectly."],
"j_h_par":["Solid hole."],
"j_h_bogey":["He will want that one back."],
"j_h_worse":["A hole to forget."],
"j_end_good":["A terrific round. Great work on the bag today."],
"j_end_bad":["Plenty to build on for next time."],
"j_pos_up":["They are climbing the leaderboard.","Great stuff from the player and the caddie."],
"j_pos_down":["That costs them a few spots."]
};
/*/TL*/
const ORD = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth'];
const ordS = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
/* a line: template -> recorded pieces + caption */
function lineOf(key, vals = {}){ const vs = TL[key]; if (!vs) return null; const t = vs[Math.floor(Math.random()*vs.length)], keys = [];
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
loadVoices();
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
      convo([['w_putt_' + ['eagle', 'eagle', 'birdie', 'par', 'bogey', 'double'][clamp(d + 3, 0, 5)], {f:fti(dp)}], [Math.abs(cross) < .006 ? 'j_p_straight' : cross > 0 ? 'j_p_rl' : 'j_p_lr'], Math.abs(along) > .012 ? [along > 0 ? 'j_p_up' : 'j_p_down'] : null]); return; }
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
  {n:'Gulf Coast Mini-Tour', s:'Mini-Tour', events:5, field:40, purse:60000, sk:52, fee:400, wind:.8, len:.95, adv:3, how:'Top 3 on the money list go to Q-School.'},
  {n:'Tour Qualifying School', s:'Q-School', events:1, field:60, purse:150000, sk:62, fee:800, wind:1, len:1, adv:10, how:'One event. Top 10 earn a Challenger Tour card.'},
  {n:'Challenger Tour', s:'Challenger Tour', events:6, field:60, purse:800000, sk:67, fee:1200, wind:1, len:1, adv:5, how:'Top 5 on the money list earn a Premier Tour card.'},
  {n:'Premier Tour', s:'Premier Tour', events:8, field:70, purse:9000000, sk:76, fee:2500, wind:1.12, len:1.04, adv:0, how:'The big show. The season ends at The Championship.'},
];
const EVN = [['Bayou Classic', 'Pine Hollow Open', 'Sandhill Shootout', 'Live Oak Invitational', 'Harbor Links Pro-Am', 'Red Clay Classic', 'Magnolia Open'], ['Q-School Final Stage'],
  ['Desert Springs Classic', 'Lakeside Championship', 'Mountain View Open', 'River Bend Invitational', 'Coastal Pines Classic', 'Prairie Wind Open', 'Cedar Ridge Championship'],
  ['Golden Coast Open', 'Northern Lights Classic', 'Heritage Invitational', 'Palmetto Championship', 'Lone Star Open', 'Emerald Bay Classic', 'Highlands Invitational', 'The Championship']];
const FN = ['Danny', 'Marcus', 'Jake', 'Luis', 'Tommy', 'Ryan', 'Cole', 'Andre', 'Kenji', 'Sam', 'Wes', 'Diego', 'Nate', 'Owen', 'Rafa', 'Brett', 'Theo', 'Isaac', 'Malik', 'Grant', 'Felix', 'Hugo', 'Jonah', 'Pete', 'Ravi', 'Sean', 'Tyler', 'Viktor', 'Will', 'Zach', 'Carlos', 'Emil', 'Finn', 'Gabe', 'Ike', 'Lars', 'Mateo', 'Noah', 'Oscar', 'Quinn'];
const LN = ['Ruiz', 'Hale', 'Moreno', 'Okafor', 'Lindqvist', 'Brandt', 'Castillo', 'Whitaker', 'Nakamura', 'Doyle', 'Petrov', 'Sullivan', 'Achebe', 'Fontaine', 'Reyes', 'Holt', 'Kowalski', 'Ashford', 'Mendez', 'Park', 'Larsen', 'Duarte', 'Keane', 'Novak', 'Osei', 'Barrett', 'Thorne', 'Valdez', 'Ellison', 'Kirby', 'Sato', 'Marsh', 'Fischer', 'Ibarra', 'Quinlan', 'Rhodes', 'Strand', 'Torres', 'Underwood', 'Vance'];
const PAY = (() => { const a = [18, 10.9, 6.8, 4.8, 4, 3.6, 3.35, 3.1, 2.9, 2.7, 2.5, 2.3, 2.1, 1.9, 1.8, 1.7, 1.6, 1.5, 1.4, 1.3, 1.2, 1.12, 1.04, .96, .88, .8, .77, .74, .71, .68]; for (let i=30;i<70;i++) a.push(Math.max(.2, .66 - (i - 30)*.012)); return a; })();
const money = v => '$' + Math.round(v).toLocaleString('en-US');
let CAR = store.get('career', null);
function carSave(){ store.set('career', CAR); }
function nameGen(r){ return FN[Math.floor(r()*FN.length)] + ' ' + LN[Math.floor(r()*LN.length)]; }
function tourField(tier, season, seed){ const T = TIERS[tier], r = rngF(hashS('field' + seed + tier + season)), used = new Set(), F = [];
  while (F.length < T.field - 1){ const n = nameGen(r); if (used.has(n) || n === CAR?.player.name) continue; used.add(n); F.push({n, sk:clamp(T.sk + gauss(r)*5.5, 35, 94)}); } return F; }
function carNew(){ const seed = (Math.random()*4294967295) >>> 0, r = rngF(seed);
  CAR = {v:1, seed, season:1, tier:0, ev:0, bank:0, rep:5, wins:0, player:{name:nameGen(r), sk:54, trust:55}, list:{}, hist:[], offers:[], field:null, msg:'Your first bag: a young pro grinding on the mini-tour. Keep him out of trouble and get him paid.'};
  carSeason(); carSave(); }
function carSeason(){ CAR.ev = 0; CAR.list = {}; CAR.field = tourField(CAR.tier, CAR.season, CAR.seed); for (const f of CAR.field) CAR.list[f.n] = 0; CAR.list[CAR.player.name] = 0;
  const r = rngF(hashS('ev' + CAR.seed + CAR.season + CAR.tier)), names = [...EVN[CAR.tier]];
  if (CAR.tier === 3){ const maj = names.pop(); for (let i=names.length-1;i>0;i--){ const j = Math.floor(r()*(i + 1)); [names[i], names[j]] = [names[j], names[i]]; } names.push(maj); }
  else for (let i=names.length-1;i>0;i--){ const j = Math.floor(r()*(i + 1)); [names[i], names[j]] = [names[j], names[i]]; }
  CAR.events = names.slice(0, TIERS[CAR.tier].events); }
const carEvent = () => ({name:CAR.events[CAR.ev], major:CAR.tier === 3 && CAR.ev === TIERS[3].events - 1, purse:TIERS[CAR.tier].purse*(CAR.tier === 3 && CAR.ev === TIERS[3].events - 1 ? 2.2 : 1)});
/* the field's scores for this event, decided by the event seed and each player's skill */
function carFieldScores(holes, seed){ const r = rngF(seed ^ 0x9e3779b9), k = holes/18, diff = TIERS[CAR.tier].wind*.6 + TIERS[CAR.tier].len*2 - 2.6;
  return CAR.field.map(f => ({n:f.n, sk:f.sk, s:Math.round(((66.5 - f.sk)*.12 + diff)*k + gauss(r)*2.7*Math.sqrt(k))})); }
function carStanding(you, fs){ const all = [...fs.map(f => f.s), you].sort((a, b) => a - b), p = all.indexOf(you) + 1, n = all.filter(x => x === you).length; return {p, tied:n > 1}; }
/* live position during the round: the field's scores pro-rated to the holes played */
function carLive(){ const C = ROUND?.career; if (!C) return null; const n = ROUND.scores.filter(s => s != null).length, N = ROUND.pars.length; if (!n) return null;
  let you = 0; ROUND.scores.forEach((s, i) => { if (s != null) you += s - ROUND.pars[i]; });
  const part = C.fs.map(f => ({s:Math.round(f.s*n/N + (f.jit || 0)*(1 - n/N))})); return carStanding(you, part); }
const posTxt = st => st ? (st.tied ? 'T' : '') + st.p : '';
/* trust moves with every shot you call */
function carShot(kind){ const C = ROUND?.career; if (!C) return; const dt = {close:2, green:1, fairway:.6, fringe:.3, water:-3, ob:-3, trees:-1.5, bunker:-1, deep:-1.2, rough:-.4, lip:0, short:-.3}[kind] || 0; C.trust += dt; }
function carHole(d){ const C = ROUND?.career; if (!C) return; C.trust += d <= -2 ? 3 : d === -1 ? 1.5 : d === 0 ? .3 : d === 1 ? -.6 : -1.5;
  const st = carLive(); if (st){ const prev = C.lastPos; C.lastPos = st.p; if (!prev || st.p !== prev || Math.random() < .35) TALK.pos(st.p, st.tied, prev); } }
function carStartEvent(){ const T = TIERS[CAR.tier], E = carEvent(), seed = hashS('car' + CAR.seed + '/' + CAR.season + '/' + CAR.tier + '/' + CAR.ev), r = rngF(seed);
  const fs = carFieldScores(nHoles, seed); fs.forEach(f => f.jit = gauss(r)*1.2);
  ROUND = {daily:false, seed, pars:roundPars(r, nHoles), scores:[], hole:0, date:today(), windBase:(4 + r()*10)*T.wind, windDir:r()*Math.PI*2, good:0, lenMul:T.len*(E.major ? 1.03 : 1),
    kS:lerp(1.65, .7, CAR.player.sk/100), career:{tier:CAR.tier, major:E.major, name:E.name, fs, trust:CAR.player.trust, trust0:CAR.player.trust, lastPos:null}};
  useCourse(ROUND, E.major ? 'magnolia' : COURSE_KEYS[(CAR.ev*3 + CAR.tier + CAR.season) % COURSE_KEYS.length]);
  $('career').classList.add('hide'); $('menu').classList.add('hide'); startHole(0); }
/* end of an event: leaderboard, pay, trust, reputation, money list, offers, promotion */
function carFinish(){ const C = ROUND.career, T = TIERS[CAR.tier], E = carEvent(); let you = 0; ROUND.scores.forEach((s, i) => you += s - ROUND.pars[i]);
  const board = [...C.fs.map(f => ({n:f.n, s:f.s})), {n:CAR.player.name, s:you, me:1}].sort((a, b) => a.s - b.s || (b.me ? -1 : 0));
  let i = 0; while (i < board.length){ let j = i; while (j + 1 < board.length && board[j + 1].s === board[i].s) j++; const sh = PAY.slice(i, j + 1).reduce((a, b) => a + (b || 0), 0)/(j - i + 1);
    for (let k = i; k <= j; k++){ board[k].pos = i + 1; board[k].tied = j > i; board[k].prize = E.purse*sh/100; } i = j + 1; }
  const me = board.find(b => b.me), pos = me.pos, win = pos === 1 && !me.tied, cut = win ? .1 : pos <= 10 ? .07 : .05, earn = T.fee + me.prize*cut;
  for (const b of board) CAR.list[b.n] = (CAR.list[b.n] || 0) + b.prize;
  const tr0 = CAR.player.trust; let trust = C.trust + (win ? 8 : pos <= 5 ? 5 : pos <= 10 ? 3 : pos <= board.length/2 ? 0 : -2); trust = clamp(trust, 0, 100);
  const dRep = win ? 10 : pos <= 5 ? 5 : pos <= 10 ? 3 : pos <= 25 ? 1 : 0; CAR.rep = clamp(CAR.rep + dRep, 0, 100); CAR.bank += earn; if (win) CAR.wins++;
  CAR.player.trust = Math.round(trust); if (trust > 65 && pos <= board.length/2) CAR.player.sk = Math.min(92, CAR.player.sk + .6);
  CAR.hist.push({s:CAR.season, t:CAR.tier, e:E.name, pos:(me.tied ? 'T' : '') + pos, sc:you, earn:Math.round(earn)});
  TALK.fin(pos, me.tied);
  /* what happens next */
  let next = '', fired = false; CAR.ev++; CAR.offers = [];
  if (CAR.player.trust < 15){ fired = true; next = `${CAR.player.name} has lost faith in your reads and lets you go. You need a new bag.`; }
  else if (CAR.ev >= T.events) next = carSeasonEnd(pos);
  if (!fired && Math.random() < .25 + CAR.rep/140){ const o = carOffer(false); if (o) CAR.offers.push(o); }
  if (fired){ CAR.offers = [carOffer(true), carOffer(true)].filter(Boolean); }
  CAR.firedPending = fired; carSave();
  /* results screen */
  const rows = board.slice(0, 10); if (pos > 10) rows.push({gap:1}, me);
  $('crT').textContent = win ? 'Winner!' : (me.tied ? 'T' : '') + pos + (pos === 1 ? 'st' : pos === 2 ? 'nd' : pos === 3 ? 'rd' : 'th') + ' place';
  $('crS').textContent = `${E.name} · ${T.s} · ${you === 0 ? 'E' : you > 0 ? '+' + you : you}`;
  $('crBoard').innerHTML = '<tr><th>Pos</th><th style="text-align:left">Player</th><th>Score</th><th>Prize</th></tr>' + rows.map(b => b.gap ? '<tr><td colspan="4">···</td></tr>' : `<tr class="${b.me ? 'me' : ''}"><td>${b.tied ? 'T' : ''}${b.pos}</td><td style="text-align:left">${b.n}</td><td>${b.s === 0 ? 'E' : b.s > 0 ? '+' + b.s : b.s}</td><td>${b.prize ? money(b.prize) : '–'}</td></tr>`).join('');
  $('crPay').innerHTML = `<div><small>Your pay</small><b>${money(earn)}</b><em>${money(T.fee)} fee + ${Math.round(cut*100)}% of ${money(me.prize)}</em></div><div><small>Trust</small><b>${CAR.player.trust}</b><em>${CAR.player.trust - tr0 >= 0 ? '+' : ''}${CAR.player.trust - tr0} this week</em></div><div><small>Reputation</small><b>${CAR.rep}</b><em>${dRep ? '+' + dRep : 'no change'}</em></div>`;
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
  return {name:nameGen(rngF((Math.random()*1e9) >>> 0)), tier:t, sk:Math.round(sk)}; }
function carTake(o){ const moved = o.tier !== CAR.tier; CAR.player = {name:o.name, sk:o.sk, trust:50}; CAR.offers = []; CAR.firedPending = false;
  if (moved){ CAR.tier = o.tier; CAR.msg = `You're on ${o.name}'s bag now, on the ${TIERS[o.tier].n}.`; carSeason(); } else { CAR.list[o.name] = CAR.list[o.name] || 0; CAR.msg = `You're on ${o.name}'s bag now.`; }
  carSave(); carHub(); }
/* the hub between events */
function carHub(){ if (!CAR) carNew(); const T = TIERS[CAR.tier], P = CAR.player, E = carEvent();
  const ranks = Object.entries(CAR.list).sort((a, b) => b[1] - a[1]), rank = ranks.findIndex(e => e[0] === P.name) + 1;
  $('menu').classList.add('hide'); $('over').classList.add('hide'); $('cres').classList.add('hide'); $('career').classList.remove('hide'); mode = 'menu'; camMode = 'menu';
  $('caTier').textContent = `Season ${CAR.season} · ${T.n}`;
  $('caMsg').textContent = CAR.lastSeason || CAR.msg || ''; CAR.lastSeason = null; CAR.msg = null;
  $('caStats').innerHTML = `<div><small>Bank</small><b>${money(CAR.bank)}</b></div><div><small>Reputation</small><b>${CAR.rep}</b></div><div><small>Wins</small><b>${CAR.wins}</b></div>`;
  $('caPlayer').innerHTML = `<h3>${P.name}</h3><p>Skill ${Math.round(P.sk)} · ${T.s}</p><div class="bar"><i style="width:${P.trust}%"></i></div><p class="tiny">Trust in your reads: ${P.trust}/100${P.trust < 30 ? ' — careful, he may look for a new caddie' : ''}</p>`;
  $('caEvent').innerHTML = CAR.firedPending ? '<h3>Find a new bag</h3><p>Pick one of the offers below to keep working.</p>' : `<h3>${E.major ? '★ ' : ''}${E.name}</h3><p>Event ${CAR.ev + 1} of ${T.events} · Purse ${money(E.purse)} · ${T.field} players</p><p class="tiny">${T.how}</p>`;
  $('caList').innerHTML = ranks.slice(0, 5).map((e, i) => `<tr class="${e[0] === P.name ? 'me' : ''}"><td>${i + 1}</td><td style="text-align:left">${e[0]}</td><td>${money(e[1])}</td></tr>`).join('') + (rank > 5 ? `<tr><td colspan="3">···</td></tr><tr class="me"><td>${rank}</td><td style="text-align:left">${P.name}</td><td>${money(CAR.list[P.name] || 0)}</td></tr>` : '');
  $('caOffers').innerHTML = CAR.offers.map((o, i) => `<div class="offer"><div><b>${o.name}</b><small>${TIERS[o.tier].s} · Skill ${o.sk}</small></div><button data-i="${i}" class="take">Take his bag</button></div>`).join('');
  $('caOffersH').classList.toggle('hide', !CAR.offers.length);
  $('caPlay').classList.toggle('hide', !!CAR.firedPending); $('caPlay').textContent = E.major ? 'Play The Championship' : 'Play this event';
  $('caHist').innerHTML = CAR.hist.slice(-6).reverse().map(h => `<tr><td style="text-align:left">${h.e}</td><td>${h.pos}</td><td>${money(h.earn)}</td></tr>`).join('') || '<tr><td>No events yet.</td></tr>'; }
$('caPlay').onclick = () => { ac(); carStartEvent(); };
$('caBack').onclick = () => { $('career').classList.add('hide'); showMenu(); };
$('caReset').onclick = () => { if (confirm('Start a new career? Your current one will be lost.')){ carNew(); carHub(); } };
$('caOffers').onclick = e => { const b = e.target.closest('.take'); if (b) carTake(CAR.offers[+b.dataset.i]); };
$('crGo').onclick = () => { $('cres').classList.add('hide'); carHub(); };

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
let swingMode = store.get('swing', 'swipe'), diff = store.get('diff', 'normal');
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
  if (SWG.ph === 'back'){ SWG.p = Math.min(1.18, (t - m.t0)/m.full); knob(SWG.p/PSc()*FULL); if (SWG.p >= 1.18){ SWG.m.t1 = t; SWG.m.p = SWG.p; SWG.m.ret = .42*DF().meterT; SWG.ph = 'down'; SWG.x = 0; SND.whoosh(SWG.m.ret); } }
  else if (SWG.ph === 'down'){ SWG.x = clamp((t - m.t1)/m.ret, 0, 1); knob(m.p/PSc()*FULL*(1 - (t - m.t1)/m.ret)); if (t > m.t1 + m.ret*(1 + DF().zone + .35)) meterImpact(t); } }
/* hold and release */
function holdDown(e){ if (mode !== 'address' || SWG.ph !== 'addr' || performance.now() < SWG.armT) return; e.preventDefault(); ac(); SWG.ph = 'back'; SWG.h = {t0:performance.now()/1000, id:e.pointerId}; SWG.p = 0; try { e.currentTarget.setPointerCapture(e.pointerId); } catch(_){} }
function holdUp(e){ if (mode !== 'address' || !SWG.h || SWG.ph !== 'back') return; const t = performance.now()/1000;
  if (t - SWG.h.t0 < .18){ SWG.ph = 'addr'; SWG.p = 0; SWG.h = null; knob(0); return; }
  SWG.h.p = SWG.p; SWG.h.t1 = t; SWG.ph = 'down'; SWG.x = 0; SND.whoosh(.27); }
function holdTick(t){ const h = SWG.h; if (!h) return;
  if (SWG.ph === 'back'){ SWG.p = Math.min(1.18, (t - h.t0)/(.95*DF().meterT)); knob(SWG.p/PSc()*FULL); }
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
function saveRound(){ if (!ROUND || !S || !H) return; try { store.set('saved', {v:1, R:ROUND, S:{ball:S.ball, strokes:S.strokes, tee:S.tee, prev:S.prev, prevLie:S.prevLie, st:S.st}, at:Date.now()}); } catch(e){} }
function clearSaved(){ store.set('saved', null); }
function savedInfo(){ const sv = store.get('saved', null); if (!sv || sv.v !== 1 || !sv.R) return null; let t = 0; sv.R.scores.forEach((s, i) => { if (s != null) t += s - sv.R.pars[i]; });
  return {sv, txt:`Hole ${sv.R.hole + 1} of ${sv.R.pars.length} · ${t === 0 ? 'E' : t > 0 ? '+' + t : t}${sv.R.career ? ' · career event' : ''}`}; }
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
  if (k === 'pump'){ const p = Math.max(0, Math.sin(clamp(t - .85, 0, 1.6)*7.5))*(t < 2.6 ? 1 : 0);
    arms = [[-.16, .02 - .2*p, .3 - .05*p], L0]; poles = [[-.3, -.9, -.2], [.6, -.3, -.7]]; spine = [.12 + .1*p, 0, 0]; head = [-.05, 0, 0]; legs = [{th:-.12, kb:.3, ab:.08}, {th:-.06, kb:.22, ab:.08}]; hipY = -.04; }
  else if (k === 'arms'){ arms = [[-.26, .6 + .04*osc(9), .08], [.26, .62 + .04*osc(9), .08]]; poles = [[-.9, -.2, -.2], [.9, -.2, -.2]]; club = [.1, 1, .05]; head = [-.35, 0, 0]; spine = [-.05, 0, 0]; }
  else if (k === 'tip'){ const c = clamp((t - .7)/.35, 0, 1)*(1 - clamp((t - 2.1)/.4, 0, 1)); arms = [mixA(R0, [-.04, .46, .16], c), L0]; poles = [[-.9, -.1, -.3], [.6, -.3, -.7]]; head = [.12 - .15*c, 0, 0]; }
  else if (k === 'slump'){ arms = [[-.25, -.24, -.06], L0]; poles = [[-1, -.1, .4], [.6, -.3, -.7]]; head = [.62, .1, 0]; spine = [.22, 0, 0]; chest = [.12, 0, 0]; club = [Math.sin(yaw)*.5 + .2, -1, Math.cos(yaw)*.5]; }
  else if (k === 'hands'){ const c = clamp((t - .55)/.3, 0, 1); arms = [mixA(R0, [-.09, .58, -.02], c), mixA(L0, [.1, .58, -.02], c)]; poles = [[-1, .4, .2], [1, .4, .2]]; head = [-.3*c, 0, 0]; club = [-Math.sin(yaw)*.6, -.6, -Math.cos(yaw)*.6]; }
  /* ease out of the address grip */
  arms = arms.map((a, i) => mixA(grip[i], a, w)); spine = mixA([.45, 0, 0], spine, w); chest = mixA([.1, 0, 0], chest, w); head = mixA([.5, 0, 0], head, u);
  freePose({root, yaw, arms, poles, club, head, spine, chest, hipY: hipY*w, legs}); }
/* reading the putt: crouched behind the ball, off the line so the camera still sees it */
function readPose(t){
  const T = GS.T, B = S.ball, rx = -T[1], rz = T[0], x = B[0] - T[0]*1.6 + rx*.25, z = B[2] - T[1]*1.6 + rz*.25, yaw = Math.atan2(H.pin[0] - x, H.pin[1] - z); /* crouched on the line behind the ball, reading it to the hole */
  const bob = Math.sin(t*1.3)*.02;
  freePose({root:[x, H.height(x, z), z], yaw, hipY:-.47 + bob, hips:[.3, 0, 0], spine:[.32, 0, 0], chest:[.1, 0, 0], head:[-.12, .1*Math.sin(t*.6), 0],
    legs:[{th:-1.5, kb:2.15, ab:.2, out:0, ank:-.62}, {th:-1.45, kb:2.1, ab:.2, out:0, ank:-.6}],
    arms:[[-.11, -.34, .4], [.13, -.33, .42]], poles:[[-.8, -.5, .1], [.8, -.5, .1]], club:[Math.sin(yaw)*.2, -1, Math.cos(yaw)*.2]}); }
function react(k){ REACT = {k, t0:performance.now()}; }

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
function later(fn, ms){ setTimeout(() => { if (REPLAY) REPLAY.after = fn; else fn(); }, ms); }
function replayWorthy(res){ if (!shot || !shot.sim) return false; if (window.__rpAny) return true; const sim = shot.sim, L = sim.pts[sim.pts.length - 1], dp = Math.hypot(H.pin[0] - L[0], H.pin[1] - L[2]), dist = Math.hypot(L[0] - shot.start[0], L[2] - shot.start[2]);
  if (res.type === 'holed') return !shot.putt || (dist > 4.5 && S.strokes <= H.par); return !shot.putt && dp < 3.2 && dist > 25; }
function replayStart(){ if (!shot || REPLAY) return; const sh = shot;
  REPLAY = {t: sh.putt ? -.5 : -.9, end:sh.sim.T + (sh.putt ? .9 : 1.2), after:null, t0:sh.t, cut:sh.cutDone};
  sh.cutDone = false; placeGolfer(sh.start, sh.T, sh.club, sh.putt); ballM.visible = true; tracer.visible = !sh.putt;
  camC.p.copy(sh.cam0); camT.p.copy(sh.cam0); camMode = 'flight';
  $('replayTag').classList.remove('hide'); $('skip').classList.remove('hide'); }
/* the replay runs the same TV cameras as the live shot, slowed down through the strike and the flight */
function replayTick(dt){ const R = REPLAY, sh = shot; R.t += dt*(sh.putt ? .8 : R.t < 1.6 ? .5 : .85);
  const tt = Math.max(0, R.t); sh.t = tt; camMode = 'flight';
  if (R.t < 0){ const x = clamp(1 + R.t/(sh.putt ? .5 : .9), 0, 1); golferPose(x < .45 ? swingAt('back', 1, sh.p, sh.putt) : swingAt('down', (x - .45)/.55, sh.p, sh.putt)); }
  else golferPose(swingAt('follow', clamp(tt/(sh.putt ? .7 : 1), 0, 1), sh.p, sh.putt, sh.kind));
  const p = R.t < 0 ? sh.start : ballAt(tt); ballM.position.set(p[0], p[1], p[2]); if (!sh.putt) drawTracer(sh.sim.pts, tt);
  if (R.t > R.end) replayEnd(); }
function replayEnd(){ const R = REPLAY; if (!R) return; REPLAY = null; $('replayTag').classList.add('hide'); $('skip').classList.add('hide');
  const L = shot.sim.pts[shot.sim.pts.length - 1]; ballM.position.set(L[0], L[1], L[2]); if (shot.sim.res.type === 'holed') ballM.visible = false;
  shot.t = R.t0; shot.cutDone = R.cut; camMode = 'caddie'; if (R.after) R.after(); }
$('skip').addEventListener('click', () => { if (REPLAY) replayEnd(); });

/* ======================= live leaderboard =======================
   Tournament rounds show a TV-style board: after each hole for a few seconds, on the hole card, and from the pause menu. */
function lbRows(){ const C = ROUND?.career; if (!C) return null; const n = ROUND.scores.filter(s => s != null).length, N = ROUND.pars.length;
  let you = 0; ROUND.scores.forEach((s, i) => { if (s != null) you += s - ROUND.pars[i]; });
  const L = C.fs.map(f => ({n:f.n, s:Math.round(f.s*n/N + (f.jit || 0)*(1 - n/N)*(n ? 1 : 0)), you:false}));
  L.push({n:'Your player', s:you, you:true}); L.sort((a, b) => a.s - b.s || (a.you ? -1 : b.you ? 1 : 0));
  let p = 0, last = null; L.forEach((r, i) => { if (r.s !== last){ p = i + 1; last = r.s; } r.p = p; });
  L.forEach(r => r.t = L.filter(x => x.s === r.s).length > 1); return {L, thru:n, N}; }
function lbHTML(full){ const R = lbRows(); if (!R) return ''; const {L, thru, N} = R, yi = L.findIndex(r => r.you), show = full ? L : L.slice(0, 5);
  const row = r => `<tr class="${r.you ? 'me' : ''}"><td>${r.t ? 'T' : ''}${r.p}</td><td>${r.n}</td><td class="${r.s < 0 ? 'g' : r.s > 0 ? 'b' : ''}">${r.s === 0 ? 'E' : (r.s > 0 ? '+' : '') + r.s}</td><td>${thru === N ? 'F' : thru || '–'}</td></tr>`;
  let h = show.map(row).join(''); if (!full && yi >= 5) h += `<tr class="gap"><td colspan="4">···</td></tr>` + row(L[yi]);
  return `<div class="lbh"><b>${ROUND.career.name}</b><small>LEADERBOARD</small></div><table>${h}</table>`; }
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
  return {legs:[leg(s, c), leg(-s, -c)], arm:s*amp, bob:-.025*Math.abs(Math.cos(f))*amp}; }
function caddieStand(x, z, yaw, t = 0){ const y = H.height(x, z);
  caddieA.pose({x, y, z, yaw, hipY:-.01 + Math.sin(t*1.6)*.004, hips:[.02, 0, 0], spine:[.05, 0, 0], chest:[.03, 0, 0], head:[.08, .25*Math.sin(t*.35), 0],
    legs:[{th:-.03, kb:.1, ab:.07}, {th:.03, kb:.06, ab:.06}], arms:[{t:[-.21, -.36, .05], pole:[-.6, -.3, -.7]}, {t:[.2, -.37, .05], pole:[.6, -.3, -.7]}]}); }
function bagSpot(B, T){ const rx = -T[1], rz = T[0], bb = 6.1, bs = 1.9; return [B[0] - T[0]*bb - rx*bs, B[2] - T[1]*bb - rz*bs]; }
function caddiePlace(B, T, t){ if (!caddieA.root.visible || WALK) return; const [bx, bz] = bagSpot(B, T), rx = -T[1], rz = T[0];
  /* on the green he reads from well behind the golfer and off to the side, so his eyes see the line, not the golfer's back */
  if (S && S.putt){ const x = B[0] - T[0]*3.6 - rx*1.4, z = B[2] - T[1]*3.6 - rz*1.4; caddieStand(x, z, Math.atan2(H.pin[0] - x, H.pin[1] - z), t); return; }
  caddieStand(bx - rx*.55, bz - rz*.55, Math.atan2(T[0], T[1]) + .35, t); }
function walkWanted(){ return VIEW === 'tv' && walkOn && !S.putt && S.ball && H && mode !== 'holed'; }
function walkStart(done){ const B = S.ball, T = shotDir(), rx = -T[1], rz = T[0], end = GS.root.slice();
  const sG = [end[0] - T[0]*3.6 - rx*.7, end[2] - T[1]*3.6 - rz*.7], [bx, bz] = bagSpot(B, T), cEnd = [bx - rx*.55, bz - rz*.55], sC = [cEnd[0] - T[0]*2.4 - rx*.9, cEnd[1] - T[1]*2.4 - rz*.9];
  WALK = {t:0, dur:2.9, sG, eG:[end[0], end[2]], sC, eC:cEnd, T, done, bag:[bx, bz]};
  mode = 'walk'; hideCard(); aimVis(false); caddieA.root.visible = true; bag.visible = true;
  /* camera: in front of the golfer, off to his left, looking back up the path so the ball sits in the foreground */
  const cpx = B[0] + T[0]*4.2 - rx*3.4, cpz = B[2] + T[1]*4.2 - rz*3.4; camT.p.set(cpx, Math.max(H.height(cpx, cpz), B[1]) + 1.45, cpz);
  const lx = end[0] - T[0]*1.6, lz = end[2] - T[1]*1.6; camT.l.set(lx, H.height(lx, lz) + 1.05, lz); camC.p.copy(camT.p); camC.l.copy(camT.l); camMode = 'walk';
  $('skip').classList.remove('hide'); }
function walkTick(dt, now){ const W = WALK; W.t += dt; const T = W.T, u = clamp(W.t/(W.dur - .4), 0, 1), e = u*u*(3 - 2*u)*.2 + u*.8;
  const yawT = Math.atan2(T[0], T[1]), yawA = Math.atan2(-T[1], T[0]);
  /* golfer: walks in carrying the club, then turns into address */
  { const x = lerp(W.sG[0], W.eG[0], e), z = lerp(W.sG[1], W.eG[1], e), dist = Math.hypot(W.eG[0] - W.sG[0], W.eG[1] - W.sG[1])*e, gt = gait(dist/.74*Math.PI, 1 - smooth(.82, 1, u));
    const yawW = Math.atan2(W.eG[0] - W.sG[0], W.eG[1] - W.sG[1]), turn = smooth(.78, 1, u), yaw = yawW + (((yawA - yawW + Math.PI*3) % (Math.PI*2)) - Math.PI)*turn;
    if (u < 1) freePose({root:[x, H.height(x, z), z], yaw, hipY:gt.bob, hips:[.03, 0, 0], spine:[.06, 0, 0], chest:[.03, 0, 0], head:[.12, 0, 0], legs:gt.legs,
      arms:[[-.2, -.38, .06 - .13*gt.arm], [.17, -.37, .12 + .1*gt.arm]], club:[Math.sin(yaw)*.55, -1, Math.cos(yaw)*.55]});
    else golferPose(swingAt('addr')); }
  /* caddie: bag on the shoulder, sets it down at the end */
  { const cu = clamp(W.t/(W.dur - .7), 0, 1), ce = cu*.85 + cu*cu*(3 - 2*cu)*.15, x = lerp(W.sC[0], W.eC[0], ce), z = lerp(W.sC[1], W.eC[1], ce);
    const dist = Math.hypot(W.eC[0] - W.sC[0], W.eC[1] - W.sC[1])*ce, gt = gait(dist/.7*Math.PI + 1, 1 - smooth(.85, 1, cu)), yaw = Math.atan2(W.eC[0] - W.sC[0], W.eC[1] - W.sC[1]);
    const down = smooth(.0, .7, W.t - (W.dur - .75));
    if (cu < 1 || down < 1){ caddieA.pose({x, y:H.height(x, z), z, yaw, hipY:gt.bob - .12*Math.sin(down*Math.PI), hips:[.04 + .3*Math.sin(down*Math.PI), 0, 0], spine:[.08, 0, 0], chest:[.04, 0, 0], head:[.1, 0, 0], legs:gt.legs,
        arms:[{t:[-.13, -.06 - .3*down, .13 + .12*down], pole:[-.6, -.6, -.3]}, {t:[.19, -.37, .1 + .12*gt.arm], pole:[.6, -.3, -.7]}]});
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

/* ======================= first-person views =======================
   'tv' = broadcast cameras; 'golfer' = through his eyes; 'caddie' = through yours, standing at the bag.
   Pure camera work: no extra geometry, so it costs nothing on slow phones. */
let VIEW = store.get('view', 'tv'); const VIEWS = {tv:'TV', golfer:"Golfer's eyes", caddie:"Caddie's eyes"};
const FP = {eye:new THREE.Vector3(), look:new THREE.Vector3(), on:false, hid:null, fov:0, ballSeen:0};
const fpV = new THREE.Vector3(), fpV2 = new THREE.Vector3(), fpE = new THREE.Vector3();
function fpActive(){ return VIEW !== 'tv' && S && H && !REPLAY && !WALK && (camMode === 'caddie' || camMode === 'flight') && ['aim', 'address', 'flight', 'roll', 'wait'].includes(mode); }
function fpHide(who){ if (FP.hid === who) return; fpShowAll(); FP.hid = who; if (!who) return;
  const A = who === 'caddie' ? caddieA : golfer; A.root.traverse(o => { if (o.isMesh && o.visible){ (FP.hidList || (FP.hidList = [])).push(o); o.visible = false; } });
  if (who === 'golferF') return; /* full swings: his own legs and arms would fill the view, so you see just the club (a separate model) and the ball */
  if (who === 'golfer'){ /* keep his arms, hands and the club: you see them below you, like real life */ golfer.mesh.visible = true; FP.hidList = FP.hidList.filter(o => o !== golfer.mesh); for (const o of FP.hidList) if (!golfer.B.head.getObjectById(o.id)) o.visible = true; FP.hidList = FP.hidList.filter(o => golfer.B.head.getObjectById(o.id)); } }
function fpShowAll(){ if (FP.hidList) for (const o of FP.hidList) o.visible = true; FP.hidList = null; FP.hid = null; }
/* eye point: just in front of the face, from the head bone */
function eyeOf(A, fwd){ return A.B.head.localToWorld(fpE.set(0, .055, fwd)); }
function fpCam(dt){ const B = S.ball, T = shotDir(), a = S.aim || H.pin, flying = mode === 'flight' || mode === 'roll' || mode === 'wait';
  const golferV = VIEW === 'golfer'; fpHide(golferV ? (S.putt ? 'golfer' : 'golferF') : 'caddie');
  if (!golferV){ caddieA.root.visible = true; caddiePlace(B, T, performance.now()/1000); bag.visible = false; /* the bag stands right at your hip: from your own eyes it would fill the corner of the screen */ }
  golfer.root.updateMatrixWorld(true); caddieA.root.updateMatrixWorld(true);
  const e = eyeOf(golferV ? golfer : caddieA, golferV ? .13 : .12); treeClear(e.x, e.z);
  /* what you look at */
  const by = B[1], ax = a[0], az = a[1], ay = H.height(ax, az);
  if (!flying){ const ad = Math.hypot(ax - B[0], az - B[2]);
    if (golferV){ /* over the ball: eyes on the ball, glancing to the target while you set up */
      const glance = mode === 'aim' ? 1 : 0, w = S.putt ? .5 : .62, far = Math.min(ad, S.putt ? ad : 160);
      fpV2.set(lerp(B[0], B[0] + T[0]*far, w*glance), lerp(by, ay + (S.putt ? 0 : 1), w*glance), lerp(B[2], B[2] + T[1]*far, w*glance)); }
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
  for (const c of CLUBS){ if (!ok(c)) continue; const f = cadFly(c, spec, shp, el); if (!best || Math.abs(f.carry - tgt) < Math.abs(bf.carry - tgt)){ best = c; bf = f; } }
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
  if (A.blocked) parts.push(A.alt ? `trees in the way: try a ${A.alt.n.toLowerCase()}${A.alt.la != null && !A.alt.t ? ' shot' : ''}` : 'trees in the way: punch out');
  el.textContent = parts.join(' · '); $('aimTip').textContent = $('aimTip').textContent.replace(/: carries \d+ with no wind\./, '.'); el.dataset.k = A.club.k; el.dataset.off = Math.abs(off) >= 3 ? A.aimOff : 0; el.dataset.alt = A.alt ? (A.alt.t != null ? 's:' + A.alt.k : 'h:' + A.alt.k) : ''; }
function cadApply(auto){ const A = cadAdvice(); if (!A) return false; if (A.club !== S.club){ S.club = A.club; placeGolfer(S.ball, shotDir(), S.club, S.putt); return true; } return false; }
$('cadTip').onclick = () => { const el = $('cadTip'); let ch = false; const c = CLUBS.find(c => c.k === el.dataset.k); if (c && c !== S.club){ S.club = c; placeGolfer(S.ball, shotDir(), S.club, S.putt); ch = true; }
  const off = parseFloat(el.dataset.off); if (off && !S.windAim){ S.windAim = true; ch = true; }
  const alt = el.dataset.alt; if (!ch && alt){ const [t, k] = alt.split(':'); if (t === 's') S.shape = SHAPES.find(s => s.k === k); else S.height = HEIGHTS.find(h => h.k === k); if (diff === 'easy') cadApply(); }
  showCard(); };
window.__cad = {cadFly, SHAPES, curSpec, lieFactor, speedFor, shotRpm, shapeAim, shotDir, simulate, BR};

function windYaw(){ if (!S || S.putt || !S.windAim) return 0; const B = S.ball, a = S.aim || [H.pin[0], H.pin[1]], el = H.height(a[0], a[1]) - (B[1] - BR); const f = cadFly(S.club, curSpec(), S.shape || SHAPES[0], el); return f.carry > 5 ? clamp(Math.atan2(-f.side, f.carry), -.25, .25) : 0; }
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
function shortMark(){ S.markP = null; if (!S || S.putt || diff === 'pro' || !SHORTK.includes(S.swing.k)) return null;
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
  RFD.hid = []; for (const el of document.body.children){ if (el.id === 'rf' || el.tagName === 'SCRIPT' || el.querySelector('canvas') || el.tagName === 'CANVAS') continue; if (el.style.visibility !== 'hidden'){ RFD.hid.push(el); el.style.visibility = 'hidden'; } } RFD.zoom = innerWidth < innerHeight ? 7 : 5; cam.fov = RFD.zoom; cam.updateProjectionMatrix(); rfRead(true); }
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
let VOFF = 0, PAUSED = false;

/* ======================= main loop ======================= */
let last = performance.now(), perf = {t:0, n:0, w:0};
let gfxMode = store.get('gfx', 'auto');
function applyGfx(){ setQuality(gfxMode === 'auto' ? store.get('gfxAuto', 2) : {high:2, med:1, low:0}[gfxMode]); $('bGfx').textContent = 'Graphics: ' + {auto:'Auto', high:'High', med:'Medium', low:'Low'}[gfxMode]; }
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
    let rate = 1; if (shot.sim.landed && shot.t > shot.sim.landed[3] + 2.5) rate = 2.2; shot.t += dt*rate;
    while (shot.evI < shot.sim.ev.length && shot.sim.ev[shot.evI].t <= shot.t){ const e = shot.sim.ev[shot.evI++]; if (e.type === 'splash') SND.splash(); else if (e.type === 'tree') SND.tree(); else if (e.type === 'land'){ if (!shot.putt) showLM(e); const q = ballAt(shot.t); SND.land(H.lie(q[0], q[2])); } else if (e.type === 'cup') SND.cup(); }
    golferPose(swingAt('follow', clamp(shot.t/(shot.putt ? .7 : 1.0), 0, 1), shot.p, shot.putt, shot.kind));
    { const p = ballAt(shot.t); ballM.position.set(p[0], p[1], p[2]); if (!shot.putt) drawTracer(shot.sim.pts, shot.t); camMode = 'flight'; }
    if (shot.t > shot.sim.T + .7 && !shot.done){ shot.done = 1; finishShot(); }
  } else if (mode === 'aim' && S){ if (S.putt) readPose(now/1000); else golferPose(ADDR); }
  if (!REPLAY && (mode === 'wait' || mode === 'holed') && REACT && REACT.k !== 'none' && S){ reactPose(REACT.k, (now - REACT.t0)/1000); }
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
  else if (camMode === 'flight' && shot){ const pre = shot.cutDone; flightCam(Math.max(0, shot.t)); k = shot.cutDone && !pre ? 1 : 1 - Math.exp(-dt*(shot.putt ? 3 : 2.2)); }
  const fpNow = fpActive(); if (fpNow){ FP.on = true; fpCam(dt); } else fpOff();
  if (camMode === 'replay') k = 1;
  if (!fpNow){ camC.p.lerp(camT.p, k);
  if (camMode !== 'replay') camC.l.lerp(camT.l, camMode === 'flight' ? 1 - Math.exp(-dt*10) : k); }
  { const gy = H ? H.height(camC.p.x, camC.p.z) + (camMode === 'flight' && shot && shot.putt ? .1 : .4) : 0; if (camC.p.y < gy) camC.p.y = gy; }
  /* behind the golfer: if a hump or tee edge sits between the camera and him, rise until it can see over it */
  if (H && S && S.ball && (camMode === 'caddie' || camMode === 'address') && VIEW === 'tv'){ const B = S.ball, tx = B[0], tz = B[2], ty = B[1] + .45; let need = 0;
    for (let k = 1; k < 8; k++){ const f = k/8, x = camC.p.x + (tx - camC.p.x)*f, z = camC.p.z + (tz - camC.p.z)*f, ly = camC.p.y + (ty - camC.p.y)*f, g = H.height(x, z) + .25; if (g > ly) need = Math.max(need, (g - ly)/(1 - f)); }
    if (need > 0) camC.p.y += Math.min(need, 4); }
  if (H && H.treeGrid && !fpNow){ const P = camC.p; for (let gx = -1; gx <= 1; gx++) for (let gz = -1; gz <= 1; gz++){ const tk = H.treeGrid.get((Math.floor(P.x/10) + gx) + ',' + (Math.floor(P.z/10) + gz)); if (!tk) continue;
      for (const tr of tk){ const top = tr.y + (tr.kind ? 14 : 11)*tr.s; if (P.y > top + .5) continue; const rad = ((tr.kind ? 3 : 4.2) + 1.2)*tr.s, dx = P.x - tr.x, dz = P.z - tr.z, d = Math.hypot(dx, dz);
        if (d < rad){ const ux = d > .01 ? dx/d : 1, uz = d > .01 ? dz/d : 0; P.x = tr.x + ux*rad; P.z = tr.z + uz*rad; } } } }
  cam.position.copy(camC.p); cam.lookAt(camC.l);
  /* the ball rolls: turn it by the distance it travelled, around the axis across its path */
  { const L = ballM.userData.last || (ballM.userData.last = ballM.position.clone()), d = ballM.position.clone().sub(L); const m = d.length();
    if (m > 1e-4 && m < 3){ const ax = new THREE.Vector3(d.z, 0, -d.x); if (ax.lengthSq() > 1e-10){ ax.normalize(); ballM.rotateOnWorldAxis(ax, m/BR); } } L.copy(ballM.position); }
  /* ball size so it reads on screen, flag, shadows */
  { const d = cam.position.distanceTo(ballM.position); ballM.scale.setScalar(Math.max(1, d/26)); }
  if (H){ const w = H.wind; pinG.getObjectByName('flag').rotation.y = Math.atan2(-Math.cos(w.dir), Math.sin(w.dir)); flagU.uWind.value.set(w.mph, 0); }
  const f = (mode === 'flight' && shot) ? ballM.position : S ? V3(S.ball[0], S.ball[1], S.ball[2]) : camC.l;
  const fx = lerp(f.x, camC.l.x, .3), fz = lerp(f.z, camC.l.z, .3); sun.target.position.set(fx, H ? H.height(fx, fz) : 0, fz); sun.position.copy(sun.target.position).addScaledVector(SUN, 200); sun.target.updateMatrixWorld();
  /* while the caddie card covers the bottom of the screen, slide the picture up so the hole shows above it */
  { const cd = $('card'), on = mode === 'aim' && S && !S.putt && !cd.classList.contains('hide'), tgt = on ? Math.min(cd.offsetHeight*.55, Hh*.32) : 0; VOFF += (tgt - VOFF)*Math.min(1, dt*5);
    if (VOFF > .5) cam.setViewOffset(W, Hh, 0, VOFF, W, Hh); else if (cam.view && cam.view.enabled) cam.clearViewOffset(); }
  reflTick(); composer.render(); overlay();
  requestAnimationFrame(frame);
}

/* ======================= menu ======================= */
function showMenu(){ mode = 'menu'; camMode = 'menu'; $('menu').classList.remove('hide'); $('over').classList.add('hide'); $('hud').classList.add('hide'); hideCard(); aimVis(false); tracer.visible = false;
  const d = store.get('daily', null), dd = d && d.date === today();
  $('dTitle').textContent = `Today's round · ${new Date().toLocaleDateString(undefined, {weekday:'short', month:'short', day:'numeric'})}`;
  $('dDesc').textContent = dd ? `You shot ${d.tot} (${parTxt(d.t)}) on ${d.n} holes today. Play it again or try a random course.` : `${COURSES[dailyCourse()].n}, ${nHoles === 18 ? 'all 18' : 'the signature nine'}. Same course and wind for everyone today. ${COURSES[dailyCourse()].desc}`;
  document.querySelectorAll('#coursePick button').forEach(b => b.classList.toggle('on', b.dataset.c === courseSel));
  document.querySelectorAll('#holesPick button').forEach(b => b.classList.toggle('on', +b.dataset.n === nHoles)); document.querySelectorAll('#rolePick button').forEach(b => b.classList.toggle('on', b.dataset.r === role));
  document.querySelectorAll('#swingPick button').forEach(b => b.classList.toggle('on', b.dataset.s === swingMode)); document.querySelectorAll('#diffPick button').forEach(b => b.classList.toggle('on', b.dataset.d === diff));
  $('swingPick').classList.toggle('dimRow', role === 'caddie'); $('diffPick').classList.toggle('dimRow', role === 'caddie');
  const si = savedInfo(); $('bResume').classList.toggle('hide', !si); if (si) $('bResume').innerHTML = `Resume round<small>${si.txt}</small>`; }
$('bResume').onclick = () => { ac(); startAmb(); $('menu').classList.add('hide'); $('over').classList.add('hide'); resumeRound(); };
/* pause menu */
const inRound = () => ['intro', 'walk', 'aim', 'address', 'flight', 'holed'].includes(mode);
function pauseLbls(){ $('pView').textContent = 'Camera: ' + VIEWS[VIEW]; $('pSwing').innerHTML = `Swing: ${{swipe:'Swipe', meter:'Tap meter', hold:'Hold'}[swingMode]}`; $('pDiff').innerHTML = `Difficulty: ${{easy:'Easy', normal:'Normal', pro:'Pro'}[diff]}`;
  $('pRole').innerHTML = role === 'caddie' ? 'Mode: Caddie only' : 'Mode: Caddie &amp; player'; $('pTalk').textContent = 'Commentary: ' + {voice:'Voice', captions:'Captions', off:'Off'}[talkMode]; $('pGfx').textContent = $('bGfx').textContent; $('pWalk').textContent = 'Walk-up before shots: ' + (walkOn ? 'On' : 'Off'); }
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
$('pWalk').onclick = () => { walkOn = !walkOn; store.set('walk', walkOn); pauseLbls(); };
$('pTalk').onclick = () => { $('bTalk').onclick(); talkStop(); pauseLbls(); };
$('pGfx').onclick = () => { $('bGfx').onclick(); pauseLbls(); };
$('pRestart').onclick = () => { if (!ROUND) return; PAUSED = false; $('pauseM').classList.add('hide'); voiceStop && voiceStop(); startHole(ROUND.hole); };
$('pQuit').onclick = () => { saveRound(); PAUSED = false; $('pauseM').classList.add('hide'); talkStop(); showMenu(); };
function begin(daily){ ac(); startAmb(); $('menu').classList.add('hide'); $('over').classList.add('hide'); newRound(daily); }
$('bCareer').onclick = () => { ac(); startAmb(); carHub(); }; $('bDaily').onclick = () => begin(true); $('bQuick').onclick = () => begin(false);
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
$('mute').onclick = () => { muted = !muted; store.set('mute', muted); if (muted) talkStop(); if (amb) amb.gain.value = muted ? 0 : .5; if (rainG) rainG.g.gain.value = muted ? 0 : RAIN_VOL; $('mute').style.opacity = muted ? .5 : 1; };
$('mute').style.opacity = muted ? .5 : 1;
$('oMenu').onclick = showMenu;
$('oShare').onclick = () => { const t = shareTxt(); (navigator.clipboard?.writeText(t) || Promise.reject()).then(() => { $('oShare').textContent = 'Copied!'; setTimeout(() => $('oShare').textContent = 'Copy result', 1500); }).catch(() => prompt('Copy your result', t)); };

/* boot: show the first hole of today's course behind the menu */
applyGfx(); resize();
{ const seed = hashS('caddie' + today() + nHoles), r = rngF(seed); ROUND = useCourse({daily:true, seed, pars:roundPars(r, nHoles), scores:[], hole:0, windBase:4 + r()*10, windDir:r()*Math.PI*2}, dailyCourse()); loadHole(ROUND.holeIdx ? ROUND.holeIdx.findIndex(h => COURSES[ROUND.course].holes[h][3].isl || COURSES[ROUND.course].holes[h][3].o || COURSES[ROUND.course].holes[h][3].stadium) >= 0 ? ROUND.holeIdx.findIndex(h => COURSES[ROUND.course].holes[h][3].isl || COURSES[ROUND.course].holes[h][3].o || COURSES[ROUND.course].holes[h][3].stadium) : 0 : 0); ballM.visible = false; golfer.root.visible = false; bag.visible = false; for (const k in clubGs) clubGs[k].visible = false; }
showMenu();
requestAnimationFrame(frame);
window.__course = (key, hi) => { nHoles = 18; ROUND = useCourse({daily:false, seed:5, pars:roundPars(rngF(5), 18), scores:[], hole:0, windBase:6, windDir:1, good:0}, key); $('menu').classList.add('hide'); startHole(hi); };
window.__g = {TOPK, GPOLE, R, FP, bag, fpActive, caddieA, applyWx, lbShow, lbOpen, ballPos: () => ballM.position.toArray(), camPos: () => cam.position.toArray(), get camMode(){ return camMode; }, replayStart, get REPLAY(){ return REPLAY; }, cardOpen, endRound, get ROUND(){ return ROUND; }, reactPose, readPose, crowdReact, puttSolve, puttReadBest, puttSpeed, rollTo, puttDir, PSV, PACES, simulate, shapeAim, clubGs, setClubLie, scene, lineOf, speakLine, loadVoices, endRound, get ROUND(){ return ROUND; }, CROWD, crowdU, crowd:crowdReact, THREE, golfer, swingAt, GS, placeGolfer, dbg(){ const v = new THREE.Vector3(), w = o => (o.getWorldPosition(v), [v.x, v.y, v.z]); const hb = golfer.B.head; const nose = hb.localToWorld(new THREE.Vector3(0, .08, .2)); const cg = clubGs[GS.club.k]; return {root:[golfer.root.position.x, 0, golfer.root.position.z], headBone:w(hb), nose:[nose.x, nose.y, nose.z], cam:[cam.position.x, 0, cam.position.z], ch:w(cg.children[cg.children.length-1])}; }, snap(){ caddieCam(); camC.p.copy(camT.p); camC.l.copy(camT.l); }, golferHead(){ const h = golferPose(ADDR); return [h.x, h.y, h.z]; }, shotDir, get H(){ return H; }, get S(){ return S; }, get mode(){ return mode; }, get shot(){ return shot; }, begin, hit, setAim, endIntro, prepareShot, look, CLUBS, speedFor, SWINGS};

/* ready: drop the loading screen */
{ const bt = document.getElementById('boot'); if (bt){ bt.style.opacity = '0'; setTimeout(() => bt.remove(), 400); } try { localStorage.setItem('pocketread.golf.booted', '1'); } catch(e){} }
