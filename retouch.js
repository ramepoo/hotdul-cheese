// 자동 보정: 색(밝기·대비·화이트밸런스·채도) + 피부결 정리. 픽셀 배열만 다룬다.
// iPad Safari 는 canvas 의 filter 를 믿을 수 없어 흐림도 직접 계산한다.
(() => {
  'use strict';
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const luma = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

  // 그날 찍은 모든 사진을 함께 보고 색 보정값 하나를 정한다 (컷마다 색이 달라지지 않게)
  function analyze(images) {
    const hist = new Float64Array(256), mid = new Float64Array(256);
    let sr = 0, sg = 0, sb = 0, grays = 0, outer = 0;
    for (const { data: d, width: w, height: h } of images) {
      for (let y = 0; y < h; y += 2) {
        const center = y > h * 0.2 && y < h * 0.85;
        for (let x = 0; x < w; x += 2) {
          const i = (y * w + x) * 4, r = d[i], g = d[i + 1], b = d[i + 2];
          const l = Math.round(luma(r, g, b));
          hist[l]++;
          const inMid = center && x > w * 0.2 && x < w * 0.8;
          if (inMid) mid[l]++;
          else outer++;
          const max = Math.max(r, g, b), min = Math.min(r, g, b);
          // 색 치우침은 얼굴이 주로 있는 가운데를 빼고 잰다
          if (!inMid && l > 60 && l < 230 && max - min < max * 0.25){ sr += r; sg += g; sb += b; grays++; }
        }
      }
    }
    const percentile = (h, p) => {
      const goal = h.reduce((a, v) => a + v, 0) * p;
      for (let i = 0, sum = 0; i < 256; i++) if ((sum += h[i]) >= goal) return i;
      return 255;
    };
    const black = clamp(percentile(hist, 0.005), 0, 24);
    let white = clamp(percentile(hist, 0.995), 180, 255);
    // 가운데가 어두우면 밝히고, 밝으면 그대로 둔다
    // 옷·머리가 어두운 것에 속지 않게 가운데의 밝은 쪽(75%)을 기준으로 한다
    const bright = clamp((percentile(mid, 0.75) - black) / (white - black), 0.05, 0.95);
    // 배경이 이미 환한 사진은 더 밝히지 않도록 제한
    const lightScene = (percentile(hist, 0.85) - black) / (white - black) > 0.8;
    if (lightScene) white = Math.max(white, 248); // 환한 사진의 밝은 부분은 날리지 않는다
    const gamma = clamp(Math.log(0.7) / Math.log(bright), lightScene ? 0.93 : 0.78, 1);
    // 회색에 가까운 부분으로만 색 치우침을 잰다 (없으면 손대지 않음)
    let gains = [1, 1, 1];
    if (grays > outer * 0.02) {
      const avg = (sr + sg + sb) / 3;
      const raw = [sr, sg, sb].map((s) => avg / s);
      // 치우침이 아주 작으면 건드리지 않는다
      if (raw.some((v) => Math.abs(v - 1) > 0.05)) gains = raw.map((v) => clamp(v, 0.93, 1.07));
    }
    return { black, white, gamma, gains };
  }

  // 가로·세로로 한 번씩 미는 상자 흐림 (반지름이 커도 속도가 같다)
  function blur(src, out, tmp, w, h, r) {
    const pass = (from, to, len, lines, step, jump) => {
      for (let n = 0; n < lines; n++) {
        const base = n * jump;
        let sum = 0;
        for (let k = -r; k <= r; k++) sum += from[base + clamp(k, 0, len - 1) * step];
        for (let k = 0; k < len; k++) {
          to[base + k * step] = sum / (2 * r + 1);
          sum += from[base + Math.min(k + r + 1, len - 1) * step] - from[base + Math.max(k - r, 0) * step];
        }
      }
    };
    pass(src, tmp, w, h, 1, w);
    pass(tmp, out, h, w, w, 1);
  }

  // 흐린 색이 피부색에 얼마나 가까운지 0~1
  function skinAmount(r, g, b) {
    const cb = 128 - 0.169 * r - 0.331 * g + 0.5 * b;
    const cr = 128 + 0.5 * r - 0.419 * g - 0.081 * b;
    const near = (v, lo, hi) => clamp(Math.min(v - lo, hi - v) / 8 + 0.5, 0, 1);
    return near(cb, 80, 126) * near(cr, 136, 172) * clamp((luma(r, g, b) - 45) / 40, 0, 1);
  }

  // image 를 직접 고친다. strength: 0(원본) ~ 1
  function apply(image, tone, strength) {
    const { data: d, width: w, height: h } = image, n = w * h;
    const src = [0, 1, 2].map((c) => {
      const a = new Float32Array(n);
      for (let i = 0; i < n; i++) a[i] = d[i * 4 + c];
      return a;
    });
    const tmp = new Float32Array(n), radius = Math.max(2, Math.round(w * 0.007));
    const soft = src.map((a) => { const out = new Float32Array(n); blur(a, out, tmp, w, h, radius); return out; });

    const curve = tone.gains.map((gain) => Float32Array.from({ length: 256 }, (_, v) => {
      const t = clamp((v * gain - tone.black) / (tone.white - tone.black), 0, 1);
      return v + (255 * Math.pow(t, tone.gamma) - v) * strength;
    }));
    for (let i = 0; i < n; i++) {
      let r = src[0][i], g = src[1][i], b = src[2][i];
      const br = soft[0][i], bg = soft[1][i], bb = soft[2][i];
      const skin = skinAmount(br, bg, bb);
      if (skin > 0) {
        // 흐린 값과 차이가 작은 곳(피부결·잡티)만 섞는다. 눈·눈썹·머리카락 경계는 차이가 커서 남는다.
        const diff = Math.abs(luma(r, g, b) - luma(br, bg, bb));
        const mix = 0.65 * strength * skin * clamp(1 - diff / 28, 0, 1);
        const lift = 5 * strength * skin;
        r += (br - r) * mix + lift * (1 - r / 255);
        g += (bg - g) * mix + lift * (1 - g / 255);
        b += (bb - b) * mix + lift * (1 - b / 255);
      }
      r = curve[0][Math.round(clamp(r, 0, 255))];
      g = curve[1][Math.round(clamp(g, 0, 255))];
      b = curve[2][Math.round(clamp(b, 0, 255))];
      // 채도: 이미 진한 색과 피부는 덜 올린다
      const y = luma(r, g, b), sat = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
      const boost = 1 + 0.12 * strength * (1 - sat) * (1 - skin * 0.7);
      d[i * 4] = y + (r - y) * boost;
      d[i * 4 + 1] = y + (g - y) * boost;
      d[i * 4 + 2] = y + (b - y) * boost;
    }
    return image;
  }

  window.HOTDUL_RETOUCH = { analyze, apply, strength: 0.7 };
})();
