// Copia de los platos como texto normal, para enviarla por WhatsApp, correo, etc.
// Se lee a simple vista y también se puede escribir a mano:
//
//   PRIMEROS
//   ✓ Plato en uso
//   ○ Plato guardado, sin marcar
//   FUERA DE CARTA
//   ✓ Plato con precio — 14,50
//   RACIONES
//   ✓ Ración entera y media — 12 / 7
//   PRIMEROS DEL MENÚ PERSONALIZADO
//   ✓ Plato del menú personalizado
import { LISTS, DOCS, state, sameName, priceNumber } from './store.js?v=13';

const ON = '✓';
const OFF = '○';

const headOf = ({ title, copy }) => copy ?? title;
const HEADS = Object.fromEntries(Object.entries(LISTS).map(([key, l]) => [headOf(l).toLowerCase(), key]));
const hasSpecial = (lists) => DOCS.especial.lists.some((l) => lists[l].length);

// Los textos del menú personalizado: su nombre en el mensaje y el largo máximo
const SPECIAL = { title: ['Título personalizado', 40], price: ['Precio personalizado', 12], note: ['Texto personalizado', 90] };

// En las raciones van la entera y la media; «-» es que falta una
function costText(d, half) {
  if (!half) return d.price ? ` — ${priceNumber(d.price)}` : '';
  return d.price || d.half ? ` — ${priceNumber(d.price) || '-'} / ${priceNumber(d.half) || '-'}` : '';
}

export function toText() {
  const { price, note } = state.settings;
  const lines = ['Platos de Fast Menú', `Precio: ${price}`, `Texto: ${note}`];
  if (hasSpecial(state.lists)) {
    for (const [key, [name]] of Object.entries(SPECIAL)) lines.push(`${name}: ${state.settings.especial[key]}`);
  }
  for (const [key, list] of Object.entries(LISTS)) {
    const { half } = list;
    if (!state.lists[key].length) continue;
    lines.push('', headOf(list).toUpperCase());
    for (const d of state.lists[key]) lines.push(`${d.on ? ON : OFF} ${d.name}${costText(d, half)}`);
  }
  return lines.join('\n');
}

/** Lee el texto recibido. `count` es 0 si no contiene platos. */
export function fromText(text) {
  const out = { lists: {}, settings: {}, count: 0 };
  for (const key of Object.keys(LISTS)) out.lists[key] = [];
  let list = null;
  let key;

  for (const raw of text.split(/\r?\n/)) {
    // Los mensajes pueden traer marcas invisibles de dirección o de emoji
    const line = raw.replace(/[\u200b-\u200f\u2066-\u2069\ufe0f]/g, '').replace(/\s+/g, ' ').trim();
    const head = HEADS[line.replace(/^[*_\s]+|[*_:\s]+$/g, '').toLowerCase()];
    if (head) {
      key = head;
      list = out.lists[key];
    } else if (!list) {
      const setting = line.match(/^(precio|texto):\s*(.*)$/i);
      if (setting?.[1].toLowerCase() === 'precio' && setting[2]) out.settings.price = setting[2].slice(0, 12);
      else if (setting?.[1].toLowerCase() === 'texto') out.settings.note = setting[2].slice(0, 60);
      for (const [name, [text, max]] of Object.entries(SPECIAL)) {
        if (!line.toLowerCase().startsWith(`${text.toLowerCase()}:`)) continue;
        const value = line.slice(text.length + 1).trim().slice(0, max);
        out.special ??= { ...state.settings.especial };
        if (value || name !== 'title') out.special[name] = value;
      }
    } else {
      let name = line.replace(/^[✓✔✅○•·\-–+*\s]+/u, '');
      const cost = LISTS[key].priced && (
        (LISTS[key].half && name.match(/^(.+?)\s*[—–-]\s*([\d.,]{1,12}|-)\s*€?\s*\/\s*([\d.,]{1,12}|-)\s*€?$/))
        || name.match(/^(.+?)\s*[—–-]\s*([\d.,]{1,12})\s*€?$/));
      const prices = {};
      if (cost) {
        [, name] = cost;
        if (cost[2] !== '-') prices.price = cost[2];
        if (cost[3] && cost[3] !== '-') prices.half = cost[3];
      }
      name = name.slice(0, 120).trim();
      if (name && list.length < 300 && !list.some((d) => sameName(d.name, name))) {
        list.push({ name, on: !line.startsWith(OFF), ...prices });
        out.count += 1;
      }
    }
  }
  return out;
}

/** Añade solo los platos que faltan; los que ya estaban no cambian. */
export function merge(data) {
  let added = 0;
  // Si aquí no había menú personalizado, llega completo, con su título y su precio
  if (data.special && !hasSpecial(state.lists)) state.settings.especial = data.special;
  for (const key of Object.keys(LISTS)) {
    for (const d of data.lists[key]) {
      if (state.lists[key].some((x) => sameName(x.name, d.name))) continue;
      state.lists[key].push(d);
      added += 1;
    }
  }
  return added;
}

export function replaceAll(data) {
  state.lists = data.lists;
  Object.assign(state.settings, data.settings);
  if (data.special) state.settings.especial = data.special;
}
