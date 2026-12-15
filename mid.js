// 자동 수집 기록(중등부 · 초등부): 암호로 잠근 mid.enc 를 받아 풀고, 팀·선수별로 계산해 보여 준다. 만드는 쪽은 collect/
// 부문은 cup.div (남중부는 비어 있음). 초등 양식(남초·여초·클럽) 기록지에는 슛 시도 수·공격 리바운드·턴오버가 없다 (0으로 들어 있음) → elem() 일 때 그 칸은 보여 주지 않는다
// '우리 아이로 표시'는 남중부에서만 (성장 화면이 남중부 기록을 이어 붙인다)
var MID_URL = 'https://parksunggyu130.github.io/hooplog/mid.enc'; // 안드로이드 앱이 새 기록을 받는 곳 (웹앱은 같은 폴더의 mid.enc)
var MKEY = 'hooplog.midkey'; // 암호로 만든 열쇠. 이 기기에만 둔다
// 선수 한 줄의 칸 순서 (collect/sheet.mjs 의 FIELDS 와 같아야 함)
var PF = ['no', 'name', 'start', 'pts', 'sec', 'm2', 'a2', 'm3', 'a3', 'fm', 'fa', 'or', 'dr', 'as', 'st', 'bs', 'to', 'pf'];
var M = null, MS = 'load', IX = {}; // MS: load(여는 중) lock(암호 필요) none(파일 없음) ok
var DV = [['e', '남초'], ['eg', '여초'], ['m', '남중'], ['mg', '여중'], ['hb', '남고'], ['hg', '여고'], ['cb', '남초 클럽'], ['cg', '여초 클럽']], ELEM = { e: 1, eg: 1, cb: 1, cg: 1 };
var mv = { y: null, cup: '', sort: 'pts', q: '', side: 'a', div: DV.some(function (x) { return x[0] === ls('hooplog.mdiv'); }) ? ls('hooplog.mdiv') : 'm' };
function elem() { return !!ELEM[mv.div]; }
function club() { return mv.div[0] === 'c'; }
function divOf(c) { return (c && c.div) || 'm'; }
function hasDiv(d) { return !!M && M.cups.some(function (c) { return divOf(c) === d; }); }
function setDiv(d) { if (mv.div === d) return; mv.div = d; mv.cup = ''; mv.team = ''; mv.q = ''; try { localStorage.setItem('hooplog.mdiv', d); } catch (e) {} }
function DL(d) { d = d || mv.div; return DV.filter(function (x) { return x[0] === d; })[0][1] + '부'; }
function myTeam() { return mv.div === 'm' ? S.mid.team : mv.div === 'e' ? S.mid.eteam : S.mid.dt[mv.div] || ''; }
function setMyTeam(t) { if (mv.div === 'm') S.mid.team = t; else if (mv.div === 'e') S.mid.eteam = t; else if (t) S.mid.dt[mv.div] = t; else delete S.mid.dt[mv.div]; }

/* ---- 받기 · 풀기 ---- */
function b64(s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); }
async function midDecrypt(env, rawKey) {
  var key = await crypto.subtle.importKey('raw', b64(rawKey), 'AES-GCM', false, ['decrypt']);
  var zip = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(env.iv) }, key, b64(env.ct));
  return new Response(new Blob([zip]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
}
async function midDerive(env, pw) {
  pw = pw.toLowerCase().replace(/[^a-z0-9]/g, '');
  var k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
  var bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: b64(env.salt), iterations: env.it }, k, 256);
  return btoa(String.fromCharCode.apply(null, new Uint8Array(bits)));
}
async function midFetch(url) {
  try { var r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) return null; var e = await r.json(); return e && e.app === 'hooplog-mid' ? e : null; } catch (x) { return null; }
}
var midEnv = null;
async function midOpen(env) {
  var key = null; try { key = localStorage.getItem(MKEY); } catch (e) {}
  midEnv = env;
  if (!key) { MS = 'lock'; return; }
  try { M = await midDecrypt(env, key); IX = {}; MS = 'ok'; } catch (e) { if (!M) MS = 'lock'; }
}
var midBusy = null;
function midLoad() {
  return midBusy || (midBusy = (async function () {
    var saved = null; try { saved = await photoGet('mid'); } catch (e) {}
    var here = await midFetch('mid.enc'), best = saved && (!here || saved.n > here.n) ? saved : here;
    if (best) await midOpen(best); else MS = 'none';
    midDraw();
    if (isNative) { var far = await midFetch(MID_URL); if (far && (!best || far.n > best.n)) { best = far; await midOpen(far); midDraw(); } }
    if (best && (!saved || saved.n !== best.n)) photoPut('mid', best).catch(function () {}); // 인터넷이 없을 때 쓸 것
  })().catch(function () { if (!M) MS = 'none'; midDraw(); }).then(function () { midBusy = null; }));
}
function midDraw() { if (/^m/.test(cur.p) && $('#sheet').hidden && !(document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName))) redraw(); }

