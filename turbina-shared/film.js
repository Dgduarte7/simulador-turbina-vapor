// Turbina a Vapor · Caldeira, o filme: a usina (usina.js) no estúdio claro (stage.js) sob o painel (console.js). O rotor
// gira a 3600 rpm mostrado a 1/200 (18 rpm na tela, 0,3 volta por segundo). Um operador mostra a usina inteira, entra
// na caldeira, corta os cascos, segue o superaquecedor, vai à turbina, abre a válvula de 35 % a 100 % (a potência sobe
// de 1,3 para 5 MW), segue a turbina, abre a tampa e isola o rotor, desce ao condensador, segue o condensado e volta à
// vista geral. Função pura de t.
import {runSim} from 'teardown-kit/runtime.js';
import {AX, BOIL, COND, GEN, P, PUMP, STAGES, NST, VALVE, X_EXH, compIndex, plant} from './ciclo.js';
import {br, createConsole} from './console.js';
import {createPlantStage} from './stage.js';

export const SCRIPT = [
  {t: 0, cam: 'open'},
  {t: 3.5, cam: 'caldeira'},
  {t: 6.0, cut: 'secao'},
  {t: 8.4, track: 'superaq'},
  {t: 10.8, cam: 'turbina'},
  {t: 13.3, valve: [0.35, 1.0, 1.6]},
  {t: 16.3, track: 'turbina'},
  {t: 18.5, cam: 'rotor'},
  {t: 21.6, cam: 'condensador'},
  {t: 23.8, track: 'condensador'},
  {t: 26.0, cam: 'geral'},
  {t: 28.2, cut: 'vidro'},
];
export const DURATION = 31;
export const DEFAULTS = {duration: DURATION, fps: 60, theme: 'light', hud: {enabled: false, title: 'turbina', subtitle: ''}, director: {enabled: false}, watermark: ''};
export const PLAY = 200; // o rotor a 1/200
const D2R = Math.PI / 180;
const smoother = (x) => {
  const u = Math.min(1, Math.max(0, x));
  return u * u * u * (u * (u * 6 - 15) + 10);
};
const ss = (a, b, t) => smoother((t - a) / (b - a));

// ------------------------------------------------------------ a válvula, a vazão integrada e o rotor
const V_EV = SCRIPT.find((e) => e.valve);
export const valveAt = (t) => V_EV.valve[0] + (V_EV.valve[1] - V_EV.valve[0]) * ss(V_EV.t, V_EV.t + V_EV.valve[2], t);
const DT = 1 / 240;
const FT = [];
{
  let f = 0;
  for (let t = 0; t <= DURATION + 1; t += DT) {
    FT.push(f);
    f += Math.max(P.vMin, valveAt(t + DT / 2)) * DT;
  }
}
/** o fluxo andado até t (segundos × carga): as partículas andam com ele */
export const flowAt = (t) => {
  const u = Math.max(0, Math.min(FT.length - 2, t / DT));
  const i = Math.floor(u);
  return FT[i] + (FT[i + 1] - FT[i]) * (u - i);
};
export const OMEGA = (P.rpm / 60) * Math.PI * 2;
export const phiAt = (t) => (OMEGA * t) / PLAY;
export const trackAt = (t) => SCRIPT.filter((e) => e.track && e.t <= t).pop()?.track ?? 'caldeira';
export const cutAt = (t) => SCRIPT.filter((e) => e.cut && e.t <= t).pop()?.cut ?? 'vidro';

