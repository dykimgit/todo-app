require('dotenv').config();
const express = require('express');
const cookieParser = require('cookie-parser');
const path = require('node:path');
const { anonClient, userClient } = require('./supabase');
const db = require('./db');

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

// ---- 로그인 세션: 토큰은 httpOnly 쿠키에만 두고 화면(JS)에는 노출하지 않습니다 ----
const AT = 'sb-access-token';
const RT = 'sb-refresh-token';
const cookieBase = {
  httpOnly: true,
  sameSite: 'strict',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
};

function setSession(res, session) {
  res.cookie(AT, session.access_token, { ...cookieBase, maxAge: session.expires_in * 1000 });
  res.cookie(RT, session.refresh_token, { ...cookieBase, maxAge: 30 * 24 * 3600 * 1000 });
}
function clearSession(res) {
  res.clearCookie(AT, cookieBase);
  res.clearCookie(RT, cookieBase);
}

// 쿠키의 토큰을 Supabase Auth로 검증하고, 만료됐으면 refresh 토큰으로 갱신합니다.
// 통과하면 req.user 와 req.db(이 사용자의 토큰을 실은 Supabase 클라이언트)를 채웁니다.
async function requireUser(req, res, next) {
  const access = req.cookies[AT];
  const refresh = req.cookies[RT];
  if (access) {
    const { data, error } = await anonClient().auth.getUser(access);
    if (!error && data.user) {
      req.user = data.user;
      req.db = userClient(access);
      return next();
    }
  }
  if (refresh) {
    const { data, error } = await anonClient().auth.refreshSession({ refresh_token: refresh });
    if (!error && data.session) {
      setSession(res, data.session);
      req.user = data.user;
      req.db = userClient(data.session.access_token);
      return next();
    }
  }
  clearSession(res);
  res.status(401).json({ error: '로그인이 필요합니다.' });
}

function readCredentials(body) {
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!email || !password) return null;
  return { email, password };
}

app.post('/api/auth/signup', async (req, res) => {
  const cred = readCredentials(req.body);
  if (!cred) return res.status(400).json({ error: '이메일과 비밀번호를 입력하세요.' });
  if (cred.password.length < 8) return res.status(400).json({ error: '비밀번호는 8자 이상이어야 합니다.' });
  const { data, error } = await anonClient().auth.signUp(cred);
  if (error) return res.status(400).json({ error: error.message });
  if (data.session) {
    setSession(res, data.session);
    return res.status(201).json({ email: data.user.email });
  }
  res.status(202).json({ needsConfirmation: true });
});

app.post('/api/auth/login', async (req, res) => {
  const cred = readCredentials(req.body);
  if (!cred) return res.status(400).json({ error: '이메일과 비밀번호를 입력하세요.' });
  const { data, error } = await anonClient().auth.signInWithPassword(cred);
  if (error || !data.session) return res.status(401).json({ error: '이메일 또는 비밀번호가 올바르지 않습니다.' });
  setSession(res, data.session);
  res.json({ email: data.user.email });
});

app.post('/api/auth/logout', (req, res) => {
  clearSession(res);
  res.status(204).end();
});

app.get('/api/me', requireUser, (req, res) => res.json({ email: req.user.email }));

// ---- 할 일 API: 전부 로그인 필수. 사용자 id는 클라이언트가 보내지 않고 DB가 토큰에서 채웁니다 ----
function cleanTags(input) {
  if (!Array.isArray(input)) return [];
  const set = new Set();
  for (const t of input) {
    if (typeof t !== 'string') continue;
    const name = t.trim().slice(0, 30);
    if (name) set.add(name);
  }
  return [...set].slice(0, 10);
}

app.get('/api/todos', requireUser, async (req, res) => {
  const tag = typeof req.query.tag === 'string' && req.query.tag ? req.query.tag : null;
  res.json(await db.listTodos(req.db, tag));
});

app.post('/api/todos', requireUser, async (req, res) => {
  const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
  if (!title) return res.status(400).json({ error: '제목을 입력하세요.' });
  if (title.length > 200) return res.status(400).json({ error: '제목은 200자 이하여야 합니다.' });
  let dueDate = null;
  if (req.body.due_date) {
    const s = String(req.body.due_date);
    const valid = /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
    if (!valid) return res.status(400).json({ error: '마감일 형식이 올바르지 않습니다.' });
    dueDate = s;
  }
  res.status(201).json(await db.addTodo(req.db, title, cleanTags(req.body.tags), dueDate));
});

app.patch('/api/todos/:id', requireUser, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || typeof req.body.is_done !== 'boolean') {
    return res.status(400).json({ error: 'is_done(true/false)이 필요합니다.' });
  }
  const todo = await db.setDone(req.db, id, req.body.is_done);
  if (!todo) return res.status(404).json({ error: '없는 할 일입니다.' });
  res.json(todo);
});

app.delete('/api/todos/:id', requireUser, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: '잘못된 id' });
  if (!(await db.deleteTodo(req.db, id))) return res.status(404).json({ error: '없는 할 일입니다.' });
  res.status(204).end();
});

app.get('/api/tags', requireUser, async (req, res) => res.json(await db.listTags(req.db)));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: '서버 오류가 발생했습니다.' });
});

const port = Number(process.env.PORT) || 3000;
app.listen(port, '127.0.0.1', () => {
  console.log(`Todo app: http://localhost:${port}`);
});
