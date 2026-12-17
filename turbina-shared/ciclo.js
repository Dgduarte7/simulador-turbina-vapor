// O ciclo Rankine de uma pequena usina a vapor de 5 MW: caldeira aquatubular tipo D (42 bar no tambor), superaquecedor
// (40 bar / 400 °C), válvula de controle por estrangulamento, turbina de 7 estágios (1 Curtis + 6 de ação) a 3600 rpm
// ligada direto a um gerador de 2 polos (60 Hz), condensador a 0,1 bar e bomba de alimentação. Uma entrada só: a
// abertura da válvula (fração da vazão nominal). Tudo que a tela mostra sai daqui: vazão, pressões dos estágios,
// temperaturas, título do vapor, potência, calor no condensador, rendimento e o triângulo de velocidades.
// Propriedades da água das tabelas de vapor (IAPWS-IF97), interpoladas em ln p; o vapor superaquecido por um cp efetivo
// ajustado às tabelas (40 bar / 400 °C dá h = 3214 kJ/kg, s = 6,76 kJ/kg·K: a tabela dá 3213,6 e 6,769).
// Espaço da usina em metros: eixo do turbogerador em x (gerador em +x), y para cima, a caldeira atrás (z < 0).

// ------------------------------------------------------------ tabela de saturação (p em bar)
const SAT = [
  // p, Tsat °C, hf, hg kJ/kg, sf, sg kJ/kg·K
  [0.1, 45.81, 191.81, 2583.9, 0.6492, 8.1488],
  [0.2, 60.06, 251.42, 2608.9, 0.832, 7.9072],
  [0.3, 69.1, 289.27, 2624.6, 0.9441, 7.7675],
  [0.5, 81.33, 340.54, 2645.2, 1.0912, 7.593],
  [0.75, 91.77, 384.44, 2662.4, 1.2132, 7.4558],
  [1, 99.61, 417.5, 2674.9, 1.3028, 7.3589],
  [1.5, 111.35, 467.13, 2693.1, 1.4337, 7.223],
  [2, 120.21, 504.7, 2706.2, 1.5302, 7.1269],
  [3, 133.52, 561.43, 2724.9, 1.6717, 6.9916],
  [4, 143.61, 604.66, 2738.1, 1.7765, 6.8955],
  [5, 151.83, 640.09, 2748.1, 1.8604, 6.8207],
  [7.5, 167.75, 709.3, 2765.6, 2.0188, 6.6844],
  [10, 179.88, 762.51, 2777.1, 2.1381, 6.585],
  [15, 198.29, 844.55, 2791.0, 2.3143, 6.443],
  [20, 212.38, 908.5, 2798.3, 2.4468, 6.339],
  [30, 233.85, 1008.3, 2803.2, 2.6455, 6.1856],
  [40, 250.35, 1087.4, 2800.8, 2.7966, 6.0696],
  [42, 253.2, 1101.7, 2799.6, 2.8236, 6.0484],
];
export const sat = (p) => {
  const lp = Math.log(Math.max(SAT[0][0], Math.min(SAT[SAT.length - 1][0], p)));
  let i = 0;
  while (i < SAT.length - 2 && Math.log(SAT[i + 1][0]) < lp) i++;
  const a = SAT[i];
  const b = SAT[i + 1];
  const k = (lp - Math.log(a[0])) / (Math.log(b[0]) - Math.log(a[0]));
  const f = (j) => a[j] + (b[j] - a[j]) * k;
  return {T: f(1), hf: f(2), hg: f(3), sf: f(4), sg: f(5)};
};
const K = 273.15;
// cp efetivo do vapor superaquecido, ajustado às tabelas entre 1 e 40 bar
const cpSh = (p) => 2.0 + 0.019 * p;
const R = 0.4615;

