// A usina construída em código, em metros, no visual de uma maquete de estudo: caldeira aquatubular tipo D (casco
// grafite, tambor de vapor com a água dentro, tambor de lama, feixe de convecção, parede d'água em D, superaquecedor em
// serpentina, queimador com a chama, chaminé), a linha de vapor principal com a válvula de bloqueio e a de controle, a
// turbina de 7 estágios com as pás crescendo do Curtis ao último estágio (alturas de ciclo.js), mancais, regulador,
// acoplamento, o gerador de 2 polos, o condensador com o feixe de tubos, a bomba de alimentação e o fluxo do fluido
// como partículas que andam pelos tubos. update(s) posiciona tudo para um estado.
import * as THREE from 'three';
import {AX, BOIL, COND, GEN, NST, PUMP, SHAFT, STAGES, VALVE, X_EXH} from './ciclo.js';

const V3 = THREE.Vector3;
const TAU = Math.PI * 2;
const frac = (x) => x - Math.floor(x);
const hash = (n) => frac(Math.sin(n * 127.1 + 311.7) * 43758.5453);

// um caminho de tubo: retas com curvas de raio br nos cantos
export function pathOf(pts, br = 0.28) {
  const P = pts.map((p) => new V3(...p));
  const cp = new THREE.CurvePath();
  let cur = P[0].clone();
  for (let i = 1; i < P.length; i++) {
    const a = P[i];
    if (i < P.length - 1) {
      const din = a.clone().sub(P[i - 1]);
      const lin = din.length();
      din.normalize();
      const dout = P[i + 1].clone().sub(a);
      const lout = dout.length();
      dout.normalize();
      const r = Math.min(br, lin * 0.45, lout * 0.45);
      const p0 = a.clone().addScaledVector(din, -r);
      const p1 = a.clone().addScaledVector(dout, r);
      if (cur.distanceTo(p0) > 1e-4) cp.add(new THREE.LineCurve3(cur, p0));
      cp.add(new THREE.QuadraticBezierCurve3(p0, a.clone(), p1));
      cur = p1;
    } else cp.add(new THREE.LineCurve3(cur, a.clone()));
  }
  return cp;
}
const sample = (curve, n = 320) => {
  const a = new Float32Array((n + 1) * 3);
  for (let i = 0; i <= n; i++) {
    const p = curve.getPointAt(i / n);
    a.set([p.x, p.y, p.z], i * 3);
  }
  return {a, n, len: curve.getLength()};
};
const at = (s, u, out) => {
  const f = Math.min(0.99999, Math.max(0, u)) * s.n;
  const i = Math.floor(f);
  const k = f - i;
  const a = s.a;
  out.set(a[i * 3] + (a[i * 3 + 3] - a[i * 3]) * k, a[i * 3 + 1] + (a[i * 3 + 4] - a[i * 3 + 1]) * k, a[i * 3 + 2] + (a[i * 3 + 5] - a[i * 3 + 2]) * k);
  return out;
};

