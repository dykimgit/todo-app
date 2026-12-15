// DB에 접근하는 코드는 이 파일에만 둡니다.
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');

const dbPath = path.resolve(process.env.DB_PATH || './todo.db');
const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS todos (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    title        TEXT NOT NULL,
    is_done      INTEGER NOT NULL DEFAULT 0 CHECK (is_done IN (0, 1)),
    due_date     TEXT,
    created_at  TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    completed_at TEXT
  );

  CREATE TABLE IF NOT EXISTS tags (
    id   INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE
  );

  CREATE TABLE IF NOT EXISTS todo_tags (
    todo_id INTEGER NOT NULL REFERENCES todos(id) ON DELETE CASCADE,
    tag_id  INTEGER NOT NULL REFERENCES tags(id)  ON DELETE CASCADE,
    PRIMARY KEY (todo_id, tag_id)
  );
`);

// 예전에 만든 todo.db에는 due_date 열이 없으므로 없으면 추가합니다.
if (!db.prepare('PRAGMA table_info(todos)').all().some((c) => c.name === 'due_date')) {
  db.exec('ALTER TABLE todos ADD COLUMN due_date TEXT');
}

const COLS = 't.id, t.title, t.is_done, t.due_date, t.created_at, t.completed_at';
const q = {
  list: db.prepare(`SELECT ${COLS} FROM todos t ORDER BY t.is_done, t.due_date IS NULL, t.due_date, t.id DESC`),
  listByTag: db.prepare(`
    SELECT ${COLS}
    FROM todos t
    JOIN todo_tags tt ON tt.todo_id = t.id
    JOIN tags g ON g.id = tt.tag_id
    WHERE g.name = ?
    ORDER BY t.is_done, t.due_date IS NULL, t.due_date, t.id DESC`),
  tagsOf: db.prepare(`
    SELECT g.name FROM tags g
    JOIN todo_tags tt ON tt.tag_id = g.id
    WHERE tt.todo_id = ? ORDER BY g.name`),
  get: db.prepare(`SELECT ${COLS} FROM todos t WHERE t.id = ?`),
  insert: db.prepare('INSERT INTO todos (title, due_date) VALUES (?, ?)'),
  setDone: db.prepare(`UPDATE todos SET is_done = ?, completed_at = CASE WHEN ? = 1 THEN datetime('now', 'localtime') ELSE NULL END WHERE id = ?`),
  remove: db.prepare('DELETE FROM todos WHERE id = ?'),
  insertTag: db.prepare('INSERT OR IGNORE INTO tags (name) VALUES (?)'),
  tagId: db.prepare('SELECT id FROM tags WHERE name = ?'),
  link: db.prepare('INSERT OR IGNORE INTO todo_tags (todo_id, tag_id) VALUES (?, ?)'),
  allTags: db.prepare('SELECT name FROM tags ORDER BY name'),
  pruneTags: db.prepare('DELETE FROM tags WHERE id NOT IN (SELECT tag_id FROM todo_tags)'),
};

function withTags(row) {
  return { ...row, is_done: !!row.is_done, tags: q.tagsOf.all(row.id).map((r) => r.name) };
}

function listTodos(tag) {
  const rows = tag ? q.listByTag.all(tag) : q.list.all();
  return rows.map(withTags);
}

function addTodo(title, tags, dueDate) {
  db.exec('BEGIN');
  try {
    const { lastInsertRowid } = q.insert.run(title, dueDate);
    for (const name of tags) {
      q.insertTag.run(name);
      q.link.run(lastInsertRowid, q.tagId.get(name).id);
    }
    db.exec('COMMIT');
    return withTags(q.get.get(lastInsertRowid));
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

function setDone(id, done) {
  const flag = done ? 1 : 0;
  const res = q.setDone.run(flag, flag, id);
  return res.changes ? withTags(q.get.get(id)) : null;
}

function deleteTodo(id) {
  const res = q.remove.run(id);
  q.pruneTags.run();
  return res.changes > 0;
}

function listTags() {
  return q.allTags.all().map((r) => r.name);
}

module.exports = { listTodos, addTodo, setDone, deleteTodo, listTags };
