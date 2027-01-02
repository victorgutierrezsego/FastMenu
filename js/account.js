// Pantallas de las cuentas: entrar, «Mi cuenta» y, para el administrador, el
// personal, el historial y la papelera.
import { LISTS } from './store.js?v=17';
import { PALETTES } from './document.js?v=17';
import { DESIGNS } from './designs.js?v=17';
import * as cloud from './cloud.js?v=17';

const MIN = 8; // letras de una contraseña
const ERRORS = {
  offline: 'No hay conexión. Comprueba internet y vuelve a intentarlo.',
  short: `La contraseña tiene que tener ${MIN} letras o más.`,
  wrong: 'El usuario o la contraseña no son correctos.',
  blocked: 'Esta cuenta está bloqueada. Habla con el administrador.',
  wait: 'Demasiados intentos. Espera unos 15 minutos.',
  login: 'El usuario solo puede llevar letras, números, puntos y guiones, sin espacios, y al menos 2.',
  taken: 'Ya existe uno con ese nombre.',
  ready: 'Ya hay un administrador. Entra con tu usuario.',
  nobody: 'Ya no existe. Vuelve a abrir esta pantalla.',
  full: 'Se ha alcanzado el máximo de cuentas.',
  admin: 'Solo puede hacerlo el administrador.',
};
const errorText = (e) => ERRORS[e.message] ?? 'Algo ha fallado. Vuelve a intentarlo.';

const SETTING_NAMES = {
  price: 'el precio del menú', note: 'el texto del menú',
  'especial.title': 'el título del menú personalizado', 'especial.price': 'el precio del menú personalizado', 'especial.note': 'el texto del menú personalizado',
};
const DOC_NAMES = { menu: 'menú del día', especial: 'menú personalizado', carta: 'carta de postres', fuera: 'fuera de carta' };

/** Una contraseña fácil de dictar: sin letras que se confundan. */
function easyPassword() {
  const parts = ['bcdfgmnprstv', 'aeiou'];
  const pick = (from) => from[crypto.getRandomValues(new Uint32Array(1))[0] % from.length];
  const word = () => [0, 1, 0, 1].map((i) => pick(parts[i])).join('');
  return `${word()}-${word()}-${pick('23456789')}${pick('23456789')}${pick('23456789')}`;
}

