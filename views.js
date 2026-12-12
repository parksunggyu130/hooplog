// 화면 그리기: 기록(S)과 입력 중인 내용(F)을 HTML 문자열로 바꾼다. 누르기 처리는 app.js
var $ = function (s) { return document.querySelector(s); };
function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function today() { return C.ymd(new Date()); }
function svg(p, s) { return '<svg width="' + (s || 22) + '" height="' + (s || 22) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">' + p + '</svg>'; }
var IC = {
  back: '<path d="M15 6l-6 6 6 6"/>', chev: '<path d="M9 6l6 6-6 6"/>', home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  cup: '<path d="M7 4h10v6a5 5 0 0 1-10 0zM7 6H4c0 3 1 5 3 5M17 6h3c0 3-1 5-3 5M12 15v5M8 20h8"/>', add: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
  grow: '<path d="M3 17l6-6 4 4 8-9M15 6h6v6"/>', medal: '<circle cx="12" cy="15" r="6"/><path d="M9 10L6 3M15 10l3-7"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  set: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/>'
};
var CHEV = '<span style="color:#6B7280;display:flex">' + svg(IC.chev, 16) + '</span>';
var F = null; // 지금 입력 중인 내용
var view = { season: null, kind: null };

function md(d) { return +d.slice(5, 7) + '월 ' + +d.slice(8) + '일'; }
function range(c) { return c.from === c.to ? md(c.from) : c.from.slice(0, 7) === c.to.slice(0, 7) ? md(c.from).replace('일', '') + '~' + +c.to.slice(8) + '일' : md(c.from) + '~' + md(c.to); }
function kid() { return esc(S.name) || '우리 아이'; }
function wlClass(r) { return 'wl ' + (r === '승' ? 'w' : r === '패' ? 'l' : ''); }

/* ---- 공통 조각 ---- */
function topBar(title, right) { return '<div class="top"><button class="ic" data-act="back" aria-label="뒤로">' + svg(IC.back) + '</button><h1>' + esc(title) + '</h1>' + (right || '') + '</div>'; }
function nav(on) {
  return '<nav class="nav"><div>' + [['#/', '홈', 'home'], ['#/cups', '대회', 'cup'], ['#/game/new', '기록하기', 'add'], ['#/growth', '성장', 'grow']].map(function (n) {
    return '<a href="' + n[0] + '"' + (n[2] === on ? ' class="on" aria-current="page"' : '') + '>' + svg(IC[n[2]]) + n[1] + '</a>';
  }).join('') + '</div></nav>';
}
function stat(v, l) { return '<div><div class="num">' + esc(v) + '</div><div class="sub">' + esc(l) + '</div></div>'; }
function gamesOf(id) { return C.sortGames(S.games.filter(function (g) { return g.cup === id; })); }
function cupRow(c) {
  var gs = gamesOf(c.id), r = C.RANKS.indexOf(c.rank);
  return '<a class="row" href="#/cup/' + c.id + '"><span class="rank r' + (r === 0 ? 1 : r === 1 ? 2 : r <= 3 ? 3 : 0) + '">' + esc(c.rank) + '</span>' +
    '<span class="mid"><span style="font-weight:500">' + esc(c.name) + '</span><span class="sub">' + range(c) + ' · ' + c.kind + '</span></span>' +
    '<b style="font-size:13px;white-space:nowrap">' + (gs.length ? C.wl(gs).text : '') + '</b>' + CHEV + '</a>';
}
function gameRow(g) {
  var r = C.result(g);
  return '<a class="row" style="gap:10px" href="#/game/' + g.id + '"><span class="' + wlClass(r) + '">' + (r || '-') + '</span>' +
    '<span class="mid"><span>' + (esc(g.opp) || '상대 팀') + ' <span class="sub">' + (g.cup ? esc(g.round) : md(g.date)) + '</span></span>' +
    '<span class="sub">' + C.points(S, g) + '점' + (g.simple ? '' : ' · 리바운드 ' + g.reb + ' · 어시스트 ' + g.ast) + '</span></span>' +
    '<span class="num sc">' + (r ? g.us + ' : ' + g.them : '- : -') + '</span>' + CHEV + '</a>';
}
function chips(act, xs, on, names) {
  return '<div class="chips">' + xs.map(function (x, i) {
    var y = Array.isArray(on) ? on.indexOf(x) >= 0 : on === x;
    return '<button type="button" class="chip' + (y ? ' on' : '') + '" aria-pressed="' + y + '" data-act="' + act + '" data-v="' + esc(x) + '">' + esc(names ? names[i] : x) + '</button>';
  }).join('') + '</div>';
}
function inp(label, k, type, ph) {
  return '<label>' + label + '<input id="f-' + k + '" data-f="' + k + '" type="' + (type || 'text') + '" value="' + esc(F[k]) + '" maxlength="80" autocomplete="off"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + '></label>';
}
function media(o) {
  return '<div class="pics">' +
    o.photos.map(function (p) { return '<button type="button" data-act="photo" data-v="' + p + '" aria-label="사진 크게 보기"><img data-pid="' + p + '" alt=""></button>'; }).join('') +
    o.links.map(function (l, i) { return '<button type="button" data-act="video" data-v="' + i + '">' + esc(l.t || '영상') + '<br>보기</button>'; }).join('') +
    '<button type="button" class="add" data-act="addphoto">＋ 사진</button><button type="button" class="add" data-act="addlink">＋ 영상 링크</button></div>';
}

/* ---- 학년도별로 모으기 ---- */
function seasons() {
  var y = {}; y[C.season(today())] = 1;
  S.cups.forEach(function (c) { if (c.from <= today()) y[C.season(c.from)] = 1; });
  S.games.forEach(function (g) { y[C.gameSeason(S, g)] = 1; });
  return Object.keys(y).map(Number).sort();
}
function curSeason() { return seasons().indexOf(view.season) >= 0 ? view.season : C.season(today()); }
function seasonChips() { var ys = seasons(); return ys.length < 2 ? '' : chips('season', ys.map(String), String(curSeason()), ys.map(C.grade)); }
function inSeason(y) {
  var t = today();
  return {
    cups: C.sortCups(S.cups.filter(function (c) { return C.season(c.from) === y && c.from <= t; })),
    games: C.sortGames(S.games.filter(function (g) { return C.gameSeason(S, g) === y; }))
  };
}
// 득점 평균은 경기 방식별로 따로 낸다. 5대5가 있으면 5대5가 먼저
function kindsIn(gs) { return C.KINDS.filter(function (k) { return gs.some(function (g) { return C.kindOf(S, g) === k; }); }); }
function ofKind(gs, k) { return gs.filter(function (g) { return C.kindOf(S, g) === k; }); }
function bestRank(cs) { return C.RANKS.slice(0, -1).find(function (r) { return cs.some(function (c) { return c.rank === r; }); }) || '-'; }

/* ---- 화면 ---- */
function vHome() {
  var y = curSeason(), d = inSeason(y), k = kindsIn(d.games)[0] || '5대5', t = today();
  var next = C.sortCups(S.cups.filter(function (c) { return c.from > t; })).reverse();
  var free = d.games.filter(function (g) { return !g.cup; });
  var old = S.games.length + S.cups.length >= 3 && Date.now() - S.backup > 30 * 864e5;
  return '<div class="body"><div class="head"><div><div class="sub">' + C.grade(y) + ' · ' + y + '학년도</div><h1>' + kid() + ' 농구 기록</h1></div><a class="round" href="#/set" aria-label="설정과 백업">' + svg(IC.set) + '</a></div>' +
    topSeg('') + seasonChips() +
    '<div class="dark"><div class="between" style="font-size:13px"><b>' + (y === C.season(t) ? '올해' : C.grade(y)) + ' 성적</b><span class="sub">대회 ' + d.cups.length + '개 · ' + d.games.length + '경기</span></div>' +
    '<div class="stats">' + stat(C.wl(d.games).text, '전체') + stat(C.stats(S, ofKind(d.games, k)).pts, k + ' 평균 득점') + stat(bestRank(d.cups), '최고 성적') + '</div></div>' +
    '<a class="btn" href="#/game/new">＋ 경기 기록하기</a>' +
    '<div class="card"><div class="between"><h2>참가한 대회</h2><a class="link" href="#/cup/new">＋ 대회 추가</a></div>' +
    (d.cups.map(cupRow).join('') || '<p class="empty">아직 적은 대회가 없어요.<br>‘대회 추가’를 눌러 첫 대회를 적어 보세요.</p>') + '</div>' +
    next.map(function (c) {
      return '<a class="card" href="#/cup/' + c.id + '" style="gap:4px"><span class="between sub"><span>다음 대회</span><b style="color:var(--acc)">D-' + C.dayDiff(t, c.from) + '</b></span><b>' + esc(c.name) + '</b>' +
        '<span class="sub">' + range(c) + ' · ' + c.kind + (c.div ? ' · ' + esc(c.div) : '') + '</span></a>';
    }).join('') +
    (free.length ? '<div class="card"><h2>연습 · 친선 경기</h2>' + free.map(gameRow).join('') + '</div>' : '') +
    (old ? '<a class="card" href="#/set" style="gap:2px"><b>백업할 때가 됐어요</b><span class="sub">기록은 이 기기에만 있어요. 눌러서 백업 파일을 만들어 두세요.</span></a>' : '') +
    '</div>' + nav('home');
}
function vCups() {
  var by = {};
  C.sortCups(S.cups).forEach(function (c) { var y = C.season(c.from); (by[y] = by[y] || []).push(c); });
  return '<div class="body"><div class="head"><h1>대회</h1><a class="link" href="#/cup/new">＋ 대회 추가</a></div>' +
    (Object.keys(by).sort().reverse().map(function (y) { return '<div class="card"><h2>' + C.grade(+y) + '</h2>' + by[y].map(cupRow).join('') + '</div>'; }).join('') ||
      '<div class="card"><p class="empty">아직 적은 대회가 없어요.</p></div>') + '</div>' + nav('cup');
}
function vCup(c) {
  var gs = gamesOf(c.id), s = C.stats(S, gs), note = 'style="white-space:pre-wrap;overflow-wrap:anywhere"';
  return '<div class="dark flat"><div class="between"><button class="bare" data-act="back" aria-label="뒤로">' + svg(IC.back) + '</button><a class="bare" href="#/cup/' + c.id + '/edit">' + svg(IC.edit, 18) + '고치기</a></div>' +
    '<div class="between"><div style="min-width:0"><h1>' + esc(c.name) + '</h1><div class="sub">' + [c.from.slice(0, 4) + '년 ' + range(c), c.kind, esc(c.place), esc(c.div)].filter(Boolean).join(' · ') + '</div></div>' +
    '<b style="font-size:18px;color:#FDBA74;white-space:nowrap">' + (c.rank === '미정' ? '' : esc(c.rank)) + '</b></div>' +
    '<div class="stats">' + stat(s.wl.text.replace(/ /g, ''), '팀 성적') + stat(s.pts, '평균 득점') + stat(s.reb, '리바운드') + stat(s.ast, '어시스트') + '</div>' +
    (c.awards.length ? '<div class="prize"><span style="color:#FDBA74;display:flex">' + svg(IC.medal, 20) + '</span><span class="sub" style="white-space:nowrap">개인상</span><b>' + c.awards.map(esc).join(', ') + '</b></div>' : '') + '</div>' +
    '<div class="body"><div class="card"><div class="between"><h2>경기 ' + gs.length + '개</h2><a class="link" href="#/game/new/' + c.id + '">＋ 경기 추가</a></div>' + (gs.map(gameRow).join('') || '<p class="empty">아직 적은 경기가 없어요.</p>') + '</div>' +
    '<div class="card"><div class="between"><h2>대회 돌아보기</h2><button class="link" data-act="review">' + (c.good || c.next ? '고치기' : '적기') + '</button></div>' +
    (c.good ? '<p ' + note + '><b>잘한 점</b> ' + esc(c.good) + '</p>' : '') + (c.next ? '<p ' + note + '><b>다음 목표</b> ' + esc(c.next) + '</p>' : '') +
    (c.good || c.next ? '' : '<p class="sub">잘한 점과 다음 목표를 적어 두세요.</p>') + '</div>' +
    '<div class="card"><h2>사진 · 영상</h2>' + media(c) + '</div></div>' + nav('cup');
}
function divs(y) {
  var g = 5 + y - 2026;
  return [g - 1, g, g + 1].filter(function (n) { return n >= 1 && n <= 6; }).map(function (n) { return n + '학년부'; }).concat(['통합부']);
}
function scoreChips() {
  return F.kind === '3대3' ? '<div class="sub">3대3 점수 세는 법</div>' + chips('score', ['12', '23'], F.score, ['안쪽 1점 · 바깥 2점', '안쪽 2점 · 바깥 3점']) : '';
}
function vCupForm() {
  var n = F.isNew, ds = divs(C.season(C.isDate(F.from) ? F.from : today()));
  if (F.div && ds.indexOf(F.div) < 0) ds.push(F.div);
  return topBar(n ? '대회 추가' : '대회 고치기', n ? '' : '<button class="ic" data-act="delcup" aria-label="대회 지우기">' + svg(IC.trash) + '</button>') +
    '<div class="body form"><div class="card">' + inp('대회 이름', 'name', 'text', '예: 가을 유소년 대회') +
    '<div class="two">' + inp('시작일', 'from', 'date') + inp('종료일', 'to', 'date') + '</div><div class="two">' + inp('장소', 'place') + inp('소속 팀', 'team') + '</div></div>' +
    '<div class="card"><div class="sub">경기 방식</div>' + chips('kind', C.KINDS, F.kind) + scoreChips() + '<div class="sub">참가 부문</div>' + chips('div', ds, F.div) + '</div>' +
    '<div class="card"><div class="sub">최종 성적 (나중에 골라도 돼요)</div>' + chips('rank', C.RANKS, F.rank) +
    '<div class="sub">개인상 (받은 상만 골라요)</div>' + chips('award', C.AWARDS.concat(['직접 입력']), F.got.concat(F.custom ? ['직접 입력'] : [])) +
    (F.custom ? inp('상 이름 (여러 개면 쉼표로)', 'award') : '') + '</div></div>' +
    '<div class="save"><p class="err" id="err" role="alert"></p>' +
    (cur.id2 === 'game' ? '<button class="btn" data-act="savecup" data-v="back">저장하고 경기로 돌아가기</button>' : n ? '<button class="btn" data-act="savecup" data-v="game">저장하고 경기 기록하기</button><button class="btn plain" data-act="savecup">대회 성적만 저장</button>' : '<button class="btn" data-act="savecup">저장</button>') + '</div>';
}
function scored() { return { us: F.us === '' ? null : +F.us, them: F.them === '' ? null : +F.them }; }
function scoreIn(l, k) { return '<label>' + l + '<input class="big" id="f-' + k + '" data-f="' + k + '" inputmode="numeric" maxlength="3" autocomplete="off" value="' + esc(F[k]) + '"></label>'; }
function vGameForm() {
  var n = F.isNew, low = C.is12(C.cupOf(S, F) || F), r = C.result(scored());
  var cnt = [['p2', low ? '1점슛' : '2점슛'], ['p3', low ? '2점슛' : '3점슛'], ['ft', '자유투'], ['reb', '리바운드'], ['ast', '어시스트'], ['stl', '스틸']];
  var round = '<label>단계<select id="f-round" data-f="round">' + C.ROUNDS.map(function (x) { return '<option' + (x === F.round ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></label>';
  return topBar(n ? '경기 기록하기' : '경기 고치기', n ? '<button class="link" data-act="clear" style="padding:0 8px">새로 쓰기</button>' : '<button class="ic" data-act="delgame" aria-label="경기 지우기">' + svg(IC.trash) + '</button>') +
    '<div class="body form"><div class="card">' + (n ? '<div class="between"><span class="sub">대회가 목록에 없으면</span><button class="link" data-act="addcup">＋ 대회 추가</button></div>' : '') + '<label>대회<select id="f-cup" data-f="cup">' +
    C.sortCups(S.cups).map(function (x) { return '<option value="' + x.id + '"' + (x.id === F.cup ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') +
    '<option value=""' + (F.cup ? '' : ' selected') + '>대회 없음 (연습·친선 경기)</option></select></label>' +
    '<div class="two">' + inp('날짜', 'date', 'date') + (F.cup ? round : inp('상대 팀', 'opp')) + '</div>' +
    (F.cup ? inp('상대 팀', 'opp') : '<div class="sub">경기 방식</div>' + chips('kind', C.KINDS, F.kind) + scoreChips()) + '</div>' +
    '<div class="card"><div class="between"><h2>경기 점수</h2><span id="res" class="' + wlClass(r) + '">' + (r || '입력 전') + '</span></div><div class="vs">' + scoreIn('우리 팀', 'us') + '<span>:</span>' + scoreIn('상대 팀', 'them') + '</div></div>' +
    '<div class="card"><div class="between"><h2>' + kid() + ' <span class="num" id="pts" style="font-size:24px;color:var(--acc)">' + C.points(S, F) + '</span>점</h2>' +
    '<button class="link" data-act="more" aria-expanded="' + !F.simple + '">' + (F.simple ? '리바운드 등도 적기' : '득점만 적기') + '</button></div><div class="cnts">' +
    (F.simple ? cnt.slice(0, 3) : cnt).map(function (x) {
      return '<div class="cnt"><div><span>' + x[1] + '</span><span class="num" id="n-' + x[0] + '">' + F[x[0]] + '</span></div><p>' +
        '<button type="button" data-act="dec" data-v="' + x[0] + '" aria-label="' + x[1] + ' 빼기">−</button><button type="button" class="p" data-act="inc" data-v="' + x[0] + '" aria-label="' + x[1] + ' 더하기">＋</button></p></div>';
    }).join('') + '</div></div>' +
    '<div class="card"><label>한 줄 메모<textarea id="f-memo" data-f="memo" rows="2" maxlength="2000">' + esc(F.memo) + '</textarea></label>' + media(F) + '</div></div>' +
    '<div class="save"><p class="err" id="err" role="alert"></p><button class="btn" data-act="savegame">저장</button></div>';
}
function vGrowth() {
  var y = curSeason(), d = inSeason(y), ks = kindsIn(d.games), k = ks.indexOf(view.kind) >= 0 ? view.kind : ks[0] || '5대5';
  var gs = ofKind(d.games, k).reverse(), s = C.stats(S, gs), hi = Math.max(1, s.max || 0), now = C.season(today());
  var col = ['#93C5FD', '#C2410C', '#1D4ED8', '#FDBA74'], groups = [];
  gs.forEach(function (g) { if (groups.indexOf(g.cup) < 0) groups.push(g.cup); });
  var hs = S.heights.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }), h0 = hs[0], h = hs[hs.length - 1];
  var up = h ? Math.round((h.cm - h0.cm) * 10) / 10 : 0;
  var best = gs.find(function (g) { return C.points(S, g) === s.max; }), bc = best && C.cupOf(S, best);
  var aw = [];
  C.sortCups(S.cups).forEach(function (c) { c.awards.forEach(function (a) { aw.push([a, c]); }); });
  function bar(g) {
    var p = C.points(S, g);
    return '<a href="#/game/' + g.id + '" aria-label="' + md(g.date) + ' ' + p + '점"><span class="num">' + p + '</span><i style="height:' + Math.round(p / hi * 108) + 'px;background:' + col[groups.indexOf(g.cup) % 4] + '"></i></a>';
  }
  function group(id, i) {
    var c = S.cups.find(function (x) { return x.id === id; });
    return '<div class="between" style="font-size:13px"><span style="display:flex;gap:6px;align-items:center;min-width:0;overflow-wrap:anywhere"><i style="width:10px;height:10px;flex:none;border-radius:3px;background:' + col[i % 4] + '"></i>' +
      (c ? esc(c.name) : '연습 · 친선') + '</span><span style="white-space:nowrap">평균 <b>' + C.stats(S, gs.filter(function (g) { return g.cup === id; })).pts + '점</b></span></div>';
  }
  function step(yy, txt) {
    var q = inSeason(yy), on = yy === now, mid = yy >= 2028;
    return '<div class="step' + (on ? ' on' : '') + '" style="color:' + (on ? '#C2410C' : mid ? '#1D4ED8' : '#4B5563') + '"><i></i><span class="mid"><b>' + yy + '학년도 · ' + C.grade(yy) + '</b><br><span class="sub">' +
      (q.games.length || q.cups.length ? '대회 ' + q.cups.length + '개, ' + q.games.length + '경기' : mid && M && S.mid.me && ix(yy, 'm').P[S.mid.me] ? ix(yy, 'm').P[S.mid.me].n + '경기 자동 수집' : txt) + '</span></span><b style="font-size:13px">' + (on ? '기록 중' : yy < now ? '지난 기록' : mid ? '자동 수집' : '직접 입력') + '</b></div>';
  }
  return '<div class="body"><div><div class="sub">초등학교부터 중학교까지</div><h1 class="h">성장 기록</h1></div>' + seasonChips() +
    '<div class="card"><div class="between"><h2>경기별 득점</h2><span class="sub">' + C.grade(y) + ' ' + k + ' · ' + gs.length + '경기</span></div>' + (ks.length > 1 ? chips('gkind', ks, k) : '') +
    (gs.length ? '<div class="bars">' + gs.map(bar).join('') + '</div>' + groups.map(group).join('') : '<p class="empty">경기를 적으면 그래프가 나와요.</p>') + '</div>' +
    '<div class="two" style="gap:10px"><button class="card tilebox" data-act="height"><span class="sub">키</span><span class="num tile">' + (h ? h.cm + 'cm' : '－') + '</span><span class="sub">' +
    (!h ? '눌러서 적기' : hs.length > 1 ? md(h0.date) + '보다 ' + (up >= 0 ? '+' : '') + up + 'cm' : md(h.date) + '에 쟀어요') + '</span></button>' +
    '<div class="card tilebox"><span class="sub">한 경기 최다 득점</span><span class="num tile">' + (best ? s.max + '점' : '－') + '</span><span class="sub">' + (best ? (bc ? esc(bc.name) + ' ' + esc(best.round) : md(best.date)) : '') + '</span></div></div>' +
    '<div class="card"><div class="between"><h2>받은 개인상</h2><span class="sub">' + aw.length + '개</span></div>' + (aw.map(function (a) {
      return '<a href="#/cup/' + a[1].id + '" style="display:flex;align-items:center;gap:8px;font-size:14px;min-height:44px"><span style="color:var(--acc);display:flex">' + svg(IC.medal, 20) + '</span><b>' + esc(a[0]) + '</b><span class="sub">' + a[1].from.slice(0, 4) + '년 ' + esc(a[1].name) + '</span></a>';
    }).join('') || '<p class="sub">대회를 적을 때 개인상을 고르면 여기에 모여요.</p>') + '</div>' +
    '<div class="card"><h2>한 아이의 기록이 쭉 이어져요</h2>' + step(2026, '참가한 대회를 직접 입력') + step(2027, '참가하는 대회를 직접 입력') + step(2028, '연맹·협회 기록지 자동 수집') + '</div>' +
    '<a class="btn line" href="#/report/' + y + '">' + C.grade(y) + ' 기록 PDF로 모아 보기</a></div>' + nav('grow');
}
function reportTable(gs) {
  return '<table><thead><tr><th>날짜</th><th>상대</th><th>점수</th><th>득점</th><th>리바</th><th>어시</th><th>스틸</th></tr></thead><tbody>' + gs.slice().reverse().map(function (g) {
    var r = C.result(g), x = function (v) { return '<td class="n">' + (g.simple ? '-' : v) + '</td>'; };
    return '<tr><td class="n">' + +g.date.slice(5, 7) + '.' + +g.date.slice(8) + '</td><td>' + (esc(g.opp) || '-') + (g.cup ? '<br><span class="sub">' + esc(g.round) + '</span>' : '') + '</td><td class="n">' + (r ? r + ' ' + g.us + ':' + g.them : '-') +
      '</td><td class="n"><b>' + C.points(S, g) + '</b></td>' + x(g.reb) + x(g.ast) + x(g.stl) + '</tr>';
  }).join('') + '</tbody></table>';
}
function vReport(y) {
  var d = inSeason(y), free = d.games.filter(function (g) { return !g.cup; });
  return topBar('기록 모아 보기') + '<div class="body"><button class="btn noprint" data-act="print">PDF로 저장하거나 인쇄하기</button>' +
    '<div class="dark"><h1>' + kid() + ' 농구 기록</h1><div class="sub">' + y + '학년도 · ' + C.grade(y) + ' · 대회 ' + d.cups.length + '개 · ' + d.games.length + '경기</div><div class="stats">' + stat(C.wl(d.games).text, '전체') +
    kindsIn(d.games).map(function (k) { return stat(C.stats(S, ofKind(d.games, k)).pts, k + ' 득점'); }).join('') + stat(bestRank(d.cups), '최고 성적') + '</div></div>' +
    d.cups.slice().reverse().map(function (c) {
      var gs = gamesOf(c.id);
      return '<div class="card"><h2>' + esc(c.name) + (c.rank === '미정' ? '' : ' · ' + esc(c.rank)) + '</h2><div class="sub">' + [range(c), c.kind, esc(c.place), esc(c.team), esc(c.div)].filter(Boolean).join(' · ') + '</div>' +
        (c.awards.length ? '<div>개인상 <b>' + c.awards.map(esc).join(', ') + '</b></div>' : '') + (gs.length ? reportTable(gs) : '') +
        (c.good ? '<p><b>잘한 점</b> ' + esc(c.good) + '</p>' : '') + (c.next ? '<p><b>다음 목표</b> ' + esc(c.next) + '</p>' : '') + '</div>';
    }).join('') + (free.length ? '<div class="card"><h2>연습 · 친선 경기</h2>' + reportTable(free) + '</div>' : '') +
    (d.cups.length + d.games.length ? '' : '<p class="empty">이 학년에 적은 기록이 없어요.</p>') + '</div>';
}
function calCard() {
  var k = calKey(), at = calAt();
  if (!family()) return '';
  return '<div class="card"><h2>메신져 달력에서 대회 불러오기</h2><p>메신져 달력에 <b>일정</b>으로 넣은 대회가 자동으로 들어와요. 제목에 ‘대회’나 ‘농구’가 있어야 하고, 연습·친선 경기는 빼요.</p>' +
    (k ? '<p class="sub">연결됨 · 마지막 확인: ' + (at ? C.ymd(new Date(at)) + ' ' + new Date(at).toTimeString().slice(0, 5) : '아직 없음') + '</p><button class="btn" data-act="calnow">지금 불러오기</button><button class="btn plain" data-act="caloff">연결 끊기</button>'
      : '<label>연결 암호<input id="cal-k" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="40"></label><button class="btn" data-act="calon">연결하기</button>') + '<p class="err" id="cal-e" role="alert"></p></div>';
}
function vSet() {
  return topBar('설정과 백업') + '<div class="body"><a class="card row" style="flex-direction:row" href="#/guide"><span class="mid"><b>앱 설명서</b><span class="sub">앱이 어떻게 움직이는지 그림으로 봐요</span></span>' + CHEV + '</a><div class="card"><label>아이 이름 (비워 두면 ‘우리 아이’)<input id="f-setName" data-f="setName" maxlength="40" autocomplete="off" value="' + esc(S.name) + '"></label></div>' + calCard() +
    '<div class="card"><h2>백업 · 다른 휴대폰으로 옮기기</h2><p>기록과 사진은 <b>이 기기 안에만</b> 있어요. 앱을 지우거나 휴대폰을 바꾸면 사라지니 가끔 백업해 주세요.</p><p class="sub">마지막 백업: ' + (S.backup ? C.ymd(new Date(S.backup)) : '아직 없음') +
    '</p><button class="btn" data-act="backup">백업 파일 만들기</button><button class="btn line" data-act="restore">백업 파일 불러오기</button></div>' +
    '<div class="card"><h2>안드로이드와 아이폰에서 같이 보기</h2><p>두 휴대폰의 기록은 저절로 맞춰지지 않아요.</p><p>1. 기록한 휴대폰에서 ‘백업 파일 만들기’를 눌러 카톡 등으로 보내요.</p><p>2. 다른 휴대폰에서 파일을 저장한 뒤 ‘백업 파일 불러오기’를 눌러요.</p><p>3. ‘합치기’를 고르면 두 휴대폰의 기록이 모두 남아요.</p></div><p class="sub" data-act="fam" style="text-align:center;padding:16px 0">농구 기록</p></div>' + nav('');
}
