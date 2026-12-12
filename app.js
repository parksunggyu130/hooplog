// 주소(#/…) → 화면 연결과 누르기 처리. 누르는 것은 data-act 이름으로 ACT 에서 찾는다.
var isNative = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
function native(plugin, method, opt) { return window.Capacitor.nativePromise(plugin, method, opt || {}); }
function toast(t) { var e = $('#toast'); e.textContent = t; e.className = 'on'; clearTimeout(toast.t); toast.t = setTimeout(function () { e.className = ''; }, 2800); }
function sheet(html) { $('#sheet').innerHTML = '<div class="in" role="dialog" aria-modal="true">' + html + '</div>'; $('#sheet').hidden = false; fillPhotos(); }
function closeSheet() { $('#sheet').hidden = true; $('#sheet').innerHTML = ''; }
var askFn = null;
function ask(title, text, yes, fn) {
  askFn = fn;
  sheet('<h2>' + esc(title) + '</h2><p>' + esc(text) + '</p><button class="btn red" data-act="yes">' + esc(yes) + '</button><button class="btn plain" data-act="close">취소</button>');
}
function go(h, replace) { if (replace) location.replace(h); else location.hash = h; }
function fillPhotos() {
  document.querySelectorAll('img[data-pid]:not([src])').forEach(function (im) {
    photoGet(im.dataset.pid).then(function (d) { if (d) im.src = d; else im.alt = '사진 없음'; }).catch(function () { im.alt = '사진 없음'; });
  });
}

/* ---- 새 경기는 적는 도중 앱이 꺼져도 남도록 임시 저장 ---- */
function defDate(c) { var t = today(); return !c || (t >= c.from && t <= c.to) ? t : c.from; }
function draftGame(cupId) {
  var t = today(), c = cupId ? S.cups.find(function (x) { return x.id === cupId; }) : C.sortCups(S.cups.filter(function (x) { return x.from <= t; }))[0];
  return { isNew: true, id: newId(), cup: c ? c.id : '', date: defDate(c), round: '예선', opp: '', kind: '5대5', score: '12', us: '', them: '', simple: false, p2: 0, p3: 0, ft: 0, reb: 0, ast: 0, stl: 0, memo: '', photos: [], links: [] };
}
function saveDraft() { if (F && F.isNew && cur.p === 'game') try { localStorage.setItem(DRAFT, JSON.stringify(F)); } catch (e) {} }
function clearDraft() { try { localStorage.removeItem(DRAFT); } catch (e) {} }
function readDraft() {
  try {
    var d = JSON.parse(localStorage.getItem(DRAFT)), b = draftGame('');
    if (!d || !d.isNew || S.games.some(function (g) { return g.id === d.id; })) return null;
    Object.keys(b).forEach(function (k) { if (typeof d[k] === typeof b[k]) b[k] = d[k]; });
    if (b.cup && !C.cupOf(S, b)) b.cup = '';
    return b;
  } catch (e) { return null; }
}

