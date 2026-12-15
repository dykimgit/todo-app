# Todo 앱 (로컬 SQLite → Supabase)

내 컴퓨터에서 도는 Todo(할 일) 앱입니다. 처음에는 로컬 SQLite 파일 하나에 저장하도록 만들었고, 이후 Supabase(무료 클라우드 Postgres)로 옮기면서 로그인과 RLS(행 수준 보안)를 붙였습니다.

- 요구사항: [PRD.md](PRD.md)
- 기능: 할 일 추가 / 목록 / 완료 표시 / 삭제, 태그(여러 개, 태그로 필터), 마감일(지난 미완료 항목은 빨간색), 이메일 로그인(Supabase Auth)
- 스택: Node.js, Express, Supabase(Postgres + Auth), 순수 HTML/CSS/JS

## 구조

```
public/            화면(HTML/CSS/JS). 백엔드 /api/... 에만 요청하고 Supabase를 모름
server.js          Express 서버, 로그인 확인, API
db.js              DB 쿼리(백엔드 전용)
supabase.js        Supabase 클라이언트 생성(백엔드 전용, publishable 키만 허용)
supabase/schema.sql  표, RLS 정책, 함수
test/rls-check.mjs   RLS 자동 검사 (npm run check:rls)
screenshots/       작동 화면 캡처
```

화면 → 백엔드 API → Supabase 순서로만 접근합니다. 백엔드는 로그인한 사용자의 토큰으로 Supabase를 호출하므로 RLS가 실제로 적용되고, RLS를 우회하는 secret(service_role) 키는 쓰지 않습니다.

## 실행 방법 (Supabase 버전, 현재 `main`)

1. Supabase 프로젝트를 만들고, SQL Editor에서 [supabase/schema.sql](supabase/schema.sql) 전체를 실행합니다.
2. `.env.example`을 `.env`로 복사하고 값을 채웁니다. (`.env`는 Git에 올라가지 않습니다.)
   ```
   PORT=3100
   SUPABASE_URL=https://<프로젝트>.supabase.co
   SUPABASE_PUBLISHABLE_KEY=<publishable(anon) 키>
   ```
3. 개발 중에는 Authentication → Providers → Email 에서 "Confirm email"을 끄면 메일 없이 가입됩니다.
4. 실행:
   ```
   npm install
   npm start
   ```
   브라우저에서 http://localhost:3100 을 엽니다.

## 로컬 SQLite 버전

클라우드로 옮기기 전의 로컬 DB 버전은 태그 [`v1-sqlite`](../../tree/v1-sqlite)에 있습니다. 데이터는 로컬 파일 `todo.db` 하나에 저장되고 로그인은 없습니다.

```
git checkout v1-sqlite
npm install
node server.js        # PORT 기본값은 .env 의 3100 → 다른 앱과 겹치면 PORT=3101 처럼 지정
```

## 작동 화면

### 1) 로컬 DB (SQLite) — `localhost:3101`

데이터는 로컬 파일 `todo.db`에 저장됩니다.

| 순서 | 장면 | 캡처 |
|---|---|---|
| 1 | 빈 화면에서 시작 | ![로컬 빈 화면](screenshots/1.png) |
| 2 | 할 일 추가 (태그, 마감일, 지난 마감은 빨간색) | ![로컬 추가](screenshots/2.png) |
| 3 | 완료 표시 (체크) | ![로컬 완료](screenshots/3.png) |
| 4 | 삭제 | ![로컬 삭제](screenshots/4.png) |
| 5 | 서버를 끄면 화면이 연결되지 않음 | ![로컬 서버 종료](screenshots/5.png) |
| 6 | 서버를 다시 켠 뒤에도 할 일이 남아 있음 | ![로컬 재시작 후](screenshots/6.png) |
| 7 | 로컬 DB 파일 `todo.db` | ![todo.db](screenshots/7.png) |

### 2) Supabase (클라우드) — `localhost:3100`

로그인한 사용자의 할 일이 Supabase Postgres에 저장됩니다.

| 순서 | 장면 | 캡처 |
|---|---|---|
| 8 | 로그인 후 빈 화면 (로그인한 이메일 표시) | ![Supabase 시작](screenshots/8.png) |
| 9 | 할 일 추가 (태그, 마감일) | ![Supabase 추가](screenshots/9.png) |
| 10 | 완료 표시와 삭제 | ![Supabase 완료·삭제](screenshots/10.png) |
| 11 | 서버를 끄면 화면이 연결되지 않음 | ![Supabase 서버 종료](screenshots/11.png) |
| 12 | 서버를 다시 켠 뒤에도 할 일과 완료 상태가 남아 있음 | ![Supabase 재시작 후](screenshots/12.png) |
| 13 | Supabase Table Editor의 `todos` (소유자 `user_id` 열, RLS policies 4개) | ![Table Editor](screenshots/13.png) |

### 3) RLS 확인

| 순서 | 장면 | 캡처 |
|---|---|---|
| 14 | `npm run check:rls` 결과: 모두 PASS | ![RLS 검사](screenshots/14.png) |
| 15 | A 계정 목록에 A의 할 일이 있음 | ![A 목록](screenshots/15.png) |
| 16 | B 계정으로 로그인해 콘솔에서 A의 할 일 id로 `DELETE` 요청 → 404, B 목록은 비어 있음 | ![B가 A의 할 일 삭제 시도 → 404](screenshots/16.png) |
| 17 | 다시 A로 로그인하면 할 일이 그대로 있음 | ![A 그대로](screenshots/17.png) |

## 확인 기록

- 클라우드 전환 확인: 로컬 SQLite 코드를 Supabase로 바꾼 뒤, 서버를 껐다 켜도 할 일과 완료 상태가 그대로 남았고(캡처 11~12), Supabase Table Editor에서 `todos` 행과 소유자 `user_id`가 저장된 것을 확인했습니다(캡처 13).
- RLS 확인: B 계정으로 A의 할 일 id에 `DELETE` 요청을 보내자 404가 나왔고 A의 할 일은 그대로였으며(캡처 16~17), 자동 검사 `npm run check:rls`도 모두 PASS였습니다(캡처 14).

## 보안 메모

- Supabase 접속 정보와 키는 `.env`에만 두고, 백엔드에서만 사용합니다. 화면 코드에는 키가 없습니다.
- 로그인 토큰은 httpOnly 쿠키에만 있어 화면의 JS가 읽을 수 없습니다.
- 모든 표에 RLS를 켰고, 로그인한 사용자는 자기 행만 조회·추가·수정·삭제할 수 있습니다.
- `.env`, `todo.db`(와 보조 파일), `node_modules`는 `.gitignore`에 들어 있습니다.
