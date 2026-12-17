// A usina como página que você pilota: o motor e o painel do filme, em tempo real. Vistas de câmera, corte (vidro,
// seção, sólido), camadas (rótulos, fluxo, setas, isolar, abrir a tampa, gráficos), o ciclo do vapor para escolher o
// componente seguido, PAUSAR e ±10 % de válvula, os controles deslizantes da válvula e da reprodução, órbita no arraste,
// zoom na roda, H esconde o painel. Parada, ela toca o roteiro do filme como tour automático com o cursor do operador;
// um clique, arraste, roda ou tecla passa o controle ao visitante, 25 s sem mexer devolvem ao tour.
import {warmComposer} from 'teardown-kit/warm.js';
import {COMPS, P} from './ciclo.js';
import {CAMS, createConsole, CUTS, OVERLAYS} from './console.js';
import {camAt, camName, cutAt, DURATION, makeConsoleFrame, makeCursor, OMEGA, rotorShow, SCRIPT, trackAt, valveAt, VIEW_FN} from './film.js';
import {createPlantStage} from './stage.js';

const W = 1600;
const H = 900;
const IDLE = 25;
const D2R = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smoother = (x) => {
  const u = clamp(x, 0, 1);
  return u * u * u * (u * (u * 6 - 15) + 10);
};
const ss = (a, b, t) => smoother((t - a) / (b - a));
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
// reprodução do rotor: o filme roda a 1/200
const PLAYS = [1 / 1000, 1 / 500, 1 / 200, 1 / 100, 1 / 50];
const playText = (p) => `ROTOR A 1/${Math.round(1 / p)}`;

const CSS = (top) => `
html,body{background:#ecedef;overflow:hidden}
#app{position:absolute!important;inset:auto!important;left:0;top:0;width:${W}px;height:${H}px;transform-origin:0 0}
#gl{touch-action:none;cursor:grab}
#gl.drag{cursor:grabbing}
.tb{pointer-events:auto;cursor:pointer}
.tb:hover{filter:brightness(.95)}
.hit{position:absolute;pointer-events:auto;cursor:pointer}
.hit.ew{cursor:ew-resize}
.tourchip{position:absolute;left:800px;top:74px;transform:translateX(-50%);display:flex;align-items:center;gap:7px;height:21px;padding:0 11px;border:1px solid #e1e3e6;background:rgba(255,255,255,.95);color:#16181b;font:600 8.8px Inter,sans-serif;letter-spacing:1.3px;white-space:nowrap;cursor:pointer;pointer-events:auto}
.tourchip i{display:block;width:6px;height:6px;border-radius:50%;background:#d6182b}
.tourchip.on i{animation:blink 1.2s steps(2) infinite}
@keyframes blink{50%{opacity:.15}}
.turn{position:fixed;left:0;right:0;bottom:18px;text-align:center;font:600 12px/1.4 'JetBrains Mono',monospace;letter-spacing:1px;color:#8b8f95;text-transform:uppercase;display:none}
@media (orientation:portrait) and (max-width:820px){.turn{display:block}}
`;

