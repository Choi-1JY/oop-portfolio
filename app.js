"use strict";

/**
 * 1. Project
 * - 책임: 개별 프로젝트의 정보(상태)를 캡슐화하고, 생성 시점부터 데이터 무결성 규칙(불변식)을 강제한다.
 * - 규칙:
 *   1) title, description은 공백만 있는 문자열을 허용하지 않는다.
 *   2) year는 2000~2030 사이의 정수여야 한다.
 *   3) tags는 공백 제거 및 대소문자 무관 중복 제거 후 저장하며, 외부 반환 시 방어적 복사본을 제공한다.
 *   4) githubUrl은 빈 문자열이거나 http:// 또는 https://로 시작해야 한다.
 */
class Project {
  #title;
  #description;
  #year;
  #tags;
  #githubUrl;

  constructor({ title, description, year, tags = [], githubUrl = "" }) {
    const cleanTitle = typeof title === "string" ? title.trim() : "";
    const cleanDesc = typeof description === "string" ? description.trim() : "";
    const parsedYear = Number(year);
    const cleanUrl = typeof githubUrl === "string" ? githubUrl.trim() : "";

    if (!cleanTitle) {
      throw new Error("프로젝트 제목은 비어 있을 수 없습니다.");
    }
    if (!cleanDesc) {
      throw new Error("프로젝트 설명은 비어 있을 수 없습니다.");
    }
    if (!Number.isInteger(parsedYear) || parsedYear < 2000 || parsedYear > 2030) {
      throw new Error("연도는 2000~2030 사이의 정수여야 합니다.");
    }
    if (cleanUrl && !/^https?:\/\/.+/i.test(cleanUrl)) {
      throw new Error("GitHub URL은 http:// 또는 https://로 시작해야 합니다.");
    }

    this.#title = cleanTitle;
    this.#description = cleanDesc;
    this.#year = parsedYear;
    this.#githubUrl = cleanUrl;
    this.#tags = Project.#normalizeTags(tags);
  }

  static #normalizeTags(tags) {
    const rawList = Array.isArray(tags)
      ? tags
      : typeof tags === "string"
        ? tags.split(",")
        : [];

    const result = [];
    const seen = new Set();

    for (const item of rawList) {
      if (typeof item !== "string") continue;
      const trimmed = item.trim();
      if (!trimmed) continue;

      const lower = trimmed.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        result.push(trimmed);
      }
    }
    return result;
  }

  get title() {
    return this.#title;
  }

  get description() {
    return this.#description;
  }

  get year() {
    return this.#year;
  }

  get githubUrl() {
    return this.#githubUrl;
  }

  get tags() {
    // 외부에서 배열을 변형해도 내부 #tags가 오염되지 않도록 복사본 반환
    return [...this.#tags];
  }

  hasTag(targetTag) {
    if (!targetTag || targetTag === "ALL") {
      return true;
    }
    const normalized = targetTag.trim().toLowerCase();
    return this.#tags.some((tag) => tag.toLowerCase() === normalized);
  }

  matchesKeyword(keyword) {
    if (typeof keyword !== "string") {
      return true;
    }
    const query = keyword.trim().toLowerCase();
    if (!query) {
      return true;
    }

    const inTitle = this.#title.toLowerCase().includes(query);
    const inDesc = this.#description.toLowerCase().includes(query);
    const inTags = this.#tags.some((tag) => tag.toLowerCase().includes(query));
    return inTitle || inDesc || inTags;
  }
}

/**
 * 2. ProjectCatalog
 * - 책임: Project 컬렉션을 관리하고, 중복 등록 방지 규칙 및 조건별 필터링·정렬 결과를 제공한다.
 * - 규칙:
 *   1) Project 인스턴스만 등록할 수 있다.
 *   2) 동일 제목(대소문자 무시)의 프로젝트는 중복 등록할 수 없다.
 *   3) 필터링·정렬·전체 조회 결과는 항상 새 배열로 반환하여 원본 순서를 보존한다.
 */
class ProjectCatalog {
  #projects = [];

  constructor(initialProjects = []) {
    initialProjects.forEach((project) => this.add(project));
  }

  add(project) {
    if (!(project instanceof Project)) {
      throw new Error("Project 객체만 카탈로그에 등록할 수 있습니다.");
    }

    const isDuplicate = this.#projects.some(
      (existing) => existing.title.toLowerCase() === project.title.toLowerCase()
    );
    if (isDuplicate) {
      throw new Error(`이미 등록된 프로젝트 제목입니다: "${project.title}"`);
    }

