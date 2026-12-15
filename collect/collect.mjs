// 초·중·고 남녀부와 초등 클럽부 경기 기록 모으기 → data/mid.json
//   node collect/collect.mjs [연도]      이미 읽은 경기는 다시 받지 않는다 (목록만 확인)
// 부문은 DIVS. 남중부는 예전 그대로 cup.div 가 없고 id 가 k·b 로 시작한다. 다른 부문은 cup.div 에 부문 기호를 적는다
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { parseSheet, isImage } from './sheet.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), FILE = path.join(root, 'data/mid.json'), PDF = path.join(root, 'data/pdf');
// d: 앱의 부문 기호, k: 연맹 tmchk, L: 협회 부문 이름, all: 협회의 모든 대회(아니면 엘리트대회만), school: 초등 대회는 뺀다
// 협회 class_sort 번호는 대회마다 뜻이 달라서(HARMONY 리그는 13·14 가 남초·여초 클럽부, 유소년 대회는 U10·U11) 대회 페이지의 부문 이름으로 고른다.
// 유소년 대회의 나이별 부문(U8~U12)은 남녀를 나누지 않아 남초 클럽에 넣고('여자U11부'처럼 여자라고 적힌 것은 여초 클럽), 같은 클럽의 다른 나이 팀과 섞이지 않게 팀 이름 뒤에 나이를 붙인다
const AGES = ['U8', 'U9', 'U10', 'U11', 'U12'];
const DIVS = [
  { d: 'm', k: 'C', L: ['남중부'], school: 1 }, { d: 'mg', k: 'D', L: ['여중부'], school: 1 }, { d: 'hb', k: 'A', L: ['남고부'], school: 1 }, { d: 'hg', k: 'B', L: ['여고부'], school: 1 },
  { d: 'e', L: ['남초부'] }, { d: 'eg', L: ['여초부'] }, { d: 'cb', L: ['남초클럽부', '통합남자초등부', ...AGES], all: 1 }, { d: 'cg', L: ['여초클럽부', '통합여자초등부', ...AGES.map((a) => '여자' + a + '부')], all: 1 },
];
const K = 'http://www.kssbf.or.kr', B = 'https://www.koreabasketball.or.kr';
// 학년도는 3월 1일에 시작한다: 2027년 1~2월 경기는 2026년도. cup.y 는 이 학년도다
// 사이트 목록은 달력 연도로 나뉘어서, 1~2월에는 지난해 목록도 다시 읽는다 (12월 대회의 늦게 올라온 기록지)
const now = new Date(Date.now() + 9 * 36e5).toISOString(), season = (d) => (+d.slice(5, 7) >= 3 ? +d.slice(0, 4) : +d.slice(0, 4) - 1);
const YEARS = process.argv[2] ? [+process.argv[2]] : +now.slice(5, 7) <= 2 ? [+now.slice(0, 4) - 1, +now.slice(0, 4)] : [+now.slice(0, 4)];
let year; // 지금 읽는 사이트 목록의 달력 연도
const db = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : { v: 1, cups: [], games: [] };
const log = [], text = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
// 같은 학교를 한 이름으로: 연맹 '용산중학교', 협회 '용산중', 소년체전 '서울 용산중'
const ALIAS = { 홍익대사범대학부속중: '홍대부중', 홍익사대부속중: '홍대부중', 단국대사범대학부속중: '단대부중', 단국사대부속중: '단대부중', 천안성성중: '성성중', 마추홀구: '미추홀구', 홍익대사범대학부속고: '홍대부고', 홍익사대부속고: '홍대부고', 단국대사범대학부속고: '단대부고', 단국사대부속고: '단대부고',
  강원대학교사범대학부설고: '강원사대부고', 경북E고: '에너지고', 경북에너지기술고: '에너지고', 경북에너지고: '에너지고', 광신방송예술고: '광신예고', 대전여자상업고: '대전여상', 광주방림농구클럽: '광주방림클럽', 광주방림스포츠클럽: '광주방림클럽', 방림스포츠: '광주방림클럽' };
const short = (t) => { t = t.trim().replace(/^(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)\s+(?=\S)/, '').replace(/\s/g, '').replace(/여자중학교$/, '여중').replace(/여자고등학교$/, '여고').replace(/중학교$/, '중').replace(/고등학교$/, '고').replace(/초등학교$/, '초'); return ALIAS[t] || t; };

