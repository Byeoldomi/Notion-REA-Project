import { expect, test } from "@playwright/test";

test.describe("프로덕션 화면 출력 및 워크스페이스 격리·연쇄 삭제 E2E 검증", () => {
  test("메인 화면이 정상 렌더링되고 콘솔 에러 및 페이지 크래시가 없다", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });
    page.on("pageerror", (error) => {
      pageErrors.push(error.message);
    });

    await page.goto("/");

    await expect(
      page.getByRole("heading", { name: "개인용 노션 스타일 일정 관리 앱" })
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "워크스페이스 스위처" })
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "문서 트리" })
    ).toBeVisible();
    await expect(page.getByRole("tablist", { name: "뷰 전환" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "일정 추가" })
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "일정 목록" })
    ).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("/api/health 엔드포인트가 워크스페이스 포함 SQLite 테이블 목록을 반환한다", async ({
    request,
  }) => {
    const response = await request.get("/api/health");
    expect(response.status()).toBe(200);

    const body = await response.json();
    expect(body.status).toBe("ok");
    expect(body.database).toBe("sqlite");
    expect(body.tables).toEqual(
      expect.arrayContaining([
        "app_settings",
        "page_blocks",
        "pages",
        "workspaces",
        "schedules",
        "tags",
        "schedule_tags",
      ])
    );
  });

  test("워크스페이스 전환 격리, 새로고침 유지, 캘린더·상세 메모 패널 및 연쇄 삭제 시나리오를 통과한다", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });
    page.on("pageerror", (error) => {
      pageErrors.push(error.message);
    });

    const ts = Date.now();
    const firstScheduleTitle = `기본공간 일정-${ts}`;
    const firstScheduleMemo = `기본공간 메모-${ts}`;
    const secondWorkspaceName = `개발공간-${ts}`;
    const secondScheduleTitle = `개발공간 일정-${ts}`;
    const secondScheduleMemo = `개발공간 메모-${ts}`;

    await page.goto("/");

    // 다중 공간이 존재하는 환경에서도 삭제 시 자동 복귀 대상(가장 먼저 생성된 첫 번째 공간)을 활성화
    const firstWorkspaceSwitch = page
      .getByRole("list", { name: "워크스페이스 목록" })
      .locator("li")
      .first()
      .getByRole("button")
      .first();
    await firstWorkspaceSwitch.click();

    // 1. 기본 워크스페이스에 일정 1건 등록 및 상세 메모 패널 열기
    await page.getByLabel("일정 제목").fill(firstScheduleTitle);
    await page.getByLabel("상세 메모", { exact: true }).fill(firstScheduleMemo);
    await page.getByRole("button", { name: "일정 추가" }).click();

    await expect(page.getByText(firstScheduleTitle)).toBeVisible();

    await page
      .getByRole("button", { name: `${firstScheduleTitle} 상세 메모 열기` })
      .click();
    await expect(
      page.getByRole("complementary", { name: "일정 상세 메모" })
    ).toBeVisible();

    // 2. 두 번째 워크스페이스 생성 및 자동 전환 -> 첫 번째 공간의 일정과 상세 메모 패널이 격리·초기화됨 확인
    await page.getByLabel("새 워크스페이스 이름").fill(secondWorkspaceName);
    await page.getByRole("button", { name: "워크스페이스 추가" }).click();

    await expect(
      page.getByText(`현재 워크스페이스 · ${secondWorkspaceName}`)
    ).toBeVisible();
    await expect(page.getByText(firstScheduleTitle)).toHaveCount(0);
    await expect(
      page.getByRole("complementary", { name: "일정 상세 메모" })
    ).toHaveCount(0);

    // 3. 두 번째 워크스페이스에 별도 일정 등록 + 캘린더 뷰 전환 확인 + 새로고침 후 유지 확인
    await page.getByLabel("일정 제목").fill(secondScheduleTitle);
    await page.getByLabel("상세 메모", { exact: true }).fill(secondScheduleMemo);
    await page.getByRole("button", { name: "일정 추가" }).click();

    await expect(page.getByText(secondScheduleTitle)).toBeVisible();

    await page.getByRole("tab", { name: "캘린더 뷰" }).click();
    await expect(
      page.getByRole("region", { name: "캘린더 뷰" })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: secondScheduleTitle })
    ).toBeVisible();

    await page.getByRole("tab", { name: "리스트 뷰" }).click();
    await page.reload();

    await expect(
      page.getByText(`현재 워크스페이스 · ${secondWorkspaceName}`)
    ).toBeVisible();
    await expect(page.getByText(secondScheduleTitle)).toBeVisible();
    await expect(page.getByText(firstScheduleTitle)).toHaveCount(0);

    // 4. 두 번째 워크스페이스 삭제 -> 기본 워크스페이스로 자동 전환 및 첫 번째 공간 일정 보존 확인
    await page
      .getByRole("button", { name: `${secondWorkspaceName} 워크스페이스 삭제` })
      .click();

    await expect(
      page.getByRole("button", {
        name: `${secondWorkspaceName} 워크스페이스로 전환`,
      })
    ).toHaveCount(0);
    await expect(page.getByText(secondScheduleTitle)).toHaveCount(0);
    await expect(page.getByText(firstScheduleTitle)).toBeVisible();

    // 5. 테스트 데이터 정리
    await page
      .getByRole("button", { name: `${firstScheduleTitle} 삭제` })
      .click();
    await expect(page.getByText(firstScheduleTitle)).toHaveCount(0);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("문서 계층 생성, 블록 자동 저장·새로고침 유지, 공간 전환 격리 및 연쇄 삭제 시나리오를 통과한다", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });
    page.on("pageerror", (error) => {
      pageErrors.push(error.message);
    });

    const ts = Date.now();
    const firstScheduleTitle = `기본 일정-${ts}`;
    const firstRootTitle = `기본 루트 문서-${ts}`;
    const firstChildTitle = `기본 하위 문서-${ts}`;
    const firstBlockText = `기본 공간 본문-${ts}`;

    const secondWorkspaceName = `문서공간-${ts}`;
    const secondScheduleTitle = `둘째 일정-${ts}`;
    const secondDocTitle = `둘째 공간 문서-${ts}`;
    const secondTodoText = `체크리스트 항목-${ts}`;
    const secondCodeText = `const workspace = "${ts}";`;

    await page.goto("/");

    // 다중 공간이 존재하는 환경에서도 삭제 시 자동 복귀 대상(가장 먼저 생성된 첫 번째 공간)을 활성화
    const firstWorkspaceSwitch = page
      .getByRole("list", { name: "워크스페이스 목록" })
      .locator("li")
      .first()
      .getByRole("button")
      .first();
    await firstWorkspaceSwitch.click();

    // 1. 기본 워크스페이스에 일정 1건 + 부모 페이지 + 하위 페이지 및 블록 작성
    await page.getByLabel("일정 제목").fill(firstScheduleTitle);
    await page.getByRole("button", { name: "일정 추가" }).click();
    await expect(page.getByText(firstScheduleTitle)).toBeVisible();

    await page.getByRole("button", { name: "새 페이지 추가" }).click();
    await expect(
      page.getByRole("region", { name: "문서 에디터" })
    ).toBeVisible();

    await page.getByLabel("페이지 제목").fill(firstRootTitle);
    await page.getByLabel("블록 1 내용").fill(firstBlockText);
    await expect(page.getByTestId("page-save-status")).toHaveText("저장됨", {
      timeout: 5000,
    });

    await page
      .getByRole("button", { name: "하위 페이지 추가", exact: true })
      .click();
    await page.getByLabel("페이지 제목").fill(firstChildTitle);
    await expect(page.getByTestId("page-save-status")).toHaveText("저장됨", {
      timeout: 5000,
    });

    // 사이드바 문서 트리에 부모·자식 문서가 모두 표시되는지 확인
    const docTree = page.getByRole("region", { name: "문서 트리" });
    await expect(docTree.getByText(firstRootTitle)).toBeVisible();
    await expect(docTree.getByText(firstChildTitle)).toBeVisible();

    // 2. 두 번째 워크스페이스 생성 및 전환 -> 첫 번째 공간의 일정·문서 트리·에디터가 완전히 격리·초기화됨 확인
    await page.getByLabel("새 워크스페이스 이름").fill(secondWorkspaceName);
    await page.getByRole("button", { name: "워크스페이스 추가" }).click();

    await expect(
      page.getByText(`현재 워크스페이스 · ${secondWorkspaceName}`)
    ).toBeVisible();
    await expect(page.getByRole("region", { name: "문서 에디터" })).toHaveCount(
      0
    );
    await expect(page.getByText(firstScheduleTitle)).toHaveCount(0);
    await expect(docTree.getByText(firstRootTitle)).toHaveCount(0);

    // 3. 두 번째 워크스페이스에 일정과 문서(체크리스트·코드 블록 포함) 작성 후 새로고침 유지 확인
    await page.getByLabel("일정 제목").fill(secondScheduleTitle);
    await page.getByRole("button", { name: "일정 추가" }).click();
    await expect(page.getByText(secondScheduleTitle)).toBeVisible();

    await page.getByRole("button", { name: "새 페이지 추가" }).click();
    await page.getByLabel("페이지 제목").fill(secondDocTitle);
    await page.getByRole("button", { name: "체크리스트" }).click();
    await page.getByRole("button", { name: "코드" }).click();
    await page.getByLabel("블록 2 내용").fill(secondTodoText);
    await page.getByLabel("블록 3 코드 내용").fill(secondCodeText);
    await expect(page.getByTestId("page-save-status")).toHaveText("저장됨", {
      timeout: 5000,
    });

    await page.reload();

    await expect(
      page.getByText(`현재 워크스페이스 · ${secondWorkspaceName}`)
    ).toBeVisible();
    await expect(page.getByLabel("페이지 제목")).toHaveValue(secondDocTitle);
    await expect(page.getByLabel("블록 2 내용")).toHaveValue(secondTodoText);
    await expect(page.getByLabel("블록 3 코드 내용")).toHaveValue(
      secondCodeText
    );

    await page.getByRole("button", { name: "일정으로 돌아가기" }).click();
    await expect(page.getByText(secondScheduleTitle)).toBeVisible();

    // 4. 두 번째 워크스페이스 삭제 -> 기본 공간으로 자동 전환 및 첫 번째 공간의 일정·문서 보존 확인
    await page
      .getByRole("button", { name: `${secondWorkspaceName} 워크스페이스 삭제` })
      .click();

    await expect(page.getByText(secondScheduleTitle)).toHaveCount(0);
    await expect(docTree.getByText(secondDocTitle)).toHaveCount(0);
    await expect(page.getByText(firstScheduleTitle)).toBeVisible();
    await expect(docTree.getByText(firstRootTitle)).toBeVisible();
    await expect(docTree.getByText(firstChildTitle)).toBeVisible();

    // 5. 상위 페이지 삭제 시 하위 페이지도 연쇄 삭제되고 안전한 기본 화면으로 복귀 확인 + 정리
    await docTree.getByText(firstChildTitle).click();
    await expect(page.getByLabel("페이지 제목")).toHaveValue(firstChildTitle);
    await docTree
      .getByRole("button", { name: `${firstRootTitle} 페이지 삭제` })
      .click();

    await expect(docTree.getByText(firstRootTitle)).toHaveCount(0);
    await expect(docTree.getByText(firstChildTitle)).toHaveCount(0);
    await expect(page.getByRole("region", { name: "문서 에디터" })).toHaveCount(
      0
    );

    await page
      .getByRole("button", { name: `${firstScheduleTitle} 삭제` })
      .click();
    await expect(page.getByText(firstScheduleTitle)).toHaveCount(0);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
