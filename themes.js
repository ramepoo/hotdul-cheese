// 레이아웃 · 그림 도구 · 스티커 · 테마(프레임) 데이터
(() => {
  'use strict';

  /* ---------- 레이아웃: cw×ch = 한 칸 크기, pick = 고를 장수, shots = 찍을 장수 ---------- */
  const LAYOUTS = {
    strip: { label: '세로 4컷', cols: 1, rows: 4, cw: 800, ch: 600, pick: 4, shots: 8 },
    grid: { label: '2x2', cols: 2, rows: 2, cw: 600, ch: 800, pick: 4, shots: 8 },
    six: { label: '6컷', cols: 2, rows: 3, cw: 800, ch: 600, pick: 6, shots: 10 },
    three: { label: '세로 3컷', cols: 1, rows: 3, cw: 800, ch: 800, pick: 3, shots: 7 },
    wide: { label: '2x2 가로', cols: 2, rows: 2, cw: 800, ch: 600, pick: 4, shots: 8 },
    twin: { label: '두 줄(2장)', cols: 1, rows: 4, cw: 600, ch: 450, pick: 4, shots: 8, copies: 2 },
    polaroid: { label: '폴라로이드', cols: 1, rows: 1, cw: 900, ch: 1080, pick: 1, shots: 4 },
    // 아래는 칸 위치를 직접 정한 모양. size = 전체 크기, cells = [x, y, 너비, 높이], title = [가운데 x, y, 최대 너비], deco = 장식 가운데 [x, y]
    zigzag: {
      label: '어긋난 4컷', cw: 600, ch: 720, pick: 4, shots: 8, size: [1450, 1960],
      cells: [[760, 90, 600, 720], [90, 390, 600, 720], [760, 850, 600, 720], [90, 1150, 600, 720]],
      title: [390, 230, 580], deco: [1060, 1720], sideText: true,
    },
    wide3: {
      label: '와이드 3컷', cw: 1600, ch: 750, pick: 3, shots: 7, size: [1780, 2702],
      cells: [[90, 220, 1600, 750], [90, 996, 1600, 750], [90, 1772, 1600, 750]],
      title: [890, 115, 1300], deco: [890, 2596],
    },
    collage: {
      label: '큰 1 + 작은 5', cw: 840, ch: 1000, pick: 6, shots: 10, size: [1636, 2174], polaroid: 24,
      cells: [[104, 104, 924, 1050], [1112, 104, 420, 500], [1112, 734, 420, 500],
        [104, 1364, 420, 500], [608, 1364, 420, 500], [1112, 1364, 420, 500]],
      title: [818, 2020, 1100], deco: [818, 2100],
    },
  };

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
  function oval(x, color, cx, cy, rx, ry, rot = 0) {
    x.fillStyle = color; x.beginPath(); x.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2); x.fill();
  }
  function flower(x, petal, center, r = 22) {
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      oval(x, petal, Math.cos(a) * r, Math.sin(a) * r, r, r * 0.72, a);
    }
    dot(x, center, 0, 0, r * 0.55);
  }
  function flake(x, color, r) {
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3, c = Math.cos(a), s = Math.sin(a);
      line(x, color, r * 0.13, [[0, 0], [c * r, s * r]]);
      for (const t of [-0.6, 0.6]) {
        line(x, color, r * 0.09, [[c * r * 0.6, s * r * 0.6],
          [c * r * 0.6 + Math.cos(a + t) * r * 0.3, s * r * 0.6 + Math.sin(a + t) * r * 0.3]]);
      }
    }
  }
  function badge(x, label, bg, fg) {
    dot(x, bg, 0, 0, 44);
    x.fillStyle = fg; x.font = '900 58px "Noto Sans KR", sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(label, 0, 3);
  }

  /* ---------- 스티커 (모두 직접 그림, 좌표 -50 ~ 50) ---------- */
  const STICKERS = {
    cheese: (x) => {
      poly(x, '#ffc933', [[-44, 4], [30, -34], [44, -6], [44, 30], [-44, 30]]);
      poly(x, '#ffe27a', [[-44, 4], [30, -34], [44, -6]]);
      dot(x, '#f0a800', -18, 16, 8); dot(x, '#f0a800', 14, 8, 6); dot(x, '#f0a800', 26, 22, 4);
    },
    one: (x) => badge(x, '1', '#111', '#fff'),
    two: (x) => badge(x, '2', '#ff4b2b', '#fff6e6'),
    crown: (x) => {
      poly(x, '#ffc933', [[-40, 26], [-44, -28], [-20, -6], [0, -38], [20, -6], [44, -28], [40, 26]]);
      dot(x, '#ff4b2b', 0, 10, 7); dot(x, '#4a90e2', -22, 12, 5); dot(x, '#4a90e2', 22, 12, 5);
    },
    ribbon: (x) => {
      poly(x, '#111', [[0, 0], [-42, -26], [-42, 26]]); poly(x, '#111', [[0, 0], [42, -26], [42, 26]]);
      poly(x, '#111', [[-4, 4], [-24, 42], [-8, 38]]); poly(x, '#111', [[4, 4], [24, 42], [8, 38]]);
      dot(x, '#333', 0, 0, 11);
    },
    heart: (x) => {
      x.fillStyle = '#ff5c8a'; x.beginPath(); x.moveTo(0, 38);
      x.bezierCurveTo(-70, -8, -30, -56, 0, -20); x.bezierCurveTo(30, -56, 70, -8, 0, 38); x.fill();
    },
    star: (x, s = 1, y = 0) => {
      const pts = [];
      for (let i = 0; i < 10; i++) {
        const r = (i % 2 ? 20 : 46) * s, a = -Math.PI / 2 + (i * Math.PI) / 5;
        pts.push([Math.cos(a) * r, y + Math.sin(a) * r]);
      }
      poly(x, '#ffd54f', pts);
    },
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
    snow: (x) => flake(x, '#e3f4ff', 44),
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
    blossom: (x) => flower(x, '#ffb7cf', '#ff6f9c'),
    canola: (x) => flower(x, '#ffd928', '#e69500'),
    sprout: (x) => {
      line(x, '#4c9a2a', 8, [[0, 40], [0, 0]]);
      oval(x, '#7cc84a', -20, -10, 24, 13, 0.5); oval(x, '#5fb336', 20, -20, 24, 13, -0.6);
    },
    butterfly: (x) => {
      for (const d of [-1, 1]) { oval(x, '#8ecbff', d * 22, -12, 22, 18, d * 0.5); oval(x, '#c6a5ff', d * 17, 18, 15, 13, -d * 0.5); }
      line(x, '#3b2f4a', 7, [[0, -20], [0, 28]]);
    },
    watermelon: (x) => {
      x.fillStyle = '#2e9e4f'; x.beginPath(); x.arc(0, -14, 50, 0, Math.PI); x.fill();
      x.fillStyle = '#fff3d6'; x.beginPath(); x.arc(0, -14, 43, 0, Math.PI); x.fill();
      x.fillStyle = '#ff4d5e'; x.beginPath(); x.arc(0, -14, 37, 0, Math.PI); x.fill();
      for (const [a, b] of [[-18, -2], [0, 8], [18, -2]]) oval(x, '#2b1a1a', a, b, 3, 5);
    },
    sun: (x) => {
      for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; line(x, '#ffb300', 8, [[Math.cos(a) * 34, Math.sin(a) * 34], [Math.cos(a) * 46, Math.sin(a) * 46]]); }
      dot(x, '#ffd12e', 0, 0, 26);
    },
    wave: (x) => {
      for (const [y, c] of [[-16, '#7fd0f5'], [2, '#39aee6'], [20, '#1b7fc4']]) {
        x.strokeStyle = c; x.lineWidth = 11; x.lineCap = 'round'; x.beginPath(); x.moveTo(-44, y);
        for (let a = -44; a < 44; a += 44) x.bezierCurveTo(a + 14, y - 18, a + 30, y + 18, a + 44, y);
        x.stroke();
      }
    },
    shell: (x) => {
      x.fillStyle = '#ffc8b0'; x.beginPath(); x.moveTo(0, 36); x.arc(0, 0, 42, Math.PI * 0.9, Math.PI * 2.1); x.closePath(); x.fill();
      for (let a = -30; a <= 30; a += 15) line(x, '#e8907a', 4, [[0, 34], [a, -30]]);
    },
    maple: (x) => {
      poly(x, '#e2562a', [[0, -46], [10, -22], [26, -30], [22, -6], [46, -8], [32, 8], [40, 20], [10, 18], [0, 26],
        [-10, 18], [-40, 20], [-32, 8], [-46, -8], [-22, -6], [-26, -30], [-10, -22]]);
      line(x, '#9c3413', 6, [[0, -10], [0, 46]]);
    },
    ginkgo: (x) => {
      x.fillStyle = '#f5c518'; x.beginPath(); x.moveTo(0, 16); x.arc(0, 16, 54, Math.PI * 1.18, Math.PI * 1.46); x.lineTo(0, -16);
      x.arc(0, 16, 54, Math.PI * 1.54, Math.PI * 1.82); x.closePath(); x.fill();
      line(x, '#b58a00', 6, [[0, 14], [6, 44]]);
    },
    acorn: (x) => {
      oval(x, '#c98a45', 0, 10, 27, 33); oval(x, '#7a4b22', 0, -16, 33, 17);
      line(x, '#7a4b22', 8, [[0, -30], [6, -44]]);
    },
    snowman: (x) => {
      dot(x, '#7ba6d6', 0, 20, 31); dot(x, '#7ba6d6', 0, -18, 23);
      dot(x, '#fff', 0, 20, 28); dot(x, '#fff', 0, -18, 20);
      dot(x, '#222', -7, -23, 3); dot(x, '#222', 7, -23, 3);
      poly(x, '#ff8a1f', [[0, -18], [20, -13], [0, -11]]);
      line(x, '#d32f2f', 9, [[-17, -3], [17, -3], [22, 16]]);
    },
    tangerine: (x) => {
      dot(x, '#ff9a1f', 0, 8, 37); dot(x, '#ffffff66', -13, -4, 8);
      oval(x, '#3e9b3a', 15, -32, 18, 9, -0.5); line(x, '#5a3b1b', 7, [[0, -28], [0, -40]]);
    },
    dolharubang: (x) => {
      x.fillStyle = '#6f7275'; x.beginPath(); x.roundRect(-28, -18, 56, 66, 20); x.fill();
      oval(x, '#54575a', 0, -24, 36, 11); x.beginPath(); x.ellipse(0, -28, 24, 20, 0, Math.PI, 0); x.fill();
      for (const d of [-1, 1]) { dot(x, '#e8e8e8', d * 12, -6, 8); dot(x, '#333', d * 12, -6, 4); }
      oval(x, '#54575a', 0, 8, 7, 11); line(x, '#43464a', 5, [[-12, 24], [12, 24]]); line(x, '#43464a', 6, [[-18, 36], [8, 34]]);
    },
  };

  /* ---------- 프레임 배경 무늬 ---------- */
  const PATTERNS = {
    check: (color, size = 80) => (x, w, h) => {
      x.fillStyle = color;
      for (let a = 0; a < w; a += size) x.fillRect(a, 0, size / 2, h);
      for (let b = 0; b < h; b += size) x.fillRect(0, b, w, size / 2);
    },
    dots: (color, step = 90, r = 10) => (x, w, h) => {
      for (let b = step / 4, row = 0; b < h; b += step / 2, row++) {
        for (let a = row % 2 ? step / 2 : 0; a < w; a += step) dot(x, color, a, b, r);
      }
    },
    // 여러 곳에 그림을 뿌림 (같은 결과가 나오도록 고정 계산)
    scatter: (draw, density = 30000) => (x, w, h) => {
      for (let i = 0; i < Math.round((w * h) / density); i++) {
        x.save();
        x.translate((i * 317.7) % w, (i * 193.3 + i * i * 7.1) % h);
        x.rotate(i % 7);
        draw(x, i);
        x.restore();
      }
    },
    waves: (color) => (x, w, h) => {
      x.strokeStyle = color; x.lineWidth = 6;
      for (let b = 20; b < h; b += 70) {
        x.beginPath(); x.moveTo(0, b);
        for (let a = 0; a < w; a += 80) x.quadraticCurveTo(a + 20, b - 16, a + 40, b), x.quadraticCurveTo(a + 60, b + 16, a + 80, b);
        x.stroke();
      }
    },
    zigzag: (color) => (x, w, h) => {
      for (let b = 0; b < h; b += 90) {
        const pts = [];
        for (let a = 0; a <= w + 30; a += 30) pts.push([a, b + ((a / 30) % 2 ? 20 : 0)]);
        line(x, color, 8, pts);
      }
    },
    film: (color) => (x, w, h) => {
      x.fillStyle = color;
      for (let b = 14; b < h; b += 64) for (const a of [22, w - 56]) { x.beginPath(); x.roundRect(a, b, 34, 40, 7); x.fill(); }
    },
  };
  const small = (color, r) => (x) => dot(x, color, 0, 0, r);
  const mini = (key, s) => (x) => { x.scale(s, s); STICKERS[key](x); };

  /* ---------- 테마 ----------
     프레임: bg 바탕색, ink 글자색, pattern 무늬, pad 바깥 여백, gap 칸 간격, radius 칸 둥글기,
     outline 칸 테두리, head 윗부분 제목 높이, number 칸마다 번호, deco 아래 양옆 그림 */
  const F = (id, name, bg, ink, extra = {}) => ({ id, name, bg, ink, ...extra });
  const THEMES = {
    hotdul: {
      name: '핫둘치즈', title: 'HOTDUL CHEESE', sub: '하나, 둘, 치즈!', done: '치즈! 잘 나왔어요', text: '하나 둘 치즈!',
      font: '"Noto Sans KR", sans-serif', weight: 900, uiFont: '"Noto Sans KR", sans-serif',
      ui: { bg: '#f3eee3', fg: '#141414', btn: '#141414', btnFg: '#ffffff', hi: '#ffd23f', panel: '#0000000d', logoShadow: 'transparent' },
      particle: null,
      stickers: ['cheese', 'one', 'two', 'heart', 'star', 'crown', 'ribbon'],
      frames: [
        F('black', '블랙', '#111111', '#ffffff'),
        F('white', '화이트', '#ffffff', '#111111', { pad: 56, gap: 28 }),
        F('cream', '크림', '#f1e9d8', '#1a1a1a', { outline: '#1a1a1a' }),
        F('film', '필름', '#161616', '#f3eee3', { pad: 82, pattern: PATTERNS.film('#f3eee3') }),
        F('magazine', '매거진', '#fbfaf7', '#111111', { head: 170, pad: 34, gap: 14 }),
        F('cheese', '치즈 체크', '#ffd23f', '#3a2a00', { pattern: PATTERNS.check('#ffffff55'), radius: 36, deco: 'cheese' }),
        F('onetwo', '하나·둘', '#ff4b2b', '#fff6e6', { number: true, radius: 18, pattern: PATTERNS.dots('#ffffff1f', 120, 16) }),
      ],
    },
    xmas: {
      name: '크리스마스', title: '핫둘치즈', sub: '🎄 메리 크리스마스 🎄', done: '메리 크리스마스! 🎅', text: '메리 크리스마스!',
      font: 'Jua, sans-serif', weight: 400,
      ui: { bg: '#123527', fg: '#fff8ec', btn: '#c8262f', btnFg: '#ffffff', hi: '#ffd66b', panel: '#ffffff1c', logoShadow: '#b3202a' },
      particle: { kind: 'dot', color: '#ffffffaa', dir: 1 },
      stickers: ['hat', 'tree', 'star', 'snow', 'cane', 'bell', 'holly', 'antler', 'nose'],
      frames: [
        F('green', '초록', '#1f4d3a', '#fff3d6', { deco: 'holly' }),
        F('red', '빨강', '#b3202a', '#fff3d6', { deco: 'bell' }),
        F('night', '눈 내리는 밤', '#14213d', '#eaf6ff', { pattern: PATTERNS.scatter(small('#ffffffcc', 4), 9000), deco: 'tree' }),
        F('xcheck', '체크', '#a81f2a', '#fff3d6', { pattern: PATTERNS.check('#0f3d2a66'), deco: 'holly' }),
        F('xcream', '크림', '#fbf1dc', '#9b1c24', { radius: 30, outline: '#9b1c24', deco: 'cane' }),
      ],
    },
    spring: {
      name: '봄', title: '핫둘치즈', sub: '🌸 봄날의 네컷', done: '봄처럼 예뻐요 🌸', text: '우리의 봄날',
      font: 'Jua, sans-serif', weight: 400,
      ui: { bg: '#ffe4ec', fg: '#6b2540', btn: '#e2568a', btnFg: '#ffffff', hi: '#ffd1e0', panel: '#ffffff80', logoShadow: '#ffffff' },
      particle: { kind: 'petal', color: '#ff9dbd', dir: 1 },
      stickers: ['blossom', 'canola', 'sprout', 'butterfly', 'heart', 'star', 'ribbon'],
      frames: [
        F('sakura', '벚꽃', '#ffd3e0', '#8a2850', { pattern: PATTERNS.scatter(mini('blossom', 0.45), 45000), radius: 28, deco: 'blossom' }),
        F('mint', '새싹', '#d9f2d0', '#2f5d22', { radius: 18, pattern: PATTERNS.dots('#ffffffaa'), deco: 'sprout' }),
        F('forsythia', '개나리', '#ffe768', '#6a4b00', { pattern: PATTERNS.check('#ffffff66'), deco: 'butterfly' }),
        F('spwhite', '꽃잎 화이트', '#fffafb', '#c2406e', { pad: 56, outline: '#f4a8c0', deco: 'blossom' }),
      ],
    },
    summer: {
      name: '여름', title: '핫둘치즈', sub: '🌊 여름 방학', done: '시원하게 나왔어요 🌊', text: '여름이었다',
      font: 'Jua, sans-serif', weight: 400,
      ui: { bg: '#d8f3ff', fg: '#0b4a6f', btn: '#0e86c9', btnFg: '#ffffff', hi: '#ffe566', panel: '#ffffff80', logoShadow: '#ffffff' },
      particle: { kind: 'ring', color: '#3fb4ee', dir: -1 },
      stickers: ['watermelon', 'sun', 'wave', 'shell', 'heart', 'star', 'crown'],
      frames: [
        F('sea', '바다', '#1892d4', '#ffffff', { pattern: PATTERNS.waves('#ffffff33'), deco: 'shell' }),
        F('melon', '수박', '#ff5d6c', '#ffffff', { pattern: PATTERNS.scatter((x) => oval(x, '#2b1a1a99', 0, 0, 7, 11), 26000), outline: '#2e9e4f', radius: 24, deco: 'watermelon' }),
        F('soda', '소다', '#eafaff', '#0e6fa8', { pattern: PATTERNS.scatter((x, i) => { x.strokeStyle = '#8fd6f5'; x.lineWidth = 4; x.beginPath(); x.arc(0, 0, 8 + (i % 5) * 4, 0, Math.PI * 2); x.stroke(); }, 16000), radius: 30, deco: 'sun' }),
        F('beach', '모래사장', '#ffe7ad', '#7a4b12', { pattern: PATTERNS.scatter(small('#d9a85299', 4), 6000), deco: 'sun' }),
      ],
    },
    autumn: {
      name: '가을', title: '핫둘치즈', sub: '🍁 가을 소풍', done: '분위기 있다 🍁', text: '가을 타는 중',
      font: 'Jua, sans-serif', weight: 400,
      ui: { bg: '#3b2416', fg: '#fdeccf', btn: '#c2571e', btnFg: '#ffffff', hi: '#f5c518', panel: '#ffffff1c', logoShadow: '#8a3b10' },
      particle: { kind: 'petal', color: '#e8772e', dir: 1 },
      stickers: ['maple', 'ginkgo', 'acorn', 'heart', 'star', 'crown'],
      frames: [
        F('maplef', '단풍', '#8f2f17', '#ffe9c7', { pattern: PATTERNS.scatter(mini('maple', 0.6), 60000), deco: 'maple' }),
        F('ginkgof', '은행잎', '#f7e3a1', '#5c4100', { pattern: PATTERNS.scatter(mini('ginkgo', 0.55), 60000), deco: 'ginkgo' }),
        F('trench', '트렌치 체크', '#c8a678', '#3b2416', { pattern: PATTERNS.check('#7a4b2240', 120), deco: 'acorn' }),
        F('cocoa', '코코아', '#4a2f20', '#f3dfc0', { outline: '#f3dfc0', radius: 14, deco: 'acorn' }),
      ],
    },
    winter: {
      name: '겨울', title: '핫둘치즈', sub: '❄️ 겨울 이야기', done: '포근하게 나왔어요 ⛄', text: '올겨울도 함께',
      font: 'Jua, sans-serif', weight: 400,
      ui: { bg: '#1b2b4a', fg: '#eef6ff', btn: '#4a7fd6', btnFg: '#ffffff', hi: '#bfe3ff', panel: '#ffffff1c', logoShadow: '#4a7fd6' },
      particle: { kind: 'dot', color: '#ffffffaa', dir: 1 },
      stickers: ['snowman', 'snow', 'tree', 'heart', 'star', 'ribbon'],
      frames: [
        F('ice', '얼음', '#dcefff', '#1d4f8f', { pattern: PATTERNS.scatter((x) => flake(x, '#ffffff', 22), 24000), radius: 26, deco: 'snowman' }),
        F('knit', '니트', '#9e2b35', '#fff1dc', { pattern: PATTERNS.zigzag('#ffffff40'), deco: 'snow' }),
        F('midnight', '겨울밤', '#0f1b36', '#eaf6ff', { pattern: PATTERNS.scatter(small('#ffffffbb', 3), 7000), deco: 'snow' }),
        F('snowwhite', '눈밭', '#ffffff', '#31558c', { pad: 56, outline: '#a9c8ee', deco: 'snowman' }),
      ],
    },
    jeju: {
      name: '제주도', title: '핫둘치즈', sub: '🍊 제주에서 혼저옵서예', done: '제주 바람처럼 좋아요 🍊', text: '제주 여행 중',
      font: 'Jua, sans-serif', weight: 400,
      ui: { bg: '#e2f4ef', fg: '#14483f', btn: '#f07a13', btnFg: '#ffffff', hi: '#ffe066', panel: '#ffffff90', logoShadow: '#ffffff' },
      particle: { kind: 'petal', color: '#f5c800', dir: 1 },
      stickers: ['tangerine', 'dolharubang', 'canola', 'wave', 'shell', 'sun', 'heart'],
      frames: [
        F('gyul', '감귤', '#ff9a1f', '#ffffff', { pattern: PATTERNS.dots('#ffffff3a', 100, 18), radius: 30, deco: 'tangerine' }),
        F('jsea', '에메랄드 바다', '#22b5b0', '#ffffff', { pattern: PATTERNS.waves('#ffffff33'), deco: 'dolharubang' }),
        F('yuchae', '유채꽃', '#c9e7ff', '#2f5d22', { pattern: PATTERNS.scatter(mini('canola', 0.45), 40000), deco: 'canola' }),
        F('basalt', '현무암', '#3f4245', '#f4f1e8', { pattern: PATTERNS.scatter((x, i) => dot(x, '#00000055', 0, 0, 4 + (i % 4) * 3), 8000), deco: 'dolharubang' }),
      ],
    },
  };

  window.HOTDUL = { LAYOUTS, STICKERS, THEMES, dot, oval, line, poly };
})();
