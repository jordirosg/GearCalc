// Gràfics amb Chart.js (carregat com a global des del CDN).

const color = (nom) => getComputedStyle(document.documentElement).getPropertyValue(nom).trim();

const format = (dec) => new Intl.NumberFormat('ca-ES', { minimumFractionDigits: dec, maximumFractionDigits: dec }).format;
const f1 = format(1);
const f3 = format(3);

/**
 * Gràfic de línies amb una sèrie per al pinyó i una per a la roda.
 * Retorna null si Chart.js no està disponible.
 */
function crearGrafic(canvas, { series, titolX, titolY, tooltip, plugins = [] }) {
  const Chart = window.Chart;
  if (!Chart) {
    canvas.replaceWith(Object.assign(document.createElement('p'), {
      className: 'nota',
      textContent: "No s'ha pogut carregar Chart.js.",
    }));
    return null;
  }
  const text = color('--text-suau');
  const graella = color('--vora');
  return new Chart(canvas, {
    type: 'line',
    plugins,
    data: {
      datasets: [
        { label: series[0], data: [], borderColor: color('--pinyo'), borderWidth: 2, pointRadius: 0 },
        { label: series[1], data: [], borderColor: color('--roda'), borderWidth: 2, pointRadius: 0 },
      ],
    },
    options: {
      animation: false,
      maintainAspectRatio: false,
      parsing: false,
      interaction: { mode: 'index', intersect: false },
      scales: {
        x: {
          type: 'linear',
          title: { display: true, text: titolX, color: text },
          ticks: { color: text },
          grid: { color: graella },
        },
        y: {
          title: { display: true, text: titolY, color: text },
          ticks: { color: text },
          grid: { color: graella },
        },
      },
      plugins: {
        legend: { labels: { color: text, boxHeight: 2 } },
        tooltip: {
          callbacks: {
            label: (it) => `${it.dataset.label}: ${f3(it.parsed.y)}`,
            ...tooltip,
          },
        },
      },
    },
  });
}

/** Crea el gràfic de lliscament específic. */
export function crearGraficLliscament(canvas) {
  return crearGrafic(canvas, {
    series: ['ζ₁ pinyó', 'ζ₂ roda'],
    titolX: "Posició sobre la línia d'engranament respecte al pol C (mm)",
    titolY: 'ζ',
    tooltip: { title: (it) => (it.length ? `g − g_C = ${f3(it[0].parsed.x)} mm` : '') },
  });
}

/** Zones no admissibles (sota les corbes), x₁ actual i punt d'equilibri (a sobre). */
const marquesFlexio = {
  id: 'marquesFlexio',
  beforeDatasetsDraw(grafic) {
    const d = grafic.$flexio;
    if (!d || !d.punts.length) return;
    const { ctx, chartArea: { left, right, top, bottom }, scales: { x } } = grafic;
    const [inici, final] = d.admissible ?? [d.xMax, d.xMax];
    const px = (v) => Math.min(right, Math.max(left, x.getPixelForValue(v)));
    ctx.save();
    ctx.fillStyle = color('--text-suau');
    ctx.globalAlpha = 0.16;
    ctx.fillRect(left, top, px(inici) - left, bottom - top);
    ctx.fillRect(px(final), top, right - px(final), bottom - top);
    ctx.restore();
  },
  afterDatasetsDraw(grafic) {
    const d = grafic.$flexio;
    if (!d || !d.punts.length) return;
    const { ctx, chartArea: { top, bottom }, scales: { x, y } } = grafic;
    ctx.save();
    ctx.strokeStyle = color('--text');
    ctx.lineWidth = 1.5;
    if (d.actual && d.actual.x1 >= d.xMin && d.actual.x1 <= d.xMax) {
      const px = x.getPixelForValue(d.actual.x1);
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(px, top);
      ctx.lineTo(px, bottom);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (d.equilibri) {
      ctx.fillStyle = color('--superficie');
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x.getPixelForValue(d.equilibri.x1), y.getPixelForValue(d.equilibri.carrega[1]), 5, 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  },
};

/** Crea el gràfic d'equilibri de flexió: càrrega de cada roda en funció de x₁. */
export function crearGraficFlexio(canvas) {
  return crearGrafic(canvas, {
    series: ['Pinyó', 'Roda'],
    titolX: 'x₁ (x₂ = Σx − x₁)',
    titolY: 'Y_F · Y_S equivalent',
    plugins: [marquesFlexio],
    tooltip: {
      title: (it) => {
        const p = it.length && it[0].raw.punt;
        return p ? `x₁ = ${f3(p.x1)} · x₂ = ${f3(p.x2)}` : '';
      },
      footer: (it) => {
        const p = it.length && it[0].raw.punt;
        return p ? `S_F1 / S_F2 = ${f3(p.relacioSF)}` : '';
      },
    },
  });
}

/** Actualitza el gràfic amb el resultat de corbesFlexio(). */
export function actualitzarGraficFlexio(grafic, dades) {
  if (!grafic) return;
  const { punts, xMin, xMax } = dades;
  grafic.$flexio = dades;
  for (const i of [0, 1]) {
    grafic.data.datasets[i].data = punts.map((punt) => ({ x: punt.x1, y: punt.carrega[i], punt }));
  }
  const { x, y } = grafic.options.scales;
  x.min = xMin;
  x.max = xMax;
  x.ticks.callback = (v) => f1(v);
  x.ticks.includeBounds = false;
  y.ticks.includeBounds = false;
  if (punts.length) {
    // la corba de la roda que es debilita es dispara: es talla perquè el creuament es vegi bé
    const min = Math.min(...punts.flatMap((p) => p.carrega));
    const max = Math.min(
      Math.max(...punts.flatMap((p) => p.carrega)),
      1.6 * Math.max(...punts.map((p) => Math.min(...p.carrega))),
    );
    const marge = 0.06 * (max - min);
    y.min = min - marge;
    y.max = max + marge;
  }
  grafic.update();
}

/** Actualitza el gràfic amb el resultat de lliscamentEspecific(). */
export function actualitzarGraficLliscament(grafic, dades) {
  if (!grafic) return;
  const { g, zeta1, zeta2, gC } = dades;
  grafic.data.datasets[0].data = g.map((gi, i) => ({ x: gi - gC, y: zeta1[i] }));
  grafic.data.datasets[1].data = g.map((gi, i) => ({ x: gi - gC, y: zeta2[i] }));
  // límits raonables: ζ tendeix a −∞ a prop dels punts T
  const tots = [...zeta1, ...zeta2];
  grafic.options.scales.y.min = Math.max(-4, Math.floor(Math.min(...tots)));
  grafic.options.scales.y.max = 1;
  grafic.update();
}

/** Torna a llegir els colors del tema (després de canviar el tema o els colors). */
export function actualitzarColorsGrafic(grafic) {
  if (!grafic) return;
  const text = color('--text-suau');
  const graella = color('--vora');
  grafic.data.datasets[0].borderColor = color('--pinyo');
  grafic.data.datasets[1].borderColor = color('--roda');
  for (const eix of Object.values(grafic.options.scales)) {
    eix.title.color = text;
    eix.ticks.color = text;
    eix.grid.color = graella;
  }
  grafic.options.plugins.legend.labels.color = text;
  grafic.update();
}
