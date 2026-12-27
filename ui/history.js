const KEY = 'kuke.history';
const list = document.getElementById('list');
const clearBtn = document.getElementById('clear');
let confirmTimer;
function load() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(data) ? data.filter(e => e && /^https?:/i.test(e.url))
      .map(e => ({ url: e.url, title: e.title || '', time: e.time || e.at || 0 })) : [];
  } catch { return []; }
}
function el(tag, text = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = text; node.className = className; return node;
}
function dayLabel(date) {
  const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
  if (date.toDateString() === new Date().toDateString()) return 'Dzisiaj';
  if (date.toDateString() === yesterday.toDateString()) return 'Wczoraj';
  return date.toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
function row(entry) {
  const url = new URL(entry.url);
  const item = el('div', '', 'row');
  const icon = el('span', (url.hostname.replace(/^www\./, '')[0] || '?').toUpperCase(), 'icon');
  const img = new Image(); img.alt = ''; img.referrerPolicy = 'no-referrer';
  img.onload = () => icon.replaceChildren(img);
  img.src = url.origin + '/favicon.ico';
  const link = el('a'); link.href = url.href;
  link.append(el('div', entry.title || url.hostname), el('div'));
  link.lastChild.append(el('small', url.href));
  const time = el('time', new Date(entry.time).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }));
  const remove = el('button', '✕'); remove.title = 'Usuń wpis';
  remove.onclick = () => {
    const rest = load().filter(e => !(e.url === entry.url && e.time === entry.time));
    localStorage.setItem(KEY, JSON.stringify(rest)); render();
  };
  item.append(icon, link, time, remove);
  return item;
}
function render() {
  const entries = load().sort((a, b) => b.time - a.time);
  clearBtn.disabled = !entries.length;
  list.replaceChildren();
  if (!entries.length) { list.append(el('p', 'Brak historii. Odwiedzone strony pojawią się tutaj.', 'empty')); return; }
  let day, section;
  for (const entry of entries) {
    const date = new Date(entry.time);
    if (date.toDateString() !== day) {
      day = date.toDateString(); section = el('section');
      section.append(el('h2', dayLabel(date))); list.append(section);
    }
    section.append(row(entry));
  }
}
function resetClear() {
  clearTimeout(confirmTimer);
  clearBtn.classList.remove('confirm');
  clearBtn.textContent = 'Wyczyść wszystko';
}
clearBtn.onclick = () => {
  if (!clearBtn.classList.contains('confirm')) {
    clearBtn.classList.add('confirm');
    clearBtn.textContent = 'Na pewno? Kliknij ponownie';
    confirmTimer = setTimeout(resetClear, 3000); return;
  }
  localStorage.removeItem(KEY); resetClear(); render();
};
addEventListener('storage', render);
addEventListener('focus', render);
render();
