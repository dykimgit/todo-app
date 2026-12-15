// Supabase 접속은 이 백엔드 파일에서만 합니다. 브라우저 코드는 Supabase를 모릅니다.
const { createClient } = require('@supabase/supabase-js');

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_PUBLISHABLE_KEY;

function fail(msg) {
  console.error('[설정 오류] ' + msg);
  process.exit(1);
}

if (!url || !key) fail('.env 에 SUPABASE_URL 과 SUPABASE_PUBLISHABLE_KEY 를 넣어 주세요. (.env.example 참고)');

// RLS를 우회하는 secret / service_role 키가 들어오면 시작하지 않습니다.
function isBypassKey(k) {
  if (k.startsWith('sb_secret_')) return true;
  try {
    const payload = JSON.parse(Buffer.from(k.split('.')[1], 'base64url').toString('utf8'));
    return payload.role === 'service_role';
  } catch {
    return false;
  }
}
if (isBypassKey(key)) fail('SUPABASE_PUBLISHABLE_KEY 에 secret/service_role 키가 들어 있습니다. publishable(anon) 키만 사용하세요.');

const base = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };

// 로그인 전(가입/로그인/토큰 검증)에 쓰는 클라이언트
const anonClient = () => createClient(url, key, base);

// 로그인한 사용자의 토큰을 실어 보내는 클라이언트 → DB가 이 사용자로 인식하고 RLS가 적용됩니다.
const userClient = (accessToken) =>
  createClient(url, key, { ...base, global: { headers: { Authorization: `Bearer ${accessToken}` } } });

module.exports = { anonClient, userClient };
