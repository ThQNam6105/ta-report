// Công cụ dựng giao diện nhỏ gọn. Mọi nội dung người dùng nhập đều vào trang dưới dạng chữ thuần.

const PATHS = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  lock: '<path d="M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
};

export function icon(name) {
  const span = document.createElement('span');
  span.className = 'icon';
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${PATHS[name]}</svg>`;
  return span;
}

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  const { value, ...rest } = props ?? {};
  for (const [key, val] of Object.entries(rest)) {
    if (val === null || val === undefined || val === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), val);
    else if (key === 'style') el.style.cssText = val; // CSP chặn thuộc tính style, nhưng cho gán qua JS
    else el.setAttribute(key, val === true ? '' : val);
  }
  el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  if (value !== undefined) el.value = value;
  return el;
}

/** Một vùng tự vẽ lại được mà không ảnh hưởng ô đang nhập ở vùng khác. */
export function live(build) {
  let el;
  const refresh = () => {
    const next = build(refresh);
    el?.replaceWith(next);
    el = next;
  };
  refresh();
  return { get el() { return el; }, refresh };
}

/** Thanh kính mờ nổi giữa đầu trang: chuyển giữa hai phần của app, và nút vào Cài đặt. */
export const mainNav = (current) => h('div', { class: 'main-nav' },
  h('nav', { class: 'glass', 'aria-label': 'Phần chính' }, [['#/', 'Báo cáo'], ['#/pay', 'Tính lương']].map(([href, text]) =>
    h('a', { href, 'aria-current': href === current ? 'page' : null }, text))),
  h('a', { class: 'icon-btn glass', href: '#/settings', 'aria-label': 'Cài đặt' }, icon('gear')));

/** ‹ Tuần 18 (28/12 – 02/01) › */
export function stepper({ unit, label, index, last, go }) {
  const button = (step, name, text) => h('button', {
    class: 'icon-btn', type: 'button', 'aria-label': text, disabled: index + step < 0 || index + step > last, onclick: () => go(index + step),
  }, icon(name));
  return h('div', { class: 'stepper' },
    button(-1, 'back', `${unit} trước`), h('span', { 'aria-live': 'polite' }, label), button(1, 'next', `${unit} sau`));
}

let toastTimer;
export function toast(message) {
  const box = document.getElementById('toast');
  box.textContent = message;
  box.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('show'), 4000);
}

export function ask({ title, body, yes, danger = false }) {
  return new Promise((resolve) => {
    const dialog = h('dialog', { 'aria-labelledby': 'ask-title' },
      h('h2', { id: 'ask-title' }, title),
      body && h('p', null, body),
      h('div', { class: 'row end' },
        h('button', { class: 'btn quiet', type: 'button', onclick: () => dialog.close('no') }, 'Không'),
        h('button', { class: `btn ${danger ? 'danger' : 'primary'}`, type: 'button', onclick: () => dialog.close('yes') }, yes)));
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(dialog.returnValue === 'yes');
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}
