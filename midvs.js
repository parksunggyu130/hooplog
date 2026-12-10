// 중학교 팀 비교 · 선수 비교. 주소: #/mvs/t/학교/학교, #/mvs/p/학교%2F이름/학교%2F이름 (계산은 mid.js 의 ix)
var vsv = { kind: 't', per: 'g' }; // per: g(한 경기 평균) m(30분 기준)

function vsHash(k, a, b) { return '#/mvs/' + k + '/' + enc(a || '') + '/' + enc(b || ''); }
function vsNow(y) { // 지금 고른 두 쪽. 주소에 없으면 관심 학교·우리 아이부터
  var k = cur.id === 't' || cur.id === 'p' ? cur.id : vsv.kind, X = ix(y), has = k === 't' ? X.T : X.P;
  var a = cur.id ? cur.id2 : k === 't' ? myTeam() : mv.div !== 'm' ? '' : S.mid.me, b = cur.id ? cur.id3 : '';
  return { k: k, a: has[a] ? a : '', b: has[b] ? b : '' };
}
/* 한 줄: {l:이름, a, b:숫자(없으면 null), f:글자로 바꾸기, low:적을수록 좋음, flat:우열 없음, sa, sb:아래 작은 글씨}. 우열은 화면에 보이는 값으로 정한다 */
function vsWin(r) {
  if (r.flat || r.a === null || r.b === null || r.f(r.a) === r.f(r.b)) return '';
  return (r.a > r.b) !== !!r.low ? 'a' : 'b';
}
function vsRows(rows) {
  return rows.map(function (r) {
    var w = vsWin(r), hi = Math.max(r.a || 0, r.b || 0), bar = !r.sign && hi > 0;
    function cell(s) { var v = r[s]; return '<span class="v ' + s + (w === s ? ' win' : '') + '"><span class="num">' + (v === null ? '-' : r.f(v)) + '</span>' + (r['s' + s] ? '<span class="sub">' + esc(r['s' + s]) + '</span>' : '') + '</span>'; }
    return '<div class="vsr">' + cell('a') + '<div><span>' + r.l + (r.low ? ' <span class="sub">(적을수록 좋음)</span>' : '') + '</span>' +
      (bar ? '<p aria-hidden="true"><s><i class="a' + (w === 'b' ? ' dim' : '') + '" style="width:' + (r.a || 0) / hi * 100 + '%"></i></s><s><i class="b' + (w === 'a' ? ' dim' : '') + '" style="width:' + (r.b || 0) / hi * 100 + '%"></i></s></p>' : '') + '</div>' + cell('b') + '</div>';
  }).join('');
}
function vsScore(rows, an, bn) {
  var n = { a: 0, b: 0 }; rows.forEach(function (r) { var w = vsWin(r); if (w) n[w]++; });
  return '<p class="sub">앞서는 항목: ' + esc(an) + ' <b>' + n.a + '개</b> · ' + esc(bn) + ' <b>' + n.b + '개</b></p>';
}
function f1(v) { return v.toFixed(1); }
function fsign(v) { return (v > 0 ? '+' : '') + v.toFixed(1); }
function fpc(v) { return Math.round(v) + '%'; }
function ftime(v) { v = Math.round(v); return Math.floor(v / 60) + ':' + ('0' + v % 60).slice(-2); }
function per(v, n) { return n ? (v || 0) / n : null; }
function shotRow(l, A, B, m, a) { // 10개 넘게 던지지 않았으면 성공률로 우열을 가리지 않는다
  return { l: l, a: A[a] ? A[m] / A[a] * 100 : null, b: B[a] ? B[m] / B[a] * 100 : null, f: fpc, flat: !(A[a] >= 10 && B[a] >= 10), sa: (A[m] || 0) + '/' + (A[a] || 0), sb: (B[m] || 0) + '/' + (B[a] || 0) };
}

