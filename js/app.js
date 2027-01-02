import {
  LISTS, DOCS, state, save, active, sameName, isoDay, priceNumber, textsOf,
} from './store.js?v=16';
import {
  renderDocument, joinPages, toPdf, toStory, PALETTES, colorsOf, lookOf,
} from './document.js?v=16';
import { DESIGNS } from './designs.js?v=16';
import { run, fold, unfold, changeScreen, settled, bottomSheet, feelTouch, feelScroll } from './motion.js?v=16';
import { toText, fromText, merge, replaceAll } from './transfer.js?v=16';

const app = document.getElementById('app');
const sheet = bottomSheet(document.getElementById('sheet'));
const toastBox = document.getElementById('toast');
const printImg = document.getElementById('print-img');

/* ---------- Utilidades ---------- */

const ICONS = {
  menu: 'M4 6h16M4 12h16M4 18h16',
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
  add: 'M12 3a9 9 0 100 18 9 9 0 000-18M12 8v8M8 12h8',
  euro: 'M18 6a7 7 0 100 12M4 10h9M4 14h9',
  down: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  mixed: 'M3 5h18v14H3zM12 5v14M6 9h3M6 12h3M15 9h3M15 12h3M15 15h3',
  print: 'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z',
  help: 'M12 3a9 9 0 100 18 9 9 0 000-18M9.6 9.6a2.5 2.5 0 114 2c-1 .7-1.6 1.1-1.6 2.1M12 16.8v.1',
  move: 'M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  sort: 'M5 9h14M5 15h14',
  search: 'M10.5 4a6.5 6.5 0 100 13 6.5 6.5 0 000-13M15.3 15.3L20 20',
  close: 'M6 6l12 12M18 6L6 18',
  colors: 'M12 3a9 9 0 100 18c1.6 0 2.1-1.1 1.6-2.3-.6-1.4.3-2.7 1.9-2.7H18a3 3 0 003-3c0-5.6-4-10-9-10M7.5 12v.1M9.5 7.8v.1M14.5 7.8v.1',
  design: 'M4 4h16v16H4zM4 9.5h16M10 9.5V20',
  text: 'M5 7V5h14v2M12 5v14M9 19h6',
  photo: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 8.5v.1',
  share: 'M12 15V4M8 7l4-4 4 4M7 11H5v9h14v-9h-2',
};

function icon(name) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.dataset.icon = name;
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}

/** Crea un elemento; los textos entran siempre como texto, nunca como HTML. */
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...children.flat().filter((c) => c != null && c !== false));
  return el;
}

const iconBtn = (name, label, onclick) =>
  h('button', { type: 'button', className: 'icon-btn', 'aria-label': label, onclick }, icon(name));

let toastTimer;
function toast(text, undo) {
  clearTimeout(toastTimer);
  toastBox.replaceChildren(h('span', {}, text));
  if (undo) {
    toastBox.append(h('button', {
      type: 'button',
      onclick: () => { toastBox.classList.remove('on'); undo(); },
    }, 'Deshacer'));
  }
  toastBox.classList.add('on');
  toastTimer = setTimeout(() => toastBox.classList.remove('on'), undo ? 7000 : 3000);
}

function persist() {
  if (!save()) toast('No se han podido guardar los cambios en este dispositivo');
}

/* ---------- Navegación ---------- */

let depth = history.state?.depth ?? 0;

// Al volver, cada pantalla aparece por donde se dejó. Lo hace la app, porque el
// navegador movería la página antes de tiempo y se vería un salto.
history.scrollRestoration = 'manual';

function go(hash) {
  history.replaceState({ ...history.state, y: window.scrollY }, '');
  depth += 1;
  history.pushState({ depth }, '', hash);
  render('push');
}
function swap(hash, direction) {
  history.replaceState(history.state, '', hash);
  render(direction);
}
function back(parent) {
  if (depth) history.back();
  else swap(parent, 'pop');
}
let edgeTouch = -Infinity;
window.addEventListener('popstate', (e) => {
  const to = history.state?.depth ?? 0;
  const direction = to < depth ? 'pop' : 'push';
  depth = to;
  // Al deslizar desde el borde, iOS ya hace su propia animación
  const swiped = e.hasUAVisualTransition || performance.now() - edgeTouch < 1500;
  render(swiped ? null : direction, history.state?.y);
});

let renderId = 0;
function render(direction, y = 0) {
  renderId += 1;
  sheet.close();
  changeScreen(direction, () => {
    const [, page, arg, list] = location.hash.split('/');
    if (page === 'ver' && DOCS[arg]) viewDocument(arg);
    else if (page === 'editar' && DOCS[arg]?.lists.includes(list)) viewEdit(arg, list);
    else if (page === 'precio') viewPrice(arg === 'especial' ? arg : 'menu');
    else if (page === 'copiar') viewCopy();
    else if (page === 'ayuda') viewHelp();
    else viewHome();
    window.scrollTo(0, y);
  }, app);
}

/* ---------- Pantalla principal ---------- */

function plural(n, one) {
  return `${n} ${n === 1 ? one : `${one}s`.replace(/óns$/, 'ones')}`;
}

const homeRow = (name, text, hash) => h('button', { type: 'button', className: 'home-row', onclick: () => go(hash) },
  h('span', { className: 'tile' }, icon(name)), h('span', { className: 'grow' }, text), icon('next'));

function viewHome() {
  const menuText = (doc) => {
    const menu = DOCS[doc].lists;
    return menu.some((l) => active(l).length)
      ? menu.map((l) => plural(active(l).length, LISTS[l].one)).join(', ')
      : 'Sin platos todavía';
  };
  const special = menuText('especial');
  const sweets = DOCS.carta.lists;
  const extras = DOCS.fuera.lists.filter((l) => active(l).length);
  const entry = (doc, text) => h('button', { type: 'button', className: 'home-btn', onclick: () => go(`#/ver/${doc}`) },
    h('span', {}, h('strong', {}, DOCS[doc].title), h('span', {}, text)), icon('next'));

  app.replaceChildren(
    h('header', { className: 'home-logo' }, h('img', { src: 'img/logo.png', alt: 'El Portillo, bar-restaurante' })),
    h('main', { className: 'home-actions' },
      entry('menu', menuText('menu')),
      entry('carta', sweets.some((l) => active(l).length)
        ? sweets.map((l) => plural(active(l).length, LISTS[l].one)).join(', ')
        : 'Sin postres todavía'),
      entry('fuera', extras.map((l) => plural(active(l).length, LISTS[l].one)).join(', ') || 'Sin platos todavía'),
      entry('especial', DOCS.especial.lists.some((l) => active(l).length) ? `${textsOf('especial').title}: ${special}` : special),
      h('div', { className: 'card' },
        homeRow('help', 'Instrucciones', '#/ayuda'),
        homeRow('move', 'Copiar platos a otro móvil', '#/copiar'))),
  );
}

/* ---------- Vista del menú / carta ---------- */

const FILE_NAME = { menu: 'menu-del-dia', especial: 'menu-personalizado', carta: 'carta-de-postres', fuera: 'fuera-de-carta' };

// Último resultado de cada documento: si nada ha cambiado, se muestra al momento.
const made = {};
const current = { pdf: null, photo: null, sheetUrl: null };
const keyNow = () => JSON.stringify([state.lists, state.settings, isoDay()]);
const paper = (...content) => h('div', { className: 'paper' }, ...content);

