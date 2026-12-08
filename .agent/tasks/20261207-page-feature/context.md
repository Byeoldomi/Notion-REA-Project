# 맥락 노트: 노션 페이지 기능 REA 정적 분석 및 기술 의사결정

## 1. 작업 배경 및 사용자 요구사항
- `ch01-project-overview.md`, `ch03-process.md`, `ch04-validation-standards.md` 및 `schedule-app-manual.md` 규칙에 따라 노션 데스크톱 앱(`app.asar`)의 페이지 기능을 REA로 정적 분석하고, 현재 3단계까지 구현된 개인용 노션 스타일 일정 관리 앱에 계층형 문서(페이지)·블록 에디터·자동 저장 기능을 확장합니다.

## 2. 열람한 매뉴얼 챕터
- `e:\Notion REA Project\.agents\docs\ch01-project-overview.md`: 1인 전용 로컬 앱 제약, `workspaceId` 격리, `parentPageId` 계층 및 순환 참조 방지 원칙, MVP 범위.
- `e:\Notion REA Project\.agents\docs\ch02-env-rea.md`: REA 분석 시 원본 코드 복제 금지 및 설계 구조 참고 원칙.
- `e:\Notion REA Project\.agents\docs\ch03-process.md`: 4단계 세부 절차(4-1 REA 정적 분석 -> 4-2 저장소·계층 로직 -> 4-3 사이드바 트리·블록 에디터 -> 4-4 공간 전환 연동) 및 5단계 3대 검증.
- `e:\Notion REA Project\.agents\docs\ch04-validation-standards.md`: 빌드, 단위 테스트(격리·연쇄 삭제·순환 참조 방어), 프로덕션 브라우저 화면 출력 및 새로고침 유지·연쇄 삭제 시나리오 검증 기준.
- `e:\Notion REA Project\.agents\docs\architecture.md`: Next.js App Router + `node:sqlite`(WAL, FK) + 고대비 흑백 모노크롬/Pretendard 설계 원칙.
- `e:\Notion REA Project\.agents\rules\schedule-app-manual.md`: 큰 작업 3대 문서 생성, 오류 처리/보안/격리 점검 규칙.

## 3. REA 정적 분석 참고 내용 (`app.asar`)
- 대상: `C:\Users\rente\AppData\Local\Programs\Notion\resources\app.asar` (SHA-256: `a1ddc48a19f3e0f9876dff8880f1736e8829c6fb31260219e36392592f630160`)
- REA 도구(`open_binary`, `inspect_artifact`, `inspect_analysis_view`, `extract_artifact`)로 번들을 확인한 결과:
  1. `.webpack/main/index.js`: 최상위 상태에 `currentSpaceId`와 `currentPageId`를 분리 보관하며, `/new` 라우트에서 `{ spaceId, type, id, recordType }` 파라미터로 신규 페이지를 생성합니다. 본문은 `block_id` 기반 블록 배열/트리 구조(`enforce_root_block_id_exist`, `crdt_migration_skip_list.block_ids`)를 사용합니다. 멀티유저 CRDT·권한·클라우드 동기화는 제외하고 1인 로컬용 SQLite `pages` + `page_blocks` 구조로 경량화합니다.
  2. `.webpack/renderer/tabs/index.js`: `windowSidebarState`(`isExpanded`, `shouldShowSidebar`, `workspaceName`, `workspaceIcon`), `pageTitlePlaceholderTextColor`(`rgba(55, 53, 47, 0.15)`), 그리고 연속 입력을 묶어 저장하는 디바운스(debounce) 패턴을 사용합니다. 이를 참고해 사이드바 문서 트리 펼침/접힘 상태, `'제목 없음'` 플레이스홀더, 400ms 디바운스 자동 저장을 구현합니다.
  3. `.webpack/main/SqliteServer.js`: SQL 파라미터 바인딩과 PRAGMA 보호를 적용합니다. 본 앱도 `node:sqlite`에서 모든 SQL에 파라미터 바인딩과 `PRAGMA foreign_keys = ON`을 유지합니다.

## 4. 기술적 의사결정 및 주의사항
- **계층형 페이지 및 블록 테이블 설계**: `pages` 테이블은 `workspace_id`(CASCADE)와 자기 참조 외래 키 `parent_page_id`(CASCADE)를 가집니다. `page_blocks` 테이블은 `page_id`(CASCADE)와 `workspace_id`(CASCADE)를 함께 저장해 공간 격리와 연쇄 삭제를 이중으로 보장합니다.
- **순환 참조 방어**: `assertValidParentPage`에서 자기 자신 지정 차단, 타 워크스페이스 부모 지정 차단, 그리고 조상 체인을 루트까지 순회(visited Set으로 무한 루프 방어)해 자신의 하위 페이지를 부모로 지정하는 순환 참조를 차단합니다.
- **URL `?pageId` 연동 및 새로고침 유지**: 페이지 선택 시 `window.history.replaceState`로 `/?pageId=<id>`를 동기화하고 `src/app/page.tsx` SSR 시 `searchParams.pageId`가 현재 활성 `workspaceId` 소속이면 `initialActivePage`를 복원합니다. 공간 전환·삭제 시에는 즉시 `?pageId`를 제거해 이전 공간의 에디터 상태가 남지 않도록 합니다.
- **디바운스 자동 저장 안전성**: `page.id`나 `workspaceId`가 변경되면 대기 중인 타이머를 즉시 `clearTimeout`하여 공간 전환 레이스 컨디션을 차단하고, 저장 실패 시 작성 중인 로컬 상태를 보존한 채 오류 알림과 재시도 버튼을 제공합니다.
- **XSS 방어**: 모든 페이지 제목과 블록 본문은 `dangerouslySetInnerHTML` 없이 순수 React 텍스트/입력 요소로 렌더링합니다.
