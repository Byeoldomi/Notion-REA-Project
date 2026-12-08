# 맥락 노트: 노션 워크스페이스 REA 분석 및 기술 의사결정

## 1. 작업 배경 및 사용자 요구사항
- `ch01-project-overview.md`, `ch03-process.md`, `ch04-validation-standards.md` 및 `schedule-app-manual.md` 규칙에 따라 노션 데스크톱 앱의 워크스페이스 구조를 정적 분석하고, 현재 2단계까지 구현된 개인용 일정 관리 앱에 워크스페이스 격리·전환·연쇄 삭제 및 3단계 뷰/필터/상세 메모 기능을 통합합니다.

## 2. 열람한 매뉴얼 챕터
- `e:\Notion REA Project\.agents\docs\ch01-project-overview.md`: 1인 전용 로컬 제약, `workspaceId` 격리 및 인덱싱 원칙, 협업/ACL 제외.
- `e:\Notion REA Project\.agents\docs\ch02-env-rea.md`: Node.js v24.22.1 및 REA 활용 시 원본 복제 금지 원칙.
- `e:\Notion REA Project\.agents\docs\ch03-process.md`: 1~4단계 실행 흐름(정적 분석 -> 스키마/CRUD/연쇄 삭제 -> 스위처/뷰 전환/상태 초기화 -> 3대 필수 검증).
- `e:\Notion REA Project\.agents\docs\ch04-validation-standards.md`: 빌드, 단위 테스트(격리·연쇄 삭제·최소 공간 보호), 프로덕션 브라우저 시나리오 검증 기준.
- `e:\Notion REA Project\.agents\docs\architecture.md`: Next.js App Router + `node:sqlite`(WAL, FK) + 고대비 흑백 모노크롬/Pretendard 설계.

## 3. REA 정적 분석 참고 내용 (`app.asar`)
- 대상: `C:\Users\rente\AppData\Local\Programs\Notion\resources\app.asar` (SHA-256: `a1ddc48a19f3e0f9876dff8880f1736e8829c6fb31260219e36392592f630160`)
- REA 도구(`open_binary`, `inspect_artifact`, `analyze_javascript_application`, `extract_artifact`)로 주요 번들을 확인한 결과:
  1. `.webpack/main/index.js`: `appStoreState`에서 `currentSpaceId`, `currentPageId`를 최상위 상태로 추적하며, 멀티유저 환경에서는 `currentUserId:currentSpaceId` 복합 키와 게스트/권한/CRDT 동기화를 사용합니다. 본 앱에서는 단일 사용자 환경에 맞게 계정/권한/동기화를 제거하고 `workspaces` + `app_settings(active_workspace_id)` 구조로 단순화합니다.
  2. `.webpack/renderer/tabs/index.js`: `windowSidebarState`가 `workspaceName`, `workspaceIcon`(없을 시 이름 첫 글자 `[...workspaceName][0]` 폴백), `isExpanded`를 참조해 사이드바 상단 워크스페이스 스위처를 렌더링합니다. 이를 참고해 좌측 사이드바 상단에 이니셜 배지 기반 워크스페이스 스위처를 구현합니다.
  3. `.webpack/main/SqliteServer.js`: 비인가 `PRAGMA` 및 NUL 바이트 차단과 SQL 파라미터 바인딩을 적용해 로컬 SQLite를 보호합니다. 본 앱도 `node:sqlite`에서 모든 SQL에 파라미터 바인딩을 사용하고 `PRAGMA foreign_keys = ON`을 유지합니다.

## 4. 기존 파일 구조 및 기술적 의사결정
- 기존 `data/schedule.db`에는 `schedules`, `tags`, `schedule_tags`가 `workspace_id` 없이 존재할 수 있으므로, `initializeSchema`에서 `PRAGMA table_info`를 점검해 컬럼이 누락된 기존 DB를 트랜잭션으로 안전하게 마이그레이션합니다(기존 데이터는 기본 워크스페이스 `ws-default` / `일상`으로 이관).
- `tags` 테이블의 `UNIQUE` 제약은 전역 `name`에서 `UNIQUE(workspace_id, name)`으로 변경해 서로 다른 워크스페이스에서 같은 태그명을 독립적으로 사용할 수 있도록 합니다.
- 일정 생성/수정 시 `schedule_tags`에 태그를 연결할 때도 `tags.workspace_id = schedule.workspace_id` 조건을 검증하여 타 공간 태그가 연결되는 데이터 오염을 원천 차단합니다.
- 활성 워크스페이스는 SQLite `app_settings` 테이블에 저장하여 `page.tsx` SSR 시점과 새로고침(`page.reload()`) 이후에도 동일한 공간이 유지되도록 합니다.

## 5. 트러블슈팅 기록
- **기존 빌드 디렉터리 권한 오류 (`EPERM: mkdir .next-build\types`)**: Windows 환경에서 첫 `npm run build` 실행 시 일시적 `EPERM` 오류가 발생하여 재실행으로 정상 빌드(종료 코드 0)를 확인했습니다.
- **Playwright 포트 3000 충돌 및 바인딩 보완**: 기존 2단계 실행 프로세스(PID 14512)가 IPv6(`::`) 3000번 포트를 점유하고 있어 종료 후 `playwright.config.ts`에 `--hostname 127.0.0.1`을 명시하여 프로덕션 서버 기반 E2E 검증이 일관되게 동작하도록 수정했습니다.
- **E2E 선택자 모호성 해결**: `getByLabel("상세 메모")`가 입력창과 카드 버튼의 `aria-label`에 동시 매칭되는 엄격 모드 위반을 `{ exact: true }` 옵션으로 해결했습니다.
