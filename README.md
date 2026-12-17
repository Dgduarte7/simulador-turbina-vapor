# Simulador de turbina a vapor com caldeira

Simulador 3D interativo de uma pequena usina termelétrica a vapor de 5 MW, do fogo da caldeira ao gerador. Você abre a válvula, corta os cascos, levanta a tampa da turbina e acompanha o vapor pelo ciclo Rankine, enquanto os painéis mostram os números reais de cada etapa.

**Veja ao vivo:** https://dgduarte7.github.io/simulador-turbina-vapor/

**Vídeo (31 s):** [media/turbina.mp4](media/turbina.mp4)

![Rotor da turbina com a tampa aberta e os painéis do ciclo](media/rotor.jpg)

> Projeto de portfólio. A usina é um modelo didático com números plausíveis para uma turbina industrial pequena, não uma máquina específica.

## O que tem

- **Caldeira aquatubular tipo D:** queimador com chama, tambor de vapor com a água dentro, tambor de lama, feixe de convecção, parede d'água, serpentinas do superaquecedor e chaminé.
- **Turbina de 7 estágios** (um Curtis e seis de ação) com as pás crescendo de 23 mm a 148 mm, porque o vapor aumenta cerca de 177 vezes de volume entre a entrada e o escape. A tampa da carcaça abre para mostrar o rotor girando.
- **Gerador síncrono de 2 polos** (3600 rpm, 60 Hz), **condensador** com feixe de tubos e **bomba de alimentação**.
- **O fluido em movimento:** partículas coloridas para água, vapor saturado, vapor superaquecido, vapor úmido, gases de combustão e água de resfriamento, com velocidade proporcional à vazão.
- **Um comando só, a válvula de admissão.** Dela saem a potência no gerador (1,3 a 5,0 MW), o diagrama T-s do ciclo, a pressão em cada estágio, o triângulo de velocidades do último estágio e o balanço de energia.
- **Controles:** cinco câmeras, três modos de corte (vidro, seção e sólido), isolar um componente, abrir a tampa, seguir qualquer etapa do ciclo, arrastar a válvula, girar e dar zoom. Sem interação, a página roda um tour automático com o cursor de um operador.

![Vista da turbina, do gerador e do condensador em corte](media/capa.jpg)

## Detalhes técnicos

- Feito com three.js e a skill [teardown](https://github.com/elvarofficial/teardown) para Claude Code, que traz o estúdio, a captura de vídeo quadro a quadro e o gerador de áudio.
- **Uma fonte para todos os números** ([turbina-shared/ciclo.js](turbina-shared/ciclo.js)): propriedades da água tiradas das tabelas de vapor (IAPWS-IF97) e interpoladas, expansão com rendimento isentrópico de 85 % e pressões dos estágios pela lei de Stodola. A altura das pás sai da equação da continuidade. Na plena carga: 6,0 kg/s de vapor (21,6 t/h), 40 bar e 400 °C na entrada, título de 88 % no escape e rendimento global de 23,6 %.
- A geometria é toda construída em código ([turbina-shared/usina.js](turbina-shared/usina.js)): pás torcidas em malhas instanciadas, carcaça por revolução do perfil das pontas das pás e tubos que seguem caminhos com curvas nos cantos.
- O corte em seção usa um plano por equipamento, então cada casco abre no seu próprio centro enquanto as peças internas ficam inteiras.
- O filme é uma função pura do tempo: a mesma cena, o mesmo painel e a mesma trilha saem do mesmo roteiro ([turbina-shared/film.js](turbina-shared/film.js)), sem nada animado à mão.
- A página interativa compila os shaders antes do primeiro quadro e baixa a qualidade sozinha em placas de vídeo integradas.

## Estrutura

| Pasta | O que é |
|---|---|
| `index.html` | A página interativa já compilada, num arquivo só (funciona offline). |
| `turbina-shared/` | O modelo do ciclo, a geometria, o estúdio, o painel, o roteiro do filme, a página ao vivo e a trilha. |
| `turbina-film/`, `turbina-live/` | Pontos de entrada do filme e da página. |
| `media/` | O vídeo e as imagens deste README. |

## Rodar localmente

Abra o `index.html` no navegador. Ele já traz three.js e as fontes embutidos.

Para recompilar a partir do código, é preciso a skill teardown instalada (ela fornece o kit importado como `teardown-kit/...`):

```bash
node <pasta-da-skill>/sims/build.mjs ./turbina-live   # gera teardown-out/dist/turbina-live.html
node <pasta-da-skill>/sims/build.mjs ./turbina-film   # o filme, para capturar o vídeo
```

## Créditos

O kit de estúdio, a captura de quadros e o motor de som vêm da skill teardown, baseada em [whaleyxbt/claude-motion](https://github.com/whaleyxbt/claude-motion) (MIT). three.js é MIT. Fontes Inter e JetBrains Mono (OFL).
