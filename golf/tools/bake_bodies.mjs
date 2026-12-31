/* Pre-make the golf game's two body meshes so a first visit doesn't spend seconds building them.
   Writes golf/bodies/bodies.json + bodies.bin, tagged with the athlete.js version; the game uses them only
   when that version matches, and builds the bodies itself otherwise. Rerun after changing shared/athlete.js:
     node golf/tools/bake_bodies.mjs */
import {readFileSync, writeFileSync, mkdirSync} from 'fs'; import {createHash} from 'crypto'; import {dirname, join} from 'path'; import {fileURLToPath} from 'url';
const G = dirname(dirname(fileURLToPath(import.meta.url))), R = dirname(G), A = join(R, 'shared', 'athlete.js');
const ver = createHash('sha1').update(readFileSync(A)).digest('hex').slice(0, 8);
const {bodyTemplate} = await import('file://' + A + '?v=' + ver);
/* the bodies golf asks for: [style, build, muscle, gloves, leadGlove, res] */
const WANT = [['golf', 1, .9, null, true, .0115], ['golf', 1.03, .8, null, null, .0135]];
const parts = [], index = []; let off = 0;
const add = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - (off % 4)) % 4; if (pad){ parts.push(Buffer.alloc(pad)); off += pad; } parts.push(b); const r = {o:off, n:a.length, t:a.constructor.name}; off += b.length; return r; };
for (const [style, build, muscle, gloves, leadGlove, res] of WANT){
  const o = {style, build, muscle, gloves, leadGlove, res}, key = JSON.stringify([o.style, o.build, o.muscle, o.gloves, o.leadGlove, o.res]), T = bodyTemplate(o), g = T.geo, ix = g.index.array;
  /* packed small: normals as bytes, skin and region weights as bytes (renormalised on load), uv rebuilt from position */
  const q8 = (a, k) => Uint8Array.from(a, v => Math.round(Math.min(1, Math.max(0, v))*k)), nrm = Int8Array.from(g.attributes.normal.array, v => Math.round(Math.max(-1, Math.min(1, v))*127));
  const si = g.attributes.skinIndex.array; if (Math.max(...si) > 255) throw new Error('bone index over 255');
  index.push({key, J:T.J, keys:T.keys, chestZ:T.chestZ, backZ:T.backZ, pos:add(Float32Array.from(g.attributes.position.array)), nrm:add(nrm),
    si:add(Uint8Array.from(si)), sw:add(q8(g.attributes.skinWeight.array, 255)), idx:add(ix instanceof Uint16Array || ix instanceof Uint32Array ? ix : Uint32Array.from(ix)), reg:add(T.reg), rw:add(q8(T.rw, 255))}); }
mkdirSync(join(G, 'bodies'), {recursive:true});
writeFileSync(join(G, 'bodies', 'bodies.bin'), Buffer.concat(parts)); writeFileSync(join(G, 'bodies', 'bodies.json'), JSON.stringify({ver, bodies:index}));
console.log(`baked ${index.length} bodies for athlete.js ${ver}: ${(off/1e6).toFixed(2)} MB`);
