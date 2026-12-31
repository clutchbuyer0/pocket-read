/* Procedural athletes for Three.js.
   Each body is sculpted as a signed-distance field (smooth-unioned muscles, head, uniform shells),
   meshed with surface nets, then skinned to a 17-bone skeleton. Poses are driven procedurally. */
import * as THREE from '../vendor/three.bundle.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a)*t;

/* ---------- SDF primitives ---------- */
function sdRoundCone(px, py, pz, a, b, r1, r2){
  const bax = b[0]-a[0], bay = b[1]-a[1], baz = b[2]-a[2], l2 = bax*bax + bay*bay + baz*baz, rr = r1 - r2, a2 = l2 - rr*rr, il2 = 1/l2;
  const pax = px-a[0], pay = py-a[1], paz = pz-a[2], y = pax*bax + pay*bay + paz*baz, z = y - l2;
  const qx = pax*l2 - bax*y, qy = pay*l2 - bay*y, qz = paz*l2 - baz*y, x2 = qx*qx + qy*qy + qz*qz, y2 = y*y*l2, z2 = z*z*l2;
  const k = Math.sign(rr)*rr*rr*x2;
  if (Math.sign(z)*a2*z2 > k) return Math.sqrt(x2 + z2)*il2 - r2;
  if (Math.sign(y)*a2*y2 < k) return Math.sqrt(x2 + y2)*il2 - r1;
  return (Math.sqrt(x2*a2*il2) + y*rr)*il2 - r1;
}
function sdEll(px, py, pz, c, r, rot){
  let x = px - c[0], y = py - c[1], z = pz - c[2];
  if (rot){ const cs = Math.cos(rot), sn = Math.sin(rot), x2 = x*cs + y*sn, y2 = -x*sn + y*cs; x = x2; y = y2; }
  const k0 = Math.hypot(x/r[0], y/r[1], z/r[2]), k1 = Math.hypot(x/(r[0]*r[0]), y/(r[1]*r[1]), z/(r[2]*r[2]));
  return k1 < 1e-9 ? -Math.min(...r) : k0*(k0 - 1)/k1;
}
function sdRBox(px, py, pz, c, b, r){
  const qx = Math.abs(px - c[0]) - b[0] + r, qy = Math.abs(py - c[1]) - b[1] + r, qz = Math.abs(pz - c[2]) - b[2] + r;
  return Math.hypot(Math.max(qx,0), Math.max(qy,0), Math.max(qz,0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
}
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0)/k; return Math.min(a, b) - h*h*k*.25; };

/* ---------- skeleton ---------- */
export const BONES = ['hips','spine','chest','neck','head','L_up','L_fore','L_hand','R_up','R_fore','R_hand','L_thigh','L_shin','L_foot','R_thigh','R_shin','R_foot'];
const PARENT = [-1,0,1,2,3,2,5,6,2,8,9,0,11,12,0,14,15];
const ARM_A = 25*Math.PI/180, dA = s => [s*Math.sin(ARM_A), -Math.cos(ARM_A), 0];
function joints(b){ /* rest-pose joint positions for build b (bulk) */
  const J = {hips:[0,.95,0], spine:[0,1.1,0], chest:[0,1.3,0], neck:[0,1.5,.005], head:[0,1.615,.012], headTop:[0,1.83,.01]};
  for (const s of [-1,1]){ const k = s < 0 ? 'R' : 'L', S = [s*.185*b, 1.452, 0], d = dA(s), E = [S[0]+d[0]*.29, S[1]+d[1]*.29, 0], W = [E[0]+d[0]*.265, E[1]+d[1]*.265, .015], Hn = [W[0]+d[0]*.17, W[1]+d[1]*.17, .02];
    J[k+'_up'] = S; J[k+'_fore'] = E; J[k+'_hand'] = W; J[k+'_tip'] = Hn;
    J[k+'_thigh'] = [s*.096*b, .935, 0]; J[k+'_shin'] = [s*.104*b, .5, .012]; J[k+'_foot'] = [s*.11*b, .085, -.012]; J[k+'_toe'] = [s*.116*b, .03, .17]; }
  return J; }
function segs(J){ return [['hips','spine'],['spine','chest'],['chest','neck'],['neck','head'],['head','headTop'],['L_up','L_fore'],['L_fore','L_hand'],['L_hand','L_tip'],['R_up','R_fore'],['R_fore','R_hand'],['R_hand','R_tip'],
  ['L_thigh','L_shin'],['L_shin','L_foot'],['L_foot','L_toe'],['R_thigh','R_shin'],['R_shin','R_foot'],['R_foot','R_toe']].map(([a,b2]) => [J[a], J[b2]]); }
const ADJ = BONES.map((_, i) => { const s = new Set([i]); if (PARENT[i] >= 0) s.add(PARENT[i]); PARENT.forEach((p, j) => { if (p === i) s.add(j); }); return s; });

/* ---------- body description ----------
   prim: {f:(x,y,z)=>dist, tag, bone, k (blend radius), sub (carve)} */
