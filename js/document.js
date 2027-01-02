// Dibuja el menú y la carta en A5 a 300 ppp sobre los fondos del restaurante,
// y monta la hoja A4 apaisada con dos copias. Las posiciones y tamaños están
// medidos sobre los diseños originales.
import { state, active, priceNumber, textsOf } from './store.js?v=17';
import { DESIGNS } from './designs.js?v=17';

export const W = 1754;
const H = 2480;

// La primera es la original. `main` sustituye al verde y `accent`, al dorado.
// `board` son los colores sobre fondo oscuro, para el diseño «Pizarra», y `print`,
// los que cambian sobre papel blanco, en los diseños que ahorran tinta.
export const PALETTES = {
  verde: { name: 'Verde', paper: '#f9f0e1', main: '#173625', accent: '#b8893b', ink: '#1b1916', board: { paper: '#173625', accent: '#e7bd70', ink: '#f7eedd' } },
  burdeos: { name: 'Burdeos', paper: '#fbf1e6', main: '#6a1a2b', accent: '#b8893b', ink: '#1f1614', board: { paper: '#4f1422', accent: '#e6bb74', ink: '#f9ece0' } },
  azul: { name: 'Azul', paper: '#f5f4ef', main: '#1b3557', accent: '#b3813a', ink: '#171a1f', board: { paper: '#182f4d', accent: '#e4bb72', ink: '#f2efe6' } },
  terracota: { name: 'Terracota', paper: '#fcf1e4', main: '#96412a', accent: '#6d7434', ink: '#221814', board: { paper: '#74301e', accent: '#f2cb8d', ink: '#fcefe2' } },
  oliva: { name: 'Oliva', paper: '#f8f3e2', main: '#4f5a26', accent: '#b5652c', ink: '#1c1c14', board: { paper: '#3c4520', accent: '#f0b679', ink: '#f6f1de' } },
  gris: { name: 'Gris', paper: '#ffffff', main: '#262626', accent: '#767676', ink: '#111111', board: { paper: '#242424', accent: '#cfcfcf', ink: '#ffffff' } },
  dorado: { name: 'Dorado', paper: '#fbf6ea', main: '#86621f', accent: '#bd9544', ink: '#251c10', board: { paper: '#1d1711', accent: '#e6c67f', ink: '#f9f1de' } },
  noche: { name: 'Noche', paper: '#15241d', main: '#dcb062', accent: '#c79a4e', ink: '#f6eddb', board: { paper: '#111413', accent: '#dcb062', ink: '#f6eddb' }, print: { main: '#8a6420', accent: '#8a6420', ink: '#15241d' } },
};

// Colores con los que se está dibujando
export let INK;
export let GREEN;
export let GOLD;
export let CREAM;
let tone = 'verde';

/** Los colores de una paleta en un diseño: cada uno la adapta a su fondo. */
export const colorsOf = (design, palette) => DESIGNS[design].colors?.(PALETTES[palette]) ?? PALETTES[palette];

/** Lo elegido para un documento; si no se ha tocado, el diseño y el color originales. */
export function lookOf(doc) {
  const { designs, colors } = state.settings;
  return {
    design: DESIGNS[designs?.[doc]] ? designs[doc] : 'original',
    palette: PALETTES[colors?.[doc]] ? colors[doc] : 'verde',
  };
}

function useColors({ design, palette }) {
  tone = palette;
  ({ ink: INK, main: GREEN, accent: GOLD, paper: CREAM } = colorsOf(design, palette));
}

export const FONTS = {
  dish: (px) => `400 ${px}px "DM Sans"`,
  sweet: (px) => `400 ${px}px "Crimson Text"`,
  italic: (px) => `italic 400 ${px}px "Crimson Text"`,
  price: (px) => `700 ${px}px "Crimson Text"`,
  title: (px) => `700 ${px}px Cardo`,
  script: (px) => `400 ${px}px "Oooh Baby"`,
};

export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const minus = (a, b) => a.map((v, i) => v - b[i]);

/**
 * Cambia los colores de una imagen. Cada píxel se descompone en papel, verde y
 * dorado, y se vuelve a mezclar con los colores nuevos: así se conservan la
 * textura del papel y los bordes suaves.
 */
