"use strict";

function runPortfolioTests() {
  // 실제 화면 목록(INITIAL_PROJECTS)과 분리된 검증 전용 샘플 데이터
  const TEST_PROJECTS = [
    new Project({
      title: "Study Planner",
      description: "JavaScript 기반 할 일 관리 웹앱",
      year: 2026,
      tags: ["JavaScript", "Web", "Frontend"],
    }),
    new Project({
      title: "Algorithm Visualizer",
      description: "자료구조 및 정렬 알고리즘 시각화 도구",
      year: 2026,
      tags: ["Algorithm", "JavaScript"],
    }),
  ];

  const results = [];

  function record(category, caseName, passed, detail) {
    results.push({
      구분: category,
      검증사례: caseName,
      결과: passed ? "PASS" : "FAIL",
      확인내용: detail,
    });
  }

  // 1. 정상 동작: 태그 필터링 및 키워드 검색
  {
    const catalog = new ProjectCatalog(TEST_PROJECTS);
    const jsOnly = catalog.query({ tag: "JavaScript" });
    const algoOnly = catalog.query({ keyword: "시각화" });

    record(
      "정상 동작",
      "태그 필터 및 키워드 검색",
      jsOnly.length === 2 && algoOnly.length === 1 && algoOnly[0].title === "Algorithm Visualizer",
      `JavaScript 태그 ${jsOnly.length}건, '시각화' 검색 결과: ${algoOnly[0]?.title}`
    );
  }

  // 2. 정상 동작: 연도별·제목별 정렬
  {
    const p1 = new Project({ title: "Beta", description: "설명1", year: 2024, tags: ["C"] });
    const p2 = new Project({ title: "Alpha", description: "설명2", year: 2026, tags: ["Python"] });
    const catalog = new ProjectCatalog([p1, p2]);

    const newest = catalog.query({ sortOrder: "newest" }).map((p) => p.title);
    const oldest = catalog.query({ sortOrder: "oldest" }).map((p) => p.title);
    const byTitle = catalog.query({ sortOrder: "title" }).map((p) => p.title);

    record(
      "정상 동작",
      "정렬 기준 변경(최신/오래된/제목순)",
      newest[0] === "Alpha" && oldest[0] === "Beta" && byTitle[0] === "Alpha",
      `최신순:[${newest}], 오래된순:[${oldest}], 제목순:[${byTitle}]`
    );
  }

  // 3. 경계·예외 상황: 빈 제목 및 빈 설명 등록 거부
  {
    let errorMsg = "";
    try {
      new Project({ title: "   ", description: "정상 설명", year: 2026 });
    } catch (e) {
      errorMsg = e.message;
    }

    record(
      "경계·예외",
      "공백 제목 입력 거부",
      errorMsg.includes("제목"),
      `예외 차단 메시지: "${errorMsg}"`
    );
  }

  // 4. 경계·예외 상황: 연도 범위 이탈 및 잘못된 URL 형식 거부
  {
    let yearErr = "";
    let urlErr = "";
    try {
      new Project({ title: "Test", description: "Desc", year: 1998 });
    } catch (e) {
      yearErr = e.message;
    }
    try {
      new Project({ title: "Test", description: "Desc", year: 2026, githubUrl: "ftp://bad.url" });
    } catch (e) {
      urlErr = e.message;
    }

    record(
      "경계·예외",
      "연도 범위(2000~2030) 및 URL 형식 위반 거부",
      yearErr.includes("2000~2030") && urlErr.includes("http"),
      `연도 오류: "${yearErr}" / URL 오류: "${urlErr}"`
    );
  }

  // 5. 경계·예외 상황: 중복 프로젝트 제목 등록 거부 및 기존 목록 유지
  {
    const catalog = new ProjectCatalog(TEST_PROJECTS);
    let dupErr = "";
    try {
      catalog.add(
        new Project({
          title: "study planner", // 대소문자만 다른 중복 제목
          description: "중복 등록 시도",
          year: 2026,
        })
      );
    } catch (e) {
      dupErr = e.message;
    }

    record(
      "경계·예외",
      "중복 제목 등록 거부 및 기존 개수 유지",
      dupErr.includes("이미 등록된") && catalog.count() === 2,
      `차단 메시지: "${dupErr}" / 현재 유지 개수: ${catalog.count()}건`
    );
  }

  // 6. 상태 유지: 잘못된 정렬 기준 요청 시 기존 유효 상태 유지 & 필터 해제 시 복원
  {
    const state = new FilterState();
    state.setTag("Algorithm");
    state.setSortOrder("oldest");

    let sortErr = "";
    try {
      state.setSortOrder("invalid_order");
    } catch (e) {
      sortErr = e.message;
    }

    const preserved = state.getCriteria().sortOrder === "oldest";
    state.reset();
    const restored = state.getCriteria().tag === "ALL" && state.getCriteria().sortOrder === "newest";

    record(
      "상태 유지",
      "잘못된 변경 거부 후 상태 보존 및 초기화 복원",
      Boolean(sortErr) && preserved && restored,
      `오류 후 기존 정렬 유지(${preserved}), reset() 복원(${restored})`
    );
  }

  // 7. 상태 유지: 외부 배열 조작(pop)으로부터 내부 컬렉션 캡슐화 보호
  {
    const catalog = new ProjectCatalog(TEST_PROJECTS);
    const leakedList = catalog.getAll();
    leakedList.pop();

    const firstProject = catalog.getAll()[0];
    const leakedTags = firstProject.tags;
    leakedTags.push("HACKED");

    record(
      "상태 유지",
      "방어적 복사를 통한 캡슐화 무결성 보호",
      catalog.count() === 2 && !firstProject.hasTag("HACKED"),
      `외부 pop() 후 카탈로그 개수: ${catalog.count()}건, 외부 push() 후 태그 오염 여부: false`
    );
  }

  // 8. 확장·변경: 새 프로젝트 추가 시 태그 목록 및 검색 자동 연동
  {
    const catalog = new ProjectCatalog(TEST_PROJECTS);
    catalog.add(
      new Project({
        title: "유정 텍스트 마이닝 분석기",
        description: "선형 조사법 해시 테이블 기반 단어 빈도 분석 및 워드클라우드 생성",
        year: 2026,
        tags: ["Python", "DataStructure"],
      })
    );

    const tags = catalog.getAvailableTags();
    const pythonProjects = catalog.query({ tag: "Python" });

    record(
      "확장·변경",
      "신규 프로젝트 추가 시 태그 및 필터 자동 확장",
      catalog.count() === 3 && tags.includes("Python") && pythonProjects.length === 1,
      `전체 ${catalog.count()}건, 자동 생성된 태그 목록: [${tags.join(", ")}]`
    );
  }

  console.group("=== 포트폴리오 OOP 설계 동작 검증 결과 ===");
  console.table(results);
  console.groupEnd();
  return results;
}

document.addEventListener("DOMContentLoaded", () => {
  runPortfolioTests();
});