// ------------------------------------------------------------ vistas, cada uma função de u (segundos desde que entrou)
export const VIEW_FN = {
  open: (u) => {
    const k = smoother(u / 4.1);
    return {tx: -2.9, ty: 3.3, tz: -1.6, az: 20 + 24 * k, el: 15 + 7 * k, d: 28 - 4 * k, sx: 0, sy: 40};
  },
  geral: (u) => ({tx: -2.9, ty: 3.3, tz: -1.6, az: 44 + 1.2 * u, el: 22, d: 24, sx: 0, sy: 40}),
  caldeira: (u) => ({tx: -6.7, ty: 3.0, tz: -3.4, az: 12 + 2.2 * u, el: 13, d: 19.5, sx: 0, sy: 14}),
  turbina: (u) => ({tx: 0.5, ty: 2.7, tz: 0, az: -30 - 2 * u, el: 16, d: 15, sx: 0, sy: 20}),
  rotor: (u) => ({tx: -1.25, ty: 3.15, tz: 0, az: 32 + 2.6 * u, el: 22, d: 5.8, sx: 0, sy: 8}),
  condensador: (u) => ({tx: -0.7, ty: 1.55, tz: 0.3, az: -38 - 1.8 * u, el: 9, d: 11.5, sx: 0, sy: 4}),
};
const VIEWS = SCRIPT.filter((e) => e.cam).map((e) => [e.t, e.cam]);
export const camAt = (t, list = VIEWS) => {
  let i = 0;
  while (i < list.length - 1 && list[i + 1][0] <= t) i++;
  const view = (k, tt) => VIEW_FN[list[k][1]](tt - list[k][0]);
  const o = view(i, t);
  if (i === 0) return o;
  const k = ss(list[i][0], list[i][0] + 1.7, t);
  if (k >= 1) return o;
  return blend(view(i - 1, t), o, k);
};
export function blend(a, b, k) {
  const o = {};
  for (const key in b) o[key] = key === 'az' ? a.az + ((((b.az - a.az + 540) % 360) - 180) * k) : a[key] + (b[key] - a[key]) * k;
  const swing = Math.min(1, Math.abs(((b.az - a.az + 540) % 360) - 180) / 90);
  o.d += Math.max(0, Math.max(a.d, b.d) * (1 + 0.25 * swing) - o.d) * Math.sin(Math.PI * k);
  return o;
}
export const camName = (t) => {
  const v = VIEWS.filter(([t0]) => t0 <= t).pop()[1];
  return v === 'open' ? 'geral' : v;
};
/** a tampa e o isolamento no filme: sobem quando a câmera chega ao rotor, voltam quando ela sai */
export const rotorShow = (t) => {
  const vi = VIEWS.findIndex(([, c]) => c === 'rotor');
  const [t0] = VIEWS[vi];
  const t1 = VIEWS[vi + 1][0];
  return {open: ss(t0 + 0.4, t0 + 1.6, t) * (1 - ss(t1, t1 + 0.9, t)), solo: t > t0 + 1.25 && t < t1 + 0.6};
};

// ------------------------------------------------------------ o ponteiro do operador
const REST = [[820, 470], [700, 430], [900, 520], [760, 380]];
export function makeCursor(ui) {
  const EV = SCRIPT.filter((e) => e.t > 0).map((e) => {
    if (e.valve) return {t: e.t, spot: ui.valveKnob(e.valve[0]), to: ui.valveKnob(e.valve[1]), drag: e.valve[2]};
    if (e.track) return {t: e.t, spot: ui.foSpot(compIndex(e.track)), drag: 0};
    if (e.cut) return {t: e.t, spot: ui.spots[e.cut], drag: 0};
    return {t: e.t, spot: ui.spots[e.cam], drag: 0};
  });
  const WP = [[0, 980, 640]];
  EV.forEach((e, i) => {
    WP.push([e.t - 0.16, ...e.spot]);
    if (e.drag) {
      for (let k = 0; k <= 12; k++) {
        const tt = e.t + (k / 12) * e.drag;
        WP.push([tt + 0.02, ...ui.valveKnob(valveAt(tt))]);
      }
      WP.push([e.t + e.drag + 0.3, ...e.to]);
    } else WP.push([e.t + 0.24, ...e.spot]);
    WP.push([e.t + e.drag + 1.6, ...REST[i % REST.length]]);
  });
  WP.sort((a, b) => a[0] - b[0]);
  return (t) => {
    let i = 0;
    while (i < WP.length - 2 && t > WP[i + 1][0]) i++;
    const [t0, x0, y0] = WP[i];
    const [t1, x1, y1] = WP[i + 1];
    const lin = t1 - t0 < 0.2;
    const k = lin ? Math.min(1, Math.max(0, (t - t0) / (t1 - t0))) : ss(t0, t1, t);
    const len = Math.hypot(x1 - x0, y1 - y0);
    const bow = lin ? 0 : Math.sin(Math.PI * k) * Math.min(24, len * 0.07);
    let press = false;
    let ring = 0;
    let rx = 0;
    let ry = 0;
    for (const e of EV) {
      if (t >= e.t - 0.07 && t < e.t + Math.max(0.09, e.drag + 0.1)) press = true;
      if (t >= e.t && t < e.t + 0.55) {
        ring = 1 - (t - e.t) / 0.55;
        [rx, ry] = e.spot;
      }
    }
    return {x: x0 + (x1 - x0) * k + (len ? (-(y1 - y0) / len) * bow : 0), y: y0 + (y1 - y0) * k + (len ? ((x1 - x0) / len) * bow : 0), press, ring, ringX: rx, ringY: ry};
  };
}

