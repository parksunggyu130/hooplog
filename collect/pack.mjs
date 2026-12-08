// data/mid.json ↔ www/mid.enc (gzip + AES-256-GCM). 선수 이름이 들어 있어 공개 주소에는 잠근 파일만 올린다.
//   node collect/pack.mjs            잠그기 (내용이 그대로면 파일을 바꾸지 않음)
//   node collect/pack.mjs unpack     풀기 (GitHub Actions 가 지난 기록을 이어 쓰려고)
// 암호: 환경 변수 MID_KEY, 없으면 data/key.txt (처음이면 만든다)
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), J = path.join(root, 'data/mid.json'), KF = path.join(root, 'data/key.txt');
const E = process.env.MID_ENC || path.join(root, 'www/mid.enc'), IT = 300000;
let pw = process.env.MID_KEY || (fs.existsSync(KF) ? fs.readFileSync(KF, 'utf8').trim() : '');
if (!pw) {
  if (process.env.CI) throw new Error('MID_KEY 가 없음');
  const A = 'abcdefghjkmnpqrstuvwxyz23456789'; // 헷갈리는 글자(i l o 0 1) 뺌
  pw = [0, 1, 2].map(() => Array.from({ length: 4 }, () => A[crypto.randomInt(A.length)]).join('')).join('-');
  fs.writeFileSync(KF, pw);
}
const old = fs.existsSync(E) ? JSON.parse(fs.readFileSync(E, 'utf8')) : null;
const salt = old ? Buffer.from(old.salt, 'base64') : crypto.randomBytes(16); // 같은 salt 를 계속 써야 휴대폰에서 암호를 다시 안 묻는다
const key = crypto.pbkdf2Sync(pw.toLowerCase().replace(/[^a-z0-9]/g, ''), salt, IT, 32, 'sha256');
function open(e) { const b = Buffer.from(e.ct, 'base64'), d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(e.iv, 'base64')); d.setAuthTag(b.subarray(-16)); return zlib.gunzipSync(Buffer.concat([d.update(b.subarray(0, -16)), d.final()])).toString(); }
if (process.argv[2] === 'unpack') { fs.mkdirSync(path.dirname(J), { recursive: true }); fs.writeFileSync(J, open(old)); console.log('풀었음'); process.exit(); }
const text = fs.readFileSync(J, 'utf8');
if (old && open(old) === text) console.log('바뀐 기록 없음');
else {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv), ct = Buffer.concat([c.update(zlib.gzipSync(text, { level: 9 })), c.final(), c.getAuthTag()]);
  fs.writeFileSync(E, JSON.stringify({ app: 'hooplog-mid', v: 1, n: Date.now(), it: IT, salt: salt.toString('base64'), iv: iv.toString('base64'), ct: ct.toString('base64') }));
  console.log('잠금', Math.round(fs.statSync(E).size / 1024) + 'KB');
}