function bodyPrims(o){
  const b = o.build || 1, J = joints(b), P = [];
  const E = (c, r, tag, bone, k=.03, rot) => P.push({f:(x,y,z) => sdEll(x,y,z,c,r,rot), tag, bone, k});
  const C = (a, c2, r1, r2, tag, bone, k=.03) => P.push({f:(x,y,z) => sdRoundCone(x,y,z,a,c2,r1,r2), tag, bone, k});
  const B = (c, h, r, tag, bone, k=.02) => P.push({f:(x,y,z) => sdRBox(x,y,z,c,h,r), tag, bone, k});
  const mu = o.muscle == null ? 1 : o.muscle;
  /* head */
  E([0,1.712,.006], [.079,.098,.094], 'skin', 4, .02);
  E([0,1.652,.036], [.064,.052,.07], 'skin', 4, .03);
  E([0,1.616,.06], [.034,.02,.03], 'skin', 4, .025);
  for (const s of [-1,1]){ E([s*.05,1.632,.03], [.022,.022,.034], 'skin', 4, .022); E([s*.047,1.69,.07], [.022,.013,.02], 'skin', 4, .016); }
  E([0,1.73,.074], [.062,.016,.026], 'skin', 4, .018);
  for (const s of [-1,1]){ E([s*.05,1.675,.058], [.024,.018,.026], 'skin', 4, .02); E([s*.08,1.69,-.004], [.01,.028,.019], 'skin', 4, .01);
    E([s*.034,1.712,.084], [.02,.006,.014], 'skin', 4, .008); }
  C([0,1.708,.09], [0,1.67,.11], .01, .015, 'skin', 4, .014);
  E([0,1.646,.092], [.021,.0055,.009], 'lip', 4, .008); E([0,1.636,.09], [.019,.006,.009], 'lip', 4, .008);
  P.push({f:(x,y,z) => -Math.min(sdEll(x,y,z,[-.034,1.702,.092],[.017,.01,.014]), sdEll(x,y,z,[.034,1.702,.092],[.017,.01,.014])), sub:true, k:.01});
  /* neck & traps */
  C([0,1.47,-.008], [0,1.64,.0], .056*b, .047, 'skin', 3, .035);
  for (const s of [-1,1]) C([0,1.515,-.025], [s*.155*b,1.47,-.012], .045*mu, .036, 'skin', 2, .045);
  /* torso */
  E([0,1.335,.005], [.184*b,.165,.116*b], 'skin', 2, .06);
  for (const s of [-1,1]) E([s*.075*b,1.375,.055], [.085*b,.06*mu,.052*mu], 'skin', 2, .05);
  E([0,1.3,-.035], [.19*b,.17,.095*b], 'skin', 2, .06);
  E([0,1.135,.012], [.138*b,.14,.096*b], 'skin', 1, .07);
  E([0,.975,-.004], [.158*b,.105,.108*b], 'skin', 0, .06);
  for (const s of [-1,1]) E([s*.07*b,.925,-.055], [.08*b,.09,.07*b], 'skin', 0, .05);
  /* arms */
  for (const s of [-1,1]){ const k = s < 0 ? 'R' : 'L', d = dA(s), S = J[k+'_up'], El = J[k+'_fore'], W = J[k+'_hand'], up = s < 0 ? 8 : 5;
    /* shoulder cap (deltoid), biceps in front, triceps behind, a bony elbow, and a forearm that is full near the elbow and slim at the wrist */
    E([S[0]+s*.016, S[1]-.012, .002], [.068*mu,.074,.07*mu], 'skin', up, .05);
    C(S, El, .052*mu, .04, 'skin', up, .03);
    E([lerp(S[0],El[0],.5), lerp(S[1],El[1],.5), .02], [.04*mu,.085,.042*mu], 'skin', up, .03, s*ARM_A);
    E([lerp(S[0],El[0],.42)+s*.004, lerp(S[1],El[1],.42), -.018], [.041*mu,.095,.04*mu], 'skin', up, .03, s*ARM_A);
    E([El[0], El[1]+.006, -.016], [.026,.03,.024], 'skin', up+1, .02);
    C(El, W, .046*mu, .026, 'skin', up+1, .03);
    E([lerp(El[0],W[0],.26), lerp(El[1],W[1],.26), .008], [.047*mu,.085,.04*mu], 'skin', up+1, .03, s*ARM_A);
    E([lerp(El[0],W[0],.9), lerp(El[1],W[1],.9), .012], [.03,.03,.022], 'skin', up+1, .015, s*ARM_A);
    const hc = [W[0]+d[0]*.075, W[1]+d[1]*.075, W[2]+.004];
    const gl = o.gloves || (o.leadGlove && s > 0) ? 'glove' : 'skin';
    E(hc, [.023,.085,.046], gl, up+2, .02, s*ARM_A);
    C([W[0]+d[0]*.02, W[1]+d[1]*.02, W[2]+.03], [W[0]+d[0]*.075, W[1]+d[1]*.075, W[2]+.058], .014, .011, gl, up+2, .015);
    if (o.leadGlove && s > 0) E([W[0]+d[0]*.01, W[1]+d[1]*.01, W[2]+.004], [.03,.018,.036], 'glove', up+2, .015, s*ARM_A);
  }
  /* legs */
  for (const s of [-1,1]){ const k = s < 0 ? 'R' : 'L', H = J[k+'_thigh'], Kn = J[k+'_shin'], A = J[k+'_foot'], th = s < 0 ? 14 : 11;
    C(H, Kn, .09*b, .053, 'skin', th, .05);
    E([s*.105*b,.74,.03], [.072*mu*b,.16,.07*mu], 'skin', th, .04);
    E([s*.1*b,.75,-.03], [.06*b,.15,.06], 'skin', th, .04);
    C(Kn, A, .052, .031, 'skin', th+1, .03);
    E([s*.11*b,.35,-.028], [.05*mu,.1,.052*mu], 'skin', th+1, .03);
    /* shoe: rounded heel, a toe box that narrows and drops toward the front, and a flat sole */
    E([s*.11*b,.052,-.035], [.045,.047,.06], 'shoe', th+2, .02);
    C([s*.111*b,.048,.0], [s*.116*b,.034,.15], .046, .03, 'shoe', th+2, .03);
    B([s*.113*b,.017,.05], [.047,.015,.127], .01, 'belt', th+2, .008);
    for (let i=0;i<3;i++) E([s*.114*b,.077 - i*.009,.05 + i*.022], [.018,.004,.006], 'sock', th+2, .004);
  }
  return {P, J};
}
/* uniform pieces, added as shells around the body */
function outfitPrims(o, P, J){
  const b = o.build || 1;
  const E = (c, r, tag, bone, k=.03, rot) => P.push({f:(x,y,z) => sdEll(x,y,z,c,r,rot), tag, bone, k});
  const C = (a, c2, r1, r2, tag, bone, k=.03) => P.push({f:(x,y,z) => sdRoundCone(x,y,z,a,c2,r1,r2), tag, bone, k});
  const st = o.style;
  if (st === 'football'){
    E([0,1.43,-.008], [.29*b,.11,.175*b], 'top', 2, .07);
    for (const s of [-1,1]) E([s*.245*b,1.465,0], [.115*b,.065,.135*b], 'top', 2, .04);
    E([0,1.27,.005], [.19*b,.18,.13*b], 'top', 2, .06);
    E([0,1.1,.01], [.15*b,.13,.11*b], 'top', 1, .06);
    for (const s of [-1,1]){ const k = s < 0 ? 'R' : 'L', S = J[k+'_up'], d = dA(s), up = s < 0 ? 8 : 5; C([S[0]+s*.03, S[1]+.01, 0], [S[0]+d[0]*.14, S[1]+d[1]*.14, .005], .085*b, .07*b, 'top', up, .03); }
    E([0,.97,-.004], [.168*b,.115,.118*b], 'bottom', 0, .05);
    for (const s of [-1,1]){ const k = s < 0 ? 'R' : 'L', H = J[k+'_thigh'], Kn = J[k+'_shin'], th = s < 0 ? 14 : 11;
      C(H, [Kn[0], Kn[1]-.03, Kn[2]], .102*b, .066, 'bottom', th, .04); E([s*.11*b,.72,.05], [.06*b,.11,.04], 'bottom', th, .03); E([Kn[0], Kn[1], Kn[2]+.035], [.055,.06,.04], 'bottom', th+1, .03);
      C([Kn[0], Kn[1]-.06, Kn[2]], J[k+'_foot'], .058, .036, 'sock', th+1, .02); }
  } else if (st === 'hoops'){
    E([0,1.33,.006], [.181*b,.165,.118*b], 'top', 2, .03);
    E([0,1.29,-.035], [.193*b,.16,.1*b], 'top', 2, .04);
    E([0,1.14,.014], [.146*b,.15,.104*b], 'top', 1, .05);
    E([0,.98,-.004], [.176*b,.12,.125*b], 'bottom', 0, .05);
    for (const s of [-1,1]){ const k = s < 0 ? 'R' : 'L', H = J[k+'_thigh'], Kn = J[k+'_shin'], th = s < 0 ? 14 : 11;
      C([H[0]+s*.01, H[1], H[2]], [Kn[0]+s*.012, Kn[1]+.07, Kn[2]], .118*b, .108*b, 'bottom', th, .04);
      C([Kn[0], Kn[1]-.25, Kn[2]-.01], [J[k+'_foot'][0], J[k+'_foot'][1]+.02, J[k+'_foot'][2]], .042, .035, 'sock', th+1, .015); }
  } else if (st === 'golf'){
    E([0,1.33,.006], [.192*b,.172,.124*b], 'top', 2, .03);
    E([0,1.29,-.035], [.2*b,.168,.105*b], 'top', 2, .04);
    E([0,1.13,.014], [.15*b,.16,.108*b], 'top', 1, .05);
    for (const s of [-1,1]){ const k = s < 0 ? 'R' : 'L', S = J[k+'_up'], d = dA(s), up = s < 0 ? 8 : 5;
      C([S[0], S[1]+.004, 0], [S[0]+d[0]*.16, S[1]+d[1]*.16, .008], .064*b, .051*b, 'sleeve', up, .025);
      C([S[0]+d[0]*.15, S[1]+d[1]*.15, .008], [S[0]+d[0]*.168, S[1]+d[1]*.168, .008], .053*b, .053*b, 'sleeve', up, .006); }
    /* the shirt covers the tops of the shoulders (traps) right up to the collar */
    for (const s of [-1,1]) C([0,1.512,-.025], [s*.16*b,1.465,-.012], .052, .044, 'top', 2, .03);
    /* polo collar: a thin band round the back of the neck, folded points at the front, a short placket */
    C([-.05,1.512,-.03], [.05,1.512,-.03], .04, .04, 'collar', 3, .012);
    for (const s of [-1,1]){ C([s*.055,1.505,-.012], [s*.036,1.49,.052], .022, .014, 'collar', 3, .012); E([s*.026,1.478,.075], [.026,.018,.008], 'collar', 2, .008, s*.5); }
    E([0,1.43,.104], [.012,.05,.006], 'collar', 2, .006);
    E([0,.975,-.004], [.166*b,.11,.116*b], 'bottom', 0, .04);
    E([0,1.0,-.004], [.171*b,.02,.121*b], 'belt', 0, .006); E([0,1.0,.118*b], [.022,.017,.006], 'buckle', 0, .004);
    for (const s of [-1,1]){ const k = s < 0 ? 'R' : 'L', H = J[k+'_thigh'], Kn = J[k+'_shin'], A = J[k+'_foot'], th = s < 0 ? 14 : 11;
      C(H, Kn, .1*b, .066, 'bottom', th, .04); C(Kn, [A[0], A[1]+.05, A[2]], .066, .055, 'bottom', th+1, .02); }
  }
}

