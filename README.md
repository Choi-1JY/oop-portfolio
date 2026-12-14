# 객체지향 프로그래밍 기반 개인 포트폴리오 개선

기존 정적 HTML 기반 포트폴리오(`Choi-1JY.github.io`)의 프로젝트 관리 및 탐색 구조를 객체지향 프로그래밍 설계로 리팩터링하고 확장한 프로젝트입니다.

- **기존 1차 포트폴리오 저장소:** https://github.com/Choi-1JY/Choi-1JY.github.io
- **이전 코드 비교 사본:** [`before/index.html`](./before/index.html)
- **구현 방식:** 방식 1 — JavaScript 객체 간 협력을 통한 클라이언트 페이지 동작 개선 (GitHub Pages 정적 호스팅 실행 가능)

---

## 1. 개선 대상 및 이유

### 이전 방식의 한계 
기존 포트폴리오는 23줄 분량의 단일 `index.html` 파일 안에 프로젝트 목록(`Study Planner`, `H-MBTI`)이 `<li>` 태그로 직접 하드코딩되어 있었습니다.
- 콘텐츠와 표현의 결합: 새 프로젝트를 추가하거나 수정할 때마다 HTML 마크업을 직접 편집해야 했습니다.
- 탐색 기능 부재: 프로젝트가 늘어날 경우 기술 스택별 분류, 키워드 검색, 연도별 정렬이 불가능했습니다.
- 데이터 규칙 검증 부재: 제목 누락이나 중복 등록, 잘못된 연도 입력을 방지하는 장치가 없었습니다.

### 변경한 방식
HTML(`index.html`)은 최소한의 화면 골격만 유지하고, 데이터 무결성 검증·컬렉션 조회·탐색 상태 관리·DOM 렌더링을 각각의 책임을 가진 JavaScript 객체로 분리했습니다. 이를 통해 기존 화면의 기본 콘텐츠와 디자인 톤(`#2f5597`, 카드 레이아웃)을 유지하면서도, 데이터 추가만으로 태그 필터 버튼과 프로젝트 카드가 동적으로 생성되도록 개선했습니다.

---

## 2. 주요 객체의 책임과 협력 구조

본 프로그램은 5개의 핵심 클래스가 명확한 단일 책임을 갖고 협력하도록 설계했습니다.

| 클래스 | 핵심 책임 | 관리하는 상태 (Private) | 주요 동작 |
| :--- | :--- | :--- | :--- |
| **`Project`** | 개별 프로젝트 정보 보유 및 **입력 규칙(불변식) 검증** | `#title`, `#description`, `#year`, `#tags`, `#githubUrl` | `hasTag()`, `matchesKeyword()`, Getter  |
| **`ProjectCatalog`** | 프로젝트 목록 보관, **중복 등록 방지**, 조건별 필터링·정렬 | `#projects` | `add()`, `getAll()`, `getAvailableTags()`, `query()` |
| **`FilterState`** | 현재 활성화된 태그·검색어·정렬 상태 관리 및 **초기화 규칙** | `#tag`, `#keyword`, `#sortOrder` | `setTag()`, `setKeyword()`, `setSortOrder()`, `reset()` |
| **`PortfolioView`** | 전달받은 데이터를 DOM으로 렌더링하고 사용자 입력 수집 | DOM 요소 참조 | `renderTagFilters()`, `renderProjects()`, `syncControls()`, `showFeedback()` |
| **`PortfolioApp`** | 사용자 이벤트를 수신하여 위 객체들의 **협력 흐름을 조율** | `#catalog`, `#filterState`, `#view` | `init()`, `handleSelectTag()`, `handleAddProject()`, `refresh()` |

### 객체 간 협력 흐름

```text
[사용자 입력]
   │
   ├─ (1) 태그 클릭 / 검색어 입력 / 정렬 변경
   │       └─▶ PortfolioApp ──▶ FilterState (상태 갱신 및 유효성 확인)
   │                │
   │                ├──▶ ProjectCatalog.query(criteria) ──▶ Project.hasTag() / matchesKeyword()
   │                └──▶ PortfolioView.renderProjects() & renderTagFilters() (화면 갱신)
   │
   └─ (2) 새 프로젝트 등록 폼 제출
           └─▶ PortfolioApp ──▶ new Project(...) (필드 규칙 1차 검증)
                    │
                    ├──▶ ProjectCatalog.add(project) (중복 제목 2차 검증 및 저장)
                    ├──▶ FilterState.reset() (필터 초기화)
                    └──▶ PortfolioApp.refresh() (전체 목록·태그 버튼 재렌더링)