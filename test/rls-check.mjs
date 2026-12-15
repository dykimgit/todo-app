// RLS가 실제로 적용되는지 확인합니다. 서버(npm start)를 켜 둔 상태에서 실행하세요.
//   $env:TEST_EMAIL_A="a@example.com"; $env:TEST_PASSWORD_A="..."
//   $env:TEST_EMAIL_B="b@example.com"; $env:TEST_PASSWORD_B="..."
//   npm run check:rls
// 두 계정은 미리 가입(이메일 확인 완료)돼 있어야 합니다. 시험용 계정을 쓰세요.
const BASE = process.env.BASE_URL || 'http://localhost:3100';
const need = ['TEST_EMAIL_A', 'TEST_PASSWORD_A', 'TEST_EMAIL_B', 'TEST_PASSWORD_B'];
for (const k of need) if (!process.env[k]) { console.error('환경변수 필요: ' + k); process.exit(2); }

function session() {
  let cookie = '';
  return async (path, opts = {}) => {
    const res = await fetch(BASE + path, { ...opts, headers: { 'Content-Type': 'application/json', cookie, ...(opts.headers || {}) } });
    const set = res.headers.getSetCookie?.() ?? [];
    if (set.length) {
      const jar = new Map(cookie.split('; ').filter(Boolean).map((c) => c.split(/=(.*)/s).slice(0, 2)));
      for (const s of set) { const [kv] = s.split(';'); const [k, v] = kv.split(/=(.*)/s); if (v) jar.set(k, v); else jar.delete(k); }
      cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
    }
    const body = res.status === 204 ? null : await res.json().catch(() => null);
    return { status: res.status, body };
  };
}

let failed = 0;
const ok = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) failed++; };

const anon = session(), A = session(), B = session();

ok('비로그인: 목록 조회 401', (await anon('/api/todos')).status === 401);
ok('비로그인: 추가 401', (await anon('/api/todos', { method: 'POST', body: JSON.stringify({ title: 'x' }) })).status === 401);

ok('A 로그인', (await A('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: process.env.TEST_EMAIL_A, password: process.env.TEST_PASSWORD_A }) })).status === 200);
ok('B 로그인', (await B('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: process.env.TEST_EMAIL_B, password: process.env.TEST_PASSWORD_B }) })).status === 200);

const created = await A('/api/todos', { method: 'POST', body: JSON.stringify({ title: 'RLS-TEST A의 할 일', tags: ['rls-test'] }) });
ok('A: 추가 201', created.status === 201);
const id = created.body?.id;
if (!id) {
  console.error('\n할 일을 만들지 못해 중단합니다. 서버 로그와 응답을 확인하세요:', created);
  process.exit(1);
}

// 응답이 오류 객체일 때 "안 보임"이 통과로 오인되지 않도록, 배열로 받았을 때만 판단합니다.
const arr = async (s, path) => { const r = await s(path); return Array.isArray(r.body) ? r.body : null; };
const aList = await arr(A, '/api/todos');
const bList = await arr(B, '/api/todos');
const bTags = await arr(B, '/api/tags');

ok('A: 자기 목록에 보임', !!aList && aList.some((t) => t.id === id));
ok('B: 목록에 안 보임', !!bList && !bList.some((t) => t.id === id));
ok('B: A의 태그가 안 보임', !!bTags && !bTags.includes('rls-test'));
ok('B: A의 할 일 수정 → 404', (await B('/api/todos/' + id, { method: 'PATCH', body: JSON.stringify({ is_done: true }) })).status === 404);
ok('B: A의 할 일 삭제 → 404', (await B('/api/todos/' + id, { method: 'DELETE' })).status === 404);
ok('A: 할 일이 그대로 남아 있음(미완료)', (await arr(A, '/api/todos'))?.find((t) => t.id === id)?.is_done === false);

ok('A: 수정 가능', (await A('/api/todos/' + id, { method: 'PATCH', body: JSON.stringify({ is_done: true }) })).status === 200);
ok('A: 삭제 가능', (await A('/api/todos/' + id, { method: 'DELETE' })).status === 204);

console.log(failed ? `\n${failed}개 실패` : '\n모두 통과');
process.exit(failed ? 1 : 0);