/* which uniform piece covers a surface point: by bone + height, so muscles never poke through as skin */
function region(style, p, prim, J){
  if (prim.tag !== 'skin') return prim.tag;
  const [x, y, z] = p, bone = prim.bone, ax = Math.abs(x);
  const armT = (k) => { const S = J[k+'_up'], E = J[k+'_fore']; const dx = E[0]-S[0], dy = E[1]-S[1]; return ((x-S[0])*dx + (y-S[1])*dy)/(dx*dx + dy*dy); };
  const side = x < 0 ? 'R' : 'L', knee = J[side+'_shin'][1];
  if (style === 'hoops'){
    if (bone <= 2 && bone !== 3){ if (y < 1.02) return 'bottom'; if (y > 1.47 || (ax > .145 && y > 1.36)) return 'skin'; return 'top'; }
    if ((bone === 11 || bone === 14) && y > knee + .06) return 'bottom';
    if ((bone === 12 || bone === 15) && y < .3) return 'sock';
  } else if (style === 'football'){
    if (bone <= 2){ if (y < 1.03) return 'bottom'; if (y > 1.5) return 'skin'; return 'top'; }
    if ((bone === 5 || bone === 8) && armT(side) < .45) return 'top';
    if (bone === 11 || bone === 14) return 'bottom';
    if (bone === 12 || bone === 15) return y > knee - .07 ? 'bottom' : 'sock';
  } else if (style === 'golf'){
    if (bone <= 2){ if (y < 1.02) return 'bottom'; if (y > 1.5) return 'skin'; return 'top'; }
    if ((bone === 5 || bone === 8) && armT(side) < .5) return 'sleeve';
    if (bone === 11 || bone === 14 || ((bone === 12 || bone === 15) && y > .1)) return 'bottom';
  }
  return 'skin';
}

