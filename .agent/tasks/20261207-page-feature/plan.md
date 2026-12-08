# 작업 계획서: 4단계 노션 페이지 기능 REA 분석 반영 및 문서 관리 확장

## 1. 작업 목표 및 완료 기준
- REA(Reverse Engineer Anything) 정적 분석으로 도출한 노션의 페이지·블록·사이드바 트리·디바운스 자동 저장 구조를 개인용 1인 로컬 일정·문서 관리 앱에 경량화하여 통합합니다.
- 모든 문서는 `workspaceId` 기준으로 철저히 격리되며, 부모-자식 하위 페이지 계층 트리, 기본 블록(제목·본문·글머리 기호·체크리스트·코드·구분선) 편집 및 400ms 디바운스 자동 저장, 순환 참조 방지, 연쇄 삭제를 완비합니다.
- 완료 기준: `npm run build`, `npm test`, `npm run test:e2e`(프로덕션 서버 기반 Playwright 화면 출력 검증) 3대 필수 검증을 모두 오류 없이 통과합니다.

## 2. 구현 범위 및 제외 범위
### 구현 범위
- `pages` 및 `page_blocks` SQLite 테이블·인덱스 확장 (`ON DELETE CASCADE` 및 `workspace_id` 인덱싱)
- 페이지·블록 CRUD, `parentPageId` 계층 관리, 순환 참조 방지, 트랜잭션 기반 연쇄 삭제 리포지토리 및 API 라우트(`/api/pages`, `/api/pages/[id]`)
- 좌측 사이드바 문서 계층 트리(`PageTreeSection`) 및 펼침/접힘 상태 관리
- 본문 블록 에디터(`PageEditor`) 및 디바운스 자동 저장(실패 시 재시도 및 오류 알림 포함)
- 워크스페이스 전환·생성·삭제 시 열려 있던 문서 에디터 상태 초기화 및 안전한 기본 화면 복귀

### 제외 범위
- 다중 사용자 초대, ACL(접근 제어 목록), 실시간 동시 편집(CRDT), 외부 클라우드 서버 동기화, 외부 공개 웹 게시 기능

## 3. 생성·수정 예정 파일 목록 및 작업 순서
1. **3대 문서 작성**: `.agent/tasks/20261207-page-feature/{plan.md, context.md, checklist.md}`
2. **도메인 타입 및 DB 스키마**:
   - 생성: `src/types/page.ts`
   - 수정: `src/lib/db/schema.ts`
3. **리포지토리, 검증 및 API 라우트**:
   - 생성: `src/lib/repositories/page-repository.ts`
   - 생성: `src/lib/validation/page.ts`
   - 수정: `src/lib/api/helpers.ts`
   - 생성: `src/app/api/pages/route.ts`, `src/app/api/pages/[id]/route.ts`
4. **UI 컴포넌트 및 공간 전환 연동**:
   - 생성: `src/components/PageTreeSection.tsx`, `src/components/PageEditor.tsx`
   - 수정: `src/components/WorkspaceSidebar.tsx`, `src/app/page.tsx`, `src/components/ScheduleCrudWorkspace.tsx`
5. **테스트 및 최종 검증**:
   - 수정: `tests/unit/db.test.ts`, `tests/e2e/home.spec.ts`
   - 생성: `tests/unit/pages.test.ts`