    this.#projects.push(project);
  }

  getAll() {
    return [...this.#projects];
  }

  count() {
    return this.#projects.length;
  }

  getAvailableTags() {
    const uniqueTags = new Set();
    this.#projects.forEach((project) => {
      project.tags.forEach((tag) => uniqueTags.add(tag));
    });
    return ["ALL", ...uniqueTags];
  }

  query({ tag = "ALL", keyword = "", sortOrder = "newest" } = {}) {
    const matched = this.#projects.filter(
      (project) => project.hasTag(tag) && project.matchesKeyword(keyword)
    );

    return matched.sort((a, b) => {
      if (sortOrder === "oldest") {
        return a.year - b.year;
      }
      if (sortOrder === "title") {
        return a.title.localeCompare(b.title, "ko");
      }
      // 기본값: 최신 연도순 ("newest")
      return b.year - a.year;
    });
  }
}

/**
 * 3. FilterState
 * - 책임: 사용자의 현재 탐색 상태(선택된 태그, 검색어, 정렬 기준)를 관리하고 유효한 상태만 유지한다.
 * - 규칙:
 *   1) 허용되지 않은 정렬 기준이 전달되면 예외를 발생시키고 기존 유효 상태를 유지한다.
 *   2) reset() 호출 시 초기 상태로 정확히 복원한다.
 */
class FilterState {
  static VALID_SORT_ORDERS = ["newest", "oldest", "title"];

  #tag = "ALL";
  #keyword = "";
  #sortOrder = "newest";

  setTag(tag) {
    if (typeof tag !== "string" || !tag.trim()) {
      this.#tag = "ALL";
      return;
    }
    this.#tag = tag.trim();
  }

  setKeyword(keyword) {
    if (typeof keyword !== "string") {
      throw new Error("검색어는 문자열이어야 합니다.");
    }
    this.#keyword = keyword;
  }

  setSortOrder(sortOrder) {
    if (!FilterState.VALID_SORT_ORDERS.includes(sortOrder)) {
      throw new Error(`지원하지 않는 정렬 기준입니다: ${sortOrder}`);
    }
    this.#sortOrder = sortOrder;
  }

  reset() {
    this.#tag = "ALL";
    this.#keyword = "";
    this.#sortOrder = "newest";
  }

  getCriteria() {
    return {
      tag: this.#tag,
      keyword: this.#keyword,
      sortOrder: this.#sortOrder,
    };
  }
}

/**
 * 4. PortfolioView
 * - 책임: DOM 요소를 캡슐화하고, 전달받은 데이터를 화면에 렌더링한다.
 * - 도메인 규칙이나 필터링 계산을 직접 수행하지 않고 표현 책임에만 집중한다.
 */
class PortfolioView {
  constructor() {
    this.projectListEl = document.getElementById("project-list");
    this.projectCountEl = document.getElementById("project-count");
    this.tagFiltersEl = document.getElementById("tag-filters");
    this.searchInputEl = document.getElementById("search-input");
    this.sortSelectEl = document.getElementById("sort-select");
    this.resetBtnEl = document.getElementById("reset-btn");
    this.formEl = document.getElementById("add-project-form");
    this.feedbackEl = document.getElementById("form-feedback");
  }

  renderTagFilters(tags, activeTag, onSelectTag) {
    this.tagFiltersEl.innerHTML = "";

    tags.forEach((tag) => {
      const btn = document.createElement("button");
      btn.type = "button";
      const isActive = tag === activeTag;
      btn.className = isActive ? "tag-btn active" : "tag-btn";
      btn.setAttribute("aria-pressed", String(isActive));
      btn.textContent = tag === "ALL" ? "전체" : `#${tag}`;
      btn.addEventListener("click", () => onSelectTag(tag));
      this.tagFiltersEl.appendChild(btn);
    });
  }

  renderProjects(projects, totalCount) {
    this.projectCountEl.textContent = `표시 ${projects.length}건 / 전체 ${totalCount}건`;
    this.projectListEl.innerHTML = "";

    if (projects.length === 0) {
      const emptyLi = document.createElement("li");
      emptyLi.className = "empty-state";
      emptyLi.textContent = "조건에 일치하는 프로젝트가 없습니다. 필터를 초기화해 보세요.";
      this.projectListEl.appendChild(emptyLi);
      return;
    }

    projects.forEach((project) => {
      const li = document.createElement("li");
      li.className = "project-item";

      const titleRow = document.createElement("div");
      titleRow.className = "project-title-row";

      const titleWrap = document.createElement("div");
      const titleStrong = document.createElement("strong");
      titleStrong.className = "project-title";
      titleStrong.textContent = project.title;

      const yearSpan = document.createElement("span");
      yearSpan.className = "project-year";
      yearSpan.textContent = `(${project.year})`;

      titleWrap.append(titleStrong, yearSpan);
      titleRow.appendChild(titleWrap);

      if (project.githubUrl) {
        const link = document.createElement("a");
        link.className = "project-link";
        link.href = project.githubUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "GitHub →";
        titleRow.appendChild(link);
      }

      const descP = document.createElement("p");
      descP.className = "project-desc";
      descP.textContent = project.description;

      const tagsDiv = document.createElement("div");
      tagsDiv.className = "project-tags";
      project.tags.forEach((tag) => {
        const pill = document.createElement("span");
        pill.className = "tag-pill";
        pill.textContent = `#${tag}`;
        tagsDiv.appendChild(pill);
      });

      li.append(titleRow, descP, tagsDiv);
      this.projectListEl.appendChild(li);
    });
  }

