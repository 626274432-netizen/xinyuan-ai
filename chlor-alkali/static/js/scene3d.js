/* 厂区 3D 总布置 · 风险四色（Three.js，本地 vendor）
   交互：左键拖拽旋转 · 右键/Ctrl+拖拽平移 · 滚轮缩放 · 双指缩放 · 键盘方向键旋转/+−缩放/WASD 平移
   动效原则：画面只因用户操作而动（已移除自动自转），点选后背景静止便于阅读信息卡。 */
import * as THREE from '../vendor/three.module.min.js';

const PALETTE = {
  0: { color: 0xb3c1d0, edge: 0x516479, alpha: 0.95 },
  1: { color: 0xe05a5a, edge: 0x8b1a1a, alpha: 0.95 },
  2: { color: 0xf0a35e, edge: 0x8a4a12, alpha: 0.95 },
  3: { color: 0xf1cf63, edge: 0x7f6a10, alpha: 0.95 },
  4: { color: 0x7ea6e0, edge: 0x2e4f82, alpha: 0.95 },
};
const RISK_NAME = { 0: '待核实', 1: '重大风险', 2: '较大风险', 3: '一般风险', 4: '低风险' };
const WALL = 0xdfe7f1, ROOF = 0x8fa3bd, STEEL = 0x9fb2c8;

