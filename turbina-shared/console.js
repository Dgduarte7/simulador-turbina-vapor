// O painel da usina: título e a potência no gerador no alto à esquerda, o diagrama T-s e o triângulo de velocidades do
// último estágio à esquerda, o transporte embaixo à esquerda (pausa, válvula, reprodução), a legenda do fluido no alto
// ao centro, o componente seguido, a pressão nos estágios e o balanço de energia à direita, câmera / corte / camadas
// embaixo à direita, o ciclo do vapor embaixo ao centro (clique para seguir), e rótulos com linhas finas até a usina.
// Layout fixo de 1600 x 900 em CSS; update(s) redesenha cada parte viva a partir do estado do quadro.
import {COMPS, DOME, NST, P, STAGES, compState, tsPath} from './ciclo.js';

export const C = {ink: '#16181b', mute: '#8b8f95', faint: '#c9ccd0', line: '#e1e3e6', panel: 'rgba(248,248,249,.94)', red: '#d6182b', blue: '#2f86e0', grey: '#9aa3ad', orange: '#f05a23', wet: '#7fb0e0', gas: '#5a5f67', cool: '#2fc0d0'};
export const CAMS = ['geral', 'caldeira', 'turbina', 'rotor', 'condensador'];
export const CUTS = ['vidro', 'secao', 'solido'];
export const OVERLAYS = ['rotulos', 'fluxo', 'setas', 'isolar', 'abrir', 'graficos'];
const LABEL = {geral: 'GERAL', caldeira: 'CALDEIRA', turbina: 'TURBINA', rotor: 'ROTOR', condensador: 'CONDENSADOR', vidro: 'VIDRO', secao: 'SEÇÃO', solido: 'SÓLIDO', rotulos: 'RÓTULOS', fluxo: 'FLUXO', setas: 'SETAS', isolar: 'ISOLAR', abrir: 'ABRIR', graficos: 'GRÁFICOS'};
const SHORT = ['CALDEIRA', 'SUPERAQ.', 'VÁLVULA', 'TURBINA', 'CONDENS.', 'BOMBA'];
const CSS = `
#app{font-family:Inter,system-ui,sans-serif;color:${C.ink};-webkit-font-smoothing:antialiased;font-variant-numeric:tabular-nums}
.ui{position:absolute;inset:0;pointer-events:none}
.pn{position:absolute;background:${C.panel};border:1px solid ${C.line};box-shadow:0 1px 2px rgba(20,22,26,.04)}
.cp{font-size:9.6px;font-weight:600;letter-spacing:1.5px;text-transform:uppercase;white-space:nowrap}
.mu{color:${C.mute}}
.tb{position:absolute;height:19px;padding:0 7px;display:flex;align-items:center;justify-content:center;font-size:8.8px;font-weight:600;letter-spacing:.9px;text-transform:uppercase;border:1px solid ${C.line};background:#fff;color:${C.ink};white-space:nowrap}
.call{position:absolute;white-space:nowrap;background:rgba(248,248,249,.9);padding:2px 6px 3px;margin-left:-6px}
.call b{display:block;font-size:11.5px;font-weight:600;letter-spacing:.1px}
.call span{display:block;font-size:8.6px;font-weight:500;letter-spacing:1.4px;color:${C.mute};text-transform:uppercase;margin-top:2px}
.cur{position:absolute;left:0;top:0;z-index:50;filter:drop-shadow(0 1px 2px rgba(0,0,0,.3))}
.ring{position:absolute;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;border:1.5px solid ${C.red};opacity:0;z-index:49}
`;
const el = (h) => {
  const d = document.createElement('div');
  d.innerHTML = h.trim();
  return d.firstElementChild;
};
// número no jeito brasileiro: vírgula decimal
export const br = (v, d = 0) => v.toFixed(d).replace('.', ',');

