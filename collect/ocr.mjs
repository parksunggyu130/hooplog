// 사진(PNG·JPG)으로 올라온 '한경기 종합기록' → sheet.mjs 가 읽는 낱말 목록 { s, x, c, y, id }
// 표의 선으로 둘러싸인 칸을 찾아 칸마다 글자를 읽는다. 좌표는 PDF 와 같은 pt (가로 842) 로 맞춘다.
// 숫자 칸(각 표의 1Q 칸 오른쪽 아래)은 숫자만, 나머지(이름·머리글)는 한글·영어로 읽는다.
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

let W = null; // { txt, dig } — 한 번 만들어 계속 쓴다
async function workers() {
  if (W) return W;
  const { createWorker } = require('tesseract.js'), opt = { cachePath: path.join(root, 'data/tess') };
  const txt = await createWorker(['kor', 'eng'], 1, opt), dig = await createWorker('eng', 1, opt), hd = await createWorker('eng', 1, opt);
  await txt.setParameters({ tessedit_pageseg_mode: '7', user_defined_dpi: '300' });
  await dig.setParameters({ tessedit_pageseg_mode: '7', user_defined_dpi: '300', tessedit_char_whitelist: '0123456789:' });
  await hd.setParameters({ tessedit_pageseg_mode: '7', user_defined_dpi: '300', tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/%*' });
  const one = await createWorker('eng', 1, opt); // 한 글자짜리 숫자를 PSM 7 이 놓칠 때
  await one.setParameters({ tessedit_pageseg_mode: '10', user_defined_dpi: '300', tessedit_char_whitelist: '0123456789' });
  return (W = { txt, dig, hd, one });
}
export async function closeOcr() { if (W) { for (const k in W) await W[k].terminate(); W = null; } }

// 표의 선으로 둘러싸인 밝은 곳을 이어 붙여 칸을 찾는다 (글자는 선이 아니므로 칸 안에 그대로 있다)
function cells(px, w, h) {
  const lab = new Int32Array(w * h), out = [], st = [];
  for (let i = 0; i < w * h; i++) {
    if (lab[i] || !px[i]) continue;
    let x0 = w, y0 = h, x1 = 0, y1 = 0, n = 0; lab[i] = 1; st.push(i);
    while (st.length) {
      const j = st.pop(), x = j % w, y = (j - x) / w; n++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const k of [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w]) if (k >= 0 && k < w * h && px[k] && !lab[k]) { lab[k] = 1; st.push(k); }
    }
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
    if (cw >= 8 && ch >= 10 && ch < h / 8 && cw < w / 2) out.push({ x0: x0 - R, y0: y0 - R, x1: x1 + R, y1: y1 + R });
  }
  return out;
}
// 표의 선만 남긴다: 가로로 30점, 세로로 20점 넘게 이어진 어두운 점 (글자 획은 이보다 짧다)
function lines(dark, w, h) {
  const m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; ) { let e = x; while (e < w && dark[y * w + e]) e++; if (e - x >= 30) for (let k = x; k < e; k++) m[y * w + k] = 1; x = e + 1; }
  for (let x = 0; x < w; x++) for (let y = 0; y < h; ) { let e = y; while (e < h && dark[e * w + x]) e++; if (e - y >= 20) for (let k = y; k < e; k++) m[k * w + x] = 1; y = e + 1; }
  return m;
}
// 선이 테두리에 조금 못 미쳐 칸이 이어지는 일이 있어 선을 R 만큼 넓힌다
const R = 2;
function grow(dark, w, h) {
  dark = lines(dark, w, h);
  const a = new Uint8Array(w * h), b = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 0; for (let k = -R; k <= R && !v; k++) { const xx = x + k; if (xx >= 0 && xx < w && dark[y * w + xx]) v = 1; } a[y * w + x] = v; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 0; for (let k = -R; k <= R && !v; k++) { const yy = y + k; if (yy >= 0 && yy < h && a[yy * w + x]) v = 1; } b[y * w + x] = v; }
  return b.map((v) => 1 - v); // 1 = 밝음
}