/* ---------- surface nets ---------- */
function mesh(prims, h, bmin, bmax){
  const subs = prims.filter(p => p.sub), adds = prims.filter(p => !p.sub);
  const sdf = (x, y, z) => { let d = 1e9; for (const p of adds){ const v = p.f(x,y,z); d = d > 5 ? v : smin(d, v, p.k); } for (const p of subs) d = Math.max(d, p.f(x,y,z) + 0); return d; };
  const tagAt = (x, y, z) => { let best = 1e9, bp = null; for (const p of adds){ const v = p.f(x,y,z); if (v < best){ best = v; bp = p; } } return bp; };
  const nx = Math.ceil((bmax[0]-bmin[0])/h)+1, ny = Math.ceil((bmax[1]-bmin[1])/h)+1, nz = Math.ceil((bmax[2]-bmin[2])/h)+1;
  const F = new Float32Array(nx*ny*nz), id = (i,j,k) => i + nx*(j + ny*k);
  for (let k=0;k<nz;k++) for (let j=0;j<ny;j++) for (let i=0;i<nx;i++) F[id(i,j,k)] = sdf(bmin[0]+i*h, bmin[1]+j*h, bmin[2]+k*h);
  const cell = new Int32Array(nx*ny*nz).fill(-1), pos = [];
  const E12 = [[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];
  for (let k=0;k<nz-1;k++) for (let j=0;j<ny-1;j++) for (let i=0;i<nx-1;i++){
    const c = []; let neg = 0;
    for (let n=0;n<8;n++){ const v = F[id(i+(n&1), j+((n>>1)&1), k+((n>>2)&1))]; c.push(v); if (v < 0) neg++; }
    if (neg === 0 || neg === 8) continue;
    let sx = 0, sy = 0, sz = 0, m = 0;
    for (const [a, b2] of E12){ const va = c[a], vb = c[b2]; if ((va < 0) === (vb < 0)) continue; const t = va/(va - vb);
      sx += (a&1) + ((b2&1) - (a&1))*t; sy += ((a>>1)&1) + (((b2>>1)&1) - ((a>>1)&1))*t; sz += ((a>>2)&1) + (((b2>>2)&1) - ((a>>2)&1))*t; m++; }
    cell[id(i,j,k)] = pos.length/3; pos.push(bmin[0]+(i+sx/m)*h, bmin[1]+(j+sy/m)*h, bmin[2]+(k+sz/m)*h);
  }
  const idx = [];
  const quad = (a, b2, c2, d, flip) => { if (a<0||b2<0||c2<0||d<0) return; if (flip) idx.push(a,b2,c2, a,c2,d); else idx.push(a,c2,b2, a,d,c2); };
  for (let k=1;k<nz-1;k++) for (let j=1;j<ny-1;j++) for (let i=1;i<nx-1;i++){
    const v0 = F[id(i,j,k)] < 0;
    if (v0 !== (F[id(i+1,j,k)] < 0)) quad(cell[id(i,j-1,k-1)], cell[id(i,j,k-1)], cell[id(i,j,k)], cell[id(i,j-1,k)], v0);
    if (v0 !== (F[id(i,j+1,k)] < 0)) quad(cell[id(i-1,j,k-1)], cell[id(i-1,j,k)], cell[id(i,j,k)], cell[id(i,j,k-1)], v0);
    if (v0 !== (F[id(i,j,k+1)] < 0)) quad(cell[id(i-1,j-1,k)], cell[id(i,j-1,k)], cell[id(i,j,k)], cell[id(i-1,j,k)], v0);
  }
  /* project onto the surface, take normals from the field gradient */
  const nrm = new Float32Array(pos.length), e = h*.25;
  for (let v=0; v<pos.length; v+=3){ let x = pos[v], y = pos[v+1], z = pos[v+2];
    for (let it=0; it<2; it++){ const d = sdf(x,y,z), gx = sdf(x+e,y,z) - sdf(x-e,y,z), gy = sdf(x,y+e,z) - sdf(x,y-e,z), gz = sdf(x,y,z+e) - sdf(x,y,z-e), gl = Math.hypot(gx,gy,gz) || 1;
      x -= d*gx/gl; y -= d*gy/gl; z -= d*gz/gl; if (it === 1){ nrm[v] = gx/gl; nrm[v+1] = gy/gl; nrm[v+2] = gz/gl; } }
    pos[v] = x; pos[v+1] = y; pos[v+2] = z; }
  return {pos: new Float32Array(pos), nrm, idx, tagAt, sdf};
}

/* ---------- skin weights ---------- */
function segDist(p, a, b){ const abx = b[0]-a[0], aby = b[1]-a[1], abz = b[2]-a[2], t = clamp(((p[0]-a[0])*abx + (p[1]-a[1])*aby + (p[2]-a[2])*abz)/(abx*abx + aby*aby + abz*abz), 0, 1);
  return Math.hypot(p[0]-a[0]-abx*t, p[1]-a[1]-aby*t, p[2]-a[2]-abz*t); }
function weights(pos, tagOf, S){
  const n = pos.length/3, si = new Uint16Array(n*4), sw = new Float32Array(n*4);
  for (let v=0; v<n; v++){ const p = [pos[v*3], pos[v*3+1], pos[v*3+2]], prim = tagOf[v], cand = [...ADJ[prim.bone]];
    let ds = cand.map(bi => segDist(p, S[bi][0], S[bi][1])); const dm = Math.min(...ds);
    /* round the shoulder the chest and upper arm share the skin over a wider band, so a raised arm bends the
       shoulder smoothly instead of pinching it (the "warped" look at the top of the swing) */
    const dSh = Math.min(Math.hypot(p[0]-S[5][0][0], p[1]-S[5][0][1], p[2]-S[5][0][2]), Math.hypot(p[0]-S[8][0][0], p[1]-S[8][0][1], p[2]-S[8][0][2]));
    const shB = (prim.bone === 2 || prim.bone === 5 || prim.bone === 8) ? Math.max(0, 1 - dSh/.13) : 0, sg = .035 + .05*shB, bias = 1.6 - .5*shB;
    /* the trunk (hips, spine, chest) shares its skin over a wide band, so a big shoulder turn spreads up the
       whole torso instead of pinching the waist like a twisted wrapper */
    const trunk = prim.bone <= 2, sgT = .22;
    let w = cand.map((bi, i) => Math.exp(-(((ds[i] - dm)/(trunk && bi <= 2 ? sgT : sg))**2)) * (bi === prim.bone ? (trunk ? 1.15 : bias) : 1));
    const order = w.map((x, i) => i).sort((a, b) => w[b] - w[a]).slice(0, 4), tot = order.reduce((s, i) => s + w[i], 0);
    order.forEach((oi, k) => { si[v*4+k] = cand[oi]; sw[v*4+k] = w[oi]/tot; }); }
  return {si, sw};
}

/* ---------- materials ---------- */
let FABRIC_N = null;
function fabricNormal(){ if (FABRIC_N) return FABRIC_N; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), im = g.createImageData(128, 128);
  for (let y=0;y<128;y++) for (let x=0;x<128;x++){ const a = Math.sin(x*Math.PI/4)*.5, b2 = Math.sin(y*Math.PI/4 + (Math.floor(x/8)%2)*Math.PI)*.5, i = (y*128+x)*4;
    im.data[i] = 128 + a*60; im.data[i+1] = 128 + b2*60; im.data[i+2] = 255; im.data[i+3] = 255; }
  g.putImageData(im, 0, 0); FABRIC_N = new THREE.CanvasTexture(c); FABRIC_N.wrapS = FABRIC_N.wrapT = THREE.RepeatWrapping; FABRIC_N.repeat.set(40, 40); return FABRIC_N; }
