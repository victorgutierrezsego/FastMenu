// Datos de la app. Cada móvil guarda su copia; cloud.js la mantiene al día con la nube.
const KEY = 'fastmenu.v2';
const OLD_KEY = 'fastmenu.v1';

export const LISTS = {
  primeros: { title: 'Primeros', one: 'primero' },
  segundos: { title: 'Segundos', one: 'segundo' },
  postres: { title: 'Postres', one: 'postre' },
  tartas: { title: 'Tartas', one: 'tarta', fem: true, example: 'Tarta de queso' },
  fuera: { title: 'Fuera de carta', short: 'Platos', one: 'plato', priced: true },
  raciones: { title: 'Raciones', one: 'ración', fem: true, example: 'Calamares a la romana', priced: true, half: true },
  // `copy` es su nombre en la papelera, para no confundirlos con los del día
  primerosEspecial: { title: 'Primeros', one: 'primero', copy: 'Primeros del menú personalizado' },
  segundosEspecial: { title: 'Segundos', one: 'segundo', copy: 'Segundos del menú personalizado' },
};

// Los postres y las tartas son los mismos en el menú y en la carta. El menú
// personalizado tiene sus propios platos, para que no se mezclen con los del día.
export const DOCS = {
  menu: { title: 'Menú del día', lists: ['primeros', 'segundos', 'postres', 'tartas'] },
  especial: { title: 'Menú personalizado', lists: ['primerosEspecial', 'segundosEspecial'] },
  carta: { title: 'Carta de postres', lists: ['postres', 'tartas'] },
  fuera: { title: 'Fuera de carta', lists: ['fuera', 'raciones'] },
};

const read = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
};

export const freshSettings = () => ({
  price: '13',
  note: 'Pan y una bebida incluidos en el precio',
  especial: { title: 'Menú especial', price: '', note: '' },
  designs: {},
  colors: {},
});

function load() {
  const base = {
    lists: Object.fromEntries(Object.keys(LISTS).map((k) => [k, []])),
    settings: freshSettings(),
  };
  const saved = read(KEY);
  if (saved) {
    for (const k of Object.keys(LISTS)) {
      if (Array.isArray(saved.lists?.[k])) base.lists[k] = saved.lists[k];
    }
    Object.assign(base.settings, saved.settings);
    return base;
  }

  // Datos de la primera versión de la app
  const old = read(OLD_KEY);
  if (old?.lists && Object.values(old.lists).some((l) => l.length)) {
    const sweets = [];
    for (const d of [...(old.lists.postres ?? []), ...(old.lists.carta ?? [])]) {
      const same = sweets.find((x) => sameName(x.name, d.name));
      if (same) same.on ||= d.on;
      else sweets.push({ name: d.name, on: d.on });
    }
    const isCake = (d) => /^tarta de /i.test(d.name);
    base.lists.primeros = old.lists.primeros ?? [];
    base.lists.segundos = old.lists.segundos ?? [];
    base.lists.postres = sweets.filter((d) => !isCake(d));
    base.lists.tartas = sweets.filter(isCake);
    if (old.settings?.price) base.settings.price = old.settings.price;
    if (old.settings?.note) base.settings.note = old.settings.note;
  }
  return base;
}

export const state = load();

/** Guarda y devuelve false si el dispositivo no lo permite. */
export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/** El precio y el texto de un menú; en el personalizado, también su título. */
export const textsOf = (doc) => (doc === 'especial' ? state.settings.especial : state.settings);

export const active = (list) => state.lists[list].filter((d) => d.on);

export function sameName(a, b) {
  return a.localeCompare(b, 'es', { sensitivity: 'accent' }) === 0;
}

export function isoDay(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** "12.5" -> "12,50"; lo que no sea un número se deja tal cual. */
export function priceNumber(raw = '') {
  const text = raw.replace('€', '').trim();
  if (!/^\d+([.,]\d{1,2})?$/.test(text)) return text;
  const n = Number(text.replace(',', '.'));
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace('.', ',');
}
