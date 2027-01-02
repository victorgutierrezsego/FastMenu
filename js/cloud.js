// La cuenta de quien usa la app y los platos compartidos.
//
// Cada móvil guarda su copia, así que todo funciona sin conexión. `known` es lo
// último que se sabe de la nube: lo que sea distinto en `state` son cambios de este
// móvil por enviar. Al recibir, se respeta lo que aún no se ha enviado.
import { LISTS, state, save, sameName, freshSettings } from './store.js?v=17';

// En el ordenador de pruebas se usa una nube local
const testing = ['localhost', '127.0.0.1'].includes(location.hostname);
const SERVER = testing ? `http://127.0.0.1:${localStorage.getItem('fastmenu.puerto') ?? 8787}` : 'https://fastmenu.ast-enu-nube.workers.dev/';

const SESSION = 'fastmenu.session';
const KNOWN = 'fastmenu.cloud';
const BACKUP = 'fastmenu.antes'; // los platos que había en el móvil antes de tener cuenta
const FIELDS = ['name', 'on', 'price', 'half', 'pos'];
const NESTED = { especial: ['title', 'price', 'note'], designs: ['menu', 'especial', 'carta', 'fuera'], colors: ['menu', 'especial', 'carta', 'fuera'] };
const SETTINGS = ['price', 'note', ...Object.entries(NESTED).flatMap(([group, keys]) => keys.map((k) => `${group}.${k}`))];

const read = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
};
const write = (key, value) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch { /* sin sitio: se volverá a pedir a la nube */ }
};

let session = read(SESSION); // {token, user}
let known = read(KNOWN); // {user, rev, dishes, settings, times}
const listeners = { change() {}, status() {}, out() {} };

export const me = () => session?.user ?? null;
export const isAdmin = () => session?.user.role === 'admin';
export const on = (handlers) => Object.assign(listeners, handlers);

/* ---------- Hablar con la nube ---------- */

export class CloudError extends Error {}

async function ask(action, data = {}, token = session?.token) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 15000);
  let response;
  let reply;
  try {
    // Como texto y sin cabeceras propias, el navegador no tiene que preguntar antes
    response = await fetch(SERVER, { method: 'POST', body: JSON.stringify({ do: action, token, ...data }), signal: stop.signal, cache: 'no-store' });
    reply = await response.json();
  } catch {
    throw new CloudError('offline');
  } finally {
    clearTimeout(timer);
  }
  if (response.ok) return reply;
  const code = reply?.error ?? 'server';
  if (token && token === session?.token && ['session', 'blocked'].includes(code)) leave(code);
  throw new CloudError(code);
}

/** Peticiones del administrador: cuentas, historial y papelera. */
export const call = (action, data) => ask(action, data);