function recolor(canvas, from, to) {
  const ctx = canvas.getContext('2d');
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = pixels;
  const p = rgb(from.paper);
  const u = minus(rgb(from.main), p);
  const v = minus(rgb(from.accent), p);
  const q = rgb(to.paper);
  const du = minus(minus(rgb(to.main), q), u);
  const dv = minus(minus(rgb(to.accent), q), v);
  const [uu, uv, vv] = [dot(u, u), dot(u, v), dot(v, v)];
  const det = uu * vv - uv * uv;
  // Cuánto verde (ka) y cuánto dorado (kb) aporta cada canal
  const ka = u.map((x, i) => (x * vv - v[i] * uv) / det);
  const kb = v.map((x, i) => (x * uu - u[i] * uv) / det);
  const m = [0, 1, 2].map((o) => [0, 1, 2].map((i) => (o === i ? 1 : 0) + du[o] * ka[i] + dv[o] * kb[i]));
  const add = m.map((row, o) => q[o] - dot(row, p));
  const [[a, b, c], [d, e, f], [g, h, k]] = m;
  const [x, y, z] = add;
  for (let i = 0; i < data.length; i += 4) {
    const [r, s, t] = [data[i], data[i + 1], data[i + 2]];
    data[i] = a * r + b * s + c * t + x;
    data[i + 1] = d * r + e * s + f * t + y;
    data[i + 2] = g * r + h * s + k * t + z;
  }
  ctx.putImageData(pixels, 0, 0);
}

let tinted = { key: null, images: {} };

/** La imagen con los colores en uso. Con los originales se usa tal cual. */
async function image(name) {
  const original = await load(name);
  // El logo toma el color del texto, que en «Pizarra» es claro
  if (tone === 'verde' && (name !== 'logo.png' || INK === PALETTES.verde.ink)) return original;
  const key = tone + INK;
  if (tinted.key !== key) {
    Object.values(tinted.images).forEach((c) => { c.width = c.height = 0; });
    tinted = { key, images: {} };
  }
  if (tinted.images[name]) return tinted.images[name];
  const [canvas, ctx] = canvasOf(original.naturalWidth, original.naturalHeight);
  ctx.drawImage(original, 0, 0);
  if (name === 'logo.png') {
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = INK;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  } else {
    recolor(canvas, PALETTES.verde, PALETTES[tone]);
  }
  tinted.images[name] = canvas;
  return canvas;
}

const images = {};
function load(name) {
  images[name] ??= new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => { delete images[name]; reject(new Error(name)); };
    img.src = `img/${name}`;
  });
  return images[name];
}

/**
 * El logo del restaurante, centrado si no se indica `x`; `y` es el borde de arriba,
 * o una función que lo calcula a partir del alto. Devuelve el alto.
 */
export async function drawLogo(ctx, y, width, x = (W - width) / 2) {
  const logo = await image('logo.png');
  const tall = (width * logo.height) / logo.width;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(logo, x, typeof y === 'function' ? y(tall) : y, width, tall);
  return tall;
}

export function put(ctx, text, x, y, font, color, align = 'left', max) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(text, x, y, max);
}

// Palabras que no deben quedar colgando al final de una línea.
const SMALL = /^(a|al|con|de|del|e|el|en|la|las|los|o|sin|y)$/i;

export function wrap(ctx, text, max) {
  const lines = [];
  let line = [];
  for (const word of text.split(/\s+/)) {
    if (line.length && ctx.measureText([...line, word].join(' ')).width > max) {
      const carry = [];
      while (line.length > 1 && SMALL.test(line.at(-1))) carry.unshift(line.pop());
      lines.push(line.join(' '));
      line = [...carry, word];
    } else {
      line.push(word);
    }
  }
  lines.push(line.join(' '));
  return lines;
}

/** Parte un texto en dos líneas de largo parecido, con la fuente en uso. */
function halves(ctx, text) {
  const words = text.split(/\s+/);
  let best = [text];
  let least = Infinity;
  for (let i = 1; i < words.length; i += 1) {
    const pair = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const widest = Math.max(...pair.map((t) => ctx.measureText(t).width)) * (SMALL.test(words[i - 1]) ? 1.6 : 1);
    if (widest < least) [best, least] = [pair, widest];
  }
  return best;
}

/**
 * Ajusta un texto a `room`: reduce la letra y, si aun así quedaría pequeña, lo parte
 * en dos líneas. `gap` es la separación entre letras, en proporción a su tamaño.
 */
export function squeeze(ctx, text, font, px, room, gap = 0) {
  const width = (t) => {
    ctx.font = font(px);
    return ctx.measureText(t).width + gap * px * (t.length - 1);
  };
  const size = (lines) => Math.min(px, ...lines.map((t) => (px * room) / width(t)));
  const one = size([text]);
  if (one >= px * 0.76) return { lines: [text], px: one };
  const lines = halves(ctx, text);
  const two = Math.min(px * 0.84, size(lines));
  return two > one ? { lines, px: two } : { lines: [text], px: one };
}