/** estado da água a p (bar) e h (kJ/kg): T °C, título x (1 = vapor seco ou superaquecido, 0 = líquido), s, v m³/kg */
export function state(p, h) {
  const S = sat(p);
  if (h >= S.hg) {
    const cp = cpSh(p);
    const T = S.T + (h - S.hg) / cp;
    return {p, h, T, x: 1, sup: T - S.T, s: S.sg + cp * Math.log((T + K) / (S.T + K)), v: ((1 - 0.0014 * p) * R * (T + K)) / (p * 100)};
  }
  if (h <= S.hf) return {p, h, T: S.T - (S.hf - h) / 4.18, x: 0, sup: 0, s: S.sf - (S.hf - h) / 4.18 / (S.T + K), v: 0.00101};
  const x = (h - S.hf) / (S.hg - S.hf);
  return {p, h, T: S.T, x, sup: 0, s: S.sf + x * (S.sg - S.sf), v: x * ((R * (S.T + K)) / (p * 100))};
}
/** a entalpia em p (bar) para a entropia s: a expansão isentrópica */
export function hIsen(p, s) {
  const S = sat(p);
  if (s >= S.sg) {
    const cp = cpSh(p);
    const T = (S.T + K) * Math.exp((s - S.sg) / cp) - K;
    return S.hg + cp * (T - S.T);
  }
  const x = (s - S.sf) / (S.sg - S.sf);
  return S.hf + x * (S.hg - S.hf);
}

// ------------------------------------------------------------ a planta, nominal
export const P = {
  pDrum: 42, // bar, tambor de vapor
  pSh: 40, // bar, saída do superaquecedor
  TSh: 400, // °C
  pCond: 0.1, // bar, condensador
  pPump: 45, // bar, recalque da bomba
  etaT: 0.85, // rendimento isentrópico da turbina
  etaG: 0.97, // gerador
  etaB: 0.86, // caldeira (PCI)
  etaP: 0.75, // bomba
  loss: 0.3, // MW, perdas mecânicas a vazio (mancais, ventilação)
  mRated: 6.0, // kg/s = 21,6 t/h
  rpm: 3600, // 2 polos, 60 Hz
  vMin: 0.08, // vazão mínima para segurar a rotação a vazio
};
const S1 = sat(P.pSh);
export const H1 = S1.hg + cpSh(P.pSh) * (P.TSh - S1.T); // 3214 kJ/kg
export const ST1 = state(P.pSh, H1);
export const H3 = sat(P.pCond).hf; // líquido saturado no condensador
export const WPUMP = 0.00101 * (P.pPump - P.pCond) * 100; // kJ/kg, v·Δp
export const H4 = H3 + WPUMP / P.etaP;

// ------------------------------------------------------------ os estágios
// pressão de saída de cada estágio à plena carga (bar), diâmetro médio (m), velocidade axial de projeto (m/s),
// admissão parcial (o Curtis só recebe vapor em metade do arco). A altura das pás sai da continuidade:
// h = ṁ·v / (π·D·c_ax·ε). O vapor cresce ~170× em volume do primeiro ao último estágio: as pás crescem com ele.
const STAGE_DEF = [
  {nome: 'Curtis', pOut: 15, D: 0.7, cax: 40, pa: 0.5, rows: 2},
  {nome: '2', pOut: 7.5, D: 0.72, cax: 30, pa: 1, rows: 1},
  {nome: '3', pOut: 3.6, D: 0.76, cax: 40, pa: 1, rows: 1},
  {nome: '4', pOut: 1.7, D: 0.82, cax: 55, pa: 1, rows: 1},
  {nome: '5', pOut: 0.75, D: 0.9, cax: 75, pa: 1, rows: 1},
  {nome: '6', pOut: 0.3, D: 1.0, cax: 95, pa: 1, rows: 1},
  {nome: '7', pOut: 0.1, D: 1.12, cax: 150, pa: 1, rows: 1},
];
export const NST = STAGE_DEF.length;

/** a expansão a uma carga (fração da vazão nominal): pressão, entalpia e estado na saída de cada estágio */
function expand(L) {
  // Stodola: com a turbina estrangulada, a pressão em cada ponto da expansão cai na proporção da vazão
  const p1 = Math.max(0.35, P.pSh * L);
  const s1 = state(p1, H1).s;
  const out = [];
  for (const d of STAGE_DEF) {
    const p = d.pOut <= P.pCond + 1e-9 ? P.pCond : P.pCond + (d.pOut - P.pCond) * L;
    const h = H1 - P.etaT * (H1 - hIsen(Math.min(p, p1 * 0.999), s1));
    out.push({...state(p, h), def: d});
  }
  return {p1, s1, out};
}

