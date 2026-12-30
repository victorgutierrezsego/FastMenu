import {
  LISTS, DOCS, state, save, active, sameName, isoDay,
} from './store.js';
import { renderDocument, toPdf } from './document.js';

const app = document.getElementById('app');
const sheet = document.getElementById('sheet');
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
  print: 'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z',
  share: 'M12 15V4M8 7l4-4 4 4M7 11H5v9h14v-9h-2',
};

function icon(name) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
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

function go(hash) {
  history.pushState({ depth: (history.state?.depth ?? 0) + 1 }, '', hash);
  render();
}
function swap(hash) {
  history.replaceState(history.state, '', hash);
  render();
}
function back(parent) {
  if (history.state?.depth) history.back();
  else swap(parent);
}

let renderId = 0;
function render() {
  renderId += 1;
  if (sheet.open) sheet.close();
  const [, page, arg, list] = location.hash.split('/');
  if (page === 'ver' && DOCS[arg]) viewDocument(arg);
  else if (page === 'editar' && DOCS[arg]?.lists.includes(list)) viewEdit(arg, list);
  else if (page === 'precio') viewPrice();
  else if (page === 'ayuda') viewHelp();
  else viewHome();
  window.scrollTo(0, 0);
}

/* ---------- Pantalla principal ---------- */

function plural(n, one) {
  return `${n} ${one}${n === 1 ? '' : 's'}`;
}

function viewHome() {
  const menu = DOCS.menu.lists;
  const menuText = menu.some((l) => active(l).length)
    ? menu.map((l) => plural(active(l).length, LISTS[l].one)).join(', ')
    : 'Sin platos todavía';
  const sweets = DOCS.carta.lists;
  const entry = (doc, text) => h('button', { type: 'button', className: 'home-btn', onclick: () => go(`#/ver/${doc}`) },
    h('span', {}, h('strong', {}, DOCS[doc].title), h('span', {}, text)), icon('next'));

  app.replaceChildren(
    h('header', { className: 'home-logo' }, h('img', { src: 'img/logo.png', alt: 'El Portillo, bar-restaurante' })),
    h('main', { className: 'home-actions' },
      entry('menu', menuText),
      entry('carta', sweets.some((l) => active(l).length)
        ? sweets.map((l) => plural(active(l).length, LISTS[l].one)).join(', ')
        : 'Sin postres todavía'),
      h('button', { type: 'button', className: 'home-btn light', onclick: () => go('#/ayuda') },
        h('span', {}, h('strong', {}, 'Instrucciones'), h('span', {}, 'Cómo hacerlo todo, paso a paso')), icon('next'))),
  );
}

/* ---------- Vista del menú / carta ---------- */

const current = { url: null, sheetUrl: null, sheet: null };

function viewDocument(doc) {
  const { title, lists } = DOCS[doc];
  const hasDishes = lists.some((l) => active(l).length);
  const area = h('main', { className: 'preview' });
  current.sheet = null;

  app.replaceChildren(
    h('header', { className: 'bar' },
      iconBtn('menu', 'Opciones', () => openOptions(doc, hasDishes)),
      h('h1', {}, title),
      iconBtn('home', 'Inicio', () => back('#/'))),
    area,
  );

  if (!hasDishes) {
    const saved = lists.some((l) => state.lists[l].length);
    area.append(h('div', { className: 'empty' },
      h('h2', {}, saved ? 'No hay nada marcado' : `Añade ${doc === 'menu' ? 'los primeros platos' : 'los primeros postres'}`),
      h('p', {}, saved
        ? 'Marca lo que quieras servir y aquí verás el resultado.'
        : 'Se guardan en la app, así que otro día solo tendrás que marcarlos.'),
      h('button', { type: 'button', className: 'btn main', onclick: () => go(`#/editar/${doc}/${lists[0]}`) },
        doc === 'menu' ? 'Editar primeros' : 'Editar postres')));
    return;
  }

  const id = renderId;
  renderDocument(doc).then(({ page, sheet: a4 }) => {
    if (id !== renderId) return;
    if (current.url) URL.revokeObjectURL(current.url);
    if (current.sheetUrl) URL.revokeObjectURL(current.sheetUrl);
    current.sheet = a4;
    current.url = URL.createObjectURL(page);
    current.sheetUrl = URL.createObjectURL(a4);
    printImg.src = current.sheetUrl;
    const dishes = lists.flatMap((l) => active(l).map((d) => d.name)).join(', ');
    area.replaceChildren(h('img', { src: current.url, alt: `${title}: ${dishes}` }));
  }).catch(() => {
    if (id !== renderId) return;
    area.replaceChildren(h('div', { className: 'empty' },
      h('h2', {}, 'No se ha podido crear la imagen'),
      h('p', {}, 'Tus platos siguen guardados.'),
      h('button', { type: 'button', className: 'btn main', onclick: render }, 'Volver a intentarlo')));
  });
}

