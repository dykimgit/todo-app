// 할 일 데이터 접근. 모든 함수는 "로그인한 사용자 토큰으로 만든 클라이언트"를 받아서 쓰므로
// 어떤 쿼리든 Supabase의 RLS가 적용됩니다. (service_role 키는 사용하지 않습니다.)

const SELECT = 'id, title, is_done, due_date, created_at, completed_at, todo_tags(tags(name))';

function shape(row) {
  const { todo_tags: links, ...rest } = row;
  const tags = (links || []).map((l) => l.tags && l.tags.name).filter(Boolean).sort();
  return { ...rest, tags };
}

function check({ data, error }) {
  if (error) throw new Error(error.message);
  return data;
}

async function listTodos(client, tag) {
  const data = check(
    await client
      .from('todos')
      .select(SELECT)
      .order('is_done', { ascending: true })
      .order('due_date', { ascending: true, nullsFirst: false })
      .order('id', { ascending: false }),
  );
  const todos = data.map(shape);
  return tag ? todos.filter((t) => t.tags.includes(tag)) : todos;
}

async function getTodo(client, id) {
  const row = check(await client.from('todos').select(SELECT).eq('id', id).maybeSingle());
  return row ? shape(row) : null;
}

async function addTodo(client, title, tags, dueDate) {
  const id = check(await client.rpc('add_todo', { p_title: title, p_due: dueDate, p_tags: tags }));
  return getTodo(client, id);
}

async function setDone(client, id, done) {
  const rows = check(
    await client
      .from('todos')
      .update({ is_done: done, completed_at: done ? new Date().toISOString() : null })
      .eq('id', id)
      .select('id'),
  );
  return rows.length ? getTodo(client, id) : null;
}

async function deleteTodo(client, id) {
  return check(await client.rpc('delete_todo', { p_id: id })) === true;
}

async function listTags(client) {
  return check(await client.from('tags').select('name').order('name')).map((r) => r.name);
}

module.exports = { listTodos, addTodo, setDone, deleteTodo, listTags };