// geometria das pás no ponto de projeto (plena carga)
export const STAGES = (() => {
  const {out} = expand(1);
  let x = -2.05;
  return out.map((o, i) => {
    const d = o.def;
    const hb = (P.mRated * o.v) / (Math.PI * d.D * d.cax * d.pa);
    const chord = 0.04 + 0.2 * hb;
    const st = {i, ...d, h: hb, rm: d.D / 2, rTip: d.D / 2 + hb / 2, rHub: d.D / 2 - hb / 2, chord, pFull: o.p, TFull: o.T, xFull: o.x, vFull: o.v};
    // bocais (estator) e depois a roda; o Curtis tem roda, palhetas reversoras e outra roda
    st.xN = x;
    st.xR = x + chord * 1.4;
    st.xR2 = d.rows === 2 ? st.xR + chord * 2.6 : null;
    st.xG = d.rows === 2 ? st.xR + chord * 1.3 : null;
    x = (st.xR2 ?? st.xR) + chord * 1.2 + 0.08;
    return st;
  });
})();
export const X_EXH = STAGES[NST - 1].xR + 0.12; // fim do caminho das pás: entra a caixa de escape

/** tudo que a usina faz com a válvula aberta em v (0..1) */
export function plant(v) {
  const L = Math.max(P.vMin, Math.min(1, v));
  const m = P.mRated * L;
  const {p1, s1, out} = expand(L);
  const st1 = state(p1, H1);
  const ex = out[NST - 1];
  const wT = H1 - ex.h;
  const Pturb = (m * wT) / 1000;
  const Pel = Math.max(0, Pturb * P.etaG - P.loss);
  const Wp = (m * WPUMP) / P.etaP / 1000;
  const Qsteam = (m * (H1 - H4)) / 1000;
  const Qfuel = Qsteam / P.etaB;
  const Qcond = (m * (ex.h - H3)) / 1000;
  // o último estágio: a queda de entalpia dele vira o jato que sai dos bocais
  const prev = out[NST - 2];
  const dh7 = prev.h - ex.h;
  const c1 = 0.96 * Math.sqrt(2000 * dh7 / P.etaT);
  const u = (Math.PI * STAGES[NST - 1].D * P.rpm) / 60;
  return {L, m, p1, s1, st1, stages: out, ex, wT, Pturb, Pel, Wp, Qsteam, Qfuel, Qcond, eta: Math.max(0, (Pel - Wp) / Qfuel), c1, u, alpha: 17, tph: m * 3.6};
}

// ------------------------------------------------------------ os componentes do ciclo, na ordem do vapor
export const COMPS = [
  {id: 'caldeira', n: 1, nome: 'Caldeira', sub: 'A ÁGUA FERVE A 42 BAR'},
  {id: 'superaq', n: 2, nome: 'Superaquecedor', sub: 'VAPOR SECO A 400 °C'},
  {id: 'valvula', n: 3, nome: 'Válvula de controle', sub: 'DOSA A VAZÃO'},
  {id: 'turbina', n: 4, nome: 'Turbina', sub: '7 ESTÁGIOS · 3600 RPM'},
  {id: 'condensador', n: 5, nome: 'Condensador', sub: 'VÁCUO DE 0,1 BAR'},
  {id: 'bomba', n: 6, nome: 'Bomba de alimentação', sub: 'DEVOLVE A ÁGUA À CALDEIRA'},
];
export const compIndex = (id) => COMPS.findIndex((c) => c.id === id);

