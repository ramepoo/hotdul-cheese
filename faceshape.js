// 얼굴형 보정: 얼굴 위치를 찾고(MediaPipe, 기기 안에서 계산), 턱선을 살짝 모으고 얼굴을 조금 줄인다.
(() => {
  'use strict';
  const CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0';
  const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
  // jaw: 턱선을 안으로 모으는 정도, shrink: 얼굴 전체를 줄이는 정도 (얼굴 폭 대비)
  const LEVELS = {
    off: { name: '끔', jaw: 0, shrink: 0 },
    light: { name: '살짝', jaw: 0.011, shrink: 0.01 },
    more: { name: '조금 더', jaw: 0.018, shrink: 0.016 },
  };
  // 턱선에서 당길 점 (왼쪽, 오른쪽)
  const JAW = [132, 172, 150, 361, 397, 379];
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  let loading = null;
  function load() {
    loading ||= Promise.race([
      (async () => {
        const { FaceLandmarker, FilesetResolver } = await import(CDN + '/vision_bundle.mjs');
        const files = await FilesetResolver.forVisionTasks(CDN + '/wasm');
        return FaceLandmarker.createFromOptions(files, {
          baseOptions: { modelAssetPath: MODEL, delegate: 'CPU' },
          runningMode: 'IMAGE',
          numFaces: 8,
        });
      })(),
      new Promise((_, no) => setTimeout(() => no(new Error('시간 초과')), 90000)),
    ]).catch((e) => { loading = null; throw e; });
    return loading;
  }
  // 얼굴마다 특징점 좌표(픽셀) 배열
  async function detect(canvas) {
    const model = await load();
    return model.detect(canvas).faceLandmarks.map((points) => points.map((p) => [p.x * canvas.width, p.y * canvas.height]));
  }

  // 한 얼굴이 "픽셀을 얼마나 옮길지" 계산하는 함수를 만든다
  function plan(points, level) {
    const top = points[10], chin = points[152], leftSide = points[234], rightSide = points[454];
    const height = Math.hypot(chin[0] - top[0], chin[1] - top[1]);
    const width = Math.hypot(rightSide[0] - leftSide[0], rightSide[1] - leftSide[1]);
    if (width < 40 || height < 40) return null;
    const down = [(chin[0] - top[0]) / height, (chin[1] - top[1]) / height];
    const side = [down[1], -down[0]];
    const across = (p) => (p[0] - top[0]) * side[0] + (p[1] - top[1]) * side[1];
    // 옆을 많이 돌린 얼굴은 약하게
    const l = Math.abs(across(leftSide)), r = Math.abs(across(rightSide));
    const front = smooth(0.45, 0.75, Math.min(l, r) / Math.max(l, r, 1));
    const jaw = level.jaw * width * front, shrink = level.shrink * front;
    if (!jaw && !shrink) return null;
    const pulls = JAW.map((i) => {
      const p = points[i], sign = -Math.sign(across(p));
      return [p[0], p[1], sign * side[0] * jaw, sign * side[1] * jaw];
    });
    const center = [(top[0] + chin[0]) / 2, (top[1] + chin[1]) / 2];
    const radius = width * 0.44, rx = width * 0.95, ry = height * 0.95;
    const box = [center[0] - rx * 1.25, center[1] - ry * 1.25, center[0] + rx * 1.25, center[1] + ry * 1.25];
    return {
      box,
      // 결과 (x, y) 자리에 원본의 어느 만큼 떨어진 곳을 가져올지 out 에 더한다
      add(x, y, out) {
        let dx = 0, dy = 0, sum = 0;
        for (const [px, py, mx, my] of pulls) {
          const q = ((x - px) ** 2 + (y - py) ** 2) / (radius * radius);
          if (q >= 1) continue;
          const k = (1 - q) * (1 - q);
          dx += k * mx; dy += k * my; sum += k;
        }
        const norm = Math.max(1, sum);
        out[0] -= dx / norm; out[1] -= dy / norm;
        const ux = (x - center[0]) * side[0] + (y - center[1]) * side[1];
        const uy = (x - center[0]) * down[0] + (y - center[1]) * down[1];
        const fade = shrink * (1 - smooth(0.55, 1.2, Math.hypot(ux / rx, uy / ry)));
        out[0] += (x - center[0]) * fade; out[1] += (y - center[1]) * fade;
      },
    };
  }

  // 이동량 함수: (x, y) → [dx, dy]. 사진 가장자리로 갈수록 0 이 되어 테두리가 비지 않는다.
  function field(faces, levelName, w, h) {
    const plans = faces.map((f) => plan(f, LEVELS[levelName])).filter(Boolean);
    const margin = Math.min(w, h) * 0.05;
    return {
      plans,
      at(x, y, out) {
        out[0] = out[1] = 0;
        for (const p of plans) {
          if (x > p.box[0] && x < p.box[2] && y > p.box[1] && y < p.box[3]) p.add(x, y, out);
        }
        const edge = smooth(0, margin, Math.min(x, y, w - 1 - x, h - 1 - y));
        out[0] *= edge; out[1] *= edge;
        return out;
      },
    };
  }

  // image(ImageData) 를 변형한 새 ImageData. 바뀌지 않는 곳은 원본 그대로.
  function warp(image, faces, levelName) {
    const { data: src, width: w, height: h } = image;
    const out = new ImageData(new Uint8ClampedArray(src), w, h), dst = out.data;
    const f = field(faces, levelName, w, h);
    if (!f.plans.length) return out;
    // 8px 격자에서만 이동량을 계산하고 사이는 이어 준다
    const step = 8, cols = Math.ceil(w / step) + 1, rows = Math.ceil(h / step) + 1;
    const gx = new Float32Array(cols * rows), gy = new Float32Array(cols * rows), v = [0, 0];
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        f.at(Math.min(i * step, w - 1), Math.min(j * step, h - 1), v);
        gx[j * cols + i] = v[0]; gy[j * cols + i] = v[1];
      }
    }
    for (let y = 0; y < h; y++) {
      const j = (y / step) | 0, ty = y / step - j;
      for (let x = 0; x < w; x++) {
        const i = (x / step) | 0, tx = x / step - i, a = j * cols + i, b = a + cols;
        const dx = (gx[a] * (1 - tx) + gx[a + 1] * tx) * (1 - ty) + (gx[b] * (1 - tx) + gx[b + 1] * tx) * ty;
        const dy = (gy[a] * (1 - tx) + gy[a + 1] * tx) * (1 - ty) + (gy[b] * (1 - tx) + gy[b + 1] * tx) * ty;
        if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) continue;
        const sx = clamp(x + dx, 0, w - 1.001), sy = clamp(y + dy, 0, h - 1.001);
        const x0 = sx | 0, y0 = sy | 0, fx = sx - x0, fy = sy - y0;
        const p = (y0 * w + x0) * 4, q = p + w * 4, d = (y * w + x) * 4;
        for (let c = 0; c < 3; c++) {
          dst[d + c] = (src[p + c] * (1 - fx) + src[p + 4 + c] * fx) * (1 - fy) + (src[q + c] * (1 - fx) + src[q + 4 + c] * fx) * fy;
        }
      }
    }
    return out;
  }

  window.HOTDUL_FACE = { LEVELS, load, detect, field, warp };
})();