// uma pá: placa fina, torcida da base à ponta (o ângulo de montagem muda com o raio)
function bladeGeo(chord, h, thick, stagger, twist) {
  const g = new THREE.BoxGeometry(chord, h, thick, 1, 6, 1);
  g.translate(0, h / 2, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const a = stagger + twist * (y / h - 0.5);
    const x = p.getX(i);
    const z = p.getZ(i);
    // curvatura do perfil: a placa arqueia um pouco
    const zc = z + 0.18 * chord * (1 - (2 * x / chord) ** 2);
    p.setXYZ(i, x * Math.cos(a) - zc * Math.sin(a), y, x * Math.sin(a) + zc * Math.cos(a));
  }
  g.computeVertexNormals();
  return g;
}
// uma fileira de pás em volta do eixo x, base no raio r0; arc: fração da volta (admissão parcial), a0: início
function ring(geo, mat, n, x, r0, arc = 1, a0 = 0) {
  const cnt = Math.max(1, Math.round(n * arc));
  const m = new THREE.InstancedMesh(geo, mat, cnt);
  const q = new THREE.Quaternion();
  const M = new THREE.Matrix4();
  for (let j = 0; j < cnt; j++) {
    const a = a0 + (j / n) * TAU;
    q.setFromAxisAngle(new V3(1, 0, 0), a);
    M.compose(new V3(x, r0 * Math.cos(a), r0 * Math.sin(a)), q, new V3(1, 1, 1));
    m.setMatrixAt(j, M);
  }
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
const alongX = (g) => g.rotateZ(-Math.PI / 2);

export function buildPlant() {
  const root = new THREE.Group();
  const phys = (o) => new THREE.MeshPhysicalMaterial(o);
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const M = {
    shell: std({color: '#25282d', roughness: 0.34, metalness: 0.3, side: THREE.DoubleSide}),
    dark: std({color: '#1c1e22', roughness: 0.46, metalness: 0.25}),
    steel: std({color: '#c9ccd1', roughness: 0.32, metalness: 1, envMapIntensity: 0.8}),
    blade: std({color: '#d6d9dd', roughness: 0.28, metalness: 1, envMapIntensity: 0.9, side: THREE.DoubleSide}),
    stator: std({color: '#8d939b', roughness: 0.4, metalness: 0.9, side: THREE.DoubleSide}),
    tube: std({color: '#5b6169', roughness: 0.5, metalness: 0.7}),
    lag: std({color: '#d5d3cd', roughness: 0.62, metalness: 0.1, envMapIntensity: 0.5}),
    copper: std({color: '#b8794a', roughness: 0.35, metalness: 0.9}),
    refr: std({color: '#a39283', roughness: 0.9, metalness: 0}),
    conc: std({color: '#99948c', roughness: 0.92, metalness: 0}),
    sh: std({color: '#7d6a5c', roughness: 0.45, metalness: 0.8}),
    glass: phys({color: '#ffffff', roughness: 0.06, metalness: 0, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.4}),
    water: phys({color: '#3d8fe0', roughness: 0.1, metalness: 0, transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide}),
    red: new THREE.MeshBasicMaterial({color: '#e3172c', transparent: true, opacity: 0.9, depthWrite: false}),
  };
  const add = (parent, geo, mat, cast = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const box = (parent, mat, x0, x1, y0, y1, z0, z1) => {
    const m = add(parent, new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    return m;
  };
  const cylX = (parent, mat, r, x0, x1, y, z, seg = 40, open = false) => {
    const m = add(parent, alongX(new THREE.CylinderGeometry(r, r, x1 - x0, seg, 1, open)), mat);
    m.position.set((x0 + x1) / 2, y, z);
    return m;
  };
  const pipe = (parent, mat, pts, r, br = 0.28) => {
    const c = pathOf(pts, br);
    add(parent, new THREE.TubeGeometry(c, Math.max(24, Math.round(c.getLength() * 14)), r, 14, false), mat);
    return c;
  };
  // grupos por componente: o isolamento mostra um só
  const G = {};
  for (const k of ['caldeira', 'superaq', 'valvula', 'turbina', 'gerador', 'condensador', 'bomba', 'base']) {
    G[k] = new THREE.Group();
    root.add(G[k]);
  }

  // ------------------------------------------------------------ planos de corte (seção): cada casco no seu
  const CL = {
    boil: new THREE.Plane(new V3(0, 0, -1), BOIL.z + 0.95),
    drum: new THREE.Plane(new V3(0, 0, -1), BOIL.z + BOIL.zC),
    tg: new THREE.Plane(new V3(0, 0, -1), 0),
  };
  // os cascos: cada um com seu material (para o plano dele) e o gêmeo de vidro
  const shells = [];
  const shellMat = {};
  const shellOf = (plane, base = M.shell) => {
    const key = plane + base.uuid;
    if (!shellMat[key]) {
      const m = base.clone();
      m.userData.plane = plane;
      shellMat[key] = m;
    }
    return shellMat[key];
  };
  const shell = (mesh, plane, base) => {
    mesh.material = shellOf(plane, base);
    mesh.userData.solid = mesh.material;
    shells.push(mesh);
    return mesh;
  };
  // peças internas cortadas junto (paredes de tubos, estatores): só ganham o plano na seção
  const cutMats = new Map();
  const cutOf = (plane, base) => {
    const key = plane + base.uuid;
    if (!cutMats.has(key)) {
      const m = base.clone();
      m.userData.plane = plane;
      cutMats.set(key, m);
    }
    return cutMats.get(key);
  };

  // ============================================================ CALDEIRA
  const B = BOIL;
  const zD = B.z + B.zC; // tambores
  const zF = B.z + B.zF; // fornalha
  const zS = B.z + 0.02; // superaquecedor
  const cald = G.caldeira;
  // casco: caixa com teto, aberto pela seção
  shell(box(cald, M.shell, B.x0, B.x1, B.bot, B.top, B.z - B.half, B.z + B.half), 'boil');
  // base de concreto
  box(G.base, M.conc, B.x0 - 0.1, B.x1 + 0.1, 0, B.bot, B.z - B.half - 0.1, B.z + B.half + 0.1);
  // tambor de vapor (com a água dentro) e tambor de lama
  const DL = [B.x0 - 0.25, B.x1 + 0.25];
  shell(cylX(cald, M.shell, B.drumR, DL[0], DL[1], B.drumY, zD, 48), 'drum', M.dark);
  for (const x of DL) {
    const cap = add(cald, new THREE.SphereGeometry(B.drumR, 32, 16, 0, TAU, 0, Math.PI / 2), M.dark);
    cap.rotation.z = x < -6 ? Math.PI / 2 : -Math.PI / 2;
    cap.scale.set(1, 0.45, 1);
    cap.position.set(x, B.drumY, zD);
    shell(cap, 'drum', M.dark);
  }
  {
    // a água: o segmento do círculo abaixo do nível, extrudado ao longo do tambor
    const lvl = 0.05;
    const r = B.drumR - 0.03;
    const a0 = Math.asin(lvl / r);
    const s = new THREE.Shape();
    s.absarc(0, 0, r, a0, Math.PI - a0, true);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {depth: DL[1] - DL[0] - 0.1, bevelEnabled: false, curveSegments: 32});
    g.rotateY(Math.PI / 2);
    const w = add(cald, g, M.water, false);
    w.position.set(DL[0] + 0.05, B.drumY, zD);
    w.renderOrder = 2;
  }
  shell(cylX(cald, M.shell, B.mudR, DL[0] + 0.3, DL[1] - 0.3, B.mudY, zD, 32), 'drum', M.dark);
  // feixe de convecção: 4 fileiras de tubos retos entre os tambores
  {
    const xs = [];
    for (let x = B.x0 + 0.45; x < B.x1 - 0.35; x += 0.13) xs.push(x);
    const rows = [-0.21, -0.07, 0.07, 0.21];
    const L = B.drumY - B.mudY;
    const g = new THREE.CylinderGeometry(0.03, 0.03, L, 8);
    const m = new THREE.InstancedMesh(g, M.tube, xs.length * rows.length);
    const T = new THREE.Matrix4();
    let k = 0;
    for (const x of xs) for (const dz of rows) m.setMatrixAt(k++, T.makeTranslation(x, (B.drumY + B.mudY) / 2, zD + dz));
    m.castShadow = true;
    m.receiveShadow = true;
    cald.add(m);
  }
  // parede d'água em D: do tambor de vapor, pelo teto da fornalha, desce a parede da frente, volta pelo piso ao de lama
  {
    const zw = B.z + 1.2;
    const c = pathOf(
      [
        [0, B.drumY + 0.25, zD + 0.25],
        [0, B.top - 0.18, zD + 0.6],
        [0, B.top - 0.18, zw],
        [0, B.bot + 0.22, zw],
        [0, B.bot + 0.22, zD + 0.45],
        [0, B.mudY, zD + 0.2],
      ],
      0.3,
    );
    const g = new THREE.TubeGeometry(c, 80, 0.032, 8, false);
    const xs = [];
    for (let x = B.x0 + 0.2; x < B.x1 - 0.15; x += 0.11) xs.push(x);
    const m = new THREE.InstancedMesh(g, cutOf('boil', M.tube), xs.length);
    const T = new THREE.Matrix4();
    xs.forEach((x, i) => m.setMatrixAt(i, T.makeTranslation(x, 0, 0)));
    m.castShadow = true;
    m.receiveShadow = true;
    cald.add(m);
  }
  // piso refratário da fornalha e o queimador com a caixa de ar e o ventilador
  box(cald, M.refr, B.x0 + 0.05, B.x1 - 0.05, B.bot, B.bot + 0.12, zD + 0.4, B.z + 1.28);
  const burnerY = 2.45;
  cylX(cald, M.dark, 0.36, B.x0 - 0.38, B.x0 + 0.02, burnerY, zF + 0.1, 32);
  box(cald, M.shell, B.x0 - 0.95, B.x0 - 0.38, burnerY - 0.55, burnerY + 0.55, zF - 0.45, zF + 0.65);
  {
    const fan = add(cald, new THREE.CylinderGeometry(0.62, 0.62, 0.42, 40), M.dark);
    fan.rotation.x = Math.PI / 2;
    fan.position.set(B.x0 - 0.72, 0.95, zF + 0.1);
    box(cald, M.dark, B.x0 - 0.86, B.x0 - 0.58, 1.5, burnerY - 0.5, zF - 0.1, zF + 0.3);
    cylX(cald, M.steel, 0.2, B.x0 - 0.72, B.x0 - 0.12, 0.95, zF + 0.1 - 0.6, 24);
  }
  // a chama: três cones aninhados saindo do queimador
  const flame = new THREE.Group();
  flame.position.set(B.x0 + 0.05, burnerY, zF + 0.1);
  cald.add(flame);
  const fireMat = [
    new THREE.MeshBasicMaterial({color: '#ff5a1a', transparent: true, opacity: 0.55, depthWrite: false}),
    new THREE.MeshBasicMaterial({color: '#ff8a2a', transparent: true, opacity: 0.7, depthWrite: false}),
    new THREE.MeshBasicMaterial({color: '#ffd36a', transparent: true, opacity: 0.85, depthWrite: false}),
  ];
  const cones = [0.42, 0.3, 0.17].map((r, i) => {
    const g = new THREE.ConeGeometry(r, 1, 28, 1, true);
    g.translate(0, -0.5, 0);
    g.rotateZ(Math.PI / 2);
    const m = new THREE.Mesh(g, fireMat[i]);
    m.renderOrder = 4 + i;
    flame.add(m);
    return m;
  });
  // chaminé: duto de saída no teto, sobre o feixe, e a chaminé
  const stackX = B.x1 - 0.55;
  box(cald, M.shell, stackX - 0.42, stackX + 0.42, B.top, B.top + 0.45, zD - 0.42, zD + 0.42);
  {
    const s = add(cald, new THREE.CylinderGeometry(0.34, 0.38, 2.6, 36), M.dark);
    s.position.set(stackX, B.top + 0.45 + 1.3, zD);
    const lip = add(cald, new THREE.TorusGeometry(0.35, 0.035, 8, 36), M.steel);
    lip.rotation.x = Math.PI / 2;
    lip.position.set(stackX, B.top + 0.45 + 2.6, zD);
  }

  // ============================================================ SUPERAQUECEDOR: três serpentinas penduradas
  const SH = {x0: B.x0 + 1.55, n: 12, dx: 0.27, yTop: B.top - 0.55, yBot: 1.85};
  const shPath = (dz) => {
    const pts = [];
    for (let j = 0; j < SH.n; j++) {
      const x = SH.x0 + j * SH.dx;
      pts.push([x, SH.yTop, zS + dz], [x, SH.yBot, zS + dz], [x + SH.dx / 2, SH.yBot, zS + dz], [x + SH.dx / 2, SH.yTop, zS + dz]);
    }
    return pts;
  };
  for (const dz of [-0.13, 0, 0.13]) pipe(G.superaq, M.sh, shPath(dz), 0.03, 0.06);
  // coletores de entrada e saída
  const shOutX = SH.x0 + (SH.n - 0.5) * SH.dx;
  cylX(G.superaq, M.lag, 0.08, SH.x0 - 0.1, SH.x0 + 0.1, SH.yTop + 0.08, zS, 20);
  const hdrIn = add(G.superaq, new THREE.CylinderGeometry(0.075, 0.075, 0.42, 20), M.lag);
  hdrIn.rotation.x = Math.PI / 2;
  hdrIn.position.set(SH.x0, SH.yTop + 0.08, zS);
  const hdrOut = add(G.superaq, new THREE.CylinderGeometry(0.085, 0.085, 0.42, 20), M.lag);
  hdrOut.rotation.x = Math.PI / 2;
  hdrOut.position.set(shOutX, SH.yTop + 0.08, zS);
  // do tambor ao coletor de entrada: vapor saturado
  const satPts = [
    [SH.x0 - 0.35, B.drumY + 0.2, zD],
    [SH.x0 - 0.35, B.top - 0.12, zD],
    [SH.x0 - 0.35, B.top - 0.12, zS],
    [SH.x0, B.top - 0.12, zS],
    [SH.x0, SH.yTop + 0.08, zS],
  ];
  pipe(G.superaq, M.lag, satPts, 0.07, 0.15);

  // ============================================================ LINHA DE VAPOR E VÁLVULAS
  const vg = G.valvula;
  const zMain = B.z + 0.25;
  const mainPts = [
    [shOutX, SH.yTop + 0.08, zS],
    [shOutX, SH.yTop + 0.08, zMain],
    [shOutX, 5.95, zMain],
    [VALVE.x, 5.95, zMain],
    [VALVE.x, 5.95, -0.9],
    [VALVE.x, VALVE.y, -0.9],
    [VALVE.x, VALVE.y, -0.26],
  ];
  pipe(vg, M.lag, mainPts, 0.11, 0.42);
  // válvula de bloqueio: corpo e volante, no tubo que desce
  {
    const body = add(vg, new THREE.SphereGeometry(0.2, 24, 16), M.dark);
    body.position.set(VALVE.x, 5.05, -0.9);
    body.scale.set(1, 1.15, 1);
    for (const y of [4.82, 5.28]) {
      const f = add(vg, new THREE.CylinderGeometry(0.17, 0.17, 0.05, 24), M.steel);
      f.position.set(VALVE.x, y, -0.9);
    }
    const st = add(vg, new THREE.CylinderGeometry(0.025, 0.025, 0.5, 10), M.steel);
    st.rotation.z = Math.PI / 2;
    st.position.set(VALVE.x - 0.33, 5.05, -0.9);
    const hw = add(vg, new THREE.TorusGeometry(0.16, 0.02, 8, 32), M.dark);
    hw.rotation.y = Math.PI / 2;
    hw.position.set(VALVE.x - 0.58, 5.05, -0.9);
  }
  // válvula de controle: a caixa de vapor sobre a turbina, o obturador dentro, a haste e o servomotor
  const chest = shell(add(vg, new THREE.SphereGeometry(0.3, 32, 20), M.shell), 'tg');
  chest.position.set(VALVE.x, VALVE.y, 0);
  chest.scale.set(1.15, 0.95, 1);
  const neck = add(vg, new THREE.CylinderGeometry(0.13, 0.17, VALVE.y - AX.y - 0.35, 24), M.dark);
  neck.position.set(VALVE.x, (VALVE.y + AX.y + 0.35) / 2 - 0.02, 0);
  const plugG = new THREE.Group();
  plugG.position.set(VALVE.x, VALVE.y, 0);
  vg.add(plugG);
  {
    const plug = add(plugG, new THREE.SphereGeometry(0.11, 24, 12, 0, TAU, Math.PI / 2, Math.PI / 2), M.steel);
    plug.position.y = -0.06;
    const seat = add(vg, new THREE.TorusGeometry(0.1, 0.025, 10, 28), M.dark);
    seat.rotation.x = Math.PI / 2;
    seat.position.set(VALVE.x, VALVE.y - 0.17, 0);
    const stem = add(plugG, new THREE.CylinderGeometry(0.025, 0.025, 0.95, 12), M.steel);
    stem.position.y = 0.42;
    const yoke = add(plugG, new THREE.CylinderGeometry(0.06, 0.06, 0.04, 16), M.steel);
    yoke.position.y = 0.66;
  }
  {
    // servomotor: um cilindro hidráulico sobre colunas
    for (const dx of [-0.13, 0.13]) {
      const c = add(vg, new THREE.CylinderGeometry(0.022, 0.022, 0.55, 8), M.steel);
      c.position.set(VALVE.x + dx, VALVE.y + 0.5, 0);
    }
    const servo = add(vg, new THREE.CylinderGeometry(0.15, 0.15, 0.34, 28), M.dark);
    servo.position.set(VALVE.x, VALVE.y + 0.95, 0);
  }

  // ============================================================ TURBINA
  const tg = G.turbina;
  const ST = STAGES;
  const last = ST[NST - 1];
  // perfil da carcaça: entra pela gaxeta, acompanha a ponta das pás, abre na caixa de escape, fecha na gaxeta traseira
  const prof = [[0.2, -2.38], [0.3, -2.33], [0.44, -2.26]];
  for (const s of ST) prof.push([s.rTip + 0.075, s.xN - 0.02], [s.rTip + 0.075, (s.xR2 ?? s.xR) + 0.03]);
  prof.push([last.rTip + 0.09, X_EXH], [0.8, X_EXH + 0.08], [0.82, X_EXH + 0.38], [0.6, X_EXH + 0.5], [0.24, X_EXH + 0.58], [0.17, X_EXH + 0.66]);
  const lathe = (phi0) => {
    const g = new THREE.LatheGeometry(prof.map(([r, x]) => new THREE.Vector2(r, x)), 64, phi0, Math.PI);
    g.rotateZ(-Math.PI / 2);
    g.computeVertexNormals();
    return g;
  };
  const upper = new THREE.Group(); // a tampa: levanta no "abrir"
  tg.add(upper);
  const casUp = shell(add(upper, lathe(Math.PI), M.shell), 'tg');
  const casLo = shell(add(tg, lathe(0), M.shell), 'tg');
  casUp.position.y = AX.y;
  casLo.position.y = AX.y;
  // caixa de escape: desce até o condensador
  shell(box(tg, M.shell, X_EXH - 0.06, X_EXH + 0.48, COND.y + COND.r - 0.06, AX.y - 0.2, -0.78, 0.78), 'tg');
  // rotor: eixo, discos, pás com cinta, tudo num grupo que gira em x
  const rotor = new THREE.Group();
  rotor.position.y = AX.y;
  tg.add(rotor);
  const shaft = add(rotor, alongX(new THREE.CylinderGeometry(0.09, 0.09, SHAFT.x1 - SHAFT.x0, 32)), M.steel);
  shaft.position.x = (SHAFT.x0 + SHAFT.x1) / 2;
  // tambor do rotor entre os discos
  const drumR = add(rotor, alongX(new THREE.CylinderGeometry(0.2, 0.2, X_EXH - ST[0].xN + 0.05, 40)), M.steel);
  drumR.position.x = (X_EXH + ST[0].xN) / 2;
  // uma faixa vermelha no eixo para ver o giro
  const mark = add(rotor, alongX(new THREE.CylinderGeometry(0.093, 0.093, 0.05, 32, 1, true, 0, 0.9)), M.red);
  mark.position.x = -2.48;
  const discs = [];
  const bladeMats = [];
  const rows = [];
  ST.forEach((s, i) => {
    const rot = s.rows === 2 ? [s.xR, s.xR2] : [s.xR];
    const nB = Math.max(48, Math.round((TAU * s.rm) / (s.chord * 0.62)));
    for (const xr of rot) {
      const d = add(rotor, alongX(new THREE.CylinderGeometry(s.rHub, s.rHub, s.chord * 0.75, 56)), M.steel);
      d.position.x = xr;
      discs.push(d);
      const geo = bladeGeo(s.chord * 0.85, s.h, Math.max(0.005, s.chord * 0.1), 0.62, 0.55 * Math.min(1, s.h / 0.1));
      const m = ring(geo, M.blade, nB, xr, s.rHub);
      rotor.add(m);
      rows.push({m, i, kind: 'rotor'});
      bladeMats.push(m);
      // cinta nas pontas, até o 6º estágio (o último tem pás livres)
      if (i < NST - 1) {
        const band = add(rotor, alongX(new THREE.CylinderGeometry(s.rTip + 0.004, s.rTip + 0.004, s.chord * 0.95, 56, 1, true)), M.steel);
        band.position.x = xr;
      }
    }
    // estator: bocais em diafragmas, metade na tampa e metade na base; o Curtis tem bocais só em meio arco (admissão
    // parcial) e uma fileira reversora entre as duas rodas
    const sGeo = bladeGeo(s.chord * 0.85, s.h + 0.012, Math.max(0.005, s.chord * 0.12), -0.75, -0.3 * Math.min(1, s.h / 0.1));
    const nS = Math.max(40, Math.round((TAU * s.rm) / (s.chord * 0.7)));
    const stRows = s.rows === 2 ? [s.xN, s.xG] : [s.xN];
    stRows.forEach((xs, k) => {
      const arc = s.pa < 1 && k === 0 ? s.pa : 1;
      for (const grp of [upper, tg]) {
        // a metade de cima (y > 0) vai na tampa; ângulos com cos > 0 apontam para +y
        const realA0 = grp === upper ? -Math.PI / 2 : Math.PI / 2;
        const half = arc >= 1 ? 0.5 : arc * 0.5;
        const m = ring(sGeo, cutOf('tg', M.stator), nS, xs, s.rHub - 0.006, half, realA0 + (arc < 1 ? Math.PI * (0.5 - half) : 0));
        m.position.y = AX.y;
        grp.add(m);
        rows.push({m, i, kind: 'stator'});
        // anel externo do diafragma
        const ringG = new THREE.CylinderGeometry(s.rTip + 0.07, s.rTip + 0.07, s.chord * 0.9, 48, 1, true, realA0 + Math.PI * 1.5, Math.PI);
        alongX(ringG);
        const dr = add(grp, ringG, cutOf('tg', M.stator));
        dr.position.set(xs, AX.y, 0);
      }
    });
  });
  // mancais, regulador e acoplamento
  const brg = (x, w, h) => {
    const b = box(tg, M.dark, x - w / 2, x + w / 2, 2.3, AX.y + h - 0.04, -0.2, 0.2);
    const cap = add(tg, alongX(new THREE.CylinderGeometry(0.2, 0.2, w * 0.9, 32, 1, false, Math.PI, Math.PI)), M.dark);
    cap.position.set(x, AX.y + h - 0.02, 0);
    cap.scale.set(1, 0.6, 1);
    return b;
  };
  brg(-2.6, 0.3, 0.1);
  brg(0.42, 0.3, 0.1);
  // caixa do regulador na frente
  box(tg, M.shell, -3.08, -2.76, 2.3, AX.y + 0.34, -0.26, 0.26);
  const coupling = new THREE.Group();
  coupling.position.set(0.92, AX.y, 0);
  tg.add(coupling);
  for (const dx of [-0.06, 0.06]) {
    const f = add(coupling, alongX(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 40)), M.steel);
    f.position.x = dx;
  }
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU;
    const b = add(coupling, alongX(new THREE.CylinderGeometry(0.022, 0.022, 0.28, 10)), M.dark);
    b.position.set(0, Math.cos(a) * 0.18, Math.sin(a) * 0.18);
  }

  // ============================================================ GERADOR
  const gen = G.gerador;
  shell(cylX(gen, M.shell, GEN.r, GEN.x0, GEN.x1, AX.y, 0, 64, true), 'tg');
  for (const x of [GEN.x0, GEN.x1]) {
    const sh = add(gen, alongX(new THREE.CylinderGeometry(GEN.r, GEN.r, 0.06, 64)), M.shell);
    sh.position.set(x, AX.y, 0);
    shell(sh, 'tg');
  }
  shell(box(gen, M.shell, GEN.x0 + 0.1, GEN.x1 - 0.1, 2.2, AX.y - 0.35, -0.82, 0.82), 'tg');
  // estator: bobinas fixas em volta, cortadas na seção
  {
    const n = 36;
    const g = new THREE.BoxGeometry(GEN.x1 - GEN.x0 - 0.35, 0.09, 0.05);
    const m = new THREE.InstancedMesh(g, cutOf('tg', M.copper), n);
    const q = new THREE.Quaternion();
    const T = new THREE.Matrix4();
    for (let j = 0; j < n; j++) {
      const a = (j / n) * TAU;
      q.setFromAxisAngle(new V3(1, 0, 0), a);
      T.compose(new V3((GEN.x0 + GEN.x1) / 2, AX.y + 0.6 * Math.cos(a), 0.6 * Math.sin(a)), q, new V3(1, 1, 1));
      m.setMatrixAt(j, T);
    }
    m.castShadow = true;
    gen.add(m);
    const core = add(gen, alongX(new THREE.CylinderGeometry(0.69, 0.69, GEN.x1 - GEN.x0 - 0.5, 64, 1, true)), cutOf('tg', M.tube));
    core.position.set((GEN.x0 + GEN.x1) / 2, AX.y, 0);
    core.material.side = THREE.DoubleSide;
  }
  const genRotor = new THREE.Group();
  genRotor.position.y = AX.y;
  gen.add(genRotor);
  {
    const body = add(genRotor, alongX(new THREE.CylinderGeometry(0.44, 0.44, GEN.x1 - GEN.x0 - 0.6, 56)), M.steel);
    body.position.x = (GEN.x0 + GEN.x1) / 2;
    // ranhuras com o enrolamento de campo, só nos dois polos
    for (let j = 0; j < 16; j++) {
      const a = (j / 16) * TAU;
      if (Math.abs(Math.sin(a)) < 0.3) continue;
      const s = add(genRotor, new THREE.BoxGeometry(GEN.x1 - GEN.x0 - 0.62, 0.035, 0.05), M.copper);
      s.position.set((GEN.x0 + GEN.x1) / 2, Math.cos(a) * 0.43, Math.sin(a) * 0.43);
      s.rotation.x = a;
    }
    for (const x of [GEN.x0 + 0.28, GEN.x1 - 0.28]) {
      const rr = add(genRotor, alongX(new THREE.CylinderGeometry(0.46, 0.46, 0.12, 48)), M.copper);
      rr.position.x = x;
      const fan = ring(new THREE.BoxGeometry(0.06, 0.14, 0.012).translate(0, 0.07, 0), M.steel, 18, x + (x < 2 ? -0.12 : 0.12), 0.46);
      genRotor.add(fan);
    }
  }
  // excitatriz no fim do eixo
  shell(cylX(gen, M.shell, 0.3, GEN.x1 + 0.15, GEN.x1 + 0.55, AX.y, 0, 40), 'tg');
  box(G.base, cutOf('tg', M.conc), GEN.x0 - 0.1, GEN.x1 + 0.65, 0, 2.2, -0.95, 0.95);

  // ============================================================ BASE: mesa de concreto do turbogerador
  for (const x of [-2.6, 0.42]) {
    for (const z of [-1.1, 1.1]) box(G.base, cutOf('tg', M.conc), x - 0.22, x + 0.22, 0, 2.0, z - 0.22, z + 0.22);
    box(G.base, cutOf('tg', M.conc), x - 0.25, x + 0.25, 2.0, 2.3, -1.32, 1.32);
  }
  for (const z of [-1.1, 1.1]) box(G.base, cutOf('tg', M.conc), -2.85, 0.67, 2.0, 2.3, z - 0.22, z + 0.22);
  // patas da carcaça sobre as vigas
  for (const z of [-1, 1]) {
    box(tg, M.dark, -2.3, -2.1, 2.3, AX.y - 0.05, z * 0.9 - 0.1, z * 0.9 + 0.1);
    box(tg, M.dark, X_EXH + 0.1, X_EXH + 0.4, 2.3, AX.y - 0.15, z * 0.95 - 0.1, z * 0.95 + 0.1);
  }

  // ============================================================ CONDENSADOR
  const cg = G.condensador;
  shell(cylX(cg, M.shell, COND.r, COND.x0, COND.x1, COND.y, 0, 64, true), 'tg');
  // caixas d'água nas pontas (duas passagens: entra embaixo, sai em cima, as duas na frente)
  for (const [x, s] of [[COND.x0, -1], [COND.x1, 1]]) {
    const cap = add(cg, new THREE.SphereGeometry(COND.r, 48, 16, 0, TAU, 0, Math.PI / 2), M.shell);
    cap.rotation.z = -s * Math.PI / 2;
    cap.scale.set(1, 0.32, 1);
    cap.position.set(x, COND.y, 0);
    shell(cap, 'tg');
  }
  {
    // o feixe de tubos: pacote hexagonal abaixo da entrada de vapor
    const pts = [];
    for (let y = -0.62; y <= 0.3; y += 0.085) {
      const off = Math.round((y + 0.62) / 0.085) % 2 ? 0.0425 : 0;
      for (let z = -0.62 + off; z <= 0.62; z += 0.085) if (y * y + z * z < 0.62 * 0.62 && !(y > 0.05 && Math.abs(z) < 0.12)) pts.push([y, z]);
    }
    const g = alongX(new THREE.CylinderGeometry(0.019, 0.019, COND.x1 - COND.x0, 8));
    const m = new THREE.InstancedMesh(g, M.copper, pts.length);
    const T = new THREE.Matrix4();
    pts.forEach(([y, z], i) => m.setMatrixAt(i, T.makeTranslation((COND.x0 + COND.x1) / 2, COND.y + y, z)));
    m.castShadow = true;
    cg.add(m);
    for (const x of [COND.x0 + 0.03, COND.x1 - 0.03]) {
      const plate = add(cg, alongX(new THREE.CylinderGeometry(COND.r - 0.01, COND.r - 0.01, 0.04, 56)), cutOf('tg', M.tube));
      plate.position.set(x, COND.y, 0);
    }
  }
  // poço de condensado e água de resfriamento (entra fria embaixo, sai morna em cima)
  const hot = add(cg, new THREE.CylinderGeometry(0.2, 0.2, 0.3, 28), M.dark);
  hot.position.set(-1.2, 0.2, 0.35);
  const cwIn = [[COND.x0 - 0.22, COND.y - 0.35, 0], [COND.x0 - 0.45, COND.y - 0.35, 0], [COND.x0 - 0.45, COND.y - 0.35, -2.3], [COND.x0 - 0.45, -0.2, -2.3]];
  const cwOut = [[COND.x0 - 0.45, -0.2, -2.0], [COND.x0 - 0.45, COND.y + 0.35, -2.0], [COND.x0 - 0.45, COND.y + 0.35, 0], [COND.x0 - 0.22, COND.y + 0.35, 0]];
  const cwMat = std({color: '#3b6e8f', roughness: 0.5, metalness: 0.4});
  const cIn = pipe(cg, cwMat, cwIn, 0.13, 0.3);
  const cOut = pipe(cg, cwMat, cwOut, 0.13, 0.3);

  // ============================================================ BOMBA DE ALIMENTAÇÃO E LINHA DE ÁGUA
  const pg = G.bomba;
  {
    const vol = add(pg, new THREE.CylinderGeometry(0.28, 0.28, 0.22, 36), M.dark);
    vol.rotation.x = Math.PI / 2;
    vol.position.set(PUMP.x, PUMP.y, PUMP.z);
    const mot = add(pg, new THREE.CylinderGeometry(0.22, 0.22, 0.55, 32), M.shell);
    mot.rotation.x = Math.PI / 2;
    mot.position.set(PUMP.x, PUMP.y, PUMP.z + 0.48);
    for (let k = 0; k < 10; k++) {
      const fin = add(pg, new THREE.TorusGeometry(0.225, 0.012, 6, 28), M.dark);
      fin.position.set(PUMP.x, PUMP.y, PUMP.z + 0.26 + k * 0.05);
    }
    box(pg, M.conc, PUMP.x - 0.35, PUMP.x + 0.35, 0, PUMP.y - 0.24, PUMP.z - 0.3, PUMP.z + 0.85);
  }
  const condPts = [[-1.2, 0.15, 0.35], [-1.2, 0.15, 1.05], [PUMP.x, 0.15, 1.05], [PUMP.x, PUMP.y, 1.05], [PUMP.x, PUMP.y, PUMP.z - 0.1]];
  const feedPts = [
    [PUMP.x, PUMP.y + 0.25, PUMP.z],
    [PUMP.x, 1.05, PUMP.z],
    [-3.25, 1.05, PUMP.z],
    [-3.25, 1.05, -2.75],
    [-3.25, B.drumY, -2.75],
    [-3.25, B.drumY, zD],
    [DL[1] - 0.3, B.drumY, zD],
  ];
  const condC = pipe(pg, std({color: '#4f86c6', roughness: 0.5, metalness: 0.3}), condPts, 0.065, 0.15);
  const feedC = pipe(pg, std({color: '#3f78bd', roughness: 0.45, metalness: 0.35}), feedPts, 0.075, 0.3);

  // ============================================================ O FLUIDO: partículas pelos caminhos
  const COL = {agua: new THREE.Color('#2f86e0'), sat: new THREE.Color('#9aa3ad'), sup: new THREE.Color('#f05a23'), umido: new THREE.Color('#7fb0e0'), gas: new THREE.Color('#5a5f67'), fria: new THREE.Color('#2fc0d0')};
  const FLOWS = [];
  const flowOf = (name, curve, n, rate, col, size, comp, jitter = 0, col2 = null) => {
    FLOWS.push({name, s: sample(curve), n, rate, col, col2, size, comp, jitter});
  };
  const satC = pathOf(satPts, 0.15);
  const shC = pathOf(shPath(0), 0.06);
  const mainC = pathOf(mainPts, 0.42);
  flowOf('sat', satC, 14, 1.4, COL.sat, 0.06, 'superaq');
  flowOf('sh', shC, 110, 1.4, COL.sat, 0.05, 'superaq', 0, COL.sup);
  flowOf('main', mainC, 70, 1.8, COL.sup, 0.075, 'valvula');
  flowOf('exh', pathOf([[X_EXH + 0.2, AX.y - 0.35, 0], [X_EXH + 0.2, COND.y + 0.3, 0]], 0.1), 70, 0.9, COL.umido, 0.028, 'turbina', 0.34);
  flowOf('cond', condC, 26, 0.6, COL.agua, 0.06, 'bomba');
  flowOf('feed', feedC, 80, 0.8, COL.agua, 0.065, 'bomba');
  flowOf('cwIn', cIn, 26, 0.8, COL.fria, 0.07, 'condensador');
  flowOf('cwOut', cOut, 26, 0.8, COL.fria, 0.07, 'condensador');
  // gases: da chama, ao longo da fornalha, voltam pelo feixe e sobem pela chaminé
  flowOf(
    'gas',
    pathOf([[B.x0 + 1.4, burnerY, zF + 0.1], [B.x1 - 0.5, burnerY, zF + 0.1], [B.x1 - 0.5, burnerY + 0.4, zS - 0.2], [B.x1 - 0.55, 4.2, zD], [stackX, B.top + 0.4, zD], [stackX, B.top + 4.2, zD]], 0.7),
    90,
    1.1,
    COL.gas,
    0.055,
    'caldeira',
    0.26,
  );
  // dentro da turbina: o vapor atravessa os estágios girando com o escoamento
  const NT = 300;
  const nFlow = FLOWS.reduce((a, f) => a + f.n, 0);
  const NP = nFlow + NT;
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({color: '#ffffff'}), NP);
  dots.renderOrder = 6;
  dots.frustumCulled = false;
  for (let i = 0; i < NP; i++) dots.setColorAt(i, COL.agua);
  root.add(dots);
  const seeds = new Float32Array(NP * 3);
  for (let i = 0; i < NP; i++) seeds.set([hash(i + 1), hash(i * 3.7 + 9), hash(i * 7.1 + 3)], i * 3);
  const xT0 = ST[0].xN - 0.12;
  const rmAt = (x) => {
    if (x <= ST[0].xN) return ST[0].rm;
    for (let k = 0; k < NST - 1; k++) if (x < ST[k + 1].xN) return ST[k].rm + (ST[k + 1].rm - ST[k].rm) * ((x - ST[k].xN) / (ST[k + 1].xN - ST[k].xN));
    return last.rm;
  };
  const hAt = (x) => {
    for (let k = NST - 1; k >= 0; k--) if (x >= ST[k].xN - 0.02) return ST[k].h;
    return ST[0].h;
  };

  // ============================================================ setas: o giro no acoplamento
  const arcs = new THREE.Group();
  arcs.position.set(1.12, AX.y, 0);
  root.add(arcs);
  for (const a0 of [0, Math.PI]) {
    const g = new THREE.TorusGeometry(0.42, 0.022, 8, 48, Math.PI * 0.62);
    g.rotateY(Math.PI / 2);
    const arc = new THREE.Mesh(g, M.red);
    arc.rotation.x = a0;
    // a ponta no começo do arco, apontando no sentido do giro do rotor
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.15, 16), M.red);
    tip.position.set(0, 0, -0.42);
    tip.rotation.x = Math.PI;
    arc.add(tip);
    arcs.add(arc);
  }
  arcs.renderOrder = 7;
  // seta do vapor entrando na turbina
  const inArrow = new THREE.Group();
  {
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 12), M.red);
    sh.position.y = 0.2;
    const tp = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.18, 16), M.red);
    tp.position.y = -0.08;
    tp.rotation.x = Math.PI;
    inArrow.add(sh, tp);
    inArrow.position.set(VALVE.x - 0.45, AX.y + 0.75, 0.25);
    root.add(inArrow);
  }
  const outArrow = inArrow.clone();
  outArrow.position.set(X_EXH + 0.2, COND.y + COND.r + 0.35, 0.95);
  root.add(outArrow);

  // ============================================================ estado
  root.traverse((m) => m.isMesh && (m.userData.mat0 = m.material));
  let cutNow = '';
  const setCut = (mode) => {
    if (mode === cutNow) return;
    cutNow = mode;
    const sec = mode === 'secao';
    for (const m of shells) m.material = mode === 'vidro' ? M.glass : m.userData.solid;
    for (const m of [...Object.values(shellMat), ...cutMats.values()]) {
      m.clippingPlanes = sec ? [CL[m.userData.plane]] : null;
      m.needsUpdate = true;
    }
  };
  setCut('vidro');
  const tmp = new V3();
  const col = new THREE.Color();
  const Mx = new THREE.Matrix4();
  const Q0 = new THREE.Quaternion();
  const S1 = new V3();
  const hidden = new V3(0, -50, 0);
  /**
   * s: phi (ângulo do rotor, rad), F (vazão integrada: metros de fluxo a carga 1), L (carga 0..1), t (s, para a
   * chama), solo (id do componente ou null), open (0..1: a tampa da turbina sobe), flow (0..1), arrows (0..1)
   */
  const update = (s) => {
    const {phi = 0, F = 0, L = 1, t = 0, solo = null, open = 0, flow = 1, arrows = 1} = s;
    // isolar: só o componente seguido (e o rotor fica com a turbina)
    for (const [k, g] of Object.entries(G)) g.visible = !solo || k === solo;
    if (solo === 'caldeira') G.superaq.visible = true;
    rotor.rotation.x = -phi;
    genRotor.rotation.x = -phi;
    coupling.rotation.x = -phi;
    upper.position.y = 0.95 * open;
    plugG.position.y = VALVE.y + VALVE.lift * L;
    // chama: tamanho com a queima (segue a carga), tremula
    const fl = 0.35 + 0.65 * L;
    const fk = 0.9 + 0.06 * Math.sin(t * 23.1) + 0.04 * Math.sin(t * 41.7 + 1.3);
    cones.forEach((c, i) => {
      c.scale.set((1.1 + 2.6 * fl) * (1 - i * 0.18) * fk, 0.6 + 0.6 * fl, 0.6 + 0.6 * fl);
    });
    // partículas
    let k = 0;
    for (const f of FLOWS) {
      const vis = flow > 0.01 && (!solo || f.comp === solo || (solo === 'caldeira' && f.comp === 'superaq'));
      for (let j = 0; j < f.n; j++, k++) {
        if (!vis) {
          Mx.compose(hidden, Q0, S1.set(0.0001, 0.0001, 0.0001));
          dots.setMatrixAt(k, Mx);
          continue;
        }
        const sd = seeds[k * 3];
        const u = frac(sd + (F * f.rate) / f.s.len + j / f.n);
        at(f.s, u, tmp);
        if (f.jitter) tmp.add(S1.set((seeds[k * 3 + 1] - 0.5) * 2 * f.jitter, (hash(k + 0.5) - 0.5) * f.jitter, (seeds[k * 3 + 2] - 0.5) * 2 * f.jitter));
        const sz = f.size * flow * (f.name === 'gas' ? 0.7 + 0.6 * seeds[k * 3 + 1] : 1);
        Mx.compose(tmp, Q0, S1.set(sz, sz, sz));
        dots.setMatrixAt(k, Mx);
        if (f.col2) col.copy(f.col).lerp(f.col2, Math.min(1, u * 1.15));
        else col.copy(f.col);
        dots.setColorAt(k, col);
      }
    }
    // turbina: o vapor entra laranja (superaquecido) e sai azulado (úmido), o raio acompanha as pás
    const tVis = flow > 0.01 && (!solo || solo === 'turbina');
    const span = X_EXH - xT0;
    for (let j = 0; j < NT; j++, k++) {
      if (!tVis) {
        Mx.compose(hidden, Q0, S1.set(0.0001, 0.0001, 0.0001));
        dots.setMatrixAt(k, Mx);
        continue;
      }
      const u = frac(seeds[k * 3] + F * 0.35 + j / NT);
      const x = xT0 + span * u;
      const r = rmAt(x) + (seeds[k * 3 + 1] - 0.5) * hAt(x) * 0.9;
      const a = seeds[k * 3 + 2] * TAU + phi * 0.04 + u * 1.6;
      tmp.set(x, AX.y + r * Math.cos(a), r * Math.sin(a));
      const sz = 0.026 * flow;
      Mx.compose(tmp, Q0, S1.set(sz, sz, sz));
      dots.setMatrixAt(k, Mx);
      col.copy(COL.sup).lerp(COL.umido, Math.min(1, u * 1.2));
      dots.setColorAt(k, col);
    }
    dots.instanceMatrix.needsUpdate = true;
    dots.instanceColor.needsUpdate = true;
    // setas
    arcs.visible = arrows > 0.01 && (!solo || solo === 'turbina');
    arcs.rotation.x = -phi * 0.02;
    arcs.scale.setScalar(Math.max(0.001, arrows));
    for (const a of [inArrow, outArrow]) {
      a.visible = arrows > 0.01 && !solo;
      a.scale.setScalar(Math.max(0.001, arrows));
    }
    inArrow.position.y = AX.y + 0.78 + 0.05 * Math.sin(t * 4);
    outArrow.position.y = COND.y + COND.r + 0.38 + 0.05 * Math.sin(t * 4 + 1);
  };
  return {root, update, setCut, M, G, CL, rotor, upper, flame, rows, discs, dots, FLOWS, shells, bladeMats};
}
