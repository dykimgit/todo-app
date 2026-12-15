[무엇] 내 컴퓨터에서 도는 Todo(할 일) 앱.
[기본 기능(CRUD)] 할 일 추가 / 목록 보기 / 완료 표시 / 삭제
[저장] 데이터는 내 컴퓨터의 무료 DB에 저장(껐다 켜도 남기)
[추가 기능] 태그(할 일 하나에 여러 개, 태그로 필터) / 마감일(선택 입력, 지난 미완료 항목은 빨간색 표시, 마감 가까운 순 정렬)
[규칙] 무료 도구만. 비밀값은 .env로.
       (로그인 같은 걸 넣는다면 직접 만들지 말고 검증된 라이브러리로.)

## DB 구조 (SQLite, todo.db)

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
