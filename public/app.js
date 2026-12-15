// 화면 코드는 백엔드 API(/api/...)에만 요청합니다. Supabase에 직접 접근하지 않고 키도 갖고 있지 않습니다.
// 로그인 토큰은 서버가 httpOnly 쿠키로 관리하므로 이 코드에서는 보이지 않습니다.
const $ = (id) => document.getElementById(id);
const listEl = $('list');
const filterEl = $('filter');
const errorEl = $('error');
const authMsg = $('auth-msg');
let currentTag = '';

class AuthError extends Error {}

async function api(url, options) {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...options });
  if (res.status === 401 && !url.startsWith('/api/auth/')) throw new AuthError('로그인이 필요합니다.');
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

function showError(e) {
  if (e instanceof AuthError) return showAuth();
  errorEl.textContent = e ? e.message : '';
}

// 이전 사용자의 데이터가 다음 로그인 때 잠깐이라도 보이지 않도록 화면 상태를 모두 비웁니다.
let generation = 0; // 화면을 비울 때마다 올려서, 늦게 도착한 이전 요청의 응답이 화면을 다시 채우지 못하게 합니다.

function clearAppState() {
  generation++;
  currentTag = '';
  listEl.replaceChildren();
  filterEl.replaceChildren();
  errorEl.textContent = '';
  $('who').textContent = '';
  $('add-form').reset();
}

function showAuth(message = '', ok = false) {
  clearAppState();
  $('app').hidden = true;
  $('auth').hidden = false;
  authMsg.textContent = message;
  authMsg.className = ok ? 'ok' : '';
}

function showApp(email) {
  $('auth').hidden = true;
  $('app').hidden = false;
  $('who').textContent = email;
}

async function renderFilter() {
  const gen = generation;
  const tags = await api('/api/tags');
  if (gen !== generation) return;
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
  const gen = generation;
  const todos = await api('/api/todos' + (currentTag ? '?tag=' + encodeURIComponent(currentTag) : ''));
  if (gen !== generation) return;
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

async function start() {
  try {
    const me = await api('/api/me');
    showApp(me.email);
    refresh();
  } catch (e) {
    showAuth();
  }
}

async function submitAuth(kind) {
  const email = $('email').value;
  const password = $('password').value;
  if (!$('auth-form').reportValidity()) return;
  try {
    const r = await api('/api/auth/' + kind, { method: 'POST', body: JSON.stringify({ email, password }) });
    if (r.needsConfirmation) return showAuth('가입 확인 메일을 보냈습니다. 메일의 링크를 누른 뒤 로그인하세요.', true);
    $('password').value = '';
    start();
  } catch (e) {
    showAuth(e.message);
  }
}

$('auth-form').onsubmit = (ev) => { ev.preventDefault(); submitAuth('login'); };
$('signup-btn').onclick = () => submitAuth('signup');
$('logout').onclick = async () => {
  await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
  $('email').value = '';
  $('password').value = '';
  showAuth();
};

$('add-form').onsubmit = (ev) => {
  ev.preventDefault();
  const titleInput = $('title');
  const tagsInput = $('tags');
  const dueInput = $('due');
  const tags = tagsInput.value.split(',').map((s) => s.trim().replace(/^#/, '')).filter(Boolean);
  act(async () => {
    await api('/api/todos', { method: 'POST', body: JSON.stringify({ title: titleInput.value, tags, due_date: dueInput.value || null }) });
    titleInput.value = '';
    tagsInput.value = '';
    dueInput.value = '';
    titleInput.focus();
  });
};

start();
