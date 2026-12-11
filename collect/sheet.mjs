// '한경기 종합기록' PDF → 팀별 쿼터 점수와 선수 기록. 글자 좌표를 머리글 칸에 맞춰 읽는다.
// 중등 양식(31칸)과 초등 양식(26칸: 2P·3P·FT 는 성공 수만, 리바운드는 합계만, 턴오버 없음)을 읽는다.
// PDF 대신 사진(PNG·JPG)으로 올라온 기록지도 읽는다 (ocr.mjs).
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const COLS = ['q1', 'q2', 'q3', 'q4', 'ex', 'pts', 'min', 'm2', 'a2', '%', 'm3', 'a3', '%', '%', 'fm', 'fa', '%', 'or', 'dr', 'reb', 'as', 'st', 'gd', 'bs', 'to', 'pf', 'w', 'wo', 't', 'u', 'd'];
const ECOLS = ['q1', 'q2', 'q3', 'q4', 'ex', 'pts', 'min', 'm2', 'm3', 'fm', 'reb', 'as', 'st', 'gd', 'bs', '%', '%', '%', '%', '%', 'pf', 'w', 'wo', 't', 'u', 'd']; // 반칙의 쿼터별 칸은 버린다
const HEAD = /^(1Q|2Q|3Q|4Q|EX|TOT|MIN|M|A|%|OR|DR|AS|ST|GD|BS|TO|W|W\/O|T|U|D|2P|3P|FT|REB)$/;
// 앱으로 보내는 선수 한 줄의 순서 (www/mid.js 의 P 와 같아야 함)
export const FIELDS = ['no', 'name', 'start', 'pts', 'sec', 'm2', 'a2', 'm3', 'a3', 'fm', 'fa', 'or', 'dr', 'as', 'st', 'bs', 'to', 'pf'];

async function words(buf) {
  const task = getDocument({ data: new Uint8Array(buf), verbosity: 0, isEvalSupported: false, useSystemFonts: true });
  const doc = await task.promise, out = [];
  let id = 0;
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n), vp = page.getViewport({ scale: 1 });
    for (const it of (await page.getTextContent()).items) {
      const s = it.str || ''; if (!s.trim()) continue;
      id++;
      const k = it.width / s.length, [x, y] = vp.convertToViewportPoint(it.transform[4], it.transform[5]); // 돌려서 저장한 페이지도 바로 선 좌표로
      for (const m of s.matchAll(/\S+/g)) out.push({ s: m[0], x: x + m.index * k, c: x + (m.index + m[0].length / 2) * k, y: (n - 1) * 5000 + y, id });
    }
  }
  await task.destroy();
  // 초등 양식의 '2 P', '3 P' 는 두 낱말로 나온다
  for (let i = out.length - 1; i > 0; i--) { const a = out[i - 1], b = out[i]; if (/^[23]$/.test(a.s) && b.s === 'P' && Math.abs(a.y - b.y) < 2 && b.x - a.x < 12) { a.s += 'P'; a.c = (a.c + b.c) / 2; out.splice(i, 1); } }
  return out;
}
const num = (s) => (/^\d+$/.test(s || '') ? +s : 0);
export const isImage = (buf) => (buf[0] === 0x89 && buf.subarray(1, 4).toString() === 'PNG') || (buf[0] === 0xff && buf[1] === 0xd8);

