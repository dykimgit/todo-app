require('dotenv').config();
const express = require('express');
const path = require('node:path');
const db = require('./db');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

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

app.get('/api/todos', (req, res) => {
  const tag = typeof req.query.tag === 'string' && req.query.tag ? req.query.tag : null;
  res.json(db.listTodos(tag));
});

app.post('/api/todos', (req, res) => {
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
  res.status(201).json(db.addTodo(title, cleanTags(req.body.tags), dueDate));
});

app.patch('/api/todos/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || typeof req.body.is_done !== 'boolean') {
    return res.status(400).json({ error: 'is_done(true/false)이 필요합니다.' });
  }
  const todo = db.setDone(id, req.body.is_done);
  if (!todo) return res.status(404).json({ error: '없는 할 일입니다.' });
  res.json(todo);
});

app.delete('/api/todos/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: '잘못된 id' });
  if (!db.deleteTodo(id)) return res.status(404).json({ error: '없는 할 일입니다.' });
  res.status(204).end();
});

app.get('/api/tags', (req, res) => res.json(db.listTags()));

const port = Number(process.env.PORT) || 3000;
app.listen(port, '127.0.0.1', () => {
  console.log(`Todo app: http://localhost:${port}`);
});