/* ---- 팀 ---- */
function fins(T) { return T.g.filter(function (g) { return g.a.s !== null && g.b.s !== null; }); }
function margin(g, t) { return g.a.t === t ? g.a.s - g.b.s : g.b.s - g.a.s; }
function recGames(T) { return fins(T).filter(function (g) { return ((g.a.t === T.t ? g.a : g.b).p || []).length; }).length; } // 선수 기록이 있는 경기 수
function teamRows(A, B) {
  var na = recGames(A), nb = recGames(B);
  function r(l, f, low) { return { l: l, a: per(A.sum[f], na), b: per(B.sum[f], nb), f: f1, low: low }; }
  var shots = elem() ? [r('2점슛 성공', 'm2'), r('3점슛 성공', 'm3'), r('자유투 성공', 'fm')] : [shotRow('2점 성공률', A.sum, B.sum, 'm2', 'a2'), shotRow('3점 성공률', A.sum, B.sum, 'm3', 'a3'), shotRow('자유투 성공률', A.sum, B.sum, 'fm', 'fa')];
  return [{ l: '승률', a: A.n ? A.w / A.n * 100 : null, b: B.n ? B.w / B.n * 100 : null, f: fpc, sa: A.w + '승 ' + A.l + '패', sb: B.w + '승 ' + B.l + '패' },
    { l: '평균 득점', a: per(A.pf, A.n), b: per(B.pf, B.n), f: f1 }, { l: '평균 실점', a: per(A.pa, A.n), b: per(B.pa, B.n), f: f1, low: true },
    r('리바운드', 'reb')].concat(elem() ? [] : [r('공격 리바운드', 'or')], [r('어시스트', 'as'), r('스틸', 'st'), r('블록', 'bs')], elem() ? [] : [r('턴오버', 'to', true)], shots);
}
function vsTeam(y, s) {
  var X = ix(y), A = X.T[s.a], B = X.T[s.b];
  function sel(k, l) { return '<label>' + l + '<select data-m="vs' + k + '">' + teamOptions(y, s[k], '학교 고르기') + '</select></label>'; }
  var top = '<div class="card"><div class="two">' + sel('a', '왼쪽 팀') + sel('b', '오른쪽 팀') + '</div></div>';
  if (!A || !B) return top + '<p class="empty">비교할 두 학교를 골라 주세요.</p>';
  if (A === B) return top + '<p class="empty">서로 다른 학교를 골라 주세요.</p>';
  var rows = teamRows(A, B), met = fins(A).filter(function (g) { return g.a.t === B.t || g.b.t === B.t; }).reverse();
  var w = met.filter(function (g) { return margin(g, A.t) > 0; }).length, l = met.filter(function (g) { return margin(g, A.t) < 0; }).length;
  var qs = A.qn && B.qn ? [0, 1, 2, 3].map(function (i) { return { l: (i + 1) + '쿼터', a: A.q[i] / A.qn, b: B.q[i] / B.qn, f: fsign, sign: true }; }) : [];
  function byOpp(T) { var o = {}; fins(T).forEach(function (g) { var t = g.a.t === T.t ? g.b.t : g.a.t; (o[t] = o[t] || []).push(margin(g, T.t)); }); return o; }
  var oa = byOpp(A), ob = byOpp(B), avg = function (v) { return v.reduce(function (p, q) { return p + q; }, 0) / v.length; };
  var both = Object.keys(oa).filter(function (t) { return ob[t] && t !== A.t && t !== B.t; }).sort(function (p, q) { return (X.T[p].rank || 999) - (X.T[q].rank || 999); });
  function head(T) { return '<a href="#/mteam/' + enc(T.t) + '"><b>' + esc(T.t) + '</b><span class="sub">' + (T.rank ? '승률 ' + T.rank + '위' : T.n + '경기') + '</span></a>'; }
  return top + '<div class="dark"><div class="vsh">' + head(A) + '<span class="num">VS</span>' + head(B) + '</div></div>' +
    '<div class="card"><div class="between"><h2>맞대결</h2>' + (met.length ? '<span class="sub">' + esc(A.t) + ' 기준 <b>' + w + '승 ' + l + '패</b></span>' : '') + '</div>' + (met.map(function (g) { return mGameRow(g, A.t); }).join('') || '<p class="sub">' + y + '년에는 만난 적이 없어요. 아래 ‘같은 상대와 붙은 결과’를 참고하세요.</p>') + '</div>' +
    '<div class="card"><h2>항목별 비교 <span class="sub" style="font-weight:400">한 경기 평균</span></h2>' + vsScore(rows, A.t, B.t) + vsRows(rows) + '</div>' +
    (qs.length ? '<div class="card"><h2>쿼터별 평균 득실차</h2>' + vsRows(qs) + '</div>' : '') +
    '<div class="card"><h2>같은 상대와 붙은 결과</h2>' + (both.length ? '<p class="sub">두 팀이 모두 만난 ' + both.length + '팀과의 평균 점수 차예요.</p>' + vsRows(both.map(function (t) {
      return { l: esc(t), a: avg(oa[t]), b: avg(ob[t]), f: fsign, sign: true, sa: oa[t].length + '경기', sb: ob[t].length + '경기' };
    })) : '<p class="sub">두 팀이 함께 만난 상대가 없어요.</p>') + '</div>';
}

