// 화면 코드는 백엔드 API(/api/...)에만 요청합니다. DB에 직접 접근하지 않습니다.
const listEl = document.getElementById('list');
const filterEl = document.getElementById('filter');
const errorEl = document.getElementById('error');
let currentTag = '';

async function api(url, options) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || '요청에 실패했습니다.');
  }
  return res.status === 204 ? null : res.json();
}

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...children);
  return node;
}

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function showError(e) { errorEl.textContent = e ? e.message : ''; }

async function renderFilter() {
  const tags = await api('/api/tags');
  if (currentTag && !tags.includes(currentTag)) currentTag = '';
  filterEl.replaceChildren();
  if (!tags.length) return;
  const make = (label, value) => {
    const b = el('button', { type: 'button', className: 'chip' + (currentTag === value ? ' active' : '') }, label);
    b.onclick = () => { currentTag = value; refresh(); };
    return b;
  };
  filterEl.append(make('전체', ''), ...tags.map((t) => make('#' + t, t)));
}

async function renderList() {
  const todos = await api('/api/todos' + (currentTag ? '?tag=' + encodeURIComponent(currentTag) : ''));
  listEl.replaceChildren();
  if (!todos.length) {
    listEl.append(el('li', { className: 'empty' }, '할 일이 없습니다.'));
    return;
  }
  for (const t of todos) {
    const check = el('input', { type: 'checkbox', checked: t.is_done });
    check.onchange = () => act(() => api('/api/todos/' + t.id, { method: 'PATCH', body: JSON.stringify({ is_done: check.checked }) }));
    const del = el('button', { type: 'button', className: 'del' }, '삭제');
    del.onclick = () => act(() => api('/api/todos/' + t.id, { method: 'DELETE' }));
    listEl.append(el('li', { className: t.is_done ? 'done' : '' },
      check,
      el('span', { className: 'title' }, t.title),
      ...(t.due_date ? [el('span', { className: 'due' + (!t.is_done && t.due_date < today() ? ' overdue' : '') }, '마감 ' + t.due_date)] : []),
      ...t.tags.map((g) => el('span', { className: 'tag' }, '#' + g)),
      del));
  }
}

async function refresh() {
  try { await renderFilter(); await renderList(); showError(null); } catch (e) { showError(e); }
}

async function act(fn) {
  try { await fn(); await refresh(); } catch (e) { showError(e); }
}

document.getElementById('add-form').onsubmit = (ev) => {
  ev.preventDefault();
  const titleInput = document.getElementById('title');
  const tagsInput = document.getElementById('tags');
  const tags = tagsInput.value.split(',').map((s) => s.trim().replace(/^#/, '')).filter(Boolean);
  const dueInput = document.getElementById('due');
  act(async () => {
    await api('/api/todos', { method: 'POST', body: JSON.stringify({ title: titleInput.value, tags, due_date: dueInput.value || null }) });
    titleInput.value = '';
    tagsInput.value = '';
    dueInput.value = '';
    titleInput.focus();
  });
};

refresh();
