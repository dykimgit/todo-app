[무엇] 내 컴퓨터에서 도는 Todo(할 일) 앱.
[기본 기능(CRUD)] 할 일 추가 / 목록 보기 / 완료 표시 / 삭제
[저장] 데이터는 Supabase(무료 클라우드 Postgres)에 저장(껐다 켜도 남기). 처음엔 로컬 SQLite로 만들었다가 Supabase로 옮김.
[로그인] Supabase Auth(이메일+비밀번호). 직접 만들지 않고 검증된 서비스 사용. 할 일마다 소유 사용자(user_id)를 기록하고,
         RLS 정책으로 로그인한 사용자가 자기 할 일만 조회·추가·수정·삭제할 수 있다.
[구조 규칙] 화면은 백엔드 API(/api/...)에만 요청. Supabase 접근과 키는 백엔드에만 있음.
         백엔드는 로그인한 사용자의 토큰으로 Supabase를 호출(RLS 적용). RLS를 우회하는 secret(service_role) 키는 쓰지 않음.
         토큰은 httpOnly 쿠키로만 보관. 스키마와 RLS 정책은 supabase/schema.sql.
[추가 기능] 태그(할 일 하나에 여러 개, 태그로 필터) / 마감일(선택 입력, 지난 미완료 항목은 빨간색 표시, 마감 가까운 순 정렬)
[규칙] 무료 도구만. 비밀값은 .env로.
       (로그인 같은 걸 넣는다면 직접 만들지 말고 검증된 라이브러리로.)

## DB 구조 (Supabase Postgres, supabase/schema.sql)

아래 그림은 핵심 열만 나타낸다. 실제 Postgres에서는 `todos`와 `tags`에 소유자 열 `user_id`(→ `auth.users`)가 더 있고, 태그 이름은 사용자별로 중복되지 않는다(`unique(user_id, name)`).

```mermaid
erDiagram
  TODOS ||--o{ TODO_TAGS : has
  TAGS ||--o{ TODO_TAGS : used_in
  TODOS {
    INTEGER id PK
    TEXT title "NOT NULL"
    INTEGER is_done "0 or 1"
    TEXT due_date "YYYY-MM-DD, optional"
    TEXT created_at
    TEXT completed_at "optional"
  }
  TAGS {
    INTEGER id PK
    TEXT name "UNIQUE"
  }
  TODO_TAGS {
    INTEGER todo_id PK,FK
    INTEGER tag_id PK,FK
  }
```

- `todos`: 할 일 본체. `due_date`는 비워 둘 수 있다.
- `tags`: 태그 이름 목록(중복 불가).
- `todo_tags`: 할 일과 태그를 잇는 연결 표(다대다). 할 일이나 태그가 지워지면 연결 행도 함께 지워진다.