/** o estado na saída do componente: pressão, temperatura e o que é (para o painel) */
export function compState(id, pl) {
  switch (id) {
    case 'caldeira':
      return {p: P.pDrum, T: sat(P.pDrum).T, what: 'VAPOR SATURADO', x: 1};
    case 'superaq':
      return {p: P.pSh, T: P.TSh, what: `SUPERAQUECIDO +${Math.round(P.TSh - S1.T)} °C`, x: 1};
    case 'valvula':
      return {p: pl.p1, T: pl.st1.T, what: `ESTRANGULADO · ${Math.round(pl.L * 100)} % ABERTA`, x: 1};
    case 'turbina':
      return {p: P.pCond, T: pl.ex.T, what: `VAPOR ÚMIDO · TÍTULO ${(pl.ex.x * 100).toFixed(1).replace('.', ',')} %`, x: pl.ex.x};
    case 'condensador':
      return {p: P.pCond, T: sat(P.pCond).T, what: 'LÍQUIDO SATURADO', x: 0};
    default:
      return {p: P.pPump, T: sat(P.pCond).T + 0.3, what: 'LÍQUIDO COMPRIMIDO', x: 0};
  }
}

/** o ciclo no diagrama T-s, como pontos [s, T] por componente */
export function tsPath(pl) {
  const seg = {};
  const Sd = sat(P.pDrum);
  // caldeira: aquece o líquido até a saturação e evapora a 42 bar
  const liq = [];
  for (let k = 0; k <= 8; k++) {
    const T = 46 + (Sd.T - 46) * (k / 8);
    liq.push([0.6492 + (Sd.sf - 0.6492) * Math.pow(k / 8, 0.92), T]);
  }
  seg.caldeira = [...liq, [Sd.sg, Sd.T]];
  // superaquecedor: a 40 bar até 400 °C
  const sh = [[Sd.sg, Sd.T]];
  for (let k = 1; k <= 8; k++) {
    const h = S1.hg + (H1 - S1.hg) * (k / 8);
    const o = state(P.pSh, h);
    sh.push([o.s, o.T]);
  }
  seg.superaq = sh;
  // válvula: estrangulamento a h constante
  const va = [];
  for (let k = 0; k <= 6; k++) {
    const p = P.pSh + (pl.p1 - P.pSh) * (k / 6);
    const o = state(p, H1);
    va.push([o.s, o.T]);
  }
  seg.valvula = va;
  // turbina: a linha de expansão pelos estágios
  seg.turbina = [[pl.st1.s, pl.st1.T], ...pl.stages.map((o) => [o.s, o.T])];
  seg.condensador = [[pl.ex.s, pl.ex.T], [0.6492, 45.81]];
  seg.bomba = [[0.6492, 45.81], [0.6495, 46.2], [0.6492 + 0.001, 46]];
  return seg;
}
// a cúpula de saturação, para o fundo do diagrama
export const DOME = (() => {
  const T = [0.01, 20, 45.81, 60, 100, 150, 200, 250, 300, 350, 374.1];
  const sf = [0, 0.2966, 0.6492, 0.8312, 1.3069, 1.8418, 2.3309, 2.7927, 3.2534, 3.7777, 4.4298];
  const sg = [9.1562, 8.6672, 8.1488, 7.9096, 7.3549, 6.8379, 6.4323, 6.073, 5.7045, 5.2112, 4.4298];
  return [...T.map((t, i) => [sf[i], t]), ...T.map((t, i) => [sg[i], t]).reverse()];
})();

// ------------------------------------------------------------ a planta no espaço (metros)
export const AX = {y: 3.0, z: 0}; // eixo do turbogerador
export const BOIL = {x0: -9.6, x1: -3.6, z: -3.9, zF: 0.55, zC: -0.55, drumY: 4.55, drumR: 0.55, mudY: 0.95, mudR: 0.34, top: 5.25, bot: 0.35, half: 1.35};
export const COND = {x0: -1.75, x1: 0.85, y: 1.05, r: 0.82};
export const GEN = {x0: 1.35, x1: 3.95, r: 0.78};
export const PUMP = {x: -1.9, y: 0.42, z: 1.7};
export const VALVE = {x: -1.95, y: 4.35, z: 0, lift: 0.09};
export const SHAFT = {x0: -2.75, x1: 4.55};
