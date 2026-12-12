const $ = s => document.querySelector(s);
const E = window.eden;
const fmt = b => b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : b >= 1024 ? Math.round(b / 1024) + ' KB' : b + ' B';
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let S = { installed: null, launcher: '', remote: null, news: [], mode: 'check' };

function setBtn(t, small, opt = {}) {
  const b = $('#go');
  b.innerHTML = esc(t) + (small ? `<small>${esc(small)}</small>` : '');
  b.disabled = !!opt.dis;
  b.classList.toggle('ghost', !!opt.ghost);
}
function setVer() {
  $('#ver').textContent = `게임 ${S.installed ? 'v' + S.installed : '미설치'} · 런처 v${S.launcher}`;
}

function renderNews(list) {
  S.news = list || [];
  const nl = $('#nl');
  if (!S.news.length) { nl.innerHTML = '<div class="emp">아직 소식이 없어요.</div>'; return; }
  const top = S.news[0];
  $('#bnt').textContent = (top.tag || '소식') + ' · ' + (top.d || '');
  $('#bnh').textContent = top.h;
  nl.innerHTML = S.news.slice(0, 4).map((n, i) =>
    `<div class="it" data-i="${i}"><span class="tg">${esc(n.tag || '소식')}</span><span class="t">${esc(n.h)}</span><span class="d">${esc(n.d || '')}</span></div>`).join('');
}
function openNews(i) {
  const n = S.news[i]; if (!n) return;
  const body = (n.b || []).map(x => x.startsWith('## ') ? `<h4>${esc(x.slice(3))}</h4>` : `<p>${esc(x)}</p>`).join('');
  modal(`<h3>${esc(n.h)}</h3><div class="md">${esc(n.tag || '소식')} · ${esc(n.d || '')}${n.s ? ' · ' + esc(n.s) : ''}</div>${body || '<p>' + esc(n.s || '') + '</p>'}`);
}
function modal(html) {
  $('#mb').innerHTML = html + '<div class="cl"><button>닫기</button></div>';
  $('#md').classList.add('on');
  $('#mb .cl button').onclick = () => $('#md').classList.remove('on');
}

async function check() {
  S.mode = 'check';
  setBtn('확인 중', '서버에 연결하고 있어요', { dis: 1 });
  $('#st').textContent = '';
  try {
    const r = await E.check();
    S.remote = r;
    renderNews(r.news);
    if (r.launcherUpdate) {
      $('#lut').textContent = `새 런처 v${r.launcherUpdate.version}가 나왔어요.`;
      $('#lub').onclick = () => E.open(r.launcherUpdate.url);
      $('#lu').classList.add('on');
    }
    if (r.count === 0) {
      S.installed = r.version; setVer();
      S.mode = 'play'; setBtn('게임 시작', `최신 버전 v${r.version}`);
      $('#st').textContent = '최신 버전이에요';
    } else if (!S.installed) {
      S.mode = 'install'; setBtn('설치', `${fmt(r.bytes)} · 파일 ${r.count}개`);
      $('#st').textContent = '처음 한 번 게임 파일을 받아요';
    } else {
      S.mode = 'update'; setBtn('업데이트', `v${S.installed} → v${r.version} · ${fmt(r.bytes)}`);
      $('#st').textContent = '새 버전이 나왔어요';
    }
  } catch (e) {
    if (S.installed) {
      S.mode = 'play'; setBtn('게임 시작', '오프라인 · 설치된 버전으로 실행');
      $('#st').textContent = '서버에 연결하지 못했어요';
    } else {
      S.mode = 'retry'; setBtn('다시 시도', '서버에 연결하지 못했어요', { ghost: 1 });
      $('#st').textContent = String(e.message || e).replace(/^Error invoking remote method '\w+': (Error: )?/, '');
    }
  }
}

async function runUpdate(full) {
  S.mode = 'busy';
  $('#bar').classList.add('on'); $('#bar i').style.width = '0%';
  setBtn(full ? '검사 중' : S.installed ? '업데이트 중' : '설치 중', '잠시만 기다려 주세요', { dis: 1 });
  $('#cn').style.display = ''; $('#st').textContent = '';
  try {
    await E.update(full);
    $('#pl').textContent = ''; $('#pr').textContent = '';
    $('#bar').classList.remove('on');
    S.installed = S.remote ? S.remote.version : S.installed; setVer();
    S.mode = 'play'; setBtn('게임 시작', '준비 완료');
    $('#st').textContent = full ? '검사와 복구가 끝났어요' : '업데이트가 끝났어요';
  } catch (e) {
    $('#bar').classList.remove('on'); $('#pl').textContent = ''; $('#pr').textContent = '';
    const m = String(e.message || e);
    $('#st').textContent = /abort/i.test(m) ? '취소했어요' : '실패: ' + m.replace(/^Error invoking remote method '\w+': (Error: )?/, '');
    await check();
  } finally { $('#cn').style.display = 'none'; }
}

E.onProgress(p => {
  const r = p.total ? p.done / p.total : 1;
  $('#bar i').style.width = (r * 100).toFixed(1) + '%';
  $('#pl').textContent = `${fmt(p.done)} / ${fmt(p.total)} · 파일 ${p.files}/${p.filesTotal}`;
  $('#pr').textContent = p.speed > 0 ? fmt(p.speed) + '/s' : '';
  const b = $('#go'); const sm = b.querySelector('small'); if (sm) sm.textContent = Math.floor(r * 100) + '%';
});

$('#go').onclick = () => {
  if (S.mode === 'play') return E.play();
  if (S.mode === 'install' || S.mode === 'update') return runUpdate(false);
  if (S.mode === 'retry') return check();
};
$('#cn').onclick = () => E.cancel();
$('#bmin').onclick = () => E.min();
$('#bx').onclick = () => E.close();
$('#nl').onclick = e => { const it = e.target.closest('.it'); if (it) openNews(+it.dataset.i); };
$('#bn').onclick = () => openNews(0);
$('#md').onclick = e => { if (e.target.id === 'md') $('#md').classList.remove('on'); };
$('#gear').onclick = e => { e.stopPropagation(); $('#menu').classList.toggle('on'); };
document.addEventListener('click', () => $('#menu').classList.remove('on'));
$('#menu').onclick = e => {
  const m = e.target.dataset.m; if (!m) return;
  if (S.mode === 'busy') return;
  if (m === 'repair') runUpdate(true);
  if (m === 'folder') E.folder();
  if (m === 'recheck') check();
};

// 불씨 파티클
(() => {
  const c = $('#emb'), x = c.getContext('2d'), P = [];
  for (let i = 0; i < 46; i++) P.push({ x: Math.random() * 1280, y: Math.random() * 720, r: .6 + Math.random() * 1.8, v: .2 + Math.random() * .6, w: Math.random() * 6.28, a: .2 + Math.random() * .6 });
  const f = () => {
    x.clearRect(0, 0, 1280, 720);
    for (const p of P) {
      p.y -= p.v; p.w += .02; p.x += Math.sin(p.w) * .3;
      if (p.y < -10) { p.y = 730; p.x = Math.random() * 1280; }
      x.globalAlpha = p.a * (.6 + .4 * Math.sin(p.w * 3));
      x.fillStyle = '#ff9a45'; x.shadowColor = '#ff7a2a'; x.shadowBlur = 8;
      x.beginPath(); x.arc(p.x, p.y, p.r, 0, 6.28); x.fill();
    }
    requestAnimationFrame(f);
  };
  f();
})();

(async () => {
  const st = await E.state();
  S.installed = st.installed; S.launcher = st.launcher; setVer();
  renderNews(st.news);
  check();
})();