/* ---- 선수 ---- */
function teamPlayers(y, t) { return Object.values(ix(y).P).filter(function (p) { return p.t === t; }).sort(function (a, b) { return b.sum.pts / b.n - a.sum.pts / a.n; }); }
function playerRows(A, B) {
  var m = vsv.per === 'm';
  function v(p, f) { return m ? (p.sum.sec ? p.sum[f] / p.sum.sec * 1800 : null) : per(p.sum[f], p.n); }
  function r(l, f, low) { return { l: l, a: v(A, f), b: v(B, f), f: f1, low: low }; }
  var shots = elem() ? [r('2점슛 성공', 'm2'), r('3점슛 성공', 'm3'), r('자유투 성공', 'fm')] : [shotRow('2점 성공률', A.sum, B.sum, 'm2', 'a2'), shotRow('3점 성공률', A.sum, B.sum, 'm3', 'a3'), shotRow('자유투 성공률', A.sum, B.sum, 'fm', 'fa')];
  return [r('득점', 'pts'), r('리바운드', 'reb'), r('어시스트', 'as'), r('스틸', 'st'), r('블록', 'bs')].concat(elem() ? [] : [r('턴오버', 'to', true)], [r('파울', 'pf', true)], shots, [
    { l: '평균 출전 시간', a: per(A.sum.sec, A.n), b: per(B.sum.sec, B.n), f: ftime, flat: true }]);
}
function vsPlayer(y, s) {
  var X = ix(y), A = X.P[s.a], B = X.P[s.b];
  function sel(k, l) {
    var p = X.P[s[k]], t = p ? p.t : '';
    return '<div style="display:flex;flex-direction:column;gap:8px;min-width:0"><label>' + l + ' 학교<select data-m="vst' + k + '">' + teamOptions(y, t, '학교 고르기') + '</select></label>' +
      (t ? '<label>선수<select data-m="vs' + k + '">' + teamPlayers(y, t).map(function (x) { return '<option value="' + esc(x.t + '/' + x.name) + '"' + (x === p ? ' selected' : '') + '>' + esc(x.name) + ' #' + esc(x.no) + '</option>'; }).join('') + '</select></label>' : '') + '</div>';
  }
  var top = '<div class="card"><div class="two">' + sel('a', '왼쪽') + sel('b', '오른쪽') + '</div></div>';
  if (!A || !B) return top + '<p class="empty">비교할 두 선수를 골라 주세요.<br>학교를 고르면 득점이 가장 많은 선수가 먼저 나와요.</p>';
  if (A === B) return top + '<p class="empty">서로 다른 선수를 골라 주세요.</p>';
  var rows = playerRows(A, B), an = A.name === B.name ? A.t + ' ' + A.name : A.name, bn = A.name === B.name ? B.t + ' ' + B.name : B.name;
  var met = A.t === B.t ? [] : A.g.filter(function (x) { return B.g.some(function (z) { return z.g === x.g; }); }).reverse();
  function head(p) { return '<a href="' + plink(p) + '"><b>' + esc(p.name) + ' #' + esc(p.no) + '</b><span class="sub">' + esc(p.t) + ' · ' + p.n + '경기</span></a>'; }
  function line(r) { return '<b>' + r.pts + '점</b><br><span class="sub">리바 ' + r.reb + ' · 어시 ' + r.as + '</span>'; }
  return top + '<div class="dark"><div class="vsh">' + head(A) + '<span class="num">VS</span>' + head(B) + '</div></div>' + chips('vsper', ['g', 'm'], vsv.per, ['한 경기 평균', '30분 기준']) +
    '<div class="card"><h2>항목별 비교</h2>' + (vsv.per === 'm' ? '<p class="sub">두 선수가 똑같이 30분씩 뛰었다고 치고 계산한 값이에요. ' + (elem() ? '출전 시간은 그대로예요.' : '슛 성공률과 출전 시간은 그대로예요.') + '</p>' : '') + vsScore(rows, an, bn) + vsRows(rows) + '</div>' +
    (A.t === B.t ? '' : '<div class="card"><h2>맞대결</h2>' + (met.map(function (x) {
      var z = B.g.find(function (q) { return q.g === x.g; });
      return '<a class="vsm" href="#/mgame/' + x.g.id + '"><span>' + line(x.r) + '</span><span class="sub">' + md(x.g.d) + '<br>' + esc(x.g.r) + '</span><span>' + line(z.r) + '</span></a>';
    }).join('') || '<p class="sub">' + y + '년에 두 선수가 함께 뛴 맞대결이 없어요.</p>') + '</div>') +
    (Math.min(A.n, B.n) < 5 ? '<p class="sub">경기 수가 적은 선수는 평균이 크게 달라질 수 있어요.</p>' : '');
}

function vMVs(y) {
  var s = vsNow(y); vsv.kind = s.k;
  return '<div class="body"><h1 class="h">비교</h1>' + mYears() + '<div class="seg">' + [['t', '팀 비교'], ['p', '선수 비교']].map(function (k) {
    return '<a href="' + vsHash(k[0], k[0] === 't' ? myTeam() : mv.div !== 'm' ? '' : S.mid.me, '') + '"' + (k[0] === s.k ? ' class="on" aria-current="page"' : '') + '>' + k[1] + '</a>';
  }).join('') + '</div>' + (s.k === 't' ? vsTeam(y, s) : vsPlayer(y, s)) + mSource() + '</div>' + mNav('vs');
}
ACT.vsper = function (v) { vsv.per = v; redraw(); };
document.addEventListener('change', function (e) {
  var m = /^vs(t?)([ab])$/.exec(e.target.dataset.m || ''), v = e.target.value;
  if (!m) return;
  var y = mYear(), s = vsNow(y);
  if (m[1]) { var p = teamPlayers(y, v), o = s[m[2] === 'a' ? 'b' : 'a']; p = p.find(function (x) { return x.t + '/' + x.name !== o; }); v = p ? p.t + '/' + p.name : ''; } // 다른 쪽과 겹치지 않는 선수
  s[m[2]] = v; go(vsHash(s.k, s.a, s.b), true);
});