function viewDocument(doc) {
  const { title, lists } = DOCS[doc];
  const [first, button] = {
    menu: ['los primeros platos', 'Editar primeros'],
    especial: ['los platos de este menú', 'Añadir platos'],
    carta: ['los primeros postres', 'Editar postres'],
    fuera: ['los platos fuera de carta', 'Añadir platos'],
  }[doc];
  const hasDishes = lists.some((l) => active(l).length);
  const area = h('main', { className: 'preview' });
  const edit = () => go(editHash(doc));
  current.pdf = null;
  current.photo = null;

  app.replaceChildren(
    h('header', { className: 'bar' },
      iconBtn('menu', 'Opciones', () => openOptions(doc, hasDishes)),
      h('h1', {}, title),
      h('button', { type: 'button', className: 'icon-btn bar-edit', 'aria-label': 'Editar platos', onclick: edit }, icon('edit')),
      iconBtn('home', 'Inicio', () => back('#/'))),
    area,
  );
  const looks = h('div', { className: 'looks' },
    h('button', { type: 'button', className: 'btn main edit-btn', onclick: edit }, icon('edit'), 'Editar'));
  area.before(looks);

  if (!hasDishes) {
    const saved = lists.some((l) => state.lists[l].length);
    area.append(h('div', { className: 'empty' },
      h('h2', {}, saved ? 'No hay nada marcado' : `Añade ${first}`),
      h('p', {}, saved
        ? 'Marca lo que quieras servir y aquí verás el resultado.'
        : 'Se guardan en la app, así que otro día solo tendrás que marcarlos.'),
      h('button', { type: 'button', className: 'btn main', onclick: edit },
        saved && button === 'Añadir platos' ? 'Editar platos' : button),
      doc === 'especial' && h('button', { type: 'button', className: 'btn', onclick: () => go('#/precio/especial') }, 'Título, precio y texto')));
    return;
  }

  const look = lookOf(doc);
  const lookBtn = (kind, label, value) => h('button', { type: 'button', className: 'look', onclick: () => openLook(doc, kind) },
    icon(kind === 'design' ? 'design' : 'colors'), h('span', {}, h('small', {}, label), value));
  looks.append(
    lookBtn('design', 'Diseño', DESIGNS[look.design].name),
    lookBtn('palette', 'Colores', PALETTES[look.palette].name));

  // El menú personalizado es una hoja A4 entera: solo se descarga, en PDF o en foto
  app.append(h('div', { className: 'dock' }, h('div', { className: 'row' }, doc === 'especial' ? [
    h('button', { type: 'button', className: 'btn', onclick: () => saveFile('photo') }, icon('photo'), 'Foto JPG'),
    h('button', { type: 'button', className: 'btn main', onclick: () => saveFile('pdf') }, icon('down'), 'PDF A4'),
  ] : [
    h('button', { type: 'button', className: 'btn', onclick: () => openPrint(doc) }, icon('print'), 'Imprimir'),
    h('button', { type: 'button', className: 'btn main', onclick: () => openStory(doc) }, icon('photo'), 'Instagram'),
  ])));

  const id = renderId;
  const key = keyNow();
  // Se reutiliza la misma imagen: crear otra la dejaría en blanco un instante
  const show = ({ img, pdf, photo, sheetUrl }) => {
    current.pdf = pdf;
    current.photo = photo;
    current.sheetUrl = sheetUrl;
    if (printImg.src !== sheetUrl) printImg.src = sheetUrl;
    return img;
  };
  if (made[doc]?.key === key) {
    area.append(paper(show(made[doc])));
    return;
  }
  // Mientras se prepara se ve la versión anterior, o una hoja en blanco
  const holder = made[doc] ? paper(made[doc].img) : paper();
  holder.classList.add('waiting');
  area.append(holder);

  settled().then(() => (id === renderId ? renderDocument(doc) : null)).then(async (result) => {
    if (!result || id !== renderId) return;
    const url = URL.createObjectURL(result.page);
    const img = h('img', { src: url, alt: '' });
    // El PDF queda listo de antemano: iOS exige que compartir ocurra justo en el toque
    const [pdf] = await Promise.all([toPdf(result.sheet, doc === 'especial'), img.decode()]);
    if (id !== renderId) {
      URL.revokeObjectURL(url);
      return;
    }
    const old = made[doc];
    const dishes = lists.flatMap((l) => active(l).map((d) => d.name)).join(', ');
    img.alt = `${doc === 'especial' ? textsOf(doc).title : title}: ${dishes}`;
    made[doc] = {
      key,
      img,
      pdf: new File([pdf], `${FILE_NAME[doc]}-${isoDay()}.pdf`, { type: 'application/pdf' }),
      photo: new File([result.page], `${FILE_NAME[doc]}-${isoDay()}.jpg`, { type: 'image/jpeg' }),
      url,
      sheetUrl: URL.createObjectURL(result.sheet),
    };
    holder.append(show(made[doc]));
    holder.classList.remove('waiting');
    run(img, [{ opacity: 0 }, { opacity: 1 }], 420).then(() => {
      holder.replaceChildren(img);
      if (old) [old.url, old.sheetUrl].forEach((u) => URL.revokeObjectURL(u));
    });
  }).catch(() => {
    if (id !== renderId) return;
    area.replaceChildren(h('div', { className: 'empty' },
      h('h2', {}, 'No se ha podido crear la imagen'),
      h('p', {}, 'Tus platos siguen guardados.'),
      h('button', { type: 'button', className: 'btn main', onclick: () => render() }, 'Volver a intentarlo')));
  });
}

/* ---------- Paneles ---------- */

const sheetItem = (name, text, onclick, disabled) =>
  h('button', { type: 'button', className: 'sheet-item', onclick, disabled }, icon(name), text);

function openOptions(doc, hasDishes) {
  sheet.open(
    h('h2', {}, DOCS[doc].title),
    sheetItem('edit', 'Editar', () => go(editHash(doc))),
    sheetItem('design', 'Cambiar diseño', () => openLook(doc, 'design')),
    sheetItem('colors', 'Cambiar colores', () => openLook(doc, 'palette')),
    ...(doc === 'especial' ? [
      sheetItem('down', 'Descargar PDF A4', () => saveFile('pdf'), !hasDishes),
      sheetItem('photo', 'Descargar foto JPG', () => saveFile('photo'), !hasDishes),
    ] : [
      sheetItem('mixed', 'Impresión mixta', () => openPrint(doc, true), !hasDishes),
      sheetItem('down', 'Descargar e imprimir PDF', () => openPdf(doc), !hasDishes),
    ]),
  );
}