export function createScene(container, areas, onSelect, onAssetSelect) {
  const W = () => container.clientWidth || 600;
  const H = () => container.clientHeight || 400;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(W(), H());
  renderer.domElement.style.touchAction = 'none';
  renderer.domElement.tabIndex = 0;
  renderer.domElement.setAttribute('role', 'application');
  renderer.domElement.setAttribute('aria-label', '厂区三维布置图：拖拽旋转，右键拖拽平移，滚轮或双指缩放，点击装置查看详情；键盘方向键旋转，加减号缩放，WASD 平移。');
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, W() / H(), 0.1, 600);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9e4f5, 1.05));
  const dir = new THREE.DirectionalLight(0xffffff, 1.45);
  dir.position.set(28, 46, 22);
  scene.add(dir);
  const dir2 = new THREE.DirectionalLight(0xdbe7ff, 0.5);
  dir2.position.set(-30, 20, -25);
  scene.add(dir2);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 120), new THREE.MeshLambertMaterial({ color: 0xeef3fa }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(20, -0.03, 10);
  scene.add(ground);
  const grid = new THREE.GridHelper(140, 46, 0xd2ddee, 0xe2eaf6);
  grid.position.set(20, 0, 10);
  scene.add(grid);

  const roadMat = new THREE.MeshLambertMaterial({ color: 0xdfe7f3 });
  const road1 = new THREE.Mesh(new THREE.PlaneGeometry(52, 2.6), roadMat);
  road1.rotation.x = -Math.PI / 2; road1.position.set(21, 0.01, 11.5); scene.add(road1);
  const road2 = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 24), roadMat);
  road2.rotation.x = -Math.PI / 2; road2.position.set(15.2, 0.01, 9); scene.add(road2);

  const group = new THREE.Group();
  scene.add(group);
  const meshes = [];        // 可拾取对象（建筑主体 + 资产件，userData.area / userData.asset）
  const refs = new Map();   // code -> {foot, bar}
  const labels = new Map();
  const depth = Math.max(19, ...areas.map(a => a.z + a.d));
  const INIT = { theta: 0.72, phi: 0.98, radius: 54 + (depth - 19) * 0.85, target: new THREE.Vector3(20.5, 2.2, depth / 2) };
  const state = { theta: INIT.theta, phi: INIT.phi, radius: INIT.radius, target: INIT.target.clone() };
  let hovered = null, selected = null;
  let modelGroup = null;    // P2 glTF 模型挂载点（无模型时为空）

  function clearGroup() {
    while (group.children.length) {
      const c = group.children.pop();
      c.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose()); }
      });
    }
    meshes.length = 0;
    refs.clear();
    labels.forEach(el => el.remove());
    labels.clear();
    hovered = null; selected = null;
  }

  function box(w, h, d, x, y, z, mat) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    return m;
  }
  function cyl(rt, rb, h, x, y, z, mat, seg) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 20), mat);
    m.position.set(x, y, z);
    return m;
  }

  /* 按区原型拼装建筑与设备（P1 起替换原单方盒）：
     kind 来自后端 areas.kind；无 kind 时回退为风险色体量块（保持旧数据可用）。 */
  function buildArea(a) {
    const pal = PALETTE[a.level] || PALETTE[4];
    const wallMat = () => new THREE.MeshStandardMaterial({ color: WALL, roughness: 0.85, metalness: 0.05 });
    const roofMat = () => new THREE.MeshStandardMaterial({ color: ROOF, roughness: 0.9, metalness: 0.05 });
    const steelMat = () => new THREE.MeshStandardMaterial({ color: STEEL, roughness: 0.55, metalness: 0.35 });
    const cx = a.x + a.w / 2, cz = a.z + a.d / 2;

    // 风险表达①：地面光晕（建筑本体保持中性色，便于识别建筑身份）
    const foot = new THREE.Mesh(new THREE.PlaneGeometry(a.w + 2.6, a.d + 2.6),
      new THREE.MeshBasicMaterial({ color: pal.color, transparent: true, opacity: 0.42, depthWrite: false }));
    foot.rotation.x = -Math.PI / 2;
    foot.position.set(cx, 0.03, cz);
    group.add(foot);

    const parts = [];   // 本区所有模型件
    const pickables = []; // 可点击件（主体 + 资产）
    function add(m, pick, asset) {
      m.userData.area = a;
      if (asset) m.userData.asset = asset;
      group.add(m); parts.push(m);
      if (pick) { meshes.push(m); pickables.push(m); }
      m.traverse(o => { if (o !== m) { o.userData.area = a; if (asset) o.userData.asset = asset; } });
      return m;
    }
    const kind = a.kind || 'generic';
    const assets = a.assets || [];
    const assetByTag = t => assets.find(x => x.tag === t) || null;

    if (kind === 'tankfarm') {
      // 围堰框线
      const dikeMat = new THREE.MeshStandardMaterial({ color: 0xb9c8db, roughness: 0.9 });
      const fw = a.w - 1.2, fd = a.d - 1.2, dh = 0.7;
      add(box(fw, dh, 0.35, cx, dh / 2, a.z + 0.8, dikeMat), false);
      add(box(fw, dh, 0.35, cx, dh / 2, a.z + a.d - 0.8, dikeMat), false);
      add(box(0.35, dh, fd, a.x + 0.8, dh / 2, cz, dikeMat), false);
      add(box(0.35, dh, fd, a.x + a.w - 0.8, dh / 2, cz, dikeMat), false);
      // 卧式储罐（与台账 V-501/502/503 一一对应，可点进档案）
      const tankLen = 6.4, tankR = 1.45;
      assets.filter(x => x.category === '压力容器').slice(0, 4).forEach((t, i) => {
        const tz = a.z + 2.4 + i * 2.6;
        const tank = cyl(tankR, tankR, tankLen, cx - 0.6, 0.55 + tankR, tz, steelMat(), 26);
        tank.rotation.z = Math.PI / 2;
        add(tank, true, t);
        [-2.2, 2.2].forEach(dx => add(box(0.7, 0.9, 2.0, cx - 0.6 + dx, 0.45, tz, dikeMat), false));
        add(cyl(0.16, 0.16, 1.1, cx - 0.6 + tankLen / 2 + 0.5, 0.8, tz, steelMat(), 10), false);
      });
      // 装车鹤位 + 安全阀小体量示意
      add(box(1.4, 0.25, 3.2, a.x + a.w - 1.6, 0.12, cz, dikeMat), false);
      const psv = assetByTag('PSV-501');
      if (psv) add(cyl(0.32, 0.4, 1.5, a.x + 1.6, 0.75, a.z + 1.6, steelMat(), 12), true, psv);
    } else if (kind === 'electrolysis') {
      // 长厂房 + 屋顶天窗带 + 整流变压器附属
      const hall = add(box(a.w, a.h * 0.72, a.d, cx, a.h * 0.36, cz, wallMat()), true);
      const roof = add(box(a.w + 0.3, 0.35, a.d + 0.3, cx, a.h * 0.72 + 0.18, cz, roofMat()), false);
      const r101 = assetByTag('R-101A');
      if (r101) {
        // 电解槽列示意（厂房南侧一排槽体，可点进 R-101A 档案）
        for (let i = 0; i < 6; i++) {
          add(box(1.7, 1.5, 1.15, a.x + 2.2 + i * 2.0, 0.75, a.z + a.d + 0.9, steelMat()), true, r101);
        }
      }
      [-3, 0, 3].forEach(dx => add(box(1.6, 1.7, 1.4, cx + dx, 0.85, a.z + a.d + 2.2, roofMat()), false));
    } else if (kind === 'chlorine') {
      add(box(a.w * 0.52, a.h, a.d * 0.8, a.x + a.w * 0.28, a.h / 2, cz, wallMat()), true);
      add(box(a.w * 0.56, 0.3, a.d * 0.86, a.x + a.w * 0.28, a.h + 0.15, cz, roofMat()), false);
      // 洗涤/干燥塔（竖直圆柱+平台环）与卧式冷却器
      [[a.x + a.w * 0.72, a.z + 2.2], [a.x + a.w * 0.85, a.z + 2.2]].forEach(p => {
        add(cyl(0.85, 0.95, a.h + 1.6, p[0], (a.h + 1.6) / 2, p[1], steelMat(), 20), true, assetByTag('PL-CL2-01'));
        add(cyl(1.15, 1.15, 0.18, p[0], a.h * 0.62, p[1], roofMat(), 20), false);
      });
      const cooler = cyl(0.8, 0.8, 3.6, a.x + a.w * 0.78, 1.15, a.z + a.d - 1.8, steelMat(), 18);
      cooler.rotation.z = Math.PI / 2;
      add(cooler, true, assetByTag('E-301A'));
      const comp = assetByTag('C-301A');
      if (comp) add(box(2.4, 1.5, 1.6, a.x + a.w * 0.8, 0.75, a.z + a.d - 3.6, wallMat()), true, comp);
    } else if (kind === 'utilities') {
      // 冷却塔（上收圆台 + 风机环）
      const ct = assetByTag('CT-01A');
      add(cyl(1.7, 2.7, a.h + 1.8, a.x + 3.2, (a.h + 1.8) / 2, cz - 1.2, wallMat(), 24), true, ct);
      add(cyl(2.85, 2.85, 0.5, a.x + 3.2, 0.25, cz - 1.2, roofMat(), 24), false);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.16, 10, 28), roofMat());
      ring.rotation.x = Math.PI / 2; ring.position.set(a.x + 3.2, a.h + 1.85, cz - 1.2);
      add(ring, false);
      // 变压器与附属箱体
      const tr = assetByTag('TR-01');
      add(box(2.6, 1.9, 1.8, a.x + a.w * 0.68, 0.95, cz - 1.4, roofMat()), true, tr);
      add(box(3.4, 1.1, 2.2, a.x + a.w * 0.7, 0.55, cz + 1.8, wallMat()), false);
    } else if (kind === 'warehouse') {
      add(box(a.w, a.h, a.d, cx, a.h / 2, cz, wallMat()), true);
      add(box(a.w + 0.4, 0.3, a.d + 0.4, cx, a.h + 0.15, cz, roofMat()), false);
      add(box(a.w * 0.7, 0.18, 1.6, cx, a.h * 0.55, a.z + a.d + 0.8, roofMat()), false); // 装车棚
      for (let i = 0; i < 5; i++) add(box(1.5, 0.9, 1.1, a.x + 2 + i * 2.0, 0.45, a.z + a.d + 2.0, steelMat()), false);
    } else if (kind === 'office') {
      add(box(a.w, a.h, a.d, cx, a.h / 2, cz, wallMat()), true);
      add(box(a.w + 0.3, 0.3, a.d + 0.3, cx, a.h + 0.15, cz, roofMat()), false);
      const winMat = new THREE.MeshStandardMaterial({ color: 0x54708f, roughness: 0.35, metalness: 0.3 });
      for (let i = 0; i < 2; i++) add(box(a.w * 0.86, 0.7, 0.08, cx, a.h * (0.35 + i * 0.32), a.z + a.d + 0.03, winMat), false);
    } else {
      // generic 回退：中性体量块（旧数据/未知 kind 仍可用）
      const m = add(box(a.w, a.h, a.d, cx, a.h / 2, cz, wallMat()), true);
      add(box(a.w * 0.66, 0.22, a.d * 0.2, cx, a.h + 0.11, cz, roofMat()), false);
      void m;
    }

    // 风险表达②：屋顶状态条（位置取本区最高点近似）
    const barY = (kind === 'tankfarm' ? 3.4 : kind === 'chlorine' ? a.h + 1.9 : a.h + 0.45);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(a.w * 0.62, 0.22, 0.5),
      new THREE.MeshBasicMaterial({ color: pal.color }));
    bar.position.set(cx, barY, cz);
    bar.userData.area = a;
    group.add(bar);
    refs.set(a.code, { foot, bar });

    const el = document.createElement('div');
    el.className = 'area-tag';
    el.innerHTML = `${a.name}<small style="color:${'#' + pal.edge.toString(16).padStart(6, '0')}">${RISK_NAME[a.level]}</small>`;
    container.appendChild(el);
    labels.set(a.code, el);
    return pickables;
  }

  function buildAreas(list) {
    clearGroup();
    list.forEach(a => buildArea(a));
    const byCode = {}; list.forEach(a => { byCode[a.code] = a; });
    const pipeMat = new THREE.MeshStandardMaterial({ color: 0x5f8f7b, roughness: 0.5, metalness: 0.4 });
    function pipe(from, to, asset, y) {
      const pts = [new THREE.Vector3(from.x + from.w / 2, y, from.z + from.d / 2),
        new THREE.Vector3(from.x + from.w - 1, y, from.z + from.d / 2),
        new THREE.Vector3(to.x + 1, y, to.z + to.d / 2),
        new THREE.Vector3(to.x + to.w / 2, y, to.z + to.d / 2)];
      const curve = new THREE.CatmullRomCurve3(pts);
      const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.22, 10), pipeMat);
      m.userData.area = to;
      if (asset) m.userData.asset = asset;
      group.add(m); meshes.push(m);
      for (let i = 1; i <= 3; i++) {
        const p = curve.getPoint(i / 4);
        const post = cyl(0.09, 0.09, y, p.x, y / 2, p.z, pipeMat, 8);
        group.add(post);
      }
    }
    if (byCode.CL && byCode.LQ) pipe(byCode.CL, byCode.LQ, (byCode.CL.assets || []).find(x => x.tag === 'PL-CL2-01') || null, 2.4);
    if (byCode.DJ && byCode.CL) pipe(byCode.DJ, byCode.CL, null, 2.0);
  }

  function update(list) {
    list.forEach(a => {
      const pal = PALETTE[a.level] || PALETTE[4];
      const ref = refs.get(a.code);
      if (ref) { ref.foot.material.color.setHex(pal.color); ref.bar.material.color.setHex(pal.color); }
      meshes.forEach(m => { if (m.userData.area && m.userData.area.code === a.code) m.userData.area = a; });
      const el = labels.get(a.code);
      if (el) el.innerHTML = `${a.name}<small style="color:${'#' + pal.edge.toString(16).padStart(6, '0')}">${RISK_NAME[a.level]}</small>`;
    });
  }

  /* ---------- 交互（旋转/平移/缩放/双指/键盘/悬停/点选） ---------- */
  const el = renderer.domElement;
  const pointers = new Map();
  let moved = 0, pinchDist = 0, panMode = false;
  const raycaster = new THREE.Raycaster();
  const mouse = new THREE.Vector2();

  function setEmissive(mesh, hex) {
    if (!mesh || !mesh.material || !('emissive' in mesh.material)) return;
    mesh.material.emissive.setHex(hex);
  }
  function pickAt(clientX, clientY) {
    const r = el.getBoundingClientRect();
    mouse.x = ((clientX - r.left) / r.width) * 2 - 1;
    mouse.y = -((clientY - r.top) / r.height) * 2 + 1;
    raycaster.setFromCamera(mouse, camera);
    return raycaster.intersectObjects(meshes, false)[0] || null;
  }
  function panBy(dx, dy) {
    const k = state.radius * 0.0016;
    const fwd = new THREE.Vector3();
    camera.getWorldDirection(fwd);
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    const up = new THREE.Vector3().crossVectors(right, fwd).normalize();
    state.target.addScaledVector(right, -dx * k).addScaledVector(up, dy * k);
  }
  function onDown(e) {
    el.setPointerCapture && el.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved = 0;
    panMode = e.button === 2 || e.button === 1 || e.ctrlKey || e.metaKey;
    if (pointers.size === 2) {
      const p = [...pointers.values()];
      pinchDist = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
    }
  }
  function onMove(e) {
    if (!pointers.has(e.pointerId)) {
      // 悬停高亮（无按键时）
      if (pointers.size === 0) {
        const hit = pickAt(e.clientX, e.clientY);
        const m = hit ? hit.object : null;
        if (m !== hovered) {
          if (hovered && hovered !== selected) setEmissive(hovered, 0x000000);
          hovered = m;
          if (hovered && hovered !== selected) setEmissive(hovered, 0x2b2b2b);
          el.style.cursor = hovered ? 'pointer' : 'grab';
        }
      }
      return;
    }
    const prev = pointers.get(e.pointerId);
    const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved += Math.abs(dx) + Math.abs(dy);
    if (pointers.size === 2) {
      const p = [...pointers.values()];
      const d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      if (pinchDist > 0 && d > 0) state.radius = Math.max(18, Math.min(130, state.radius * (pinchDist / d)));
      pinchDist = d;
      return;
    }
    if (panMode) { panBy(dx, dy); return; }
    state.theta -= dx * 0.0062;
    state.phi = Math.max(0.18, Math.min(1.42, state.phi - dy * 0.0042));
  }
  function onUp(e) {
    const wasSingle = pointers.size === 1 && pointers.has(e.pointerId);
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinchDist = 0;
    if (wasSingle && moved < 6 && !panMode) {
      const hit = pickAt(e.clientX, e.clientY);
      if (hit) {
        if (selected && selected !== hit.object) setEmissive(selected, 0x000000);
        selected = hit.object;
        setEmissive(selected, 0x3d3d3d);
        if (hit.object.userData.asset && onAssetSelect) onAssetSelect(hit.object.userData.asset, hit.object.userData.area);
        else if (onSelect) onSelect(hit.object.userData.area);
      }
    }
    if (!pointers.size) panMode = false;
  }
  function onWheel(e) {
    e.preventDefault();
    state.radius = Math.max(18, Math.min(130, state.radius * (1 + e.deltaY * 0.0012)));
  }
  function onCtx(e) { e.preventDefault(); }
  function onKey(e) {
    const step = 0.14;
    let used = true;
    if (e.key === 'ArrowLeft') state.theta += step;
    else if (e.key === 'ArrowRight') state.theta -= step;
    else if (e.key === 'ArrowUp') state.phi = Math.max(0.18, state.phi - 0.09);
    else if (e.key === 'ArrowDown') state.phi = Math.min(1.42, state.phi + 0.09);
    else if (e.key === '+' || e.key === '=') state.radius = Math.max(18, state.radius * 0.9);
    else if (e.key === '-' || e.key === '_') state.radius = Math.min(130, state.radius * 1.1);
    else if (e.key === 'w' || e.key === 'W') state.target.z -= 1.6;
    else if (e.key === 's' || e.key === 'S') state.target.z += 1.6;
    else if (e.key === 'a' || e.key === 'A') state.target.x -= 1.6;
    else if (e.key === 'd' || e.key === 'D') state.target.x += 1.6;
    else used = false;
    if (used) e.preventDefault();
  }
  el.addEventListener('pointerdown', onDown);
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointercancel', onUp);
  el.addEventListener('wheel', onWheel, { passive: false });
  el.addEventListener('contextmenu', onCtx);
  el.addEventListener('keydown', onKey);

  let raf = 0;
  const v3 = new THREE.Vector3();
  function loop() {
    raf = requestAnimationFrame(loop);
    const w = W(), h = H();
    const sp = Math.sin(state.phi), cp = Math.cos(state.phi);
    camera.position.set(
      state.target.x + state.radius * sp * Math.sin(state.theta),
      state.target.y + state.radius * cp,
      state.target.z + state.radius * sp * Math.cos(state.theta)
    );
    camera.lookAt(state.target);
    renderer.render(scene, camera);
    meshes.forEach(m => {
      const a = m.userData.area;
      if (!a) return;
      const tag = labels.get(a.code);
      if (!tag || m !== meshes.find(x => x.userData.area && x.userData.area.code === a.code)) return;
      v3.set(a.x + a.w / 2, (a.kind === 'chlorine' ? a.h + 2.4 : a.h + 1.2), a.z + a.d / 2).project(camera);
      tag.style.left = ((v3.x * 0.5 + 0.5) * w) + 'px';
      tag.style.top = ((-v3.y * 0.5 + 0.5) * h) + 'px';
      tag.style.display = v3.z < 1 ? 'block' : 'none';
    });
  }

  // 初始拼装（buildAreas 在下方定义后调用一次）
  buildAreas(areas);
  loop();

  let ro = null;
  if (window.ResizeObserver) {
    ro = new ResizeObserver(() => {
      renderer.setSize(W(), H());
      camera.aspect = W() / H();
      camera.updateProjectionMatrix();
    });
    ro.observe(container);
  }

  function dispose() {
    cancelAnimationFrame(raf);
    if (ro) ro.disconnect();
    el.removeEventListener('pointerdown', onDown);
    el.removeEventListener('pointermove', onMove);
    el.removeEventListener('pointerup', onUp);
    el.removeEventListener('pointercancel', onUp);
    el.removeEventListener('wheel', onWheel);
    el.removeEventListener('contextmenu', onCtx);
    el.removeEventListener('keydown', onKey);
    clearGroup();
    if (modelGroup) { scene.remove(modelGroup); modelGroup = null; }
    renderer.dispose();
    if (el.parentNode) el.parentNode.removeChild(el);
  }

  return {
    update, dispose,
    reset() { state.theta = INIT.theta; state.phi = INIT.phi; state.radius = INIT.radius; state.target.copy(INIT.target); },
    /* P2：加载可选 glTF 白模（有 modelUrl 文件时叠加/替换，失败静默回退程序化厂区） */
    async loadModel(url) {
      if (!url) return false;
      try {
        const mod = await import('../vendor/GLTFLoader.js');
        const loader = new mod.GLTFLoader();
        const gltf = await loader.loadAsync(url);
        if (modelGroup) scene.remove(modelGroup);
        modelGroup = gltf.scene;
        scene.add(modelGroup);
        return true;
      } catch (e) {
        console.warn('glTF 模型加载失败，已回退程序化厂区:', e);
        return false;
      }
    },
  };
}
