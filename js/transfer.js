// Copia de los platos como texto normal, para enviarla por WhatsApp, correo, etc.
// Se lee a simple vista y también se puede escribir a mano:
//
//   PRIMEROS
//   ✓ Plato en uso
//   ○ Plato guardado, sin marcar
import { LISTS, state, sameName } from './store.js?v=4';

const ON = '✓';
const OFF = '○';

export function toText() {
  const { price, note } = state.settings;
  const lines = ['Platos de Fast Menú', `Precio: ${price}`, `Texto: ${note}`];
  for (const [key, { title }] of Object.entries(LISTS)) {
    if (!state.lists[key].length) continue;
    lines.push('', title.toUpperCase());
    for (const d of state.lists[key]) lines.push(`${d.on ? ON : OFF} ${d.name}`);
  }
  return lines.join('\n');
}

/** Lee el texto recibido. `count` es 0 si no contiene platos. */
export function fromText(text) {
  const out = { lists: {}, settings: {}, count: 0 };
  for (const key of Object.keys(LISTS)) out.lists[key] = [];
  let list = null;

  for (const raw of text.split(/\r?\n/)) {
    // Los mensajes pueden traer marcas invisibles de dirección o de emoji
    const line = raw.replace(/[\u200b-\u200f\u2066-\u2069\ufe0f]/g, '').replace(/\s+/g, ' ').trim();
    const head = line.match(/^[*_\s]*(primeros|segundos|postres|tartas)[*_:\s]*$/i);
    if (head) {
      list = out.lists[head[1].toLowerCase()];
    } else if (!list) {
      const setting = line.match(/^(precio|texto):\s*(.*)$/i);
      if (setting?.[1].toLowerCase() === 'precio' && setting[2]) out.settings.price = setting[2].slice(0, 12);
      else if (setting?.[1].toLowerCase() === 'texto') out.settings.note = setting[2].slice(0, 60);
    } else {
      const name = line.replace(/^[✓✔✅○•·\-–+*\s]+/u, '').slice(0, 120).trim();
      if (name && list.length < 300 && !list.some((d) => sameName(d.name, name))) {
        list.push({ name, on: !line.startsWith(OFF) });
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
