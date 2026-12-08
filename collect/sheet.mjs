// '한경기 종합기록' PDF → 팀별 쿼터 점수와 선수 기록. 글자 좌표를 머리글 칸에 맞춰 읽는다.
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const COLS = ['q1', 'q2', 'q3', 'q4', 'ex', 'pts', 'min', 'm2', 'a2', '%', 'm3', 'a3', '%', '%', 'fm', 'fa', '%', 'or', 'dr', 'reb', 'as', 'st', 'gd', 'bs', 'to', 'pf', 'w', 'wo', 't', 'u', 'd'];
const HEAD = /^(1Q|2Q|3Q|4Q|EX|TOT|MIN|M|A|%|OR|DR|AS|ST|GD|BS|TO|W|W\/O|T|U|D)$/;
// 앱으로 보내는 선수 한 줄의 순서 (www/mid.js 의 P 와 같아야 함)
export const FIELDS = ['no', 'name', 'start', 'pts', 'sec', 'm2', 'a2', 'm3', 'a3', 'fm', 'fa', 'or', 'dr', 'as', 'st', 'bs', 'to', 'pf'];

async function words(buf) {
  const task = getDocument({ data: new Uint8Array(buf), verbosity: 0, isEvalSupported: false, useSystemFonts: true });
  const doc = await task.promise, out = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n), vp = page.getViewport({ scale: 1 });
    for (const it of (await page.getTextContent()).items) {
      const s = it.str || ''; if (!s.trim()) continue;
      const k = it.width / s.length, [x, y] = vp.convertToViewportPoint(it.transform[4], it.transform[5]); // 돌려서 저장한 페이지도 바로 선 좌표로
      for (const m of s.matchAll(/\S+/g)) out.push({ s: m[0], x: x + m.index * k, c: x + (m.index + m[0].length / 2) * k, y: (n - 1) * 5000 + y });
    }
  }
  await task.destroy();
  return out;
}
const num = (s) => (/^\d+$/.test(s || '') ? +s : 0);

export async function parseSheet(buf) {
  const W = await words(buf), teams = [], warn = [];
  for (const total of W.filter((w) => w.s === 'TOTAL').sort((a, b) => a.y - b.y)) {
    // 이 표의 머리글: TOTAL 위에서 가장 가까운 1Q 줄
    const q1 = W.filter((w) => w.s === '1Q' && w.y < total.y && w.x < total.x + 120).sort((a, b) => b.y - a.y)[0];
    if (!q1) throw new Error('머리글 없음');
    const head = W.filter((w) => HEAD.test(w.s) && w.y > q1.y - 11 && w.y < q1.y + 4 && w.x >= q1.x - 1).sort((a, b) => a.c - b.c);
    if (head.length !== COLS.length) throw new Error('칸 수가 다름 ' + head.length + ': ' + head.map((h) => h.s).join(' '));
    const edge = q1.c - 13; // 이보다 왼쪽은 이름·별표·등번호
    const name = W.filter((w) => w.c < edge && w.y > q1.y - 16 && w.y < q1.y + 4).sort((a, b) => a.x - b.x).map((w) => w.s).join('');
    const rows = [];
    for (const w of W.filter((w) => w.y > q1.y + 5 && w.y < total.y + 4).sort((a, b) => a.y - b.y)) {
      let r = rows.find((r) => Math.abs(r.y - w.y) < 5); if (!r) rows.push((r = { y: w.y, w: [] })); r.w.push(w);
    }
    const read = (r) => {
      const v = {};
      for (const w of r.w.filter((w) => w.c >= edge)) {
        const i = head.reduce((b, h, i) => (Math.abs(h.c - w.c) < Math.abs(head[b].c - w.c) ? i : b), 0);
        if (COLS[i] === '%') continue;
        if (v[COLS[i]] !== undefined) throw new Error('한 칸에 값이 둘: ' + COLS[i]);
        v[COLS[i]] = w.s;
      }
      return v;
    };
    let sum = null; const ps = [];
    for (const r of rows) {
      const left = r.w.filter((w) => w.c < edge).sort((a, b) => a.x - b.x), v = read(r);
      if (left.some((w) => w.s === 'TOTAL')) { sum = v; continue; }
      const star = left.some((w) => w.s === '*'), rest = left.filter((w) => w.s !== '*'), no = rest.length > 1 && /^\d+$/.test(rest[rest.length - 1].s) ? rest.pop().s : '';
      const nm = rest.map((w) => w.s).join(''); if (!nm) continue;
      const [mm, ss] = (v.min || '0:00').split(':');
      const p = { no, name: nm, start: star ? 1 : 0, sec: num(mm) * 60 + num(ss) };
      for (const k of FIELDS) if (!(k in p)) p[k] = num(v[k]);
      if (p.pts !== p.m2 * 2 + p.m3 * 3 + p.fm) warn.push(`${name} ${nm}: 득점 ${p.pts} ≠ 슛 합계`);
      ps.push(p);
    }
    if (!sum) throw new Error('합계 줄 없음');
    for (const k of ['pts', 'm2', 'a2', 'm3', 'a3', 'fm', 'fa', 'as', 'st', 'bs']) {
      const s = ps.reduce((a, p) => a + p[k], 0); if (s !== num(sum[k])) warn.push(`${name}: ${k} 선수 합 ${s} ≠ 표 합계 ${num(sum[k])}`);
    }
    teams.push({ t: name, s: num(sum.pts), q: ['q1', 'q2', 'q3', 'q4', 'ex'].map((k) => num(sum[k])), p: ps.map((p) => FIELDS.map((k) => p[k])) });
  }
  if (teams.length !== 2) throw new Error('팀 표가 2개가 아님: ' + teams.length);
  return { teams, warn };
}
