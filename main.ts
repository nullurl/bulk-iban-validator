// Bulk IBAN checksum validator: one pass over the input bytes.
// For each line, spaces are skipped and a-z upper-cased on the fly;
// the rearranged number (body first, then the first four characters)
// is reduced mod 97 as its digits stream past, with no BigInt and
// no per-line string building. Answers go into one preallocated
// buffer, written once at the end.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inDir)[0];
const buf = readFileSync(inDir + '/' + name);
const n = buf.length;

// Byte -> value: '0'-'9' -> 0-9, 'A'-'Z' and 'a'-'z' -> 10-35,
// anything else (punctuation, bytes of a non-ASCII letter) -> -1.
const VAL = new Int8Array(256).fill(-1);
for (let d = 0; d < 10; d++) VAL[48 + d] = d;
for (let l = 0; l < 26; l++) {
  VAL[65 + l] = 10 + l;
  VAL[97 + l] = 10 + l;
}

// Worst case is an empty line: 1 input byte, 11 output bytes.
const out = Buffer.allocUnsafe(n * 11 + 16);
let o = 0;

// Per-line state. pos counts non-space characters; c1/c2 are the
// upper-case country bytes (0 while unset); head holds the values
// of the first four characters, replayed after the body; rem is
// the running remainder of the body; bad marks a line whose answer
// is already settled (XX INVALID when xx is set, else CC INVALID).
let pos = 0;
let c1 = 0;
let c2 = 0;
let h0 = 0;
let h1 = 0;
let h2 = 0;
let h3 = 0;
let rem = 0;
let bad = false;
let xx = false;

function emit() {
  if (xx || c2 === 0) {
    out[o++] = 88; // X
    out[o++] = 88;
    out[o++] = 32;
    out[o++] = 73; // INVALID\n
    out[o++] = 78;
    out[o++] = 86;
    out[o++] = 65;
    out[o++] = 76;
    out[o++] = 73;
    out[o++] = 68;
    out[o++] = 10;
  } else {
    let valid = false;
    if (!bad && pos >= 15) {
      let r = (rem * 100 + h0) % 97;
      r = (r * 100 + h1) % 97;
      r = (r * 10 + h2) % 97;
      r = (r * 10 + h3) % 97;
      valid = r === 1;
    }
    out[o++] = c1;
    out[o++] = c2;
    out[o++] = 32;
    if (valid) {
      out[o++] = 86; // VALID\n
      out[o++] = 65;
      out[o++] = 76;
      out[o++] = 73;
      out[o++] = 68;
      out[o++] = 10;
    } else {
      out[o++] = 73; // INVALID\n
      out[o++] = 78;
      out[o++] = 86;
      out[o++] = 65;
      out[o++] = 76;
      out[o++] = 73;
      out[o++] = 68;
      out[o++] = 10;
    }
  }
  pos = 0;
  c1 = 0;
  c2 = 0;
  rem = 0;
  bad = false;
  xx = false;
}

for (let i = 0; i < n; i++) {
  const b = buf[i];
  if (b === 10) {
    emit();
    continue;
  }
  if (b === 32) continue;
  if (bad) {
    // The answer is settled; jump straight to the line end with
    // the native search instead of walking the rest byte by byte.
    const nl = buf.indexOf(10, i);
    i = (nl === -1 ? n : nl) - 1;
    continue;
  }
  const v = VAL[b];
  if (pos === 0) {
    if (v >= 10) {
      c1 = v + 55;
      h0 = v;
    } else {
      xx = true;
      bad = true;
    }
  } else if (pos === 1) {
    if (v >= 10) {
      c2 = v + 55;
      h1 = v;
    } else {
      xx = true;
      bad = true;
    }
  } else if (pos === 2) {
    if (v >= 0 && v < 10) h2 = v;
    else bad = true;
  } else if (pos === 3) {
    if (v >= 0 && v < 10) h3 = v;
    else bad = true;
  } else if (pos >= 34) {
    bad = true; // a 35th character: longer than 34
  } else if (v < 0) {
    bad = true;
  } else if (v < 10) {
    rem = rem * 10 + v;
    if (rem > 1e13) rem %= 97;
  } else {
    // Letters contribute two digits. Reducing only past 1e13
    // keeps every intermediate exact (next step stays under
    // 1e15 + 35, well inside 2^53) while skipping most mods.
    rem = rem * 100 + v;
    if (rem > 1e13) rem %= 97;
  }
  pos++;
}
// A final line with no LF still gets its answer; a trailing LF
// starts no further line, and empty input has no lines at all.
if (n > 0 && buf[n - 1] !== 10) emit();

const outName = name.endsWith('.in') ? name.slice(0, -3) + '.out' : name + '.out';
writeFileSync(outDir + '/' + outName, out.subarray(0, o));