export function runLive() {
  const top = Number(document.body.dataset.top || 0);
  document.title = 'Turbina a Vapor · Caldeira';
  document.documentElement.lang = 'pt-BR';
  const style = document.createElement('style');
  style.textContent = CSS(top);
  document.head.appendChild(style);
  const app = document.getElementById('app');
  const canvas = document.createElement('canvas');
  canvas.id = 'gl';
  app.appendChild(canvas);
  const st = createPlantStage({canvas});
  const ui = createConsole(app);
  const tourCursor = makeCursor(ui);
  const frameConsole = makeConsoleFrame(ui, st);

  // ------------------------------------------------------------ níveis de qualidade
  const TIERS = [
    {samples: 8, ao: true, shadow: 4096, pr: 2},
    {samples: 4, ao: false, shadow: 2048, pr: 1.5},
    {samples: 2, ao: false, shadow: 1024, pr: 1},
  ];
  const light = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 700;
  let tier = light ? 2 : 0;
  let scale = 1;
  const fit = () => {
    const h = innerHeight - top;
    scale = Math.min(innerWidth / W, h / H);
    app.style.transform = `translate(${(innerWidth - W * scale) / 2}px, ${top + (h - H * scale) / 2}px) scale(${scale})`;
    st.resize(W, H, clamp((devicePixelRatio || 1) * scale, 0.75, TIERS[tier].pr));
  };
  const applyTier = () => {
    const {pr, ...q} = TIERS[tier];
    void pr;
    st.setQuality(q);
    fit();
  };
  applyTier();
  addEventListener('resize', fit);
  const toStage = (cx, cy) => {
    const r = app.getBoundingClientRect();
    return [(cx - r.left) / scale, (cy - r.top) / scale];
  };

  const tourChip = document.createElement('div');
  tourChip.className = 'tourchip';
  ui.root.appendChild(tourChip);
  const note = document.createElement('div');
  note.className = 'turn';
  note.textContent = 'Vire o celular de lado para ver o painel inteiro';
  document.body.appendChild(note);

  // ------------------------------------------------------------ estado
  let T = 0;
  let phi = 0;
  let F = 0;
  let L = 0.35;
  let valveTarget = 0.35;
  let playI = 2;
  let paused = false;
  let view = 'geral';
  let viewAt = 0;
  let comp = 'caldeira';
  let cut = 'vidro';
  let openK = 0;
  const ov = {rotulos: 1, fluxo: 1, setas: 1, isolar: 0, abrir: 0, graficos: 1};
  const off = {az: 0, el: 0, k: 1};
  const cam = {...VIEW_FN.open(0)};
  let ring = {t: -9, x: 0, y: 0};
  let hidden = false;
  const pulse = (x, y) => (ring = {t: T, x, y});
  const pulseBtn = (k) => pulse(...ui.spots[k]);

  // ------------------------------------------------------------ o tour
  const AP = {on: true, t0: 0, loop: 0};
  let lastInput = 0;
  const startTour = () => {
    AP.on = true;
    AP.t0 = T;
    AP.loop = 0;
    paused = false;
    playI = 2;
    Object.assign(ov, {rotulos: 1, fluxo: 1, setas: 1, isolar: 0, abrir: 0, graficos: 1});
    Object.assign(off, {az: 0, el: 0, k: 1});
  };
  const takeOver = () => {
    lastInput = T;
    if (!AP.on) return;
    AP.on = false;
    const cyc = (T - AP.t0) % DURATION;
    view = camName(cyc);
    viewAt = T - (cyc - SCRIPT.filter((e) => e.cam && e.t <= cyc).pop().t);
    if (view === 'geral' && cyc < 3.5) viewAt = T - 6;
    const rs = rotorShow(cyc);
    ov.isolar = rs.solo ? 1 : 0;
    ov.abrir = rs.open > 0.5 ? 1 : 0;
    valveTarget = L;
  };
  tourChip.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    lastInput = T;
    if (AP.on) takeOver();
    else startTour();
  });
  addEventListener('pointerdown', (e) => {
    if (e.target !== tourChip) takeOver();
  });

  // ------------------------------------------------------------ controles
  const setView = (v) => {
    view = v;
    viewAt = T;
    Object.assign(off, {az: 0, el: 0, k: 1});
    if (v === 'rotor') {
      ov.abrir = 1;
      ov.isolar = 1;
      comp = 'turbina';
    } else if (ov.isolar && comp === 'turbina') ov.isolar = 0;
  };
  for (const k of CAMS)
    ui.btn[k].addEventListener('click', () => {
      takeOver();
      pulseBtn(k);
      setView(k);
    });
  for (const k of CUTS)
    ui.btn[k].addEventListener('click', () => {
      takeOver();
      pulseBtn(k);
      cut = k;
    });
  for (const k of OVERLAYS)
    ui.btn[k].addEventListener('click', () => {
      takeOver();
      pulseBtn(k);
      ov[k] = ov[k] ? 0 : 1;
    });
  ui.btn.pause.addEventListener('click', () => {
    takeOver();
    pulseBtn('pause');
    paused = !paused;
  });
  for (const [k, d] of [['back', -0.1], ['fwd', 0.1]])
    ui.btn[k].addEventListener('click', () => {
      takeOver();
      pulseBtn(k);
      valveTarget = clamp(Math.round((valveTarget + d) * 10) / 10, P.vMin, 1);
    });
  // o ciclo: clique num componente para segui-lo
  COMPS.forEach((c, i) => {
    const [x, y] = ui.foSpot(i);
    const d = document.createElement('div');
    d.className = 'hit';
    Object.assign(d.style, {left: `${x - 16}px`, top: `${y - 16}px`, width: '32px', height: '44px', borderRadius: '16px'});
    d.title = c.nome;
    d.addEventListener('click', () => {
      takeOver();
      pulse(x, y);
      comp = c.id;
    });
    ui.root.appendChild(d);
  });
  // os dois deslizantes: arraste ao longo da trilha
  const slider = (knobAt, apply) => {
    const [x0, y] = knobAt(0);
    const [x1] = knobAt(1);
    const d = document.createElement('div');
    d.className = 'hit ew';
    Object.assign(d.style, {left: `${x0 - 8}px`, top: `${y - 11}px`, width: `${x1 - x0 + 16}px`, height: '22px'});
    const move = (e) => {
      const [x] = toStage(e.clientX, e.clientY);
      apply(clamp((x - x0) / (x1 - x0), 0, 1));
      lastInput = T;
    };
    d.addEventListener('pointerdown', (e) => {
      takeOver();
      d.setPointerCapture(e.pointerId);
      const up = () => {
        removeEventListener('pointermove', move);
        removeEventListener('pointerup', up);
      };
      addEventListener('pointermove', move);
      addEventListener('pointerup', up);
      move(e);
    });
    ui.root.appendChild(d);
  };
  slider(ui.valveKnob, (k) => (valveTarget = clamp(k, P.vMin, 1)));
  slider(ui.playKnob, (k) => (playI = Math.round(k * (PLAYS.length - 1))));
  addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const key = e.key.toLowerCase();
    const v = {1: 'geral', 2: 'caldeira', 3: 'turbina', 4: 'rotor', 5: 'condensador'}[key];
    takeOver();
    if (v) setView(v);
    else if (key === ' ') paused = !paused;
    else if (key === 'h') hidden = !hidden;
    else if (key === 'arrowup' || key === 'arrowright') valveTarget = clamp(valveTarget + 0.1, P.vMin, 1);
    else if (key === 'arrowdown' || key === 'arrowleft') valveTarget = clamp(valveTarget - 0.1, P.vMin, 1);
    else return;
    e.preventDefault();
  });
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    drag = {x: e.clientX, y: e.clientY};
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('drag');
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    off.az += ((e.clientX - drag.x) / scale) * 0.3;
    off.el = clamp(off.el + ((e.clientY - drag.y) / scale) * 0.2, -20, 60);
    drag = {x: e.clientX, y: e.clientY};
    lastInput = T;
  });
  const endDrag = () => {
    drag = null;
    canvas.classList.remove('drag');
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      takeOver();
      off.k = clamp(off.k * Math.exp(e.deltaY * 0.0012), 0.35, 2.2);
    },
    {passive: false},
  );

  // ------------------------------------------------------------ o quadro
  startTour();
  let last = performance.now();
  const perf = {n: 0, sum: 0, slow: 0, age: 0};
  const frame = (now) => {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    T += dt;
    if (tier < TIERS.length - 1) {
      perf.age += dt;
      if (perf.age > 0.6) {
        perf.sum += dt;
        perf.n++;
        if (perf.sum >= 0.5 && perf.n >= 6) {
          perf.slow = perf.sum / perf.n > 0.022 ? perf.slow + 1 : 0;
          perf.sum = 0;
          perf.n = 0;
          if (perf.slow >= (perf.age < 6 ? 1 : 2)) {
            tier++;
            applyTier();
            Object.assign(perf, {age: 0, slow: 0});
          }
        }
      }
    }

    let tgt;
    let cursor;
    let since;
    let solo;
    let openT;
    if (AP.on) {
      const c = T - AP.t0;
      const loop = Math.floor(c / DURATION);
      const cyc = c - loop * DURATION;
      if (loop > AP.loop) AP.loop = loop;
      view = camName(cyc);
      comp = trackAt(cyc);
      cut = cutAt(cyc);
      valveTarget = valveAt(cyc);
      tgt = camAt(cyc);
      const t0 = SCRIPT.filter((e) => e.cam && e.t <= cyc).pop().t;
      since = cyc - t0;
      const rs = rotorShow(cyc);
      solo = rs.solo ? 'turbina' : null;
      openT = rs.open;
      ov.isolar = rs.solo ? 1 : 0;
      ov.abrir = rs.open > 0.5 ? 1 : 0;
      cursor = tourCursor(cyc);
      if (AP.loop > 0 && cyc < 0.8) {
        const end = tourCursor(DURATION - 0.01);
        const k = ss(0, 0.8, cyc);
        cursor = {...cursor, x: end.x + (cursor.x - end.x) * k, y: end.y + (cursor.y - end.y) * k};
      }
    } else {
      if (T - lastInput > IDLE) startTour();
      since = T - viewAt;
      tgt = VIEW_FN[view](since);
      tgt.az += off.az;
      tgt.el = clamp(tgt.el + off.el, -10, 80);
      tgt.d *= off.k;
      solo = ov.isolar ? comp : null;
      openK += ((ov.abrir ? 1 : 0) - openK) * (1 - Math.exp(-dt / 0.35));
      openT = openK;
      const rk = Math.max(0, 1 - (T - ring.t) / 0.55);
      cursor = {x: -99, y: -99, press: false, ring: rk, ringX: ring.x, ringY: ring.y};
    }
    // a válvula anda até o alvo como um servomotor; a vazão e o rotor andam com o relógio da página
    L += (valveTarget - L) * (AP.on ? 1 : 1 - Math.exp(-dt / 0.6));
    if (!paused) {
      phi += OMEGA * dt * PLAYS[playI];
      F += Math.max(P.vMin, L) * dt;
    }

    const k = 1 - Math.exp(-dt / (AP.on ? 0.18 : 0.45));
    cam.az += wrap(tgt.az - cam.az) * k;
    for (const key of ['tx', 'ty', 'tz', 'el', 'd', 'sx', 'sy']) cam[key] += (tgt[key] - cam[key]) * k;
    st.setCut(cut);
    st.frame({phi, F, L, t: T, solo, open: openT, flow: ov.fluxo, arrows: ov.setas}, {...cam, az: cam.az * D2R, el: cam.el * D2R});

    ui.root.style.display = hidden ? 'none' : '';
    for (const n of ui.root.querySelectorAll('[data-g="graficos"]')) n.style.visibility = ov.graficos ? '' : 'hidden';
    frameConsole(T, {
      L,
      cam: view,
      comp,
      cursor,
      since,
      solo,
      live: {overlays: {...ov}, cut, paused, playText: playText(PLAYS[playI]), playK: playI / (PLAYS.length - 1)},
    });
    if (tourChip.classList.contains('on') !== AP.on || !tourChip.firstChild) {
      tourChip.classList.toggle('on', AP.on);
      tourChip.innerHTML = AP.on ? '<i></i>TOUR AUTOMÁTICO · CLIQUE PARA ASSUMIR' : '▶ RETOMAR O TOUR';
    }
    if (!window.SIM_SHOWN) {
      window.SIM_SHOWN = true;
      dispatchEvent(new Event('simframe'));
    }
    requestAnimationFrame(frame);
  };
  // todos os shaders compilam juntos, fora da thread principal, antes do primeiro quadro (kit/warm.js); o corte e o
  // vidro trocam de shader, então os três modos aquecem
  const warm = async () => {
    for (const m of ['secao', 'solido', 'vidro']) {
      st.setCut(m);
      await warmComposer(st.renderer, st.composer, st.scene, st.camera);
    }
  };
  warm().then(() => requestAnimationFrame(frame));
  window.LIVE = {st, cam, startTour, takeOver, get tier() {
    return tier;
  }, get T() {
    return T;
  }};
}