/* ---- 계산 ---- */
function years() { var y = {}; M.cups.forEach(function (c) { if (divOf(c) === mv.div) y[c.y] = 1; }); return Object.keys(y).map(Number).sort(); }
function mYear() { var ys = years(); return ys.indexOf(mv.y) >= 0 ? mv.y : ys[ys.length - 1]; }
function mCup(id) { return M.cups.find(function (c) { return c.id === id; }) || { name: '', y: 0 }; }
function played(r) { return r.sec || r.pts || r.a2 || r.a3 || r.fa || r.or || r.dr || r.as || r.st || r.bs || r.to || r.pf; }
function rowObj(a) { var o = {}; PF.forEach(function (k, i) { o[k] = a[i]; }); o.reb = o.or + o.dr; return o; }
function ix(y, d) {
  d = d || mv.div;
  if (IX[d + y]) return IX[d + y];
  var T = {}, P = {}, games = M.games.filter(function (g) { var c = mCup(g.cup); return c.y === y && divOf(c) === d; });
  function team(t) { return T[t] || (T[t] = { t: t, g: [], w: 0, l: 0, pf: 0, pa: 0, q: [0, 0, 0, 0], qn: 0, sum: {} }); }
  games.forEach(function (g) {
    [[g.a, g.b], [g.b, g.a]].forEach(function (s) {
      var me = s[0], op = s[1], T1 = team(me.t);
      T1.g.push(g);
      if (me.s === null || op.s === null) return;
      if (me.s > op.s) T1.w++; else if (me.s < op.s) T1.l++;
      T1.pf += me.s; T1.pa += op.s;
      if (me.q && op.q) { T1.qn++; for (var i = 0; i < 4; i++) T1.q[i] += me.q[i] - op.q[i]; }
      (me.p || []).forEach(function (a) {
        var r = rowObj(a), k = me.t + '/' + r.name;
        if (!played(r)) return;
        var p = P[k] || (P[k] = { t: me.t, name: r.name, no: r.no, n: 0, g: [], sum: {} });
        p.no = r.no || p.no; p.n++; p.g.push({ g: g, r: r, op: op.t, win: me.s > op.s });
        PF.slice(3).concat(['reb']).forEach(function (f) { p.sum[f] = (p.sum[f] || 0) + r[f]; T1.sum[f] = (T1.sum[f] || 0) + r[f]; });
      });
    });
  });
  Object.keys(T).forEach(function (t) { T[t].n = T[t].g.filter(function (g) { return g.a.s !== null && g.b.s !== null; }).length; });
  var rank = Object.values(T).filter(function (t) { return t.n >= 3; }).sort(function (a, b) { return b.w / b.n - a.w / a.n || (b.pf - b.pa) / b.n - (a.pf - a.pa) / a.n; });
  rank.forEach(function (t, i) { t.rank = i + 1; });
  return (IX[d + y] = { T: T, P: P, games: games, rank: rank });
}
function av(sum, n) { return n ? ((sum || 0) / n).toFixed(1) : '-'; }
function pct(m, a) { return a ? Math.round(m / a * 100) : null; }
function fp(v) { return v === null ? '-' : v + '%'; }
function enc(s) { return encodeURIComponent(s); }
function plink(p) { return '#/mplayer/' + enc(p.t) + '/' + enc(p.name); }
function minGames(y) { return Math.max(2, Math.round(Math.max.apply(null, ix(y).rank.map(function (t) { return t.n; }).concat([0])) / 5)); } // 순위에 넣을 최소 경기 수
function leaders(T, y, f) { return Object.values(ix(y).P).filter(function (p) { return p.t === T.t && p.n >= Math.max(1, T.n / 3); }).sort(function (a, b) { return (b.sum[f] || 0) / b.n - (a.sum[f] || 0) / a.n; }); }

