(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const { LAYOUTS, STICKERS, THEMES, dot, oval } = window.HOTDUL;
  const layout = () => LAYOUTS[state.layout];
  const theme = () => THEMES[state.theme];
  const make = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

  const state = {
    theme: 'hotdul', layout: 'strip', shots: [], picks: [], frame: 'black', custom: '#7c6cf0',
    filter: 'none', items: [], sel: null, date: true, blob: null, url: null,
    qrLink: null, session: 0, retouch: true, tone: null, face: 'light',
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
  function shotSize() {
    const { cw, ch } = layout(), k = 1200 / Math.max(cw, ch);
    return [Math.round(cw * k), Math.round(ch * k)];
  }
  function capture() {
    const v = $('videoShoot'), [W, H] = shotSize(), c = make(W, H), x = c.getContext('2d');
    const scale = Math.max(W / v.videoWidth, H / v.videoHeight);
    const sw = W / scale, sh = H / scale;
    if ($('chkMirror').checked) { x.translate(W, 0); x.scale(-1, 1); }
    x.drawImage(v, (v.videoWidth - sw) / 2, (v.videoHeight - sh) / 2, sw, sh, 0, 0, W, H);
    return c;
  }
  async function shootAll() {
    const mine = ++state.session;
    state.shots = []; state.picks = []; state.tone = null;
    go('shoot');
    $('videoShoot').play().catch(() => {});
    for (let i = 0; i < layout().shots; i++) {
      $('shotTitle').textContent = `${i + 1} / ${layout().shots}`;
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

  /* ---------- 자동 보정 (원본은 그대로 두고, 보여줄 때만 보정본을 만든다) ---------- */
  // 얼굴 위치와 완성된 보정본을 원본 사진별로 기억한다
  const retouched = new WeakMap(), faces = new WeakMap();
  const pixels = (c) => c.getContext('2d').getImageData(0, 0, c.width, c.height);
  const needsWork = () => state.retouch || state.face !== 'off';
  const versionKey = (shot) => `${state.retouch ? 1 : 0}-${faces.has(shot) ? state.face : 'off'}`;
  const ready = (shot) => (state.face === 'off' || faces.has(shot))
    && (!needsWork() || versionKey(shot) === '0-off' || retouched.get(shot)?.[versionKey(shot)]);
  function tone() {
    return state.tone ||= window.HOTDUL_RETOUCH.analyze(state.shots.map((shot) => {
      const c = make(shot.width / 8, shot.height / 8);
      c.getContext('2d').drawImage(shot, 0, 0, c.width, c.height);
      return pixels(c);
    }));
  }
  // 순서: 원본 → 얼굴형 → 색·피부
  function source(shot) {
    const key = versionKey(shot);
    if (key === '0-off') return shot;
    let made = retouched.get(shot);
    if (!made) retouched.set(shot, (made = {}));
    if (made[key]) return made[key];
    const c = make(shot.width, shot.height), x = c.getContext('2d');
    x.drawImage(shot, 0, 0);
    let image = pixels(c);
    if (!key.endsWith('off')) image = window.HOTDUL_FACE.warp(image, faces.get(shot), state.face);
    const R = window.HOTDUL_RETOUCH;
    if (state.retouch) R.apply(image, tone(), R.strength);
    x.putImageData(image, 0, 0);
    return (made[key] = c);
  }
  // 얼굴 위치를 찾는다. 도구를 못 불러오면 얼굴형 없이 계속하고 알려준다.
  async function findFaces(shot, note) {
    if (state.face === 'off' || faces.has(shot)) return true;
    try {
      faces.set(shot, await window.HOTDUL_FACE.detect(shot));
      return true;
    } catch (e) {
      console.warn(e);
      note.textContent = '얼굴형 보정을 불러오지 못했어요. 인터넷을 확인한 뒤 다시 골라주세요.';
      return false;
    }
  }
  // 고른 사진을 한 장씩 미리 보정한다. 사이사이 화면이 멈추지 않게 쉰다.
  async function prepare(shots, note) {
    let failed = false;
    for (const [i, shot] of shots.entries()) {
      if (!needsWork()) break;
      if (ready(shot)) continue;
      note.textContent = `보정 중… ${i + 1}/${shots.length}`;
      await wait(30);
      if (!failed) failed = !(await findFaces(shot, note));
      source(shot);
    }
    if (!failed) note.textContent = '';
  }
  async function applyOptions() {
    if ($('s-pick').classList.contains('on')) await paintThumbs();
    if ($('s-edit').classList.contains('on')) {
      $('s-edit').style.pointerEvents = 'none';
      await prepare(state.picks.map((i) => state.shots[i]), $('editMsg'));
      $('s-edit').style.pointerEvents = '';
      redraw();
    }
  }
  function setRetouch(on) {
    state.retouch = on;
    document.querySelectorAll('.chkRetouch').forEach((c) => (c.checked = on));
    return applyOptions();
  }
  function setFace(level) {
    state.face = level;
    document.querySelectorAll('[data-face]').forEach((b) => b.classList.toggle('on', b.dataset.face === level));
    if (level !== 'off') window.HOTDUL_FACE.load().catch(() => {});
    return applyOptions();
  }
  document.querySelectorAll('.faces').forEach((box) => {
    box.append('얼굴형', ...Object.entries(window.HOTDUL_FACE.LEVELS).map(([key, level]) => {
      const b = document.createElement('button');
      b.className = 'chip' + (key === state.face ? ' on' : '');
      b.dataset.face = key;
      b.textContent = level.name;
      b.onclick = () => setFace(key);
      return b;
    }));
  });
  document.querySelectorAll('.chkRetouch').forEach((c) => (c.onchange = () => setRetouch(c.checked)));

  /* ---------- 고르기 ---------- */
  function showPick() {
    $('thumbs').replaceChildren(...state.shots.map((shot, i) => {
      const b = document.createElement('button');
      b.className = 'thumb';
      b.append(make(shot.width / 3, shot.height / 3));
      b.onclick = () => {
        const at = state.picks.indexOf(i);
        if (at >= 0) state.picks.splice(at, 1);
        else if (state.picks.length < layout().pick) state.picks.push(i);
        markPicks();
      };
      return b;
    }));
    markPicks();
    $('pickNum').textContent = layout().pick;
    go('pick');
    paintThumbs();
  }
  // 먼저 원본을 보여주고, 보정이 켜져 있으면 한 장씩 바꿔 그린다
  let painting = 0;
  async function paintThumbs() {
    const mine = ++painting, shots = state.shots;
    const paint = (i, shot) => {
      const c = $('thumbs').children[i].firstChild;
      c.getContext('2d').drawImage(shot, 0, 0, c.width, c.height);
    };
    shots.forEach((shot, i) => paint(i, shot));
    $('pickMsg').textContent = '';
    if (!needsWork()) return;
    let failed = false;
    for (const [i, shot] of shots.entries()) {
      if (!ready(shot)) {
        if (!failed) $('pickMsg').textContent = `보정 중… ${i + 1}/${shots.length}`;
        await wait(30);
        if (!failed) failed = !(await findFaces(shot, $('pickMsg')));
      }
      if (mine !== painting || shots !== state.shots) return;
      paint(i, source(shot));
    }
    if (!failed) $('pickMsg').textContent = '';
  }
  function markPicks() {
    [...$('thumbs').children].forEach((b, i) => {
      const at = state.picks.indexOf(i);
      b.classList.toggle('on', at >= 0);
      b.dataset.n = at + 1;
    });
    $('pickCount').textContent = `${state.picks.length}/${layout().pick}`;
    $('btnPicked').disabled = state.picks.length !== layout().pick;
  }

  /* ---------- 필터 (픽셀 계산: 저장 이미지에도 그대로 적용) ---------- */
  const FILTERS = {
    none: ['필터 없음', null],
    mono: ['흑백', (r, g, b) => { const y = (0.299 * r + 0.587 * g + 0.114 * b - 128) * 1.12 + 132; return [y, y, y]; }],
    warm: ['따뜻', (r, g, b) => [r * 1.08 + 8, g * 1.02 + 2, b * 0.9]],
    soft: ['뽀샤시', (r, g, b) => [r + (255 - r) * 0.14 + 4, g + (255 - g) * 0.14, b + (255 - b) * 0.15]],
    film: ['필름', (r, g, b) => [r * 0.9 + 28, g * 0.9 + 20, b * 0.78 + 30]],
    snow: ['쿨톤', (r, g, b) => [r * 0.94, g + 4, b * 1.08 + 10]],
  };
  const cache = new Map();
  function filtered(shot) {
    const fn = FILTERS[state.filter][1];
    if (!fn) return shot;
    let byShot = cache.get(shot);
    if (!byShot) cache.set(shot, (byShot = {}));
    if (byShot[state.filter]) return byShot[state.filter];
    const W = shot.width, H = shot.height, c = make(W, H), x = c.getContext('2d');
    x.drawImage(shot, 0, 0);
    if (state.filter === 'soft') {
      const small = make(W / 8, H / 8);
      small.getContext('2d').drawImage(shot, 0, 0, small.width, small.height);
      x.globalAlpha = 0.3;
      x.drawImage(small, 0, 0, W, H);
      x.globalAlpha = 1;
    }
    const img = x.getImageData(0, 0, W, H), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const [r, g, b] = fn(d[i], d[i + 1], d[i + 2]);
      d[i] = r; d[i + 1] = g; d[i + 2] = b;
    }
    x.putImageData(img, 0, 0);
    return (byShot[state.filter] = c);
  }

  /* ---------- 프레임 ---------- */
  function frameStyle() {
    if (state.frame !== 'custom') return theme().frames.find((f) => f.id === state.frame) || theme().frames[0];
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(state.custom.slice(i, i + 2), 16));
    return { bg: state.custom, ink: r * 0.299 + g * 0.587 + b * 0.114 > 150 ? '#222222' : '#ffffff' };
  }
  // 한 장(half)의 크기와 칸 위치. 두 줄 레이아웃은 같은 half 를 옆으로 두 번 그린다.
  function geometry() {
    const L = layout(), f = frameStyle(), foot = 210;
    if (L.cells) {
      const [w, h] = L.size;
      return { w, h, half: w, cells: L.cells, foot: 0, head: 0, pad: 0 };
    }
    const pad = f.pad ?? 44, gap = f.gap ?? 24, head = f.head ?? 0;
    const bottom = L.pick === 1 ? 300 : foot;
    const half = pad * 2 + L.cols * L.cw + (L.cols - 1) * gap;
    const h = pad + head + L.rows * L.ch + (L.rows - 1) * gap + bottom;
    const cells = Array.from({ length: L.pick }, (_, i) => [pad + (i % L.cols) * (L.cw + gap), pad + head + Math.floor(i / L.cols) * (L.ch + gap), L.cw, L.ch]);
    return { w: half * (L.copies || 1), h, half, cells, foot: bottom, head, pad };
  }
  const pad2 = (n) => String(n).padStart(2, '0');
  function today() {
    const d = new Date();
    return `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())}`;
  }
  function fitText(x, text, cx, cy, size, maxWidth, weight, family) {
    x.font = `${weight} ${size}px ${family}`;
    const wide = x.measureText(text).width;
    if (wide > maxWidth) x.font = `${weight} ${Math.floor((size * maxWidth) / wide)}px ${family}`;
    x.fillText(text, cx, cy);
  }
  // 날짜는 네컷 매장처럼 모든 모양에서 프레임 맨 아래 가운데에 찍는다
  function drawDate(x, f, t, cx, h, maxWidth) {
    if (!state.date) return;
    const y = h - 36, text = today();
    x.font = `500 40px ${t.font}`;
    const wide = Math.min(x.measureText(text).width + 36, maxWidth);
    if (f.pattern && f.id !== 'film') { x.fillStyle = f.bg + 'e6'; x.beginPath(); x.roundRect(cx - wide / 2, y - 26, wide, 52, 26); x.fill(); }
    x.fillStyle = f.ink;
    fitText(x, text, cx, y, 40, maxWidth, 500, t.font);
  }
  // 칸 위치를 직접 정한 모양의 제목·날짜·옆 글씨
  function drawFreeText(x, L, f, t) {
    const [tx, ty, tw] = L.title, [dx, dy] = L.deco;
    const words = L.sideText ? t.title.split(' ') : [t.title];
    words.forEach((word, i) => {
      const y = ty + (i - (words.length - 1) / 2) * 110;
      // 무늬 위에서도 읽히게 바탕색 띠를 깐다
      x.font = `${t.weight} ${words.length > 1 ? 104 : 90}px ${t.font}`;
      const wide = Math.min(x.measureText(word).width + 50, tw);
      if (f.pattern && f.id !== 'film') { x.fillStyle = f.bg + 'e6'; x.fillRect(tx - wide / 2, y - 55, wide, 110); }
      x.fillStyle = f.ink;
      fitText(x, word, tx, y, words.length > 1 ? 104 : 90, tw, t.weight, t.font);
    });
    if (f.deco) {
      // 옆 글씨가 있는 모양(어긋난 4컷)은 빈 자리에 큰 장식 하나, 나머지는 양옆에 하나씩
      for (const dir of L.sideText ? [0] : [-1, 1]) {
        const k = dir ? 0.8 : 2.2;
        x.save(); x.translate(dx + dir * 230, dy); x.scale(k, k); STICKERS[f.deco](x); x.restore();
      }
    }
    drawDate(x, f, t, L.size[0] / 2, L.size[1], tw);
    if (!L.sideText) return;
    L.cells.slice(0, state.picks.length).forEach(([cx, cy, cw, ch], i) => {
      x.save(); x.translate(cx + cw + 34, cy); x.rotate(Math.PI / 2);
      x.textAlign = 'left'; x.fillStyle = f.ink; x.font = `${t.weight} 26px ${t.font}`;
      x.fillText(`${t.title}  ·  0${i + 1} ▶`, 4, 0);
      x.textAlign = 'right'; x.fillText('ONE TWO CHEESE', ch - 4, 0);
      x.restore();
    });
  }
  function drawSheet(x, g) {
    const L = layout(), f = frameStyle(), t = theme(), { half, h, cells, foot, head, pad } = g;
    x.save();
    x.beginPath(); x.rect(0, 0, half, h); x.clip();
    x.fillStyle = f.bg; x.fillRect(0, 0, half, h);
    f.pattern?.(x, half, h);
    state.picks.forEach((shotIndex, i) => {
      const [cx, cy, cw, ch] = cells[i], radius = L.polaroid ? 0 : f.radius || 0;
      if (L.polaroid) {
        // 흰 폴라로이드 테두리 (아래쪽을 넓게)
        const b = L.polaroid;
        x.save(); x.shadowColor = '#0005'; x.shadowBlur = 18; x.shadowOffsetY = 6;
        x.fillStyle = '#fff'; x.fillRect(cx - b, cy - b, cw + b * 2, ch + b + (cw > 600 ? 150 : 70));
        x.restore();
      }
      const shot = filtered(source(state.shots[shotIndex]));
      const k = Math.max(cw / shot.width, ch / shot.height), sw = cw / k, sh = ch / k;
      x.save();
      x.beginPath(); x.roundRect(cx, cy, cw, ch, radius); x.clip();
      x.drawImage(shot, (shot.width - sw) / 2, (shot.height - sh) / 2, sw, sh, cx, cy, cw, ch);
      x.restore();
      if (f.outline && !L.polaroid) { x.strokeStyle = f.outline; x.lineWidth = 8; x.beginPath(); x.roundRect(cx, cy, cw, ch, radius); x.stroke(); }
      if (f.number) {
        dot(x, f.ink, cx + 64, cy + 64, 42);
        x.fillStyle = f.bg; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.font = '900 52px "Noto Sans KR", sans-serif'; x.fillText(i + 1, cx + 64, cy + 67);
      }
    });
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = f.ink;
    if (L.cells) {
      drawFreeText(x, L, f, t);
      x.restore();
      return;
    }
    const mid = h - foot / 2, width = half - pad * 2 - (f.deco ? 220 : 0);
    if (head) {
      // 매거진: 제목은 위, 아래에는 날짜와 한 줄 문구
      fitText(x, t.title, half / 2, pad + head / 2 - 8, 130, half - pad * 2, t.weight, t.font);
      fitText(x, t.sub, half / 2, mid - (state.date ? 16 : 0), 52, width, 500, t.font);
    } else {
      // 흰 바탕 뒤에 무늬가 있어도 글자가 읽히도록 띠를 깐다
      if (f.pattern && f.id !== 'film') { x.fillStyle = f.bg + 'e6'; x.beginPath(); x.roundRect(half / 2 - width / 2, mid - 82, width, state.date ? 132 : 164, 40); x.fill(); x.fillStyle = f.ink; }
      fitText(x, t.title, half / 2, mid - (state.date ? 16 : 0), 80, width - 30, t.weight, t.font);
    }
    if (f.deco) {
      for (const [sx, dir] of [[pad + 70, 1], [half - pad - 70, -1]]) {
        x.save(); x.translate(sx, mid); x.scale(dir * 1.3, 1.3); STICKERS[f.deco](x); x.restore();
      }
    }
    drawDate(x, f, t, half / 2, h, width);
    x.restore();
  }
  function drawResult(showSelection) {
    const c = $('result'), g = geometry(), { w, h, half } = g;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const x = c.getContext('2d');
    // 스티커·글씨 좌표는 한 장 기준. 두 줄이면 양쪽에 똑같이 그린다.
    for (let n = 0; n < (layout().copies || 1); n++) {
      x.save(); x.translate(n * half, 0); drawSheet(x, g); drawItems(x, showSelection); x.restore();
    }
    if (layout().copies > 1) {
      x.save(); x.setLineDash([14, 14]); x.lineWidth = 3; x.strokeStyle = '#8888';
      x.beginPath(); x.moveTo(half, 0); x.lineTo(half, h); x.stroke(); x.restore();
    }
  }
  function drawItems(x, showSelection) {
    x.textAlign = 'center'; x.textBaseline = 'middle';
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
        x.setLineDash([16, 10]); x.lineWidth = 5; x.strokeStyle = '#ff9500';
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
    const { half, h } = geometry();
    const offset = (state.items.length % 5) * 40;
    const it = { x: half / 2 + offset, y: h * 0.3 + offset, rot: 0, ...props };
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
    chips($('frames'), [...theme().frames.map((f) => [f.id, f.name]), ['custom', '내 색']], (k) => k === state.frame, (k) => { state.frame = k; redraw(); });
    chips($('filters'), Object.entries(FILTERS).map(([k, v]) => [k, v[0]]), (k) => k === state.filter, (k) => { state.filter = k; redraw(); });
    chips($('stickers'), theme().stickers.map((k) => {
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
    const text = $('txt').value.trim() || theme().text;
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
  // 두 줄에서 오른쪽 장을 눌러도 같은 스티커가 잡히게 한 장 좌표로 바꾼다
  const sheetPoint = (e) => {
    const [px, py] = point(e), { half } = geometry();
    const side = px > half ? half : 0;
    return [px - side, py, side];
  };
  $('result').onpointerdown = (e) => {
    const [px, py, side] = sheetPoint(e);
    const hit = [...state.items].reverse().find((it) => {
      const a = (-it.rot * Math.PI) / 180, dx = px - it.x, dy = py - it.y;
      return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) <= Math.max(it.w, 90) / 2
        && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) <= Math.max(it.h, 90) / 2;
    });
    select(hit || null);
    if (hit) {
      drag = { it: hit, side, dx: hit.x - px, dy: hit.y - py };
      $('result').setPointerCapture(e.pointerId);
    }
  };
  $('result').onpointermove = (e) => {
    if (!drag) return;
    const [px, py] = point(e), c = $('result');
    drag.it.x = Math.min(geometry().half, Math.max(0, px - drag.side + drag.dx));
    drag.it.y = Math.min(c.height, Math.max(0, py + drag.dy));
    redraw();
  };
  $('result').onpointerup = $('result').onpointercancel = () => { drag = null; };

  function loadFonts() {
    const t = theme(), text = t.title + t.sub + t.text + '0123456789.';
    return Promise.all([
      document.fonts.load(`${t.weight} 80px ${t.font}`, text),
      document.fonts.load(`500 40px ${t.font}`, text),
      document.fonts.load('900 52px "Noto Sans KR"', '12'),
      document.fonts.load('700 80px Gaegu', t.text),
    ]).catch(() => {});
  }
  async function openEditor() {
    $('s-pick').style.pointerEvents = 'none'; // 보정하는 동안 다시 누르지 않게
    painting++;
    buildTools();
    await prepare(state.picks.map((i) => state.shots[i]), $('pickMsg'));
    await Promise.race([
      loadFonts(),
      wait(2500),
    ]);
    go('edit');
    $('s-pick').style.pointerEvents = '';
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
    if (state.face !== 'off') window.HOTDUL_FACE.load().catch(() => {});
  };
  document.querySelector('[data-go="start"]').onclick = () => { stopCamera(); go('start'); };
  /* ---------- 테마 · 모양 고르기 ---------- */
  function setLayout(id) {
    state.layout = id;
    const L = layout();
    document.documentElement.style.setProperty('--ar', L.cw / L.ch);
    $('btnShoot').textContent = `${L.shots}장 찍기`;
  }
  function setTheme(id) {
    state.theme = id;
    const t = theme(), root = document.documentElement;
    state.frame = t.frames[0].id;
    for (const [k, v] of Object.entries(t.ui)) root.style.setProperty('--' + k, v);
    root.style.setProperty('--logo-font', t.font);
    root.style.setProperty('--ui-font', t.uiFont || 'Jua, sans-serif');
    document.querySelector('meta[name="theme-color"]').content = t.ui.bg;
    $('logo').textContent = t.title;
    $('sub').textContent = t.sub;
    $('doneTitle').textContent = t.done;
    $('txt').placeholder = t.text;
  }
  const icon = (L) => {
    const span = document.createElement('span');
    span.className = 'ico';
    if (L.cells) {
      const k = 58 / L.size[1], sheet = document.createElement('span');
      sheet.className = 'free';
      sheet.style.width = `${L.size[0] * k}px`; sheet.style.height = `${L.size[1] * k}px`;
      for (const [x, y, w, h] of L.cells) {
        const cell = document.createElement('i');
        Object.assign(cell.style, { left: `${x * k}px`, top: `${y * k}px`, width: `${w * k}px`, height: `${h * k}px` });
        sheet.append(cell);
      }
      span.append(sheet);
      return span;
    }
    for (let n = 0; n < (L.copies || 1); n++) {
      const sheet = document.createElement('span');
      sheet.style.gridTemplateColumns = `repeat(${L.cols}, auto)`;
      for (let i = 0; i < L.pick; i++) {
        const cell = document.createElement('i');
        const k = (L.copies ? 14 : L.pick === 1 ? 36 : 22) / Math.max(L.cw, L.ch);
        cell.style.width = `${L.cw * k}px`; cell.style.height = `${L.ch * k}px`;
        sheet.append(cell);
      }
      span.append(sheet);
    }
    return span;
  };
  $('layouts').replaceChildren(...Object.entries(LAYOUTS).map(([id, L]) => {
    const b = document.createElement('button');
    b.className = 'layout' + (id === state.layout ? ' on' : '');
    b.dataset.layout = id;
    b.append(icon(L), L.label);
    b.onclick = () => {
      setLayout(id);
      document.querySelectorAll('.layout').forEach((o) => o.classList.toggle('on', o === b));
    };
    return b;
  }));
  chips($('themes'), Object.entries(THEMES).map(([k, v]) => [k, v.name]), (k) => k === state.theme, (k) => setTheme(k));
  setTheme(state.theme);
  setLayout(state.layout);
  window.HOTDUL_FACE.load().catch(() => {}); // 처음 한 번 내려받는 데 시간이 걸려서 미리 시작
  $('btnShoot').onclick = shootAll;
  $('btnCancel').onclick = () => { state.session++; $('count').textContent = ''; go('setup'); };
  $('btnRetake').onclick = () => {
    if (!window.confirm(`찍은 사진 ${layout().shots}장이 모두 지워져요. 다시 찍을까요?`)) return;
    cache.clear(); state.items = []; go('setup'); startCamera($('selCamera').value);
  };
  $('btnPicked').onclick = openEditor;
  $('btnBackPick').onclick = () => { go('pick'); paintThumbs(); };
  $('btnDone').onclick = finish;
  $('btnBackEdit').onclick = () => { go('edit'); redraw(); };
  $('btnHome').onclick = () => {
    if (!window.confirm('사진이 모두 지워져요. 저장했나요? 처음으로 갈까요?')) return;
    cache.clear();
    Object.assign(state, { shots: [], picks: [], items: [], sel: null, blob: null, qrLink: null, filter: 'none', frame: theme().frames[0].id, tone: null });
    go('start');
    setRetouch(true);
    setFace('light');
  };

  /* ---------- 떨어지는 장식 (테마마다 다름) ---------- */
  const fx = $('fx'), sx = fx.getContext('2d');
  const bits = Array.from({ length: 50 }, () => ({ x: Math.random(), y: Math.random(), r: 2 + Math.random() * 4, v: 0.0004 + Math.random() * 0.001 }));
  (function fall(t) {
    if (fx.width !== innerWidth || fx.height !== innerHeight) { fx.width = innerWidth; fx.height = innerHeight; }
    sx.clearRect(0, 0, fx.width, fx.height);
    const p = theme().particle;
    if (p) {
      for (const f of bits) {
        f.y = (f.y + f.v * p.dir + 1) % 1;
        const px = f.x * fx.width + Math.sin((t || 0) / 900 + f.r * 9) * 8, py = f.y * fx.height;
        if (p.kind === 'petal') oval(sx, p.color, px, py, f.r * 1.8, f.r, (t || 0) / 700 + f.r);
        else if (p.kind === 'ring') { sx.strokeStyle = p.color; sx.lineWidth = 2; sx.beginPath(); sx.arc(px, py, f.r * 1.8, 0, Math.PI * 2); sx.stroke(); }
        else dot(sx, p.color, px, py, f.r * 0.7);
      }
    }
    requestAnimationFrame(fall);
  })();
})();