export async function imageWords(buf) {
  const sharp = require('sharp'), g = sharp(buf).flatten({ background: '#fff' }).grayscale(), { width: w, height: h } = await g.metadata();
  const raw = await g.raw().toBuffer(), light = grow(raw.map((v) => (v > 180 ? 0 : 1)), w, h), K = w / 842;
  const box = cells(light, w, h).filter((b) => {
    // 안쪽에 어두운 점이 있어야 글자가 있는 칸
    let n = 0; for (let y = b.y0 + 1; y < b.y1; y++) for (let x = b.x0 + 1; x < b.x1; x++) if (raw[y * w + x] < 140) n++;
    return n >= 6;
  });
  const { txt, dig, hd, one } = await workers();
  const read = async (b, wk, z = 3) => {
    const p = 2, img = await sharp(raw, { raw: { width: w, height: h, channels: 1 } })
      .extract({ left: b.x0 + p, top: b.y0 + p, width: b.x1 - b.x0 + 1 - 2 * p, height: b.y1 - b.y0 + 1 - 2 * p })
      .resize({ height: Math.round((b.y1 - b.y0) * z) }).threshold(160).extend({ top: 12, bottom: 12, left: 12, right: 12, background: '#fff' }).png().toBuffer();
    return (await wk.recognize(img)).data.text.replace(/\s+/g, '').replace(/[|_—\-.,'"`]/g, '');
  };
  for (const b of box) {
    b.s = await read(b, txt);
    // 한글이 없으면 머리글이나 영어 이름: 영어로만 다시 읽는다 ('1@'→'1Q', 'WwW'→'W')
    if (!/[가-힣]/.test(b.s)) b.s = ((await read(b, hd)) || b.s).replace(/^W\/0$/, 'W/O').replace(/^([1-4])[0O]$/, '$1Q').replace(/^T0T$/, 'TOT');
  }
  // 선수 표의 숫자 칸: 1Q 칸 아래 TOTAL 줄까지, 1Q 칸 왼쪽 끝보다 오른쪽
  const q1 = box.filter((b) => b.s === '1Q').sort((a, b) => a.y0 - b.y0);
  for (const q of q1) {
    // TOTAL 칸은 1Q 칸 바로 왼쪽에서 끝난다 (위쪽 팀 점수 표의 1Q 는 여기서 빠진다)
    const tot = box.filter((t) => t.s === 'TOTAL' && t.y0 > q.y1 && Math.abs(q.x0 - t.x1) < 6 * R).sort((a, b) => a.y0 - b.y0)[0];
    if (!tot) continue;
    for (const b of box) {
      if (b.dig || b.y0 < q.y1 - 3 || b.y1 > tot.y1 + 3) continue;
      // 오른쪽은 기록 칸, 왼쪽은 이름·별표·등번호 칸 중 등번호(1Q 칸만큼 좁고 글자가 한글·별표가 아닌 것)
      const no = b.x1 < q.x0 && b.x0 > tot.x0 && b.x1 - b.x0 < (q.x1 - q.x0) * 1.5 && !/[가-힣*]/.test(b.s);
      if (!(b.x0 >= q.x0 - 3 || no)) continue;
      // 크기를 바꿔 세 번 읽어 많이 나온 값 ('11'을 '1'로 읽는 일이 있다). 모두 다르면 3배로 읽은 값
      const rs = [await read(b, dig, 3), await read(b, dig, 4), await read(b, dig, 2.5)], n = (r) => rs.filter((x) => x === r).length;
      const s = rs.filter(Boolean).sort((a, b) => n(b) - n(a) || rs.indexOf(a) - rs.indexOf(b))[0];
      b.dig = 1; b.s = s || (await read(b, one)) || b.s;
    }
  }
  let id = 0;
  return box.filter((b) => b.s).map((b) => ({ s: b.s, x: b.x0 / K, c: (b.x0 + b.x1) / 2 / K, y: (b.y0 + b.y1) / 2 / K, id: ++id }));
}