// 사진 기록지는 칸마다 글자를 읽어(ocr.mjs) 같은 낱말 목록으로 만든다. tesseract.js 는 사진이 있을 때만 불러온다
export async function parseSheet(buf) {
  const ocr = isImage(buf) ? await import('./ocr.mjs') : null;
  return parseSheetWords(ocr ? await ocr.imageWords(buf) : await words(buf));
}
export function parseSheetWords(W) {
  const teams = [], warn = [];
  let elem = false;
  for (const total of W.filter((w) => w.s === 'TOTAL').sort((a, b) => a.y - b.y)) {
    // 이 표의 머리글: TOTAL 위에서 가장 가까운 1Q 줄
    const q1 = W.filter((w) => w.s === '1Q' && w.y < total.y && w.x < total.x + 120).sort((a, b) => b.y - a.y)[0];
    if (!q1) throw new Error('머리글 없음');
    const head = W.filter((w) => HEAD.test(w.s) && w.y > q1.y - 11 && w.y < q1.y + 4 && w.x >= q1.x - 1).sort((a, b) => a.c - b.c);
    const E = head.some((h) => h.s === 'REB'), CS = E ? ECOLS : COLS;
    elem = E;
    if (head.length !== CS.length) throw new Error('칸 수가 다름 ' + head.length + ': ' + head.map((h) => h.s).join(' '));
    const edge = q1.c - 13; // 이보다 왼쪽은 이름·별표·등번호
    const name = W.filter((w) => w.c < edge && w.y > q1.y - 16 && w.y < q1.y + 4).sort((a, b) => a.x - b.x).map((w) => w.s).join('');
    const rows = [];
    for (const w of W.filter((w) => w.y > q1.y + 5 && w.y < total.y + 4).sort((a, b) => a.y - b.y)) {
      let r = rows.find((r) => Math.abs(r.y - w.y) < 5); if (!r) rows.push((r = { y: w.y, w: [] })); r.w.push(w);
    }
    // 긴 이름은 글자가 좁게 찍혀 같은 덩어리의 등번호가 오른쪽 칸으로 넘어간 것처럼 보인다 → 이름 칸에서 시작한 덩어리는 모두 이름 칸
    const L = (r, w) => w.c < edge || r.w.some((o) => o.id === w.id && o.c < edge);
    const read = (r) => {
      const v = {};
      for (const w of r.w.filter((w) => !L(r, w))) {
        const i = head.reduce((b, h, i) => (Math.abs(h.c - w.c) < Math.abs(head[b].c - w.c) ? i : b), 0);
        if (CS[i] === '%') continue;
        if (v[CS[i]] !== undefined) throw new Error('한 칸에 값이 둘: ' + CS[i]);
        v[CS[i]] = w.s;
      }
      return v;
    };
    let sum = null; const ps = [];
    for (const r of rows) {
      const left = r.w.filter((w) => L(r, w)).sort((a, b) => a.x - b.x), v = read(r);
      if (left.some((w) => w.s === 'TOTAL')) { sum = v; continue; }
      // 이름 · 선발 별표 · 등번호 (긴 이름은 'TUVSHINT*24' 처럼 붙어서 나온다)
      const all = left.map((w) => w.s).join(''), star = all.includes('*'), [, nm, no] = /^(.*?)(\d*)$/.exec(all.replace(/\*/g, '')); if (!nm) continue;
      const [mm, ss] = (v.min || '0:00').split(':');
      const p = { no, name: nm, start: star ? 1 : 0, sec: num(mm) * 60 + num(ss) };
      if (E) p.dr = num(v.reb); // 초등은 리바운드 합계를 수비 칸에 둔다 (시도 수·공격 리바운드·턴오버는 0)
      for (const k of FIELDS) if (!(k in p)) p[k] = num(v[k]);
      if (p.pts !== p.m2 * 2 + p.m3 * 3 + p.fm) warn.push(`${name} ${nm}: 득점 ${p.pts} ≠ 슛 합계`);
      ps.push(p);
    }
    if (!sum) throw new Error('합계 줄 없음');
    for (const k of E ? ['pts', 'm2', 'm3', 'fm', 'dr', 'as', 'st', 'bs'] : ['pts', 'm2', 'a2', 'm3', 'a3', 'fm', 'fa', 'as', 'st', 'bs']) {
      const s = ps.reduce((a, p) => a + p[k], 0); if (s !== num(sum[E && k === 'dr' ? 'reb' : k])) warn.push(`${name}: ${k} 선수 합 ${s} ≠ 표 합계 ${num(sum[E && k === 'dr' ? 'reb' : k])}`);
    }
    teams.push({ t: name, s: num(sum.pts), q: ['q1', 'q2', 'q3', 'q4', 'ex'].map((k) => num(sum[k])), p: ps.map((p) => FIELDS.map((k) => p[k])) });
  }
  if (teams.length !== 2) throw new Error('팀 표가 2개가 아님: ' + teams.length);
  return { teams, warn, elem };
}