export function accountViews({ h, icon, app, sheet, toast, go, back, render, editBar, field, clean, plural, persisted }) {
  const head = (text) => h('div', { className: 'edit-head' }, h('h1', {}, text));
  const main = (parent, ...content) => app.replaceChildren(editBar(parent), h('main', { className: 'edit' }, ...content));
  const row = (name, text, small, onclick) => h('button', { type: 'button', className: 'home-row', onclick },
    h('span', { className: 'tile' }, icon(name)), h('span', { className: 'grow' }, text, small && h('small', {}, small)), icon('next'));

  const userField = (props) => field('Usuario', { name: 'login', required: true, maxLength: 30, autocapitalize: 'none', spellcheck: false, autocomplete: 'username', ...props });
  const passField = (label, name, props) => {
    const input = h('input', { name, type: 'password', required: true, maxLength: 100, autocapitalize: 'none', spellcheck: false, ...props });
    const eye = h('button', {
      type: 'button',
      className: 'link',
      onclick: () => {
        input.type = input.type === 'password' ? 'text' : 'password';
        eye.textContent = input.type === 'password' ? 'Ver' : 'Ocultar';
      },
    }, 'Ver');
    return h('label', { className: 'field' }, label, h('span', { className: 'secret' }, input, eye));
  };

  /** Un formulario que espera a la nube: avisa de los errores y no se envía dos veces. */
  function cloudForm({ fields, button, send, done }) {
    const error = h('p', { className: 'problem', role: 'alert', hidden: true });
    const submit = h('button', { className: 'btn main' }, button);
    const form = h('form', {
      onsubmit: async (e) => {
        e.preventDefault();
        if (submit.disabled) return;
        submit.disabled = true;
        submit.textContent = 'Un momento…';
        error.hidden = true;
        try {
          // El móvil no siempre lo comprueba si rellena él la contraseña
          const { password } = form.elements;
          if (password?.minLength > password?.value.length) throw new Error('short');
          const result = await send(form);
          await done(result, form);
        } catch (e2) {
          error.textContent = errorText(e2);
          error.hidden = false;
        }
        submit.disabled = false;
        submit.textContent = button;
      },
    }, fields, error, submit);
    return form;
  }

  const showCode = (code) => sheet.open(
    h('h2', {}, 'Código de recuperación'),
    h('p', { className: 'hint' }, 'Si olvidas tu contraseña, es la única forma de volver a entrar como administrador. Apúntalo en papel y guárdalo fuera del móvil.'),
    h('p', { className: 'code' }, code.toUpperCase().match(/.{1,4}/g).join(' ')),
    h('p', { className: 'hint' }, 'No se volverá a mostrar. El anterior, si lo había, ya no sirve.'),
    h('div', { className: 'stack' }, h('button', { type: 'button', className: 'btn main', onclick: () => sheet.close() }, 'Ya lo he apuntado')),
  );

  /* ---------- Entrar ---------- */

  /** Tras entrar: decide qué hacer con los platos que ya hubiera en el móvil. */
  async function entered({ recovery, mine, theirs, choose }) {
    const finish = async (mode) => {
      await choose?.(mode);
      history.replaceState({ depth: 0 }, '', '#/');
      render();
      persisted();
      if (recovery) showCode(recovery);
      else toast(`Hola, ${cloud.me().name}`);
    };
    if (!choose) { await finish(); return; }
    app.replaceChildren(h('main', { className: 'enter' },
      h('img', { src: 'img/logo.png', alt: 'El Portillo' }),
      h('section', { className: 'card pad' },
        h('h2', {}, 'Este móvil ya tiene platos'),
        h('p', { className: 'hint' }, theirs
          ? `Aquí hay ${plural(mine, 'plato')} y en la nube, ${theirs}. ¿Qué quieres hacer?`
          : `Hay ${plural(mine, 'plato')}. Si los subes, los verá todo el personal.`),
        h('div', { className: 'stack' }, theirs
          ? [
            h('button', { type: 'button', className: 'btn main', onclick: () => finish('cloud') }, 'Usar los de la nube'),
            h('button', { type: 'button', className: 'btn', onclick: () => finish('add') }, 'Añadir los que falten'),
            h('p', { className: 'hint' }, 'Si los añades, los verá todo el personal. Los que ya están en la nube no cambian.'),
          ]
          : [
            h('button', { type: 'button', className: 'btn main', onclick: () => finish('add') }, 'Subir mis platos'),
            h('button', { type: 'button', className: 'btn', onclick: () => finish('cloud') }, 'Empezar de cero'),
          ]))));
  }

  const enterScreen = (title, hint, form, ...links) => app.replaceChildren(h('main', { className: 'enter' },
    h('img', { src: 'img/logo.png', alt: 'El Portillo' }),
    h('section', { className: 'card pad' }, h('h2', {}, title), h('p', { className: 'hint' }, hint), form),
    ...links));

  const link = (text, onclick) => h('button', { type: 'button', className: 'link', onclick }, text);

  function viewEnter() {
    enterScreen('Entrar', 'Con el usuario y la contraseña que te ha dado el administrador.', cloudForm({
      fields: [userField(), passField('Contraseña', 'password', { autocomplete: 'current-password' })],
      button: 'Entrar',
      send: (f) => cloud.login(clean(f, 'login'), f.elements.password.value),
      done: entered,
    }), link('Soy el administrador y he olvidado la contraseña', viewRecover));
    const shown = app.firstChild;
    cloud.ready().then((ready) => { if (!ready && app.firstChild === shown) viewSetup(); }).catch(() => {});
  }

  function viewSetup() {
    enterScreen('Crear el administrador', 'Es la primera vez que se abre. Esta cuenta podrá crear y bloquear las del personal, y borrar platos.', cloudForm({
      fields: [
        field('Tu nombre', { name: 'name', required: true, maxLength: 40, autocomplete: 'name' }),
        userField(),
        passField(`Contraseña (${MIN} letras o más)`, 'password', { minLength: MIN, autocomplete: 'new-password' }),
      ],
      button: 'Crear',
      send: (f) => cloud.setup(clean(f, 'name'), clean(f, 'login'), f.elements.password.value),
      done: entered,
    }));
  }

  function viewRecover() {
    enterScreen('Recuperar la cuenta', 'Solo para el administrador. Si eres del personal, pídele una contraseña nueva.', cloudForm({
      fields: [
        userField(),
        field('Código de recuperación', { name: 'code', required: true, maxLength: 40, autocapitalize: 'characters', spellcheck: false }),
        passField(`Contraseña nueva (${MIN} letras o más)`, 'password', { minLength: MIN, autocomplete: 'new-password' }),
      ],
      button: 'Entrar',
      send: (f) => cloud.recover(clean(f, 'login'), clean(f, 'code'), f.elements.password.value),
      done: entered,
    }), link('Volver', viewEnter));
  }

  /* ---------- Mi cuenta ---------- */

  function statusText() {
    const { waiting, offline } = cloud.cloudStatus();
    const changes = plural(waiting, 'cambio');
    if (offline) return waiting ? `Sin conexión · ${changes} por enviar` : 'Sin conexión';
    return waiting ? `Enviando ${changes}…` : 'Todo guardado en la nube';
  }

  function viewAccount() {
    const user = cloud.me();
    const password = cloudForm({
      fields: [
        // Oculto, para que el móvil sepa de qué cuenta guarda la contraseña
        h('input', { type: 'text', autocomplete: 'username', value: user.login, hidden: true, readOnly: true }),
        passField('Contraseña actual', 'old', { autocomplete: 'current-password' }),
        passField(`Contraseña nueva (${MIN} letras o más)`, 'password', { minLength: MIN, autocomplete: 'new-password' }),
      ],
      button: 'Cambiar contraseña',
      send: (f) => cloud.changePassword(f.elements.old.value, f.elements.password.value),
      done: (r, f) => { f.reset(); toast('Contraseña cambiada. En tus otros móviles hay que volver a entrar.'); },
    });
    const leave = () => {
      const { waiting } = cloud.cloudStatus();
      sheet.open(
        h('h2', {}, 'Salir de la cuenta'),
        h('p', { className: 'hint' }, waiting
          ? `Hay ${plural(waiting, 'cambio')} sin enviar y ${waiting === 1 ? 'se perderá' : 'se perderán'}.`
          : 'Los platos siguen en la nube. Para volver a verlos aquí tendrás que entrar otra vez.'),
        h('div', { className: 'stack' },
          h('button', {
            type: 'button',
            className: 'btn main',
            onclick: async (e) => {
              e.currentTarget.disabled = true;
              await cloud.logout();
              history.replaceState({ depth: 0 }, '', '#/');
              render();
            },
          }, 'Salir'),
          h('button', { type: 'button', className: 'btn', onclick: () => sheet.close() }, 'Cancelar')),
      );
    };
    const newCode = async () => {
      try { showCode((await cloud.call('newCode')).recovery); } catch (e) { toast(errorText(e)); }
    };
    main('#/', head('Mi cuenta'),
      h('p', { className: 'hint' }, `${user.name} · usuario «${user.login}» · ${cloud.isAdmin() ? 'administrador' : 'personal'}`),
      h('section', { className: 'card pad' }, h('h2', {}, 'Contraseña'), password),
      cloud.isAdmin() && h('section', { className: 'card pad' }, h('h2', {}, 'Código de recuperación'),
        h('p', { className: 'hint' }, 'Sirve para entrar si olvidas la contraseña. Si lo has perdido, crea otro.'),
        h('button', { type: 'button', className: 'btn', onclick: newCode }, 'Crear uno nuevo')),
      h('section', { className: 'card pad' }, h('button', { type: 'button', className: 'btn', onclick: leave }, 'Salir de la cuenta')));
  }

  /* ---------- Listas que vienen de la nube ---------- */

  /** Pinta `draw(datos)` al llegar la respuesta, o el aviso con «Volver a intentarlo». */
  function loaded(action, draw) {
    const box = h('div', { className: 'card' }, h('p', { className: 'hint nothing' }, 'Cargando…'));
    const load = () => cloud.call(action).then(draw).catch((e) => {
      box.replaceChildren(h('p', { className: 'hint nothing' }, errorText(e)),
        h('button', { type: 'button', className: 'add-row', onclick: load }, 'Volver a intentarlo'));
    });
    load();
    return box;
  }
  const ago = (at) => {
    if (!at) return 'nunca';
    const days = Math.floor((new Date().setHours(24, 0, 0, 0) - at) / 864e5);
    return days < 1 ? 'hoy' : days === 1 ? 'ayer' : `hace ${days} días`;
  };

  /* ---------- Personal ---------- */

  function viewStaff() {
    const draw = ({ users }) => {
      const staff = users.filter((u) => u.role !== 'admin');
      box.replaceChildren(
        ...(staff.length ? [] : [h('p', { className: 'hint nothing' }, 'Todavía no hay cuentas del personal.')]),
        ...staff.map((u) => row(u.blocked ? 'lock' : 'person', u.name,
          u.blocked ? `«${u.login}» · bloqueada` : `«${u.login}» · última vez: ${ago(u.seen)}`, () => openUser(u, draw))),
        h('button', { type: 'button', className: 'add-row', onclick: () => openNew(draw) }, icon('add'), 'Crear una cuenta'),
      );
    };
    const box = loaded('users', draw);
    main('#/', head('Personal'),
      h('p', { className: 'hint' }, 'Pueden añadir, editar y marcar platos, y cambiar el precio, el diseño y los colores. Borrar platos solo puedes tú.'),
      box,
      h('div', { className: 'card' },
        row('clock', 'Historial', 'Quién ha cambiado qué', () => go('#/historial')),
        row('trash', 'Papelera', 'Recuperar platos borrados', () => go('#/papelera'))));
  }

  const showAccess = (login, password, title) => {
    const text = `Fast Menú\n${location.origin}${location.pathname}\nUsuario: ${login}\nContraseña: ${password}`;
    sheet.open(
      h('h2', {}, title),
      h('p', { className: 'hint' }, 'Dale estos datos solo a esa persona. La contraseña no se volverá a mostrar.'),
      h('p', { className: 'code small' }, `Usuario: ${login}`, h('br'), `Contraseña: ${password}`),
      h('div', { className: 'stack' },
        h('button', {
          type: 'button',
          className: 'btn main',
          onclick: async () => {
            try {
              if (navigator.share) await navigator.share({ text });
              else { await navigator.clipboard.writeText(text); toast('Copiado'); }
            } catch (e) { if (e.name !== 'AbortError') toast('No se ha podido enviar. Apúntalo a mano.'); }
          },
        }, icon(navigator.share ? 'share' : 'copy'), navigator.share ? 'Enviar' : 'Copiar'),
        h('button', { type: 'button', className: 'btn', onclick: () => sheet.close() }, 'Listo')),
    );
  };
  const suggested = () => field(`Contraseña (${MIN} letras o más)`, {
    name: 'password', required: true, minLength: MIN, maxLength: 100, value: easyPassword(), autocapitalize: 'none', spellcheck: false,
  });

  function openNew(draw) {
    sheet.open(h('h2', {}, 'Crear una cuenta'), cloudForm({
      fields: [
        field('Nombre', { name: 'name', required: true, maxLength: 40, placeholder: 'Ana' }),
        field('Usuario, sin espacios', { name: 'login', required: true, maxLength: 30, placeholder: 'ana', autocapitalize: 'none', spellcheck: false }),
        suggested(),
      ],
      button: 'Crear',
      send: (f) => cloud.addUser(clean(f, 'login'), clean(f, 'name'), f.elements.password.value),
      done: (r, f) => { draw(r); showAccess(clean(f, 'login').toLowerCase(), f.elements.password.value, 'Cuenta creada'); },
    }));
  }

  function openUser(user, draw) {
    const act = (action, data, text) => async (e) => {
      e.currentTarget.disabled = true;
      try {
        draw(await cloud.call(action, { id: user.id, ...data }));
        sheet.close();
        toast(text);
      } catch (e2) { sheet.close(); toast(errorText(e2)); }
    };
    const item = (name, text, onclick) => h('button', { type: 'button', className: 'sheet-item', onclick }, icon(name), text);
    const ask = (title, text, button, onclick) => sheet.open(h('h2', {}, title), h('p', { className: 'hint' }, text),
      h('div', { className: 'stack' },
        h('button', { type: 'button', className: 'btn main danger', onclick }, button),
        h('button', { type: 'button', className: 'btn', onclick: () => sheet.close() }, 'Cancelar')));
    sheet.open(
      h('h2', {}, user.name),
      h('p', { className: 'hint' }, `Usuario «${user.login}» · ${user.phones === 1 ? '1 móvil dentro' : `${user.phones} móviles dentro`}`),
      item('edit', 'Poner otra contraseña', () => sheet.open(h('h2', {}, `Contraseña de ${user.name}`),
        h('p', { className: 'hint' }, 'Saldrá de la cuenta en todos sus móviles y tendrá que entrar con la nueva.'),
        cloudForm({
          fields: [suggested()],
          button: 'Guardar',
          send: (f) => cloud.setPassword(user, f.elements.password.value),
          done: (r, f) => { draw(r); showAccess(user.login, f.elements.password.value, 'Contraseña cambiada'); },
        }))),
      user.blocked
        ? item('lock', 'Desbloquear', act('block', { blocked: false }, `${user.name} ya puede volver a entrar`))
        : item('lock', 'Bloquear', () => ask(`¿Bloquear a ${user.name}?`, 'No podrá entrar ni ver los platos. Lo puedes deshacer cuando quieras.', 'Bloquear', act('block', { blocked: true }, `${user.name}: cuenta bloqueada`))),
      item('trash', 'Borrar la cuenta', () => ask(`¿Borrar la cuenta de ${user.name}?`, 'No se puede deshacer. Sus platos y sus cambios se quedan.', 'Borrar la cuenta', act('removeUser', {}, `${user.name}: cuenta borrada`))),
    );
  }

  /* ---------- Historial ---------- */

  function sentence({ kind, what, old, new: now }) {
    const from = (a, b) => (a && b ? `: ${a} → ${b}` : b ? `: ${b}` : `: quitado ${a}`);
    const design = kind === 'setting' && what.match(/^(designs|colors)\.(.+)$/);
    if (design) {
      const names = design[1] === 'designs' ? DESIGNS : PALETTES;
      return `cambió ${design[1] === 'designs' ? 'el diseño' : 'los colores'} de ${DOC_NAMES[design[2]]}: ${names[now]?.name ?? now}`;
    }
    return {
      add: () => `añadió ${what}`,
      on: () => `marcó ${what}`,
      off: () => `desmarcó ${what}`,
      name: () => `cambió el nombre${from(old, now)}`,
      price: () => `cambió el precio de ${what}${from(old, now)}`,
      half: () => `cambió el precio de media de ${what}${from(old, now)}`,
      del: () => `borró ${what}`,
      restore: () => `recuperó ${what}`,
      purge: () => `borró para siempre ${what}`,
      upload: () => `subió ${what} platos`,
      setting: () => `cambió ${SETTING_NAMES[what] ?? what}${from(old, now)}`,
      addUser: () => `creó la cuenta de ${what}`,
      setPassword: () => `cambió la contraseña de ${what}`,
      block: () => `bloqueó a ${what}`,
      unblock: () => `desbloqueó a ${what}`,
      removeUser: () => `borró la cuenta de ${what}`,
      recover: () => 'entró con el código de recuperación',
    }[kind]?.() ?? kind;
  }

  function viewLog() {
    let all = [];
    const day = (at) => new Date(at).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });
    const hour = (at) => new Date(at).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
    const draw = ({ log }) => {
      all = [...all, ...log];
      // Marcar varios platos seguidos ocupa una sola línea
      const lines = [];
      for (const entry of all) {
        const last = lines.at(-1);
        if (['on', 'off', 'add', 'del'].includes(entry.kind) && last?.kind === entry.kind && last.who === entry.who && last.at - entry.at < 120e3) {
          last.what = `${last.what}, ${entry.what}`;
        } else lines.push({ ...entry });
      }
      let previous;
      box.replaceChildren(...(lines.length ? [] : [h('p', { className: 'hint nothing' }, 'Todavía no hay cambios.')]), ...lines.flatMap((l) => {
        const title = day(l.at) !== previous && h('h3', { className: 'day' }, previous = day(l.at));
        return [title, h('p', { className: 'event' }, h('time', {}, hour(l.at)), h('span', {}, h('b', {}, l.who), ` ${sentence(l)}`))].filter(Boolean);
      }), ...(log.length < 100 ? [] : [h('button', {
        type: 'button',
        className: 'add-row',
        onclick: (e) => {
          e.currentTarget.disabled = true;
          cloud.call('log', { before: all.at(-1).id }).then(draw).catch((e2) => toast(errorText(e2)));
        },
      }, 'Ver anteriores')]));
    };
    const box = loaded('log', draw);
    main('#/personal', head('Historial'), h('p', { className: 'hint' }, 'Los cambios de los últimos 90 días.'), box);
  }

  /* ---------- Papelera ---------- */

  function viewTrash() {
    const draw = ({ trash, days }) => box.replaceChildren(...(trash.length
      ? trash.map((d) => {
        const left = Math.max(1, Math.ceil((d.deleted + days * 864e5 - Date.now()) / 864e5));
        const act = (action, text) => async (e) => {
          e.currentTarget.disabled = true;
          try {
            draw(await cloud.call(action, { id: d.id }));
            cloud.sync();
            toast(text);
          } catch (e2) { toast(e2.message === 'taken' ? 'Ya hay otro plato con ese nombre en la lista' : errorText(e2)); e.target.disabled = false; }
          sheet.close();
        };
        return h('div', { className: 'dish gone' },
          h('span', { className: 'name' }, d.name, h('small', {}, `${LISTS[d.list]?.copy ?? LISTS[d.list]?.title} · ${left === 1 ? 'queda 1 día' : `quedan ${left} días`}`)),
          h('button', { type: 'button', className: 'link', onclick: act('restore', `${d.name}: recuperado`) }, 'Recuperar'),
          h('button', {
            type: 'button',
            className: 'icon-btn',
            'aria-label': `Borrar ${d.name} para siempre`,
            onclick: () => sheet.open(h('h2', {}, '¿Borrar para siempre?'), h('p', { className: 'hint' }, `«${d.name}» no se podrá recuperar.`),
              h('div', { className: 'stack' },
                h('button', { type: 'button', className: 'btn main danger', onclick: act('purge', `${d.name}: borrado para siempre`) }, 'Borrar para siempre'),
                h('button', { type: 'button', className: 'btn', onclick: () => sheet.close() }, 'Cancelar'))),
          }, icon('trash')));
      })
      : [h('p', { className: 'hint nothing' }, 'La papelera está vacía.')]));
    const box = loaded('trash', draw);
    main('#/personal', head('Papelera'), h('p', { className: 'hint' }, 'Los platos borrados se guardan aquí 30 días.'), box);
  }

  return { viewEnter, viewAccount, viewStaff, viewLog, viewTrash, statusText, row };
}