/** Reparte en dos columnas lo más igualadas posible, en orden. */
export function columns(rows) {
  const lines = (list) => list.reduce((n, r) => n + r.length, 0);
  let best;
  for (let i = rows.length; i >= 1; i -= 1) {
    const tall = Math.max(lines(rows.slice(0, i)), lines(rows.slice(i)));
    if (!best || tall < best.tall) best = { tall, left: rows.slice(0, i), right: rows.slice(i) };
  }
  return best;
}

/** Reduce la escala hasta que `build(escala)` quepa en el alto disponible. */
export function fit(build, space, max = 1) {
  let s = max;
  let out = build(s);
  while (out.height > space && s > 0.2) {
    s -= 0.02;
    out = build(s);
  }
  return { ...out, free: Math.max(0, space - out.height) };
}

/* ---------- Menú del día ---------- */

const MENU_TOP = 464;
const MENU_BOTTOM = 2100;

/** Con `single`, cada lista va en una sola columna, centrada en la hoja. */
function buildMenu(ctx, sections, s, single = false) {
  const p = Math.min(single ? 1.3 : 1.1, Math.max(0.6, s)); // los rótulos se reducen menos que el texto
  const size = 68.8 * s;
  const pitch = 81.4 * s;
  const ops = [];
  let y = 0;

  const block = (names) => {
    ctx.font = FONTS.dish(size);
    const rows = names.map((n) => wrap(ctx, n, single ? 1480 : s > 1 ? 700 : 740));
    const { tall, left, right } = single ? { tall: rows.flat().length } : columns(rows);
    const widest = single && Math.max(...rows.flat().map((line) => ctx.measureText(line).width));
    (single ? [[rows, (W - widest) / 2]] : [[left, 95], [right, 895]]).forEach(([rows, x]) => {
      let ty = y;
      for (const lines of rows) {
        const dot = ty - 23 * s;
        ops.push((dy) => {
          ctx.fillStyle = GOLD;
          ctx.beginPath();
          ctx.arc(x, dot + dy, 10.5 * s, 0, Math.PI * 2);
          ctx.fill();
        });
        for (const line of lines) {
          const at = ty;
          ops.push((dy) => put(ctx, line, x + 33 * Math.max(1, s), at + dy, FONTS.dish(size), INK, 'left', single ? 1500 : 760));
          ty += pitch;
        }
      }
    });
    y += pitch * (tall - 1);
  };

  sections.forEach(({ img, names, cakes }, i) => {
    if (i) y += 31 * s;
    y += 60 * p;
    const center = y;
    ops.push({ section: i });
    ops.push((dy) => ctx.drawImage(img, (W - img.width * p) / 2, center - (img.height * p) / 2 + dy, img.width * p, img.height * p));
    y += 48 * p + pitch;
    if (names.length) block(names);
    if (cakes.length) {
      if (names.length) y += 87 * s;
      const at = y;
      ops.push((dy) => put(ctx, 'Tartas', 89, at + dy, FONTS.italic(76 * s), GOLD));
      y += 82 * s;
      block(cakes);
    }
  });
  return { ops, height: y + 18 * s };
}

// En el menú, bajo el rótulo "Tartas", "Tarta de queso" se escribe "Queso".
export const cakeName = (name) => {
  const short = name.replace(/^tarta (de |del |de la )/i, '');
  return short[0].toUpperCase() + short.slice(1);
};

function drawPrice(ctx, doc) {
  const { price, note } = textsOf(doc);
  if (price) drawNumber(ctx, priceNumber(price));
  if (!note) return;
  const { lines, px, first, pitch } = noteOf(ctx, doc);
  lines.forEach((line, i) => drawNote(ctx, line, first + i * pitch, px, lines.length < 2));
}

/** El texto bajo el precio. El del menú personalizado es más grande y puede ir en dos líneas. */
function noteOf(ctx, doc) {
  const { note } = textsOf(doc);
  if (doc !== 'especial' || !note) return { lines: [note], px: 69, first: 2426, pitch: 0 };
  const { lines, px } = squeeze(ctx, note, FONTS.script, 104, 1340);
  return { lines, px, first: 2426 + Math.max(0, px - 69) * 0.8, pitch: px * 0.92 };
}

