// Diseños alternativos: Pizarra, Editorial y Azulejo. Se dibujan enteros aquí,
// sin imágenes de fondo, con los colores de la paleta elegida. Sirven igual para
// la hoja A5 y para la historia de Instagram, que solo cambia de alto.
//
// document.js y este archivo se importan el uno al otro: aquí arriba no se puede
// usar nada suyo fuera de una función.
import {
  W, INK, GREEN, GOLD, CREAM, FONTS, rgb, put, wrap, fit, spaced, label, drawLogo, fueraBody, cakeName, today,
} from './document.js?v=9';
import { state, active, priceNumber } from './store.js?v=9';

/** Mezcla dos colores; con `t` = 0 queda el primero y con 1, el segundo. */
function mix(a, b, t) {
  const [p, q] = [rgb(a), rgb(b)];
  return `#${p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

const isDark = (color) => rgb(color).reduce((a, b) => a + b) < 380;
const lighter = (paper, t) => (isDark(paper) ? paper : mix(paper, '#ffffff', t));

const TITLES = { menu: 'MENÚ DEL DÍA', carta: 'CARTA DE POSTRES', fuera: 'FUERA DE CARTA' };

function line(ctx, x1, x2, y, width, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x1, y - width / 2, x2 - x1, width);
}

/* ---------- Listas de platos ---------- */

function sectionsOf(doc) {
  const names = (list) => active(list).map((d) => d.name);
  const all = doc === 'menu'
    ? [
      { title: 'PRIMEROS', side: ['Primeros'], names: names('primeros') },
      { title: 'SEGUNDOS', side: ['Segundos'], names: names('segundos') },
      { title: 'POSTRE O CAFÉ', side: ['Postre', 'o café'], names: names('postres'), cakes: names('tartas').map(cakeName), pairs: true },
    ]
    : [
      { title: 'POSTRES', side: ['Postres'], names: names('postres') },
      { title: 'TARTAS', side: ['Tartas'], names: names('tartas') },
    ];
  return all.filter((x) => x.names.length || x.cakes?.length);
}

/** «Tartas: Queso · Zanahoria», sin partir ningún nombre entre dos líneas. */
function cakeLines(ctx, cakes, max) {
  const lines = [`Tartas: ${cakes[0]}`];
  for (const cake of cakes.slice(1)) {
    const longer = `${lines.at(-1)} · ${cake}`;
    if (ctx.measureText(longer).width > max) lines.push(cake);
    else lines[lines.length - 1] = longer;
  }
  return lines;
}

/**
 * Los apartados, uno debajo de otro. `style`: `font` de los platos, `head` dibuja el
 * título y ocupa `headSpace`; con `side`, el título va a la izquierda y la lista al lado.
 */
function build(ctx, sections, { left, right }, style, s, cols, gap = 0, lead = 0) {
  const ops = [];
  const p = Math.min(1.15, Math.max(0.62, s)); // los títulos se reducen menos que el texto
  const size = 64 * s;
  const pitch = 86 * s;
  const x = style.side ? left + 424 : left;
  const width = right - x;
  let rows = 0;
  let y = 0;

  const write = (text, at, x0, max, font, color) =>
    ops.push((dy) => put(ctx, text, style.side ? x0 : x0 + max / 2, at + dy, font, color, style.side ? 'left' : 'center', max));

  sections.forEach(({ title, side, names, cakes, pairs }, i) => {
    if (i) {
      y += 60 * s + gap;
      if (style.side) {
        const at = y - (30 * s + gap / 2);
        ops.push((dy) => line(ctx, left, right, at + dy, 3, mix(CREAM, INK, 0.25)));
      }
    }
    const start = y;
    if (style.side) {
      side.forEach((text, n) => ops.push((dy) => put(ctx, text, left, start + pitch * 0.72 + n * 70 * p + dy, FONTS.title(60 * p), GOLD)));
    } else {
      const middle = y + (style.headSpace * p) / 2;
      ops.push((dy) => style.head(ctx, title, middle + dy, p));
      y += style.headSpace * p + 14 * s;
    }

    const n = names.length > 1 && (cols === 2 || (pairs && !style.side)) ? 2 : 1;
    const max = n === 2 ? (width - 50) / 2 : width;
    const each = Math.ceil(names.length / n);
    ctx.font = style.font(size);
    const items = names.map((name) => wrap(ctx, name, max));
    const top = y;
    for (let col = 0; col < n; col += 1) {
      let at = top;
      for (const lines of items.slice(col * each, (col + 1) * each)) {
        for (const text of lines) {
          write(text, at + pitch * 0.72, x + col * (max + 50), max, style.font(size), INK);
          at += pitch;
        }
        at += lead;
      }
      y = Math.max(y, at);
    }
    rows += each;
    if (cakes?.length) {
      const font = FONTS.italic(60 * s);
      ctx.font = font;
      for (const text of cakeLines(ctx, cakes, width)) {
        write(text, y + pitch * 0.72, x, width, font, style.side ? mix(INK, CREAM, 0.3) : GOLD);
        y += 80 * s;
      }
    }
    y = Math.max(y, start + (style.side ? side.length * 74 * p : 0));
  });
  return { ops, rows, height: y };
}

/** Coloca los platos en el hueco, en una o dos columnas: como salga la letra más grande. */
function dishes(ctx, doc, box, style) {
  const sections = sectionsOf(doc);
  const space = box.bottom - box.top;
  const [one, two] = [1, 2].map((cols) => {
    let scale;
    const { free, rows } = fit((s) => { scale = s; return build(ctx, sections, box, style, s, cols); }, space, box.max);
    return { cols, scale, free, rows };
  });
  const { cols, scale, free, rows } = one.scale >= two.scale * 0.86 ? one : two;
  // El espacio sobrante se reparte entre las filas y entre los apartados
  const lead = Math.min((free * 0.35) / rows, 26 * scale);
  const gap = Math.min((free - lead * rows) / (sections.length + 1), 170);
  const { ops, height } = build(ctx, sections, box, style, scale, cols, gap, lead);
  ops.forEach((op) => op(box.top + (space - height) / 2));
}

function body(ctx, doc, box, style) {
  if (doc === 'fuera') fueraBody(ctx, box.top, box.bottom, box.max, { left: box.left, right: box.right, ...style });
  else dishes(ctx, doc, box, style);
}

/* ---------- Precio y textos a mano ---------- */

/** El precio con su €, reducido si no cabe en `room`. Devuelve el ancho. */
function price(ctx, { x, y, px, room, font, euro = 1, align = 'center' }) {
  const number = priceNumber(state.settings.price);
  let size = px;
  const measure = () => {
    ctx.font = font(size);
    const a = ctx.measureText(number).width;
    ctx.font = font(size * euro);
    return { a, all: a + size * 0.2 + ctx.measureText('€').width };
  };
  let m = measure();
  if (m.all > room) {
    size *= room / m.all;
    m = measure();
  }
  const from = align === 'right' ? x - m.all : x - m.all / 2;
  put(ctx, number, from, y, font(size), GREEN);
  put(ctx, '€', from + m.a + size * 0.2, y, font(size * euro), GREEN);
  return m.all;
}

function script(ctx, text, y, px, room, color) {
  let size = px;
  ctx.font = FONTS.script(size);
  const natural = ctx.measureText(text).width;
  if (natural > room) size = Math.max(34, (size * room) / natural);
  put(ctx, text, W / 2, y, FONTS.script(size), color, 'center', room);
  // Un trazo fino la refuerza: es una letra muy delgada
  ctx.strokeStyle = color;
  ctx.lineWidth = size * 0.03;
  ctx.lineJoin = 'round';
  ctx.strokeText(text, W / 2, y, room);
}

/* ---------- Pizarra ---------- */

async function pizarra(ctx, doc, h, story) {
  const light = ctx.createRadialGradient(W / 2, h * 0.38, 0, W / 2, h * 0.38, h * 0.72);
  light.addColorStop(0, mix(CREAM, '#ffffff', 0.08));
  light.addColorStop(0.55, CREAM);
  light.addColorStop(1, mix(CREAM, '#000000', 0.34));
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, W, h);

  // Marco con las esquinas en escalera
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 5;
  ctx.strokeRect(52, 52, W - 104, h - 104);
  ctx.lineWidth = 4;
  for (const [x, y, a, b] of [[52, 52, 1, 1], [W - 52, 52, -1, 1], [52, h - 52, 1, -1], [W - 52, h - 52, -1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(x, y + 140 * b);
    ctx.lineTo(x + 68 * a, y + 140 * b);
    ctx.lineTo(x + 68 * a, y + 68 * b);
    ctx.lineTo(x + 140 * a, y + 68 * b);
    ctx.lineTo(x + 140 * a, y);
    ctx.stroke();
  }

  let y = story ? 310 : 124;
  y += await drawLogo(ctx, y, story ? 760 : 660);
  const px = { menu: [136, 164], carta: [118, 138], fuera: [130, 148] }[doc][Number(story)];
  y += 40 + px * 0.8;
  spaced(ctx, TITLES[doc], y, px, px * 0.05);
  const under = story ? doc !== 'carta' && today() : doc === 'menu' && 'Comida casera, todos los días';
  if (under) {
    y += story ? 124 : 96;
    script(ctx, under, y, story ? 100 : 70, 1300, INK);
  }

  // Por debajo de esta altura, las filas anchas tocarían las esquinas del marco
  let bottom = story ? h - 330 : h - (doc === 'menu' ? 140 : 215);
  if (doc === 'menu') {
    const { note } = state.settings;
    if (note) {
      script(ctx, note, bottom, story ? 76 : 64, 1200, INK);
      bottom -= story ? 116 : 96;
    }
    price(ctx, { x: W / 2, y: bottom, px: story ? 190 : 160, room: 900, font: FONTS.price });
    bottom -= story ? 190 : 160;
  }

  const head = (c, text, at, p, size = 58, gap = 12) => {
    const w = spaced(c, text, at + size * 0.34 * p, size * p, gap * p);
    c.globalAlpha = 0.65;
    line(c, 168, W / 2 - w / 2 - 40, at, 3, GOLD);
    line(c, W / 2 + w / 2 + 40, W - 168, at, 3, GOLD);
    c.globalAlpha = 1;
  };
  body(ctx, doc, { left: 168, right: W - 168, top: y + (story || doc !== 'menu' ? 90 : 70), bottom, max: story ? 1.4 : 1.2 }, {
    font: FONTS.sweet,
    head,
    headSpace: 84,
    label: (c, text, at, p) => head(c, text, at, p, 47, 5),
  });
}

/* ---------- Editorial ---------- */

async function editorial(ctx, doc, h, story) {
  const [left, right] = [144, W - 144];
  ctx.fillStyle = CREAM;
  ctx.fillRect(0, 0, W, h);

  const px = story ? 148 : 124;
  let y = (story ? 310 : 140) + px * 0.8;
  const [a, b] = { menu: ['Menú', 'del día'], carta: ['Carta', 'de postres'], fuera: ['Fuera', 'de carta'] }[doc];
  put(ctx, a, right, y, FONTS.title(px), GREEN, 'right');
  y += px * 0.98;
  put(ctx, b, right, y, FONTS.title(px), GREEN, 'right');
  await drawLogo(ctx, (tall) => y + 14 - tall, story ? 640 : 570, left);
  y += 78;
  line(ctx, left, right, y, 10, GREEN);
  if (story && doc !== 'carta') {
    y += 110;
    put(ctx, today(), left, y, FONTS.italic(84), GOLD);
  }

  let bottom = story ? h - 350 : h - 150;
  if (doc === 'menu') {
    const size = story ? 260 : 224;
    const w = price(ctx, { x: right, y: bottom, px: size, room: 860, font: FONTS.title, euro: 0.55, align: 'right' });
    const { note } = state.settings;
    if (note) {
      const small = story ? 66 : 56;
      const font = FONTS.italic(small);
      ctx.font = font;
      const room = Math.min(story ? 660 : 560, right - left - w - 60);
      const lines = wrap(ctx, note, room);
      lines.forEach((text, i) => put(ctx, text, left, bottom - (lines.length - 1 - i) * small * 1.2, font, mix(INK, CREAM, 0.3), 'left', room));
    }
    bottom -= size * 0.98;
  }
  line(ctx, left, right, bottom, 10, GREEN);

  body(ctx, doc, { left, right, top: y + 60, bottom: bottom - 60, max: story ? 1.35 : 1.15 }, {
    font: (size) => FONTS.dish(size * 0.94),
    side: true,
    bullet: false,
    label: (c, _, at, p, after) => {
      if (after) line(c, left, right, at - 62 * p, 3, mix(CREAM, INK, 0.25));
      put(c, 'Por raciones o medias raciones', left, at + 24 * p, FONTS.title(60 * p), GOLD);
    },
  });
}

/* ---------- Azulejo ---------- */

// Un azulejo de 80 × 80: cuatro cuartos de aro en las esquinas y una estrella
const RINGS = 'M0 0H26A26 26 0 0 1 0 26ZM80 0V26A26 26 0 0 1 54 0ZM80 80H54A26 26 0 0 1 80 54ZM0 80V54A26 26 0 0 1 26 80Z';
const HOLES = 'M0 0H13A13 13 0 0 1 0 13ZM80 0V13A13 13 0 0 1 67 0ZM80 80H67A13 13 0 0 1 80 67ZM0 80V67A13 13 0 0 1 13 80Z';
const STAR = 'M40 10C49 24 56 31 70 40C56 49 49 56 40 70C31 56 24 49 10 40C24 31 31 24 40 10Z';

function tiles(ctx, h) {
  const across = 12;
  const down = Math.round(h / (W / across));
  const [w, t] = [W / across, h / down];
  const [rings, holes, star] = [RINGS, HOLES, STAR].map((d) => new Path2D(d));
  ctx.fillStyle = CREAM;
  ctx.fillRect(0, 0, W, h);
  for (let r = 0; r < down; r += 1) {
    for (let c = 0; c < across; c += 1) {
      if (r > 0 && r < down - 1 && c > 0 && c < across - 1) continue;
      ctx.save();
      ctx.translate(c * w, r * t);
      ctx.scale(w / 80, t / 80);
      ctx.fillStyle = GREEN;
      ctx.fill(rings);
      ctx.fill(star);
      ctx.fillStyle = CREAM;
      ctx.fill(holes);
      for (const [color, radius] of [[GOLD, 10], [CREAM, 4]]) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(40, 40, radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = mix(CREAM, GOLD, 0.35);
      ctx.lineWidth = 1.2;
      ctx.strokeRect(0, 0, 80, 80);
      ctx.restore();
    }
  }
  ctx.fillStyle = CREAM;
  ctx.fillRect(w, t, W - 2 * w, h - 2 * t);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 6;
  ctx.strokeRect(w, t, W - 2 * w, h - 2 * t);
  ctx.lineWidth = 3;
  ctx.strokeRect(w + 32, t + 32, W - 2 * w - 64, h - 2 * t - 64);
}

async function azulejo(ctx, doc, h, story) {
  tiles(ctx, h);
  let y = story ? 320 : 222;
  y += await drawLogo(ctx, y, story ? 720 : 600);
  const px = { menu: [110, 136], carta: [94, 114], fuera: [106, 128] }[doc][Number(story)];
  y += 34 + px * 0.8;
  put(ctx, TITLES[doc], W / 2, y, FONTS.title(px), GREEN, 'center', 1250);
  if (story && doc !== 'carta') {
    y += 116;
    script(ctx, today(), y, 92, 1150, GOLD);
  }

  let bottom = story ? h - 340 : h - 236;
  if (doc === 'menu') {
    const { note } = state.settings;
    if (note) {
      script(ctx, note, bottom, story ? 66 : 58, 1130, GOLD);
      bottom -= story ? 106 : 88;
    }
    const size = story ? 176 : 144;
    const half = price(ctx, { x: W / 2, y: bottom, px: size, room: 700, font: FONTS.price }) / 2;
    line(ctx, W / 2 - half - 216, W / 2 - half - 40, bottom - size * 0.3, 4, GOLD);
    line(ctx, W / 2 + half + 40, W / 2 + half + 216, bottom - size * 0.3, 4, GOLD);
    bottom -= story ? 176 : 146;
  }

  body(ctx, doc, { left: 262, right: W - 262, top: y + 62, bottom, max: story ? 1.3 : 1.15 }, {
    font: FONTS.sweet,
    head: (c, text, at, p) => label(c, text, at, p, 50, 44),
    headSpace: 92,
    label: (c, text, at, p) => label(c, text, at, p, 42, 44),
  });
}

/**
 * Los diseños que se pueden elegir. El original está en document.js. `colors`
 * adapta la paleta y `draw` dibuja el documento en una hoja de W × `h`.
 */
export const DESIGNS = {
  original: { name: 'Original' },
  pizarra: {
    name: 'Pizarra',
    colors: ({ board }) => ({ paper: board.paper, main: board.accent, accent: board.accent, ink: board.ink }),
    draw: pizarra,
  },
  editorial: { name: 'Editorial', colors: (p) => ({ ...p, paper: lighter(p.paper, 0.7) }), draw: editorial },
  azulejo: { name: 'Azulejo', colors: (p) => ({ ...p, paper: lighter(p.paper, 0.4) }), draw: azulejo },
};