/* ---- 조각 ---- */
function mNav(on) {
  return '<nav class="nav"><div>' + [['#/m', '홈', 'home'], ['#/mgames', '경기', 'cal'], ['#/mplayers', '선수', 'man'], ['#/mteam', '분석', 'bar'], ['#/mvs', '비교', 'vs']].map(function (n) {
    return '<a href="' + n[0] + '"' + (n[2] === on ? ' class="on" aria-current="page"' : '') + '>' + svg({ home: IC.home, cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', man: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>', bar: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', vs: '<path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"/>' }[n[2]]) + n[1] + '</a>';
  }).join('') + '</div></nav>';
}
function topSeg(on) { // 위쪽 두 갈래: 우리 아이(직접 입력) · 자동 수집
  return '<div class="seg">' + [['', '#/', '직접 입력'], ['m', '#/m', '자동 수집']].map(function (x) {
    return '<a href="' + x[1] + '"' + (x[0] === on ? ' class="on" aria-current="page"' : '') + '>' + x[2] + '</a>';
  }).join('') + '</div>';
}
function mSeg() { // 자동 수집 안에서 부문 고르기 (기록이 있는 부문만)
  var ds = DV.filter(function (x) { return x[0] === mv.div || hasDiv(x[0]); });
  return topSeg('m') + (M && ds.length > 1 ? '<div class="divs">' + chips('mdiv', ds.map(function (x) { return x[0]; }), mv.div, ds.map(function (x) { return x[1]; })) + '</div>' : '');
}
function mYears() { var ys = years(); return ys.length < 2 ? '' : chips('myear', ys.map(String), String(mYear()), ys.map(function (y) { return y + '년도'; })); }
function mGameRow(g, t) { // t: 이 팀의 눈으로 (승/패)
  var flip = t && g.b.t === t, me = flip ? g.b : g.a, op = flip ? g.a : g.b, fin = g.a.s !== null && g.b.s !== null, r = fin ? (me.s > op.s ? '승' : me.s < op.s ? '패' : '무') : '';
  return '<a class="row" style="gap:10px" href="#/mgame/' + g.id + '">' + (t ? '<span class="' + wlClass(r) + '">' + (r || '-') + '</span>' : '') +
    '<span class="mid"><span>' + (t ? 'vs ' + esc(op.t) : esc(g.a.t) + ' · ' + esc(g.b.t)) + '</span><span class="sub">' + md(g.d) + ' · ' + esc(g.r) + (t ? ' · ' + esc(mCup(g.cup).name) : '') + '</span></span><span class="num sc">' + (fin ? me.s + ' : ' + op.s : esc(g.h || '예정')) + '</span>' + CHEV + '</a>';
}
function mSource() { return '<p class="sub">출처: 한국중고농구연맹 · 대한민국농구협회 공식 기록지<br>마지막으로 모은 날: ' + esc(M.at || '-') + '</p>'; }
function teamOptions(y, on, all) {
  return (all ? '<option value="">' + all + '</option>' : '') + Object.keys(ix(y).T).sort(function (a, b) { return a.localeCompare(b, 'ko'); }).map(function (t) { return '<option' + (t === on ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('');
}

/* ---- 화면 ---- */
// 다른 갈래의 경기·학교·선수를 열면 그 갈래로 바꾼다
function syncDiv() {
  var p = cur.p, g;
  if (!hasDiv(mv.div)) setDiv(hasDiv('m') ? 'm' : divOf(M.cups[0]));
  if (p === 'mgame' && (g = M.games.find(function (x) { return x.id === cur.id; }))) return setDiv(divOf(mCup(g.cup)));
  var keys = p === 'mteam' ? [cur.id] : p === 'mplayer' ? [cur.id + '/' + cur.id2] : p === 'mvs' ? [cur.id2, cur.id3] : [];
  keys = keys.filter(Boolean); if (!keys.length) return;
  var has = function (d) { return keys.some(function (k) { return Object.keys(M.cups.reduce(function (o, c) { if (divOf(c) === d) o[c.y] = 1; return o; }, {})).some(function (y) { var X = ix(+y, d); return X.T[k] || X.P[k]; }); }); };
  if (!has(mv.div)) { var o = DV.filter(function (x) { return has(x[0]); })[0]; if (o) setDiv(o[0]); }
}
function vMid() {
  if (MS !== 'ok') return vMidWait();
  syncDiv();
  var y = mYear(), p = cur.p;
  return p === 'mgames' ? vMGames(y) : p === 'mgame' ? vMGame() : p === 'mplayers' ? vMPlayers(y) : p === 'mplayer' ? vMPlayer(y) : p === 'mteam' ? vMTeam(y) : p === 'mvs' ? vMVs(y) : vMHome(y);
}
function vMidWait() {
  var t = MS === 'load' ? '<p class="empty">기록을 여는 중이에요…</p>' : MS === 'lock' ?
    '<h2>암호를 넣어 주세요</h2><p>학생 선수들의 이름이 들어 있어서 암호로 잠가 두었어요. 이 휴대폰에서는 한 번만 넣으면 돼요.</p><label>암호<input id="mpw" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="60"></label><p class="err" id="err" role="alert"></p><button class="btn" data-act="munlock">열기</button>' :
    '<h2>아직 받은 기록이 없어요</h2><p>인터넷에 연결한 뒤 다시 받아 보세요.</p><button class="btn" data-act="mretry">다시 받기</button>';
  return '<div class="body"><h1 class="h">자동 수집 기록</h1>' + mSeg() + '<div class="card">' + t + '</div></div>' + nav('');
}
function vMHome(y) {
  var X = ix(y), T = X.T[myTeam()], t = today();
  var head = '<div class="body"><div class="head"><div><div class="sub">' + DL() + ' · ' + y + ' 시즌</div><h1>' + (T ? esc(T.t) + (elem() ? '' : ' 농구부') : DL() + ' 기록') + '</h1></div><a class="round" href="#/set" aria-label="설정과 백업">' + svg(IC.set) + '</a></div>' + mSeg() + mYears();
  var pick = '<div class="card"><label>관심 ' + (elem() ? '팀' : '학교') + '<select data-m="team">' + teamOptions(y, myTeam(), elem() ? '팀을 골라 주세요' : '학교를 골라 주세요') + '</select></label>' + (T ? '' : '<p class="sub">' + (club() ? '클럽 팀들의 협회 대회 기록이에요. 궁금한 팀을 고르세요.' : elem() ? '학교 농구부와 엘리트 클럽 팀의 협회 대회 기록이에요. 궁금한 팀을 고르세요.' : '나중에 진학하고 싶은 학교나 궁금한 학교를 고르세요.') + ' 언제든 바꿀 수 있어요.</p>') + '</div>';
  var rank = '<div class="card"><h2>승률 순위 <span class="sub" style="font-weight:400">3경기 이상 ' + X.rank.length + '팀</span></h2><table class="box"><thead><tr><th>팀</th><th>승-패</th><th>득점</th><th>실점</th></tr></thead><tbody>' +
    X.rank.map(function (r) { return '<tr' + (T && r.t === T.t ? ' class="me"' : '') + '><td><a href="#/mteam/' + enc(r.t) + '"><span class="num">' + r.rank + '</span> ' + esc(r.t) + '</a></td><td>' + r.w + '-' + r.l + '</td><td>' + av(r.pf, r.n) + '</td><td>' + av(r.pa, r.n) + '</td></tr>'; }).join('') + '</tbody></table></div>';
  if (!T) return head + pick + rank + mSource() + '</div>' + mNav('home');
  var next = T.g.filter(function (g) { return g.a.s === null && g.d >= t; })[0], op = next && (next.a.t === T.t ? next.b.t : next.a.t);
  var last = T.g.filter(function (g) { return g.a.s !== null; }).slice(-5).reverse(), me = S.mid.me && X.P[S.mid.me];
  function lead(f, l) { var p = leaders(T, y, f)[0]; return p ? '<a class="lead" href="' + plink(p) + '"><span class="sub">' + l + '</span><span class="num">' + av(p.sum[f], p.n) + '</span><span>' + esc(p.name) + ' #' + esc(p.no) + '</span></a>' : ''; }
  return head + (me ? '<a class="card" href="' + plink(me) + '" style="gap:4px"><span class="sub">우리 아이</span><b>' + esc(me.name) + ' · ' + esc(me.t) + '</b><span>' + me.n + '경기 평균 ' + av(me.sum.pts, me.n) + '점 · 리바운드 ' + av(me.sum.reb, me.n) + ' · 어시스트 ' + av(me.sum.as, me.n) + '</span></a>' : '') +
    (next ? '<div class="dark"><div class="between sub"><span>다음 경기 · ' + esc(mCup(next.cup).name) + '</span><b style="color:#FDBA74">' + (next.d === t ? '오늘' : 'D-' + C.dayDiff(t, next.d)) + '</b></div><div class="between"><b>' + esc(T.t) + '</b><span class="sub">' + md(next.d) + ' ' + esc(next.h) + '</span><b>' + esc(op) + '</b></div><a class="btn" href="#/mteam/' + enc(op) + '">상대 분석 리포트 보기</a></div>' : '') +
    '<div class="card"><div class="between"><h2>시즌 성적</h2><span class="sub">' + (T.rank ? '승률 ' + X.rank.length + '팀 중 <b style="color:var(--acc)">' + T.rank + '위</b>' : '') + '</span></div><div class="stats">' + stat(T.w + '-' + T.l, '승-패') + stat(T.n ? Math.round(T.w / T.n * 100) + '%' : '-', '승률') + stat(av(T.pf, T.n), '평균 득점') + stat(av(T.pa, T.n), '평균 실점') + '</div></div>' +
    '<div class="card"><div class="between"><h2>최근 경기</h2><button class="link" data-act="mallgames" data-v="' + esc(T.t) + '">모두 보기</button></div>' + last.map(function (g) { return mGameRow(g, T.t); }).join('') + '</div>' +
    '<div class="card"><h2>팀 리더</h2><div class="leads">' + lead('pts', '득점') + lead('reb', '리바운드') + lead('as', '어시스트') + '</div></div>' + pick + rank + mSource() + '</div>' + mNav('home');
}
function vMGames(y) {
  var X = ix(y), cups = M.cups.filter(function (c) { return c.y === y && X.games.some(function (g) { return g.cup === c.id; }); });
  if (!cups.some(function (c) { return c.id === mv.cup; })) mv.cup = '';
  var tm = X.T[mv.team] ? mv.team : '', gs = X.games.filter(function (g) { return (!mv.cup || g.cup === mv.cup) && (!tm || g.a.t === tm || g.b.t === tm); }).reverse(), show = gs.slice(0, mv.more || 60);
  return '<div class="body"><h1 class="h">경기</h1>' + mYears() + '<div class="card"><label>대회<select data-m="cup"><option value="">모든 대회</option>' + cups.map(function (c) { return '<option value="' + c.id + '"' + (c.id === mv.cup ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></label><label>학교<select data-m="gteam">' + teamOptions(y, tm, '모든 학교') + '</select></label></div>' +
    '<div class="card"><h2>' + gs.length + '경기</h2>' + (show.map(function (g) { return mGameRow(g, tm); }).join('') || '<p class="empty">경기가 없어요.</p>') + (gs.length > show.length ? '<button class="btn line" data-act="mmore">더 보기</button>' : '') + '</div>' + mSource() + '</div>' + mNav('cal');
}
function vMGame() {
  var g = M.games.find(function (x) { return x.id === cur.id; });
  if (!g) return topBar('경기') + '<div class="body"><p class="empty">경기를 찾을 수 없어요.</p></div>' + mNav('cal');
  var s = g[mv.side === 'b' ? 'b' : 'a'], fin = g.a.s !== null, ot = g.a.q && (g.a.q[4] || g.b.q[4]);
  function q(x, o) { return '<tr><td>' + esc(x.t) + '</td>' + x.q.slice(0, ot ? 5 : 4).map(function (v, i) { return '<td' + (v > o.q[i] ? ' style="color:#FDBA74;font-weight:700"' : '') + '>' + v + '</td>'; }).join('') + '</tr>'; }
  return '<div class="dark flat"><div class="between"><button class="bare" data-act="back" aria-label="뒤로">' + svg(IC.back) + '</button><span class="sub" style="text-align:right">' + esc(mCup(g.cup).name) + '<br>' + esc(g.r) + ' · ' + g.d.replace(/-/g, '.') + ' ' + esc(g.h) + '</span></div>' +
    '<h1 class="score"><a href="#/mteam/' + enc(g.a.t) + '">' + esc(g.a.t) + '</a><span class="num">' + (fin ? g.a.s + ' : ' + g.b.s : 'vs') + '</span><a href="#/mteam/' + enc(g.b.t) + '">' + esc(g.b.t) + '</a></h1>' +
    (g.a.q ? '<table class="box dk"><thead><tr><th></th><th>1Q</th><th>2Q</th><th>3Q</th><th>4Q</th>' + (ot ? '<th>연장</th>' : '') + '</tr></thead><tbody>' + q(g.a, g.b) + q(g.b, g.a) + '</tbody></table>' : '') + '</div><div class="body">' +
    (/^https:\/\/(www\.)?youtu/.test(g.vod) ? '<a class="btn" href="' + esc(g.vod) + '" target="_blank" rel="noopener noreferrer">유튜브로 경기 영상 보기</a>' : '') +
    (g.a.p ? '<div class="card">' + chips('mside', ['a', 'b'], mv.side === 'b' ? 'b' : 'a', [g.a.t, g.b.t]) + '<div class="wide"><table class="box"><thead><tr><th>선수</th><th>시간</th><th>득점</th><th>리바</th><th>어시</th><th>스틸</th><th>블록</th>' + (elem() ? '<th>2점</th><th>3점</th><th>자유투</th>' : '<th>턴오버</th><th>2점</th><th>3점</th><th>자유투</th>') + '<th>파울</th></tr></thead><tbody>' +
      s.p.map(rowObj).filter(played).sort(function (a, b) { return b.pts - a.pts || b.sec - a.sec; }).map(function (r) {
        return '<tr' + (S.mid.me === s.t + '/' + r.name ? ' class="me"' : '') + '><td><a href="' + plink({ t: s.t, name: r.name }) + '">#' + esc(r.no) + ' ' + esc(r.name) + '</a></td><td>' + Math.floor(r.sec / 60) + ':' + ('0' + r.sec % 60).slice(-2) + '</td><td><b>' + r.pts + '</b></td><td>' + r.reb + '</td><td>' + r.as + '</td><td>' + r.st + '</td><td>' + r.bs + '</td><td>' + (elem() ? r.m2 + '</td><td>' + r.m3 + '</td><td>' + r.fm : r.to + '</td><td>' + r.m2 + '/' + r.a2 + '</td><td>' + r.m3 + '/' + r.a3 + '</td><td>' + r.fm + '/' + r.fa) + '</td><td>' + r.pf + '</td></tr>';
      }).join('') + '</tbody></table></div><p class="sub">표를 옆으로 밀면 더 볼 수 있어요.' + (elem() ? ' 초등 기록지에는 슛을 넣은 개수만 있어요.' : '') + '</p></div>' : '<div class="card"><p class="empty">' + (fin ? '선수별 기록지가 아직 없는 경기예요.' : '아직 열리지 않은 경기예요.') + '</p></div>') + mSource() + '</div>' + mNav('cal');
}
var SORTS = [['pts', '득점'], ['reb', '리바운드'], ['as', '어시스트'], ['st', '스틸'], ['bs', '블록'], ['m3', '3점슛']];
function mPlayerList(y) {
  var q = mv.q.trim(), min = minGames(y), ps = Object.values(ix(y).P), f = mv.sort;
  ps = q ? ps.filter(function (p) { return p.name.indexOf(q) >= 0 || p.t.indexOf(q) >= 0; }) : ps.filter(function (p) { return p.n >= min; });
  ps.sort(function (a, b) { return (b.sum[f] || 0) / b.n - (a.sum[f] || 0) / a.n || b.n - a.n; });
  return '<p class="sub">' + (q ? ps.length + '명 찾음' : min + '경기 이상 뛴 선수 · 한 경기 평균 · 50위까지') + '</p>' + (ps.slice(0, 50).map(function (p, i) {
    return '<a class="row" href="' + plink(p) + '"><span class="num" style="width:28px">' + (i + 1) + '</span><span class="mid"><span>' + esc(p.name) + ' <span class="sub">#' + esc(p.no) + '</span></span><span class="sub">' + esc(p.t) + ' · ' + p.n + '경기</span></span><span class="num sc">' + av(p.sum[f], p.n) + '</span>' + CHEV + '</a>';
  }).join('') || '<p class="empty">찾는 선수가 없어요.</p>');
}
function vMPlayers(y) {
  return '<div class="body"><h1 class="h">선수</h1>' + mYears() + '<input type="search" data-m="q" aria-label="선수나 학교 이름 찾기" placeholder="선수나 학교 이름 찾기" value="' + esc(mv.q) + '">' + chips('msort', SORTS.map(function (s) { return s[0]; }), mv.sort, SORTS.map(function (s) { return s[1]; })) +
    '<div class="card" id="mlist">' + mPlayerList(y) + '</div>' + mSource() + '</div>' + mNav('man');
}
function vMPlayer(y) {
  var key = cur.id + '/' + cur.id2, X = ix(y), p = X.P[key];
  if (!p) return topBar('선수') + '<div class="body">' + mYears() + '<p class="empty">' + y + '년 기록이 없는 선수예요.</p></div>' + mNav('man');
  var s = p.sum, T = X.T[p.t].sum, last = p.g.slice(-10), hi = Math.max.apply(null, last.map(function (x) { return x.r.pts; }).concat([1])), me = S.mid.me === key, min = minGames(y);
  var r = Object.values(X.P).filter(function (x) { return x.n >= min; }).sort(function (a, b) { return b.sum.pts / b.n - a.sum.pts / a.n; }).indexOf(p) + 1;
  var sh = [['2점', s.m2, s.a2, pct(T.m2, T.a2)], ['3점', s.m3, s.a3, pct(T.m3, T.a3)], ['자유투', s.fm, s.fa, pct(T.fm, T.fa)]];
  // 10개 이상 던진 슛 가운데 팀 평균보다 가장 많이 낮은 것
  var weak = elem() ? null : sh.filter(function (x) { return x[2] >= 10 && pct(x[1], x[2]) <= x[3] - 5; }).sort(function (a, b) { return (pct(a[1], a[2]) - a[3]) - (pct(b[1], b[2]) - b[3]); })[0];
  var half = Math.floor(p.n / 2), pts = p.g.map(function (x) { return x.r.pts; }), sumf = function (a) { return a.reduce(function (q, w) { return q + w; }, 0); }, diff = half >= 3 ? sumf(pts.slice(-half)) / half - sumf(pts.slice(0, half)) / half : null;
  return '<div class="dark flat"><div class="between"><button class="bare noprint" data-act="back" aria-label="뒤로">' + svg(IC.back) + '</button>' + (mv.div !== 'm' ? '' : '<button class="bare noprint" data-act="mme" data-v="' + esc(key) + '" aria-pressed="' + me + '">' + (me ? '★ 우리 아이' : '☆ 우리 아이로 표시') + '</button>') + '</div>' +
    '<div class="between"><div style="display:flex;gap:14px;align-items:center;min-width:0"><span class="num back">' + esc(p.no) + '</span><div><h1>' + esc(p.name) + '</h1><a class="sub" href="#/mteam/' + enc(p.t) + '">' + esc(p.t) + ' · ' + y + ' 시즌 ' + p.n + '경기</a></div></div>' + (r ? '<div style="text-align:right;white-space:nowrap"><div class="sub">' + DL() + ' 득점</div><b style="color:#FDBA74;font-size:18px">' + r + '위</b></div>' : '') + '</div>' +
    '<div class="stats">' + stat(av(s.pts, p.n), '득점') + stat(av(s.reb, p.n), '리바운드') + stat(av(s.as, p.n), '어시스트') + stat(av(s.st, p.n), '스틸') + '</div></div><div class="body">' + mYears() +
    '<div class="card"><div class="between"><h2>경기별 득점</h2><span class="sub">최근 ' + last.length + '경기</span></div><div class="bars">' + last.map(function (x) { return '<a href="#/mgame/' + x.g.id + '" aria-label="' + md(x.g.d) + ' ' + x.r.pts + '점"><span class="num">' + x.r.pts + '</span><i style="background:#C2410C;height:' + Math.round(x.r.pts / hi * 108) + 'px"></i></a>'; }).join('') + '</div>' +
    (diff === null ? '' : '<p class="sub">시즌 앞 절반보다 뒤 절반 평균 득점이 <b>' + (diff >= 0 ? '+' : '') + diff.toFixed(1) + '점</b></p>') + '</div>' +
    (elem() ? '<div class="card"><h2>슛 성공 <span class="sub" style="font-weight:400">한 경기 평균 · 초등 기록지에는 시도 수가 없어요</span></h2>' + sh.map(function (x) { var v = x[1] / p.n, hi2 = Math.max(s.m2, s.m3, s.fm, 1) / p.n; return '<div class="shot"><span>' + x[0] + '</span><div><i style="width:' + Math.round(v / hi2 * 100) + '%"></i></div><b>' + v.toFixed(1) + '</b><span class="sub">' + x[1] + '개</span></div>'; }).join('') + '</div>' :
    '<div class="card"><h2>슛 성공률</h2>' + sh.map(function (x) { var v = pct(x[1], x[2]); return '<div class="shot"><span>' + x[0] + '</span><div><i style="width:' + (v || 0) + '%"></i></div><b>' + fp(v) + '</b><span class="sub">' + x[1] + '/' + x[2] + '</span></div>'; }).join('') + '</div>') +
    (weak ? '<div class="card noprint" style="background:#FFF7ED"><h2 style="color:#9A3412">보완하면 좋을 점</h2><p>' + weak[0] + ' 성공률이 ' + pct(weak[1], weak[2]) + '%로 팀 평균 ' + weak[3] + '%보다 낮아요.</p><a class="btn line" href="https://parksunggyu130.github.io/basketball-trainer/" target="_blank" rel="noopener noreferrer">농구 훈련 앱 열기</a></div>' : '') +
    '<div class="card"><h2>경기 기록</h2><div class="wide"><table class="box"><thead><tr><th>경기</th><th>득점</th><th>리바</th><th>어시</th><th>스틸</th><th>3점</th></tr></thead><tbody>' + p.g.slice().reverse().map(function (x) {
      return '<tr><td><a href="#/mgame/' + x.g.id + '">' + +x.g.d.slice(5, 7) + '.' + +x.g.d.slice(8) + ' ' + esc(x.op) + ' ' + (x.win ? '승' : '패') + '</a></td><td><b>' + x.r.pts + '</b></td><td>' + x.r.reb + '</td><td>' + x.r.as + '</td><td>' + x.r.st + '</td><td>' + (elem() ? x.r.m3 : x.r.m3 + '/' + x.r.a3) + '</td></tr>';
    }).join('') + '</tbody></table></div></div><a class="btn noprint" href="' + vsHash('p', key, me || mv.div !== 'm' ? '' : S.mid.me) + '">다른 선수와 비교하기</a><button class="btn line noprint" data-act="print">이 선수 기록 PDF로 저장</button>' + mSource() + '</div>' + mNav('man');
}
function keyPoints(T, y) {
  var X = ix(y), out = [], s = T.sum, d = T.q.map(function (v) { return v / T.qn; }), L = { a2: 0, a3: 0 };
  Object.values(X.T).forEach(function (t) { L.a2 += t.sum.a2 || 0; L.a3 += t.sum.a3 || 0; });
  if (T.qn >= 3) {
    var lo = d.indexOf(Math.min.apply(null, d)), up = d.indexOf(Math.max.apply(null, d));
    if (d[up] > 1) out.push((up + 1) + '쿼터에 강해요. 평균 +' + d[up].toFixed(1) + '점');
    if (d[lo] < -1) out.push((lo + 1) + '쿼터에 약해요. 평균 ' + d[lo].toFixed(1) + '점');
    else if (lo !== up) out.push('상대적으로 ' + (lo + 1) + '쿼터가 약해요. 평균 ' + (d[lo] >= 0 ? '+' : '') + d[lo].toFixed(1) + '점');
  }
  var p = leaders(T, y, 'pts')[0];
  if (p && s.pts) {
    var tp = 0; p.g.forEach(function (x) { tp += x.g.a.t === T.t ? x.g.a.s : x.g.b.s; });
    out.push('#' + p.no + ' ' + p.name + ' 선수가 뛴 경기에서 팀 득점의 ' + Math.round(p.sum.pts / tp * 100) + '%를 넣었어요');
  }
  if (s.a3) {
    var r = Math.round(s.a3 / (s.a2 + s.a3) * 100), l = Math.round(L.a3 / (L.a2 + L.a3) * 100);
    out.push('슛 가운데 3점 시도가 ' + r + '% (' + DL() + ' 평균 ' + l + '%), 성공률 ' + pct(s.m3, s.a3) + '%' + (r >= l + 5 ? ' → 외곽 수비가 중요해요' : r <= l - 5 ? ' → 골밑 수비가 중요해요' : ''));
  }
  return out;
}
function vMTeam(y) {
  var X = ix(y), T = X.T[cur.id || myTeam()], mine = myTeam();
  var pick = '<div class="card"><label>분석할 학교<select data-m="scout">' + teamOptions(y, T ? T.t : '', T ? '' : '학교를 골라 주세요') + '</select></label></div>';
  if (!T) return '<div class="body"><h1 class="h">팀 분석</h1>' + mYears() + pick + '</div>' + mNav('bar');
  var fin = T.g.filter(function (g) { return g.a.s !== null; }), d = T.q.map(function (v) { return T.qn ? v / T.qn : 0; }), hi = Math.max.apply(null, d.map(Math.abs).concat([1])), kp = keyPoints(T, y);
  var vs = mine && mine !== T.t ? fin.filter(function (g) { return g.a.t === mine || g.b.t === mine; }).reverse() : [];
  return '<div class="body"><div><div class="sub">팀 분석 · ' + y + ' 시즌</div><h1 class="h">' + esc(T.t) + '</h1><div class="sub">' + T.w + '승 ' + T.l + '패' + (T.rank ? ' · 승률 ' + T.rank + '위' : '') + ' · 평균 ' + av(T.pf, T.n) + '득점 ' + av(T.pa, T.n) + '실점</div></div>' + mYears() +
    '<div style="display:flex;gap:6px;align-items:center" class="sub">최근 경기 ' + fin.slice(-5).map(function (g) { var w = g.a.t === T.t ? g.a.s - g.b.s : g.b.s - g.a.s, r = w > 0 ? '승' : w < 0 ? '패' : '무'; return '<span class="' + wlClass(r) + '">' + r + '</span>'; }).join('') + '</div>' +
    (kp.length ? '<div class="dark"><b>핵심 포인트</b><ul>' + kp.map(function (k) { return '<li>' + esc(k) + '</li>'; }).join('') + '</ul></div>' : '') +
    (T.qn ? '<div class="card"><div class="between"><h2>쿼터별 평균 득실차</h2><span class="sub">' + T.qn + '경기</span></div>' + d.map(function (v, i) { return '<div class="qd"><span>' + (i + 1) + 'Q</span><div><i style="width:' + Math.abs(v) / hi * 50 + '%;' + (v < 0 ? 'right:50%;background:#EA580C' : 'left:50%;background:#1D4ED8') + '"></i></div><b>' + (v > 0 ? '+' : '') + v.toFixed(1) + '</b></div>'; }).join('') + '</div>' : '') +
    '<div class="card"><h2>주요 선수</h2><table class="box"><thead><tr><th>선수</th><th>득점</th><th>리바</th><th>어시</th><th>' + (elem() ? '3점' : '3점%') + '</th></tr></thead><tbody>' + leaders(T, y, 'pts').slice(0, 8).map(function (p) { return '<tr><td><a href="' + plink(p) + '">#' + esc(p.no) + ' ' + esc(p.name) + '</a></td><td><b>' + av(p.sum.pts, p.n) + '</b></td><td>' + av(p.sum.reb, p.n) + '</td><td>' + av(p.sum.as, p.n) + '</td><td>' + (elem() ? av(p.sum.m3, p.n) : fp(pct(p.sum.m3, p.sum.a3))) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
    (mine && mine !== T.t ? '<div class="card"><h2>' + esc(mine) + '과 맞대결</h2>' + (vs.map(function (g) { return mGameRow(g, mine); }).join('') || '<p class="sub">' + y + '년에는 만난 적이 없어요.</p>') + '</div>' : '') +
    '<div class="card"><label>내 메모 (이 휴대폰에만 저장)<textarea data-m="memo" data-t="' + esc(T.t) + '" rows="3" maxlength="2000">' + esc(S.mid.memo[T.t] || '') + '</textarea></label></div>' +
    '<a class="btn" href="' + vsHash('t', T.t, mine === T.t ? '' : mine) + '">다른 팀과 비교하기</a><button class="btn line" data-act="mallgames" data-v="' + esc(T.t) + '">' + esc(T.t) + ' 경기 모두 보기</button>' + pick + mSource() + '</div>' + mNav('bar');
}

/* ---- 누르기 ---- */
function midSave() { S.mid.up = Date.now(); save(); }
Object.assign(ACT, {
  myear: function (v) { mv.y = +v; redraw(); },
  msort: function (v) { mv.sort = v; redraw(); },
  mside: function (v) { mv.side = v; redraw(); },
  mmore: function () { mv.more = (mv.more || 60) + 60; redraw(); },
  mallgames: function (v) { mv.team = v; mv.cup = ''; mv.more = 0; go('#/mgames'); },
  mme: function (v) { S.mid.me = S.mid.me === v ? '' : v; if (S.mid.me) S.mid.team = v.split('/')[0]; midSave(); redraw(); },
  mdiv: function (v) { setDiv(v); if (location.hash === '#/m') { scrollTo(0, 0); redraw(); } else location.hash = '#/m'; }, // 주소가 그대로면 hashchange 가 없으니 직접 그린다
  mretry: function () { MS = 'load'; redraw(); midLoad(); },
  munlock: async function (v, b) {
    var pw = $('#mpw').value; if (!pw.trim()) return bad('암호를 적어 주세요.', '#mpw');
    b.disabled = true; b.textContent = '여는 중…';
    try { var key = await midDerive(midEnv, pw); M = await midDecrypt(midEnv, key); IX = {}; MS = 'ok'; try { localStorage.setItem(MKEY, key); } catch (e) {} redraw(); }
    catch (e) { b.disabled = false; b.textContent = '열기'; bad('암호가 맞지 않아요.', '#mpw'); }
  }
});
document.addEventListener('input', function (e) {
  var k = e.target.dataset.m, v = e.target.value;
  if (k === 'q') { mv.q = v; $('#mlist').innerHTML = mPlayerList(mYear()); }
  if (k === 'memo') { if (v.trim()) S.mid.memo[e.target.dataset.t] = v; else delete S.mid.memo[e.target.dataset.t]; midSave(); }
});
document.addEventListener('change', function (e) {
  var k = e.target.dataset.m, v = e.target.value;
  if (k === 'team') { setMyTeam(v); midSave(); redraw(); }
  if (k === 'cup') { mv.cup = v; mv.more = 0; redraw(); }
  if (k === 'gteam') { mv.team = v; mv.more = 0; redraw(); }
  if (k === 'scout' && v) go('#/mteam/' + enc(v));
});
