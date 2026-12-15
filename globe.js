// The dashboard globe. Built on the Designers Drinks globe (mood/globe.html): three.js + OrbitControls,
// capitals with short codes, grid and continent outlines, starfield, sun placed by the current time,
// slow auto-rotation that slows over Europe and the US, pauses on drag and resumes after 20 seconds.
// Here the globe is light, and red points show where votes came from (city centres only).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CAPITALS, OUTLINES } from './globe-data.js';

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
  renderer.setClearColor(0x07070b);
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

  // globe body, very light
  earth.add(new THREE.Mesh(new THREE.SphereGeometry(R, 96, 96), new THREE.MeshLambertMaterial({ color: 0xf7f6f2 })));
  const glow = new THREE.Mesh(new THREE.SphereGeometry(R * 1.035, 64, 64), new THREE.MeshBasicMaterial({ color: 0xdfe6ff, transparent: true, opacity: 0.08, side: THREE.BackSide }));
  scene.add(glow);

  // grid, equator, prime meridian, continents
  const line = (pts, mat, loop) => earth.add(new (loop ? THREE.LineLoop : THREE.Line)(new THREE.BufferGeometry().setFromPoints(pts), mat));
  const gridMat = new THREE.LineBasicMaterial({ color: 0x16161a, transparent: true, opacity: 0.07 });
  const majorMat = new THREE.LineBasicMaterial({ color: 0x16161a, transparent: true, opacity: 0.16 });
  for (let lat = -75; lat <= 75; lat += 15) { if (lat) { const p = []; for (let lon = -180; lon <= 180; lon += 3) p.push(latLonToVector3(lat, lon, R + 4)); line(p, gridMat); } }
  for (let lon = -180; lon < 180; lon += 15) { if (lon) { const p = []; for (let lat = -90; lat <= 90; lat += 3) p.push(latLonToVector3(lat, lon, R + 4)); line(p, gridMat); } }
  { const p = []; for (let lon = -180; lon <= 180; lon += 2) p.push(latLonToVector3(0, lon, R + 5)); line(p, majorMat); }
  { const p = []; for (let lat = -90; lat <= 90; lat += 2) p.push(latLonToVector3(lat, 0, R + 5)); line(p, majorMat); }
  const contMat = new THREE.LineBasicMaterial({ color: 0x3a3a40, transparent: true, opacity: 0.5 });
  OUTLINES.forEach(c => line(c.map(([la, lo]) => latLonToVector3(la, lo, R + 8)), contMat, true));

  // capitals: small dots + short codes, as in the reference
  {
    const dot = new THREE.InstancedMesh(new THREE.SphereGeometry(7, 10, 10), new THREE.MeshBasicMaterial({ color: 0x55555c }), CAPITALS.length);
    const m = new THREE.Matrix4();
    CAPITALS.forEach(([code, , lat, lon], i) => {
      m.makeTranslation(latLonToVector3(lat, lon, R + 10));
      dot.setMatrixAt(i, m);
      const cv = document.createElement('canvas');
      cv.width = 256; cv.height = 96;
      const cx = cv.getContext('2d');
      cx.font = '600 52px Geist, Helvetica, Arial, sans-serif';
      cx.fillStyle = 'rgba(22,22,26,.72)';
      cx.textBaseline = 'middle';
      cx.fillText(code, 140, 48); // starts right of the dot
      const tex = new THREE.CanvasTexture(cv);
      tex.anisotropy = 4;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
      s.scale.set(150, 56, 1);
      s.position.copy(latLonToVector3(lat, lon, R + 30));
      earth.add(s);
    });
    earth.add(dot);
  }

  // ---- controls ----
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.rotateSpeed = 0.45;
  controls.zoomSpeed = 0.8;
  controls.minDistance = R * 1.06;
  controls.maxDistance = R * 4.6;
  let rotating = !reduced(), resumeT = 0, flight = null;
  const pause = () => { rotating = false; clearTimeout(resumeT); };
  const resumeLater = () => { clearTimeout(resumeT); if (!reduced()) resumeT = setTimeout(() => { rotating = true; }, RESUME_MS); };
  controls.addEventListener('start', () => { pause(); flight = null; });
  controls.addEventListener('end', resumeLater);

  // ---- vote points ----
  const pointGeo = new THREE.SphereGeometry(1, 20, 20);
  const ringGeos = [0, 1, 2].map(i => new THREE.RingGeometry(1.25 + i * 0.75, 1.45 + i * 0.75, 48));
  let lastPointerType = 'mouse';
  // a thumbnail always stands for its own city, even when that city's point holds a cluster
  const solo = p => ({ city: p.city, members: [p], total: p.city.votes });
  let points = []; // {city, group, dot, rings, local, world, sx, sy, front, hidden, members, thumbs}

  function clearPoints() {
    points.forEach(p => { earth.remove(p.group); p.dot.material.dispose(); p.rings.forEach(r => r.material.dispose()); p.thumbs.forEach(t => t.el.remove()); });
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
      const thumbs = city.images.slice(0, 5).map((im, j) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'g-thumb';
        el.tabIndex = -1; // the city list below is the keyboard path
        el.setAttribute('aria-hidden', 'true');
        el.innerHTML = '<img alt="" decoding="async" loading="lazy">';
        el.firstChild.src = im.thumb;
        el.firstChild.onerror = () => { el.classList.add('broken'); };
        el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') onHover(solo(p), e.clientX, e.clientY, 'thumb'); });
        el.addEventListener('pointerdown', e => { lastPointerType = e.pointerType; });
        el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') onHover(null); });
        el.addEventListener('click', e => { e.stopPropagation(); const r = el.getBoundingClientRect(); onTap(solo(p), lastPointerType, 'thumb', r.left + r.width / 2, r.top); });
        layer.appendChild(el);
        return { el, j, phase: Math.random() * Math.PI * 2 };
      });
      const p = { city, group, dot, rings, local, world: new THREE.Vector3(), sx: 0, sy: 0, front: false, hidden: false, members: [], thumbs, phase: Math.random() * 6.28, total: city.votes };
      p.members = [p];
      points.push(p);
    });
    points.sort((a, b) => b.city.votes - a.city.votes);
  }

  // ---- projection, clusters, thumbnails ----
  const tmp = new THREE.Vector3(), camDir = new THREE.Vector3();
  let W = 1, H = 1;
  function layout(t) {
    const dist = camera.position.length();
    const k = THREE.MathUtils.clamp((dist - R) / (R * 1.6), 0.28, 1.5); // keeps points a similar size on screen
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
      p.dot.scale.setScalar(p.size);
      p.rings.forEach((r, i) => {
        if (still) { r.scale.setScalar(p.size); r.material.opacity = 0.18 - i * 0.05; return; }
        const w = t * 1.6 + p.phase + i * 0.9;
        r.scale.setScalar(p.size * (1 + (Math.sin(w) * 0.5 + 0.5) * 0.7));
        r.material.opacity = (Math.sin(w) * 0.5 + 0.5) * (0.34 - i * 0.09);
      });
    });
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
          on = x > 0 && y > 0 && x < W && y < H && !shownPts.some(q => q !== p && Math.hypot(q.sx - x, q.sy - y) < clear);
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