/** La contraseña no sale del móvil: se envía una clave calculada a partir de ella. */
async function keyOf(login, password) {
  const bytes = (text) => new TextEncoder().encode(text);
  const base = await crypto.subtle.importKey('raw', bytes(password.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
  const salt = bytes(`fastmenu:${login.trim().toLowerCase()}`);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 300000 }, base, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const addUser = async (login, name, password) => call('addUser', { login, name, key: await keyOf(login, password) });
export const setPassword = async (user, password) => call('setPassword', { id: user.id, key: await keyOf(user.login, password) });
export async function changePassword(old, fresh) {
  const { login } = session.user;
  return call('password', { old: await keyOf(login, old), key: await keyOf(login, fresh) });
}

/* ---------- Cambios de este móvil ---------- */

const plain = (d) => ({ name: d.name, on: !!d.on, price: d.price ?? '', half: d.half ?? '', pos: d.pos });
const getSetting = (settings, key) => {
  const [group, name] = key.split('.');
  return (name ? settings[group]?.[name] : settings[group]) ?? '';
};
const setSetting = (settings, key, value) => {
  const [group, name] = key.split('.');
  if (!name) settings[group] = value;
  else if (value) (settings[group] ??= {})[name] = value;
  else if (group === 'especial') settings.especial[name] = '';
  else delete settings[group]?.[name];
};

/** El orden va en un número por plato: mover uno solo cambia el suyo. */
function number(list) {
  for (let i = 0; i < list.length; i += 1) {
    const before = list[i - 1]?.pos ?? 0;
    const { pos } = list[i];
    const next = list.slice(i + 1).find((d) => Number.isFinite(d.pos) && d.pos > before)?.pos;
    const follows = list[i + 1]?.pos;
    const jumped = Number.isFinite(follows) && follows > before && pos > follows;
    if (Number.isFinite(pos) && pos > before && !jumped) continue;
    list[i].pos = next === undefined ? before + 1 : (before + next) / 2;
    if (list[i].pos <= before || (next !== undefined && next - before < 1e-7)) {
      list.forEach((d, k) => { d.pos = k + 1; });
      return;
    }
  }
}

/** Compara con la nube y anota cuándo ha cambiado cada cosa. */
function pending() {
  const at = Date.now();
  const times = {};
  const stamp = (key, value) => {
    const old = known.times[key];
    times[key] = old && old[0] === value ? old : [value, at];
    return times[key];
  };
  const out = { dishes: [], del: [], settings: {} };
  const here = new Set();
  for (const list of Object.keys(LISTS)) {
    number(state.lists[list]);
    for (const dish of state.lists[list]) {
      dish.id ??= crypto.randomUUID();
      here.add(dish.id);
      const base = known.dishes[dish.id];
      const now = plain(dish);
      const item = { id: dish.id, ...(!base && { add: true, list }) };
      const fields = FIELDS.filter((f) => !base || base[f] !== now[f]);
      for (const f of fields) item[f] = stamp(`${dish.id}.${f}`, now[f]);
      if (fields.length) out.dishes.push(item);
    }
  }
  for (const id of Object.keys(known.dishes)) if (!here.has(id)) out.del.push(id);
  const defaults = freshSettings();
  for (const key of SETTINGS) {
    const value = getSetting(state.settings, key);
    if (value !== (known.settings[key] ?? getSetting(defaults, key))) out.settings[key] = stamp(key, value);
  }
  known.times = times;
  out.count = out.dishes.length + out.del.length + Object.keys(out.settings).length;
  return out;
}

/** Mezcla lo recibido. `sent` es cómo estaba todo al enviar: lo cambiado después se respeta. */
function receive(reply, sent) {
  let changed = false;
  const homes = new Map(Object.keys(LISTS).flatMap((l) => state.lists[l].map((d) => [d.id, [l, d]])));
  const drop = (id) => {
    delete known.dishes[id];
    const [list] = homes.get(id) ?? [];
    if (!list) return;
    // Si se ha vuelto a poner mientras se enviaba («Deshacer»), se queda
    if (!sent.dishes.has(id)) return;
    // En la misma lista, que las pantallas abiertas la están usando
    state.lists[list].splice(state.lists[list].findIndex((d) => d.id === id), 1);
    changed = true;
  };
  if (reply.full) {
    const all = new Set(reply.dishes.map((d) => d.id));
    Object.keys(known.dishes).filter((id) => !all.has(id)).forEach(drop);
  }
  for (const row of reply.dishes) {
    if (row.gone) { drop(row.id); continue; }
    if (!LISTS[row.list]) continue;
    known.dishes[row.id] = plain(row);
    const [, dish] = homes.get(row.id) ?? [];
    const before = sent.dishes.get(row.id);
    if (!dish) {
      // Si se ha borrado aquí mientras se enviaba, sigue borrado
      if (before) continue;
      state.lists[row.list].push({ id: row.id, ...plain(row) });
      changed = true;
      continue;
    }
    for (const f of FIELDS) {
      const mine = plain(dish)[f];
      if (mine === row[f] || (before && mine !== before[f])) continue;
      dish[f] = row[f];
      changed = true;
    }
  }
  for (const [key, value] of Object.entries(reply.settings)) {
    if (!SETTINGS.includes(key)) continue;
    known.settings[key] = value;
    const mine = getSetting(state.settings, key);
    if (mine === value || mine !== sent.settings[key]) continue;
    setSetting(state.settings, key, value);
    changed = true;
  }
  for (const list of Object.keys(LISTS)) state.lists[list].sort((a, b) => a.pos - b.pos || (a.id < b.id ? -1 : 1));
  known.rev = reply.rev;
  return changed;
}

const snapshot = () => ({
  dishes: new Map(Object.keys(LISTS).flatMap((l) => state.lists[l].map((d) => [d.id, plain(d)]))),
  settings: Object.fromEntries(SETTINGS.map((k) => [k, getSetting(state.settings, k)])),
});

/* ---------- Mantenerse al día ---------- */

let status = { waiting: 0, offline: false };
export const cloudStatus = () => status;
function tell(next) {
  const fresh = { ...status, ...next };
  if (fresh.waiting === status.waiting && fresh.offline === status.offline) return;
  status = fresh;
  listeners.status(status);
}

let running = null;
let again = false;
let held = false;
let timer;

/** Mientras se arrastra un plato no se toca la lista. */
export const hold = (value) => { held = value; if (!value) soon(50); };

export function sync() {
  if (!session || !known || held) return Promise.resolve();
  if (running) { again = true; return running; }
  running = (async () => {
    const changes = pending();
    write(KNOWN, known);
    const sent = snapshot();
    const { count, ...body } = changes;
    const { token } = session;
    try {
      const reply = await ask('sync', { since: known.rev, now: Date.now(), ...body });
      // Mientras tanto se ha podido salir de la cuenta o empezar a arrastrar un plato
      if (session?.token !== token) return;
      if (held) { again = true; return; }
      const changed = receive(reply, sent);
      const left = pending().count;
      save();
      write(KNOWN, known);
      if (JSON.stringify(session.user) !== JSON.stringify(reply.user)) {
        session.user = reply.user;
        write(SESSION, session);
      }
      tell({ waiting: left, offline: false });
      if (changed) listeners.change();
    } catch (e) {
      if (!(e instanceof CloudError)) throw e;
      if (session) tell({ waiting: count, offline: e.message });
    }
  })().finally(() => {
    running = null;
    if (again && !status.offline) { again = false; soon(300); } else again = false;
  });
  return running;
}

function soon(ms) {
  clearTimeout(timer);
  timer = setTimeout(sync, ms);
}

/** Tras cada cambio en este móvil. */
export function changed() {
  if (!session || !known) return;
  tell({ waiting: pending().count });
  write(KNOWN, known);
  soon(500);
}

setInterval(() => { if (!document.hidden) sync(); }, 15000);
document.addEventListener('visibilitychange', () => sync());
window.addEventListener('online', () => sync());
soon(0); // lo que quedó por enviar la última vez

/* ---------- Entrar y salir ---------- */

const countOf = (lists) => Object.values(lists).reduce((n, l) => n + l.length, 0);

function forget() {
  for (const list of Object.keys(LISTS)) state.lists[list] = [];
  state.settings = freshSettings();
  known = null;
  status = { waiting: 0, offline: false };
  save();
  write(KNOWN, null);
}

/** La nube ya no acepta a esta persona: la han bloqueado, borrado o cambiado la contraseña. */
function leave(reason) {
  session = null;
  write(SESSION, null);
  clearTimeout(timer);
  // Con otra contraseña se puede volver, y no se pierde lo que quedaba por enviar
  if (reason === 'blocked') forget();
  listeners.out(reason);
}

export async function logout() {
  await ask('logout').catch(() => {});
  session = null;
  write(SESSION, null);
  clearTimeout(timer);
  forget();
}

/**
 * Empieza la sesión. Si el móvil ya tenía platos de antes de haber cuentas, no los
 * toca: devuelve `choose(mode)` para decidir qué hacer con ellos.
 */
async function begin({ token, user, recovery }) {
  if (known?.user === user.id) {
    session = { token, user };
    write(SESSION, session);
    sync();
    return { recovery };
  }
  if (known) forget();
  const mine = countOf(state.lists);
  const reply = await ask('sync', { since: 0 }, token);
  const choose = (mode) => {
    const old = structuredClone({ lists: state.lists, settings: state.settings });
    if (mine) write(BACKUP, old);
    for (const list of Object.keys(LISTS)) state.lists[list] = [];
    state.settings = freshSettings();
    known = { user: user.id, rev: 0, dishes: {}, settings: {}, times: {} };
    receive(reply, snapshot());
    if (mode === 'add') {
      const empty = !Object.keys(known.dishes).length;
      for (const list of Object.keys(LISTS)) {
        for (const { name, on: picked, price, half } of old.lists[list]) {
          if (!state.lists[list].some((d) => sameName(d.name, name))) state.lists[list].push({ name, on: picked, price, half });
        }
      }
      if (empty) state.settings = old.settings;
    }
    session = { token, user };
    save();
    write(SESSION, session);
    write(KNOWN, known);
    changed();
    return sync();
  };
  const theirs = reply.dishes.filter((d) => !d.gone).length;
  if (!mine) {
    choose('cloud');
    return { recovery };
  }
  return { recovery, mine, theirs, choose };
}

export const ready = async () => (await ask('status', {}, null)).ready;
export const login = async (name, password) => begin(await ask('login', { login: name, key: await keyOf(name, password) }, null));
export const setup = async (name, user, password) => begin(await ask('setup', { name, login: user, key: await keyOf(user, password) }, null));
export const recover = async (user, code, password) => begin(await ask('recover', { login: user, code, key: await keyOf(user, password) }, null));
