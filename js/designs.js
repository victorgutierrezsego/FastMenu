// Diseños alternativos al original. Se dibujan enteros aquí, sin imágenes de fondo,
// con los colores de la paleta elegida. Sirven igual para
// la hoja A5 y para la historia de Instagram, que solo cambia de alto.
//
// document.js y este archivo se importan el uno al otro: aquí arriba no se puede
// usar nada suyo fuera de una función.
import {
  W, INK, GREEN, GOLD, CREAM, FONTS, rgb, put, wrap, fit, spaced, label, ornament, drawLogo, fueraBody, cakeName, columns, today, squeeze,
} from './document.js?v=14';
import { active, priceNumber, textsOf } from './store.js?v=14';

/** Mezcla dos colores; con `t` = 0 queda el primero y con 1, el segundo. */
function mix(a, b, t) {
  const [p, q] = [rgb(a), rgb(b)];
  return `#${p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

const isDark = (color) => rgb(color).reduce((a, b) => a + b) < 380;
const lighter = (paper, t) => (isDark(paper) ? paper : mix(paper, '#ffffff', t));

const TITLES = { menu: 'MENÚ DEL DÍA', carta: 'CARTA DE POSTRES', fuera: 'FUERA DE CARTA' };

// El menú personalizado usa las mismas medidas que el menú del día
const MENUS = ['menu', 'especial'];
// Cuánto más grandes salen en él el precio y el texto que lo acompaña
const PRICE_UP = 1.35;
const NOTE_UP = 1.6;
const like = (doc) => (doc === 'especial' ? 'menu' : doc);
const dated = (doc) => doc === 'menu' || doc === 'fuera'; // en las historias llevan la fecha

/**
 * El título del documento, debajo de `y`; `draw(texto, altura, tamaño)` lo escribe. El
 * del menú personalizado lo elige el usuario: se reduce hasta `room` o va en dos líneas.
 * Devuelve la altura de su última línea.
 */
function heading(ctx, doc, y, px, { room, gap = 0, drop = 0.8, plain }, draw) {
  let lines = [plain ? `${TITLES[doc]?.[0]}${TITLES[doc]?.slice(1).toLowerCase()}` : TITLES[doc]];
  let size = px;
  if (doc === 'especial') {
    const { title } = textsOf(doc);
    ({ lines, px: size } = squeeze(ctx, plain ? title : title.toLocaleUpperCase('es'), FONTS.title, px, room, gap));
  }
  const first = y + size * drop;
  lines.forEach((text, i) => draw(text, first + i * size * 1.04, size));
  return first + (lines.length - 1) * size * 1.04;
}

function line(ctx, x1, x2, y, width, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x1, y - width / 2, x2 - x1, width);
}

/* ---------- Listas de platos ---------- */

// Hasta dónde crece la letra de los platos cuando sobra sitio
const LARGEST = { menu: 1.5, especial: 2.1, carta: 1.65, fuera: 1.35 };

function sectionsOf(doc) {
  const names = (list) => active(list).map((d) => d.name);
  const all = doc === 'menu'
    ? [
      { title: 'PRIMEROS', side: ['Primeros'], names: names('primeros') },
      { title: 'SEGUNDOS', side: ['Segundos'], names: names('segundos') },
      { title: 'POSTRE O CAFÉ', side: ['Postre', 'o café'], names: names('postres'), cakes: names('tartas').map(cakeName), pairs: true },
    ]
    : doc === 'especial' ? [
      { title: 'PRIMEROS', side: ['Primeros'], names: names('primerosEspecial') },
      { title: 'SEGUNDOS', side: ['Segundos'], names: names('segundosEspecial') },
    ] : [
      { title: 'POSTRES', side: ['Postres'], names: names('postres') },
      { title: 'TARTAS', side: ['Tartas'], names: names('tartas') },
    ];
  return all.filter((x) => x.names.length || x.cakes?.length);
}

/** «Tartas» entre dos líneas finas, dentro de los postres; con `side`, a la izquierda. */
function cakeHead(ctx, left, right, y, p, side) {
  const middle = (left + right) / 2;
  const font = FONTS.title(60 * p);
  ctx.font = font;
  const w = ctx.measureText('Tartas').width;
  const from = side ? left : middle - w / 2;
  put(ctx, 'Tartas', from, y + 20 * p, font, GREEN);
  const color = mix(CREAM, GOLD, 0.7);
  const reach = Math.min(w / 2 + 290 * p, (right - left) / 2);
  line(ctx, from + w + 30 * p, side ? right : middle + reach, y, 3, color);
  if (!side) line(ctx, middle - reach, from - 30 * p, y, 3, color);
}

/**
 * Los apartados, uno debajo de otro. `style`: `font` de los platos, `head` dibuja el
 * título y ocupa `headSpace`; con `side`, el título va a la izquierda y la lista al lado.
 * Con `plain`, los títulos no van en mayúsculas.
 */
function build(ctx, sections, { left, right }, style, s, cols, gap = 0, lead = 0) {
  const ops = [];
  // Los títulos se reducen menos que el texto; al lado de la lista, además, tienen que caber
  const p = Math.min(style.side ? 1.1 : 1.35, Math.max(0.66, s));
  const size = 64 * s;
  const pitch = 78 * s;
  const inner = 66 * s; // entre las líneas de un mismo plato
  const x = style.side ? left + 344 : left;
  const width = right - x;
  let rows = 0;
  let count = 0;
  let y = 0;

  const write = (text, at, x0, max, font, color) =>
    ops.push((dy) => put(ctx, text, style.side ? x0 : x0 + max / 2, at + dy, font, color, style.side ? 'left' : 'center', max));

  sections.forEach(({ title, side, names, cakes, pairs }, i) => {
    if (i) {
      y += 44 * s + gap;
      if (style.side) {
        const at = y - (22 * s + gap / 2);
        ops.push((dy) => line(ctx, left, right, at + dy, 3, mix(CREAM, INK, 0.25)));
      }
    }
    const start = y;
    if (style.side) {
      side.forEach((text, n) => ops.push((dy) => put(ctx, text, left, start + pitch * 0.72 + n * 70 * p + dy, FONTS.title(60 * p), GOLD)));
    } else {
      const middle = y + (style.headSpace * p) / 2;
      ops.push((dy) => style.head(ctx, style.plain ? side.join(' ') : title, middle + dy, p));
      y += style.headSpace * p + 6 * s;
    }

    const list = (texts, n) => {
      const max = n === 2 ? (width - 50) / 2 : width;
      ctx.font = style.font(size);
      const items = texts.map((text) => wrap(ctx, text, max));
      const top = y;
      const split = columns(items);
      count += items.flat().length;
      const parts = n === 2 ? [split.left, split.right] : [items];
      parts.forEach((part, col) => {
        let at = top;
        for (const lines of part) {
          lines.forEach((text, i) => write(text, at + i * inner + pitch * 0.72, x + col * (max + 50), max, style.font(size), INK));
          at += (lines.length - 1) * inner + pitch + lead;
        }
        y = Math.max(y, at);
      });
      rows += Math.max(...parts.map((part) => part.length));
    };
    list(names, names.length > 1 && (cols === 2 || (pairs && !style.side)) ? 2 : 1);
    if (cakes?.length) {
      const middle = y + 54 * p;
      ops.push((dy) => cakeHead(ctx, x, right, middle + dy, p, style.side));
      y += 98 * p;
      list(cakes, cakes.length > (style.side && cols === 1 ? 2 : 1) ? 2 : 1);
    }
    y = Math.max(y, start + (style.side ? side.length * 74 * p : 0));
  });
  return { ops, rows, lines: count, height: y };
}

/** Reduce un poco la letra si así se parten menos nombres en dos líneas. */
function settle(make, scale) {
  let best = scale;
  let least = make(scale).lines;
  for (let s = scale - 0.02; s >= scale * 0.89; s -= 0.02) {
    const { lines } = make(s);
    if (lines < least) [best, least] = [s, lines];
  }
  return best;
}

/** Coloca los platos en el hueco, en una o dos columnas: como salga la letra más grande. */
function dishes(ctx, doc, box, style) {
  const sections = sectionsOf(doc);
  const space = box.bottom - box.top;
  const [one, two] = [1, 2].map((cols) => {
    let scale;
    fit((s) => { scale = s; return build(ctx, sections, box, style, s, cols); }, space, box.max);
    return { cols, scale };
  });
  const { cols, scale: largest } = one.scale >= two.scale * (style.side ? 0.85 : 0.93) ? one : two;
  const make = (s, ...rest) => build(ctx, sections, box, style, s, cols, ...rest);
  const scale = settle(make, largest);
  const { rows, height: used } = make(scale);
  const free = Math.max(0, space - used);
  // El espacio sobrante se reparte entre las filas y entre los apartados
  const lead = Math.min((free * 0.35) / rows, 26 * scale);
  const gap = Math.min((free - lead * rows) / (sections.length + 1), 170);
  const { ops, height } = make(scale, gap, lead);
  ops.forEach((op) => op(box.top + (space - height) / 2));
}

function body(ctx, doc, box, style) {
  if (doc === 'fuera') fueraBody(ctx, box.top, box.bottom, box.max, { left: box.left, right: box.right, apart: 16, ...style });
  else dishes(ctx, doc, box, style);
}

/* ---------- Precio y textos a mano ---------- */

/** El precio con su €, reducido si no cabe en `room`. Devuelve el ancho. */
function price(ctx, doc, { x, y, px, room, font, euro = 1, align = 'center' }) {
  const number = priceNumber(textsOf(doc).price);
  let size = doc === 'especial' ? px * PRICE_UP : px;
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

/** El texto a la izquierda y el precio, grande, a la derecha. Devuelve el alto que ocupan. */
function sideFoot(ctx, doc, left, right, bottom, px, story) {
  const size = doc === 'especial' ? px * PRICE_UP : px;
  const { price: cost, note } = textsOf(doc);
  const w = cost ? price(ctx, doc, { x: right, y: bottom, px, room: 860, font: FONTS.title, euro: 0.55, align: 'right' }) : 0;
  if (!note) return cost ? size : 0;
  // El del menú personalizado puede ser más largo: ocupa más ancho y, si hace falta, se reduce
  const most = doc === 'especial' ? 900 : story ? 660 : 560;
  const room = cost ? Math.min(most, right - left - w - 60) : right - left;
  let small = (story ? 66 : 56) * (doc === 'especial' ? NOTE_UP : 1);
  let font;
  let lines;
  const set = () => {
    font = FONTS.italic(small);
    ctx.font = font;
    lines = wrap(ctx, note, room);
  };
  set();
  while (doc === 'especial' && cost && lines.length * small * 1.2 > size * 0.86 && small > 36) {
    small -= 2;
    set();
  }
  lines.forEach((text, i) => put(ctx, text, left, bottom - (lines.length - 1 - i) * small * 1.2, font, mix(INK, CREAM, 0.3), 'left', room));
  return cost ? size : lines.length * small * 1.2 + small * 0.4;
}

/**
 * El texto bajo el precio, de abajo arriba: `draw` escribe cada línea. Solo el del menú
 * personalizado, que puede ser largo, llega a partirse en dos. Devuelve la altura de la primera.
 */
function noteUp(ctx, doc, bottom, font, px, room, draw) {
  const { note } = textsOf(doc);
  if (doc !== 'especial') {
    draw(note, bottom, px);
    return bottom;
  }
  const { lines, px: size } = squeeze(ctx, note, font, px * NOTE_UP, room);
  const top = bottom - (lines.length - 1) * size;
  lines.forEach((text, i) => draw(text, top + i * size, size));
  return top - Math.max(0, size - px) * 0.75;
}

/** El precio y su texto, centrados. Devuelve hasta dónde pueden llegar los platos. */
function centredFoot(ctx, doc, bottom, story, byHand) {
  const { price: cost, note } = textsOf(doc);
  const room = doc === 'especial' && !byHand ? 1420 : 1160;
  let y = bottom;
  if (note) {
    y = noteUp(ctx, doc, y, byHand ? FONTS.script : FONTS.italic, byHand ? (story ? 72 : 62) : (story ? 64 : 54), room, (text, at, size) => {
      if (byHand) script(ctx, text, at, size, 1160, GOLD);
      else {
        ctx.font = FONTS.italic(size);
        const px = size * Math.min(1, room / ctx.measureText(text).width);
        put(ctx, text, W / 2, at, FONTS.italic(px), INK, 'center');
      }
    });
    y -= story ? 108 : 78;
  }
  if (!cost) return y;
  price(ctx, doc, { x: W / 2, y, px: story ? 180 : 146, room: 800, font: FONTS.price });
  return y - (story ? 170 : 126) * (doc === 'especial' ? PRICE_UP : 1);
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
    ctx.moveTo(x, y + 92 * b);
    ctx.lineTo(x + 46 * a, y + 92 * b);
    ctx.lineTo(x + 46 * a, y + 46 * b);
    ctx.lineTo(x + 92 * a, y + 46 * b);
    ctx.lineTo(x + 92 * a, y);
    ctx.stroke();
  }

  let y = story ? 310 : 88;
  y += await drawLogo(ctx, y, story ? 760 : 550);
  const px = { menu: [120, 164], carta: [112, 138], fuera: [118, 148] }[like(doc)][Number(story)];
  y = heading(ctx, doc, y + (story ? 40 : 24), px, { room: 1440, gap: 0.05 }, (text, at, size) => spaced(ctx, text, at, size, size * 0.05));
  const under = story ? dated(doc) && today() : doc === 'menu' && 'Comida casera, todos los días';
  if (under) {
    y += story ? 124 : 80;
    script(ctx, under, y, story ? 100 : 64, 1300, INK);
  }

  // Por debajo de esta altura, las filas anchas tocarían las esquinas del marco
  let bottom = story ? h - 330 : h - (MENUS.includes(doc) ? 100 : 150);
  if (MENUS.includes(doc)) {
    const { price: cost, note } = textsOf(doc);
    if (note) {
      bottom = noteUp(ctx, doc, bottom, FONTS.script, story ? 76 : 64, 1200, (text, at, size) => script(ctx, text, at, size, 1200, INK));
      bottom -= story ? 116 : 82;
    }
    if (cost) {
      price(ctx, doc, { x: W / 2, y: bottom, px: story ? 190 : 150, room: 900, font: FONTS.price });
      bottom -= (story ? 180 : 130) * (doc === 'especial' ? PRICE_UP : 1);
    }
    if (!cost && !note) bottom -= 50;
  }

  const head = (c, text, at, p, size = 58, gap = 12) => {
    const w = spaced(c, text, at + size * 0.34 * p, size * p, gap * p);
    c.globalAlpha = 0.65;
    line(c, 128, W / 2 - w / 2 - 40, at, 3, GOLD);
    line(c, W / 2 + w / 2 + 40, W - 128, at, 3, GOLD);
    c.globalAlpha = 1;
  };
  body(ctx, doc, { left: 128, right: W - 128, top: y + (story ? 80 : 40), bottom, max: LARGEST[doc] }, {
    font: FONTS.sweet,
    head,
    headSpace: 84,
    label: (c, text, at, p) => head(c, text, at, p, 47, 5),
  });
}

/* ---------- Editorial ---------- */

async function editorial(ctx, doc, h, story) {
  const [left, right] = [96, W - 96];
  ctx.fillStyle = CREAM;
  ctx.fillRect(0, 0, W, h);

  const px = story ? 148 : 112;
  let y = (story ? 310 : 84) + px * 0.8;
  if (doc === 'especial') {
    // A la derecha del logo; con una sola línea, a la altura de la segunda
    const { lines, px: size } = squeeze(ctx, textsOf(doc).title, FONTS.title, px * 1.19, right - left - (story ? 640 : 560) - 50);
    y += px * 0.98;
    lines.forEach((text, i) => put(ctx, text, right, y - (lines.length - 1 - i) * size * 1.02, FONTS.title(size), GREEN, 'right'));
  } else {
    const [a, b] = { menu: ['Menú', 'del día'], carta: ['Carta', 'de postres'], fuera: ['Fuera', 'de carta'] }[doc];
    put(ctx, a, right, y, FONTS.title(px), GREEN, 'right');
    y += px * 0.98;
    put(ctx, b, right, y, FONTS.title(px), GREEN, 'right');
  }
  await drawLogo(ctx, (tall) => y + 14 - tall, story ? 640 : 560, left);
  y += story ? 78 : 56;
  line(ctx, left, right, y, 10, GREEN);
  if (story && dated(doc)) {
    y += 110;
    put(ctx, today(), left, y, FONTS.italic(84), GOLD);
  }

  let bottom = story ? h - 350 : h - 96;
  if (MENUS.includes(doc)) {
    const size = story ? 260 : 190;
    bottom -= sideFoot(ctx, doc, left, right, bottom, size, story) * 0.94;
  }
  line(ctx, left, right, bottom, 10, GREEN);

  body(ctx, doc, { left, right, top: y + (story ? 56 : 32), bottom: bottom - (story ? 50 : 30), max: LARGEST[doc] }, {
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
  const across = 18;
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
  ctx.strokeRect(w + 20, t + 20, W - 2 * w - 40, h - 2 * t - 40);
}

async function azulejo(ctx, doc, h, story) {
  tiles(ctx, h);
  let y = story ? 320 : 146;
  y += await drawLogo(ctx, y, story ? 720 : 530);
  const px = { menu: [106, 146], carta: [100, 132], fuera: [104, 140] }[like(doc)][Number(story)];
  y = heading(ctx, doc, y + (story ? 34 : 22), px, { room: 1250 }, (text, at, size) => put(ctx, text, W / 2, at, FONTS.title(size), GREEN, 'center', 1250));
  if (story && dated(doc)) {
    y += 116;
    script(ctx, today(), y, 92, 1150, GOLD);
  }

  let bottom = story ? h - 340 : h - 152;
  if (MENUS.includes(doc)) {
    const { price: cost, note } = textsOf(doc);
    if (note) {
      bottom = noteUp(ctx, doc, bottom, FONTS.script, story ? 66 : 58, 1130, (text, at, size) => script(ctx, text, at, size, 1130, GOLD));
      bottom -= story ? 106 : 78;
    }
    if (cost) {
      const size = story ? 176 : 140;
      const half = price(ctx, doc, { x: W / 2, y: bottom, px: size, room: 700, font: FONTS.price }) / 2;
      const up = doc === 'especial' ? PRICE_UP : 1;
      line(ctx, W / 2 - half - 216, W / 2 - half - 40, bottom - size * up * 0.3, 4, GOLD);
      line(ctx, W / 2 + half + 40, W / 2 + half + 216, bottom - size * up * 0.3, 4, GOLD);
      bottom -= (story ? 166 : 122) * up;
    }
  }

  body(ctx, doc, { left: 160, right: W - 160, top: y + (story ? 60 : 46), bottom, max: LARGEST[doc] }, {
    font: FONTS.sweet,
    head: (c, text, at, p) => label(c, text, at, p, 50, 44),
    headSpace: 92,
    label: (c, text, at, p) => label(c, text, at, p, 42, 44),
  });
}

/* ---------- Diseños que ahorran tinta: papel blanco y líneas finas ---------- */

function whitePaper(ctx, h) {
  ctx.fillStyle = CREAM;
  ctx.fillRect(0, 0, W, h);
}

async function filete(ctx, doc, h, story) {
  whitePaper(ctx, h);
  ctx.strokeStyle = GOLD;
  for (const [at, width] of [[56, 4], [71, 2]]) {
    ctx.lineWidth = width;
    ctx.strokeRect(at, at, W - 2 * at, h - 2 * at);
  }

  let y = story ? 310 : 96;
  y += await drawLogo(ctx, y, story ? 760 : 550);
  const px = { menu: [116, 152], carta: [110, 130], fuera: [114, 142] }[like(doc)][Number(story)];
  y = heading(ctx, doc, y + (story ? 36 : 22), px, { room: 1460, gap: 0.05 }, (text, at, size) => spaced(ctx, text, at, size, size * 0.05));
  y += story ? 80 : 44;
  if (story && dated(doc)) {
    y += 40;
    script(ctx, today(), y, 96, 1300, GOLD);
  } else ornament(ctx, y);

  let bottom = story ? h - 330 : h - 108;
  if (MENUS.includes(doc)) bottom = centredFoot(ctx, doc, bottom, story);
  else {
    ornament(ctx, bottom);
    bottom -= story ? 60 : 40;
  }
  const head = (c, text, at, p, size = 54, gap = 11) => spaced(c, text, at + size * 0.34 * p, size * p, gap * p, GOLD);
  body(ctx, doc, { left: 126, right: W - 126, top: y + (story ? 60 : 34), bottom, max: LARGEST[doc] }, {
    font: FONTS.sweet,
    head,
    headSpace: 80,
    bullet: false,
    label: (c, text, at, p) => head(c, text, at, p, 46, 4),
  });
}

/** Una rama de olivo a línea, desde (0, 0) hacia la derecha y curvada hacia arriba. */
function branch(ctx) {
  const curve = (x) => -0.0016 * x * x;
  for (let i = 0; i < 6; i += 1) {
    const x = 26 + i * 36;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(x + (side > 0 ? 8 : 0), curve(x));
      ctx.rotate(-Math.atan(0.0032 * x) + (side * 42 * Math.PI) / 180);
      ctx.scale(1 - i * 0.07, 1 - i * 0.07);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(19, -15, 46, -12, 62, 0);
      ctx.bezierCurveTo(46, 12, 19, 15, 0, 0);
      ctx.moveTo(4, 0);
      ctx.lineTo(50, 0);
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(114, 0, 228, curve(228));
  ctx.stroke();
  for (const [x, y, side] of [[70, 26, -1], [142, -58, 1]]) {
    ctx.beginPath();
    ctx.ellipse(x, y, 9, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.moveTo(x, y + 12 * side);
    ctx.lineTo(x - 6, side < 0 ? -6 : -26);
    ctx.stroke();
  }
}

async function olivo(ctx, doc, h, story) {
  whitePaper(ctx, h);
  ctx.strokeStyle = GREEN;
  ctx.fillStyle = CREAM;
  ctx.lineWidth = 1.8;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Arriba, en las esquinas. Abajo, junto al precio o, si no lo hay, tumbadas en el centro
  const low = MENUS.includes(doc)
    ? [[86, h - 370, 1, -1, 62], [W - 86, h - 370, -1, -1, 62]]
    : [[W / 2 + 14, h - (story ? 220 : 76), 1, 1, 0], [W / 2 - 14, h - (story ? 220 : 76), -1, 1, 0]];
  for (const [x, y, a, b, turn] of [[86, 370, 1, 1, 62], [W - 86, 370, -1, 1, 62], ...low]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale((turn ? 1.15 : 0.95) * a, (turn ? 1.15 : 0.95) * b);
    ctx.rotate((-turn * Math.PI) / 180);
    branch(ctx);
    ctx.restore();
  }
  ctx.lineCap = 'butt';

  let y = story ? 310 : 78;
  y += await drawLogo(ctx, y, story ? 740 : 560);
  const px = { menu: [108, 140], carta: [108, 132], fuera: [108, 138] }[like(doc)][Number(story)];
  y = heading(ctx, doc, y + (story ? 40 : 24), px, { room: 1180, plain: true }, (text, at, size) => put(ctx, text, W / 2, at, FONTS.title(size), GREEN, 'center', 1200));
  const under = story ? dated(doc) && today() : doc === 'menu' && 'Comida casera, todos los días';
  if (under) {
    y += story ? 118 : 76;
    script(ctx, under, y, story ? 96 : 62, 1200, GOLD);
  }

  let bottom = story ? h - 350 : h - (MENUS.includes(doc) ? 84 : 200);
  if (MENUS.includes(doc)) bottom = centredFoot(ctx, doc, bottom, story, true);
  const head = (c, text, at, p, size = 64) => {
    put(c, text, W / 2, at + 10 * p, FONTS.title(size * p), GREEN, 'center');
    const half = c.measureText(text).width / 2 + 30 * p;
    line(c, W / 2 - half, W / 2 + half, at + 42 * p, 3, GOLD);
  };
  body(ctx, doc, { left: 120, right: W - 120, top: y + (story ? 60 : doc === 'fuera' ? 72 : doc === 'especial' ? 60 : 32), bottom, max: LARGEST[doc] }, {
    font: (size) => FONTS.dish(size * 0.92),
    head,
    headSpace: 104,
    plain: true,
    bullet: false,
    label: (c, _, at, p) => head(c, 'Por raciones o medias raciones', at, p, 54),
  });
}

/** Los dos primeros apartados, en columnas separadas por una línea; el postre, debajo. */
function newsColumns(ctx, doc, { left, right, top, bottom, max }) {
  const all = sectionsOf(doc);
  const last = all.find((x) => x.pairs);
  const heads = all.filter((x) => x !== last);
  const space = bottom - top;
  const w = (right - left) / Math.max(1, heads.length);

  const make = (s, lead = 0) => {
    const p = Math.min(1.25, Math.max(0.62, s));
    const font = FONTS.sweet(64 * s);
    const pitch = 66 * s;
    let lines = 0;
    const title = (ops, text, center, y) => ops.push((dy) => {
      spaced(ctx, text, y + 46 * p + dy, 60 * p, 4 * p, GREEN, center);
      line(ctx, center - 60 * p, center + 60 * p, y + 88 * p + dy, 3, GOLD);
    });
    const list = (ops, names, center, room, from, apart) => {
      let y = from;
      ctx.font = font;
      names.forEach((name, i) => {
        if (i) y += apart;
        for (const text of wrap(ctx, name, room)) {
          lines += 1;
          const at = y + pitch * 0.75;
          ops.push((dy) => put(ctx, text, center, at + dy, font, INK, 'center', room));
          y += pitch;
        }
      });
      return y;
    };

    const upper = [];
    let upperHeight = 0;
    heads.forEach(({ title: text, names }, i) => {
      const center = left + w * (i + 0.5);
      title(upper, text, center, 0);
      upperHeight = Math.max(upperHeight, list(upper, names, center, w - 50, 108 * p, 14 * s + lead));
    });

    const lower = [];
    let y = 0;
    if (last) {
      const { names, cakes } = last;
      title(lower, last.title, W / 2, 0);
      y = 104 * p;
      const half = (right - left) / 2;
      const pair = (texts, from) => {
        if (texts.length < 2) return list(lower, texts, W / 2, half * 2, from, 0);
        const each = Math.ceil(texts.length / 2);
        return Math.max(...[texts.slice(0, each), texts.slice(each)].map((part, i) => list(lower, part, left + half * (i + 0.5), half - 50, from, 8 * s)));
      };
      y = pair(names, y);
      if (cakes.length) {
        const middle = y + 54 * p;
        lower.push((dy) => cakeHead(ctx, left, right, middle + dy, p));
        y = pair(cakes, y + 98 * p);
      }
    }
    const between = heads.length && last ? 64 * p : 0;
    return { upper, lower, upperHeight, lowerHeight: y, between, lines, height: upperHeight + between + y };
  };

  let scale;
  fit((s) => { scale = s; return make(s); }, space, max);
  scale = settle(make, scale);
  const free = Math.max(0, space - make(scale).height);
  const rows = Math.max(1, ...heads.map((x) => x.names.length));
  const { upper, lower, upperHeight, lowerHeight, between } = make(scale, Math.min((free * 0.5) / rows, 30 * scale));

  if (!heads.length) {
    lower.forEach((op) => op(top + (space - lowerHeight) / 2));
    return;
  }
  const region = space - lowerHeight - between; // el alto que queda para las columnas
  upper.forEach((op) => op(top + Math.min((region - upperHeight) / 2, 110)));
  const grey = mix(CREAM, INK, 0.4);
  if (heads.length === 2) {
    ctx.fillStyle = grey;
    ctx.fillRect(W / 2 - 1.5, top, 3, region);
  }
  if (last) line(ctx, left, right, top + region + between * 0.5, 3, grey);
  lower.forEach((op) => op(bottom - lowerHeight));
}

async function gaceta(ctx, doc, h, story) {
  const [left, right] = [92, W - 92];
  whitePaper(ctx, h);
  let y = story ? 310 : 72;
  y += await drawLogo(ctx, y, story ? 860 : 600);
  y += story ? 46 : 26;
  line(ctx, left, right, y, 3, GREEN);
  const px = { menu: [104, 136], carta: [104, 126], fuera: [104, 132] }[like(doc)][Number(story)];
  y = heading(ctx, doc, y + (story ? 34 : 22), px, { room: 1500, gap: 0.08, drop: 0.76 }, (text, at, size) => spaced(ctx, text, at, size, size * 0.08));
  y += story ? 42 : 28;
  line(ctx, left, right, y, 3, GREEN);
  line(ctx, left, right, y + 14, 8, GREEN);
  y += 14;
  if (story && dated(doc)) {
    y += 100;
    put(ctx, today(), W / 2, y, FONTS.italic(82), GOLD, 'center');
  }

  let bottom = story ? h - 350 : h - 88;
  if (MENUS.includes(doc)) {
    const size = story ? 190 : 160;
    bottom -= sideFoot(ctx, doc, left, right, bottom, size, story) * 0.96;
  }
  line(ctx, left, right, bottom, 8, GREEN);
  const box = { left, right, top: y + (story ? 50 : 32), bottom: bottom - (story ? 40 : 24), max: LARGEST[doc] };
  if (doc !== 'fuera') newsColumns(ctx, doc, box);
  else {
    body(ctx, doc, { ...box, left: 104, right: W - 104 }, {
      font: FONTS.sweet,
      bullet: false,
      label: (c, text, at, p) => {
        spaced(c, text, at + 10 * p, 50 * p, 3 * p);
        line(c, W / 2 - 60 * p, W / 2 + 60 * p, at + 40 * p, 3, GOLD);
      },
    });
  }
}

// El mismo azulejo, solo en contorno
const THIN = [
  'M26 0A26 26 0 0 1 0 26M54 0A26 26 0 0 0 80 26M80 54A26 26 0 0 0 54 80M0 54A26 26 0 0 1 26 80',
  'M13 0A13 13 0 0 1 0 13M67 0A13 13 0 0 0 80 13M80 67A13 13 0 0 0 67 80M0 67A13 13 0 0 1 13 80',
];

function thinTiles(ctx, top) {
  const [left, n] = [56, 18];
  const w = (W - 2 * left) / n;
  const [rings, holes, star] = [...THIN, STAR].map((d) => new Path2D(d));
  const dots = new Path2D();
  dots.arc(40, 40, 9, 0, Math.PI * 2);
  for (let i = 0; i < n; i += 1) {
    ctx.save();
    ctx.translate(left + i * w, top);
    ctx.scale(w / 80, w / 80);
    ctx.lineWidth = 2;
    for (const [color, paths] of [[GREEN, [rings, star]], [GOLD, [holes, dots]]]) {
      ctx.strokeStyle = color;
      paths.forEach((path) => ctx.stroke(path));
    }
    ctx.restore();
  }
  ctx.strokeStyle = GREEN;
  ctx.lineWidth = 4;
  ctx.strokeRect(left, top, W - 2 * left, w);
  return w;
}

async function azulejoFino(ctx, doc, h, story) {
  whitePaper(ctx, h);
  const edge = story ? 130 : 56;
  const tall = thinTiles(ctx, edge);
  thinTiles(ctx, h - edge - tall);

  let y = story ? 330 : edge + tall + 28;
  y += await drawLogo(ctx, y, story ? 740 : 530);
  const px = { menu: [106, 140], carta: [104, 128], fuera: [106, 134] }[like(doc)][Number(story)];
  y = heading(ctx, doc, y + (story ? 34 : 22), px, { room: 1450 }, (text, at, size) => put(ctx, text, W / 2, at, FONTS.title(size), GREEN, 'center', 1450));
  if (story && dated(doc)) {
    y += 116;
    script(ctx, today(), y, 94, 1300, GOLD);
  }

  let bottom = story ? h - 340 : h - edge - tall - 36;
  if (MENUS.includes(doc)) bottom = centredFoot(ctx, doc, bottom, story);
  body(ctx, doc, { left: 100, right: W - 100, top: y + (story ? 60 : 46), bottom, max: LARGEST[doc] }, {
    font: FONTS.sweet,
    head: (c, text, at, p) => label(c, text, at, p, 50, 44, true),
    headSpace: 92,
    bullet: false,
    label: (c, text, at, p) => label(c, text, at, p, 44, 44, true),
  });
}

/**
 * Los diseños que se pueden elegir. El original está en document.js. `colors`
 * adapta la paleta y `draw` dibuja el documento en una hoja de W × `h`. Los que
 * llevan `saves` gastan poca tinta.
 */
const forPrint = (p) => ({ ...p, accent: mix(p.accent, '#000000', 0.1), ...p.print, paper: '#ffffff' });

export const DESIGNS = {
  original: { name: 'Original' },
  pizarra: {
    name: 'Pizarra',
    colors: ({ board }) => ({ paper: board.paper, main: board.accent, accent: board.accent, ink: board.ink }),
    draw: pizarra,
  },
  editorial: { name: 'Editorial', colors: (p) => ({ ...p, paper: lighter(p.paper, 0.7) }), draw: editorial },
  azulejo: { name: 'Azulejo', colors: (p) => ({ ...p, paper: lighter(p.paper, 0.4) }), draw: azulejo },
  filete: { name: 'Filete', colors: forPrint, draw: filete, saves: true },
  olivo: { name: 'Olivo', colors: forPrint, draw: olivo, saves: true },
  gaceta: { name: 'Gaceta', colors: forPrint, draw: gaceta, saves: true },
  azulejoFino: { name: 'Azulejo fino', colors: forPrint, draw: azulejoFino, saves: true },
};
