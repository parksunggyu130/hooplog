// 저장: 글자 기록은 localStorage, 사진은 IndexedDB. 모두 이 기기 안에만 있고 밖으로 보내지 않는다.
var KEY = 'hooplog.v1', DRAFT = 'hooplog.draft';
var S = load();

function load() {
  var raw = null;
  try { raw = localStorage.getItem(KEY); return C.norm(raw ? JSON.parse(raw) : {}); }
  catch (e) { try { if (raw) localStorage.setItem(KEY + '.bad', raw); } catch (x) {} return C.norm({}); } // 깨진 원본은 따로 남긴다
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); return true; }
  catch (e) { toast('저장하지 못했어요. 휴대폰 저장 공간을 확인해 주세요.'); return false; }
}
function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8).padEnd(6, '0'); }
// 넣기/고치기. 저장에 실패하면 메모리도 되돌린다
function put(kind, o) {
  var old = S[kind], now = Date.now();
  o.up = now; if (!o.at) o.at = now;
  S[kind] = old.filter(function (x) { return x.id !== o.id; }).concat([o]);
  if (save()) return true;
  S[kind] = old; return false;
}
function drop(kind, id) {
  var o = S[kind].find(function (x) { return x.id === id; });
  if (o && o.ev) S.del[o.ev.id] = Date.now(); // 달력에서 다시 들어오지 않게
  S[kind] = S[kind].filter(function (x) { return x.id !== id; }); S.del[id] = Date.now();
}

var dbp = null;
function db() {
  return dbp || (dbp = new Promise(function (ok, no) {
    var r = indexedDB.open('hooplog', 1);
    r.onupgradeneeded = function () { r.result.createObjectStore('photos'); };
    r.onsuccess = function () { ok(r.result); };
    r.onerror = function () { dbp = null; no(r.error); };
  }));
}
function tx(mode, fn) {
  return db().then(function (d) {
    return new Promise(function (ok, no) {
      var t = d.transaction('photos', mode), r = fn(t.objectStore('photos'));
      t.oncomplete = function () { ok(r && r.result); };
      t.onerror = t.onabort = function () { no(t.error); };
    });
  });
}
function photoGet(id) { return tx('readonly', function (s) { return s.get(id); }); }
function photoPut(id, data) { return tx('readwrite', function (s) { return s.put(data, id); }); }
function photoDel(id) { return tx('readwrite', function (s) { return s.delete(id); }); }
function photoKeys() { return tx('readonly', function (s) { return s.getAllKeys(); }); }

function usedPhotos(X) { var u = {}; X.cups.concat(X.games).forEach(function (o) { o.photos.forEach(function (p) { u[p] = 1; }); }); return u; }
// 아무 기록에도 안 붙은 사진 지우기 (앱을 켤 때 한 번)
function photoClean() {
  var u = usedPhotos(S);
  try { (JSON.parse(localStorage.getItem(DRAFT) || '{}').photos || []).forEach(function (p) { u[p] = 1; }); } catch (e) {}
  return photoKeys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== 'mid' && !u[k]; }).map(photoDel)); }).catch(function () {});
}
// 큰 사진은 긴 쪽 1600px 로 줄여서 저장
function photoAdd(file) {
  return new Promise(function (ok, no) {
    var u = URL.createObjectURL(file), im = new Image();
    im.onload = function () {
      var k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
      var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u);
      var id = newId(); photoPut(id, c.toDataURL('image/jpeg', 0.82)).then(function () { ok(id); }, no);
    };
    im.onerror = function () { URL.revokeObjectURL(u); no(new Error('image')); };
    im.src = u;
  });
}

/* ---- 백업 ---- */
async function backupParts() {
  var parts = ['{"app":"hooplog","v":1,"at":' + Date.now() + ',"data":' + JSON.stringify(S) + ',"photos":{'], first = true;
  for (var id of Object.keys(usedPhotos(S))) {
    var d = await photoGet(id);
    if (d) { parts.push((first ? '' : ',') + JSON.stringify(id) + ':' + JSON.stringify(d)); first = false; }
  }
  parts.push('}}');
  return parts;
}
function backupParse(text) {
  var o; try { o = JSON.parse(text); } catch (e) { return null; }
  if (!o || o.app !== 'hooplog' || o.v !== 1 || !o.data) return null;
  var photos = {};
  Object.keys(o.photos || {}).forEach(function (k) { if (C.okId(k) && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(o.photos[k])) photos[k] = o.photos[k]; });
  return { at: Number(o.at) || 0, data: C.norm(o.data), photos: photos };
}
async function backupApply(b, mode) {
  for (var id of Object.keys(b.photos)) await photoPut(id, b.photos[id]);
  var old = S;
  S = mode === 'merge' ? C.merge(S, b.data) : b.data;
  if (!save()) { S = old; return false; }
  return true;
}
