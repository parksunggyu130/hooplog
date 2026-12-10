// 남중부(연맹·협회)와 남초부(협회 엘리트 대회) 경기 기록 모으기 → data/mid.json
//   node collect/collect.mjs [연도]      이미 읽은 경기는 다시 받지 않는다 (목록만 확인)
// 여자부로 바꾸려면 DIV 를 { k: 'D', b: '04' }, EDIV 를 '02' 로. 초등 대회는 cup.div = 'e', 경기 id 는 'e' 로 시작
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { parseSheet } from './sheet.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), FILE = path.join(root, 'data/mid.json'), PDF = path.join(root, 'data/pdf');
const DIV = { k: 'C', b: '03' }, EDIV = '01', K = 'http://www.kssbf.or.kr', B = 'https://www.koreabasketball.or.kr';
const now = new Date(Date.now() + 9 * 36e5).toISOString(), year = +(process.argv[2] || now.slice(0, 4));
const db = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : { v: 1, cups: [], games: [] };
const log = [], text = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
// 같은 학교를 한 이름으로: 연맹 '용산중학교', 협회 '용산중', 소년체전 '서울 용산중'
const ALIAS = { 홍익대사범대학부속중: '홍대부중', 홍익사대부속중: '홍대부중', 단국대사범대학부속중: '단대부중', 단국사대부속중: '단대부중', 천안성성중: '성성중', 마추홀구: '미추홀구' };
const short = (t) => { t = t.trim().replace(/^(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)\s+(?=\S)/, '').replace(/\s/g, '').replace(/중학교$/, '중').replace(/초등학교$/, '초'); return ALIAS[t] || t; };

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
async function kssbf() {
  const out = [], first = await get(K + '/game/contest.php');
  const kinds = [...new Set([...first.matchAll(/ctchk=([A-Z])"/g)].map((m) => m[1]))];
  if (!kinds.length) throw new Error('연맹 대회 목록을 못 읽음');
  for (const c of kinds) {
    const h = await get(`${K}/game/contest.php?bmode=list&ctchk=${c}`);
    for (const [, id, name] of [...h.matchAll(/<option value='(\d+)'[^>]*>([^<]*)</g)].filter((m) => m[2].trim().startsWith(year + ' '))) {
      const cup = { id: 'k' + id, name: name.trim().replace(/^\d{4}\s+/, ''), y: year, src: 'k' }, games = [];
      for (let page = 1, last = 1; page <= last; page++) {
        const p = await get(`${K}/game/contest.php?bmode=list&ctchk=${c}&ctid=${id}&tmchk=${DIV.k}&page=${page}`);
        last = Math.min(50, Math.max(last, ...[...p.matchAll(/[?&]page=(\d+)/g)].map((m) => +m[1])));
        for (const tr of p.split(/<tr[^>]*>/).slice(1)) {
          const gm = /gmid=(\d+)/.exec(tr), d = /(\d{4}-\d\d-\d\d)(?:<br[^>]*>)?\s*(\d\d:\d\d)?/.exec(tr), tm = [...tr.matchAll(/class='tmname'>([\s\S]*?)<\/div>/g)].map((m) => short(text(m[1]))), sc = [...tr.matchAll(/class='score([^']*)'>\s*(\d*)\s*</g)].filter((m) => !/mb_only/.test(m[1])).map((m) => m[2]);
          if (!gm || !d || tm.length < 2) continue;
          const tds = tr.split(/<td[^>]*>/), vod = /href='(https:\/\/(?:www\.)?youtu[^']+)'/.exec(tr), rec = /file=(rec_[\w.]+\.pdf)/i.exec(tr);
          games.push({ id: 'k' + gm[1], cup: cup.id, d: d[1], h: d[2] || '', r: text(tds[3] || ''), a: { t: tm[0], s: sc[0] ? +sc[0] : null }, b: { t: tm[1], s: sc[1] ? +sc[1] : null }, vod: vod ? vod[1].replace(/&amp;/g, '&') : '', pdf: rec ? `${K}/home/recfile_download.php?file=${rec[1]}` : '' });
        }
      }
      if (games.length) { out.push({ cup, games }); console.log(cup.name, games.length); }
    }
  }
  return out;
}

/* ---- 대한민국농구협회 ---- */
async function kba(elem) {
  const out = [], q = encodeURIComponent('엘리트대회'), seen = {};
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
  for (const [id, name] of Object.entries(seen)) {
    if (/3X3|3x3/.test(name) || (!elem && /초등/.test(name))) continue;
    const pre = elem ? 'e' : 'b', h = await get(`${B}/game/dom_schedule_record_list.php?game_idx=${id}&class_sort=${elem ? EDIV : DIV.b}`), cup = { id: pre + id, name: name.replace(/^\d{4}\s+/, ''), y: year, src: 'b' }, games = [];
    if (elem) cup.div = 'e';
    const add = (r, d, t, s, ix) => {
      if (!t[0]?.trim() || !t[1]?.trim()) return; // 아직 상대가 안 정해진 칸
      const g = { id: pre + (ix ? ix[1] : id + d[1] + (d[2] || '') + short(t[0])), cup: cup.id, d: d[1], h: d[2] || '', r, a: { t: short(t[0]), s: s[0] ? +s[0] : null }, b: { t: short(t[1]), s: s[1] ? +s[1] : null }, vod: '', idx: ix ? ix[1] : '' };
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
    if (games.length) { out.push({ cup, games }); console.log(cup.name, games.length); }
  }
  return out;
}
async function kbaPdf(g) {
  const j = JSON.parse(await get(`${B}/game/dom_file_list.php?idx=${g.idx}`));
  if (!(j.pdf_count > 0)) return '';
  return `${B}/function/download.php?path=game&attach_path=${encodeURIComponent(j.attach4_path)}&server_file=${encodeURIComponent(j.attach4_file_server_nm)}&filename=x.pdf`;
}

/* ---- 기록지 붙이기 ---- */
async function sheet(g) {
  const f = path.join(PDF, g.id + '.pdf');
  let buf = fs.existsSync(f) ? fs.readFileSync(f) : null;
  if (!buf) {
    const u = g.idx ? await kbaPdf(g) : g.pdf; if (!u) return;
    buf = await get(u, true);
    if (buf.subarray(0, 4).toString() !== '%PDF') { log.push(`${g.id} PDF 아님`); return; }
    fs.mkdirSync(PDF, { recursive: true }); fs.writeFileSync(f, buf);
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
function sameTeams() {
  const R = {};
  for (const g of db.games) if (g.d.startsWith(year) && g.id[0] !== 'e') for (const s of [g.a, g.b]) for (const p of s.p || []) (R[s.t] ??= new Set()).add(p[1]);
  const T = Object.keys(R);
  T.forEach((a, i) => T.slice(i + 1).forEach((b) => { const n = [...R[a]].filter((x) => R[b].has(x)).length; if (n >= 5) log.push(`같은 학교? ${a} / ${b} (선수 ${n}명 같음)`); }));
}
// 초등은 '서울연가초'와 '연가초', '통영시스포츠클럽'과 '통영시스포츠'처럼 같은 팀을 다르게 적기도 한다
// → 끝의 '초'·'클럽'을 떼고 한쪽이 다른 쪽 끝과 같으며 선수가 4명 넘게 겹치면 합친다 (긴 이름으로, 길이가 같으면 경기가 많은 이름으로)
function mergeElem() {
  const gs = db.games.filter((g) => g.id[0] === 'e' && g.d.startsWith(year)), R = {}, N = {};
  for (const g of gs) for (const s of [g.a, g.b]) { N[s.t] = (N[s.t] || 0) + 1; for (const p of s.p || []) (R[s.t] ??= new Set()).add(p[1]); }
  const key = (t) => t.replace(/클럽$/, '').replace(/초$/, '').replace(/대(?=스포츠$)/, ''), to = {};
  for (const a of Object.keys(R)) for (const b of Object.keys(R)) {
    const ka = key(a), kb = key(b);
    if (a === b || to[a] || !ka.endsWith(kb) || (ka === kb && (N[a] < N[b] || (N[a] === N[b] && a < b)))) continue;
    if ([...R[b]].filter((x) => R[a].has(x)).length >= 4) to[b] = a;
  }
  const fix = (t) => { while (to[t]) t = to[t]; return t; };
  let n = 0; for (const g of gs) for (const s of [g.a, g.b]) { const t = fix(s.t); if (t !== s.t) { s.t = t; n++; } }
  if (n) log.push(`초등 학교 이름 합침: ${Object.entries(to).map(([b, a]) => b + '→' + a).join(', ')}`);
}
const SRC = [['연맹', kssbf], ['협회 중등', () => kba(false)], ['협회 초등', () => kba(true)]];
let fail = 0;
for (const [label, src] of SRC) {
  let list; try { list = await src(); } catch (e) { fail++; log.push(label + ' 실패: ' + e.message); continue; } // 한쪽이 막혀도 다른 쪽과 예전 기록은 남는다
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
mergeElem();
sameTeams();
if (fail < SRC.length) db.at = now.slice(0, 10);
db.games.sort((a, b) => (a.d + a.h < b.d + b.h ? -1 : 1));
fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(db));
fs.writeFileSync(path.join(root, 'data/log.txt'), log.join('\n'));
const done = db.games.filter((g) => g.a.s !== null);
console.log(`대회 ${db.cups.length}개, 경기 ${db.games.length}개 (끝난 경기 ${done.length}, 선수 기록 ${done.filter((g) => g.a.p).length}), 확인할 것 ${log.length}건 → data/log.txt`);
if (fail) process.exitCode = 1;