export function createConsole(app) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const ui = el(`<div class="ui"></div>`);
  app.appendChild(ui);
  const add = (h) => {
    const n = el(h);
    ui.appendChild(n);
    return n;
  };

  // ------------------------------------------------------------ título e potência
  add(`<div class="pn" style="left:24px;top:22px;width:270px;height:236px;border-color:transparent"></div>`);
  add(`<div style="position:absolute;left:35px;top:33px;width:43px;height:3px;background:${C.red}"></div>`);
  add(`<div style="position:absolute;left:35px;top:47px;font-size:24px;font-weight:700;letter-spacing:-.2px">Turbina a Vapor <span style="color:${C.red}">·</span> Caldeira</div>`);
  add(`<div class="cp" style="position:absolute;left:35px;top:81px;font-weight:500;letter-spacing:1.6px;font-size:9.2px">CICLO RANKINE &nbsp;•&nbsp; 40 BAR / 400 °C &nbsp;•&nbsp; 3600 RPM &nbsp;•&nbsp; 60 HZ</div>`);
  const pwBig = add(`<div style="position:absolute;left:33px;top:103px;font-size:56px;font-weight:800;letter-spacing:-3px;color:${C.red};line-height:1"></div>`);
  const pwUnit = add(`<div style="position:absolute;top:139px;font-size:15px;font-weight:700;color:${C.red}">MW</div>`);
  add(`<div style="position:absolute;left:35px;top:166px;width:247px;height:6px;border:1px solid ${C.faint};border-top:none"></div>`);
  add(`<div style="position:absolute;left:35px;top:174px;width:247px;height:9px;background:#e6e7e9"></div>`);
  const pwFill = add(`<div style="position:absolute;left:35px;top:174px;height:9px;background:${C.red}"></div>`);
  add(`<div class="cp mu" style="position:absolute;left:35px;top:188px;font-size:9px;font-weight:500">0</div>`);
  add(`<div class="cp" style="position:absolute;right:${1600 - 282}px;top:188px;font-size:9px;font-weight:500">POTÊNCIA NO GERADOR · 5 MW</div>`);
  add(`<div style="position:absolute;left:35px;top:206px;width:247px;height:1px;background:${C.faint}"></div>`);
  add(`<div style="position:absolute;left:35px;top:213px;font-size:12.5px;font-weight:500">Gerador síncrono · 2 polos</div>`);
  const rpmTxt = add(`<div class="cp mu" style="position:absolute;left:35px;top:232px;font-weight:500"></div>`);

  // ------------------------------------------------------------ diagrama T-s
  add(`<div class="pn" data-g="graficos" style="left:35px;top:274px;width:247px;height:208px"></div>`);
  add(`<div class="cp" data-g="graficos" style="position:absolute;left:46px;top:286px;font-weight:700">DIAGRAMA T-s</div>`);
  const tsEta = add(`<div class="cp mu" data-g="graficos" style="position:absolute;right:${1600 - 271}px;top:286px;font-weight:500"></div>`);
  const ts = add(`<svg data-g="graficos" style="position:absolute;left:44px;top:301px" width="230" height="150"></svg>`);
  add(`<div data-g="graficos" style="position:absolute;left:46px;top:456px;width:226px;height:1px;background:${C.line}"></div>`);
  const tsCap = add(`<div data-g="graficos" style="position:absolute;left:46px;top:462px;font-size:9.5px;color:${C.mute}"></div>`);

  // ------------------------------------------------------------ triângulo de velocidades
  add(`<div class="pn" data-g="graficos" style="left:35px;top:490px;width:247px;height:192px"></div>`);
  add(`<div class="cp" data-g="graficos" style="position:absolute;left:46px;top:502px;font-weight:700">TRIÂNGULO DE VELOCIDADES</div>`);
  add(`<div class="cp mu" data-g="graficos" style="position:absolute;left:46px;top:516px;font-size:8.6px;font-weight:500">ÚLTIMO ESTÁGIO · NA SAÍDA DOS BOCAIS</div>`);
  const vt = add(`<svg data-g="graficos" style="position:absolute;left:46px;top:528px" width="226" height="124"></svg>`);
  add(`<div data-g="graficos" style="position:absolute;left:46px;top:654px;width:226px;height:1px;background:${C.line}"></div>`);
  const vtCap = add(`<div data-g="graficos" style="position:absolute;left:46px;top:661px;font-size:9.5px;color:${C.mute}"></div>`);

  // ------------------------------------------------------------ transporte
  add(`<div class="pn" style="left:35px;top:774px;width:259px;height:111px"></div>`);
  const btn = {};
  btn.pause = add(`<div class="tb" style="left:45px;top:782px;width:99px;height:26px;background:${C.red};color:#fff;border-color:${C.red};font-size:9.6px">❚❚ &nbsp;PAUSAR</div>`);
  btn.back = add(`<div class="tb" style="left:149px;top:782px;width:66px;height:26px;font-size:9.6px">−10 %</div>`);
  btn.fwd = add(`<div class="tb" style="left:219px;top:782px;width:66px;height:26px;font-size:9.6px">+10 %</div>`);
  add(`<div class="cp" style="position:absolute;left:45px;top:818px;font-weight:500">VÁLVULA DE ADMISSÃO</div>`);
  const valveVal = add(`<div class="cp" style="position:absolute;right:${1600 - 284}px;top:818px;font-weight:700"></div>`);
  const SL = {x: 46, w: 238};
  add(`<div style="position:absolute;left:${SL.x}px;top:836px;width:${SL.w}px;height:2px;background:#e1e3e6"></div>`);
  const valveKnob = add(`<div style="position:absolute;top:831px;width:9px;height:11px;margin-left:-4.5px;background:${C.red}"></div>`);
  add(`<div class="cp" style="position:absolute;left:45px;top:851px;font-weight:500">REPRODUÇÃO</div>`);
  const playVal = add(`<div class="cp" style="position:absolute;right:${1600 - 284}px;top:851px;font-weight:700"></div>`);
  add(`<div style="position:absolute;left:${SL.x}px;top:869px;width:${SL.w}px;height:2px;background:#e1e3e6"></div>`);
  const playKnob = add(`<div style="position:absolute;top:864px;width:9px;height:11px;margin-left:-4.5px;background:${C.red}"></div>`);

  // ------------------------------------------------------------ legenda
  add(`<div class="pn" style="left:470px;top:27px;width:660px;height:40px;border-color:transparent"></div>`);
  add(`<div class="cp" style="position:absolute;left:300px;right:300px;top:36px;display:flex;justify-content:center;gap:15px;font-weight:500;font-size:9.2px">
    ${[['ÁGUA', C.blue], ['VAPOR SATURADO', C.grey], ['SUPERAQUECIDO', C.orange], ['VAPOR ÚMIDO', C.wet], ['GASES', C.gas], ['RESFRIAMENTO', C.cool]].map(([n, c]) => `<span><i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${c};vertical-align:-1px;margin-right:6px"></i>${n}</span>`).join('')}</div>`);
  add(`<div class="cp mu" style="position:absolute;left:300px;right:300px;top:53px;text-align:center;font-weight:500;font-size:8.4px">FLUXO ESQUEMÁTICO · A VELOCIDADE SEGUE A VAZÃO</div>`);

  // ------------------------------------------------------------ componente seguido
  add(`<div class="pn" style="left:1318px;top:36px;width:245px;height:226px"></div>`);
  const compNo = add(`<div class="cp" style="position:absolute;left:1329px;top:47px;font-weight:500"></div>`);
  add(`<div class="cp mu" style="position:absolute;right:${1600 - 1552}px;top:47px;font-weight:500">SEGUINDO</div>`);
  const compBig = add(`<div style="position:absolute;left:1329px;top:61px;font-size:22px;font-weight:700;letter-spacing:-.2px"></div>`);
  const compList = add(`<div style="position:absolute;left:1329px;top:94px"></div>`);
  add(`<div style="position:absolute;left:1329px;top:186px;width:224px;height:1px;background:${C.line}"></div>`);
  const pBig = add(`<div style="position:absolute;left:1328px;top:193px;font-size:34px;font-weight:800;letter-spacing:-1.4px;color:${C.red};line-height:1"></div>`);
  const pUnit = add(`<div style="position:absolute;top:195px;font-size:10.5px;font-weight:600;letter-spacing:1px;line-height:1.35"></div>`);
  const what = add(`<div class="cp mu" style="position:absolute;left:1329px;top:236px;font-weight:500;font-size:8.6px"></div>`);

  // ------------------------------------------------------------ pressão nos estágios
  add(`<div class="pn" data-g="graficos" style="left:1318px;top:270px;width:245px;height:186px"></div>`);
  add(`<div class="cp" data-g="graficos" style="position:absolute;left:1329px;top:281px;font-weight:700">PRESSÃO NOS ESTÁGIOS</div>`);
  const stg = add(`<svg data-g="graficos" style="position:absolute;left:1326px;top:297px" width="232" height="154"></svg>`);

  // ------------------------------------------------------------ balanço de energia
  add(`<div class="pn" data-g="graficos" style="left:1318px;top:464px;width:245px;height:160px"></div>`);
  add(`<div class="cp" data-g="graficos" style="position:absolute;left:1329px;top:475px;font-weight:700">BALANÇO DE ENERGIA</div>`);
  add(`<div class="cp mu" data-g="graficos" style="position:absolute;right:${1600 - 1552}px;top:475px;font-weight:500">MW</div>`);
  const en = add(`<svg data-g="graficos" style="position:absolute;left:1326px;top:490px" width="232" height="130"></svg>`);

  // ------------------------------------------------------------ câmera, corte, camadas
  add(`<div class="pn" style="left:1296px;top:720px;width:268px;height:165px"></div>`);
  const group = (title, keys, y) => {
    add(`<div class="cp mu" style="position:absolute;left:1305px;top:${y}px;font-weight:500">${title}</div>`);
    let x = 1305;
    let yy = y + 15;
    keys.forEach((k) => {
      const w = Math.round(LABEL[k].length * 6.2 + 14);
      if (x + w > 1556) {
        x = 1305;
        yy += 23;
      }
      btn[k] = add(`<div class="tb" style="left:${x}px;top:${yy}px;width:${w}px">${LABEL[k]}</div>`);
      x += w + 4;
    });
  };
  group('CÂMERA', CAMS, 727);
  group('CORTE', CUTS, 794);
  group('CAMADAS', OVERLAYS, 838);

  // ------------------------------------------------------------ o ciclo do vapor
  add(`<div class="pn" style="left:612px;top:776px;width:376px;height:112px"></div>`);
  add(`<div class="cp mu" style="position:absolute;left:0;right:0;top:784px;text-align:center;font-weight:500"><span style="color:${C.ink}">CICLO DO VAPOR</span> &nbsp;— &nbsp;CLIQUE PARA SEGUIR</div>`);
  const fo = add(`<svg style="position:absolute;left:630px;top:800px" width="340" height="52"></svg>`);
  add(`<div class="cp mu" style="position:absolute;left:0;right:0;top:856px;text-align:center;font-weight:500">A MESMA ÁGUA EM CIRCUITO FECHADO · 21,6 T/H À PLENA CARGA</div>`);
  add(`<div class="cp" style="position:absolute;left:0;right:0;top:872px;text-align:center;font-weight:500;color:${C.mute};font-size:8.4px">ARRASTE PARA GIRAR &nbsp;·&nbsp; ROLE PARA ZOOM &nbsp;·&nbsp; H ESCONDE O PAINEL</div>`);
  const foX = (i) => 30 + i * 56;

  // ------------------------------------------------------------ rótulos e o ponteiro
  const callSvg = add(`<svg style="position:absolute;inset:0;overflow:visible" width="1600" height="900"></svg>`);
  const callG = add(`<div style="position:absolute;inset:0"></div>`);
  const ring = add(`<div class="ring"></div>`);
  const cur = add(`<div class="cur"><svg width="22" height="22" viewBox="0 0 34 34"><path d="M4 3 L30 13.5 L17.5 17.5 L13.5 30 Z" fill="#111" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/></svg></div>`);
  const centre = (n) => {
    const r = n.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  };
  const foSpot = (i) => [630 + foX(i), 800 + 16];
  const spots = Object.fromEntries(Object.entries(btn).map(([k, n]) => [k, centre(n)]));
  const knobX = (v) => SL.x + v * SL.w;
  const pointer = (c) => {
    cur.style.display = c.x < 0 ? 'none' : 'block';
    cur.style.transform = `translate(${(c.x - 3).toFixed(2)}px, ${(c.y - 2).toFixed(2)}px) scale(${c.press ? 0.88 : 1})`;
    ring.style.left = `${c.ringX}px`;
    ring.style.top = `${c.ringY}px`;
    ring.style.opacity = String(c.ring * 0.85);
    ring.style.transform = `scale(${(0.35 + 0.9 * (1 - c.ring)).toFixed(3)})`;
  };
  const setBtn = (k, on, col) => {
    btn[k].style.background = on ? col : '#fff';
    btn[k].style.color = on ? '#fff' : C.ink;
    btn[k].style.borderColor = on ? col : C.line;
  };

  // os gráficos só mudam com a carga e o componente: redesenha quando um dos dois muda
  let lastKey = '';
  return {
    spots,
    foSpot,
    valveKnob: (v) => [knobX(v), 836],
    playKnob: (v) => [knobX(v), 869],
    btn,
    root: ui,
    update(s) {
      const pl = s.pl;
      pwBig.textContent = br(pl.Pel, 2);
      pwUnit.style.left = `${38 + pwBig.getBoundingClientRect().width + 6}px`;
      pwFill.style.width = `${Math.min(247, (pl.Pel / 5) * 247).toFixed(1)}px`;
      rpmTxt.innerHTML = `<b style="color:${C.ink}">${s.rpm}</b> RPM &nbsp;·&nbsp; ROTOR EM CÂMERA LENTA`;
      valveVal.textContent = `${Math.round(s.valveK * 100)} %`;
      valveKnob.style.left = `${knobX(s.valveK).toFixed(1)}px`;
      playVal.textContent = s.playText;
      playKnob.style.left = `${knobX(s.playK).toFixed(1)}px`;
      btn.pause.innerHTML = s.paused ? '▶ &nbsp;SEGUIR' : '❚❚ &nbsp;PAUSAR';

      const ci = COMPS.findIndex((c) => c.id === s.comp);
      const key = `${pl.L.toFixed(4)}|${s.comp}`;
      if (key !== lastKey) {
        lastKey = key;
        // componente
        const cs = compState(s.comp, pl);
        compNo.innerHTML = `PASSO <b>${ci + 1}</b> DE 6`;
        compBig.textContent = COMPS[ci].nome;
        compList.innerHTML = COMPS.map((c, i) => `<div class="cp" style="height:15px;display:flex;align-items:center;gap:10px;font-weight:500;font-size:9px;color:${i === ci ? C.ink : C.mute}"><i style="display:block;width:26px;height:2px;background:${i === ci ? C.red : C.line}"></i>${i + 1} · ${c.nome}</div>`).join('');
        pBig.textContent = br(cs.p, cs.p < 1 ? 2 : cs.p < 10 ? 1 : 0);
        pUnit.style.left = `${1334 + pBig.getBoundingClientRect().width + 8}px`;
        pUnit.innerHTML = `BAR &nbsp;<span style="color:${C.ink}">${Math.round(cs.T)} °C</span><br><span style="color:${C.mute};letter-spacing:1.4px;font-weight:500">NA SAÍDA</span>`;
        what.textContent = cs.what;

        // T-s: a cúpula, o ciclo, o trecho do componente em vermelho
        {
          const X = (sv) => 22 + (sv / 9.2) * 200;
          const Y = (T) => 132 - (T / 430) * 124;
          const pth = (pts) => pts.map(([a, b], i) => `${i ? 'L' : 'M'}${X(a).toFixed(1)} ${Y(b).toFixed(1)}`).join('');
          let h = `<path d="${pth(DOME)}" fill="rgba(47,134,224,.06)" stroke="${C.faint}" stroke-width="1"/>`;
          h += `<line x1="${X(0)}" x2="${X(9.2)}" y1="${Y(0)}" y2="${Y(0)}" stroke="${C.ink}" stroke-width=".8"/><line x1="${X(0)}" x2="${X(0)}" y1="${Y(430)}" y2="${Y(0)}" stroke="${C.ink}" stroke-width=".8"/>`;
          for (const T of [100, 200, 300, 400]) h += `<text x="${X(0) - 3}" y="${Y(T) + 2}" font-size="6.5" text-anchor="end" fill="${C.mute}">${T}</text><line x1="${X(0)}" x2="${X(0) + 3}" y1="${Y(T)}" y2="${Y(T)}" stroke="${C.ink}" stroke-width=".6"/>`;
          for (const sv of [2, 4, 6]) h += `<text x="${X(sv)}" y="${Y(0) + 9}" font-size="6.5" text-anchor="middle" fill="${C.mute}">${sv}</text>`;
          h += `<text x="2" y="8" font-size="6.5" fill="${C.mute}">T °C</text><text x="${X(9.2)}" y="${Y(0) + 9}" font-size="6.2" letter-spacing=".6" text-anchor="end" fill="${C.mute}">s kJ/kg·K</text>`;
          const seg = tsPath(pl);
          for (const c of COMPS) if (c.id !== s.comp) h += `<path d="${pth(seg[c.id])}" fill="none" stroke="${C.ink}" stroke-width="1.2"/>`;
          h += `<path d="${pth(seg[s.comp])}" fill="none" stroke="${C.red}" stroke-width="2.6" stroke-linecap="round"/>`;
          // os pontos numerados no fim de cada trecho
          COMPS.forEach((c, i) => {
            const p = seg[c.id][seg[c.id].length - 1];
            if (c.id === 'bomba') return;
            const on = c.id === s.comp;
            const dx = c.id === 'condensador' ? -9 : c.id === 'turbina' ? 8 : c.id === 'valvula' ? 8 : -9;
            const dy = c.id === 'superaq' ? -5 : c.id === 'valvula' ? -4 : 3;
            h += `<circle cx="${X(p[0]).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="${on ? 3.4 : 2.2}" fill="${on ? C.red : '#fff'}" stroke="${on ? C.red : C.ink}" stroke-width="1"/>`;
            h += `<text x="${(X(p[0]) + dx).toFixed(1)}" y="${(Y(p[1]) + dy).toFixed(1)}" font-size="7.4" font-weight="600" text-anchor="middle" fill="${on ? C.red : C.ink}">${i + 1}</text>`;
          });
          ts.innerHTML = h;
          tsEta.innerHTML = `η <b style="color:${C.ink}">${br(pl.eta * 100, 1)} %</b> GLOBAL`;
          tsCap.innerHTML = `Título no escape <b style="color:${C.ink}">${br(pl.ex.x * 100, 1)} %</b> &nbsp;·&nbsp; entra a <b style="color:${C.ink}">${br(pl.p1, 1)}</b> bar`;
        }

        // triângulo de velocidades: u (pás) na horizontal, o jato c1 a 17°, a velocidade relativa w1 = c1 − u
        {
          const k = 0.36;
          const ox = 14;
          const oy = 100;
          const a = (pl.alpha * Math.PI) / 180;
          const c1x = pl.c1 * Math.cos(a) * k;
          const c1y = -pl.c1 * Math.sin(a) * k;
          const ux = pl.u * k;
          const arrow = (x1, y1, x2, y2, col, w, dash = '') => {
            const ang = Math.atan2(y2 - y1, x2 - x1);
            const hx = x2 - 7 * Math.cos(ang - 0.38);
            const hy = y2 - 7 * Math.sin(ang - 0.38);
            const gx = x2 - 7 * Math.cos(ang + 0.38);
            const gy = y2 - 7 * Math.sin(ang + 0.38);
            return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${col}" stroke-width="${w}" ${dash}/><path d="M${x2.toFixed(1)} ${y2.toFixed(1)}L${hx.toFixed(1)} ${hy.toFixed(1)}L${gx.toFixed(1)} ${gy.toFixed(1)}Z" fill="${col}"/>`;
          };
          let h = `<line x1="0" x2="226" y1="${oy}" y2="${oy}" stroke="${C.line}"/>`;
          h += arrow(ox, oy, ox + c1x, oy + c1y, C.ink, 1.6);
          h += arrow(ox + ux, oy, ox + c1x, oy + c1y, C.mute, 1.2, 'stroke-dasharray="3 2"');
          h += arrow(ox, oy, ox + ux, oy, C.red, 2.2);
          h += `<path d="M${ox + 30} ${oy}A30 30 0 0 0 ${(ox + 30 * Math.cos(a)).toFixed(1)} ${(oy - 30 * Math.sin(a)).toFixed(1)}" fill="none" stroke="${C.mute}" stroke-width=".8"/><text x="${ox + 34}" y="${oy - 4}" font-size="7" fill="${C.mute}">17°</text>`;
          h += `<text x="${(ox + c1x * 0.55).toFixed(1)}" y="${(oy + c1y * 0.55 - 8).toFixed(1)}" font-size="8.5" font-weight="600" fill="${C.ink}">c₁ ${Math.round(pl.c1)} m/s</text>`;
          h += `<text x="${(ox + ux / 2).toFixed(1)}" y="${oy + 13}" font-size="8.5" font-weight="600" text-anchor="middle" fill="${C.red}">u ${Math.round(pl.u)} m/s</text>`;
          h += `<text x="${(ox + (ux + c1x) / 2 + 6).toFixed(1)}" y="${(oy + c1y / 2 + 12).toFixed(1)}" font-size="8" fill="${C.mute}">w₁</text>`;
          h += `<text x="0" y="10" font-size="7" letter-spacing=".8" fill="${C.mute}">JATO DO BOCAL × VELOCIDADE DA PÁ</text>`;
          vt.innerHTML = h;
          vtCap.innerHTML = `u / c₁ <b style="color:${C.ink}">${br(pl.u / pl.c1, 2)}</b> &nbsp;·&nbsp; ideal na ação ≈ 0,47`;
        }

        // estágios: barra de pressão (log) e, embaixo, a altura da pá
        {
          const W = 232;
          const n = NST + 1;
          const bw = 20;
          const X = (i) => 22 + i * 25.5;
          const lg = (p) => (Math.log10(p) + 1) / (Math.log10(45) + 1);
          const Y = (p) => 96 - lg(p) * 82;
          let h = '';
          h += `<text x="${W - 4}" y="7" font-size="6.2" letter-spacing=".6" text-anchor="end" fill="${C.mute}">BAR · ESCALA LOG</text>`;
          for (const [p, l] of [[40, '40'], [10, '10'], [1, '1'], [0.1, '0,1']]) h += `<line x1="18" x2="${W - 4}" y1="${Y(p)}" y2="${Y(p)}" stroke="${C.line}" stroke-width=".7"/><text x="15" y="${Y(p) + 2}" font-size="6.5" text-anchor="end" fill="${C.mute}">${l}</text>`;
          const ps = [pl.p1, ...pl.stages.map((o) => o.p)];
          ps.forEach((p, i) => {
            const x = X(i);
            const col = i === 0 ? C.orange : pl.stages[i - 1].x < 1 ? C.wet : C.orange;
            h += `<rect x="${x}" y="${Y(p).toFixed(1)}" width="${bw - 6}" height="${(96 - Y(p)).toFixed(1)}" fill="${col}" opacity="${s.comp === 'turbina' || s.comp === 'valvula' ? 0.9 : 0.6}"/>`;
            h += `<text x="${x + (bw - 6) / 2}" y="${(Y(p) - 3).toFixed(1)}" font-size="6.2" text-anchor="middle" fill="${C.ink}">${p >= 10 ? Math.round(p) : br(p, p < 1 ? 2 : 1)}</text>`;
            h += `<text x="${x + (bw - 6) / 2}" y="106" font-size="6.5" font-weight="600" text-anchor="middle" fill="${C.mute}">${i === 0 ? 'ENT' : i === 1 ? 'C' : i}</text>`;
            if (i > 0) {
              const hb = STAGES[i - 1].h;
              const hh = Math.max(2, hb * 230);
              h += `<rect x="${x + 2}" y="${(146 - hh).toFixed(1)}" width="${bw - 10}" height="${hh.toFixed(1)}" fill="#cfd2d6" stroke="${C.ink}" stroke-width=".6"/>`;
              h += `<text x="${x + (bw - 6) / 2}" y="${(143 - hh).toFixed(1)}" font-size="6" text-anchor="middle" fill="${C.mute}">${Math.round(hb * 1000)}</text>`;
            }
          });
          h += `<text x="18" y="118" font-size="6.2" letter-spacing=".8" fill="${C.mute}">ALTURA DA PÁ, MM · O VAPOR CRESCE ${Math.round(STAGES[NST - 1].vFull / 0.0733)}×</text>`;
          stg.innerHTML = h;
        }

        // balanço: o que entra no fogo, o que vira eletricidade, o que vai embora no condensador
        {
          const rows = [
            ['COMBUSTÍVEL', pl.Qfuel, C.gas],
            ['VAPOR GERADO', pl.Qsteam, C.orange],
            ['EIXO DA TURBINA', pl.Pturb, C.grey],
            ['GERADOR', pl.Pel, C.red],
            ['CONDENSADOR', pl.Qcond, C.cool],
          ];
          const max = 22;
          let h = '';
          rows.forEach(([n, v, col], i) => {
            const y = 6 + i * 20;
            h += `<text x="3" y="${y + 6}" font-size="6.8" letter-spacing=".9" font-weight="600" fill="${n === 'GERADOR' ? C.ink : C.mute}">${n}</text>`;
            h += `<rect x="3" y="${y + 9}" width="${((v / max) * 190).toFixed(1)}" height="5" fill="${col}"/>`;
            h += `<text x="226" y="${y + 14}" font-size="8.5" font-weight="600" text-anchor="end" fill="${n === 'GERADOR' ? C.red : C.ink}">${br(v, 1)}</text>`;
          });
          h += `<text x="3" y="${6 + 5 * 20 + 12}" font-size="7" letter-spacing=".8" fill="${C.mute}">RENDIMENTO GLOBAL <tspan font-weight="700" fill="${C.ink}">${br(pl.eta * 100, 1)} %</tspan> · ${br(P.etaB * 100, 0)} % NA CALDEIRA</text>`;
          en.innerHTML = h;
        }

        // o ciclo: seis componentes em sequência, o seguido em vermelho
        {
          let h = '';
          COMPS.forEach((c, i) => {
            const x = foX(i);
            if (i) h += `<line x1="${x - 44}" x2="${x - 13}" y1="16" y2="16" stroke="${C.faint}"/><path d="M${x - 13} 16l-5 -3v6z" fill="${C.faint}"/>`;
            const on = c.id === s.comp;
            h += `<circle cx="${x}" cy="16" r="11.5" fill="${on ? C.red : '#fff'}" stroke="${on ? C.red : C.faint}" stroke-width="${on ? 1.8 : 1}"/>`;
            if (on) h += `<circle cx="${x}" cy="16" r="15" fill="none" stroke="${C.red}" stroke-width=".8" opacity=".55"/>`;
            h += `<text x="${x}" y="19.5" font-size="10" text-anchor="middle" font-weight="600" fill="${on ? '#fff' : C.ink}">${i + 1}</text>`;
            h += `<text x="${x}" y="44" font-size="7.2" letter-spacing=".8" text-anchor="middle" font-weight="600" fill="${on ? C.ink : C.mute}">${SHORT[i]}</text>`;
          });
          fo.innerHTML = h;
        }
      }

      for (const k of CAMS) setBtn(k, s.cam === k, C.ink);
      for (const k of CUTS) setBtn(k, s.cut === k, C.ink);
      for (const k of OVERLAYS) setBtn(k, !!s.overlays[k], C.red);

      // rótulos: o nome, uma linha fina até o ponto na usina
      let lh = '';
      let ch = '';
      for (const c of s.callouts) {
        if (c.o < 0.02 || !c.at) continue;
        const [ax, ay] = c.at;
        const [lx, ly] = c.label;
        const [ex, fx] = c.left ? [lx + c.w, lx] : [lx, lx + c.w];
        lh += `<polyline points="${ax.toFixed(1)},${ay.toFixed(1)} ${ex.toFixed(1)},${(ly + 16).toFixed(1)} ${fx.toFixed(1)},${(ly + 16).toFixed(1)}" fill="none" stroke="${C.mute}" stroke-width=".8" opacity="${c.o.toFixed(2)}"/><circle cx="${ax.toFixed(1)}" cy="${ay.toFixed(1)}" r="2" fill="${C.ink}" opacity="${c.o.toFixed(2)}"/>`;
        if (c.name) ch += `<div class="call" style="left:${lx.toFixed(1)}px;top:${(ly - 10).toFixed(1)}px;opacity:${c.o.toFixed(2)}"><b>${c.name}</b><span>${c.sub}</span></div>`;
      }
      callSvg.innerHTML = lh;
      callG.innerHTML = ch;
      pointer(s.cursor);
    },
    pointer,
  };
}