// ------------------------------------------------------------ onde cada componente está (para as linhas do painel)
const zD = BOIL.z + BOIL.zC;
export const COMP_AT = {
  caldeira: [-6.6, BOIL.drumY, zD],
  superaq: [-5.6, 3.6, BOIL.z],
  valvula: [VALVE.x, VALVE.y + 0.3, 0],
  turbina: [-1.2, AX.y + 0.45, 0],
  condensador: [-0.4, COND.y + 0.4, 0.5],
  bomba: [PUMP.x, PUMP.y + 0.2, PUMP.z],
};

// ------------------------------------------------------------ os dados do painel para um quadro
export function makeConsoleFrame(ui, st) {
  const Pj = (p) => st.project(p[0], p[1], p[2]);
  // live: o estado da própria página (camadas, corte, reprodução, pausa, isolamento); ausente no filme
  return (t, {L, cam, comp, cursor, since, solo, live}) => {
    const pl = plant(L);
    const showCalls = live ? live.overlays.rotulos : 1;
    const vis = ss(1.1, 1.8, since) * showCalls;
    const calls = [];
    // o rótulo nasce do ponto projetado: dx > 0 à direita, dx < 0 à esquerda, dy para cima ou para baixo; fica
    // sempre na área livre entre os painéis
    const c = (name, sub, at, dx, dy, w) => {
      const a = Pj(at);
      if (!a) return;
      const lx = Math.min(1290 - w, Math.max(302, dx > 0 ? a[0] + dx : a[0] + dx - w));
      const ly = Math.min(700, Math.max(104, a[1] + dy));
      calls.push({name, sub, at: a, label: [lx, ly], w, o: vis, left: dx < 0});
    };
    const S0 = STAGES[0];
    const SL = STAGES[NST - 1];
    if (cam === 'geral' && !solo) {
      c('Caldeira aquatubular', `${br(pl.tph, 1)} T/H DE VAPOR`, [-7.4, BOIL.top, BOIL.z], -50, -70, 150);
      c('Turbina', '7 ESTÁGIOS · 3600 RPM', [-1.4, AX.y + 0.45, 0], 60, -110, 130);
      c('Gerador', '2 POLOS · 60 HZ', [(GEN.x0 + GEN.x1) / 2, AX.y + GEN.r, 0], 50, -70, 110);
      c('Condensador', `VÁCUO DE ${br(P.pCond, 1)} BAR · 46 °C`, [COND.x0 + 0.3, COND.y - 0.2, COND.r * 0.7], -60, 70, 160);
    } else if (cam === 'caldeira') {
      c('Tambor de vapor', 'ÁGUA FERVENDO A 42 BAR · 253 °C', [-7.8, BOIL.drumY + 0.2, zD + 0.3], -40, -80, 196);
      c('Queimador', `A CHAMA SEGUE A CARGA · ${br(pl.Qfuel, 1)} MW`, [BOIL.x0 - 0.2, 2.45, BOIL.z + 0.65], -30, 90, 200);
      c('Superaquecedor', 'SERPENTINAS · SAI A 400 °C', [-4.9, 2.2, BOIL.z + 0.05], 60, 110, 166);
      c('Chaminé', 'GASES A ~180 °C', [BOIL.x1 - 0.55, BOIL.top + 1.8, zD], 50, -20, 110);
    } else if (cam === 'turbina') {
      c('Válvula de controle', `ABERTA ${Math.round(L * 100)} % · ${br(pl.p1, 1)} BAR DEPOIS DELA`, [VALVE.x, VALVE.y + 0.8, 0], -50, -70, 226);
      c('Estágio Curtis', 'ADMISSÃO PARCIAL · 2 RODAS', [S0.xR, AX.y - S0.rTip, 0], -60, 120, 170);
      c('Último estágio', `PÁS DE ${Math.round(SL.h * 1000)} MM · ${br(pl.ex.p, 1)} BAR`, [SL.xR, AX.y + SL.rTip * 0.8, 0], 60, -120, 170);
      c('Gerador', '2 POLOS · 60 HZ', [(GEN.x0 + GEN.x1) / 2, AX.y + GEN.r * 0.9, 0], 40, -80, 110);
    } else if (cam === 'rotor') {
      c('Tampa da carcaça', 'METADE SUPERIOR, ABERTA', [-1.4, AX.y + 1.45, 0], -60, -70, 166);
      c('Estágio Curtis', `PÁS DE ${Math.round(S0.h * 1000)} MM · ${S0.pFull} BAR`, [S0.xR, AX.y - S0.rTip * 0.7, S0.rTip * 0.7], -60, 110, 166);
      c('Último estágio', `PÁS DE ${Math.round(SL.h * 1000)} MM · VAPOR ÚMIDO`, [SL.xR, AX.y - SL.rTip * 0.75, SL.rTip * 0.6], 60, 100, 186);
    } else if (cam === 'condensador') {
      const dT = (pl.Qcond * 1000) / (300 * 4.18);
      c('Feixe de tubos', `ÁGUA FRIA · 25 → ${br(25 + dT, 1)} °C`, [COND.x0 + 0.6, COND.y - 0.25, 0], -60, -110, 176);
      c('Escape da turbina', `${br(pl.Qcond, 1)} MW VÃO PARA A ÁGUA`, [X_EXH + 0.2, COND.y + COND.r + 0.25, 0], 60, -110, 186);
      c('Bomba de alimentação', `${P.pPump} BAR DE VOLTA À CALDEIRA`, [PUMP.x, PUMP.y + 0.3, PUMP.z], 120, 50, 196);
    }
    // as linhas dos painéis à usina: a potência ao gerador, o componente seguido ao seu painel
    const lead = live && !live.overlays.rotulos ? 0 : 1;
    if (!solo || solo === 'turbina') calls.push({name: '', sub: '', at: Pj(solo ? [0.92, AX.y, 0] : [(GEN.x0 + GEN.x1) / 2, AX.y, 0.4]), label: [282, 152], w: 0, o: lead * 0.85});
    if (!solo || solo === comp) calls.push({name: '', sub: '', at: Pj(COMP_AT[comp]), label: [1318 - 0.01, 130], w: 0, o: lead * 0.85});
    const ov = live ? live.overlays : {rotulos: 1, fluxo: 1, setas: 1, isolar: solo ? 1 : 0, abrir: 0, graficos: 1};
    ui.update({
      pl,
      rpm: P.rpm,
      valveK: L,
      playText: live ? live.playText : 'ROTOR A 1/200',
      playK: live ? live.playK : 0.5,
      paused: live ? live.paused : false,
      comp,
      cam,
      cut: live ? live.cut : cutAt(t),
      overlays: live ? ov : {...ov, abrir: rotorShow(t).open > 0.5 ? 1 : 0},
      callouts: calls,
      cursor,
    });
  };
}

export function makeFilm() {
  return async ({canvas, capture}) => {
    const st = createPlantStage({canvas});
    const resize = () => st.resize(1600, 900, capture ? devicePixelRatio || 1 : Math.min(devicePixelRatio || 1, 2));
    resize();
    const ui = createConsole(document.getElementById('app'));
    const cursorAt = makeCursor(ui);
    const frame = makeConsoleFrame(ui, st);
    window.PLANT = st;
    return {
      resize,
      render(t) {
        const L = valveAt(t);
        const cam = camName(t);
        const comp = trackAt(t);
        const c = camAt(t);
        const t0 = VIEWS.filter(([a]) => a <= t).pop()[0];
        const rs = rotorShow(t);
        st.setCut(cutAt(t));
        st.frame({phi: phiAt(t), F: flowAt(t), L, t, solo: rs.solo ? 'turbina' : null, open: rs.open, flow: 1, arrows: 1}, {...c, az: c.az * D2R, el: c.el * D2R});
        frame(t, {L, cam, comp, cursor: cursorAt(t), since: t - t0, solo: rs.solo ? 'turbina' : null});
        return {};
      },
    };
  };
}
export const run = () => runSim(DEFAULTS, makeFilm());