/* ---- 메신져 달력의 대회 일정 가져오기 (읽기만 한다. 기록은 보내지 않는다) ---- */
var CAL_URL = 'https://familysns-push.familysns.workers.dev/hoop-events', CALKEY = 'hooplog.calkey', CALAT = 'hooplog.calat', calTry = 0;
function ls(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
function calKey() { return ls(CALKEY); }
function calAt() { return +ls(CALAT) || 0; }
// 달력 연결은 우리 가족 기기만 보인다(다른 학부모는 대회를 직접 적는다). 연결한 적 있거나, 설정 맨 아래를 5번 누른 기기
var FAM = 'hooplog.fam', famTap = 0;
function family() { return !!(calKey() || ls(FAM)); }
async function calSync(k) { // 바뀐 대회 수. 실패하면 Error('key' 또는 'net')
  var r, j, ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, 15000);
  calTry = Date.now();
  try { r = await fetch(CAL_URL, { method: 'POST', headers: { 'X-Hoop-Key': k }, cache: 'no-store', signal: ctl.signal }); j = await r.json(); }
  catch (e) { throw new Error('net'); } finally { clearTimeout(t); }
  if (r.status === 403) throw new Error('key');
  if (!r.ok || !Array.isArray(j.events)) throw new Error('net');
  var old = JSON.stringify(S), n = C.calMerge(S, j.events);
  if (n && !save()) { S = C.norm(JSON.parse(old)); throw new Error('save'); }
  try { localStorage.setItem(CALAT, Date.now()); } catch (e) {}
  if (cur.cup) cur.cup = S.cups.find(function (c) { return c.id === cur.cup.id; }) || cur.cup;
  return n;
}
function calAuto() { // 앱을 켜거나 다시 볼 때, 10분에 한 번까지
  if (!calKey() || Date.now() - calTry < 6e5) return;
  calSync(calKey()).then(function (n) {
    if (!n) return;
    toast('달력에서 대회 ' + n + '개를 가져왔어요');
    if (!F && $('#sheet').hidden && !/^m/.test(cur.p)) redraw();
  }).catch(function () {}); // 인터넷이 없으면 다음에
}
async function calGo(k, b) {
  var say = { key: '연결 암호가 맞지 않아요.', net: '메신져에 연결하지 못했어요. 인터넷을 확인해 주세요.' };
  b.disabled = true; $('#cal-e').textContent = '';
  try {
    var n = await calSync(k); localStorage.setItem(CALKEY, k); localStorage.setItem(FAM, '1');
    if (cur.p === 'set') redraw();
    toast(n ? '대회 ' + n + '개를 가져왔어요' : '새로 가져올 대회가 없어요');
  } catch (e) { b.disabled = false; if ($('#cal-e')) $('#cal-e').textContent = say[e.message] || '저장하지 못했어요.'; }
}

/* ---- 주소 → 화면 ---- */
var pickCup = ''; // 경기를 적다가 새로 만든 대회
var cur = {}, midAt = 0;
function route() {
  var a = (location.hash || '#/').slice(2).split('/').map(function (x) { try { return decodeURIComponent(x); } catch (e) { return x; } }), p = a[0], o;
  closeSheet(); cur = { p: p, id: a[1], id2: a[2], id3: a[3] }; F = null;
  if (p === 'cup' && a[1] === 'new') {
    var last = C.sortCups(S.cups)[0], t = today();
    cur.p = 'cupform';
    F = { isNew: true, id: newId(), name: '', from: t, to: t, place: '', team: last ? last.team : '', kind: '5대5', score: '12', div: '', rank: '미정', got: [], custom: false, award: '', good: '', next: '', photos: [], links: [] };
  } else if (p === 'cup') {
    o = S.cups.find(function (c) { return c.id === a[1]; });
    if (!o) return go('#/cups', true);
    cur.cup = o;
    if (a[2] === 'edit') {
      var known = function (x) { return C.AWARDS.indexOf(x) >= 0; }, own = o.awards.filter(function (x) { return !known(x); });
      cur.p = 'cupform';
      F = Object.assign({}, o, { got: o.awards.filter(known), custom: !!own.length, award: own.join(', ') });
    }
  } else if (p === 'game' && a[1] === 'new') {
    var d = readDraft(), made = pickCup && S.cups.find(function (c) { return c.id === pickCup; });
    pickCup = ''; F = d || draftGame(a[2]);
    if (made) { F.cup = made.id; if (F.date < made.from || F.date > made.to) F.date = defDate(made); }
    else if (d) {
      if (a[2] && d.cup !== a[2] && S.cups.some(function (c) { return c.id === a[2]; })) { F.cup = a[2]; F.date = defDate(C.cupOf(S, F)); }
      toast('적던 내용을 불러왔어요');
    }
  } else if (p === 'game') {
    o = S.games.find(function (g) { return g.id === a[1]; });
    if (!o) return go('#/', true);
    F = Object.assign({}, o, { us: o.us === null ? '' : String(o.us), them: o.them === null ? '' : String(o.them) });
  } else if (p === 'set') F = { setName: S.name };
  draw(); scrollTo(0, 0); if (made) saveDraft();
  if (/^m/.test(p) && Date.now() - midAt > 36e5) { midAt = Date.now(); midLoad(); } // 한 시간에 한 번 새 기록 확인
}
function draw() {
  var V = { cups: vCups, cupform: vCupForm, game: vGameForm, growth: vGrowth, set: vSet, guide: vGuide };
  $('#app').innerHTML = /^m/.test(cur.p) ? vMid() : cur.p === 'cup' ? vCup(cur.cup) : cur.p === 'report' ? vReport(+cur.id || C.season(today())) : (V[cur.p] || vHome)();
  fillPhotos();
}
function redraw() { var y = scrollY; draw(); scrollTo(0, y); saveDraft(); }
function bad(t, id) { $('#err').textContent = t; var e = id && $(id); if (e) e.focus(); }
function target() { return cur.p === 'game' ? F : cur.cup; } // 사진·영상을 붙일 곳
// 경기는 '저장'을 눌러야 저장되고, 대회 화면에서는 바로 저장된다
function attach(change) {
  if (cur.p === 'game') Object.assign(F, change);
  else if (put('cups', Object.assign({}, cur.cup, change))) cur.cup = S.cups.find(function (c) { return c.id === cur.cup.id; });
  closeSheet(); redraw();
}
function without(xs, i) { return xs.filter(function (x, n) { return n !== +i; }); }