function drawNumber(ctx, number) {
  let size = 186;
  const measure = () => {
    ctx.font = FONTS.price(size);
    const a = ctx.measureText(number).width;
    ctx.font = FONTS.price(size * 0.84);
    return { a, gap: size * 0.1, b: ctx.measureText('€').width };
  };
  let m = measure();
  const full = m.a + m.gap + m.b;
  if (full > 440) {
    size *= 440 / full;
    m = measure();
  }
  const x = W / 2 + 3 - (m.a + m.gap + m.b) / 2;
  const y = 2338 - (186 - size) * 0.3;
  put(ctx, number, x, y, FONTS.price(size), CREAM);
  put(ctx, '€', x + m.a + m.gap, y, FONTS.price(size * 0.84), CREAM);
}

function drawNote(ctx, note, y, most, dashes) {
  // Texto manuscrito, entre dos rayas doradas, sin pisar las hojas de las esquinas
  let px = most;
  ctx.font = FONTS.script(px);
  const room = most > 69 ? 1360 : 1130;
  const natural = ctx.measureText(note).width;
  if (natural > room) px = Math.max(34, (px * room) / natural);
  put(ctx, note, W / 2, y, FONTS.script(px), GOLD, 'center', room);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = px * 0.03;
  ctx.lineJoin = 'round';
  ctx.strokeText(note, W / 2, y, room);
  const half = Math.min(natural, room) / 2;
  if (!dashes || half > 565) return; // sin sitio para las rayas
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(W / 2 + side * (half + 85), y - 18, 52, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

async function drawMenu(ctx) {
  ctx.drawImage(await image('menu-fondo.jpg'), 0, 0);
  await drawLogo(ctx, 48, 680);
  await menuBody(ctx, 'menu', MENU_TOP, MENU_BOTTOM);
  drawPrice(ctx, 'menu');
}

/** El título del menú personalizado, desde la altura `y`. Devuelve la de su última línea. */
function drawTitle(ctx, y, most) {
  const { lines, px } = squeeze(ctx, textsOf('especial').title.toLocaleUpperCase('es'), FONTS.title, most, 1440);
  lines.forEach((text, i) => put(ctx, text, W / 2, y + px * (0.76 + i * 1.04), FONTS.title(px), GREEN, 'center'));
  return y + px * (0.76 + (lines.length - 1) * 1.04);
}

/** El recuadro verde del precio, tomado del fondo del menú. */
const priceBox = (ctx, back, dy) => piece(ctx, back, 540, 2105, 674, 285, dy, 14);

// Como el menú del día, pero el fondo ya lleva ese título: se usa sin él
async function drawEspecial(ctx) {
  const back = await image('menu-fondo.jpg');
  const { price, note } = textsOf('especial');
  plainBack(ctx, back, H);
  await drawLogo(ctx, 48, 680);
  const y = drawTitle(ctx, 266, 124) + 76;
  ornament(ctx, y);
  const { lines, first, pitch } = noteOf(ctx, 'especial');
  const up = Math.max(0, first + (lines.length - 1) * pitch - 2418); // sitio para el texto
  await menuBody(ctx, 'especial', y + 50, (price ? MENU_BOTTOM : note ? 2310 : 2400) - up, 1.75);
  if (price) priceBox(ctx, back, -up);
  ctx.translate(0, -up);
  drawPrice(ctx, 'especial');
}

/** Reduce la letra si, al hacerlo, se parten menos nombres en varias líneas. */
function calm(make, largest) {
  const tall = (s) => make(s).height / s; // baja de golpe cuando desaparece una línea
  let best = largest;
  for (let s = largest - 0.02; s >= Math.min(largest, 1) * 0.92; s -= 0.02) if (tall(s) < tall(best) - 50) best = s;
  return best;
}

/** Los platos, entre dos alturas; `max` es cuánto puede crecer la letra. */
async function menuBody(ctx, doc, top, bottom, max) {
  const [t1, t2, t3] = await Promise.all(['titulo-1.png', 'titulo-2.png', 'titulo-3.png'].map(image));
  const names = (list) => active(list).map((d) => d.name);
  const sections = (doc === 'especial' ? [
    { img: t1, names: names('primerosEspecial'), cakes: [] },
    { img: t2, names: names('segundosEspecial'), cakes: [] },
  ] : [
    { img: t1, names: names('primeros'), cakes: [] },
    { img: t2, names: names('segundos'), cakes: [] },
    { img: t3, names: names('postres'), cakes: names('tartas').map(cakeName) },
  ]).filter((x) => x.names.length || x.cakes.length);

  // El personalizado va en una o dos columnas: como salga la letra más grande
  const [two, one] = [false, true].map((single) => {
    const make = (s) => buildMenu(ctx, sections, s, single);
    let scale;
    fit((s) => { scale = s; return make(s); }, bottom - top, max);
    return { single, scale: doc === 'especial' ? calm(make, scale) : scale };
  });
  const { single, scale } = doc === 'especial' && one.scale >= two.scale * 0.95 ? one : two;
  const { ops, height } = buildMenu(ctx, sections, scale, single);
  const free = Math.max(0, bottom - top - height);
  // El espacio sobrante se reparte entre secciones, con un tope
  const gap = Math.min(free / (sections.length + 1), doc === 'especial' ? 200 : 90);
  const start = top + Math.min((free - gap * (sections.length - 1)) / 2, doc === 'especial' ? 220 : 160);
  let dy = start;
  for (const op of ops) {
    if (typeof op === 'function') op(dy);
    else dy = start + op.section * gap;
  }
}

/* ---------- Carta de postres ---------- */

const CARTA_TOP = 600;
const CARTA_BOTTOM = 2205;

/**
 * Texto centrado con las letras separadas (letterSpacing falta en iOS antiguos).
 * Devuelve el ancho.
 */
export function spaced(ctx, text, y, px, gap, color = GREEN, center = W / 2) {
  ctx.font = FONTS.title(px);
  const widths = [...text].map((c) => ctx.measureText(c).width);
  const width = widths.reduce((a, b) => a + b, 0) + gap * (text.length - 1);
  let x = center - width / 2;
  [...text].forEach((c, i) => {
    put(ctx, c, x, y, FONTS.title(px), color);
    x += widths[i] + gap;
  });
  return width;
}

// Dos columnas centradas, en orden de arriba abajo; `extra` separa las filas.
function buildCarta(ctx, groups, s, extra = 0) {
  const ops = [];
  const size = 80 * s;
  const inner = 80 * s; // entre líneas de un mismo postre
  const pitch = 112 * s + extra;
  let y = 0;
  let count = 0;
  groups.forEach(({ title, names }, i) => {
    y += i ? 165 * s + extra : 57 * s;
    const at = y;
    ops.push((dy) => spaced(ctx, title, at + dy, 66 * s, 15 * s));
    y += 7 * s;
    ctx.font = FONTS.sweet(size);
    const items = names.map((n) => wrap(ctx, n, 740));
    const rows = Math.ceil(items.length / 2);
    for (let r = 0; r < rows; r += 1) {
      y += pitch;
      const pair = [items[r], items[r + rows]];
      pair.forEach((lines, col) => lines?.forEach((line, n) => {
        const ty = y + n * inner;
        const x = items.length === 1 ? W / 2 : W / 2 + (col ? 385 : -385);
        ops.push((dy) => put(ctx, line, x, ty + dy, FONTS.sweet(size), INK, 'center', 750));
      }));
      y += (Math.max(...pair.map((l) => l?.length ?? 0)) - 1) * inner;
    }
    count += rows + (i ? 1 : 0);
  });
  return { ops, count, height: y + 26 * s };
}

async function drawCarta(ctx) {
  ctx.drawImage(await image('carta-fondo.jpg'), 0, 0);
  await drawLogo(ctx, 122, 740);
  cartaBody(ctx, CARTA_TOP, CARTA_BOTTOM);
}

function cartaBody(ctx, top, bottom, max) {
  const groups = [['POSTRES', 'postres'], ['TARTAS', 'tartas']]
    .map(([title, list]) => ({ title, names: active(list).map((d) => d.name) }))
    .filter((g) => g.names.length);
  const space = bottom - top;
  let scale;
  const { free, count } = fit((s) => { scale = s; return buildCarta(ctx, groups, s); }, space, max);
  // Con pocos postres, el espacio sobrante se reparte entre las filas
  const { ops, height } = buildCarta(ctx, groups, scale, Math.min(free / count, 70));
  const dy = top + Math.min(Math.max(0, space - height) / 2, 200);
  ops.forEach((op) => op(dy));
}

/* ---------- Fuera de carta ---------- */

/** Fondo del menú sin sus rótulos: solo el papel y las hojas de las esquinas. */
function plainBack(ctx, back, height) {
  ctx.drawImage(back, 0, 500, W, 1560, 0, 0, W, height);
  piece(ctx, back, 0, 0, 260, 290, 0, 24);
  piece(ctx, back, 1545, 0, 209, 260, 0, 24);
  piece(ctx, back, 0, 2250, 180, 230, height - H, 24);
  piece(ctx, back, 1595, 2290, 159, 190, height - H, 24);
}

/** Rótulo verde como los del menú, para los apartados que no tienen imagen; `outline`, solo el contorno. */
export function label(ctx, text, y, p, px = 54, round = 20, outline = false) {
  ctx.font = FONTS.title(px * p);
  const w = ctx.measureText(text).width + 90 * p;
  const h = 88 * p;
  const r = round * p;
  const x = (W - w) / 2;
  const top = y - h / 2;
  ctx.fillStyle = GREEN;
  ctx.beginPath();
  ctx.moveTo(x + r, top);
  ctx.arcTo(x + w, top, x + w, top + h, r);
  ctx.arcTo(x + w, top + h, x, top + h, r);
  ctx.arcTo(x, top + h, x, top, r);
  ctx.arcTo(x, top, x + w, top, r);
  if (outline) {
    ctx.closePath();
    ctx.strokeStyle = GREEN;
    ctx.lineWidth = 4 * p;
    ctx.stroke();
  } else {
    ctx.fill();
  }
  put(ctx, text, W / 2, y + (px / 3) * p, FONTS.title(px * p), outline ? GREEN : CREAM, 'center');
}

// Una columna: el nombre a la izquierda y los precios a la derecha, unidos por
// puntos. Las raciones llevan dos precios, el de la entera y el de la media.
const FUERA = { left: 150, right: W - 150, font: FONTS.dish, bullet: true, label: (ctx, text, y, p) => label(ctx, text, y, p) };

function buildFuera(ctx, dishes, portions, style, s, extra = 0) {
  const ops = [];
  const size = 68.8 * s;
  const pitch = 81.4 * s;
  const apart = (style.apart ?? 40) * s; // entre un plato y el siguiente
  const { left, right } = style;
  const indent = style.bullet ? 36 * Math.max(1, s) : 0;
  const priceFont = FONTS.price(80 * s);
  const headFont = FONTS.italic(62 * s);
  let y = 0;
  const width = (text, font) => {
    ctx.font = font;
    return Math.min(420, ctx.measureText(text).width);
  };

  /** Una fila; `costs` son pares [precio, borde derecho] y `edge`, hasta dónde llega el nombre. */
  const row = (name, costs, edge) => {
    const shown = costs.filter(([cost]) => cost);
    ctx.font = style.font(size);
    const room = edge - left - indent;
    const lines = wrap(ctx, name, room);
    const end = left + indent + Math.min(room, ctx.measureText(lines.at(-1)).width);
    const dot = y - 23 * s;
    if (style.bullet) ops.push((dy) => {
      ctx.fillStyle = GOLD;
      ctx.beginPath();
      ctx.arc(left, dot + dy, 10.5 * s, 0, Math.PI * 2);
      ctx.fill();
    });
    lines.forEach((line, n) => {
      const at = y + n * pitch;
      ops.push((dy) => put(ctx, line, left + indent, at + dy, style.font(size), INK, 'left', room));
    });
    y += (lines.length - 1) * pitch;
    if (!shown.length) return;
    const at = y;
    const until = shown[0][1] - width(shown[0][0], priceFont);
    ops.push((dy) => {
      shown.forEach(([cost, x]) => put(ctx, cost, x, at + dy, priceFont, GREEN, 'right', 420));
      ctx.fillStyle = GOLD;
      for (let x = until - 34 * s; x > end + 26 * s; x -= 24 * s) {
        ctx.beginPath();
        ctx.arc(x, at + dy - 4 * s, 3.2 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  };

  dishes.forEach(({ name, price }, i) => {
    y += i ? pitch + apart + extra : 60 * s;
    const cost = priceNumber(price);
    row(name, [[cost, right]], cost ? right - width(cost, priceFont) - 110 * s : right);
  });

  if (portions.length) {
    const p = Math.min(1.1, Math.max(0.6, s));
    y += dishes.length ? 110 * p + extra : 50 * p;
    const middle = y;
    ops.push((dy) => style.label(ctx, 'POR RACIONES O MEDIAS RACIONES', middle + dy, p, dishes.length > 0));
    y += 44 * p + 86 * s;

    const widest = (key, head) => Math.max(width(head, headFont), ...portions.map((d) => width(priceNumber(d[key]), priceFont)));
    const whole = right - widest('half', 'Media') - 80 * s; // borde derecho de «Entera»
    const edge = whole - widest('price', 'Entera') - 90 * s;
    const heads = y;
    ops.push((dy) => {
      put(ctx, 'Entera', whole, heads + dy, headFont, GOLD, 'right');
      put(ctx, 'Media', right, heads + dy, headFont, GOLD, 'right');
    });
    portions.forEach(({ name, price, half }, i) => {
      y += i ? pitch + apart + extra : 96 * s;
      row(name, [[priceNumber(price), whole], [priceNumber(half), right]], edge);
    });
  }
  return { ops, height: y + 26 * s };
}

export function fueraBody(ctx, top, bottom, max, options) {
  const style = { ...FUERA, ...options };
  const dishes = active('fuera');
  const portions = active('raciones');
  const space = bottom - top;
  let scale;
  const { free } = fit((s) => { scale = s; return buildFuera(ctx, dishes, portions, style, s); }, space, max);
  const { ops, height } = buildFuera(ctx, dishes, portions, style, scale, Math.min(free / (dishes.length + portions.length), 80));
  const dy = top + Math.min(Math.max(0, space - height) / 2, 260);
  ops.forEach((op) => op(dy));
}

async function drawFuera(ctx) {
  const back = await image('menu-fondo.jpg');
  plainBack(ctx, back, H);
  await drawLogo(ctx, 48, 680);
  put(ctx, 'FUERA DE CARTA', W / 2, 358, FONTS.title(124), GREEN, 'center');
  ornament(ctx, 440);
  fueraBody(ctx, 520, 2250, 1.15);
  ornament(ctx, 2350);
}

const DRAW = { menu: drawMenu, especial: drawEspecial, carta: drawCarta, fuera: drawFuera };

/* ---------- Salida ---------- */

// De uno en uno: dos dibujos a la vez con paletas distintas mezclarían los colores.
// `draw` recibe la función que dibuja el diseño elegido, si no es el original.
let last = Promise.resolve();
function inTurn(doc, draw) {
  const mine = last.then(() => {
    const look = lookOf(doc);
    useColors(look);
    return draw(DESIGNS[look.design].draw);
  });
  last = mine.catch(() => {});
  return mine;
}

const loadFonts = () => Promise.all(Object.values(FONTS).map((f) => document.fonts.load(f(20), 'Añ1€')));

function canvasOf(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return [canvas, canvas.getContext('2d')];
}

async function jpeg(canvas) {
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
  canvas.width = canvas.height = 0; // libera memoria en iOS
  if (!blob) throw new Error('canvas');
  return blob;
}

/**
 * Devuelve el documento ('menu' | 'especial' | 'carta' | 'fuera') en dos JPEG: `page`, la hoja A5
 * para verla en pantalla, y `sheet`, el A4 apaisado con dos copias. El menú
 * personalizado es una sola hoja A4 vertical: las dos son la misma imagen.
 */
export const renderDocument = (doc) => inTurn(doc, async (design) => {
  await loadFonts();
  const whole = doc === 'especial';
  const [page, ctx] = whole ? canvasOf(H, W * 2) : canvasOf(W, H);
  if (whole) {
    // Se dibuja en las medidas de siempre, ampliadas a A4 a 300 ppp
    ctx.scale(H / W, (W * 2) / H);
    ctx.imageSmoothingQuality = 'high';
  }
  if (design) await design(ctx, doc, H, false);
  else await DRAW[doc](ctx);
  if (whole) {
    const image = await jpeg(page);
    return { page: image, sheet: image };
  }

  const sheet = pairOf(page, page);
  return { page: await jpeg(page), sheet: await jpeg(sheet) };
});

/** Un A4 apaisado con dos hojas A5 y la guía para cortarlo por la mitad. */
function pairOf(left, right) {
  const [sheet, sctx] = canvasOf(W * 2, H);
  sctx.drawImage(left, 0, 0, W, H);
  sctx.drawImage(right, W, 0, W, H);
  sctx.strokeStyle = '#c4bcab';
  sctx.lineWidth = 3;
  sctx.setLineDash([18, 14]);
  sctx.beginPath();
  sctx.moveTo(W, 0);
  sctx.lineTo(W, H);
  sctx.stroke();
  return sheet;
}

/** Impresión mixta: une en un folio las hojas, ya dibujadas, de dos documentos. */
export async function joinPages(...pages) {
  const urls = pages.map((page) => URL.createObjectURL(page));
  try {
    const images = await Promise.all(urls.map(async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      return img;
    }));
    return await jpeg(pairOf(...images));
  } finally {
    urls.forEach((url) => URL.revokeObjectURL(url));
  }
}

/* ---------- Historia de Instagram ---------- */

const SW = 1080;
const SH = 1920;
const K = SW / W; // la hoja, al ancho de la historia

/** Copia un adorno del fondo con los bordes difuminados, para que no se note el recorte. */
function piece(ctx, back, sx, sy, w, h, dy, soft) {
  const [part, pctx] = canvasOf(w, h);
  pctx.drawImage(back, sx, sy, w, h, 0, 0, w, h);
  pctx.globalCompositeOperation = 'destination-in';
  // Solo se difuminan los lados que no tocan el borde de la hoja
  const fade = (x1, y1, on) => {
    if (!on[0] && !on[1]) return;
    const g = pctx.createLinearGradient(0, 0, x1, y1);
    const t = soft / (x1 || y1);
    g.addColorStop(0, on[0] ? 'transparent' : '#000');
    g.addColorStop(t, '#000');
    g.addColorStop(1 - t, '#000');
    g.addColorStop(1, on[1] ? 'transparent' : '#000');
    pctx.fillStyle = g;
    pctx.fillRect(0, 0, w, h);
  };
  fade(w, 0, [sx > 0, sx + w < W]);
  fade(0, h, [sy > 0, sy + h < H]);
  ctx.drawImage(part, sx, sy + dy);
  part.width = part.height = 0;
}

export function ornament(ctx, y) {
  ctx.fillStyle = GOLD;
  for (const side of [-1, 1]) ctx.fillRect(W / 2 + (side < 0 ? -310 : 60), y - 2, 250, 4);
  ctx.beginPath();
  ctx.moveTo(W / 2, y - 18);
  ctx.lineTo(W / 2 + 18, y);
  ctx.lineTo(W / 2, y + 18);
  ctx.lineTo(W / 2 - 18, y);
  ctx.fill();
}

export function today() {
  const text = new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  return text[0].toUpperCase() + text.slice(1);
}

/**
 * Imagen vertical para historias (1080 × 1920), con la letra más grande que en
 * papel. Deja unos 200 px libres arriba y abajo, donde Instagram pone sus
 * botones. Se dibuja en las medidas de la hoja (`W` de ancho).
 */
export const toStory = (doc) => inTurn(doc, async (design) => {
  await loadFonts();
  const [canvas, ctx] = canvasOf(SW, SH);
  ctx.imageSmoothingQuality = 'high';
  ctx.scale(K, K);
  const full = SH / K;
  if (design) {
    await design(ctx, doc, full, true);
    return jpeg(canvas);
  }
  const back = await image('menu-fondo.jpg');
  plainBack(ctx, back, full);

  await drawLogo(ctx, 325, 790);
  const [title, px] = { menu: ['MENÚ DEL DÍA', 158], carta: ['CARTA DE POSTRES', 146], fuera: ['FUERA DE CARTA', 150] }[doc];
  put(ctx, title, W / 2, 690, FONTS.title(px), GREEN, 'center', 1500);

  if (doc !== 'carta') {
    put(ctx, today(), W / 2, 800, FONTS.script(104), GOLD, 'center', 1400);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.strokeText(today(), W / 2, 800, 1400);
  }
  if (doc === 'menu') {
    const down = 360; // el precio y su texto, más abajo que en la hoja
    await menuBody(ctx, doc, 850, 2090 + down, 1.35);
    priceBox(ctx, back, down);
    ctx.translate(0, down);
    drawPrice(ctx, doc);
  } else if (doc === 'fuera') {
    fueraBody(ctx, 870, 2640, 1.4);
    ornament(ctx, 2760);
  } else {
    ornament(ctx, 780);
    cartaBody(ctx, 850, 2640, 1.4);
    ornament(ctx, 2760);
  }
  return jpeg(canvas);
});

/* ---------- PDF ---------- */

/** Envuelve el JPEG en un PDF A4 de una página, apaisado o, con `upright`, vertical. */
export async function toPdf(jpeg, upright = false) {
  const [wide, high] = upright ? ['595.28', '841.89'] : ['841.89', '595.28'];
  const [cols, rows] = upright ? [H, W * 2] : [W * 2, H];
  const enc = new TextEncoder();
  const parts = [];
  const offsets = [];
  let size = 0;
  const add = (data) => {
    const bytes = typeof data === 'string' ? enc.encode(data) : data;
    parts.push(bytes);
    size += bytes.length;
  };
  const obj = (body) => {
    offsets.push(size);
    add(`${offsets.length} 0 obj\n`);
    [].concat(body).forEach(add);
    add('\nendobj\n');
  };

  const image = new Uint8Array(await jpeg.arrayBuffer());
  const content = `q ${wide} 0 0 ${high} 0 0 cm /Im0 Do Q`;
  add('%PDF-1.4\n');
  add(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  obj('<< /Type /Catalog /Pages 2 0 R >>');
  obj('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wide} ${high}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
  obj([`<< /Type /XObject /Subtype /Image /Width ${cols} /Height ${rows} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.length} >>\nstream\n`, image, '\nendstream']);
  obj(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);

  const xref = size;
  add(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`);
  offsets.forEach((o) => add(`${String(o).padStart(10, '0')} 00000 n \n`));
  add(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
