# Term Project 보고서 — 학습 계획 관리 서비스 (스터디 플래너)

- 이름/학번: 202312635 김우현
- GitHub: https://github.com/jsjsbs7233/study-planner / 제출 커밋 SHA: 【 】
- JCloud 주소: http://s.jedutools.io:22071 (Ubuntu 24.04 + nginx, 인스턴스 내부 IP 10.0.2.71)
- 시연 영상: https://youtu.be/hXqS6mBCXko
- 테스트 계정: LMS 제출란에 기재 (계정 A = 데이터 소유자, 계정 B = 다른 사용자)

---

## 01. 서비스 소개

| 항목 | 내용 |
|------|------|
| 주제 | 학습 계획 관리 (스터디 플래너) |
| 사용자 | 시험·과제 대비 공부량을 관리하고 싶은 대학생 |
| 해결할 문제 | 계획만 세우고 실제로 얼마나 공부했는지 모른다. 마감이 다가와도 진행 정도가 보이지 않는다. |
| 핵심 흐름 | 계획 등록(목표 시간·마감일) → 학습 기록 추가 → 달성률 확인 → 완료 처리 → 보관 |
| 구현 범위 | 회원가입·로그인, 계획 CRUD, 기록 추가·삭제, 상태 전환, 대시보드 통계, 필터·정렬, 되돌리기 |
| 제한사항 | 개인용(공유 기능 없음), 이메일 로그인만 지원, 하루 1440분 합계 검사는 클라이언트에서만 수행, 오프라인 상태에서는 저장하지 않음 |

## 02. 화면·데이터 설계

### 서비스 구성도

```mermaid
flowchart LR
  B[사용자 브라우저] -- 화면 요청 --> J[JCloud<br/>nginx + React 빌드 결과]
  B -- 로그인 --> A[Firebase Authentication]
  B -- 읽기·쓰기 --> F[(Cloud Firestore)]
  F -. 권한 검사 .-> R[Security Rules]
```

### 화면 흐름

```mermaid
flowchart LR
  L[로그인] --> D[대시보드<br/>요약·필터·정렬·계획 추가]
  S[회원가입] --> D
  D --> P[계획 상세<br/>상태 전환·수정·삭제·기록]
  P --> D
```

### 데이터 구조와 접근 권한

```mermaid
erDiagram
  USER ||--o{ PLAN : "ownerId"
  PLAN ||--o{ RECORD : "planId"
  USER ||--o{ RECORD : "ownerId"
  PLAN {
    string ownerId
    string title
    string subject
    string memo
    string dueDate
    int targetMinutes
    string status
    timestamp createdAt
    timestamp updatedAt
  }
  RECORD {
    string ownerId
    string planId
    string studyDate
    int minutes
    string memo
    timestamp createdAt
  }
```

| 컬렉션 | 읽기 | 생성 | 수정 | 삭제 |
|--------|------|------|------|------|
| `plans` | 본인(`ownerId == UID`) | 본인, 필드 형식 검사, 상태는 `todo`만 | 본인, 허용된 상태 전환만, 완료·보관 상태는 상태 변경만 | 본인, `todo` 상태만 |
| `records` | 본인 | 본인, 연결된 계획이 본인 것이고 `todo`·`in_progress` 상태일 때만 | 불가 (삭제 후 다시 추가) | 본인, 연결된 계획이 `todo`·`in_progress` 상태일 때만 |
| 비로그인 | 모두 거절 | 모두 거절 | 모두 거절 | 모두 거절 |

사용자 이름은 Firebase Authentication의 `displayName`에 저장하고 별도 컬렉션은 두지 않았습니다.
실제 적용한 Rules에서 핵심 부분은 다음과 같습니다. (전체: `firestore.rules`)

```
allow update: if isOwner(resource.data)
  && request.resource.data.ownerId == resource.data.ownerId
  && validPlan(request.resource.data)
  && validTransition(resource.data.status, request.resource.data.status)
  && (editable(resource.data.status)
      || request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status', 'updatedAt']));
allow delete: if isOwner(resource.data) && resource.data.status == 'todo';
```

---

## 03. 디자인 패턴 적용

### 3.0 변경 전과 후의 전체 구조

**비교 기준(역할 분리를 하지 않은 경우).** 패턴 없이 작성하면 하나의 화면 컴포넌트가 아래 일을 모두 하게 됩니다. 이 구조를 기준으로 각 패턴이 무엇을 떼어 냈는지 비교했습니다. 실제로 저장소 이력에서 확인할 수 있는 전후 비교는 3.3의 Issue #1 수정 사례입니다.

```
DashboardPage.jsx
 ├─ 입력값 if 검사
 ├─ status 문자열 if/switch
 ├─ addDoc(collection(db,'plans'), {...}) 직접 호출
 ├─ Timestamp.toDate() 변환
 └─ try/catch + alert()
```

