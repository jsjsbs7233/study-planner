# Term Project 보고서 (초안)

> 이 문서는 보고서 PDF의 초안입니다. `【 】` 부분은 직접 확인한 결과와 캡처로 채우세요.
> 구조도는 Mermaid로 작성했습니다. GitHub에서 열면 그림으로 보이고, 그 화면을 캡처해 PDF에 넣으면 됩니다.

- 이름/학번: 【 】
- GitHub: 【 】 / 제출 커밋 SHA: 【 】
- JCloud 주소: 【 】

---

## 01. 서비스 소개

| 항목 | 내용 |
|------|------|
| 주제 | 학습 계획 관리 (스터디 플래너) |
| 사용자 | 시험·과제 대비 공부량을 관리하고 싶은 대학생 |
| 해결할 문제 | 계획만 세우고 실제로 얼마나 공부했는지 모른다. 마감이 다가와도 진행 정도가 보이지 않는다. |
| 핵심 흐름 | 계획 등록(목표 시간·마감일) → 학습 기록 추가 → 달성률 확인 → 완료 처리 → 보관 |
| 구현 범위 | 회원가입·로그인, 계획 CRUD, 기록 추가·삭제, 상태 전환, 대시보드 통계, 필터·정렬, 되돌리기 |
| 제한사항 | 개인용(공유 기능 없음), 이메일 로그인만 지원, 하루 1440분 합계 검사는 클라이언트에서만 수행 |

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
README의 "Firestore 데이터 구조" 표를 그대로 사용합니다.
실제 적용한 Rules에서 핵심 부분은 다음과 같습니다.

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

**변경 전.** 처음에는 하나의 화면 컴포넌트가 모든 일을 했습니다.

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
subscribeByOwner(ownerId, onData, onError) {
  const q = query(this.collectionRef, where('ownerId', '==', ownerId));
  return onSnapshot(q, (snap) => onData(snap.docs.map((d) => d.data())), onError);
}
```
- **검증.** `tests/service.test.js`의 테스트 9개가 모두 메모리 저장소로 통과했습니다.
- **한계.** 저장소 두 개에 걸친 쓰기는 트랜잭션이 아닙니다. 기록 추가와 상태 전환이 그런 경우입니다.

### 3.4 Adapter — `planAdapter`, `recordAdapter`

- **문제.** Firestore 문서에는 `Timestamp` 객체가 있고 `id`는 문서 경로에 따로 있습니다. 게다가 `serverTimestamp()`가 확정되기 전에는 그 값이 `null`입니다. 화면이 이런 구조를 직접 다루면 Firestore 타입이 화면 코드 곳곳으로 퍼집니다.
- **선택 이유.** Firestore가 요구하는 `FirestoreDataConverter` 인터페이스(`toFirestore`/`fromFirestore`)에 맞춘 어댑터를 만들었습니다. 그래서 앱 안에서는 `{ id, createdAt: number }` 같은 평범한 객체만 씁니다.
- **다른 방법과의 차이.** 쓸 때마다 `doc.data().createdAt?.toMillis()`처럼 변환하면 같은 코드가 반복되고, 하나라도 빠뜨리면 오류가 납니다.
- **구조.** 컬렉션에 `collection(db,'plans').withConverter(planAdapter)`로 연결합니다. 이후 Firestore SDK가 어댑터를 호출합니다.
- **검증.** 【실제 화면에서 생성 직후 카드가 바로 보이는지 캡처. `serverTimestamps: 'estimate'` 덕분에 정렬이 깨지지 않습니다.】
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
- **검증.** 구독을 해제한 뒤에는 알림이 가지 않는지 테스트했습니다. 【브라우저 탭 두 개에서 한쪽이 기록을 추가하면 다른 쪽에 즉시 반영되는 캡처】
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
- **검증.** 저장소에서 `permission-denied`를 강제로 발생시켜 실패 경로를 테스트했습니다. 이때 success 알림은 없고 error 알림만 1개 떴으며, 데이터는 그대로였습니다. 기록 추가와 계획 수정을 되돌리는 테스트도 통과했습니다.
- **한계.** 상태 전환과 삭제는 되돌리기를 지원하지 않습니다. 상태 전환 규칙상 거꾸로 돌아갈 수 없는 경우가 있고, 삭제된 문서는 원래 ID 그대로 다시 만들 수 없기 때문입니다.

---

## 04. 검증 결과

### 자동화 테스트
```
npm test → Test Files 3 passed, Tests 36 passed
```
【GitHub Actions 성공 화면 캡처】

### 화면·권한 검증 (직접 수행 후 결과 기록)

| # | 상황 | 준비 | 동작 | 예상 결과 | 실제 결과 |
|---|------|------|------|----------|----------|
| 1 | 정상 흐름 | A 로그인 | 계획 추가 → 기록 30분 → 완료 처리 | 목록·달성률 반영, 상태 변경 | 【 】 |
| 2 | 데이터 유지 | 1번 후 | 새로고침, 로그아웃 후 재로그인 | 데이터 그대로 | 【 】 |
| 3 | 비로그인 접근 | 로그아웃 | 주소창에 `/plans/<id>` 입력 | 로그인 화면으로 이동 | 【 】 |
| 4 | 다른 사용자 읽기 | B 로그인 | A의 계획 주소 접속 | "찾을 수 없음", 데이터 노출 없음 | 【 】 |
| 5 | 다른 사용자 수정 | B 로그인 | 콘솔/Rules Playground로 A 문서 update | `permission-denied`, 기존 값 유지 | 【 】 |
| 6 | 잘못된 입력 | A | 제목 빈칸, 목표 5분, 미래 날짜 기록 | 필드별 오류 표시, 저장 안 됨 | 【 】 |
| 7 | 서비스 규칙 | A | 완료된 계획 수정/기록 시도 | 버튼 없음 + Rules에서도 거절 | 【 】 |
| 8 | 삭제 규칙 | A | 진행 중 계획 삭제 시도 (Rules Playground) | 거절 | 【 】 |
| 9 | 로그인 실패 | - | 틀린 비밀번호 | "이메일 또는 비밀번호가 올바르지 않습니다." | 【 】 |
| 10 | 저장 실패 | A | 네트워크 끊고 저장 | 실패 알림, 성공 알림 없음 | 【 】 |

> 5번과 8번 검증 방법: Firebase 콘솔 → Firestore → 규칙 → **Rules Playground**를 엽니다. 인증 UID를 B로 두고 `plans/<A의 문서>`에 update를 시뮬레이션하면 거절 결과를 캡처할 수 있습니다.

### 알려진 문제
- 하루 1440분 합계 검사는 클라이언트에서만 합니다. Rules로는 합계를 계산할 수 없습니다.
- 기록 추가와 상태 자동 전환은 원자적이지 않습니다. 기록이 저장된 뒤 상태 변경만 실패할 수 있는데, 다음 기록을 추가할 때 다시 시도됩니다.
- 【직접 발견한 오류】

## 05. 개발 과정·기여

- 개인 프로젝트입니다. 기능 단위로 Issue → 브랜치 → PR → 병합 순서로 진행했습니다. 【PR 목록 캡처】
- **AI 활용.** Claude Code로 초기 구조와 코드 초안, 테스트, 문서 초안을 생성했습니다. 직접 한 일은 다음과 같습니다. 【직접 수정한 부분, 확인 방법(테스트 실행, 화면 확인, Rules Playground)을 구체적으로 작성】
- **참고 자료.** Firebase 공식 문서(Authentication, Firestore, Security Rules), React 공식 문서