export function fabricMat(color, o = {}){ return new THREE.MeshPhysicalMaterial({color, roughness:o.rough ?? .72, metalness:0, sheen:o.sheen ?? .6, sheenRoughness:.6, sheenColor:new THREE.Color(color).lerp(new THREE.Color('#ffffff'), .35), normalMap:fabricNormal(), normalScale:new THREE.Vector2(.25, .25)}); }
export function skinMat(color){ return new THREE.MeshPhysicalMaterial({color, roughness:.5, metalness:0, sheen:.35, sheenRoughness:.5, sheenColor:new THREE.Color('#ff9a7a'), clearcoat:.12, clearcoatRoughness:.5}); }
let BODYMAT = null;
function bodyMat(){ if (BODYMAT) return BODYMAT;
  const m = new THREE.MeshPhysicalMaterial({vertexColors:true, roughness:1, metalness:0, sheen:.22, sheenRoughness:.55, sheenColor:new THREE.Color('#ffd9c8'), normalMap:fabricNormal(), normalScale:new THREE.Vector2(.3,.3), clearcoat:.08, clearcoatRoughness:.5});
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 surf;\nvarying vec2 vSurf;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vSurf;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * vSurf.x;')
      .replace('#include <normal_fragment_maps>', 'vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0; mapN.xy *= normalScale * vSurf.y; normal = normalize( tbn * mapN );'); };
  BODYMAT = m; return m; }
export function glossMat(color, o = {}){ return new THREE.MeshPhysicalMaterial({color, roughness:o.rough ?? .25, metalness:o.metal ?? 0, clearcoat:o.coat ?? 1, clearcoatRoughness:.06}); }

/* ---------- build a body template (geometry + bind data), cached per style/build/res ---------- */
const CACHE = new Map();
/* Building a body is the slow part of starting a game, so finished bodies are also kept on the device (IndexedDB),
   tagged with this file's version: the next start reuses them, and any change to this file rebuilds them once. */
