# 작업 계획서: 노션 워크스페이스 기능 분석 반영 및 일정 관리 앱 확장

## 1. 작업 목표 및 완료 기준
- REA(Reverse Engineer Anything)를 통해 분석한 노션 데스크톱 앱(`app.asar`)의 워크스페이스 및 로컬 SQLite 격리 구조를 참고하여, 1인 전용 로컬 일정 관리 앱에 다중 워크스페이스(공간 분리) 기능과 3단계 뷰/필터/상세 메모 기능을 구현합니다.
- 모든 일정과 태그는 소속 워크스페이스(`workspaceId`)에 종속되어 공간 간 데이터가 절대 섞이지 않도록 격리합니다.
- 워크스페이스 삭제 시 하위 일정·상세 메모·태그·연결 정보가 고아 데이터 없이 연쇄 삭제(Cascade Delete)되며, 마지막 1개 남은 기본 워크스페이스는 삭제가 차단됩니다.
- 빌드(`npm run build`), 단위 테스트(`npm test`), 프로덕션 서버 기반 E2E 테스트(`npm run test:e2e`)를 모두 100% 통과합니다.

## 2. 구현 범위 및 제외 범위
### 구현 범위
- **워크스페이스 관리**: 생성·전환·이름 변경·삭제 CRUD, 최초 실행 시 기본 워크스페이스(`일상`) 자동 생성, 활성 워크스페이스(`active_workspace_id`) DB 영속화.
- **데이터 격리 및 연쇄 삭제**: `workspaces`, `app_settings` 테이블 추가, `schedules` 및 `tags`에 `workspace_id` 외래 키(`ON DELETE CASCADE`) 및 복합 인덱스 적용, 기존 `data/schedule.db` 자동 마이그레이션.
- **사이드바 및 상태 초기화**: 좌측 사이드바 노션 스타일 워크스페이스 스위처(이니셜 배지, 공간 전환, 이름 수정, 삭제, 추가) 구현 및 공간 전환 시 필터·검색·상세 메모 패널·편집 상태 즉시 초기화.
- **3단계 뷰 및 사용성**: 리스트 뷰 / 월간 캘린더 뷰 전환, 완료 상태·태그·키워드 필터링, 우측 일정 상세 메모 패널 구현.

### 제외 범위
- 회원가입, 로그인, 다중 사용자 초대, 접근 제어 목록(ACL), 외부 클라우드 서버 동기화, CRDT 실시간 협업 기능.

## 3. 생성·수정 예정 파일 목록 및 작업 순서
1. **타입·스키마·검증**
   - 수정: `src/types/schedule.ts`
   - 수정: `src/lib/db/schema.ts`
   - 수정: `src/lib/validation/schedule.ts`
2. **리포지토리 계층**
   - 생성: `src/lib/repositories/workspace-repository.ts`
   - 수정: `src/lib/repositories/tag-repository.ts`
   - 수정: `src/lib/repositories/schedule-repository.ts`
3. **API 라우트 계층**
   - 생성: `src/app/api/workspaces/route.ts`
   - 생성: `src/app/api/workspaces/[id]/route.ts`
   - 생성: `src/app/api/workspaces/active/route.ts`
   - 수정: `src/app/api/schedules/route.ts`
   - 수정: `src/app/api/schedules/[id]/route.ts`
   - 수정: `src/app/api/tags/route.ts`
   - 수정: `src/app/api/tags/[id]/route.ts`
4. **UI 컴포넌트 및 페이지**
   - 수정: `src/app/page.tsx`
   - 생성: `src/components/WorkspaceSidebar.tsx`
   - 생성: `src/components/CalendarView.tsx`
   - 생성: `src/components/ScheduleDetailPanel.tsx`
   - 수정: `src/components/ScheduleCrudWorkspace.tsx`
5. **테스트 및 검증**
   - 수정: `tests/unit/db.test.ts`
   - 수정: `tests/unit/repositories.test.ts`
   - 수정: `tests/e2e/home.spec.ts`
