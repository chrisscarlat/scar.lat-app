// The dashboard globe. Built on the Designers Drinks globe (mood/globe.html): three.js + OrbitControls,
// capitals with short codes, grid and continent outlines, starfield, sun placed by the current time,
// slow auto-rotation that slows over Europe and the US, pauses on drag and resumes after 20 seconds.
// Here the globe is dark with fine white meridians, as in the original; countries are traced, and a country
// with more cities and more likes is tinted and hatched more strongly. Red points show where votes came from.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CAPITALS } from './globe-data.js';
import { COUNTRIES } from './countries.js';

const R = 3000;
const RESUME_MS = 20000;

export function latLonToVector3(lat, lon, radius) {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  return new THREE.Vector3(-(radius * Math.sin(phi) * Math.cos(theta)), radius * Math.cos(phi), radius * Math.sin(phi) * Math.sin(theta));
}
const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function createGlobe(host, opts = {}) {
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const onHover = opts.onHover || (() => {});
  const onTap = opts.onTap || (() => {});

  // ---- scene ----
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 10, 40000);
  camera.position.set(0, 1400, 8200);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x030304);
  renderer.domElement.setAttribute('aria-hidden', 'true');
  renderer.domElement.className = 'g-canvas';
  host.appendChild(renderer.domElement);
  const layer = document.createElement('div');
  layer.className = 'g-layer';
  host.appendChild(layer);

  const earth = new THREE.Group();
  scene.add(earth);
  earth.rotation.y = -Math.PI / 2 - (12 * Math.PI) / 180; // start over Europe

  scene.add(new THREE.AmbientLight(0xffffff, 2.3));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  earth.add(sun); // in the earth's frame, so day and night sit over the right places
  function placeSun() {
    const now = new Date();
    const h = now.getUTCHours() + now.getUTCMinutes() / 60;
    const day = Math.floor((now - new Date(Date.UTC(now.getUTCFullYear(), 0, 0))) / 864e5);
    const lat = 23.44 * Math.sin(((2 * Math.PI) / 365) * (day - 81));
    const lon = -(h - 12) * 15; // noon UTC is over Greenwich, the sun moves west
    sun.position.copy(latLonToVector3(lat, lon, 12000));
  }
  placeSun();
  setInterval(placeSun, 60000);

  // stars on a far shell, so they never sit in front of the globe
  {
    const v = [];
    for (let i = 0; i < 4000; i++) {
      const d = new THREE.Vector3().randomDirection().multiplyScalar(THREE.MathUtils.randFloat(16000, 30000));
      v.push(d.x, d.y, d.z);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.8 })));
  }

  // globe body: dark, painted from a canvas so voted countries can be tinted and hatched
  const TW = 4096, TH = 2048;
  const paint = document.createElement('canvas');
  paint.width = TW; paint.height = TH;
  const bodyTex = new THREE.CanvasTexture(paint);
  bodyTex.colorSpace = THREE.SRGBColorSpace;
  bodyTex.anisotropy = 8;
  const px = (lat, lon) => [((lon + 180) / 360) * TW, ((90 - lat) / 180) * TH];
  function ringPath(cx, rings) {
    cx.beginPath();
    rings.forEach(r => r.forEach(([la, lo], i) => { const [x, y] = px(la, lo); i ? cx.lineTo(x, y) : cx.moveTo(x, y); }));
  }
  function paintCountries(weights) {
    const cx = paint.getContext('2d');
    // the whole globe is black; countries with votes get only a faint red tint (the hatching and borders are vector lines)
    cx.fillStyle = '#000';
    cx.fillRect(0, 0, TW, TH);
    Object.entries(weights).forEach(([cc, t]) => {
      const c = COUNTRIES[cc];
      if (!c) return;
      cx.save();
      ringPath(cx, c.r);
      cx.fillStyle = `rgba(255,43,43,${(0.05 + 0.12 * t).toFixed(3)})`;
      cx.fill('evenodd');
      cx.restore();
    });
    bodyTex.needsUpdate = true;
  }
  paintCountries({});
  // hatching of voted countries as real lines on the sphere (sharp at every zoom): diagonal lines in lat/lon, cut to each country's outline
  let hatchMesh = null;
  function buildHatch(weights) {
    if (hatchMesh) { earth.remove(hatchMesh); hatchMesh.geometry.dispose(); hatchMesh = null; }
    const pos = [], col = [];
    Object.entries(weights).forEach(([cc, t]) => {
      const c = COUNTRIES[cc];
      if (!c) return;
      const step = 1.3 - 0.75 * t, br = 0.45 + 0.5 * t;
      let la0 = 90, la1 = -90, lo0 = 180, lo1 = -180;
      c.r.forEach(r => r.forEach(([la, lo]) => { la0 = Math.min(la0, la); la1 = Math.max(la1, la); lo0 = Math.min(lo0, lo); lo1 = Math.max(lo1, lo); }));
      for (let k = Math.ceil((la0 - lo1) / step) * step; k < la1 - lo0; k += step) {
        const xs = [];
        c.r.forEach(r => {
          for (let i = 0; i < r.length - 1; i++) {
            const f1 = r[i][0] - r[i][1] - k, f2 = r[i + 1][0] - r[i + 1][1] - k;
            if ((f1 < 0) !== (f2 < 0)) xs.push(r[i][1] + (f1 / (f1 - f2)) * (r[i + 1][1] - r[i][1]));
          }
        });
        xs.sort((m, n) => m - n);
        for (let i = 0; i + 1 < xs.length; i += 2) {
          const n = Math.max(1, Math.ceil((xs[i + 1] - xs[i]) / 1.5));
          for (let j = 0; j < n; j++) {
            const l1 = xs[i] + ((xs[i + 1] - xs[i]) * j) / n, l2 = xs[i] + ((xs[i + 1] - xs[i]) * (j + 1)) / n;
            const A = latLonToVector3(l1 + k, l1, R + 5), B = latLonToVector3(l2 + k, l2, R + 5);
            pos.push(A.x, A.y, A.z, B.x, B.y, B.z);
            col.push(br, br * 0.17, br * 0.17, br, br * 0.17, br * 0.17);
          }
        }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    hatchMesh = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true }));
    earth.add(hatchMesh);
  }
  earth.add(new THREE.Mesh(new THREE.SphereGeometry(R, 128, 96), new THREE.MeshBasicMaterial({ map: bodyTex })));
  const glow = new THREE.Mesh(new THREE.SphereGeometry(R * 1.035, 64, 64), new THREE.MeshBasicMaterial({ color: 0xff2b2b, transparent: true, opacity: 0.05, side: THREE.BackSide }));
  scene.add(glow);

  // fine white meridians and parallels every 15°, equator and prime meridian a little stronger
  const line = (pts, mat) => earth.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat));
  const gridMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.11 });
  const majorMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3 });
  for (let lat = -75; lat <= 75; lat += 15) { if (lat) { const p = []; for (let lon = -180; lon <= 180; lon += 2) p.push(latLonToVector3(lat, lon, R + 4)); line(p, gridMat); } }
  for (let lon = -180; lon < 180; lon += 15) { if (lon) { const p = []; for (let lat = -90; lat <= 90; lat += 2) p.push(latLonToVector3(lat, lon, R + 4)); line(p, gridMat); } }
  { const p = []; for (let lon = -180; lon <= 180; lon += 2) p.push(latLonToVector3(0, lon, R + 5)); line(p, majorMat); }
  { const p = []; for (let lat = -90; lat <= 90; lat += 2) p.push(latLonToVector3(lat, 0, R + 5)); line(p, majorMat); }

  // country borders, traced as crisp lines (one geometry for all of them)
  {
    const v = [];
    Object.values(COUNTRIES).forEach(c => c.r.forEach(r => {
      for (let i = 0; i < r.length - 1; i++) {
        const a = latLonToVector3(r[i][0], r[i][1], R + 6), b = latLonToVector3(r[i + 1][0], r[i + 1][1], R + 6);
        v.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
    }));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    earth.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xff2b2b, transparent: true, opacity: 0.7 })));
  }

  // capitals: small dots, short code and name; resized in layout() so they keep their size on screen
  const capSprites = [], capPos = [];
  let capDots = null, capF = 1;
  {
    const dot = new THREE.InstancedMesh(new THREE.SphereGeometry(7, 10, 10), new THREE.MeshBasicMaterial({ color: 0xd8d8dc }), CAPITALS.length);
    const m = new THREE.Matrix4();
    CAPITALS.forEach(([code, name, lat, lon], i) => {
      m.makeTranslation(latLonToVector3(lat, lon, R + 10));
      dot.setMatrixAt(i, m);
      capPos.push(latLonToVector3(lat, lon, R + 10));
      const cv = document.createElement('canvas');
      cv.width = 768; cv.height = 96;
      const cx = cv.getContext('2d');
      cx.textBaseline = 'middle';
      cx.font = '700 46px Geist, Helvetica, Arial, sans-serif';
      cx.shadowColor = 'rgba(0,0,0,.75)'; cx.shadowBlur = 8;
      cx.fillStyle = 'rgba(255,255,255,.96)';
      cx.fillText(code, 402, 50); // starts right of the dot (the sprite is centred on it)
      const w = cx.measureText(code).width;
      cx.font = '500 40px Geist, Helvetica, Arial, sans-serif';
      cx.fillStyle = 'rgba(255,255,255,.78)';
      cx.fillText(name, 402 + w + 14, 50);
      const nameW = cx.measureText(name).width;
      const tex = new THREE.CanvasTexture(cv);
      tex.anisotropy = 4;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
      s.scale.set(420, 52.5, 1);
      s.position.copy(latLonToVector3(lat, lon, R + 30));
      earth.add(s);
      s.userData.ll = [lat, lon];
      s.userData.tw = 18 + w + 14 + nameW; // text width in canvas pixels, for overlap checks
      capSprites.push(s);
    });
    earth.add(dot);
    capDots = dot;
  }
  function sizeCapitals(f) {
    if (Math.abs(f - capF) < 0.01) return;
    capF = f;
    capSprites.forEach(s => s.scale.set(420 * f, 52.5 * f, 1));
    const m = new THREE.Matrix4(), sc = new THREE.Vector3(f, f, f), q = new THREE.Quaternion();
    capPos.forEach((v, i) => capDots.setMatrixAt(i, m.compose(v, q, sc)));
    capDots.instanceMatrix.needsUpdate = true;
  }

  // ---- controls ----
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.rotateSpeed = 0.45;
  controls.zoomSpeed = 0.8; // touch pinch only; the wheel and the trackpad are handled below
  // Wheel and Mac trackpad pinch: zoom by the height above the surface (not the distance to the centre), so close up it is as gentle as far out,
  // and glide to the target instead of jumping per event.
  let zTarget = null;
  renderer.domElement.addEventListener('wheel', e => {
    e.preventDefault(); e.stopImmediatePropagation();
    let dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
    dy = Math.max(-90, Math.min(90, dy));
    const cur = camera.position.length() - R;
    if (zTarget === null) zTarget = cur;
    zTarget = Math.min(controls.maxDistance - R, Math.max(controls.minDistance - R, zTarget * Math.exp(dy * (e.ctrlKey ? 0.011 : 0.0042))));
    pause(); flight = null; resumeLater();
  }, { capture: true, passive: false });
  controls.minDistance = R * 1.06;
  controls.maxDistance = R * 4.6;
  let rotating = !reduced(), resumeT = 0, flight = null;
  const pause = () => { rotating = false; clearTimeout(resumeT); };
  const resumeLater = () => { clearTimeout(resumeT); if (!reduced()) resumeT = setTimeout(() => { rotating = true; }, RESUME_MS); };
  controls.addEventListener('start', () => { pause(); flight = null; zTarget = null; });
  controls.addEventListener('end', resumeLater);

  // ---- vote points ----
  const pointGeo = new THREE.SphereGeometry(1, 20, 20);
  const ringGeos = [0, 1, 2].map(i => new THREE.RingGeometry(1.25 + i * 0.75, 1.45 + i * 0.75, 48));
  let lastPointerType = 'mouse';
  // a thumbnail always stands for its own city, even when that city's point holds a cluster
  const solo = p => ({ city: p.city, members: [p], total: p.city.votes });
  let points = []; // {city, group, dot, rings, local, world, sx, sy, front, hidden, members, thumbs}

  function clearPoints() {
    points.forEach(p => { earth.remove(p.group); p.dot.material.dispose(); p.rings.forEach(r => r.material.dispose()); p.thumbs.forEach(t => t.el.remove()); p.label.remove(); });
    points = [];
  }

  function setData(cities) {
    clearPoints();
    cities.forEach(city => {
      const local = latLonToVector3(city.lat, city.lon, R + 12);
      const group = new THREE.Group();
      group.position.copy(local);
      group.lookAt(0, 0, 0); // flat on the surface
      const dot = new THREE.Mesh(pointGeo, new THREE.MeshBasicMaterial({ color: 0xff2b2b }));
      group.add(dot);
      const rings = ringGeos.map((g, i) => {
        const r = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xff2b2b, transparent: true, opacity: 0.35 - i * 0.1, side: THREE.DoubleSide, depthWrite: false }));
        group.add(r);
        return r;
      });
      earth.add(group);
      const label = document.createElement('div');
      label.className = 'g-city';
      label.setAttribute('aria-hidden', 'true');
      layer.appendChild(label);
      const thumbs = city.images.slice(0, 5).map((im, j) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'g-thumb';
        el.tabIndex = -1; // the city list below is the keyboard path
        el.setAttribute('aria-hidden', 'true');
        el.innerHTML = '<span class="im"><img alt="" decoding="async" loading="lazy"></span><span class="ct"><span>' + UP + im.likes + '</span>' + (im.dislikes ? '<span>' + DN + im.dislikes + '</span>' : '') + '</span>';
        const img = el.querySelector('img');
        img.src = im.thumb;
        img.onerror = () => { el.classList.add('broken'); };
        el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') onHover(solo(p), e.clientX, e.clientY, 'thumb'); });
        el.addEventListener('pointerdown', e => { lastPointerType = e.pointerType; });
        el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') onHover(null); });
        el.addEventListener('click', e => { e.stopPropagation(); const r = el.getBoundingClientRect(); onTap(solo(p), lastPointerType, 'thumb', r.left + r.width / 2, r.top); });
        layer.appendChild(el);
        return { el, j, phase: Math.random() * Math.PI * 2 };
      });
      const p = { city, group, dot, rings, label, local, world: new THREE.Vector3(), sx: 0, sy: 0, front: false, hidden: false, members: [], thumbs, phase: Math.random() * 6.28, total: city.votes };
      p.members = [p];
      points.push(p);
    });
    points.sort((a, b) => b.city.votes - a.city.votes);
    // countries: more cities and more likes → stronger tint and denser hatching
    const by = {};
    cities.forEach(c => { if (!c.cc) return; const k = c.cc.toUpperCase(); (by[k] = by[k] || { likes: 0, dislikes: 0, cities: 0 }); by[k].likes += c.likes || 0; by[k].dislikes += c.dislikes || 0; by[k].cities++; });
    const score = x => x.likes + 0.4 * x.dislikes + 2 * (x.cities - 1);
    const max = Math.max(1, ...Object.values(by).map(score));
    const w = {};
    Object.entries(by).forEach(([k, x]) => { w[k] = Math.sqrt(Math.max(0.5, score(x)) / max); });
    paintCountries(w);
    buildHatch(w);
    // a capital with votes gets the red label instead of its plain white name
    capSprites.forEach(sp => { const [la, lo] = sp.userData.ll; sp.userData.voted = cities.some(c => Math.abs(c.lat - la) < 0.6 && Math.abs(c.lon - lo) < 0.9); });
  }
  const UP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10v11H3V10h4zm0 0 4-8a3 3 0 0 1 3 3v4h5.5a2 2 0 0 1 2 2.3l-1.4 8A2 2 0 0 1 18.1 21H7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/></svg>';
  const DN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 14V3h4v11h-4zm0 0-4 8a3 3 0 0 1-3-3v-4H4.5a2 2 0 0 1-2-2.3l1.4-8A2 2 0 0 1 5.9 3H17" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/></svg>';
  function labelHTML(p) {
    if (p.members.length > 1) {
      const l = p.members.reduce((s, q) => s + (q.city.likes || 0), 0), d = p.members.reduce((s, q) => s + (q.city.dislikes || 0), 0);
      return '<b>' + p.members.length + ' cities</b><span>' + UP + l + '</span><span>' + DN + d + '</span><em>' + (l + d) + '</em>';
    }
    const c = p.city;
    return '<b>' + c.name.replace(/[&<>]/g, '') + '</b><span>' + UP + (c.likes || 0) + '</span><span>' + DN + (c.dislikes || 0) + '</span><em>' + c.votes + '</em>';
  }

  // ---- projection, clusters, thumbnails ----
  const tmp = new THREE.Vector3(), camDir = new THREE.Vector3();
  let W = 1, H = 1;
  function layout(t) {
    const dist = camera.position.length();
    const k = ((2 * dist * Math.tan((camera.fov * Math.PI) / 360)) / H) / 8.5; // red points keep the same size on screen at every zoom
    const wpp0 = (2 * dist * Math.tan((camera.fov * Math.PI) / 360)) / H; // world units per screen pixel
    const capF2 = (10 * 96 / 46) * wpp0 / 52.5; // names are 10px on screen at every zoom and window size
    sizeCapitals(capF2);
    camDir.copy(camera.position).normalize();
    points.forEach(p => {
      p.group.getWorldPosition(p.world);
      tmp.copy(p.world).project(camera);
      p.sx = (tmp.x + 1) / 2 * W; p.sy = (1 - tmp.y) / 2 * H;
      p.front = p.world.clone().normalize().dot(camDir) > 0.12;
      p.members = [p]; p.leader = null; p.total = p.city.votes;
    });
    // greedy clustering on screen: the busiest city keeps the point, near ones fold into it.
    // The gap shrinks as the camera comes close, so at the closest zoom every city stands alone.
    const gap = 30 * THREE.MathUtils.clamp((dist - controls.minDistance) / (R * 0.5), 0, 1);
    if (gap > 0) points.forEach(p => {
      if (!p.front || p.leader) return;
      points.forEach(q => {
        if (q === p || q.leader || !q.front || q.members.length > 1) return;
        if (Math.hypot(q.sx - p.sx, q.sy - p.sy) < gap) { q.leader = p; p.members.push(q); p.total += q.city.votes; }
      });
    });
    const still = reduced();
    points.forEach(p => {
      p.hidden = !(p.front && !p.leader);
      p.group.visible = !p.hidden;
      p.size = (16 + 9 * Math.sqrt(p.total)) * k;
      if (!p.hidden) {
        const key = p.members.length + ':' + p.total;
        if (p.labelKey !== key) { p.label.innerHTML = labelHTML(p); p.labelKey = key; p.labelW = p.label.offsetWidth || 120; }
      }
      p.dot.scale.setScalar(p.size);
      p.rings.forEach((r, i) => {
        if (still) { r.scale.setScalar(p.size); r.material.opacity = 0.18 - i * 0.05; return; }
        const w = t * 1.6 + p.phase + i * 0.9;
        r.scale.setScalar(p.size * (1 + (Math.sin(w) * 0.5 + 0.5) * 0.7));
        r.material.opacity = (Math.sin(w) * 0.5 + 0.5) * (0.34 - i * 0.09);
      });
    });
    // city labels under their points, busiest first; one that would overlap another stays hidden
    const boxes = [];
    points.forEach(p => {
      // a label that would overlap another moves down a row (or above its point) instead of disappearing
      let on = !p.hidden, b = null, dy = 14;
      if (on) {
        on = false;
        for (const d of [14, 38, -40, 62, -64]) {
          const t = { x0: p.sx - p.labelW / 2 - 4, x1: p.sx + p.labelW / 2 + 4, y0: p.sy + d - 2, y1: p.sy + d + 20 };
          if (!boxes.some(o => t.x0 < o.x1 && t.x1 > o.x0 && t.y0 < o.y1 && t.y1 > o.y0)) { b = t; dy = d; on = true; break; }
        }
      }
      p.label.classList.toggle('on', on);
      if (on) { boxes.push(b); p.label.style.transform = `translate(${p.sx.toFixed(1)}px,${(p.sy + dy).toFixed(1)}px) translate(-50%,0)`; }
    });
    // capital names: placed in priority order; one that would overlap another name or a city label stays hidden
    {
      const wpp = (2 * dist * Math.tan((camera.fov * Math.PI) / 360)) / H, ppc = (0.547 * capF) / wpp; // screen px per canvas px
      const cb = [];
      capSprites.forEach((sp, i) => {
        tmp.copy(capPos[i]).applyMatrix4(earth.matrixWorld);
        let on = tmp.clone().normalize().dot(camDir) > 0.16 && !sp.userData.voted;
        if (on) {
          tmp.project(camera);
          const x = (tmp.x + 1) / 2 * W, y = (1 - tmp.y) / 2 * H;
          const b = { x0: x - 4, x1: x + sp.userData.tw * ppc + 4, y0: y - 30 * ppc, y1: y + 30 * ppc };
          if (b.x1 < 0 || b.x0 > W || b.y1 < 0 || b.y0 > H || boxes.some(o => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0) || cb.some(o => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0)) on = false;
          else cb.push(b);
        }
        sp.visible = on;
      });
    }
    // floating thumbnails of the most liked images, never on top of another city's point
    const shownPts = points.filter(p => !p.hidden);
    let budget = W < 700 ? 14 : 30;
    const per = dist > R * 3.2 ? 1 : dist > R * 2.2 ? 2 : dist > R * 1.6 ? 3 : 5;
    const clear = W < 700 ? 34 : 26;
    points.forEach(p => {
      const n = p.hidden ? 0 : Math.min(per, p.thumbs.length, budget);
      budget -= n;
      const rPx = 48 + (16 + 9 * Math.sqrt(p.total)) / 6;
      p.thumbs.forEach((th, j) => {
        let on = j < n, x = 0, y = 0;
        if (on) {
          const a = (j / Math.max(n, 1)) * Math.PI * 2 + (still ? 0.6 : t * 0.12 + th.phase * 0.05) - Math.PI / 2;
          const bob = still ? 0 : Math.sin(t * 0.9 + th.phase) * 4;
          x = p.sx + Math.cos(a) * rPx; y = p.sy + Math.sin(a) * rPx * 0.8 + bob;
          on = x > 0 && y > 0 && x < W && y < H && !shownPts.some(q => q !== p && Math.hypot(q.sx - x, q.sy - y) < clear) &&
            !boxes.some(o => x + 22 > o.x0 && x - 22 < o.x1 && y + 38 > o.y0 && y - 20 < o.y1);
        }
        th.el.classList.toggle('on', on);
        if (on) th.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`;
      });
    });
  }

  // ---- picking: nearest visible point on screen, generous radius for fingers ----
  function pick(x, y, finger) {
    let best = null, bd = finger ? 34 : 22;
    points.forEach(p => { if (p.hidden) return; const d = Math.hypot(p.sx - x, p.sy - y); if (d < bd) { bd = d; best = p; } });
    return best;
  }
  const el = renderer.domElement;
  let down = null;
  el.addEventListener('pointerdown', e => { lastPointerType = e.pointerType; down = { x: e.clientX, y: e.clientY }; });
  el.addEventListener('pointerup', e => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved > 7) return;
    const r = el.getBoundingClientRect();
    const p = pick(e.clientX - r.left, e.clientY - r.top, e.pointerType !== 'mouse');
    onTap(p, e.pointerType, 'point', e.clientX, e.clientY);
  });
  el.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || e.buttons) return;
    const r = el.getBoundingClientRect();
    const p = pick(e.clientX - r.left, e.clientY - r.top, false);
    el.style.cursor = p ? 'pointer' : 'grab';
    onHover(p, e.clientX, e.clientY, 'point');
  });
  el.addEventListener('pointerleave', () => onHover(null));

  // ---- camera flights ----
  function flyTo(p, closer) {
    pause();
    const target = p.world.clone().normalize();
    const from = camera.position.clone();
    const d0 = from.length();
    const d1 = closer ? Math.max(controls.minDistance * 1.05, d0 * 0.55) : THREE.MathUtils.clamp(d0, R * 1.7, R * 2.4);
    if (reduced()) { camera.position.copy(target.multiplyScalar(d1)); controls.update(); resumeLater(); return; }
    const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion().setFromUnitVectors(from.clone().normalize(), target);
    flight = { t0: performance.now(), dur: 1300, from: from.clone().normalize(), q0, q1, d0, d1 };
  }
  function stepFlight(now) {
    if (!flight) return;
    const u = Math.min(1, (now - flight.t0) / flight.dur), e = ease(u);
    const q = flight.q0.clone().slerp(flight.q1, e);
    camera.position.copy(flight.from.clone().applyQuaternion(q).multiplyScalar(flight.d0 + (flight.d1 - flight.d0) * e));
    camera.lookAt(0, 0, 0);
    if (u >= 1) { flight = null; resumeLater(); }
  }

  // ---- loop ----
  const inv = new THREE.Matrix4();
  function facingLon() {
    inv.copy(earth.matrixWorld).invert();
    const v = camera.position.clone().applyMatrix4(inv).normalize();
    return (Math.atan2(-v.z, v.x) * 180) / Math.PI;
  }
  function speed() {
    const lon = facingLon();
    const slow = (lon > -15 && lon < 45) || (lon > -125 && lon < -65); // Europe, the US
    const near = (lon > -30 && lon < 60) || (lon > -140 && lon < -50);
    return slow ? 0.0008 : near ? 0.0018 : 0.0042; // radians per frame at 60 fps, as in the reference
  }
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (rotating && !flight && !document.hidden) earth.rotation.y += speed() * dt * 60;
    stepFlight(now);
    if (flight) zTarget = null;
    if (zTarget !== null) {
      const cur = camera.position.length() - R, nx = cur + (zTarget - cur) * (1 - Math.exp(-dt * 11));
      camera.position.setLength(R + nx);
      if (Math.abs(zTarget - nx) < 0.5) zTarget = null;
    }
    controls.rotateSpeed = 0.45 * THREE.MathUtils.clamp((camera.position.length() - R) / (R * 1.5), 0.14, 1); // dragging is gentler when close
    controls.update();
    earth.updateMatrixWorld();
    layout(now / 1000);
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  function resize() {
    W = host.clientWidth || 1; H = host.clientHeight || 1;
    camera.aspect = W / H;
    // a narrow screen sees less: back off so the whole globe fits
    controls.maxDistance = R * (W < 700 ? 6 : 4.6);
    camera.updateProjectionMatrix();
    renderer.setSize(W, H);
  }
  new ResizeObserver(resize).observe(host);
  resize();
  if (W < 700) camera.position.setLength(R * 3.9);
  requestAnimationFrame(frame);

  return {
    setData,
    flyTo(key, closer) { const p = points.find(q => q.city.key === key); if (p) flyTo(p, closer); },
    pointFor(key) { return points.find(q => q.city.key === key) || null; },
    zoomInto(p) { flyTo(p, true); },
  };
}
