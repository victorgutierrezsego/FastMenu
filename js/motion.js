// Animaciones. Todas se desactivan si el móvil tiene «Reducir movimiento».
const EASE = 'cubic-bezier(.32,.72,0,1)'; // la curva de los paneles de iOS
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** Anima y espera al final, aunque la app pase a segundo plano. */
export function run(el, frames, duration = 320) {
  if (calm.matches || !el.animate) return Promise.resolve();
  const animation = el.animate(frames, { duration, easing: EASE });
  return Promise.race([animation.finished.catch(() => {}), wait(duration + 80)]);
}

/** Aparece subiendo (o bajando, si `dy` es negativo) unos pocos píxeles. */
function enter(el, dy, delay = 0) {
  if (calm.matches || !el.animate) return;
  el.animate(
    [{ opacity: 0, transform: `translateY(${dy}px) scale(.985)` }, { opacity: 1, transform: 'none' }],
    { duration: 480, delay, easing: EASE, fill: 'backwards' },
  );
}

async function slide(el, open) {
  const height = `${el.offsetHeight}px`;
  const frames = [{ height: '0px', opacity: 0 }, { height, opacity: 1 }];
  el.style.overflow = 'hidden';
  await run(el, open ? frames : frames.reverse());
  el.style.overflow = '';
}

export function unfold(el) {
  el.hidden = false;
  return slide(el, true);
}

export async function fold(el) {
  await slide(el, false);
  el.hidden = true;
}

let moving = Promise.resolve();
let clearLast = () => {};

/**
 * Cambia de pantalla: 'push' entra por la derecha y 'pop' vuelve. Se mueven las
 * pantallas de verdad: la que sale pasa a una capa fija y conserva su
 * desplazamiento, y la nueva ya responde a los toques mientras entra.
 */
export function changeScreen(direction, update, app) {
  clearLast();
  if (!direction || calm.matches || document.hidden) {
    update();
    moving = Promise.resolve();
    return;
  }
  const push = direction === 'push';
  const leaving = document.createElement('div');
  leaving.className = `leaving ${push ? 'under' : 'over'}`;
  leaving.inert = true;
  const page = document.createElement('div');
  page.className = 'screen';
  const y = window.scrollY;
  page.append(...app.childNodes);
  leaving.append(page);
  const shade = document.createElement('div');
  shade.className = 'shade';
  document.body.append(leaving, shade);
  leaving.scrollTop = y;

  update();
  app.classList.add(push ? 'over' : 'under');

  const time = 420;
  const right = 'translate3d(100%,0,0)';
  const left = 'translate3d(-28%,0,0)';
  const still = 'translate3d(0,0,0)';
  const mine = Promise.all([
    run(app, [{ transform: push ? right : left }, { transform: still }], time),
    run(leaving, [{ transform: still }, { transform: push ? left : right }], time),
    run(shade, [{ opacity: push ? 0 : 1 }, { opacity: push ? 1 : 0 }], time),
  ]).then(() => { if (moving === mine) clearLast(); });
  moving = mine;
  clearLast = () => {
    clearLast = () => {};
    app.getAnimations().forEach((a) => a.cancel());
    app.classList.remove('over', 'under');
    leaving.remove();
    shade.remove();
  };
}

/** Para no hacer trabajo pesado mientras la pantalla se está moviendo. */
export const settled = () => moving;

/* ---------- Panel inferior ---------- */