const BODY_VER = (() => { try { return new URL(import.meta.url).searchParams.get('v') || 'dev'; } catch(e){ return 'dev'; } })(), STORED = new Map();
function bodyDB(){ return new Promise((res, rej) => { if (!self.indexedDB) return rej(); const r = indexedDB.open('pocketread-bodies', 1); r.onupgradeneeded = () => r.result.createObjectStore('t', {keyPath:'key'}); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
/* pack: optional folder of pre-made bodies (bodies.json + bodies.bin) for this athlete.js version, used when present */
async function loadPack(pack){ try { const J = await (await fetch(pack + 'bodies.json')).json(); if (!J || J.ver !== BODY_VER || J.bodies.every(b => STORED.has(b.key))) return;
    const buf = await (await fetch(pack + 'bodies.bin')).arrayBuffer(), T = {Float32Array, Int8Array, Uint8Array, Uint16Array, Uint32Array}, get = r => new T[r.t](buf, r.o, r.n);
    for (const b of J.bodies){ if (STORED.has(b.key)) continue; const pos = get(b.pos), n = pos.length/3, nq = get(b.nrm), nrm = new Float32Array(n*3), uv = new Float32Array(n*2), sq = get(b.sw), sw = new Float32Array(sq.length), rq = get(b.rw), rw = new Float32Array(rq.length), NK = b.keys.length;
      for (let i=0;i<nrm.length;i+=3){ const x = nq[i]/127, y = nq[i+1]/127, z = nq[i+2]/127, l = Math.hypot(x, y, z) || 1; nrm[i] = x/l; nrm[i+1] = y/l; nrm[i+2] = z/l; }
      for (let v=0; v<n; v++){ uv[v*2] = (Math.atan2(pos[v*3], pos[v*3+2])/Math.PI + 1)*.5; uv[v*2+1] = pos[v*3+1]*.55;
        let s = 0; for (let k=0;k<4;k++) s += sq[v*4+k]; for (let k=0;k<4;k++) sw[v*4+k] = s ? sq[v*4+k]/s : (k ? 0 : 1);
        let t = 0; for (let k=0;k<NK;k++) t += rq[v*NK+k]; for (let k=0;k<NK;k++) rw[v*NK+k] = t ? rq[v*NK+k]/t : 0; }
      STORED.set(b.key, {pos, nrm, uv, si:Uint16Array.from(get(b.si)), sw, idx:get(b.idx), J:b.J, keys:b.keys, reg:get(b.reg), rw, chestZ:b.chestZ, backZ:b.backZ}); } } catch(e){} }
export async function primeBodies(pack){ if (pack) await loadPack(pack); try { const db = await Promise.race([bodyDB(), new Promise((_, no) => setTimeout(no, 1500))]);
    const all = await new Promise((res, rej) => { const q = db.transaction('t').objectStore('t').getAll(); q.onsuccess = () => res(q.result || []); q.onerror = () => rej(q.error); });
    const old = []; for (const e of all){ if (e.ver === BODY_VER) STORED.set(e.key, e.data); else old.push(e.key); }
    if (old.length){ const st = db.transaction('t', 'readwrite').objectStore('t'); for (const k of old) st.delete(k); } } catch(e){} }
function saveBody(key, data){ bodyDB().then(db => { db.transaction('t', 'readwrite').objectStore('t').put({key, ver:BODY_VER, data}); }).catch(() => {}); }
function bodyFrom(d){ const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(d.nrm, 3)); g.setAttribute('uv', new THREE.BufferAttribute(d.uv, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(d.si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(d.sw, 4)); g.setIndex(new THREE.BufferAttribute(d.idx, 1));
  g.computeBoundingSphere(); g.boundingSphere.radius += .4;
  return {geo:g, J:d.J, keys:d.keys, reg:d.reg, rw:d.rw, chestZ:d.chestZ, backZ:d.backZ, headTopY:1.83}; }
export function bodyTemplate(o){
  const key = JSON.stringify([o.style, o.build, o.muscle, o.gloves, o.leadGlove, o.res]);
  if (CACHE.has(key)) return CACHE.get(key);
  if (STORED.has(key)){ try { const T = bodyFrom(STORED.get(key)); CACHE.set(key, T); return T; } catch(e){} }
  const {P, J} = bodyPrims(o); outfitPrims(o, P, J);
  const h = o.res || .016, m = mesh(P, h, [-.5, -.01, -.24], [.5, 1.86, .28]);
  const S = segs(J), n = m.pos.length/3, tagOf = new Array(n);
  for (let v=0; v<n; v++) tagOf[v] = m.tagAt(m.pos[v*3], m.pos[v*3+1], m.pos[v*3+2]);
  const {si, sw} = weights(m.pos, tagOf, S);
  /* per-vertex region (skin / top / bottom / ...) stored as an index; colours are filled per athlete */
  const KEYS = ['skin','top','bottom','sock','shoe','glove','lip','collar','sleeve','belt','buckle'], reg = new Uint8Array(n);
  for (let v=0; v<n; v++){ const r = region(o.style, [m.pos[v*3], m.pos[v*3+1], m.pos[v*3+2]], tagOf[v], J); reg[v] = Math.max(0, KEYS.indexOf(r)); }
  /* soften region seams: per-vertex region weights, smoothed twice over mesh neighbours */
  const NK = KEYS.length; let rw = new Float32Array(n*NK); for (let v=0; v<n; v++) rw[v*NK + reg[v]] = 1;
  const nb = Array.from({length:n}, () => []); for (let t=0; t<m.idx.length; t+=3){ const a = m.idx[t], b2 = m.idx[t+1], c = m.idx[t+2]; nb[a].push(b2, c); nb[b2].push(a, c); nb[c].push(a, b2); }
  for (let it=0; it<2; it++){ const nw = new Float32Array(n*NK); for (let v=0; v<n; v++){ const L = nb[v]; for (let k=0;k<NK;k++){ let sum = rw[v*NK+k]*L.length*.5; for (const u of L) sum += rw[u*NK+k]; nw[v*NK+k] = sum/(L.length*1.5 || 1); } } rw = nw; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.nrm, 3));
  const uv = new Float32Array(n*2); for (let v=0; v<n; v++){ uv[v*2] = (Math.atan2(m.pos[v*3], m.pos[v*3+2])/Math.PI + 1)*.5; uv[v*2+1] = m.pos[v*3+1]*.55; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  g.setIndex(m.idx);
  g.computeBoundingSphere(); g.boundingSphere.radius += .4;
  /* where the chest and back surfaces are, for number decals */
  const surf = (x, y, dir) => { let z = dir*.05; for (let i=0;i<120;i++){ if (m.sdf(x, y, z) > 0) break; z += dir*.0025; } return z; };
  const T = {geo:g, J, keys:KEYS, reg, rw, chestZ:surf(0, 1.33, 1), backZ:surf(0, 1.34, -1), headTopY:1.83};
  CACHE.set(key, T);
  { const ix = g.index.array, idx = ix instanceof Uint32Array || ix instanceof Uint16Array ? ix : (n > 65535 ? new Uint32Array(ix) : new Uint16Array(ix));
    saveBody(key, {pos:Float32Array.from(m.pos), nrm:Float32Array.from(m.nrm), uv, si:Uint16Array.from(si), sw:Float32Array.from(sw), idx, J, keys:KEYS, reg, rw, chestZ:T.chestZ, backZ:T.backZ}); }
  return T;
}

/* ---------- athlete instance ---------- */
function makeBones(J){
  const bones = BONES.map(n => { const b = new THREE.Bone(); b.name = n; return b; });
  BONES.forEach((n, i) => { const p = J[n], pp = PARENT[i] >= 0 ? J[BONES[PARENT[i]]] : [0,0,0]; bones[i].position.set(p[0]-pp[0], p[1]-pp[1], p[2]-pp[2]); if (PARENT[i] >= 0) bones[PARENT[i]].add(bones[i]); });
  return bones; }
function curvedPlane(w, hgt, R){ const g = new THREE.PlaneGeometry(w, hgt, 10, 1), p = g.attributes.position; for (let i=0;i<p.count;i++){ const x = p.getX(i); p.setZ(i, -x*x/(2*R)); } g.computeVertexNormals(); return g; }

export class Athlete {
  /* o: {style, build, muscle, h (height m), skin, top, bottom, sock, shoe, glove, collar, numTex (CanvasTexture), hair:{style,color}, res, lowRes} */
  constructor(o){
    this.o = o; const T = bodyTemplate(o); this.T = T;
    this.root = new THREE.Group(); this.root.scale.setScalar((o.h || 1.9)/1.9);
    this.bones = makeBones(T.J); this.B = Object.fromEntries(BONES.map((n, i) => [n, this.bones[i]]));
    /* one physical material; colour, roughness, sheen and fabric weave come per vertex */
    const KC = {skin:o.skin, top:o.top || '#ffffff', bottom:o.bottom || '#222222', sock:o.sock || '#ffffff', shoe:o.shoe || '#111111', glove:o.glove || '#222222', lip:'#' + new THREE.Color(o.skin).multiplyScalar(.72).lerp(new THREE.Color('#8a3b32'), .35).getHexString(), collar:o.collar || o.top || '#ffffff', sleeve:o.sleeve || o.top || '#ffffff', belt:o.belt || '#1c1c1f', buckle:'#c9ccd1'};
    const KR = {skin:.48, top:.74, bottom:o.style === 'golf' ? .7 : .6, sock:.86, shoe:.32, glove:.55, lip:.4, collar:.74, sleeve:.74, belt:.38, buckle:.22}, KF = {skin:0, top:1, bottom:1, sock:1, shoe:0, glove:.6, lip:0, collar:1, sleeve:1, belt:.15, buckle:0};
    const n = T.reg.length, col = new Float32Array(n*3), sp = new Float32Array(n*2), c = new THREE.Color();
    const NK = T.keys.length, KCl = T.keys.map(k => new THREE.Color(KC[k]));
    for (let v=0; v<n; v++){ let r = 0, gg = 0, bb = 0, ro = 0, fa = 0; for (let k=0;k<NK;k++){ const w = T.rw[v*NK+k]; if (!w) continue; const kk = T.keys[k]; r += KCl[k].r*w; gg += KCl[k].g*w; bb += KCl[k].b*w; ro += KR[kk]*w; fa += KF[kk]*w; }
      const ws = T.rw[v*NK], P0 = T.geo.attributes.position.array, px = P0[v*3], py = P0[v*3+1], pz = P0[v*3+2];
      if (ws > .5 && py > 1.55){ const ch = Math.exp(-(((Math.abs(px) - .052)/.026)**2 + ((py - 1.672)/.022)**2)) * (pz > .03 ? 1 : 0), no = Math.exp(-((px/.014)**2 + ((py - 1.68)/.02)**2)) * (pz > .085 ? 1 : 0), ea = Math.abs(px) > .072 ? .6 : 0;
        const flush = (ch*.5 + no*.4 + ea*.3)*ws; r *= 1 + flush*.09; gg *= 1 - flush*.05; bb *= 1 - flush*.06;
        if (o.stubble && py < 1.648 && pz > -.02){ const st = o.stubble*ws*(py > 1.6 ? 1 : .5); r *= 1 - st*.16; gg *= 1 - st*.15; bb *= 1 - st*.12; } }
      col[v*3] = r; col[v*3+1] = gg; col[v*3+2] = bb; sp[v*2] = ro; sp[v*2+1] = fa; }
    const geo = new THREE.BufferGeometry(); for (const k of ['position','normal','uv','skinIndex','skinWeight']) geo.setAttribute(k, T.geo.getAttribute(k));
    geo.setIndex(T.geo.index); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('surf', new THREE.BufferAttribute(sp, 2)); geo.boundingSphere = T.geo.boundingSphere;
    this.colors = col; this.geo = geo;
    const mesh = new THREE.SkinnedMesh(geo, bodyMat());
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = true;
    mesh.add(this.bones[0]); mesh.bind(new THREE.Skeleton(this.bones));
    this.mesh = mesh; this.root.add(mesh);
    /* eyes */
    const eyeG = new THREE.SphereGeometry(.0112, 14, 10), white = new THREE.MeshPhysicalMaterial({color:'#f1ece4', roughness:.15, clearcoat:1}), iris = new THREE.MeshStandardMaterial({color:o.eye || '#2a1a10', roughness:.2});
    for (const s of [-1,1]){ const e = new THREE.Mesh(eyeG, white); e.position.set(s*.034, 1.702 - T.J.head[1], .0845 - T.J.head[2]); const ir = new THREE.Mesh(new THREE.CircleGeometry(.0052, 16), iris); ir.position.z = .011; e.add(ir); this.B.head.add(e);
      const br = new THREE.Mesh(new THREE.CapsuleGeometry(.0045, .03, 3, 6), new THREE.MeshStandardMaterial({color:o.hair?.color || '#1a120c', roughness:.8})); br.rotation.z = Math.PI/2 + s*.12; br.position.set(s*.035, 1.722 - T.J.head[1], .099 - T.J.head[2]); this.B.head.add(br); }
    if (o.hair && o.hair.style !== 'bald') this.B.head.add(hairMesh(o.hair, T.J.head));
    /* numbers */
    if (o.numTex){ const nm = new THREE.MeshStandardMaterial({map:o.numTex, transparent:true, roughness:.6, polygonOffset:true, polygonOffsetFactor:-2, depthWrite:false});
      const f = new THREE.Mesh(curvedPlane(.24, .22, .2*(o.build||1)), nm); f.position.set(0, 1.33 - T.J.chest[1], T.chestZ + .005); this.B.chest.add(f);
      const bk = new THREE.Mesh(curvedPlane(.28, .26, .22*(o.build||1)), nm); bk.rotation.y = Math.PI; bk.position.set(0, 1.34 - T.J.chest[1], T.backZ - .005); this.B.chest.add(bk); this.numMeshes = [f, bk]; }
    this.attach = {};
    this._q = new THREE.Quaternion(); this._v = new THREE.Vector3(); this._v2 = new THREE.Vector3();
  }
  /* pose: {x,y,z,yaw, fall, hips:[pitch,yaw,roll], spine:[...], chest:[...], head:[pitch,yaw], legs:[{th,kb,ab,out,ank},{...}] (R, L), arms:[{t:[x,y,z] chest-local, pole:[...], wrist, roll},{...}] (R, L)} */
  pose(p){
    const r = this.root, B = this.B, e = new THREE.Euler();
    r.position.set(p.x || 0, p.y || 0, p.z || 0); r.rotation.set(p.fall || 0, p.yaw || 0, p.side || 0, 'YXZ');
    B.hips.position.set(p.sway || 0, .95 + (p.hipY || 0), 0);
    const ang = (bone, a) => { a = a || [0,0,0]; bone.rotation.set(a[0] || 0, a[1] || 0, a[2] || 0, 'YXZ'); };
    ang(B.hips, p.hips); ang(B.spine, p.spine); ang(B.chest, p.chest); ang(B.neck, p.head ? [p.head[0]*.35, p.head[1]*.35, 0] : null); ang(B.head, p.head ? [p.head[0]*.65, p.head[1]*.65, p.head[2] || 0] : null);
    const legs = p.legs || [];
    [['R',0],['L',1]].forEach(([k, i]) => { const L = legs[i] || {}, s = k === 'R' ? -1 : 1, th = L.th || 0, kb = L.kb ?? .08;
      B[k+'_thigh'].rotation.set(th, s*(L.out || 0), s*(L.ab || 0), 'YXZ'); B[k+'_shin'].rotation.set(kb, 0, 0); B[k+'_foot'].rotation.set(L.ank ?? -(th + kb)*.9, 0, 0); });
    r.updateMatrixWorld(true);
    const arms = p.arms || [];
    [['R',0],['L',1]].forEach(([k, i]) => this.ik(k, arms[i]));
  }
  ik(k, A){
    const B = this.B, s = k === 'R' ? -1 : 1, up = B[k+'_up'], fo = B[k+'_fore'], hd = B[k+'_hand'], chest = B.chest;
    if (!A){ up.rotation.set(0,0,0); fo.rotation.set(-.15,0,0); hd.rotation.set(0,0,0); up.updateMatrixWorld(true); return; }
    const sc = this.root.scale.x, S = up.getWorldPosition(new THREE.Vector3()), T = chest.localToWorld(new THREE.Vector3(...A.t));
    const pole = new THREE.Vector3(...(A.pole || [s*.6, -.3, -.7])).applyQuaternion(chest.getWorldQuaternion(this._q)).normalize();
    const a = .29*sc, c = .265*sc; let dv = T.clone().sub(S), d = dv.length(); const dir = dv.normalize(); d = clamp(d, .05, (a + c)*.999);
    const ca = clamp((a*a + d*d - c*c)/(2*a*d), -1, 1), sa = Math.sqrt(1 - ca*ca), pp = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
    const El = S.clone().addScaledVector(dir, a*ca).addScaledVector(pp, a*sa), W = S.clone().addScaledVector(dir, d);
    /* aim each arm bone AND keep its twist: the elbow's bend direction is carried to where the pole asks for it.
       (Aiming by the shortest rotation alone let the upper arm spin about its own length, which wrung the shoulder.) */
    this.aimTwist(up, fo.position, El.clone().sub(S), pp);
    up.updateMatrixWorld(true);
    this.aimTwist(fo, hd.position, W.clone().sub(El), pp);
    fo.updateMatrixWorld(true);
    hd.rotation.set(A.wrist || 0, A.roll || 0, A.dev || 0); hd.updateMatrixWorld(true);
  }
  aimTwist(bone, restChild, worldDir, worldPole){
    const pq = bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
    const w = worldDir.clone().normalize().applyQuaternion(pq), r = restChild.clone().normalize();
    const pw = worldPole.clone().applyQuaternion(pq); pw.addScaledVector(w, -pw.dot(w)); const r0 = new THREE.Vector3(0, 0, -1); r0.addScaledVector(r, -r0.dot(r));
    if (pw.lengthSq() < 1e-8 || r0.lengthSq() < 1e-8){ bone.quaternion.setFromUnitVectors(r, w); return; }
    pw.normalize(); r0.normalize();
    const mR = new THREE.Matrix4().makeBasis(r, r0, new THREE.Vector3().crossVectors(r, r0)), mW = new THREE.Matrix4().makeBasis(w, pw, new THREE.Vector3().crossVectors(w, pw));
    bone.quaternion.setFromRotationMatrix(mW.multiply(mR.transpose())); }
  aimBone(bone, restChild, worldDir){
    const pq = bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
    const want = worldDir.clone().normalize().applyQuaternion(pq), rest = restChild.clone().normalize();
    bone.quaternion.setFromUnitVectors(rest, want);
  }
  handWorld(k, local = [0, -.08, .02]){ const hd = this.B[k+'_hand'], d = dA(k === 'R' ? -1 : 1); return hd.localToWorld(new THREE.Vector3(d[0]*.08 + local[0]*0, d[1]*.08, local[2])); }
}

/* ---------- hair ---------- */
const HAIRC = new Map();
function hairMesh(hr, headJ){
  const key = hr.style; let g = HAIRC.get(key);
  if (!g){ const P = [], cut = (x, y, z) => (1.69 + .058*clamp((z + .01)/.09, 0, 1) - .012*clamp(Math.abs(x)/.08, 0, 1) - .03*clamp(-z/.08, 0, 1)) - y;
    let f;
    if (hr.style === 'afro') f = (x,y,z) => smin(sdEll(x,y,z,[0,1.735,.0],[.128,.118,.13]), 1, .01);
    else if (hr.style === 'buzz') f = (x,y,z) => Math.max(sdEll(x,y,z,[0,1.713,.006],[.0815,.1005,.0965]), cut(x,y,z));
    else if (hr.style === 'long') f = (x,y,z) => Math.min(Math.max(sdEll(x,y,z,[0,1.71,.008],[.088,.112,.102]), cut(x,y,z)), sdEll(x,y,z,[0,1.6,-.07],[.085,.12,.04]));
    else if (hr.style === 'bun') f = (x,y,z) => Math.min(Math.max(sdEll(x,y,z,[0,1.707,.01],[.084,.108,.098]), cut(x,y,z)), sdEll(x,y,z,[0,1.79,-.06],[.04,.035,.04]));
    else f = (x,y,z) => Math.max(sdEll(x,y,z,[0,1.716,.004],[.085,.106,.1]), cut(x,y,z));
    P.push({f, tag:'hair', bone:4, k:.01});
    const m = mesh(P, .008, [-.16, 1.5, -.18], [.16, 1.9, .16]);
    g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.nrm, 3)); g.setIndex(m.idx); g.translate(-headJ[0], -headJ[1], -headJ[2]);
    HAIRC.set(key, g); }
  const hm = new THREE.Mesh(g, new THREE.MeshStandardMaterial({color:hr.color || '#15100c', roughness:.85, metalness:0}));
  hm.castShadow = true; return hm;
}
export {V, clamp, lerp, sdEll, sdRoundCone, smin, mesh as surfaceNets};