/* ---------- Paneles ---------- */

function openSheet(...content) {
  sheet.replaceChildren(...content);
  if (!sheet.open) sheet.showModal();
}
sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); });

const sheetItem = (name, text, onclick, disabled) =>
  h('button', { type: 'button', className: 'sheet-item', onclick, disabled }, icon(name), text);

function openOptions(doc, hasDishes) {
  const items = DOCS[doc].lists.map((l) =>
    sheetItem('edit', `Editar ${LISTS[l].title.toLowerCase()}`, () => go(`#/editar/${doc}/${l}`)));
  if (doc === 'menu') items.push(sheetItem('euro', 'Editar precio', () => go('#/precio')));
  openSheet(
    h('h2', {}, DOCS[doc].title),
    ...items,
    sheetItem('down', 'Descargar e imprimir PDF', () => openPdf(doc), !hasDishes),
  );
}

async function openPdf(doc) {
  if (!current.sheet) {
    sheet.close();
    toast('La imagen aún se está preparando. Prueba en un segundo.');
    return;
  }
  // El PDF se prepara antes de mostrar los botones: iOS exige que
  // compartir ocurra justo en el toque.
  const pdf = await toPdf(current.sheet);
  const name = doc === 'menu' ? `menu-del-dia-${isoDay()}.pdf` : `carta-de-postres-${isoDay()}.pdf`;
  const file = new File([pdf], name, { type: 'application/pdf' });
  const canShare = navigator.canShare?.({ files: [file] });

  const download = () => {
    const url = URL.createObjectURL(file);
    const a = h('a', { href: url, download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    sheet.close();
  };
  const share = async () => {
    try {
      await navigator.share({ files: [file], title: DOCS[doc].title });
      sheet.close();
    } catch (e) {
      if (e.name !== 'AbortError') toast('No se ha podido compartir. Prueba a descargarlo.');
    }
  };

  openSheet(
    h('h2', {}, 'Descargar e imprimir'),
    h('p', { className: 'hint' }, 'Un folio A4 apaisado con dos copias A5, para cortar por la mitad.'),
    h('div', { className: 'stack' },
      h('button', { type: 'button', className: 'btn main', onclick: download }, icon('down'), 'Descargar PDF'),
      h('button', { type: 'button', className: 'btn', onclick: () => { sheet.close(); window.print(); } }, icon('print'), 'Imprimir'),
      canShare && h('button', { type: 'button', className: 'btn', onclick: share }, icon('share'), 'Compartir PDF')),
  );
}

/* ---------- Edición de platos ---------- */

const editBar = (parent) => h('header', { className: 'bar' },
  iconBtn('back', 'Volver', () => back(parent)),
  h('div', { className: 'bar-logo' }, h('img', { src: 'img/logo.png', alt: 'El Portillo' })),
  h('span', { className: 'icon-btn' }));

const field = (label, props) => h('label', { className: 'field' }, label, h('input', { autocomplete: 'off', ...props }));

const clean = (form, name) => (form.elements[name]?.value ?? '').trim().replace(/\s+/g, ' ');

function viewEdit(doc, list) {
  const { title, one, fem, example } = LISTS[list];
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

  // Tras "Deshacer" se puede estar ya en otra pantalla.
  const refresh = () => (items.isConnected ? draw() : render());

  function remove(dish) {
    const all = state.lists[list];
    const at = all.indexOf(dish);
    if (at < 0) return;
    all.splice(at, 1);
    persist();
    draw();
    toast(`${dish.name}: eliminado`, () => { all.splice(at, 0, dish); persist(); refresh(); });
  }

  function draw() {
    const all = state.lists[list];
    const update = () => {
      const n = active(list).length;
      hint.textContent = all.length
        ? `${n} de ${all.length} en ${shared ? 'el menú y en la carta' : 'el menú'}`
        : `Todavía no hay ${title.toLowerCase()}.`;
      clear.hidden = n === 0;
    };
    items.replaceChildren(...all.map((dish) => h('li', {},
      h('label', {},
        h('input', {
          type: 'checkbox',
          checked: dish.on,
          onchange: (e) => { dish.on = e.target.checked; persist(); update(); },
        }),
        h('span', { className: 'name' }, dish.name)),
      iconBtn('edit', `Cambiar ${dish.name}`, () => editDish(dish)),
      iconBtn('trash', `Eliminar ${dish.name}`, () => remove(dish)))));
    update();
  }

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
        persist();
        sheet.close();
        draw();
      },
    },
    field('Nombre', { name: 'name', required: true, maxLength: 120, value: dish.name, oninput: (e) => e.target.setCustomValidity('') }),
    h('div', { className: 'row' },
      h('button', { type: 'button', className: 'btn', onclick: () => sheet.close() }, 'Cancelar'),
      h('button', { className: 'btn main' }, 'Guardar')));
    openSheet(h('h2', {}, `Cambiar ${one}`), form);
  }

  // "Añadir plato nuevo": el formulario queda abierto para añadir varios seguidos.
  const addRow = h('button', {
    type: 'button',
    className: 'add-row',
    onclick: () => { addRow.hidden = true; addForm.hidden = false; addForm.elements.name.focus(); },
  }, icon('add'), `Añadir ${one} ${fem ? 'nueva' : 'nuevo'}`);
  const addForm = h('form', {
    className: 'add-form',
    onsubmit: (e) => {
      e.preventDefault();
      const name = clean(addForm, 'name');
      if (!name) return;
      const existing = state.lists[list].find((d) => sameName(d.name, name));
      if (existing) {
        existing.on = true;
        toast(`${existing.name} ya estaba en la lista y ahora está en uso`);
      } else {
        state.lists[list].push({ name, on: true });
      }
      persist();
      draw();
      addForm.reset();
      addForm.elements.name.focus();
      addForm.scrollIntoView({ block: 'nearest' });
    },
  },
  field(`Nombre ${fem ? 'de la' : 'del'} ${one}`, { name: 'name', placeholder: example, required: true, maxLength: 120, enterKeyHint: 'done' }),
  h('div', { className: 'row' },
    h('button', { type: 'button', className: 'btn', onclick: () => { addForm.hidden = true; addRow.hidden = false; } }, 'Cerrar'),
    h('button', { className: 'btn main' }, 'Añadir')));
  addForm.hidden = true;

  const tabs = h('nav', { className: 'tabs', 'aria-label': 'Apartados' },
    DOCS[doc].lists.map((l) => h('button', {
      type: 'button',
      'aria-current': l === list ? 'page' : null,
      onclick: () => swap(`#/editar/${doc}/${l}`),
    }, LISTS[l].title)));

  app.replaceChildren(editBar(parent), h('main', { className: 'edit' },
    tabs,
    h('div', { className: 'edit-head' }, h('h1', {}, `Editar ${title.toLowerCase()}`), clear),
    hint, items, addRow, addForm));
  draw();
}

