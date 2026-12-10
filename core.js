// 화면과 상관없는 계산과 데이터 정리. 브라우저와 node(테스트) 양쪽에서 쓴다.
(function (root) {
  var KINDS = ['5대5', '3대3', '기타'];
  var RANKS = ['우승', '준우승', '3위', '4강', '8강', '예선', '미정'];
  var ROUNDS = ['예선', '리그', '16강', '8강', '4강', '3·4위전', '결승'];
  var AWARDS = ['MVP', '득점상', '우수선수상', '감투상'];
  var CNT = ['p2', 'p3', 'ft', 'reb', 'ast', 'stl'];

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function isDate(s) {
    var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || '');
    return !!m && ymd(new Date(+m[1], m[2] - 1, +m[3])) === s;
  }
  function dayDiff(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 864e5); } // 둘 다 날짜만 → UTC 자정끼리 비교
  // 학년도: 3월에 시작. 2027년 2월은 2026학년도(5학년)
  function season(date) { var y = +date.slice(0, 4); return +date.slice(5, 7) >= 3 ? y : y - 1; }
  function grade(y) {
    var g = 5 + y - 2026;
    return g < 1 ? '입학 전' : g <= 6 ? '초등 ' + g + '학년' : g <= 9 ? '중학교 ' + (g - 6) + '학년' : g <= 12 ? '고등학교 ' + (g - 9) + '학년' : y + '학년도';
  }
  function cupOf(S, g) { return g.cup ? S.cups.find(function (c) { return c.id === g.cup; }) : null; }
  function kindOf(S, g) { return (cupOf(S, g) || g).kind; }
  // 3대3은 보통 안쪽 1점·바깥 2점. 2점·3점으로 세는 대회도 있어서 고를 수 있다
  function is12(o) { return o.kind === '3대3' && o.score !== '23'; }
  function points(S, g) { var k = is12(cupOf(S, g) || g) ? 1 : 2; return g.p2 * k + g.p3 * (k + 1) + g.ft; }
  function result(g) { return g.us === null || g.them === null ? '' : g.us > g.them ? '승' : g.us < g.them ? '패' : '무'; }
  function gameSeason(S, g) { var c = cupOf(S, g); return season(c ? c.from : g.date); }
  function avg(xs) { return xs.length ? (xs.reduce(function (a, b) { return a + b; }, 0) / xs.length).toFixed(1) : '-'; }
  function wl(gs) {
    var n = { 승: 0, 패: 0, 무: 0 };
    gs.forEach(function (g) { var r = result(g); if (r) n[r]++; });
    n.text = n.승 + n.패 + n.무 ? n.승 + '승 ' + n.패 + '패' + (n.무 ? ' ' + n.무 + '무' : '') : '-';
    return n;
  }
  function sortGames(gs) { // 새 경기가 위
    return gs.slice().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : ROUNDS.indexOf(b.round) - ROUNDS.indexOf(a.round) || b.at - a.at; });
  }
  function sortCups(cs) { return cs.slice().sort(function (a, b) { return a.from < b.from ? 1 : a.from > b.from ? -1 : b.at - a.at; }); }
  function stats(S, gs) {
    var d = gs.filter(function (g) { return !g.simple; }); // '득점만' 적은 경기는 리바운드 등 평균에서 뺀다
    var pts = gs.map(function (g) { return points(S, g); });
    return { n: gs.length, wl: wl(gs), pts: avg(pts), max: pts.length ? Math.max.apply(null, pts) : null,
      reb: avg(d.map(function (g) { return g.reb; })), ast: avg(d.map(function (g) { return g.ast; })), stl: avg(d.map(function (g) { return g.stl; })) };
  }

  /* ---- 데이터 정리: 저장된 것·백업 파일에서 아는 항목만 알맞은 형태로 ---- */
  function str(v, n) { return typeof v === 'string' ? v.slice(0, n || 200) : ''; }
  function int(v) { v = Math.floor(Number(v)); return v > 0 ? Math.min(v, 999) : 0; }
  function scoreVal(v) { return v === null || v === undefined || v === '' || !isFinite(v) ? null : int(v); }
  function pick(v, xs, d) { return xs.indexOf(v) >= 0 ? v : d; }
  function okId(v) { return typeof v === 'string' && /^[a-z0-9]{4,40}$/.test(v); }
  function ids(v) { return Array.isArray(v) ? v.filter(okId) : []; }
  function url(v) { return typeof v === 'string' && /^https?:\/\/[^\s]+$/i.test(v) ? v.slice(0, 1000) : ''; }
  function links(v) { return Array.isArray(v) ? v.map(function (l) { return { t: str(l && l.t, 60), u: url(l && l.u) }; }).filter(function (l) { return l.u; }) : []; }
  function ts(v) { return isFinite(v) && v > 0 ? Number(v) : 0; }
  function base(o) { return { id: o.id, at: ts(o.at), up: ts(o.up) }; }
  function normCup(o) {
    if (!o || !okId(o.id) || !isDate(o.from)) return null;
    var c = base(o);
    c.name = str(o.name, 80) || '이름 없는 대회'; c.from = o.from; c.to = isDate(o.to) && o.to >= o.from ? o.to : o.from;
    c.place = str(o.place, 80); c.team = str(o.team, 80); c.kind = pick(o.kind, KINDS, '5대5'); c.score = pick(o.score, ['12', '23'], '12');
    c.div = str(o.div, 40); c.rank = pick(o.rank, RANKS, '미정');
    c.awards = Array.isArray(o.awards) ? o.awards.map(function (a) { return str(a, 40).trim(); }).filter(Boolean) : [];
    c.good = str(o.good, 2000); c.next = str(o.next, 2000); c.photos = ids(o.photos); c.links = links(o.links);
    if (o.ev && okId(o.ev.id)) c.ev = { id: o.ev.id, name: str(o.ev.name, 80), from: str(o.ev.from, 10), to: str(o.ev.to, 10) }; // 메신져 달력에서 마지막으로 받은 값
    return c;
  }
  function normGame(o) {
    if (!o || !okId(o.id) || !isDate(o.date)) return null;
    var g = base(o);
    g.cup = okId(o.cup) ? o.cup : ''; g.date = o.date; g.round = pick(o.round, ROUNDS, '예선'); g.opp = str(o.opp, 80);
    g.kind = pick(o.kind, KINDS, '5대5'); g.score = pick(o.score, ['12', '23'], '12');
    g.us = scoreVal(o.us); g.them = scoreVal(o.them); g.simple = !!o.simple;
    CNT.forEach(function (k) { g[k] = int(o[k]); });
    g.memo = str(o.memo, 2000); g.photos = ids(o.photos); g.links = links(o.links);
    return g;
  }
  function normHeight(o) {
    if (!o || !okId(o.id) || !isDate(o.date) || !(o.cm >= 50 && o.cm <= 250)) return null;
    var h = base(o); h.date = o.date; h.cm = Math.round(o.cm * 10) / 10; return h;
  }
  // 자동 수집 쪽에서 고른 것: 관심 학교(남중 team, 남초 eteam, 다른 부문은 dt[부문]), 우리 아이(남중 학교/이름), 팀별 메모
  function normMid(o) {
    o = o && typeof o === 'object' ? o : {};
    var m = { team: str(o.team, 40), eteam: str(o.eteam, 40), dt: {}, me: str(o.me, 80), memo: {}, up: ts(o.up) }, dt = o.dt && typeof o.dt === 'object' ? o.dt : {};
    ['eg', 'mg', 'hb', 'hg', 'cb', 'cg'].forEach(function (d) { if (str(dt[d], 40)) m.dt[d] = str(dt[d], 40); });
    Object.keys(o.memo && typeof o.memo === 'object' ? o.memo : {}).forEach(function (k) { if (str(o.memo[k], 2000)) m.memo[k.slice(0, 40)] = str(o.memo[k], 2000); });
    return m;
  }
  function norm(o) {
    o = o && typeof o === 'object' ? o : {};
    function list(v, f) { var seen = {}; return (Array.isArray(v) ? v : []).map(f).filter(function (x) { return x && !seen[x.id] && (seen[x.id] = 1); }); }
    var S = { v: 1, name: str(o.name, 40), nameUp: ts(o.nameUp), cups: list(o.cups, normCup), games: list(o.games, normGame), heights: list(o.heights, normHeight), del: {}, backup: ts(o.backup), mid: normMid(o.mid) };
    Object.keys(o.del && typeof o.del === 'object' ? o.del : {}).forEach(function (k) { if (okId(k)) S.del[k] = ts(o.del[k]); });
    S.games.forEach(function (g) { if (g.cup && !cupOf(S, g)) g.cup = ''; });
    return S;
  }
  // 두 기기의 기록 합치기: 같은 항목은 나중에 고친 쪽, 지운 항목은 지운 뒤에 고친 적이 없으면 지운 채로
  function merge(A, B) {
    var del = Object.assign({}, A.del);
    Object.keys(B.del).forEach(function (k) { del[k] = Math.max(del[k] || 0, B.del[k]); });
    function both(k) {
      var m = {}, order = [];
      A[k].concat(B[k]).forEach(function (x) { if (!m[x.id]) { order.push(x.id); m[x.id] = x; } else if (x.up > m[x.id].up) m[x.id] = x; });
      return order.map(function (i) { return m[i]; }).filter(function (x) { return !(del[x.id] >= x.up); });
    }
    var n = B.nameUp > A.nameUp ? B : A;
    return norm({ name: n.name, nameUp: n.nameUp, cups: both('cups'), games: both('games'), heights: both('heights'), del: del, backup: A.backup, mid: B.mid.up > A.mid.up ? B.mid : A.mid });
  }

  // 메신져 달력의 대회 일정 [{id,title,from,to}] 을 대회 목록에 넣기. 바뀐 개수를 돌려준다.
  // up 은 올리지 않는다: 다른 휴대폰과 합칠 때 직접 적은 성적·개인상이 이기도록.
  function calMerge(S, evs) {
    var n = 0, last = sortCups(S.cups)[0];
    function key(x) { return x.replace(/\s/g, ''); }
    (Array.isArray(evs) ? evs : []).forEach(function (e) {
      var id = 'ev' + String(e && e.id).toLowerCase().replace(/[^a-z0-9]/g, ''), name = str(e && e.title, 80).trim();
      if (!okId(id) || !name || !isDate(e.from) || !isDate(e.to) || e.to < e.from || S.del[id]) return; // 앱에서 지운 대회는 다시 넣지 않는다
      var ev = { id: id, name: name, from: e.from, to: e.to };
      var c = S.cups.find(function (x) { return x.ev && x.ev.id === id; });
      if (!c) {
        c = S.cups.find(function (x) { return !x.ev && key(x.name) === key(name) && x.from <= e.to && x.to >= e.from; }); // 이미 직접 적은 같은 대회
        if (c) { c.ev = ev; n++; return; }
        S.cups.push(normCup({ id: id, at: 1, up: 1, name: name, from: e.from, to: e.to, team: last ? last.team : '', ev: ev })); n++;
      } else if (c.ev.name !== name || c.ev.from !== e.from || c.ev.to !== e.to) { // 달력에서 고친 것만 반영
        c.name = name; c.from = e.from; c.to = e.to; c.ev = ev; n++;
      }
    });
    return n;
  }

  var C = { KINDS: KINDS, RANKS: RANKS, ROUNDS: ROUNDS, AWARDS: AWARDS, ymd: ymd, isDate: isDate, dayDiff: dayDiff, season: season, grade: grade, cupOf: cupOf, kindOf: kindOf, is12: is12,
    points: points, result: result, gameSeason: gameSeason, wl: wl, sortGames: sortGames, sortCups: sortCups, stats: stats, url: url, norm: norm, merge: merge, calMerge: calMerge, okId: okId };
  if (typeof module !== 'undefined') module.exports = C; else root.C = C;
})(this);
