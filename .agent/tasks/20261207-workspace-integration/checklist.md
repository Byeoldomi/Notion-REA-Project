# 작업 체크리스트: 노션 워크스페이스 적용 및 일정 관리 앱 완성

## 1. 사전 준비 및 3대 문서
- [x] REA 정적 분석 및 기존 코드/문서 열람 완료
- [x] `plan.md`, `context.md`, `checklist.md` 생성 완료

## 2. 데이터 모델, 스키마, 검증, 리포지토리 (2단계)
- [x] `src/types/schedule.ts`에 `Workspace`, `workspaceId` 필드 반영
- [x] `src/lib/db/schema.ts`에 `workspaces`, `app_settings`, `workspace_id` 외래 키(`ON DELETE CASCADE`), 인덱스 및 구 스키마 자동 마이그레이션 구현
- [x] `src/lib/validation/schedule.ts`에 워크스페이스 생성/수정 및 `workspaceId` 입력 검증 추가
- [x] `src/lib/repositories/workspace-repository.ts` 구현 (기본 공간 자동 생성, CRUD, 활성 전환, 연쇄 삭제 및 마지막 1개 삭제 차단)
- [x] `src/lib/repositories/tag-repository.ts` 및 `src/lib/repositories/schedule-repository.ts`에 `workspaceId` 기반 완전 격리 적용

## 3. API 라우트 및 UI 구현 (2~3단계)
- [x] `/api/workspaces`, `/api/workspaces/[id]`, `/api/workspaces/active` 라우트 구현
- [x] `/api/schedules*`, `/api/tags*` 라우트에 `workspaceId` 격리 및 오류 처리 적용
- [x] `src/app/page.tsx` SSR에서 활성 워크스페이스 기준 초기 데이터 로드
- [x] 좌측 사이드바 워크스페이스 스위처(생성·전환·이름 변경·삭제·마지막 공간 보호) 구현
- [x] 워크스페이스 전환 시 필터·검색·상세 메모 패널·편집 상태 즉시 초기화 구현
- [x] 리스트 뷰 / 월간 캘린더 뷰 전환, 상태·태그·검색 필터, 우측 일정 상세 메모 패널 구현

## 4. 오류 처리 및 코드 보안 점검
- [x] DB/네트워크 `try-catch` 및 빈 제목/잘못된 날짜/존재하지 않는 ID 방어 로직 점검
- [x] `dangerouslySetInnerHTML` 미사용(XSS 방지), SQL 파라미터 바인딩 확인, 외부 네트워크 요청 및 하드코딩 점검

## 5. 3대 필수 검증 (4단계)
- [x] `npm run typecheck` 통과 (종료 코드 0)
- [x] `npm run build` 통과 (종료 코드 0)
- [x] `npm test` 통과 (격리·연쇄 삭제·최소 공간 보호 포함 100% 통과, skip 0건)
- [x] `npm run test:e2e` 통과 (프로덕션 서버 기준 콘솔 에러 0건, 전환/격리/새로고침/연쇄 삭제 시나리오 통과)
