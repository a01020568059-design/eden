// Eden 런처 업데이트 모듈 (Electron 없이도 동작하도록 순수 Node로 작성)
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');

const MANIFEST = 'version.json';

function norm(base) { return base.replace(/\/?$/, '/'); }
function urlOf(base, p) { return norm(base) + p.split('/').map(encodeURIComponent).join('/'); }

function safeJoin(dir, p) {
  const fp = path.resolve(dir, p);
  if (!fp.startsWith(path.resolve(dir) + path.sep)) throw new Error('잘못된 경로: ' + p);
  return fp;
}

function hashFile(fp) {
  return new Promise((res, rej) => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(fp).on('data', d => h.update(d)).on('end', () => res(h.digest('hex'))).on('error', rej);
  });
}

async function readLocal(dir) {
  try { return JSON.parse(await fsp.readFile(path.join(dir, MANIFEST), 'utf8')); } catch (e) { return null; }
}

async function fetchRemote(base) {
  const r = await fetch(norm(base) + MANIFEST + '?t=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) throw new Error('서버 응답 ' + r.status);
  const j = await r.json();
  if (!j || !j.files) throw new Error('버전 정보가 올바르지 않아요');
  return j;
}

// 받아야 할 파일 목록. full=true면 실제 파일을 전부 해시로 검사(복구용)
async function plan(dir, remote, full) {
  const local = full ? null : await readLocal(dir);
  const lf = (local && local.files) || {};
  const need = [];
  for (const [p, f] of Object.entries(remote.files)) {
    const fp = safeJoin(dir, p);
    let ok = false;
    try {
      const st = await fsp.stat(fp);
      if (st.size === f.size) ok = full ? (await hashFile(fp)) === f.sha256 : (lf[p] && lf[p].sha256 === f.sha256);
    } catch (e) { ok = false; }
    if (!ok) need.push({ p, size: f.size, sha256: f.sha256 });
  }
  return { need, bytes: need.reduce((a, x) => a + x.size, 0) };
}

async function download(base, dir, item, onBytes, signal) {
  const fp = safeJoin(dir, item.p);
  await fsp.mkdir(path.dirname(fp), { recursive: true });
  const tmp = fp + '.part';
  for (let attempt = 1; ; attempt++) {
    let got = 0;
    try {
      const r = await fetch(urlOf(base, item.p), { cache: 'no-store', signal });
      if (!r.ok) throw new Error(item.p + ' 받기 실패 (' + r.status + ')');
      const h = crypto.createHash('sha256');
      const src = Readable.fromWeb(r.body);
      src.on('data', d => { h.update(d); got += d.length; onBytes(d.length); });
      await pipeline(src, fs.createWriteStream(tmp));
      if (h.digest('hex') !== item.sha256) throw new Error(item.p + ' 파일이 손상됐어요');
      await fsp.rename(tmp, fp);
      return;
    } catch (e) {
      onBytes(-got);
      try { await fsp.unlink(tmp); } catch (_) {}
      if (signal && signal.aborted) throw e;
      if (attempt >= 3) throw e;
      await new Promise(r => setTimeout(r, 800 * attempt));
    }
  }
}

// 업데이트 실행. onProgress({done,total,files,filesTotal,speed})
async function update(base, dir, remote, opts = {}) {
  const { onProgress = () => {}, full = false, signal } = opts;
  await fsp.mkdir(dir, { recursive: true });
  const { need, bytes } = await plan(dir, remote, full);
  let done = 0, files = 0, last = Date.now(), lastDone = 0, speed = 0;
  const tick = () => {
    const now = Date.now();
    if (now - last >= 400) { speed = (done - lastDone) * 1000 / (now - last); last = now; lastDone = done; }
    onProgress({ done: Math.max(0, done), total: bytes, files, filesTotal: need.length, speed });
  };
  const q = need.slice();
  const worker = async () => {
    while (q.length) {
      const it = q.shift();
      await download(remote.base || base, dir, it, n => { done += n; tick(); }, signal);
      files++; tick();
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, need.length) }, worker));
  // 새 버전에 없는 옛 파일 정리
  const keep = new Set(Object.keys(remote.files).map(p => safeJoin(dir, p)));
  keep.add(path.join(dir, MANIFEST));
  const walk = async d => {
    for (const e of await fsp.readdir(d, { withFileTypes: true })) {
      const fp = path.join(d, e.name);
      if (e.isDirectory()) await walk(fp);
      else if (!keep.has(fp)) await fsp.unlink(fp).catch(() => {});
    }
  };
  await walk(dir);
  // 버전 정보는 마지막에 저장 (중간에 끊기면 다음에 이어서 받음)
  await fsp.writeFile(path.join(dir, MANIFEST), JSON.stringify(remote));
  onProgress({ done: bytes, total: bytes, files: need.length, filesTotal: need.length, speed: 0 });
  return { files: need.length, bytes };
}

module.exports = { readLocal, fetchRemote, plan, update, hashFile, MANIFEST };