/* ---------- Precio ---------- */

function viewPrice() {
  const { settings } = state;
  const form = h('form', {
    onsubmit: (e) => {
      e.preventDefault();
      const price = clean(form, 'price');
      if (!price) return;
      settings.price = price;
      settings.note = clean(form, 'note');
      persist();
      back('#/ver/menu');
    },
  },
  field('Precio en euros', { name: 'price', inputMode: 'decimal', required: true, maxLength: 12, value: settings.price }),
  field('Texto bajo el precio (opcional)', { name: 'note', maxLength: 60, value: settings.note }),
  h('button', { className: 'btn main' }, 'Guardar'));

  app.replaceChildren(editBar('#/ver/menu'), h('main', { className: 'edit' },
    h('div', { className: 'edit-head' }, h('h1', {}, 'Editar precio')), form));
}

/* ---------- Instrucciones ---------- */

const HELP = [
  ['Preparar el menú de hoy', [
    'En la pantalla principal, entra en «Menú del día».',
    'Pulsa el botón de las tres rayas, arriba a la izquierda, y elige «Editar primeros».',
    'Marca los platos que sirves hoy y desmarca los demás. «Desmarcar todo» te deja empezar de cero.',
    'Pasa a «Segundos», «Postres» y «Tartas» con las pestañas de arriba y haz lo mismo.',
    'Pulsa la flecha de arriba a la izquierda para ver cómo ha quedado.',
  ], 'Todo se guarda solo. Lo que desmarcas no se borra: queda en la lista para otro día.'],
  ['Añadir un plato nuevo', [
    'Entra en el apartado del plato, por ejemplo «Editar segundos».',
    'Baja hasta el final de la lista y pulsa «Añadir segundo nuevo».',
    'Escribe el nombre y pulsa «Añadir». Puedes añadir varios seguidos.',
    'Pulsa «Cerrar» cuando termines.',
  ], 'El plato nuevo queda marcado y sale ya en el menú.'],
  ['Cambiar el nombre de un plato', [
    'Pulsa el lápiz que hay junto al plato.',
    'Corrige el nombre y pulsa «Guardar».',
  ]],
  ['Eliminar un plato', [
    'Pulsa la papelera que hay junto al plato.',
    'Si te equivocas, pulsa «Deshacer» en el aviso de abajo. Desaparece a los pocos segundos.',
  ], 'Si solo quieres quitarlo hoy, desmárcalo en vez de eliminarlo.'],
  ['Cambiar el precio', [
    'En «Menú del día», pulsa las tres rayas y elige «Editar precio».',
    'Escribe el precio, por ejemplo 13 o 13,50.',
    'Si quieres, cambia también el texto que sale debajo.',
    'Pulsa «Guardar».',
  ], 'Aquí sí hay que pulsar «Guardar»: si vuelves atrás sin hacerlo, el precio no cambia.'],
  ['Preparar la carta de postres', [
    'En la pantalla principal, entra en «Carta de postres».',
    'Pulsa las tres rayas y elige «Editar postres» o «Editar tartas».',
    'Marca lo que tengas y vuelve con la flecha.',
  ], 'Los postres y las tartas son los mismos en la carta y en el menú del día: si cambias uno, cambia en los dos. Escribe las tartas con el nombre completo, como «Tarta de queso»; en el menú saldrá solo «Queso».'],
  ['Descargar o imprimir', [
    'Entra en el menú o en la carta, pulsa las tres rayas y elige «Descargar e imprimir PDF».',
    'Pulsa «Descargar PDF» para guardarlo o «Imprimir» para sacarlo por la impresora. En el móvil también puede salir «Compartir PDF», para enviarlo.',
    'Imprime en A4, en horizontal y al 100 %.',
    'Corta el folio por la línea de puntos: salen dos copias iguales en A5.',
  ], 'Si «Imprimir» no funciona en un iPhone, pulsa «Compartir PDF» y elige «Imprimir».'],
  ['Dónde se guardan los datos', [],
    'Los platos y el precio se guardan solo en este móvil. No se comparten con otros teléfonos y se pierden si desinstalas la app o borras los datos del navegador. Una vez instalada, la app funciona también sin internet.'],
];

function viewHelp() {
  app.replaceChildren(editBar('#/'), h('main', { className: 'edit help' },
    h('div', { className: 'edit-head' }, h('h1', {}, 'Instrucciones')),
    h('p', { className: 'hint' }, 'Pulsa lo que quieras hacer para ver los pasos.'),
    HELP.map(([title, steps, note]) => h('details', {},
      h('summary', {}, h('span', {}, title), icon('next')),
      steps.length > 0 && h('ol', {}, steps.map((s) => h('li', {}, s))),
      note && h('p', {}, note)))));
}

/* ---------- Arranque ---------- */

window.addEventListener('popstate', render);
render();

navigator.storage?.persist?.().catch(() => {});
navigator.serviceWorker?.register('sw.js').catch(() => {});