var pending = null; // 보내려고 만들어 둔 백업, 또는 불러온 백업
var ACT = {
  back: function () { if (history.length > 1) history.back(); else go('#/', true); },
  close: closeSheet,
  yes: function () { var f = askFn; closeSheet(); if (f) f(); },
  season: function (v) { view.season = +v; redraw(); },
  gkind: function (v) { view.kind = v; redraw(); },
  kind: function (v) { F.kind = v; redraw(); },
  score: function (v) { F.score = v; redraw(); },
  rank: function (v) { F.rank = v; redraw(); },
  div: function (v) { F.div = F.div === v ? '' : v; redraw(); },
  award: function (v) {
    if (v === '직접 입력') F.custom = !F.custom;
    else F.got = F.got.indexOf(v) >= 0 ? F.got.filter(function (x) { return x !== v; }) : F.got.concat([v]);
    redraw(); if (v === '직접 입력' && F.custom) $('#f-award').focus();
  },
  more: function () { F.simple = !F.simple; redraw(); },
  inc: function (v) { F[v] = Math.min(999, F[v] + 1); tick(v); },
  dec: function (v) { F[v] = Math.max(0, F[v] - 1); tick(v); },
  clear: function () {
    ask('적던 내용을 지울까요?', '지금 화면에 적은 내용만 지워요. 저장한 경기는 그대로예요.', '지우고 새로 쓰기', function () { F = draftGame(F.cup); redraw(); clearDraft(); });
  },
  addcup: function () { saveDraft(); go('#/cup/new/game'); },
  calon: function (v, b) { var k = $('#cal-k').value.toLowerCase().replace(/[^a-z0-9]/g, ''); if (k) calGo(k, b); else $('#cal-e').textContent = '연결 암호를 적어 주세요.'; },
  fam: function () {
    if (++famTap < 5) return; famTap = 0;
    try { if (ls(FAM) && !calKey()) { localStorage.removeItem(FAM); toast('달력 연결을 숨겼어요'); } else { localStorage.setItem(FAM, '1'); toast('달력 연결을 켰어요'); } } catch (e) {}
    redraw();
  },
  calnow: function (v, b) { calGo(calKey(), b); },
  caloff: function () { ask('달력 연결을 끊을까요?', '이미 가져온 대회와 기록은 그대로 남아요.', '끊기', function () { localStorage.removeItem(CALKEY); localStorage.removeItem(CALAT); redraw(); }); },
  savecup: function (v) {
    F.name = F.name.trim();
    if (!F.name) return bad('대회 이름을 적어 주세요.', '#f-name');
    if (!C.isDate(F.from)) return bad('시작일을 골라 주세요.', '#f-from');
    if (!F.to) F.to = F.from;
    if (!C.isDate(F.to) || F.to < F.from) return bad('종료일이 시작일보다 빨라요.', '#f-to');
    var isNew = F.isNew, c = Object.assign({}, F);
    c.awards = F.got.concat(F.custom ? F.award.split(',').map(function (x) { return x.trim(); }).filter(Boolean) : []);
    ['isNew', 'got', 'custom', 'award'].forEach(function (k) { delete c[k]; });
    if (!put('cups', c)) return;
    toast('대회를 저장했어요');
    if (v === 'back') { pickCup = c.id; return ACT.back(); }
    if (isNew) go(v === 'game' ? '#/game/new/' + c.id : '#/cup/' + c.id, true); else history.back();
  },
  savegame: function () {
    var pts = C.points(S, F);
    if (!C.isDate(F.date)) return bad('날짜를 골라 주세요.', '#f-date');
    if ((F.us === '') !== (F.them === '')) return bad('두 팀 점수를 모두 적어 주세요. 모르면 둘 다 비워 두세요.', F.us === '' ? '#f-us' : '#f-them');
    if (F.us !== '' && pts > +F.us) return bad('우리 아이 득점(' + pts + '점)이 우리 팀 점수보다 많아요.', '#f-us');
    var isNew = F.isNew, g = Object.assign({}, F, scored());
    g.opp = g.opp.trim(); g.memo = g.memo.trim(); delete g.isNew;
    if (g.simple) g.reb = g.ast = g.stl = 0;
    if (!put('games', g)) return;
    toast('경기를 저장했어요');
    if (isNew) { clearDraft(); go(g.cup ? '#/cup/' + g.cup : '#/', true); } else history.back();
  },
  delcup: function () {
    var id = F.id, gs = S.games.filter(function (g) { return g.cup === id; });
    ask('이 대회를 지울까요?', '‘' + cur.cup.name + '’ 대회' + (gs.length ? '와 경기 ' + gs.length + '개' : '') + '를 지워요. 되돌릴 수 없어요.', '지우기', function () {
      gs.forEach(function (g) { drop('games', g.id); }); drop('cups', id); save(); toast('지웠어요'); go('#/cups', true);
    });
  },
  delgame: function () { var id = F.id; ask('이 경기를 지울까요?', '되돌릴 수 없어요.', '지우기', function () { drop('games', id); save(); toast('지웠어요'); history.back(); }); },
  review: function () {
    var c = cur.cup;
    sheet('<h2>대회 돌아보기</h2><label>잘한 점<textarea id="rv-good" rows="3" maxlength="2000">' + esc(c.good) + '</textarea></label><label>다음 목표<textarea id="rv-next" rows="3" maxlength="2000">' + esc(c.next) + '</textarea></label><button class="btn" data-act="savereview">저장</button><button class="btn plain" data-act="close">취소</button>');
  },
  savereview: function () { attach({ good: $('#rv-good').value.trim(), next: $('#rv-next').value.trim() }); },

  addphoto: function () {
    pickFile('image/*', true, async function (fs) {
      var at = location.hash, got = [], fail = 0;
      toast('사진을 넣는 중…');
      for (var f of fs) try { got.push(await photoAdd(f)); } catch (e) { fail++; }
      if (location.hash !== at) return; // 그 사이 다른 화면으로 갔으면 그만 (남은 사진은 photoClean 이 지움)
      if (got.length) attach({ photos: target().photos.concat(got) });
      toast(fail ? '사진 ' + fail + '장은 넣지 못했어요' : '사진을 넣었어요' + (cur.p === 'game' ? '. 저장을 눌러 주세요' : ''));
    });
  },
  photo: function (v) { sheet('<img class="full" data-pid="' + v + '" alt="기록 사진"><button class="btn" data-act="close">닫기</button><button class="btn plain" data-act="rmphoto" data-v="' + v + '">이 사진 빼기</button>'); },
  rmphoto: function (v) { attach({ photos: target().photos.filter(function (p) { return p !== v; }) }); },
  addlink: function () {
    sheet('<h2>영상 링크 붙이기</h2><label>주소<input id="lk-u" type="url" inputmode="url" placeholder="https://" maxlength="1000"></label><label>이름<input id="lk-t" maxlength="60" placeholder="예: 결승 영상"></label><p class="err" id="lk-e" role="alert"></p><button class="btn" data-act="savelink">붙이기</button><button class="btn plain" data-act="close">취소</button>');
  },
  savelink: function () {
    var u = $('#lk-u').value.trim();
    if (u && !/^[a-z]+:/i.test(u)) u = 'https://' + u;
    u = C.url(u);
    if (!u) { $('#lk-e').textContent = '영상 주소를 확인해 주세요.'; return; }
    attach({ links: target().links.concat([{ t: $('#lk-t').value.trim(), u: u }]) });
  },
  video: function (v) {
    var l = target().links[v];
    sheet('<h2>' + esc(l.t || '영상') + '</h2><p class="sub" style="overflow-wrap:anywhere">' + esc(l.u) + '</p><a class="btn" href="' + esc(l.u) + '" target="_blank" rel="noopener noreferrer">영상 열기</a><button class="btn plain" data-act="rmlink" data-v="' + v + '">이 링크 빼기</button><button class="btn plain" data-act="close">닫기</button>');
  },
  rmlink: function (v) { attach({ links: without(target().links, v) }); },

  height: function () {
    sheet('<h2>키 기록</h2><div class="two"><label>잰 날<input id="h-d" type="date" value="' + today() + '"></label><label>키 (cm)<input id="h-c" inputmode="decimal" maxlength="5" placeholder="예: 150.5"></label></div><p class="err" id="h-e" role="alert"></p><button class="btn" data-act="saveheight">저장</button>' +
      S.heights.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).map(function (h) {
        return '<div class="between"><span>' + h.date.replace(/-/g, '.') + ' <b>' + h.cm + 'cm</b></span><button class="link" data-act="delheight" data-v="' + h.id + '">지우기</button></div>';
      }).join('') + '<button class="btn plain" data-act="close">닫기</button>');
  },
  saveheight: function () {
    var d = $('#h-d').value, n = parseFloat($('#h-c').value.replace(',', '.'));
    if (!C.isDate(d) || !(n >= 50 && n <= 250)) { $('#h-e').textContent = '날짜와 키를 확인해 주세요.'; return; }
    var same = S.heights.find(function (h) { return h.date === d; });
    if (put('heights', { id: same ? same.id : newId(), at: same ? same.at : 0, date: d, cm: Math.round(n * 10) / 10 })) { closeSheet(); redraw(); }
  },
  delheight: function (v) { drop('heights', v); save(); redraw(); ACT.height(); },
  print: function () {
    if (isNative) native('HoopPrint', 'print', { name: '농구기록' }).catch(function () { toast('인쇄 화면을 열지 못했어요'); });
    else window.print();
  },

  backup: async function (v, b) {
    b.disabled = true; b.textContent = '만드는 중…';
    try {
      pending = { parts: await backupParts(), name: 'hooplog-' + today() + '.json' };
      // 아이폰은 버튼을 누른 직후에만 공유 창을 열 수 있어서, 파일을 먼저 만들고 한 번 더 누르게 한다
      sheet('<h2>백업 파일이 준비됐어요</h2><p>카톡 나에게 보내기, 드라이브, 파일 앱 등 원하는 곳에 저장하세요.</p><p class="sub">아이의 기록과 사진이 들어 있으니 아무에게나 보내지 마세요.</p><button class="btn" data-act="sendbackup">저장하거나 보내기</button><button class="btn plain" data-act="close">취소</button>');
    } catch (e) { toast('백업 파일을 만들지 못했어요'); }
    b.disabled = false; b.textContent = '백업 파일 만들기';
  },
  sendbackup: async function () {
    var p = pending;
    try {
      if (isNative) {
        var text = p.parts.join(''), f = { path: p.name, directory: 'CACHE', encoding: 'utf8' };
        for (var i = 0; i < text.length; i += 1e6) await native('Filesystem', i ? 'appendFile' : 'writeFile', Object.assign({ data: text.slice(i, i + 1e6) }, f));
        var r = await native('Filesystem', 'getUri', { path: p.name, directory: 'CACHE' });
        await native('Share', 'share', { title: '농구 기록 백업', files: [r.uri], dialogTitle: '백업 파일 저장하거나 보내기' });
      } else {
        var file = new File(p.parts, p.name, { type: 'application/json' }), apple = /iPhone|iPad|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 0;
        if (apple && navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file] });
        else {
          var a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = p.name; a.click();
          setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
        }
      }
    } catch (e) { if (!/cancel|abort/i.test(e.name + ' ' + e.message)) toast('파일을 보내지 못했어요'); return; }
    S.backup = Date.now(); save(); pending = null; closeSheet(); redraw(); toast('백업했어요');
  },
  restore: function () {
    pickFile('', false, async function (fs) {
      var b = null;
      try { b = backupParse(await fs[0].text()); } catch (e) {}
      if (!b) return toast('농구 기록 백업 파일이 아니에요');
      pending = b;
      sheet('<h2>백업 파일 불러오기</h2><p>' + (b.at ? C.ymd(new Date(b.at)) + '에 만든 파일 · ' : '') + '대회 ' + b.data.cups.length + '개, 경기 ' + b.data.games.length + '개, 사진 ' + Object.keys(b.photos).length + '장</p><button class="btn" data-act="apply" data-v="merge">지금 기록과 합치기</button><button class="btn plain" data-act="replace">지금 기록을 지우고 파일 내용으로 바꾸기</button><button class="btn plain" data-act="close">취소</button>');
    });
  },
  replace: function () {
    ask('지금 기록을 지울까요?', '이 기기의 대회 ' + S.cups.length + '개, 경기 ' + S.games.length + '개가 사라지고 파일 내용으로 바뀌어요.', '바꾸기', function () { ACT.apply('replace'); });
  },
  apply: async function (v) {
    var b = pending; pending = null;
    try { if (b && await backupApply(b, v)) { closeSheet(); redraw(); toast('불러왔어요'); } }
    catch (e) { toast('불러오지 못했어요. 저장 공간을 확인해 주세요.'); }
  }
};
function tick(k) { $('#n-' + k).textContent = F[k]; $('#pts').textContent = C.points(S, F); $('#err').textContent = ''; saveDraft(); }
function pickFile(accept, many, fn) {
  var old = $('#picker'), i = document.createElement('input');
  if (old) old.remove();
  i.type = 'file'; i.id = 'picker'; i.accept = accept; i.multiple = many; i.style.display = 'none';
  i.onchange = function () { var fs = Array.from(i.files); i.remove(); if (fs.length) fn(fs); };
  document.body.appendChild(i); i.click(); // 문서에 붙여 둬야 아이폰에서 고른 파일이 온다
}

