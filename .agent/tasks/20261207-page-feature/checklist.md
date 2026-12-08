# 체크리스트: 4단계 노션 페이지 기능 구현 및 검증

## 1. 3대 문서 및 스키마·타입 준비
- [x] `plan.md`, `context.md`, `checklist.md` 생성 완료
- [x] `src/types/page.ts` 페이지·블록 도메인 타입 정의
- [x] `src/lib/db/schema.ts`에 `pages`, `page_blocks` 테이블 및 `workspace_id` 인덱스 추가

## 2. 저장소·계층 로직 및 API 구현
- [x] `src/lib/repositories/page-repository.ts` 구현 (`listPages`, `getPageById`, `createPage`, `updatePage`, `deletePage`)
- [x] `workspaceId` 기반 페이지·블록 조회/수정/삭제 격리 검증
- [x] `assertValidParentPage` 순환 참조 방지(자기 자신·자손 페이지 부모 지정 차단) 및 교차 워크스페이스 부모 차단
- [x] 트랜잭션 보호 및 상위 페이지·워크스페이스 삭제 시 연쇄 삭제 구현
- [x] `src/lib/validation/page.ts` 입력 검증 및 `src/lib/api/helpers.ts` 에러 매핑 추가
- [x] `src/app/api/pages/route.ts` 및 `src/app/api/pages/[id]/route.ts` 라우트 핸들러 구현

## 3. 사이드바 문서 트리, 블록 에디터 UI 및 공간 전환 연동
- [x] `src/components/PageTreeSection.tsx` 계층 문서 트리 및 펼침/접힘·하위 페이지 추가·삭제 UI 구현
- [x] `src/components/PageEditor.tsx` 제목·기본 블록 6종(`heading1`/`heading2`, `paragraph`, `bullet_list`, `todo`, `code`, `divider`) 에디터 및 400ms 디바운스 자동 저장(재시도 포함) 구현
- [x] `src/components/WorkspaceSidebar.tsx`에 일정 관리 복귀 버튼 및 `PageTreeSection` 통합
- [x] `src/app/page.tsx` 및 `src/components/ScheduleCrudWorkspace.tsx`에 페이지 목록/활성 페이지 상태, `?pageId` 새로고침 복원, 워크스페이스 전환 시 에디터 상태 초기화 연동

## 4. 오류 처리 및 코드 보안 점검
- [x] 모든 DB 쿼리에 파라미터 바인딩 적용 및 `try-catch`·트랜잭션 보호 확인
- [x] 블록 렌더링 시 `dangerouslySetInnerHTML` 미사용(XSS 안전성) 확인
- [x] 디바운스 타이머 정리로 워크스페이스/페이지 전환 시 교차 저장 레이스 컨디션 차단 확인

## 5. 3대 필수 검증 (`ch04-validation-standards.md`)
- [ ] `tests/unit/db.test.ts` 및 `tests/unit/pages.test.ts` 작성 (CRUD, 격리, 연쇄 삭제, 순환 참조 방지)
- [ ] `tests/e2e/home.spec.ts` 페이지·하위 페이지·자동 저장·공간 전환 격리·연쇄 삭제 시나리오 확장
- [ ] 1. 빌드 검증: `npm run build` 종료 코드 0 통과
- [ ] 2. 테스트 검증: `npm test` 100% 통과 (skip 0건)
- [ ] 3. 화면 출력 검증: `npm run test:e2e` 프로덕션 서버 기반 전체 시나리오 통과 및 콘솔 에러 0건 확인