**변경 후.** 역할에 따라 계층을 나눴습니다.

```mermaid
flowchart TB
  UI[pages / components<br/>입력·표시] --> CMD[Command + CommandInvoker]
  CMD --> FAC[StudyPlanService - Facade]
  FAC --> VAL[Validator Chain]
  FAC --> ST[PlanState - State]
  FAC --> FAC2[PlanFactory]
  FAC --> REPO[Repository]
  REPO --> AD[Adapter]
  REPO --> SG[FirebaseClient - Singleton]
  REPO -. onSnapshot .-> STORE[PlanStore - Observer]
  STORE -. notify .-> UI
```

### 3.1 적용 목록

| # | 패턴 | 적용 기능 | 파일 · 클래스/함수 |
|---|------|----------|------------------|
| 1 | Singleton | Firebase 연결 1개 유지 | `src/data/firebaseClient.js` · `FirebaseClient.getInstance` |
| 2 | Repository | Firestore 접근 캡슐화 | `src/data/repositories.js` · `FirestorePlanRepository`, `FirestoreRecordRepository` |
| 3 | Adapter | Firestore 문서 ↔ 앱 객체 | `src/data/firestoreAdapters.js` · `planAdapter`, `recordAdapter` |
| 4 | State | 상태별 허용 행동 | `src/domain/planStates.js` · `PlanState`, `TodoState`, `InProgressState`, `DoneState`, `ArchivedState` |
| 5 | Factory Method | 상태 객체 생성 | `src/domain/planStates.js` · `createPlanState` |
| 6 | Factory | 저장용 객체 생성 | `src/domain/planFactory.js` · `PlanFactory` |
| 7 | Strategy | 목록 정렬 | `src/domain/sortStrategies.js` · `PlanSorter`, `sortStrategies` |
| 8 | Chain of Responsibility | 입력 검사 | `src/domain/validation/validators.js` · `Validator`, `chain` |
| 9 | Observer | 실시간 데이터·알림 전달 | `src/services/observable.js` · `Observable`, `PlanStore`, `NotificationCenter` |
| 10 | Facade | 기능 단위 단일 창구 | `src/services/studyPlanService.js` · `StudyPlanService` |
| 11 | Command | 요청 객체화·되돌리기 | `src/services/commands.js` · `Command`, `CommandInvoker`, `AddRecordCommand` 외 |

---

### 3.2 Singleton — `FirebaseClient`

- **문제.** `initializeApp()`을 여러 번 호출하면 duplicate app 오류가 납니다. Auth 인스턴스가 여러 개 생기면 로그인 상태가 서로 어긋날 수 있습니다.
- **선택 이유.** 연결 객체는 앱 전체에 정확히 하나만 있어야 합니다. 그리고 그 하나를 어디서든 같은 방법으로 얻을 수 있어야 합니다.
- **다른 방법과의 차이.** 모듈 최상단에서 `export const db = ...`로 내보내는 방법도 있습니다. 하지만 이 방법은 import하는 순간 바로 초기화됩니다. 그래서 설정값이 빠졌을 때 오류를 잡아 안내하기 어렵고, `new`로 객체를 또 만드는 것도 막을 수 없습니다.
- **구조.** 클래스 안의 `static #instance`에 객체를 보관합니다. 생성자는 `#creating` 플래그로 막혀 있어서 `getInstance()`를 거쳐야만 객체를 만들 수 있습니다.

```mermaid
classDiagram
  class FirebaseClient {
    -static instance
    -static creating
    +app
    +auth
    +db
    +static getInstance()
  }
```

- **핵심 코드** (`src/data/firebaseClient.js`)
```js
static getInstance() {
  if (!FirebaseClient.#instance) {
    FirebaseClient.#creating = true;
    try { FirebaseClient.#instance = new FirebaseClient(readConfig()); }
    finally { FirebaseClient.#creating = false; }
  }
  return FirebaseClient.#instance;
}
```
- **검증.** `tests/singleton.test.js`에서 확인했습니다. 두 번 호출한 결과가 `toBe`로 같은 객체였고, `initializeApp`은 1회만 호출되었습니다. `new FirebaseClient()`를 직접 호출하면 예외가 납니다.
- **한계.** 테스트할 때는 Firebase SDK를 mock으로 바꿔야 합니다.

### 3.3 Repository — `FirestorePlanRepository`, `FirestoreRecordRepository`