/** Dibujo pequeño de un diseño, con los colores en uso. */
function miniature(design, palette) {
  const c = colorsOf(design, palette);
  // Cada trazo: el color y sus rectángulos [x, y, ancho, alto], en una hoja de 42 × 59
  const text = (x, w, ...rows) => [c.ink, rows.map((y) => [x, y, w, 1.6])];
  const parts = {
    original: [
      [c.main, [[11, 6, 20, 4], [14, 15, 14, 4], [14, 30, 14, 4], [12, 47, 18, 7]]],
      text(5, 13, 22, 25.5, 37, 40.5), text(24, 13, 22, 25.5, 37, 40.5),
    ],
    pizarra: [
      [c.accent, [[3, 3, 36, 0.9], [3, 55.1, 36, 0.9], [3, 3, 0.9, 53], [38.1, 3, 0.9, 53], [10, 8, 22, 4], [8, 18, 26, 1], [8, 32, 26, 1], [15, 46, 12, 5]]],
      text(13, 16, 22, 25.5, 36, 39.5),
    ],
    editorial: [
      [c.main, [[25, 5, 12, 2.6], [22, 9, 15, 2.6], [5, 14, 32, 1.6], [5, 45, 32, 1.6], [23, 49, 14, 5]]],
      [c.accent, [[5, 19, 8, 2], [5, 33, 8, 2]]],
      text(17, 18, 19, 22.5, 26, 33, 36.5, 40),
    ],
    azulejo: [
      [c.main, [[0, 0, 42, 59]]],
      [c.accent, [0, 1, 2, 3, 4, 5].flatMap((i) => [[2 + i * 7.2, 2, 2, 2], [2 + i * 7.2, 55, 2, 2]])
        .concat([1, 2, 3, 4, 5, 6].flatMap((i) => [[2, 2 + i * 7.57, 2, 2], [38, 2 + i * 7.57, 2, 2]]))],
      [c.paper, [[6, 6, 30, 47]]],
      [c.main, [[12, 10, 18, 3.4], [15, 18, 12, 3], [15, 31, 12, 3], [15, 44, 12, 4]]],
      text(13, 16, 23.5, 26.5, 36.5, 39.5),
    ],
    filete: [
      [c.accent, [[3, 3, 36, 0.8], [3, 55.2, 36, 0.8], [3, 3, 0.8, 53], [38.2, 3, 0.8, 53], [16, 14, 10, 0.8], [15, 18, 12, 1.8], [15, 31, 12, 1.8]]],
      [c.main, [[10, 8, 22, 3], [15, 46, 12, 4.5]]],
      text(13, 16, 22, 25.5, 35, 38.5),
    ],
    olivo: [
      [c.main, [[13, 8, 16, 3], [15, 17, 12, 1.8], [15, 31, 12, 1.8], [15, 46, 12, 4.5]]
        .concat([[4, 1], [36, -1]].flatMap(([x, d]) => [4, 7.5, 11, 45, 48.5, 52].flatMap((y) => [[x, y, 2, 1.8], [x + 2.4 * d, y + 1.6, 2, 1.8]])))],
      [c.accent, [[13, 20, 16, 0.8], [13, 34, 16, 0.8]]],
      text(13, 16, 23.5, 27, 37.5, 41),
    ],
    gaceta: [
      [c.main, [[13, 4, 16, 3], [4, 9.5, 34, 0.7], [9, 11.5, 24, 3], [4, 16.5, 34, 1.4], [8, 21, 10, 1.6], [24, 21, 10, 1.6], [15, 40, 12, 1.6], [4, 49, 34, 1.4], [27, 52, 11, 4]]],
      [c.ink, [[20.7, 19.5, 0.6, 17], [4, 37.5, 34, 0.6]]],
      text(8, 10, 25, 28.5, 32), text(24, 10, 25, 28.5, 32), text(8, 10, 44), text(24, 10, 44),
    ],
    azulejoFino: [
      [c.main, [4, 50].flatMap((y) => [[4, y, 34, 0.7], [4, y + 4.6, 34, 0.7]].concat([0, 1, 2, 3, 4, 5].map((i) => [5.6 + i * 5.8, y + 1.7, 1.9, 1.9])))
        .concat([[11, 12, 20, 3], [15, 19, 12, 0.7], [15, 21.6, 12, 0.7], [15, 32, 12, 0.7], [15, 34.6, 12, 0.7], [15, 43, 12, 4]])],
      text(13, 16, 24.5, 28, 37.5),
    ],
  }[design];
  const svg = icon('design');
  svg.setAttribute('viewBox', '0 0 42 59');
  svg.setAttribute('class', 'mini');
  svg.style.background = c.paper;
  svg.replaceChildren(...parts.map(([color, boxes]) => {
    const path = document.createElementNS(svg.namespaceURI, 'path');
    path.setAttribute('d', boxes.map(([x, y, w, t]) => `M${x} ${y}h${w}v${t}h${-w}z`).join(''));
    path.setAttribute('fill', color);
    return path;
  }));
  return svg;
}

function swatch(palette) {
  const p = PALETTES[palette];
  const box = h('span', { className: 'swatch' }, h('i'), h('i'), h('i'));
  box.style.background = p.paper;
  [p.main, p.accent, p.ink].forEach((color, i) => { box.children[i].style.background = color; });
  return box;
}

/** Panel para elegir el diseño ('design') o los colores ('palette') de un documento. */
function openLook(doc, kind) {
  const [title, all, key, picture] = {
    design: ['Cambiar diseño', DESIGNS, 'designs', (id) => miniature(id, lookOf(doc).palette)],
    palette: ['Cambiar colores', PALETTES, 'colors', swatch],
  }[kind];
  const { settings } = state;
  settings[key] ??= {};
  const chosen = () => lookOf(doc)[kind];
  // La hoja se vuelve a dibujar detrás, con el panel abierto, para ir comparando
  const apply = (docs, id) => {
    docs.forEach((d) => { settings[key][d] = id; });
    persist();
    options.forEach((o) => o.setAttribute('aria-pressed', o.dataset.id === chosen()));
    renderId += 1;
    viewDocument(doc);
  };
  const options = Object.entries(all).map(([id, { name }]) => {
    const option = h('button', {
      type: 'button',
      className: 'palette',
      'aria-pressed': String(id === chosen()),
      onclick: () => { if (id !== chosen()) apply([doc], id); },
    }, picture(id), name);
    option.dataset.id = id;
    return option;
  });
  // Los diseños van en una fila que se desliza, para que la hoja se siga viendo detrás
  const group = (text, list) => h('div', {}, h('h3', {}, text), h('div', { className: 'palettes' }, list));
  const saves = (o) => !!DESIGNS[o.dataset.id].saves;
  sheet.open(
    h('h2', {}, title),
    kind === 'palette' ? h('div', { className: 'palettes' }, options) : h('div', { className: 'strip' },
      group('Ahorran tinta al imprimir', options.filter(saves)),
      group('Con color', options.filter((o) => !saves(o)))),
    h('div', { className: 'stack' },
      h('button', { type: 'button', className: 'btn main', onclick: () => sheet.close() }, 'Listo'),
      h('button', {
        type: 'button',
        className: 'btn',
        onclick: () => {
          apply(Object.keys(DOCS), chosen());
          sheet.close();
          toast(`${all[chosen()].name} en todos los documentos`);
        },
      }, 'Usar en todos los documentos')),
  );
  if (kind === 'design') options.find((o) => o.dataset.id === chosen()).scrollIntoView({ inline: 'center', block: 'nearest' });
}

// Los iPad recientes se presentan como un Mac, pero con pantalla táctil
const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent)
  || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

