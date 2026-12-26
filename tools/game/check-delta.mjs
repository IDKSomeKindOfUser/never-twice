// Разности геометрии (mockups/game/delta.js): обратно байт в байт и правда жмётся лучше. node tools/game/check-delta.mjs
import fs from 'fs'; import zlib from 'zlib'; import { delta } from '../../mockups/game/delta.js';
const br = (b) => zlib.brotliCompressSync(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
let failed = 0;
for (const name of ['board.bin', 'board-labels-ru.bin']) {
  const file = fs.readFileSync(`mockups/game/assets/${name}`), raw = file[0] === 0x1f && file[1] === 0x8b ? zlib.gunzipSync(file) : file;
  const packed = delta(raw), back = delta(packed, true), same = Buffer.from(back).equals(raw), was = br(raw), now = br(packed);
  const ok = same && packed.length === raw.length && now < 0.7 * was; if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: обратно ${same ? 'байт в байт' : 'РАЗЛИЧАЕТСЯ'}, brotli ${was} → ${now}`);
}
process.exit(failed ? 1 : 0);