- **문제.** 컴포넌트마다 `collection`, `query`, `where`, `onSnapshot`을 직접 호출하면 두 가지가 어렵습니다. 하나는 Firestore 경로나 쿼리를 바꾸는 일이고, 다른 하나는 서비스 규칙을 테스트하는 일입니다.
- **선택 이유.** 데이터 접근을 `subscribeByOwner`, `create`, `update`, `delete` 같은 의미 단위 메서드로 감쌌습니다. 서비스는 Firestore를 몰라도 됩니다.
- **다른 방법과의 차이.** 함수 몇 개로 나누기만 하면 테스트에서 저장소를 갈아 끼울 수 없습니다. 이 프로젝트는 같은 메서드를 가진 `InMemoryRepository`(`tests/fakes.js`)를 생성자에 주입해서 서비스 규칙을 네트워크 없이 테스트했습니다.
- **구조.** `StudyPlanService`가 `planRepository`와 `recordRepository`를 가지고 씁니다. 실제 실행에는 `FirestorePlanRepository`를, 테스트에는 `InMemoryRepository`를 넣습니다.
- **핵심 코드.**
```js
function subscribeOwned(collectionRef, ownerId, onData, onError) {
  const q = query(collectionRef, where('ownerId', '==', ownerId));
  return onSnapshot(q, { includeMetadataChanges: true },
    (snap) => onData(snap.docs.map((d) => ({ ...d.data(), pending: d.metadata.hasPendingWrites }))),
    onError);
}

async create(record) {
  const ref = await this.guardWrite(() => addDoc(this.collectionRef, record));
  return ref.id;
}
```
- **실제 개선 사례 (Issue #1 → PR #2).** 직접 테스트하다가 오프라인에서 기록을 추가하면 성공처럼 보이는 오류를 발견했습니다. 화면은 30분에서 40분으로 바로 바뀌었지만 버튼은 "저장 중..."에 멈췄고 실패 알림도 없었습니다. 원인은 Firestore가 오프라인 쓰기를 로컬 캐시에 먼저 반영하고, `addDoc`은 서버 응답 전까지 끝나지 않는 동작이었습니다.
  - 수정은 **저장소 계층 안에서만** 이뤄졌습니다. 모든 쓰기를 `writeGuard`(오프라인이면 즉시 실패, 10초 무응답이면 실패)로 감쌌고, 구독 결과에 `pending`(서버 미반영 여부)을 붙였습니다.
  - 화면, Command, Facade 코드는 바꾸지 않았는데도 기존 `CommandInvoker`의 실패 알림 경로를 그대로 탔습니다. Repository로 Firestore 접근을 한 곳에 모아 둔 덕분에 변경 범위가 좁았습니다.
  - 변경 전·후 화면: 수정 전에는 "저장 중..."에 멈추고 40분으로 표시됐고, 수정 후에는 실패 알림과 함께 30분이 유지됩니다. (부록 캡처 B1, B2)
- **검증.** `tests/service.test.js`의 테스트 9개가 모두 메모리 저장소로 통과했습니다. `tests/writeGuard.test.js` 6개로 오프라인 즉시 실패, 응답 시간 초과, 권한 오류 전달, 실패 시 성공 알림 없음을 확인했습니다.
- **한계.** 저장소 두 개에 걸친 쓰기는 트랜잭션이 아닙니다. 기록 추가와 상태 전환이 그런 경우입니다. 또 온라인으로 표시되지만 서버에 닿지 않는 경우에는 10초 뒤 실패로 안내하지만, 쓰기는 Firestore 대기열에 남아 연결이 복구되면 반영될 수 있습니다. 이 상태는 "저장 대기" 표시로 구분합니다.

### 3.4 Adapter — `planAdapter`, `recordAdapter`

- **문제.** Firestore 문서에는 `Timestamp` 객체가 있고 `id`는 문서 경로에 따로 있습니다. 게다가 `serverTimestamp()`가 확정되기 전에는 그 값이 `null`입니다. 화면이 이런 구조를 직접 다루면 Firestore 타입이 화면 코드 곳곳으로 퍼집니다.
- **선택 이유.** Firestore가 요구하는 `FirestoreDataConverter` 인터페이스(`toFirestore`/`fromFirestore`)에 맞춘 어댑터를 만들었습니다. 그래서 앱 안에서는 `{ id, createdAt: number }` 같은 평범한 객체만 씁니다.
- **다른 방법과의 차이.** 쓸 때마다 `doc.data().createdAt?.toMillis()`처럼 변환하면 같은 코드가 반복되고, 하나라도 빠뜨리면 오류가 납니다.
- **구조.** 컬렉션에 `collection(db,'plans').withConverter(planAdapter)`로 연결합니다. 이후 Firestore SDK가 어댑터를 호출합니다.
- **검증.** 새 계획 "운영체제 과제"를 추가하자 새로고침 없이 대시보드에 카드가 바로 나타났습니다. 서버 시각이 확정되기 전에도 `serverTimestamps: 'estimate'`로 추정값을 쓰기 때문에 정렬이 깨지지 않았습니다. (부록 캡처 T1-a)
- **한계.** 필드를 추가하면 어댑터도 함께 고쳐야 합니다.

### 3.5 State + Factory Method — `PlanState`, `createPlanState`

- **문제.** "완료된 계획은 수정 불가", "기록이 있으면 삭제 불가", "어떤 상태로 넘어갈 수 있는가" 같은 규칙이 버튼 표시, 서비스 검사, 안내 문구에 `if (status === 'done')` 형태로 흩어졌습니다.
- **선택 이유.** 상태마다 클래스를 만들었습니다. 각 클래스가 `canEdit()`, `canManageRecords()`, `canDelete()`, `nextActions()`, `statusAfterRecordAdded()`에 스스로 답합니다. 상태를 하나 추가해도 클래스 하나만 만들면 됩니다.
- **Factory Method.** `createPlanState(status)`는 저장된 문자열을 알맞은 State 객체로 바꿉니다. 모르는 값이 오면 예외를 던집니다.
- **구조.**

```mermaid
classDiagram
  PlanState <|-- TodoState
  PlanState <|-- InProgressState
  PlanState <|-- DoneState
  PlanState <|-- ArchivedState
  class PlanState {
    +canEdit()
    +canManageRecords()
    +canDelete()
    +nextActions()
    +statusAfterRecordAdded()
  }
```

- **전후 비교.** 상세 화면의 버튼은 `state.nextActions().map(...)`으로 그립니다. 서비스 검사는 `state.canTransitionTo(next)` 한 줄입니다. 화면과 서비스가 같은 규칙 객체를 쓰기 때문에 둘이 어긋나지 않습니다.
- **검증.** `tests/domain.test.js`의 State 테스트 5개가 통과했습니다. Security Rules의 `validTransition()`과 `editable()`도 같은 표를 따릅니다.
- **한계.** 규칙이 JS와 Rules 두 곳에 중복되어 있어서 바꿀 때 둘 다 고쳐야 합니다.

### 3.6 Factory — `PlanFactory`

- **문제.** 폼에서 들어온 값은 모두 문자열이고 공백이 섞여 있을 수 있습니다. 반면 Security Rules는 `targetMinutes is int`, `memo is string`처럼 필드의 모양을 엄격하게 검사합니다.
- **선택 이유.** 저장 객체 생성을 한 곳에서 처리합니다. 공백 제거, `Number` 변환, 기본값(과목 '기타', 상태 `todo`) 채우기가 모두 여기서 이뤄집니다. 그래서 Rules를 통과하는 모양이 항상 보장됩니다.
- **검증.** `tests/domain.test.js`에서 출력 객체를 `toEqual`로 비교했습니다. `ownerId`가 없으면 예외가 납니다.

### 3.7 Strategy — `PlanSorter`, `sortStrategies`

- **문제.** 정렬 기준이 늘어날 때마다 `if (sort === 'dueDate') ... else if ...` 분기가 길어집니다.
- **선택 이유.** 정렬 기준을 `{ label, compare }` 전략 객체로 분리했습니다. `PlanSorter`는 `strategy.compare`만 호출합니다. 정렬 드롭다운도 `sortStrategies` 목록에서 자동으로 만들어집니다.
- **구조.** 화면(`DashboardPage`)은 정렬 기준이 바뀌면 `PlanSorter`의 전략만 교체합니다. 전략은 `dueDate`, `progress`, `lowProgress`, `recent`, `title` 5개입니다.
- **검증.** 같은 Sorter에 전략만 바꿔 세 가지 순서가 나오는지 테스트했습니다. 원본 배열이 바뀌지 않는다는 것도 확인했습니다.

### 3.8 Chain of Responsibility — `Validator`, `chain()`

- **문제.** 한 필드에 여러 검사가 순서대로 필요합니다. 학습 시간을 예로 들면 필수 → 정수 → 범위 → 하루 합계 순서입니다. if 문을 늘어놓으면 순서와 메시지가 섞이고 재사용하기도 어렵습니다.
- **선택 이유.** 검사기마다 `check()` 하나만 구현합니다. 실패하면 메시지를 돌려주고, 통과하면 다음 검사기에 넘깁니다. 검사기는 계획 폼과 기록 폼에서 같이 씁니다.
- **핵심 코드.**
```js
validate(value, context = {}) {
  const error = this.check(value, context);
  if (error) return error;
  return this.next ? this.next.validate(value, context) : null;
}
```
- **검증.** 사슬이 첫 번째 실패 메시지만 반환하는지 확인했습니다. 마감일 지남, 소수 입력, 1440분 초과를 거절하는 것도 확인했습니다.

### 3.9 Observer — `PlanStore`, `NotificationCenter`

- **문제.** Firestore 실시간 구독(`onSnapshot`) 결과를 대시보드와 상세 화면이 함께 써야 합니다. 저장 성공이나 실패 알림도 어느 화면에서든 띄울 수 있어야 합니다.
- **선택 이유.** Subject(`Observable`)가 구독자 목록을 관리합니다. 상태가 바뀌면 `notify()`로 구독자 모두에게 알립니다. React에서는 `useSyncExternalStore`로 구독합니다.
- **구조.** Firestore `onSnapshot`이 `PlanStore.setState`를 호출하고, 이어서 `notify()`가 대시보드와 상세 화면을 다시 그립니다. 마찬가지로 `CommandInvoker`가 `NotificationCenter.push`를 호출하면 `notify()`가 `Toasts` 컴포넌트를 다시 그립니다.
- **검증.** 구독을 해제한 뒤에는 알림이 가지 않는지 테스트했습니다(`tests/service.test.js`). 화면에서는 기록 추가, 계획 수정, 삭제 직후 대시보드의 요약 카드와 상세 화면의 달성률이 새로고침 없이 바로 바뀌는 것을 확인했습니다. (부록 캡처 T1-b, T1-c)
- **한계.** 데이터가 많아지면 전체 목록을 매번 새로 계산합니다. 지금은 `useMemo`로 충분합니다.

### 3.10 Facade — `StudyPlanService`

- **문제.** 기록 하나를 추가하려면 여러 단계를 거칩니다. 상태 확인(State) → 같은 날 합계 계산 → 검사(Chain) → 객체 생성(Factory) → 저장(Repository) → 상태 자동 전환 순서입니다. 이걸 화면에 쓰면 컴포넌트가 비대해집니다.
- **선택 이유.** 서브시스템 앞에 단순한 창구를 하나 둡니다. 화면은 `addRecord(planId, input)` 한 줄만 압니다.
- **핵심 코드.**
```js
async addRecord(planId, input) {
  const state = createPlanState(this.#requirePlan(planId).status);
  if (!state.canManageRecords()) throw new RuleViolationError(state.lockedReason());
  const errors = validateRecordInput(input, { today: this.today(), minutesOnSameDay: ... });
  if (hasErrors(errors)) throw new ValidationError(errors);
  const recordId = await this.recordRepository.create(PlanFactory.createRecord({...}));
  const next = state.statusAfterRecordAdded();
  if (next !== plan.status) await this.planRepository.update(planId, { status: next });
  return recordId;
}
```
- **검증.** `tests/service.test.js`에 서비스 규칙 테스트 9개가 있습니다.

### 3.11 Command — `CommandInvoker`, `*Command`

- **문제.** 저장, 수정, 삭제마다 같은 처리가 반복됐습니다. try/catch, 로딩 표시, 성공·실패 알림이 매번 들어갔습니다. 또 "방금 한 작업 되돌리기"를 넣으려면 요청 정보를 어딘가에 남겨야 했습니다.
- **선택 이유.** 요청을 `execute()`와 `undo()`를 가진 객체로 만들었습니다. Invoker는 모든 명령을 같은 방식으로 실행합니다. 성공 알림은 `await`가 끝난 뒤에만 띄우므로 실패한 작업을 성공처럼 보여주지 않습니다. 되돌릴 수 있는 명령은 알림에 '되돌리기' 버튼이 붙습니다.
- **구조.** 화면은 `invoker.run(new AddRecordCommand(service, planId, values))`를 호출합니다. `CommandInvoker`가 명령의 `execute()`를 실행합니다. 명령은 Facade를 호출하고, 결과에 따라 `NotificationCenter`에 성공(되돌리기 버튼 포함) 또는 실패 알림을 보냅니다.
- **검증.** 저장소에서 `permission-denied`를 강제로 발생시켜 실패 경로를 테스트했습니다. 이때 success 알림은 없고 error 알림만 1개 떴으며, 데이터는 그대로였습니다. 기록 추가와 계획 수정을 되돌리는 테스트도 통과했습니다. 실제 화면에서도 계획 추가·수정 알림에 '되돌리기' 버튼이 붙는 것과, 오프라인 저장 시 실패 알림만 뜨는 것을 확인했습니다. (부록 캡처 T1-a, B2)
- **한계.** 상태 전환과 삭제는 되돌리기를 지원하지 않습니다. 상태 전환 규칙상 거꾸로 돌아갈 수 없는 경우가 있고, 삭제된 문서는 원래 ID 그대로 다시 만들 수 없기 때문입니다.

---

## 04. 검증 결과

### 자동화 테스트

```
npm test → Test Files 4 passed, Tests 43 passed
```

| 파일 | 내용 |
|------|------|
| `tests/domain.test.js` | State 상태 규칙, Chain 입력 검사, Factory 객체 생성, Strategy 정렬, 달성률 계산(저장 대기 기록 제외 포함), 날짜 유틸 |
| `tests/service.test.js` | Facade 서비스 규칙 9개, Observer 구독·해제, Command 성공·실패 알림과 되돌리기 |
| `tests/singleton.test.js` | Singleton 인스턴스 1개 유지, 직접 생성 차단 |
| `tests/writeGuard.test.js` | 오프라인 즉시 실패, 응답 시간 초과, 권한 오류 전달, 오류 문구, 실패 시 성공 알림 없음 |

GitHub Actions(`.github/workflows/ci.yml`)가 push와 PR마다 `npm ci → npm test → npm run build`를 실행합니다. PR #2에서 `CI / test-and-build`가 27초 만에 통과했습니다. (부록 캡처 CI)

### 화면·권한 검증

계정 A(`testa@test.com`)는 데이터 소유자, 계정 B(`testb@test.com`)는 다른 사용자입니다. 권한 검증은 실제 앱 화면과 Firebase 콘솔의 Rules Playground(실제 게시된 규칙으로 요청을 시뮬레이션)를 함께 사용했습니다. 대상 문서는 A의 계획 `plans/OMQWPRfqV9aLs2vwvoo8`입니다.

| # | 상황 | 준비 | 동작 | 예상 결과 | 실제 결과 | 근거 |
|---|------|------|------|----------|----------|------|
| 1 | 정상 흐름 | A 로그인 | 계획 추가 → 수정(목표 1시간 → 1시간 15분) → 삭제 / 다른 계획에 기록 30분 추가 → 완료 처리 | 화면과 저장 데이터에 반영 | 추가·수정·삭제 알림이 뜨고 대시보드 계획 수가 1 → 2 → 1로 바뀜. 기록 추가 후 30분·5%로 반영, 완료 처리 후 상태 "완료" | T1-a~d |
| 2 | 데이터 유지 | 1번 후 | 새로고침, 로그아웃 후 재로그인 | 데이터 그대로 | 완료 상태와 기록 1건(30분)이 그대로 유지 | T2 |
| 3 | 비로그인 접근 | 로그아웃 | 주소창에 `/plans/<A의 계획 ID>` 입력 | 로그인 화면으로 이동 | `/login`으로 이동, 계획 내용 노출 없음 | T3 |
| 4 | 다른 사용자 읽기 | B 로그인 | A의 계획 주소 접속 / Rules Playground `get` | 데이터 노출 없음, 읽기 거절 | 화면: "계획을 찾을 수 없습니다. 삭제되었거나 접근 권한이 없습니다." / Playground: A의 UID는 **허용**, B의 UID는 **거부**(15행 `isOwner`) | T4, R1, R2 |
| 5 | 다른 사용자 수정 | B 로그인 | Rules Playground로 A 문서 `update`(title 변경) | 거절, 기존 값 유지 | **거부**. B의 UID로 실행, `isOwner(resource.data)` 조건에서 거절 | R3 |
| 6 | 잘못된 입력 | A 로그인 | 새 계획에서 제목 빈칸, 마감일 빈칸, 목표 5분으로 저장 | 필드별 오류, 저장 안 됨 | "제목을(를) 입력해주세요.", "마감일을(를) 입력해주세요.", "목표 시간은(는) 10~100000분 사이여야 합니다." 표시, 전체 계획 수 그대로 | T6 |
| 7 | 서비스 규칙 | A, 완료된 계획 | 상세 화면에서 수정·기록 시도 | 버튼 없음 + Rules에서도 거절 | 수정 버튼·기록 추가 폼·기록 삭제 버튼이 사라지고 "🔒 완료된 계획은 수정하거나 기록을 바꿀 수 없습니다" 안내. Rules의 `editable()`이 같은 규칙을 강제 | T7 |
| 8 | 삭제 규칙 | A, 완료된 계획 | Rules Playground로 본인 계획 `delete` | 거절 | 소유자 A인데도 **거부**. `resource.data.status == 'todo'` 조건에서 거절 | R4 |
| 9 | 로그인 실패 | - | 틀린 비밀번호로 로그인 | 안내 문구, 로그인 안 됨 | "이메일 또는 비밀번호가 올바르지 않습니다." 표시, `/login` 유지 | T9 |
| 10 | 저장 실패 | A, 진행 중 계획 | 개발자 도구에서 네트워크 "오프라인" 후 기록 10분 추가 | 실패 알림, 성공처럼 보이지 않음 | **1차: 실패.** 실패 알림 없이 "저장 중..."에 멈추고 화면은 40분으로 바뀜 → Issue #1 등록 → PR #2로 수정 → **2차: 통과.** "오프라인 상태라 저장하지 않았습니다" 알림, 30분·5% 유지, 버튼 복구 | B1, B2 |

### 배포 환경 검증 (JCloud)

| 확인 항목 | 결과 |
|-----------|------|
| 외부 브라우저에서 `http://s.jedutools.io:22071` 접속 | 통과. 로그인 화면 표시 (http라서 Chrome 주소창에 "주의 요함" 표시) |
| 로그인 / 로그아웃 | 통과. 로그인 후 대시보드에 로컬에서 만든 계획·기록이 그대로 표시 (같은 Firestore 사용) |
| 기록 추가 | 통과. 60분 추가 → "60분 학습 기록을 추가했습니다" 알림, 30분 → 1시간 30분, 5% → 15% |
| 상세 페이지(`/plans/<id>`)에서 새로고침 시 404 없이 표시 | 통과. nginx `try_files ... /index.html` 설정 |
| 새로고침·재로그인 → 데이터 유지 | 통과. 대시보드 누적 학습 1시간 30분, 기록 2건 유지 |
| Firebase 승인된 도메인 | `s.jedutools.io` 추가 |

**배포 중 겪은 문제.** 처음 배포했을 때 화면이 하얗게 나왔습니다. HTML은 받았지만 JS·CSS 요청이 403으로 거절됐습니다. Windows에서 `scp`로 올리면서 `assets` 폴더 권한이 `drwx------`로 만들어져 nginx가 읽을 수 없었기 때문입니다. `chmod 755`(폴더)와 `chmod 644`(파일)로 고쳤고, 재배포 때 빠뜨리지 않도록 `docs/JCLOUD_DEPLOY.md`에 단계를 추가했습니다.

(부록 캡처 D0, D1, D2)

### 발견한 오류와 처리

| Issue | 내용 | 처리 |
|-------|------|------|
| #1 | 오프라인에서 기록을 저장하면 성공처럼 표시되고 실패 알림이 없음 | PR #2에서 수정 (`writeGuard`, `pending` 표시, 테스트 6개 추가), 재검증 통과 |
| #3 | 회원가입 직후 상단에 이름 대신 이메일이 표시됨 | 첫 push 전 로컬 테스트에서 발견해 초기 커밋 `646e1cf`에서 수정. 오류 기록을 위해 사후에 Issue로 남김 |

### 알려진 한계

- 하루 1440분 합계 검사는 클라이언트에서만 합니다. Rules로는 여러 문서의 합계를 계산할 수 없습니다.
- 기록 추가와 상태 자동 전환(시작 전 → 진행 중)은 원자적이지 않습니다. 기록이 저장된 뒤 상태 변경만 실패할 수 있고, 이 경우 다음 기록을 추가할 때 다시 시도됩니다.
- 상태 규칙이 JS(State 패턴)와 Security Rules 두 곳에 있어서 규칙을 바꿀 때 둘 다 고쳐야 합니다.
- 네트워크가 온라인으로 표시되지만 서버에 닿지 않는 경우, 10초 뒤 실패로 안내하지만 쓰기가 Firestore 대기열에 남아 나중에 반영될 수 있습니다. 이 상태는 "저장 대기" 표시로 구분합니다.

## 05. 개발 과정·기여

### GitHub 작업 근거

개인 프로젝트입니다. 초기 구현을 올린 뒤, 테스트에서 발견한 오류는 Issue → 브랜치 → 커밋 → PR → CI 확인 → 병합 순서로 처리했습니다.

| 순서 | 내용 | 근거 |
|------|------|------|
| 1 | 초기 구현 push | 커밋 `646e1cf` |
| 2 | 화면·권한 검증 중 오프라인 저장 오류 발견 | Issue #1 (재현 방법, 기대·실제 결과, 원인, 수정 방향 기록) |
| 3 | `fix/offline-save` 브랜치에서 수정 | 커밋 `ed54e0f`(쓰기 보호), `e9604ce`(저장 대기 표시), `b25b74b`(테스트) |
| 4 | PR 작성, CI 통과 후 병합 | PR #2 (변경 이유, 변경 내용, 확인 결과, 한계 기록), 병합 커밋 `2b9390e` |
| 5 | 초기 구현 전 발견·수정한 오류 기록 | Issue #3 |

(부록 캡처 G1)

### AI·외부 자료 활용과 직접 한 일

이 보고서 문장도 AI가 초안을 작성했고, 검증 결과와 캡처는 직접 수행한 내용을 바탕으로 확인했습니다.

**AI(Claude Code)가 생성한 것**
- 프로젝트 초기 구조와 코드 초안(React 화면, 서비스, 저장소, 11개 패턴 적용), Security Rules 초안, 단위 테스트, README·배포 가이드·보고서 초안
- Issue #1의 원인 분석과 수정 코드(`writeGuard`, `pending` 표시), 관련 테스트
- 시연 영상의 자막 작성과 자막 합성(ffmpeg). 화면 조작과 녹화는 직접 수행

**직접 한 일**
- Firebase 프로젝트 생성, 이메일/비밀번호 로그인 활성화, Firestore 생성(서울, 프로덕션 모드), `.env.local` 설정값 입력과 원본 대조
- Security Rules를 콘솔에 게시하고, 게시 전 권한 오류(규칙 미게시로 인한 거절)를 확인
- 테스트 계정 A·B 생성 후 화면·권한 검증 10개 항목을 직접 수행하고 캡처
- Rules Playground에서 A·B의 UID로 같은 문서에 `get`/`update`/`delete`를 실행해 허용·거절 결과 비교 (처음에 UID 칸에 문서 ID를 넣어 잘못된 결과가 나온 것을 발견하고 사용자 UID로 다시 검증)
- 오프라인 저장 테스트에서 실패 알림이 없고 화면이 바뀌는 오류를 직접 발견, Issue #1 작성, 브랜치·커밋·PR·병합 진행, 수정 후 같은 조건으로 재검증
- 회원가입 직후 이름이 표시되지 않는 오류를 발견해 수정 요청하고 Issue로 기록
- GitHub 저장소 생성·push, Actions 결과 확인
- JCloud: 키 페어 생성·보관, 인스턴스 생성(Ubuntu 24.04, 사양 micro 선택), Firebase 승인된 도메인에 배포 주소 추가, 배포 주소에서 로그인·새로고침·기록 추가·데이터 유지 확인, 첫 배포의 하얀 화면 증상을 보고 원인 확인 요청
- nginx 설치·업로드·설정 명령은 AI가 SSH로 실행했고, 결과는 직접 배포 주소에 접속해 확인
- 시연 영상: 시연 순서에 따라 화면을 직접 조작·녹화하고 YouTube에 업로드 (자막은 AI가 작성·합성)

**AI 결과물의 검증 방법**
- 단위 테스트 43개 실행(로컬, GitHub Actions)
- 실제 화면에서 정상·예외 흐름 확인 (위 검증 표)
- Rules Playground로 Security Rules의 허용·거절을 직접 시뮬레이션
- 코드가 보고서의 패턴 설명과 일치하는지 파일 위치를 대조

**참고 자료.** Firebase 공식 문서(Authentication, Cloud Firestore, Security Rules, 오프라인 데이터), React 공식 문서, Vite·Vitest 문서

## 부록: 검증 캡처

본문의 "(부록 캡처 ○○)"는 아래 이미지를 가리킵니다. 이미지 파일은 `docs/images/`에 있습니다.

### 정상 흐름과 데이터 유지
**T1-a** 계획 추가 직후 대시보드와 "계획을 추가했습니다" 알림
![T1-a](images/T1-a.png)

**T1-b** 계획 수정 후 상세 화면(목표 1시간 15분)과 수정 알림
![T1-b](images/T1-b.png)

**T1-c** 계획 삭제 후 대시보드(전체 계획 1)와 삭제 알림
![T1-c](images/T1-c.png)

**T1-d** 기록 30분 추가 후 5%, 완료 처리 후 "완료" 상태
![T1-d](images/T1-d.png)

**T2** 새로고침 후에도 완료 상태와 기록 유지
![T2](images/T2.png)

### 접근 권한
**T3** 로그아웃 상태에서 계획 주소 입력 → `/login`으로 이동
![T3](images/T3.png)

**T4** B 계정으로 A의 계획 주소 접속 → "계획을 찾을 수 없습니다"
![T4](images/T4.png)

**R1** Rules Playground: A의 UID로 `get` → 허용
![R1](images/R1.png)

**R2** Rules Playground: B의 UID로 `get` → 거부 (15행 `isOwner`)
![R2](images/R2.png)

**R3** Rules Playground: B의 UID로 `update` → 거부
![R3](images/R3.png)

**R4** Rules Playground: A의 UID로 완료된 계획 `delete` → 거부 (`== 'todo'`)
![R4](images/R4.png)

### 입력 오류와 서비스 규칙
**T6** 새 계획 폼의 필드별 오류
![T6](images/T6.png)

**T7** 완료된 계획 상세 화면 (🔒 안내, 수정 버튼·기록 폼 없음)
![T7](images/T7.png)

**T9** 틀린 비밀번호 → 오류 문구
![T9](images/T9.png)

### 저장 실패 오류 수정 (Issue #1 → PR #2)
**B1** 수정 전: 오프라인 저장 시 "저장 중..."에 멈추고 40분으로 표시
![B1](images/B1.png)

**B2** 수정 후: 오프라인 저장 실패 알림, 30분·5% 유지, 버튼 복구
![B2](images/B2.png)

### 개발 과정
**CI** PR #2 GitHub Actions 통과
![CI](images/G1.png)

**G1** PR #2 (커밋 3개, CI 통과, 병합 전)
![G1](images/G1.png)

### JCloud 배포
**D0** 첫 배포 직후: JS·CSS가 403으로 거절되어 화면이 하얗게 나온 상태 (권한 수정 전)
![D0](images/D0.png)

**D1** 권한 수정 후 JCloud 주소로 접속한 대시보드
![D1](images/D1.png)

**D2** JCloud 주소 상세 화면에서 기록 추가 후 15%
![D2](images/D2.png)