export function bottomSheet(sheet) {
  let closing = null;

  function open(...content) {
    const already = sheet.open && !closing;
    closing = null;
    sheet.classList.remove('closing');
    sheet.style.removeProperty('--drag');
    const body = document.createElement('div');
    body.append(...content);
    const grip = document.createElement('div');
    grip.className = 'grip';
    sheet.replaceChildren(grip, body);
    if (!already) {
      // Las opciones llegan una detrás de otra, justo después del panel
      [...body.querySelectorAll('.sheet-item, .stack > *, .folio, .story')].slice(0, 10)
        .forEach((el, i) => enter(el, 14, 90 + i * 28));
    }
    if (!sheet.open) sheet.showModal();
    else if (already) run(body, [{ opacity: 0, transform: 'translateX(24px)' }, { opacity: 1, transform: 'none' }], 260);
  }

  function close() {
    if (!sheet.open) return Promise.resolve();
    if (closing) return closing;
    const mine = (async () => {
      sheet.classList.add('closing');
      if (!calm.matches) {
        await Promise.race([Promise.all(sheet.getAnimations().map((a) => a.finished.catch(() => {}))), wait(300)]);
      }
      if (closing !== mine) return; // se ha vuelto a abrir mientras se cerraba
      closing = null;
      sheet.close();
      sheet.classList.remove('closing');
      sheet.style.removeProperty('--drag');
    })();
    closing = mine;
    return mine;
  }

  sheet.addEventListener('cancel', (e) => { e.preventDefault(); close(); });

  // Tocar fuera lo cierra. Cuenta dónde empieza el toque: al soltar tras
  // arrastrar, el navegador también envía un clic al panel.
  let outside = false;
  sheet.addEventListener('click', () => { if (outside) close(); });

  // Arrastrar hacia abajo desde el tirador para cerrarlo
  let start = null;
  sheet.addEventListener('pointerdown', (e) => {
    const box = sheet.getBoundingClientRect();
    outside = e.target === sheet
      && (e.clientY < box.top || e.clientY > box.bottom || e.clientX < box.left || e.clientX > box.right);
    if (!e.target.closest('.grip, h2')) return;
    start = { y: e.clientY, t: e.timeStamp };
    sheet.setPointerCapture(e.pointerId);
  });
  sheet.addEventListener('pointermove', (e) => {
    if (!start) return;
    const dy = e.clientY - start.y;
    sheet.style.setProperty('--drag', `${dy > 0 ? dy : dy / 6}px`);
  });
  const release = (e) => {
    if (!start) return;
    const dy = e.clientY - start.y;
    const fast = dy / Math.max(1, e.timeStamp - start.t) > 0.6;
    start = null;
    if (e.type === 'pointerup' && (dy > 110 || (fast && dy > 24))) {
      close();
    } else {
      sheet.style.removeProperty('--drag');
      run(sheet, [{ transform: `translateY(${dy > 0 ? dy : dy / 6}px)` }, { transform: 'none' }], 300);
    }
  };
  sheet.addEventListener('pointerup', release);
  sheet.addEventListener('pointercancel', release);

  return { open, close };
}

/* ---------- Respuesta al tacto ---------- */

// Cómo se mueve cada icono al pulsarlo; los demás dan un pequeño salto
const SPRING = 'cubic-bezier(.3,1.5,.5,1)';
const GESTURES = {
  edit: ['rotate(-16deg) translate(-1px,1px)', 'rotate(10deg)'],
  trash: ['rotate(-12deg)', 'rotate(10deg)', 'rotate(-5deg)'],
  print: ['translateY(-3px)', 'translateY(2px)'],
  down: ['translateY(5px)', 'translateY(-1px)'],
  share: ['translateY(-5px)', 'translateY(1px)'],
  back: ['translateX(-6px)', 'translateX(1px)'],
  next: ['translateX(6px)', 'translateX(-1px)'],
  menu: ['scaleX(.68)', 'scaleX(1.08)'],
  add: ['rotate(90deg) scale(1.08)'],
  close: ['rotate(90deg)'],
  colors: ['rotate(-28deg)', 'rotate(12deg)'],
};
const HOP = ['scale(.82)', 'scale(1.12)'];

function gesture(el, steps) {
  if (calm.matches || !el?.animate) return;
  // `add` y `close` giran hasta quedar igual que al principio
  const last = steps.length === 1 ? steps[0].replace(' scale(1.08)', '') : 'none';
  el.animate([{ transform: 'none' }, ...steps.map((transform) => ({ transform })), { transform: last }], { duration: 460, easing: SPRING });
}

/**
 * Los botones se hunden con la clase `pressed`, no con `:active`: así se nota también
 * en los toques rápidos y, como en iOS, no se enciende nada al empezar a desplazar.
 */
