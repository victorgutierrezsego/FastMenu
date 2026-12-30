// Animaciones. Todas se desactivan si el móvil tiene «Reducir movimiento».
const EASE = 'cubic-bezier(.32,.72,0,1)'; // la curva de los paneles de iOS
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const root = document.documentElement;

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** Anima y espera al final, aunque la app pase a segundo plano. */
export function run(el, frames, duration = 320) {
  if (calm.matches || !el.animate) return Promise.resolve();
  const animation = el.animate(frames, { duration, easing: EASE });
  return Promise.race([animation.finished.catch(() => {}), wait(duration + 80)]);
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

/** Cambia de pantalla: 'push' entra por la derecha y 'pop' vuelve. */
export function changeScreen(direction, update, app) {
  if (!direction || calm.matches || document.hidden) {
    update();
    return;
  }
  if (!document.startViewTransition) {
    update();
    const from = direction === 'push' ? 48 : -48;
    moving = run(app, [{ transform: `translateX(${from}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }]);
    return;
  }
  root.dataset.nav = direction;
  const transition = document.startViewTransition(update);
  transition.ready.catch(() => {});
  const mine = Promise.race([transition.finished.catch(() => {}), wait(900)]).then(() => {
    if (moving === mine) delete root.dataset.nav;
  });
  moving = mine;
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

  function closeNow() {
    closing = null;
    sheet.classList.remove('closing');
    if (sheet.open) sheet.close();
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

  return { open, close, closeNow };
}