function download(file) {
  const url = URL.createObjectURL(file);
  const a = h('a', { href: url, download: file.name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  sheet.close();
}

async function share(data) {
  try {
    await navigator.share(data);
    sheet.close();
  } catch (e) {
    if (e.name !== 'AbortError') toast('No se ha podido compartir. Vuelve a intentarlo.');
  }
}

/** El PDF o la foto, ya preparados; si todavía se están dibujando, avisa. */
function ready(kind = 'pdf') {
  if (!current[kind]) {
    sheet.close();
    toast('La imagen aún se está preparando. Prueba en un segundo.');
  }
  return current[kind];
}

const canShareFile = (file) => !!navigator.canShare?.({ files: [file] });
const sharePdf = (doc, file) => share({ files: [file], title: DOCS[doc].title });

/** Descarga el PDF ('pdf') o la foto ('photo') del menú personalizado. */
function saveFile(kind) {
  const file = ready(kind);
  if (!file) return;
  // En iPhone se guarda desde el menú de compartir: en Archivos o, la foto, en Fotos
  if (isApple && canShareFile(file)) share({ files: [file] });
  else {
    download(file);
    toast(kind === 'pdf' ? 'PDF descargado' : 'Foto descargada');
  }
}

const editHash = (doc) => `#/editar/${doc}/${DOCS[doc].lists[0]}`;
const hasActive = (doc) => DOCS[doc].lists.some((l) => active(l).length);

/** Imprime un PDF ya preparado; `url` es su misma hoja en imagen. */
async function printSheet(file, url, title) {
  // En la app instalada, iOS ignora window.print(): se imprime desde su menú de compartir
  if (isApple && canShareFile(file)) {
    share({ files: [file], title });
    return;
  }
  await sheet.close();
  if (printImg.src !== url) {
    printImg.src = url;
    await printImg.decode().catch(() => {});
  }
  window.print();
}

function printDocument(doc) {
  const file = ready();
  if (file) printSheet(file, current.sheetUrl, DOCS[doc].title);
}

/**
 * Elige entre dos copias iguales y la impresión mixta. Si no hay con qué combinarlo,
 * imprime directamente, salvo que se haya pedido la mixta con `asked`.
 */
function openPrint(doc, asked = false) {
  const others = Object.keys(DOCS).filter((d) => d !== doc && d !== 'especial');
  const filled = others.filter(hasActive);
  if (!asked && !filled.length) {
    printDocument(doc);
    return;
  }
  sheet.open(
    h('h2', {}, asked ? 'Impresión mixta' : 'Imprimir'),
    h('p', { className: 'hint' }, 'Un folio A4 apaisado con dos hojas A5, para cortar por la mitad.'),
    h('div', { className: 'stack' },
      !asked && h('button', { type: 'button', className: 'btn main', onclick: () => printDocument(doc) }, icon('copy'), 'Dos copias iguales'),
      !asked && h('h3', { className: 'between' }, 'Impresión mixta'),
      others.map((other) => h('button', {
        type: 'button',
        className: 'btn',
        disabled: !filled.includes(other),
        onclick: (e) => openMixed(doc, other, e.currentTarget),
      }, icon('mixed'), `Con ${{ menu: 'el menú del día', carta: 'la carta de postres', fuera: '«Fuera de carta»' }[other]}`)),
      filled.length < others.length && h('p', { className: 'hint' }, 'Para combinar un documento, primero tiene que tener platos marcados.')),
  );
}

let mixedUrl;
/** Prepara el folio con un documento en cada mitad y lo enseña antes de imprimir. */
async function openMixed(doc, other, button) {
  const id = renderId;
  button.disabled = true;
  button.lastChild.textContent = 'Preparando…';
  const title = `${DOCS[doc].title} y ${DOCS[other].title}`;
  let file;
  let image;
  try {
    const pages = [];
    for (const d of [doc, other]) pages.push(made[d]?.key === keyNow() ? made[d].photo : (await renderDocument(d)).page);
    image = await joinPages(...pages);
    file = new File([await toPdf(image)], `${FILE_NAME[doc]}-y-${FILE_NAME[other]}-${isoDay()}.pdf`, { type: 'application/pdf' });
  } catch {
    sheet.close();
    toast('No se ha podido preparar la hoja. Vuelve a intentarlo.');
    return;
  }
  // Si entretanto se ha cerrado el panel o cambiado de pantalla, no se abre nada
  if (id !== renderId || !button.isConnected || !button.offsetParent) return;
  if (mixedUrl) URL.revokeObjectURL(mixedUrl);
  mixedUrl = URL.createObjectURL(image);
  const url = mixedUrl;
  sheet.open(
    h('h2', {}, 'Impresión mixta'),
    h('img', { className: 'folio', src: url, alt: `Folio con ${title}`, width: 3508, height: 2480 }),
    h('div', { className: 'stack' },
      h('button', { type: 'button', className: 'btn main', onclick: () => printSheet(file, url, title) }, icon('print'), 'Imprimir'),
      isApple && canShareFile(file) && h('p', { className: 'hint' }, 'Se abre el menú de compartir. Desliza hacia abajo y elige «Imprimir».'),
      h('button', { type: 'button', className: 'btn', onclick: () => download(file) }, icon('down'), 'Descargar PDF')),
  );
}

function openPdf(doc) {
  const file = ready();
  if (!file) return;
  const canShare = canShareFile(file);
  sheet.open(
    h('h2', {}, 'Descargar e imprimir'),
    h('p', { className: 'hint' }, 'Un folio A4 apaisado con dos copias A5, para cortar por la mitad.'),
    h('div', { className: 'stack' },
      h('button', { type: 'button', className: 'btn main', onclick: () => download(file) }, icon('down'), 'Descargar PDF'),
      h('button', { type: 'button', className: 'btn', onclick: () => printDocument(doc) }, icon('print'), 'Imprimir'),
      isApple && canShare && h('p', { className: 'hint' }, 'Se abre el menú de compartir. Desliza hacia abajo y elige «Imprimir».'),
      canShare && h('button', { type: 'button', className: 'btn', onclick: () => sharePdf(doc, file) }, icon('share'), 'Compartir PDF')),
  );
}

async function openStory(doc) {
  const id = renderId;
  let file;
  try {
    // Preparada antes de mostrar el botón, igual que el PDF
    file = new File([await toStory(doc)], `${FILE_NAME[doc]}-${isoDay()}.jpg`, { type: 'image/jpeg' });
  } catch {
    toast('No se ha podido crear la imagen. Vuelve a intentarlo.');
    return;
  }
  if (id !== renderId) return;
  const canShare = canShareFile(file);
  const url = URL.createObjectURL(file);
  const free = () => URL.revokeObjectURL(url);

  // Sin título ni texto: con ellos, algunas apps no aceptan la imagen
  sheet.open(
    h('h2', {}, 'Compartir en Instagram'),
    h('img', { className: 'story', src: url, alt: 'Así se verá la historia', width: 1080, height: 1920, onload: free, onerror: free }),
    h('div', { className: 'stack' },
      canShare && h('button', { type: 'button', className: 'btn main', onclick: () => share({ files: [file] }) }, icon('share'), 'Compartir imagen'),
      canShare && h('p', { className: 'hint' }, 'En el menú que se abre, elige Instagram y después «Historia».'),
      // En iPhone, el menú de compartir ya incluye «Guardar imagen» en Fotos
      !(isApple && canShare) && h('button', { type: 'button', className: canShare ? 'btn' : 'btn main', onclick: () => download(file) }, icon('down'), 'Descargar imagen')),
  );
}

/* ---------- Edición de platos ---------- */

const editBar = (parent) => h('header', { className: 'bar' },
  iconBtn('back', 'Volver', () => back(parent)),
  h('div', { className: 'bar-logo' }, h('img', { src: 'img/logo.png', alt: 'El Portillo' }), h('span', { className: 'bar-title', 'aria-hidden': 'true' })),
  h('span', { className: 'icon-btn' }));

const field = (label, props) => h('label', { className: 'field' }, label, h('input', { autocomplete: 'off', ...props }));

const clean = (form, name) => (form.elements[name]?.value ?? '').trim().replace(/\s+/g, ' ');

/** Para buscar: sin tildes ni mayúsculas, «jamon» encuentra «Jamón». */
const plain = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const SEARCH_FROM = 8; // con menos platos, el buscador solo estorbaría

let cameFrom = null; // pestaña anterior, para deslizar desde ella

function viewEdit(doc, list) {
  const { one, fem, example, priced, half } = LISTS[list];
  const title = LISTS[list].short ?? LISTS[list].title;
  const costText = (d) => {
    const price = priceNumber(d.price);
    if (!half) return price || 'Sin precio';
    const small = priceNumber(d.half);
    return [price && `Entera ${price}`, small && `Media ${small}`].filter(Boolean).join(' · ') || 'Sin precio';
  };
  const shared = DOCS.menu.lists.includes(list) && DOCS.carta.lists.includes(list);
  const parent = `#/ver/${doc}`;
  const items = h('ul', { className: 'dishes' });
  const hint = h('p', { className: 'hint' });
  const clear = h('button', {
    type: 'button',
    className: 'link',
    onclick: () => {
      const before = active(list);
      before.forEach((d) => { d.on = false; });
      persist();
      draw();
      toast('Todo desmarcado', () => { before.forEach((d) => { d.on = true; }); persist(); refresh(); });
    },
  }, 'Desmarcar todo');

  const sort = h('button', {
    type: 'button',
    className: 'link',
    onclick: () => {
      const on = items.classList.toggle('sorting');
      sort.textContent = on ? 'Listo' : 'Ordenar';
    },
  }, 'Ordenar');

  const query = h('input', {
    type: 'search',
    'aria-label': `Buscar ${one}`,
    placeholder: `Buscar ${one}`,
    autocomplete: 'off',
    maxLength: 60,
    enterKeyHint: 'search',
    oninput: () => update(),
    onkeydown: (e) => { if (e.key === 'Enter') query.blur(); }, // cierra el teclado
  });
  const wipe = iconBtn('close', 'Borrar la búsqueda', () => { query.value = ''; update(); query.focus(); });
  const search = h('div', { className: 'search' }, icon('search'), query, wipe);
  const nothing = h('p', { className: 'hint nothing' });

  const found = (dish) => {
    const name = plain(dish.name);
    return plain(query.value).split(/\s+/).every((word) => name.includes(word));
  };

  /** Arrastra una fila con el dedo; las demás se apartan. */
  function drag(e, row) {
    if (items.querySelector('.dragging') || e.button) return;
    e.preventDefault();
    const { pointerId } = e;
    const stop = new AbortController();
    let y = e.clientY;
    let from = y + window.scrollY;
    row.classList.add('dragging');

    // Se mueve siempre la fila vecina: si se moviera la que se arrastra, se perdería el gesto
    const swapWith = (other, up) => {
      if (up) row.after(other); else row.before(other);
      from += up ? -other.offsetHeight : other.offsetHeight;
      run(other, [{ transform: `translateY(${up ? -row.offsetHeight : row.offsetHeight}px)` }, { transform: 'none' }], 240);
    };
    const step = () => {
      if (stop.signal.aborted) return;
      if (!app.contains(row)) { stop.abort(); return; }
      if (y < 130 && row.previousElementSibling) window.scrollBy(0, -9);
      else if (y > window.innerHeight - 90 && row.nextElementSibling) window.scrollBy(0, 9);
      let dy = y + window.scrollY - from;
      while (row.nextElementSibling && dy > row.nextElementSibling.offsetHeight / 2) {
        swapWith(row.nextElementSibling, false);
        dy = y + window.scrollY - from;
      }
      while (row.previousElementSibling && dy < -row.previousElementSibling.offsetHeight / 2) {
        swapWith(row.previousElementSibling, true);
        dy = y + window.scrollY - from;
      }
      if (!row.nextElementSibling) dy = Math.min(dy, 0);
      if (!row.previousElementSibling) dy = Math.max(dy, 0);
      row.style.transform = `translateY(${dy}px)`;
      requestAnimationFrame(step);
    };
    const end = (ev) => {
      if (ev.pointerId !== pointerId) return;
      stop.abort();
      const at = row.style.transform;
      row.style.transform = '';
      row.classList.remove('dragging');
      if (at) run(row, [{ transform: at }, { transform: 'none' }], 220);
      const all = state.lists[list];
      const order = [...items.children].map((r) => r.dish);
      if (order.length === all.length && order.some((d, i) => d !== all[i])) {
        all.splice(0, all.length, ...order);
        persist();
      }
    };
    const opts = { signal: stop.signal };
    window.addEventListener('pointermove', (ev) => { if (ev.pointerId === pointerId) y = ev.clientY; }, opts);
    window.addEventListener('pointerup', end, opts);
    window.addEventListener('pointercancel', end, opts);
    step();
  }

  // Con teclado, las flechas mueven el plato una posición
  function nudge(e, dish) {
    const by = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!by) return;
    e.preventDefault();
    const all = state.lists[list];
    const at = all.indexOf(dish);
    if (!all[at + by]) return;
    [all[at], all[at + by]] = [all[at + by], all[at]];
    persist();
    draw();
    items.children[at + by].querySelector('.mover').focus();
  }

  // Tras "Deshacer" se puede estar ya en otra pantalla.
  const refresh = (dish) => (app.contains(items) ? draw(dish) : render());

  async function remove(dish, row) {
    const all = state.lists[list];
    const at = all.indexOf(dish);
    if (at < 0) return;
    all.splice(at, 1);
    persist();
    update();
    row.inert = true;
    toast(`${dish.name}: eliminado`, () => { all.splice(at, 0, dish); persist(); refresh(dish); });
    await fold(row);
    row.remove();
  }

  function update() {
    const all = state.lists[list];
    const n = active(list).length;
    hint.textContent = all.length
      ? `${n} de ${all.length} en ${shared ? 'el menú y en la carta' : priced ? 'la hoja' : 'el menú'}`
      : `Todavía no hay ${title.toLowerCase()}.`;
    if (all.length < SEARCH_FROM) query.value = '';
    const text = query.value.trim();
    search.hidden = all.length < SEARCH_FROM;
    wipe.hidden = !text;
    for (const row of items.children) row.hidden = !found(row.dish);
    nothing.hidden = !text || all.some(found);
    nothing.textContent = `Nada con «${text}».`;
    // Estos dos botones actúan sobre toda la lista, también sobre lo que no se ve
    clear.hidden = n === 0 || !!text;
    sort.hidden = all.length < 2 || !!text;
    if (sort.hidden && items.classList.contains('sorting')) sort.click();
  }

  /** Pinta la lista; `fresh` es el plato que acaba de llegar y entra animado. */
  function draw(fresh) {
    let freshRow;
    if (fresh && !found(fresh)) query.value = '';
    items.replaceChildren(...state.lists[list].map((dish) => {
      const row = h('li', {},
        h('div', { className: 'dish' },
          h('label', {},
            h('input', {
              type: 'checkbox',
              checked: dish.on,
              onchange: (e) => { dish.on = e.target.checked; persist(); update(); },
            }),
            h('span', { className: 'name' }, dish.name, priced && h('small', {}, costText(dish)))),
          iconBtn('edit', `Cambiar ${dish.name}`, () => editDish(dish)),
          iconBtn('trash', `Eliminar ${dish.name}`, () => remove(dish, row)),
          h('button', {
            type: 'button',
            className: 'icon-btn mover',
            'aria-label': `Mover ${dish.name}`,
            onpointerdown: (e) => drag(e, row),
            onkeydown: (e) => nudge(e, dish),
          }, icon('sort'))));
      row.dish = dish;
      if (dish === fresh) freshRow = row;
      return row;
    }));
    if (freshRow) unfold(freshRow);
    update();
  }

  const priceField = (label, name, placeholder, value = '') =>
    field(label, { name, inputMode: 'decimal', maxLength: 12, placeholder, value });
  const priceFields = (d = {}) => (half
    ? h('div', { className: 'row' }, priceField('Precio entera', 'price', '12', d.price), priceField('Precio media', 'half', '7', d.half))
    : priceField('Precio (opcional)', 'price', '14,50', d.price));

  function editDish(dish) {
    const form = h('form', {
      onsubmit: (e) => {
        e.preventDefault();
        const name = clean(form, 'name');
        if (!name) return;
        if (state.lists[list].some((d) => d !== dish && sameName(d.name, name))) {
          form.elements.name.setCustomValidity('Ya hay otro con ese nombre');
          form.reportValidity();
          return;
        }
        dish.name = name;
        if (priced) dish.price = clean(form, 'price');
        if (half) dish.half = clean(form, 'half');
        persist();
        sheet.close();
        draw();
      },
    },
    field('Nombre', { name: 'name', required: true, maxLength: 120, value: dish.name, oninput: (e) => e.target.setCustomValidity('') }),
    priced && priceFields(dish),
    h('div', { className: 'row' },
      h('button', { type: 'button', className: 'btn', onclick: () => sheet.close() }, 'Cancelar'),
      h('button', { className: 'btn main' }, 'Guardar')));
    sheet.open(h('h2', {}, `Cambiar ${one}`), form);
  }

  // "Añadir plato nuevo": el formulario queda abierto para añadir varios seguidos.
  const addRow = h('button', {
    type: 'button',
    className: 'add-row',
    onclick: () => {
      addRow.hidden = true;
      addBox.hidden = false;
      if (!nothing.hidden) addForm.elements.name.value = query.value.trim();
      addForm.elements.name.focus(); // antes de animar: iOS solo abre el teclado en el toque
      unfold(addBox);
      follow();
    },
  }, icon('add'), `Añadir ${one} ${fem ? 'nueva' : 'nuevo'}`);
  const addForm = h('form', {
    className: 'add-form',
    onsubmit: (e) => {
      e.preventDefault();
      const name = clean(addForm, 'name');
      if (!name) return;
      const existing = state.lists[list].find((d) => sameName(d.name, name));
      const dish = existing ?? { name, on: true };
      const price = clean(addForm, 'price');
      if (priced && (price || !existing)) dish.price = price;
      const small = clean(addForm, 'half');
      if (half && (small || !existing)) dish.half = small;
      if (existing) {
        existing.on = true;
        toast(`${existing.name} ya estaba en la lista y ahora está en uso`);
      } else {
        state.lists[list].push(dish);
      }
      persist();
      draw(existing ? null : dish);
      addForm.reset();
      addForm.elements.name.focus();
      follow();
    },
  },
  field(`Nombre ${fem ? 'de la' : 'del'} ${one}`, {
    name: 'name',
    placeholder: example,
    required: true,
    maxLength: 120,
    enterKeyHint: priced ? 'next' : 'done',
    // Con precio, «Intro» pasa al siguiente campo en vez de guardar
    onkeydown: (e) => {
      if (!priced || e.key !== 'Enter' || e.isComposing || !e.target.value.trim()) return;
      e.preventDefault();
      addForm.elements.price.focus();
    },
  }),
  priced && priceFields(),
  h('div', { className: 'row' },
    h('button', { type: 'button', className: 'btn', onclick: async () => { await fold(addBox); addRow.hidden = false; } }, 'Cerrar'),
    h('button', { className: 'btn main' }, 'Añadir')));
  const addBox = h('div', { className: 'add-box', hidden: true }, addForm);
  // Mientras se abre la fila o el formulario, lo mantiene entero a la vista
  const follow = () => {
    const end = performance.now() + 420;
    const step = () => {
      addBox.scrollIntoView({ block: 'nearest' });
      if (performance.now() < end && app.contains(addBox)) requestAnimationFrame(step);
    };
    step();
    setTimeout(() => addBox.scrollIntoView({ block: 'nearest' }), 440);
  };

  const all = DOCS[doc].lists;
  const at = all.indexOf(list);
  const thumb = h('span', { className: 'thumb' });
  thumb.style.width = `calc((100% - 8px) / ${all.length})`;
  thumb.style.transform = `translateX(${at * 100}%)`;
  const tabs = all.length > 1 && h('nav', { className: 'tabs', 'aria-label': 'Apartados' }, thumb,
    all.map((l, i) => h('button', {
      type: 'button',
      'aria-current': l === list ? 'page' : null,
      onclick: () => { if (l !== list) { cameFrom = i < at ? { at, side: -1 } : { at, side: 1 }; swap(`#/editar/${doc}/${l}`); } },
    }, LISTS[l].short ?? LISTS[l].title)));

  const body = h('div', {},
    h('div', { className: 'edit-head' }, h('h1', {}, `Editar ${title.toLowerCase()}`), clear),
    h('div', { className: 'edit-sub' }, hint, sort),
    search,
    h('div', { className: 'card' }, items, nothing, addRow, addBox));
  // Lo que no son platos también se cambia desde aquí
  const texts = { menu: ['euro', 'Precio', '#/precio'], especial: ['text', 'Título, precio y texto', '#/precio/especial'] }[doc];
  const price = doc === 'menu' && priceNumber(textsOf(doc).price);
  const textsRow = texts && h('div', { className: 'card texts' },
    h('button', { type: 'button', className: 'home-row', onclick: () => go(texts[2]) },
      h('span', { className: 'tile' }, icon(texts[0])),
      h('span', { className: 'grow' }, texts[1]),
      price && h('span', { className: 'value' }, `${price} €`),
      icon('next')));
  app.replaceChildren(editBar(parent), h('main', { className: 'edit' }, tabs || '', textsRow || '', body));
  if (cameFrom) {
    run(thumb, [{ transform: `translateX(${cameFrom.at * 100}%)` }, { transform: `translateX(${at * 100}%)` }], 340);
    run(body, [{ transform: `translateX(${cameFrom.side * 36}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], 340);
    cameFrom = null;
  }
  draw();
}

/* ---------- Precio ---------- */

/** El precio del menú del día o, en el personalizado, todos sus textos. */
function viewPrice(doc) {
  const texts = textsOf(doc);
  const special = doc === 'especial';
  const parent = `#/ver/${doc}`;
  const form = h('form', {
    onsubmit: (e) => {
      e.preventDefault();
      const [title, price] = [clean(form, 'title'), clean(form, 'price')];
      if (special ? !title : !price) return;
      if (special) texts.title = title;
      texts.price = price;
      texts.note = clean(form, 'note');
      persist();
      back(parent);
    },
  },
  special && field('Título del menú', { name: 'title', required: true, maxLength: 40, placeholder: 'Menú de Navidad', value: texts.title }),
  field(special ? 'Precio en euros (opcional)' : 'Precio en euros', { name: 'price', inputMode: 'decimal', required: !special, maxLength: 12, placeholder: special ? '25' : '', value: texts.price }),
  special
    ? h('label', { className: 'field' }, 'Qué incluye: bebida, postre, café… (opcional)',
      h('textarea', { name: 'note', rows: 2, maxLength: 90, placeholder: 'Pan, bebida y postre o café incluidos', autocomplete: 'off', value: texts.note }))
    : field('Texto bajo el precio (opcional)', { name: 'note', maxLength: 60, value: texts.note }),
  h('button', { className: 'btn main' }, 'Guardar'));

  app.replaceChildren(editBar(parent), h('main', { className: 'edit' },
    h('div', { className: 'edit-head' }, h('h1', {}, special ? 'Título, precio y texto' : 'Editar precio')), h('div', { className: 'card pad' }, form)));
}

/* ---------- Copiar platos entre móviles ---------- */

const countText = (lists) => Object.keys(LISTS).filter((l) => lists[l].length)
  .map((l) => plural(lists[l].length, LISTS[l].one) + (l === 'fuera' ? ' fuera de carta' : DOCS.especial.lists.includes(l) ? ' del menú personalizado' : '')).join(', ');

function viewCopy() {
  const own = countText(state.lists);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(toText());
      toast('Copiado. Pégalo en un mensaje para el otro móvil.');
    } catch {
      toast('No se ha podido copiar en este móvil');
    }
  };
  const send = async () => {
    try {
      await navigator.share({ text: toText() });
    } catch (e) {
      if (e.name !== 'AbortError') copy();
    }
  };

  const box = h('textarea', { name: 'text', rows: 6, placeholder: 'Pega aquí el mensaje', autocomplete: 'off', spellcheck: false });
  const receive = h('form', {
    onsubmit: (e) => {
      e.preventDefault();
      const data = fromText(box.value);
      if (data.count) confirmCopy(data);
      else toast(box.value.trim() ? 'Ese texto no contiene platos. Copia el mensaje entero.' : 'Pega primero el mensaje con los platos');
    },
  },
  h('label', { className: 'field' }, 'Mensaje recibido', box),
  h('div', { className: 'row' },
    navigator.clipboard?.readText && h('button', {
      type: 'button',
      className: 'btn',
      onclick: async () => {
        try {
          box.value = await navigator.clipboard.readText();
        } catch {
          box.focus();
          toast('Mantén pulsado el recuadro y elige «Pegar»');
        }
      },
    }, 'Pegar'),
    h('button', { className: 'btn main' }, 'Continuar')));

  app.replaceChildren(editBar('#/'), h('main', { className: 'edit' },
    h('div', { className: 'edit-head' }, h('h1', {}, 'Copiar platos')),
    h('p', { className: 'hint' }, 'Pasa todos tus platos y el precio de un móvil a otro con un mensaje.'),
    h('section', { className: 'card pad' },
      h('h2', {}, 'Enviar mis platos'),
      h('p', { className: 'hint' }, own ? `Se enviarán ${own}.` : 'Todavía no hay platos que enviar.'),
      h('div', { className: 'stack' },
        navigator.share && h('button', { type: 'button', className: 'btn main', disabled: !own, onclick: send }, icon('share'), 'Enviar platos'),
        h('button', { type: 'button', className: navigator.share ? 'btn' : 'btn main', disabled: !own, onclick: copy }, icon('copy'), 'Copiar mensaje'))),
    h('section', { className: 'card pad' },
      h('h2', {}, 'Recibir platos'),
      h('p', { className: 'hint' }, 'Copia el mensaje que te han enviado y pégalo aquí.'),
      receive)));
}

function confirmCopy(data) {
  const empty = !countText(state.lists);
  const apply = async (change) => {
    const before = structuredClone(state);
    const text = change();
    persist();
    back('#/');
    toast(text, () => { Object.assign(state, before); persist(); render(); });
  };
  const replace = () => apply(() => { replaceAll(data); return 'Platos guardados en este móvil'; });
  const add = () => apply(() => {
    const n = merge(data);
    return n ? `${plural(n, 'plato')} ${n === 1 ? 'añadido' : 'añadidos'}` : 'Ya tenías todos esos platos';
  });
  sheet.open(
    h('h2', {}, 'Platos recibidos'),
    h('p', { className: 'hint' }, `${countText(data.lists)}.`),
    h('div', { className: 'stack' }, empty
      ? h('button', { type: 'button', className: 'btn main', onclick: replace }, 'Guardar en este móvil')
      : [
        h('button', { type: 'button', className: 'btn main', onclick: add }, 'Añadir los que faltan'),
        h('button', { type: 'button', className: 'btn', onclick: replace }, 'Sustituir todos mis platos'),
        h('p', { className: 'hint' }, 'Al sustituir, también cambia el precio y desaparecen los platos que solo estén en este móvil.'),
      ]),
  );
}

/* ---------- Instrucciones ---------- */

const HELP = [
  ['Preparar el menú de hoy', [
    'En la pantalla principal, entra en «Menú del día».',
    'Pulsa «Editar», el botón verde con un lápiz. Se abre la lista de primeros.',
    'Marca los platos que sirves hoy y desmarca los demás. «Desmarcar todo» te deja empezar de cero.',
    'Pasa a «Segundos», «Postres» y «Tartas» con las pestañas de arriba y haz lo mismo.',
    'Pulsa la flecha de arriba a la izquierda para ver cómo ha quedado.',
  ], 'Todo se guarda solo. Lo que desmarcas no se borra: queda en la lista para otro día.'],
  ['Añadir un plato nuevo', [
    'Entra en el menú, pulsa «Editar» y elige arriba el apartado del plato, por ejemplo «Segundos».',
    'Baja hasta el final de la lista y pulsa «Añadir segundo nuevo».',
    'Escribe el nombre y pulsa «Añadir». Puedes añadir varios seguidos.',
    'Pulsa «Cerrar» cuando termines.',
  ], 'El plato nuevo queda marcado y sale ya en el menú.'],
  ['Buscar un plato', [
    'Pulsa «Editar» y elige arriba el apartado, por ejemplo «Segundos».',
    'Escribe una parte del nombre en «Buscar segundo», encima de la lista. No hacen falta tildes ni mayúsculas.',
    'Marca, cambia o elimina el plato desde ahí mismo.',
    'Pulsa la equis para volver a ver toda la lista.',
  ], `El buscador aparece cuando hay ${SEARCH_FROM} platos o más en el apartado. Si no encuentra nada, pulsa «Añadir» y el nombre ya estará escrito.`],
  ['Cambiar el nombre de un plato', [
    'Pulsa el lápiz que hay junto al plato.',
    'Corrige el nombre y pulsa «Guardar».',
  ]],
  ['Eliminar un plato', [
    'Pulsa la papelera que hay junto al plato.',
    'Si te equivocas, pulsa «Deshacer» en el aviso de abajo. Desaparece a los pocos segundos.',
  ], 'Si solo quieres quitarlo hoy, desmárcalo en vez de eliminarlo.'],
  ['Ordenar los platos', [
    'Pulsa «Editar», elige arriba el apartado, por ejemplo «Primeros», y pulsa «Ordenar».',
    'Mantén el dedo en las dos rayas que hay junto al plato y arrástralo arriba o abajo.',
    'Pulsa «Listo» cuando termines.',
  ], 'Los platos salen en ese mismo orden en el papel y en Instagram. Cuando hay dos columnas, se llena primero la de la izquierda.'],
  ['Cambiar el precio', [
    'En «Menú del día», pulsa «Editar» y después «Precio», encima de los platos.',
    'Escribe el precio, por ejemplo 13 o 13,50.',
    'Si quieres, cambia también el texto que sale debajo.',
    'Pulsa «Guardar».',
  ], 'Aquí sí hay que pulsar «Guardar»: si vuelves atrás sin hacerlo, el precio no cambia.'],
  ['Preparar un menú personalizado', [
    'En la pantalla principal, entra en «Menú personalizado». Sirve para Navidad, grupos, celebraciones o un menú de fin de semana.',
    'Pulsa «Editar» y después «Título, precio y texto». Escribe el título y el precio, y aclara qué incluye, por ejemplo «Pan, bebida y postre o café incluidos». Después pulsa «Guardar».',
    'Al guardar vuelves a la edición. Elige arriba «Primeros» o «Segundos» y añade los platos.',
    'Vuelve con la flecha para ver cómo ha quedado.',
    'Pulsa «PDF A4» o «Foto JPG», abajo, para descargarlo.',
  ], 'En iPhone se abre el menú de compartir: elige «Guardar en Archivos» para el PDF o «Guardar imagen» para la foto. El PDF es un folio A4 vertical entero, sin cortar. Tiene sus propios platos: lo que añades o marcas aquí no cambia el menú del día. Usa los mismos diseños y colores, y puedes elegir otros distintos para él. Si dejas vacío el precio o el texto, no salen.'],
  ['Preparar la carta de postres', [
    'En la pantalla principal, entra en «Carta de postres».',
    'Pulsa «Editar» y elige arriba «Postres» o «Tartas».',
    'Marca lo que tengas y vuelve con la flecha.',
  ], 'Los postres y las tartas son los mismos en la carta y en el menú del día: si cambias uno, cambia en los dos. Escribe las tartas con el nombre completo, como «Tarta de queso»; en el menú saldrá solo «Queso».'],
  ['Preparar los platos fuera de carta', [
    'En la pantalla principal, entra en «Fuera de carta».',
    'Pulsa «Editar» y elige arriba «Platos» o «Raciones».',
    'Pulsa «Añadir plato nuevo» o «Añadir ración nueva», escribe el nombre y el precio y pulsa «Añadir». En las raciones hay dos precios: entera y media.',
    'Marca los que tengas hoy y vuelve con la flecha.',
  ], 'Para cambiar el precio de un plato, pulsa su lápiz. Si lo dejas vacío, sale sin precio. Las raciones van en su propio apartado de la hoja, «Por raciones o medias raciones».'],
  ['Cambiar el diseño', [
    'Entra en cualquier documento y pulsa «Diseño», encima de la hoja.',
    'Desliza la fila a los lados para verlos todos y toca uno. La hoja cambia al momento, detrás del panel.',
    'Pulsa «Listo», o «Usar en todos los documentos» para que queden iguales.',
  ], 'Los platos y el precio no cambian, y cada diseño se puede combinar con cualquier color. Para imprimir a diario, usa «Filete», «Olivo», «Gaceta» o «Azulejo fino»: van sobre papel blanco y gastan muy poca tinta. «Pizarra» es la que más gasta.'],
  ['Cambiar los colores', [
    'Entra en cualquier documento y pulsa «Colores», encima de la hoja.',
    'Toca un color: la hoja cambia al momento, detrás del panel.',
    'Pulsa «Listo», o «Usar en todos los documentos» para que queden iguales.',
  ], '«Verde» es el color original. «Noche» tiene el fondo oscuro: queda muy bien en Instagram, pero al imprimir gasta mucha tinta. En los diseños que ahorran tinta, el fondo es siempre blanco.'],
  ['Descargar o imprimir', [
    'Entra en el menú del día, en la carta o en «Fuera de carta» y pulsa «Imprimir», abajo.',
    'Elige «Dos copias iguales». Si no hay platos en los otros documentos, este paso no aparece.',
    'Si prefieres guardar el PDF o enviarlo, pulsa las tres rayas y elige «Descargar e imprimir PDF».',
    'Imprime en A4, en horizontal y al 100 %.',
    'Corta el folio por la línea de puntos: salen dos copias iguales en A5.',
  ], 'En iPhone y iPad, «Imprimir» abre el menú de compartir: desliza hacia abajo y elige «Imprimir». La impresora tiene que ser compatible con AirPrint y estar en la misma wifi.'],
  ['Impresión mixta: dos documentos en un folio', [
    'Entra en uno de los documentos, por ejemplo en «Menú del día», y pulsa «Imprimir», abajo.',
    'En «Impresión mixta», elige con qué combinarlo, por ejemplo «Fuera de carta».',
    'Comprueba la hoja y pulsa «Imprimir» o «Descargar PDF».',
    'Imprime en A4, en horizontal y al 100 %, y corta por la línea de puntos.',
  ], 'Cada documento sale con su diseño y sus colores. Se pueden combinar el menú del día, la carta de postres y «Fuera de carta», siempre que tengan platos marcados. El menú personalizado no, porque ocupa un folio entero.'],
  ['Publicar en Instagram', [
    'Entra en el menú del día, en la carta o en «Fuera de carta» y pulsa «Instagram», abajo.',
    'Pulsa «Compartir imagen» y elige Instagram en el menú que se abre.',
    'Elige «Historia» y publícala desde Instagram.',
  ], 'El menú del día y «Fuera de carta» llevan la fecha de hoy. Si Instagram no aparece, guarda la imagen en el móvil y añádela a tu historia desde Instagram.'],
  ['Copiar los platos a otro móvil', [
    'En el móvil que ya tiene los platos, entra en «Copiar platos a otro móvil» desde la pantalla principal.',
    'Pulsa «Enviar platos» y mándalo, por ejemplo, por WhatsApp.',
    'En el otro móvil, copia el mensaje entero, abre la app y entra también en «Copiar platos a otro móvil».',
    'Pégalo en el recuadro y pulsa «Continuar».',
    'Elige si quieres añadir los platos que faltan o sustituirlos todos.',
  ], 'Es una copia, no una conexión: lo que cambies después en un móvil no cambia en el otro. También te sirve como copia de seguridad.'],
  ['Dónde se guardan los datos', [],
    'Los platos y el precio se guardan solo en este móvil. Se pierden si desinstalas la app o borras los datos del navegador. Una vez instalada, la app funciona también sin internet.'],
];

function viewHelp() {
  app.replaceChildren(editBar('#/'), h('main', { className: 'edit help' },
    h('div', { className: 'edit-head' }, h('h1', {}, 'Instrucciones')),
    h('p', { className: 'hint' }, 'Pulsa lo que quieras hacer para ver los pasos.'),
    h('div', { className: 'card' }, HELP.map(([title, steps, note]) => {
      const answer = h('div', { className: 'answer', hidden: true }, h('div', {},
        steps.length > 0 && h('ol', {}, steps.map((s) => h('li', {}, s))),
        note && h('p', {}, note)));
      const question = h('button', {
        type: 'button',
        className: 'question',
        'aria-expanded': 'false',
        onclick: () => {
          const open = question.getAttribute('aria-expanded') !== 'true';
          question.setAttribute('aria-expanded', open);
          if (open) unfold(answer);
          else fold(answer);
        },
      }, h('span', {}, title), icon('next'));
      return h('div', { className: 'topic' }, question, answer);
    }))));
}

/* ---------- Arranque ---------- */

// iOS solo aplica el efecto de pulsación si hay un gesto táctil escuchando
document.addEventListener('touchstart', (e) => {
  const { clientX } = e.touches[0];
  if (clientX < 28 || clientX > window.innerWidth - 28) edgeTouch = performance.now();
  else edgeTouch = -Infinity;
}, { passive: true });
feelTouch();
feelScroll(app);
document.body.classList.add('starting');
setTimeout(() => document.body.classList.remove('starting'), 1200);
render();

navigator.storage?.persist?.().catch(() => {});

// Versión nueva: se busca al volver a la app y se estrena al salir de ella, solo
// desde la pantalla principal para no perder algo a medio escribir.
if (navigator.serviceWorker) {
  let fresh = false;
  const hadVersion = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { fresh = hadVersion; });
  navigator.serviceWorker.register('sw.js').then((reg) => {
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) reg.update().catch(() => {});
      else if (fresh && location.hash.length < 3) location.reload();
    });
  }).catch(() => {});
}