document.addEventListener('click', function (e) {
  if (e.target.id === 'sheet') return closeSheet();
  var b = e.target.closest('[data-act]');
  if (b && ACT[b.dataset.act]) ACT[b.dataset.act](b.dataset.v, b);
});
document.addEventListener('input', function (e) {
  var k = e.target.dataset.f, sc = k === 'us' || k === 'them';
  if (!k || !F) return;
  if (sc) e.target.value = e.target.value.replace(/\D/g, '');
  F[k] = e.target.value;
  if ($('#err')) $('#err').textContent = '';
  if (k === 'setName') { S.name = F.setName.trim(); S.nameUp = Date.now(); save(); }
  if (sc) { var r = C.result(scored()); $('#res').textContent = r || '입력 전'; $('#res').className = wlClass(r); }
  saveDraft();
});
document.addEventListener('change', function (e) {
  var k = e.target.dataset.f;
  if (!F) return;
  if (k === 'cup') { F.date = defDate(C.cupOf(S, F)); redraw(); }
  if (k === 'from' && C.isDate(F.from) && (!F.to || F.to < F.from)) { F.to = F.from; $('#f-to').value = F.to; }
});
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(); });
window.addEventListener('hashchange', route);
window.addEventListener('storage', function (e) { if (e.key === KEY) { S = load(); if (!F) route(); } });

function boot() { // mid.js 까지 읽은 뒤 index.html 에서 부른다
  route();
  photoClean(); calAuto();
  document.addEventListener('visibilitychange', function () { if (!document.hidden) calAuto(); });
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
  if (isNative) {
    window.Capacitor.addListener('App', 'backButton', function () {
      if (!$('#sheet').hidden) closeSheet(); else if (!cur.p) native('App', 'exitApp'); else if (history.length > 1) history.back(); else go('#/', true);
    });
  } else if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    var had = !!navigator.serviceWorker.controller, reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (had && !reloaded && !F) { reloaded = true; location.reload(); } }); // 입력 중이면 다음에 열 때 새 버전
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (r) {
      document.addEventListener('visibilitychange', function () { if (!document.hidden) r.update().catch(function () {}); });
    }).catch(function () {});
  }
}