export function feelTouch() {
  let now = null;
  const release = (shown) => {
    if (!now) return;
    const { el, timer, since } = now;
    clearTimeout(timer);
    now = null;
    if (!shown) {
      el.classList.remove('pressed');
      return;
    }
    el.classList.add('pressed');
    setTimeout(() => el.classList.remove('pressed'), since ? Math.max(0, 130 - (performance.now() - since)) : 130);
  };
  document.addEventListener('pointerdown', (e) => {
    release(false);
    const el = e.target.closest?.('button:not(:disabled), .dish label');
    if (!el || e.button) return;
    const press = () => { el.classList.add('pressed'); if (now) now.since = performance.now(); };
    now = { el };
    if (e.pointerType === 'touch') now.timer = setTimeout(press, 45);
    else press();
  }, { passive: true });
  document.addEventListener('pointerup', () => release(true), { passive: true });
  document.addEventListener('pointercancel', () => release(false), { passive: true });

  document.addEventListener('click', (e) => {
    const button = e.target.closest?.('button');
    if (!button || button.classList.contains('question') || button.classList.contains('mover')) return;
    if (button.classList.contains('palette')) gesture(button.firstElementChild, HOP);
    else {
      const svg = button.querySelector('svg[data-icon]');
      if (svg) gesture(svg, GESTURES[svg.dataset.icon] ?? HOP);
    }
  }, true);
  // Un toque muy leve al marcar. Solo en Android: iOS no lo permite en la web
  document.addEventListener('change', (e) => {
    if (e.target.type === 'checkbox' && !calm.matches) navigator.vibrate?.(8);
  });
}

/* ---------- Al desplazar la pantalla ---------- */

/**
 * La cabecera y la barra de abajo son transparentes hasta que pasa algo por detrás;
 * el título grande, al esconderse, sigue en pequeño en la cabecera; y las filas
 * aparecen con suavidad al llegar. Todo está visible aunque esto no se ejecute.
 */
export function feelScroll(app) {
  let parts = {};
  let waiting = false;

  const find = () => {
    const bar = app.querySelector('.bar');
    const heading = app.querySelector('.edit-head h1');
    parts = { bar, dock: app.querySelector('.dock'), logo: app.querySelector('.home-logo img'), mark: heading ?? app.querySelector('.edit-btn') };
    const small = bar?.querySelector('.bar-title');
    if (small && heading && small.textContent !== heading.textContent) small.textContent = heading.textContent;
  };

  const update = () => {
    waiting = false;
    const { bar, dock, logo, mark } = parts;
    const y = window.scrollY;
    const left = document.documentElement.scrollHeight - window.innerHeight - y;
    const passed = !!(bar && mark && mark.getBoundingClientRect().bottom < bar.getBoundingClientRect().bottom + 4);
    bar?.classList.toggle('lifted', y > 4);
    bar?.classList.toggle('passed', passed);
    dock?.classList.toggle('lifted', left > 6);
    if (logo && !calm.matches) {
      // Se queda un poco atrás y se desvanece; al estirar hacia abajo, crece
      const away = Math.min(1, Math.max(0, y) / 240);
      logo.style.transform = y < 0 ? `scale(${1 - y / 700})` : `translateY(${y * 0.32}px) scale(${1 - away * 0.1})`;
      logo.style.opacity = 1 - away;
    }
  };
  const soon = () => {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(update);
  };

  // Cada fila se anima una sola vez, y solo si estaba fuera de la pantalla
  const ROWS = '.dishes > li, .topic, .card.pad, .home-actions > *';
  const known = new WeakMap();
  const watcher = 'IntersectionObserver' in window && new IntersectionObserver((entries) => {
    let order = 0;
    for (const { target, isIntersecting, boundingClientRect: box } of entries) {
      const first = !known.get(target);
      known.set(target, 'seen');
      if (!isIntersecting) continue;
      watcher.unobserve(target);
      if (first || target.closest('.sorting')) continue;
      enter(target, box.top < 120 ? -16 : 20, Math.min(order, 4) * 35);
      order += 1;
    }
  });
  const watch = () => {
    if (!watcher) return;
    for (const row of app.querySelectorAll(ROWS)) {
      if (known.has(row)) continue;
      known.set(row, '');
      watcher.observe(row);
    }
  };

  new MutationObserver(() => {
    find();
    update();
    // Mientras la pantalla entra deslizándose, todo está fuera: se mira al acabar
    settled().then(watch);
  }).observe(app, { childList: true, subtree: true });
  window.addEventListener('scroll', soon, { passive: true });
  window.addEventListener('resize', soon, { passive: true });
}