  syncControls(criteria) {
    this.searchInputEl.value = criteria.keyword;
    this.sortSelectEl.value = criteria.sortOrder;
  }

  showFeedback(message, isError = false) {
    this.feedbackEl.textContent = message;
    this.feedbackEl.className = isError ? "feedback error" : "feedback success";
  }

  clearForm() {
    this.formEl.reset();
    document.getElementById("input-year").value = 2026;
  }
}

/**
 * 5. PortfolioApp
 * - 책임: 사용자 요청을 받아 FilterState, ProjectCatalog, PortfolioView 간의 협력을 조율한다.
 */
class PortfolioApp {
  #catalog;
  #filterState;
  #view;

  constructor(catalog, filterState, view) {
    this.#catalog = catalog;
    this.#filterState = filterState;
    this.#view = view;
  }

  init() {
    this.#bindEvents();
    this.refresh();
  }

  #bindEvents() {
    this.#view.searchInputEl.addEventListener("input", (event) => {
      this.#filterState.setKeyword(event.target.value);
      this.refresh();
    });

    this.#view.sortSelectEl.addEventListener("change", (event) => {
      try {
        this.#filterState.setSortOrder(event.target.value);
        this.refresh();
      } catch (error) {
        this.#view.showFeedback(error.message, true);
      }
    });

    this.#view.resetBtnEl.addEventListener("click", () => {
      this.#filterState.reset();
      this.#view.syncControls(this.#filterState.getCriteria());
      this.refresh();
    });

    this.#view.formEl.addEventListener("submit", (event) => {
      event.preventDefault();
      this.handleAddProject();
    });
  }

  handleSelectTag(tag) {
    this.#filterState.setTag(tag);
    this.refresh();
  }

  handleAddProject() {
    const title = document.getElementById("input-title").value;
    const description = document.getElementById("input-desc").value;
    const year = document.getElementById("input-year").value;
    const tags = document.getElementById("input-tags").value;
    const githubUrl = document.getElementById("input-url").value;

    try {
      // 1단계: Project 생성자에서 개별 필드 규칙 검증
      const newProject = new Project({ title, description, year, tags, githubUrl });

      // 2단계: ProjectCatalog에서 중복 등록 규칙 검증 및 저장
      this.#catalog.add(newProject);

      // 3단계: 새 항목이 즉시 보이도록 필터 상태 초기화 후 화면 재렌더링
      this.#filterState.reset();
      this.#view.syncControls(this.#filterState.getCriteria());
      this.#view.clearForm();
      this.#view.showFeedback(`"${newProject.title}" 프로젝트가 성공적으로 등록되었습니다.`);
      this.refresh();
    } catch (error) {
      // 규칙 위반 시 기존 유효 상태(목록/필터)를 그대로 보존하고 오류 메시지만 안내
      this.#view.showFeedback(error.message, true);
    }
  }

  refresh() {
    const criteria = this.#filterState.getCriteria();
    const availableTags = this.#catalog.getAvailableTags();
    const filteredProjects = this.#catalog.query(criteria);

    this.#view.renderTagFilters(availableTags, criteria.tag, (selectedTag) => {
      this.handleSelectTag(selectedTag);
    });
    this.#view.renderProjects(filteredProjects, this.#catalog.count());
  }
}

// 기존 1차 포트폴리오의 프로젝트 데이터 유지
const INITIAL_PROJECTS = [
  new Project({
    title: "Study Planner",
    description: "JavaScript 기반 할 일 관리 웹앱",
    year: 2026,
    tags: ["JavaScript", "Web", "Frontend"],
    githubUrl: "https://github.com/Choi-1JY",
  }),
  new Project({
    title: "H-MBTI",
    description: "오픈소스 소프트웨어 팀 프로젝트",
    year: 2026,
    tags: ["OpenSource", "Team", "JavaScript"],
    githubUrl: "https://github.com/Choi-1JY",
  }),
];

// 전역에서 콘솔 테스트 및 디버깅 시 접근 가능하도록 인스턴스 연결
const portfolioCatalog = new ProjectCatalog(INITIAL_PROJECTS);
const portfolioFilterState = new FilterState();
let portfolioView = null;
let portfolioApp = null;

document.addEventListener("DOMContentLoaded", () => {
  portfolioView = new PortfolioView();
  portfolioApp = new PortfolioApp(portfolioCatalog, portfolioFilterState, portfolioView);
  portfolioApp.init();
});