async function get(url, bin) {
  for (let i = 0; ; i++) {
    await new Promise((r) => setTimeout(r, 600 * (1 + i * 4)));
    try {
      const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return bin ? Buffer.from(await r.arrayBuffer()) : await r.text();
    } catch (e) { if (i >= 2) throw new Error(url + ' ' + e.message); }
  }
}

/* ---- 한국중고농구연맹 ---- */
async function kssbf(div) {
  const out = [], first = await get(K + '/game/contest.php'), pre = 'k' + (div.d === 'm' ? '' : div.d);
  const kinds = [...new Set([...first.matchAll(/ctchk=([A-Z])"/g)].map((m) => m[1]))];
  if (!kinds.length) throw new Error('연맹 대회 목록을 못 읽음');
  for (const c of kinds) {
    const h = await get(`${K}/game/contest.php?bmode=list&ctchk=${c}`);
    for (const [, id, name] of [...h.matchAll(/<option value='(\d+)'[^>]*>([^<]*)</g)].filter((m) => m[2].trim().startsWith(year + ' '))) {
      const cup = { id: pre + id, name: name.trim().replace(/^\d{4}\s+/, ''), y: year, src: 'k' }, games = [];
      if (div.d !== 'm') cup.div = div.d;
      for (let page = 1, last = 1; page <= last; page++) {
        const p = await get(`${K}/game/contest.php?bmode=list&ctchk=${c}&ctid=${id}&tmchk=${div.k}&page=${page}`);
        last = Math.min(50, Math.max(last, ...[...p.matchAll(/[?&]page=(\d+)/g)].map((m) => +m[1])));
        for (const tr of p.split(/<tr[^>]*>/).slice(1)) {
          const gm = /gmid=(\d+)/.exec(tr), d = /(\d{4}-\d\d-\d\d)(?:<br[^>]*>)?\s*(\d\d:\d\d)?/.exec(tr), tm = [...tr.matchAll(/class='tmname'>([\s\S]*?)<\/div>/g)].map((m) => short(text(m[1]))), sc = [...tr.matchAll(/class='score([^']*)'>\s*(\d*)\s*</g)].filter((m) => !/mb_only/.test(m[1])).map((m) => m[2]);
          if (!gm || !d || tm.length < 2) continue;
          const tds = tr.split(/<td[^>]*>/), vod = /href='(https:\/\/(?:www\.)?youtu[^']+)'/.exec(tr), rec = /file=(rec_[\w.]+\.pdf)/i.exec(tr);
          games.push({ id: pre + gm[1], cup: cup.id, d: d[1], h: d[2] || '', r: text(tds[3] || ''), a: { t: tm[0], s: sc[0] ? +sc[0] : null }, b: { t: tm[1], s: sc[1] ? +sc[1] : null }, vod: vod ? vod[1].replace(/&amp;/g, '&') : '', pdf: rec ? `${K}/home/recfile_download.php?file=${rec[1]}` : '' });
        }
      }
      if (games.length) { out.push({ cup, games }); console.log(cup.name, games.length); }
    }
  }
  return out;
}

/* ---- 대한민국농구협회 ---- */
const LISTS = {};
function kbaList(cat) { return (LISTS[year + cat] ??= kbaCups(cat)); }
async function kbaCups(cat) {
  const q = encodeURIComponent(cat), seen = {};
  for (let page = 1; page <= 10; page++) {
    const h = await get(`${B}/game/dom_schedule.php?sch_game_cat=${q}&sch_game_status=&sch_game_type=&sch_game_year=${year}&page_current=${page}`);
    if (!h.includes('sch_game_year')) throw new Error('협회 대회 목록을 못 읽음');
    let add = 0;
    for (const tr of h.split(/<tr[^>]*>/).slice(1)) {
      const id = /dom_schedule_view\.php\?idx=(\d+)/.exec(tr), td = tr.split(/<td[^>]*>/).map(text);
      if (id && !seen[id[1]]) { seen[id[1]] = td[4]; add++; }
    }
    if (!add) break;
  }
  return seen;
}
// 대회 페이지의 부문 고르기 칸: 경기가 있는 부문만 보인다 → { 번호: 이름 }
const CLS = {}, KNOWN = new Set(DIVS.flatMap((v) => v.L));
function kbaClasses(id) {
  return (CLS[id] ??= get(`${B}/game/dom_schedule_record_list.php?game_idx=${id}&class_sort=01`).then((h) => {
    const o = {};
    for (const m of h.matchAll(/<option value="(\d\d)"([^>]*)>([^<]*)</g)) if (!/display:\s*none/.test(m[2])) o[m[1]] = m[3].replace(/\s/g, '');
    // 모으지 않기로 한 부문(성인 D리그, 3x3, 여자 U13 이상)은 로그에 남기지 않는다
    const odd = Object.values(o).filter((l) => !KNOWN.has(l) && !/^(여자)?U(7|1[3-9])부?$|중|고|대|일반|\d0대|^D\d|3x3|오픈/i.test(l));
    if (odd.length) log.push(`협회 대회 ${id} 모르는 부문: ${odd.join(', ')}`);
    return o;
  }));
}
async function kba(div) {
  const out = [], seen = await kbaList(div.all ? '' : '엘리트대회'), pre = div.d === 'm' ? 'b' : div.d;
  for (const [id, name] of Object.entries(seen)) {
    if (/3X3|3x3/.test(name) || (div.school && /초등/.test(name))) continue;
    const cls = Object.entries(await kbaClasses(id)).filter(([, l]) => div.L.includes(l));
    if (!cls.length) continue;
    const cup = { id: pre + id, name: name.replace(/^\d{4}\s+/, ''), y: year, src: 'b' }, games = [];
    if (div.d !== 'm') cup.div = div.d;
    for (const [code, label] of cls) {
      const h = await get(`${B}/game/dom_schedule_record_list.php?game_idx=${id}&class_sort=${code}`), age = /U\d+(부)?$/.test(label) ? ' ' + label.replace(/^여자|부$/g, '') : '';
      const add = (r, d, t, s, ix) => {
        if (!t[0]?.trim() || !t[1]?.trim()) return; // 아직 상대가 안 정해진 칸
        const ta = short(t[0]) + age, tb = short(t[1]) + age;
        const g = { id: pre + (ix ? ix[1] : id + d[1] + (d[2] || '') + ta), cup: cup.id, d: d[1], h: d[2] || '', r: age ? label + ' ' + r : r, a: { t: ta, s: s[0] ? +s[0] : null }, b: { t: tb, s: s[1] ? +s[1] : null }, vod: '', idx: ix ? ix[1] : '' };
        if (!games.some((o) => o.id === g.id)) games.push(g);
      };
      for (const part of h.split(/<h4 class="tit_item">/).slice(1)) {
        const r = text(part.slice(0, part.indexOf('</h4>')));
        for (const tr of part.split(/<tr[^>]*>/).slice(1)) {
          const d = /(\d{4}-\d\d-\d\d)[^<]*?(\d\d:\d\d)?\s*<\/th>/.exec(tr), a = /txt_team1">([^<]*)/.exec(tr), b = /txt_team2">([^<]*)/.exec(tr), s = [...tr.matchAll(/txt_score[^>]*>\s*(\d*)/g)].map((m) => m[1]), ix = /data-idx="(\d+)"/.exec(tr);
          if (d && a && b) add(r, d, [a[1], b[1]], s, ix);
        }
        // 8강부터는 표가 아니라 대진표 상자로 나온다
        const box = /class="result_body"/.test(part) && part, d = box && /(\d{4}-\d\d-\d\d)[^<]*?(\d\d:\d\d)?\s*<\/div>/.exec(box);
        if (d) add(r, d, [...box.matchAll(/class="team">([^<]*)/g)].map((m) => m[1]), [...box.matchAll(/class="score">\s*(\d*)/g)].map((m) => m[1]), /data-idx="(\d+)"/.exec(box));
      }
    }
    if (games.length) { out.push({ cup, games }); console.log(cup.name, games.length); }
  }
  return out;
}
// PDF(attach4)가 없으면 사진 기록지(attach1~3 의 png·jpg)를 쓴다. 클럽 대회는 사진만 올리기도 한다
async function kbaPdf(g) {
  const j = JSON.parse(await get(`${B}/game/dom_file_list.php?idx=${g.idx}`));
  const url = (n, f) => `${B}/function/download.php?path=game&attach_path=${encodeURIComponent(j[`attach${n}_path`] || '')}&server_file=${encodeURIComponent(j[`attach${n}_file_server_nm`])}&filename=${f}`;
  if (j.pdf_count > 0) return url(4, 'x.pdf');
  const n = [1, 2, 3].find((n) => /\.(png|jpe?g)$/i.test(j[`attach${n}_file_nm`] || '') && j[`attach${n}_file_server_nm`]);
  if (n && j.image_count > 1) log.push(`${g.id} 사진 기록지 ${j.image_count}장 중 첫 장만 읽음`);
  return n ? url(n, 'x.png') : '';
}

/* ---- 기록지 붙이기 ---- */
async function sheet(g) {
  const f = ['.pdf', '.png'].map((e) => path.join(PDF, g.id + e)).find((f) => fs.existsSync(f));
  let buf = f ? fs.readFileSync(f) : null;
  if (!buf) {
    const u = g.idx ? await kbaPdf(g) : g.pdf; if (!u) return;
    buf = await get(u, true);
    const pdf = buf.subarray(0, 4).toString() === '%PDF';
    if (!pdf && !isImage(buf)) { log.push(`${g.id} 기록지가 PDF·사진이 아님`); return; }
    fs.mkdirSync(PDF, { recursive: true }); fs.writeFileSync(path.join(PDF, g.id + (pdf ? '.pdf' : '.png')), buf);
  }
  let r; try { r = await parseSheet(buf); } catch (e) { log.push(`${g.id} ${g.d} ${g.a.t}:${g.b.t} 못 읽음 — ${e.message}`); return; }
  let [x, y] = r.teams; const sx = short(x.t), sy = short(y.t);
  if ((sx === g.b.t && sx !== g.a.t) || (sy === g.a.t && sy !== g.b.t)) [x, y] = [y, x];
  // 다른 경기의 기록지가 잘못 올라온 것: 두 팀 점수가 모두 다르면 쓰지 않는다
  if (g.a.s !== null && (x.s !== g.a.s || y.s !== g.b.s)) {
    if (x.s === g.b.s && y.s === g.a.s) [x, y] = [y, x];
    else if (x.s !== g.a.s && y.s !== g.b.s) { log.push(`${g.id} ${g.d} ${g.a.t}:${g.b.t} 다른 경기 기록지 (${x.t} ${x.s}:${y.s} ${y.t})`); return; }
    else log.push(`${g.id} 점수 다름: 목록 ${g.a.s}:${g.b.s}, 기록지 ${x.s}:${y.s}`);
  }
  Object.assign(g.a, { q: x.q, p: x.p }); Object.assign(g.b, { q: y.q, p: y.p });
  r.warn.forEach((w) => log.push(`${g.id} ${w}`));
}

// 이름이 다른 두 팀의 선수가 많이 겹치면 같은 학교일 수 있다 → ALIAS 에 넣을지 확인
const divOf = (g) => db.cups.find((c) => c.id === g.cup)?.div || 'm';
function sameTeams(y) {
  const R = {};
  for (const g of db.games) if (season(g.d) === y && divOf(g) === 'm') for (const s of [g.a, g.b]) for (const p of s.p || []) (R[s.t] ??= new Set()).add(p[1]);
  const T = Object.keys(R);
  T.forEach((a, i) => T.slice(i + 1).forEach((b) => { const n = [...R[a]].filter((x) => R[b].has(x)).length; if (n >= 5) log.push(`같은 학교? ${a} / ${b} (선수 ${n}명 같음)`); }));
}
// 남중부 말고는 '서울연가초'와 '연가초', '통영시스포츠클럽'과 '통영시스포츠'처럼 같은 팀을 다르게 적기도 한다 (부문 안에서만 합친다)
// → 끝의 '초'·'클럽'을 떼고 한쪽이 다른 쪽 끝과 같으며 선수가 4명 넘게 겹치면 합친다
//   짧은 이름이 '초·중·고·클럽'으로 끝나면 짧은 이름으로 ('전주 전주고'→'전주고'), 아니면 긴 이름으로 ('인천송림'→'인천송림초'), 같으면 경기가 많은 이름으로
//   두 팀 이상이 같은 짧은 이름으로 모이면 ('서울중앙초'·'대구중앙초'→'중앙초') 합치지 않는다
function mergeNames(d, y) {
  const gs = db.games.filter((g) => divOf(g) === d && season(g.d) === y), R = {}, N = {};
  for (const g of gs) for (const s of [g.a, g.b]) { N[s.t] = (N[s.t] || 0) + 1; for (const p of s.p || []) (R[s.t] ??= new Set()).add(p[1]); }
  const key = (t) => t.replace(/클럽$/, '').replace(/(초|중|고)$/, '').replace(/대(?=스포츠$)/, ''), to = {};
  const suf = (t) => /(초|중|고|클럽)$/.test(t), pairs = [], into = {};
  for (const a of Object.keys(R)) for (const b of Object.keys(R)) {
    const ka = key(a), kb = key(b);
    // 끝이 빠진 이름도 ('전주기전'→'전주기전여고', '삼천포'→'삼천포여중')
    if (a === b || !(ka.endsWith(kb) || (!suf(b) && a.startsWith(b))) || (ka === kb && (N[a] < N[b] || (N[a] === N[b] && a < b)))) continue;
    if ([...R[b]].filter((x) => R[a].has(x)).length >= 4) pairs.push(ka === kb || !suf(b) ? [b, a] : [a, b]); // [바꿀 이름, 남길 이름]
  }
  for (const [f, t] of pairs) (into[t] ??= []).push(f);
  for (const [f, t] of pairs) if (!to[f] && !(t.length < f.length && new Set(into[t].map(key)).size > 1)) to[f] = t;
  const fix = (t) => { while (to[t]) t = to[t]; return t; };
  let n = 0; for (const g of gs) for (const s of [g.a, g.b]) { const t = fix(s.t); if (t !== s.t) { s.t = t; n++; } }
  if (n) log.push(`${d} 학교 이름 합침: ${Object.entries(to).map(([b, a]) => b + '→' + a).join(', ')}`);
}
const SRC = DIVS.flatMap((v) => (v.k ? [['연맹 ' + v.d, () => kssbf(v)]] : []).concat([['협회 ' + v.d, () => kba(v)]]));
let fail = 0;
const firstDay = (id) => db.games.reduce((m, g) => (g.cup === id && (!m || g.d < m) ? g.d : m), '');
for (year of YEARS) for (const [label, src] of SRC) {
  let list; try { list = await src(); } catch (e) { fail++; log.push(year + ' ' + label + ' 실패: ' + e.message); continue; } // 한쪽이 막혀도 다른 쪽과 예전 기록은 남는다
  // 협회의 이 해 목록을 다 읽었는데 이번에 안 나온 이 부문 대회는 지운다 (예전에 부문 번호로 잘못 넣은 것 등)
  if (label.startsWith('협회 ')) {
    const d = label.slice(3), keep = new Set(list.map((x) => x.cup.id)), gone = db.cups.filter((c) => c.src === 'b' && firstDay(c.id).startsWith(year) && (c.div || 'm') === d && !keep.has(c.id));
    if (gone.length) { log.push(`${d} 대회 뺌: ${gone.map((c) => c.name).join(', ')}`); db.cups = db.cups.filter((c) => !gone.includes(c)); db.games = db.games.filter((g) => !gone.some((c) => c.id === g.cup)); }
  }
  for (const { cup, games } of list) {
    for (const g of games) {
      const old = db.games.find((o) => o.id === g.id);
      // 이미 읽은 경기는 기록지를 다시 받지 않는다. 팀 이름은 목록의 것을 새로 쓴다 (이름 고치기·합치기가 매번 다시 적용되도록)
      if (old && old.a.p && old.a.s === g.a.s && old.b.s === g.b.s) { g.a = { ...old.a, t: g.a.t }; g.b = { ...old.b, t: g.b.t }; }
      else if (g.a.s !== null) try { await sheet(g); } catch (e) { log.push(g.id + ' ' + e.message); }
      delete g.pdf; delete g.idx;
    }
    db.cups = db.cups.filter((c) => c.id !== cup.id).concat(cup);
    db.games = db.games.filter((o) => o.cup !== cup.id).concat(games);
  }
}
db.games.sort((a, b) => (a.d + a.h < b.d + b.h ? -1 : 1));
// 대회의 학년도는 첫 경기 날짜로 (예전에 달력 연도로 넣은 것도 여기서 바뀐다)
for (const c of db.cups) { const d = firstDay(c.id); if (d) c.y = season(d); }
for (const y of new Set(YEARS.flatMap((v) => [v - 1, v]))) { DIVS.forEach((v) => v.d !== 'm' && mergeNames(v.d, y)); sameTeams(y); }
if (fail < SRC.length * YEARS.length) db.at = now.slice(0, 10);
fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(db));
fs.writeFileSync(path.join(root, 'data/log.txt'), log.join('\n'));
const done = db.games.filter((g) => g.a.s !== null);
console.log(`대회 ${db.cups.length}개, 경기 ${db.games.length}개 (끝난 경기 ${done.length}, 선수 기록 ${done.filter((g) => g.a.p).length}), 확인할 것 ${log.length}건 → data/log.txt`);
if (fail) process.exitCode = 1;
await (await import('./ocr.mjs')).closeOcr(); // 사진을 읽었으면 tesseract 를 끈다
