(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const SHOTS = 8, PICK = 4, CW = 800, CH = 600;
  const make = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

  const state = {
    layout: 'strip', shots: [], picks: [], frame: 'green', custom: '#1f4d3a',
    filter: 'none', items: [], sel: null, date: true, blob: null, url: null,
    qrLink: null, session: 0,
  };

  /* ---------- 화면 전환 ---------- */
  function go(name) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('on', s.id === 's-' + name));
    window.scrollTo(0, 0);
  }

  /* ---------- 카메라 ---------- */
  let stream = null, camRequest = 0;
  function stopCamera() {
    camRequest++;
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null;
  }
  async function startCamera(deviceId, notice = '') {
    stopCamera();
    const mine = camRequest;
    $('btnShoot').disabled = true;
    $('camMsg').textContent = '카메라를 켜는 중…';
    if (!navigator.mediaDevices?.getUserMedia) {
      $('camMsg').textContent = '여기서는 카메라를 쓸 수 없어요. https 주소나 localhost 에서 열어주세요.';
      return;
    }
    const size = { width: { ideal: 1920 }, height: { ideal: 1440 } };
    let next;
    try {
      next = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: deviceId ? { ...size, deviceId: { exact: deviceId } } : { ...size, facingMode: 'user' },
      });
    } catch (e) {
      if (mine !== camRequest) return;
      if (deviceId) return startCamera(undefined, '선택한 카메라를 켜지 못해 기본 카메라로 바꿨어요. 연결을 확인해주세요.');
      $('camMsg').textContent = e.name === 'NotAllowedError'
        ? '카메라 권한이 거부됐어요. 브라우저 설정에서 카메라를 허용해주세요.'
        : '카메라를 찾지 못했어요. 연결을 확인하고, 카메라를 쓰는 다른 앱을 꺼주세요.';
      return;
    }
    if (mine !== camRequest) return next.getTracks().forEach((t) => t.stop());
    stream = next;
    for (const v of [$('videoSetup'), $('videoShoot')]) { v.srcObject = stream; v.play().catch(() => {}); }
    await listCameras();
    $('camMsg').textContent = notice;
    $('btnShoot').disabled = false;
  }
  async function listCameras() {
    const cams = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
    const current = stream?.getVideoTracks()[0]?.getSettings().deviceId;
    $('selCamera').replaceChildren(...cams.map((c, i) => new Option(c.label || `카메라 ${i + 1}`, c.deviceId, false, c.deviceId === current)));
  }
  $('selCamera').onchange = (e) => startCamera(e.target.value);
  navigator.mediaDevices?.addEventListener?.('devicechange', () => { if (stream) listCameras(); });
  const applyMirror = () => [$('videoSetup'), $('videoShoot')].forEach((v) => v.classList.toggle('mirror', $('chkMirror').checked));
  $('chkMirror').onchange = applyMirror;
  applyMirror();

  /* ---------- 소리 ---------- */
  let audio = null;
  function beep(freq, dur) {
    if (!audio) return;
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.25, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
    o.connect(g).connect(audio.destination);
    o.start(); o.stop(audio.currentTime + dur);
  }

  /* ---------- 촬영 ---------- */
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  function capture() {
    const v = $('videoShoot'), c = make(CW, CH), x = c.getContext('2d');
    const scale = Math.max(CW / v.videoWidth, CH / v.videoHeight);
    const sw = CW / scale, sh = CH / scale;
    if ($('chkMirror').checked) { x.translate(CW, 0); x.scale(-1, 1); }
    x.drawImage(v, (v.videoWidth - sw) / 2, (v.videoHeight - sh) / 2, sw, sh, 0, 0, CW, CH);
    return c;
  }
  async function shootAll() {
    const mine = ++state.session;
    state.shots = []; state.picks = [];
    go('shoot');
    $('videoShoot').play().catch(() => {});
    for (let i = 0; i < SHOTS; i++) {
      $('shotTitle').textContent = `${i + 1} / ${SHOTS}`;
      for (let n = Number($('selTimer').value); n > 0; n--) {
        $('count').textContent = n;
        beep(660, 0.12);
        await wait(1000);
        if (mine !== state.session) return;
      }
      $('count').textContent = '';
      if (!$('videoShoot').videoWidth) {
        stopCamera(); go('setup'); startCamera($('selCamera').value);
        return;
      }
      state.shots.push(capture());
      beep(1320, 0.25);
      $('flash').classList.remove('go'); void $('flash').offsetWidth; $('flash').classList.add('go');
      await wait(700);
      if (mine !== state.session) return;
    }
    stopCamera();
    showPick();
  }

  /* ---------- 고르기 ---------- */
  function showPick() {
    $('thumbs').replaceChildren(...state.shots.map((shot, i) => {
      const b = document.createElement('button');
      b.className = 'thumb';
      const c = make(400, 300);
      c.getContext('2d').drawImage(shot, 0, 0, 400, 300);
      b.append(c);
      b.onclick = () => {
        const at = state.picks.indexOf(i);
        if (at >= 0) state.picks.splice(at, 1);
        else if (state.picks.length < PICK) state.picks.push(i);
        markPicks();
      };
      return b;
    }));
    markPicks();
    go('pick');
  }
  function markPicks() {
    [...$('thumbs').children].forEach((b, i) => {
      const at = state.picks.indexOf(i);
      b.classList.toggle('on', at >= 0);
      b.dataset.n = at + 1;
    });
    $('pickCount').textContent = `${state.picks.length}/${PICK}`;
    $('btnPicked').disabled = state.picks.length !== PICK;
  }

  /* ---------- 필터 (픽셀 계산: 저장 이미지에도 그대로 적용) ---------- */
  const FILTERS = {
    none: ['원본', null],
    mono: ['흑백', (r, g, b) => { const y = (0.299 * r + 0.587 * g + 0.114 * b - 128) * 1.12 + 132; return [y, y, y]; }],
    warm: ['따뜻', (r, g, b) => [r * 1.08 + 8, g * 1.02 + 2, b * 0.9]],
    soft: ['뽀샤시', (r, g, b) => [r + (255 - r) * 0.14 + 4, g + (255 - g) * 0.14, b + (255 - b) * 0.15]],
    film: ['필름', (r, g, b) => [r * 0.9 + 28, g * 0.9 + 20, b * 0.78 + 30]],
    snow: ['겨울', (r, g, b) => [r * 0.94, g + 4, b * 1.08 + 10]],
  };
  const cache = new Map();
  function filtered(shot) {
    const fn = FILTERS[state.filter][1];
    if (!fn) return shot;
    let byShot = cache.get(shot);
    if (!byShot) cache.set(shot, (byShot = {}));
    if (byShot[state.filter]) return byShot[state.filter];
    const c = make(CW, CH), x = c.getContext('2d');
    x.drawImage(shot, 0, 0);
    if (state.filter === 'soft') {
      const small = make(CW / 8, CH / 8);
      small.getContext('2d').drawImage(shot, 0, 0, small.width, small.height);
      x.globalAlpha = 0.3;
      x.drawImage(small, 0, 0, CW, CH);
      x.globalAlpha = 1;
    }
    const img = x.getImageData(0, 0, CW, CH), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const [r, g, b] = fn(d[i], d[i + 1], d[i + 2]);
      d[i] = r; d[i + 1] = g; d[i + 2] = b;
    }
    x.putImageData(img, 0, 0);
    return (byShot[state.filter] = c);
  }

  /* ---------- 그림 도구 ---------- */
  function poly(x, color, pts) {
    x.fillStyle = color; x.beginPath();
    pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b)));
    x.closePath(); x.fill();
  }
  function dot(x, color, cx, cy, r) {
    x.fillStyle = color; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill();
  }
  function line(x, color, width, pts) {
    x.strokeStyle = color; x.lineWidth = width; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath();
    pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b)));
    x.stroke();
  }
  function flake(x, cx, cy, r, color) {
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3, c = Math.cos(a), s = Math.sin(a);
      line(x, color, r * 0.13, [[cx, cy], [cx + c * r, cy + s * r]]);
      for (const t of [-0.6, 0.6]) {
        line(x, color, r * 0.09, [[cx + c * r * 0.6, cy + s * r * 0.6],
          [cx + c * r * 0.6 + Math.cos(a + t) * r * 0.3, cy + s * r * 0.6 + Math.sin(a + t) * r * 0.3]]);
      }
    }
  }

  // 스티커는 모두 직접 그림. 좌표 범위 -50 ~ 50
  const STICKERS = {
    hat: (x) => {
      poly(x, '#d32f2f', [[-34, 22], [-6, -34], [22, -40], [40, -10], [20, -16], [34, 22]]);
      x.fillStyle = '#fff'; x.beginPath(); x.roundRect(-42, 16, 84, 22, 11); x.fill();
      dot(x, '#fff', 40, -6, 11);
    },
    tree: (x) => {
      x.fillStyle = '#6d4c41'; x.fillRect(-7, 30, 14, 18);
      poly(x, '#2e7d32', [[0, -40], [24, -8], [-24, -8]]);
      poly(x, '#2e7d32', [[0, -22], [32, 14], [-32, 14]]);
      poly(x, '#2e7d32', [[0, -2], [40, 34], [-40, 34]]);
      dot(x, '#ff5252', -10, 4, 4); dot(x, '#ffd54f', 12, 22, 4); dot(x, '#64b5f6', -18, 26, 4);
      STICKERS.star(x, 0.28, -40);
    },
    star: (x, s = 1, y = 0) => {
      const pts = [];
      for (let i = 0; i < 10; i++) {
        const r = (i % 2 ? 20 : 46) * s, a = -Math.PI / 2 + (i * Math.PI) / 5;
        pts.push([Math.cos(a) * r, y + Math.sin(a) * r]);
      }
      poly(x, '#ffd54f', pts);
    },
    snow: (x) => flake(x, 0, 0, 44, '#e3f4ff'),
    cane: (x) => {
      const path = () => { x.beginPath(); x.moveTo(10, 44); x.lineTo(10, -18); x.arc(-8, -18, 18, 0, Math.PI, true); x.lineTo(-26, -6); };
      x.lineCap = 'round'; x.lineWidth = 15; x.strokeStyle = '#fff'; path(); x.stroke();
      x.lineCap = 'butt'; x.strokeStyle = '#d32f2f'; x.setLineDash([11, 11]); path(); x.stroke(); x.setLineDash([]);
    },
    bell: (x) => {
      x.fillStyle = '#ffc107'; x.beginPath(); x.moveTo(-38, 26); x.bezierCurveTo(-16, 16, -30, -34, 0, -34);
      x.bezierCurveTo(30, -34, 16, 16, 38, 26); x.closePath(); x.fill();
      dot(x, '#ff8f00', 0, 34, 9);
      poly(x, '#d32f2f', [[0, -34], [-24, -48], [-24, -22]]);
      poly(x, '#d32f2f', [[0, -34], [24, -48], [24, -22]]);
    },
    holly: (x) => {
      for (const dir of [-1, 1]) {
        x.fillStyle = '#2e7d32'; x.beginPath(); x.moveTo(0, 0);
        x.quadraticCurveTo(dir * 12, -30, dir * 26, -14); x.quadraticCurveTo(dir * 34, -26, dir * 48, -4);
        x.quadraticCurveTo(dir * 32, 0, dir * 30, 18); x.quadraticCurveTo(dir * 16, 6, 0, 0); x.fill();
      }
      dot(x, '#d32f2f', -8, 2, 9); dot(x, '#e53935', 8, 3, 9); dot(x, '#c62828', 0, 14, 9);
    },
    antler: (x) => {
      for (const d of [-1, 1]) {
        line(x, '#8d5a34', 9, [[d * 12, 34], [d * 24, -4], [d * 34, -38]]);
        line(x, '#8d5a34', 7, [[d * 24, -4], [d * 46, -14]]);
        line(x, '#8d5a34', 7, [[d * 29, -21], [d * 14, -36]]);
      }
    },
    nose: (x) => { dot(x, '#e53935', 0, 0, 34); dot(x, '#ffffffaa', -11, -12, 8); },
    heart: (x) => {
      x.fillStyle = '#ff5c8a'; x.beginPath(); x.moveTo(0, 38);
      x.bezierCurveTo(-70, -8, -30, -56, 0, -20); x.bezierCurveTo(30, -56, 70, -8, 0, 38); x.fill();
    },
  };

  /* ---------- 프레임 ---------- */
  const FRAMES = {
    green: ['초록', '#1f4d3a', '#fff3d6'],
    red: ['빨강', '#b3202a', '#fff3d6'],
    night: ['눈 내리는 밤', '#14213d', '#eaf6ff'],
    cream: ['크림', '#fbf1dc', '#9b1c24'],
    check: ['체크', '#a81f2a', '#fff3d6'],
    custom: ['내 색', null, null],
  };
  function frameColors() {
    if (state.frame !== 'custom') return FRAMES[state.frame].slice(1);
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(state.custom.slice(i, i + 2), 16));
    return [state.custom, r * 0.299 + g * 0.587 + b * 0.114 > 150 ? '#222222' : '#ffffff'];
  }
  function geometry() {
    const pad = 44, gap = 24, foot = 210;
    const cols = state.layout === 'grid' ? 2 : 1, rows = PICK / cols;
    const w = pad * 2 + cols * CW + (cols - 1) * gap;
    const h = pad + rows * CH + (rows - 1) * gap + foot;
    const cells = Array.from({ length: PICK }, (_, i) => [pad + (i % cols) * (CW + gap), pad + Math.floor(i / cols) * (CH + gap)]);
    return { w, h, cells, foot };
  }
  const pad2 = (n) => String(n).padStart(2, '0');
  function today() {
    const d = new Date();
    return `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())}`;
  }
  function drawBackground(x, w, h) {
    const [bg] = frameColors();
    x.fillStyle = bg; x.fillRect(0, 0, w, h);
    if (state.frame === 'check') {
      x.fillStyle = '#0f3d2a66';
      for (let a = 0; a < w; a += 80) x.fillRect(a, 0, 40, h);
      for (let b = 0; b < h; b += 80) x.fillRect(0, b, w, 40);
    }
    if (state.frame === 'night') {
      for (let i = 0; i < Math.round((w * h) / 9000); i++) {
        dot(x, '#ffffffcc', (i * 317.7) % w, (i * 193.3 + i * i * 7.1) % h, 2 + (i % 4));
      }
    }
  }
  function drawResult(showSelection) {
    const c = $('result'), { w, h, cells, foot } = geometry();
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const x = c.getContext('2d'), [, ink] = frameColors();
    drawBackground(x, w, h);
    state.picks.forEach((shotIndex, i) => x.drawImage(filtered(state.shots[shotIndex]), cells[i][0], cells[i][1]));
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = ink; x.font = '92px Jua, sans-serif';
    x.fillText('핫둘치즈', w / 2, h - foot / 2 - (state.date ? 24 : 0));
    if (state.date) { x.font = '44px Jua, sans-serif'; x.fillText(today(), w / 2, h - foot / 2 + 56); }
    for (const [sx, dir] of [[120, 1], [w - 120, -1]]) {
      x.save(); x.translate(sx, h - foot / 2); x.scale(dir * 1.5, 1.5); STICKERS.holly(x); x.restore();
    }
    for (const it of state.items) {
      x.save(); x.translate(it.x, it.y); x.rotate((it.rot * Math.PI) / 180);
      if (it.type === 'text') {
        x.font = `700 ${it.size * 0.6}px Gaegu, Jua, sans-serif`;
        x.lineWidth = it.size * 0.07; x.lineJoin = 'round';
        x.strokeStyle = it.color === '#ffffff' ? '#00000099' : '#ffffffcc';
        x.strokeText(it.text, 0, 0);
        x.fillStyle = it.color; x.fillText(it.text, 0, 0);
        it.w = x.measureText(it.text).width; it.h = it.size * 0.7;
      } else {
        x.scale(it.size / 100, it.size / 100);
        STICKERS[it.type](x);
        it.w = it.h = it.size;
      }
      x.restore();
      if (showSelection && it === state.sel) {
        x.save(); x.translate(it.x, it.y); x.rotate((it.rot * Math.PI) / 180);
        x.setLineDash([16, 10]); x.lineWidth = 5; x.strokeStyle = '#ffd66b';
        x.strokeRect(-it.w / 2 - 8, -it.h / 2 - 8, it.w + 16, it.h + 16);
        x.restore();
      }
    }
  }
  const redraw = () => drawResult(true);

  /* ---------- 꾸미기 ---------- */
  function select(it) {
    state.sel = it;
    $('selbox').hidden = !it;
    if (it) { $('rngSize').value = it.size; $('rngRot').value = it.rot; }
    redraw();
  }
  function addItem(props) {
    const { w, h } = geometry();
    const offset = (state.items.length % 5) * 40;
    const it = { x: w / 2 + offset, y: h * 0.3 + offset, rot: 0, ...props };
    state.items.push(it);
    select(it);
  }
  function chips(box, entries, isOn, onPick) {
    box.replaceChildren(...entries.map(([key, label]) => {
      const b = document.createElement('button');
      b.className = 'chip';
      b.dataset.key = key;
      b.append(label);
      b.onclick = () => {
        onPick(key);
        [...box.children].forEach((el) => el.classList.toggle('on', isOn(el.dataset.key)));
      };
      b.classList.toggle('on', isOn(key));
      return b;
    }));
  }
  function buildTools() {
    chips($('frames'), Object.entries(FRAMES).map(([k, v]) => [k, v[0]]), (k) => k === state.frame, (k) => { state.frame = k; redraw(); });
    chips($('filters'), Object.entries(FILTERS).map(([k, v]) => [k, v[0]]), (k) => k === state.filter, (k) => { state.filter = k; redraw(); });
    chips($('stickers'), Object.keys(STICKERS).map((k) => {
      const c = make(80, 80), x = c.getContext('2d');
      x.translate(40, 40); x.scale(0.75, 0.75); STICKERS[k](x);
      return [k, c];
    }), () => false, (k) => addItem({ type: k, size: 220 }));
  }
  $('pickColor').oninput = (e) => {
    state.custom = e.target.value;
    $('frames').querySelector('[data-key="custom"]').click();
  };
  $('btnText').onclick = () => {
    const text = $('txt').value.trim() || '메리 크리스마스!';
    document.fonts.load('700 80px Gaegu', text).catch(() => {}).then(redraw);
    addItem({ type: 'text', text, color: $('txtColor').value, size: 170 });
    $('txt').value = '';
  };
  $('chkDate').onchange = (e) => { state.date = e.target.checked; redraw(); };
  $('rngSize').oninput = (e) => { if (state.sel) { state.sel.size = Number(e.target.value); redraw(); } };
  $('rngRot').oninput = (e) => { if (state.sel) { state.sel.rot = Number(e.target.value); redraw(); } };
  $('btnDel').onclick = () => { state.items = state.items.filter((i) => i !== state.sel); select(null); };

  let drag = null;
  const point = (e) => {
    const c = $('result'), r = c.getBoundingClientRect();
    return [((e.clientX - r.left) * c.width) / r.width, ((e.clientY - r.top) * c.height) / r.height];
  };
  $('result').onpointerdown = (e) => {
    const [px, py] = point(e);
    const hit = [...state.items].reverse().find((it) => {
      const a = (-it.rot * Math.PI) / 180, dx = px - it.x, dy = py - it.y;
      return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) <= Math.max(it.w, 90) / 2
        && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) <= Math.max(it.h, 90) / 2;
    });
    select(hit || null);
    if (hit) {
      drag = { it: hit, dx: hit.x - px, dy: hit.y - py };
      $('result').setPointerCapture(e.pointerId);
    }
  };
  $('result').onpointermove = (e) => {
    if (!drag) return;
    const [px, py] = point(e), c = $('result');
    drag.it.x = Math.min(c.width, Math.max(0, px + drag.dx));
    drag.it.y = Math.min(c.height, Math.max(0, py + drag.dy));
    redraw();
  };
  $('result').onpointerup = $('result').onpointercancel = () => { drag = null; };

  async function openEditor() {
    buildTools();
    await Promise.race([
      Promise.all([document.fonts.load('92px Jua', '핫둘치즈'), document.fonts.load('700 80px Gaegu', '메리')]).catch(() => {}),
      wait(2500),
    ]);
    go('edit');
    select(null);
  }

  /* ---------- 완성 · 저장 · QR ---------- */
  function finish() {
    drawResult(false);
    $('btnDone').disabled = true;
    $('result').toBlob((blob) => {
      $('btnDone').disabled = false;
      if (!blob) return showModal('사진을 만들지 못했어요. 다시 눌러주세요.');
      if (state.url) URL.revokeObjectURL(state.url);
      state.blob = blob;
      state.qrLink = null;
      state.url = URL.createObjectURL(blob);
      $('final').src = state.url;
      go('done');
    }, 'image/jpeg', 0.92);
  }
  const fileName = () => `hotdul-cheese-${today().replaceAll('.', '')}-${Date.now() % 100000}.jpg`;
  $('btnSave').onclick = async () => {
    const file = new File([state.blob], fileName(), { type: 'image/jpeg' });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = Object.assign(document.createElement('a'), { href: state.url, download: file.name });
    a.click();
  };

  function showModal(message, link) {
    $('modalMsg').textContent = message;
    $('qr').replaceChildren();
    if (link) {
      const qr = window.qrcode(0, 'M');
      qr.addData(link); qr.make();
      const img = new Image();
      img.src = qr.createDataURL(8, 4);
      img.alt = 'QR 코드';
      img.dataset.link = link;
      $('qr').append(img);
    }
    $('modal').hidden = false;
  }
  $('btnClose').onclick = () => { $('modal').hidden = true; };

  const QR_MESSAGE = '휴대폰 카메라로 찍으면 사진이 열려요. 길게 눌러 저장하세요.';
  $('btnQR').onclick = async () => {
    const { cloudName, uploadPreset } = window.HOTDUL_CONFIG || {};
    if (!cloudName || !uploadPreset) return showModal('QR 받기는 저장소 설정이 필요해요. config.js 파일을 채워주세요. 지금은 "저장 · 공유"를 써주세요.');
    if (!window.qrcode) return showModal('QR 도구를 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해주세요.');
    if (state.qrLink) return showModal(QR_MESSAGE, state.qrLink);
    if (!window.confirm('사진을 인터넷 저장소에 올려요. 링크(QR)를 아는 사람은 누구나 볼 수 있어요. 올릴까요?')) return;
    const blob = state.blob;
    showModal('사진을 올리는 중…');
    try {
      const body = new FormData();
      body.append('file', blob, fileName());
      body.append('upload_preset', uploadPreset);
      const res = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`, { method: 'POST', body, signal: AbortSignal.timeout(30000) });
      const data = await res.json();
      if (!res.ok || !data.secure_url) throw new Error(data.error?.message || res.status);
      if (blob !== state.blob) return;
      state.qrLink = data.secure_url;
      showModal(QR_MESSAGE, data.secure_url);
    } catch (e) {
      if (blob === state.blob) showModal(`올리지 못했어요. 인터넷과 config.js 설정을 확인해주세요. (${e.message})`);
    }
  };

  /* ---------- 버튼 ---------- */
  $('btnStart').onclick = () => {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) { audio = audio || new Ctx(); audio.resume(); }
    go('setup');
    startCamera();
  };
  document.querySelector('[data-go="start"]').onclick = () => { stopCamera(); go('start'); };
  document.querySelectorAll('.layout').forEach((b) => {
    b.onclick = () => {
      state.layout = b.dataset.layout;
      document.querySelectorAll('.layout').forEach((o) => o.classList.toggle('on', o === b));
    };
  });
  $('btnShoot').onclick = shootAll;
  $('btnCancel').onclick = () => { state.session++; $('count').textContent = ''; go('setup'); };
  $('btnRetake').onclick = () => {
    if (!window.confirm('찍은 사진 8장이 모두 지워져요. 다시 찍을까요?')) return;
    cache.clear(); state.items = []; go('setup'); startCamera($('selCamera').value);
  };
  $('btnPicked').onclick = openEditor;
  $('btnBackPick').onclick = () => go('pick');
  $('btnDone').onclick = finish;
  $('btnBackEdit').onclick = () => { go('edit'); redraw(); };
  $('btnHome').onclick = () => {
    if (!window.confirm('사진이 모두 지워져요. 저장했나요? 처음으로 갈까요?')) return;
    cache.clear();
    Object.assign(state, { shots: [], picks: [], items: [], sel: null, blob: null, qrLink: null, filter: 'none', frame: 'green' });
    go('start');
  };

  /* ---------- 눈 내리기 ---------- */
  const snow = $('snow'), sx = snow.getContext('2d');
  const flakes = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 3, v: 0.0004 + Math.random() * 0.001 }));
  (function fall(t) {
    if (snow.width !== innerWidth || snow.height !== innerHeight) { snow.width = innerWidth; snow.height = innerHeight; }
    sx.clearRect(0, 0, snow.width, snow.height);
    for (const f of flakes) {
      f.y = (f.y + f.v) % 1;
      dot(sx, '#ffffffaa', f.x * snow.width + Math.sin((t || 0) / 900 + f.r * 9) * 8, f.y * snow.height, f.r);
    }
    requestAnimationFrame(fall);
  })();
})();
