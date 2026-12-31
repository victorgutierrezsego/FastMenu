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
import { LISTS, state, sameName, priceNumber } from './store.js?v=11';

const ON = '✓';
const OFF = '○';

// En las raciones van la entera y la media; «-» es que falta una
function costText(d, half) {
  if (!half) return d.price ? ` — ${priceNumber(d.price)}` : '';
  return d.price || d.half ? ` — ${priceNumber(d.price) || '-'} / ${priceNumber(d.half) || '-'}` : '';
}

export function toText() {
  const { price, note } = state.settings;
  const lines = ['Platos de Fast Menú', `Precio: ${price}`, `Texto: ${note}`];
  for (const [key, { title, half }] of Object.entries(LISTS)) {
    if (!state.lists[key].length) continue;
    lines.push('', title.toUpperCase());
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
    const head = line.match(/^[*_\s]*(primeros|segundos|postres|tartas|fuera de carta|raciones)[*_:\s]*$/i);
    if (head) {
      key = head[1].toLowerCase().replace(' de carta', '');
      list = out.lists[key];
    } else if (!list) {
      const setting = line.match(/^(precio|texto):\s*(.*)$/i);
      if (setting?.[1].toLowerCase() === 'precio' && setting[2]) out.settings.price = setting[2].slice(0, 12);
      else if (setting?.[1].toLowerCase() === 'texto') out.settings.note = setting[2].slice(0, 60);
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
}
