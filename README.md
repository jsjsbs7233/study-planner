# 📘 스터디 플래너 — 학습 계획 관리 웹서비스

초급프로젝트 일반 분반 Term Project (개인)

학습 계획을 등록하고, 공부한 시간을 기록하면 목표 대비 달성률을 자동으로 계산해 주는 웹서비스입니다.

| 항목 | 내용 |
|------|------|
| 배포 주소 | http://s.jedutools.io:22071 (JCloud, Ubuntu 24.04 + nginx) |
| 시연 영상 | https://youtu.be/hXqS6mBCXko |
| 프런트엔드 | React 19 + Vite, React Router |
| 인증 | Firebase Authentication (이메일/비밀번호) |
| 데이터 | Cloud Firestore + Security Rules |
| 테스트 | Vitest (단위 테스트 43개) |
| CI | GitHub Actions (테스트 + 빌드) |
| 배포 | JCloud (Ubuntu + nginx) |

## 주요 기능

- **회원가입 / 로그인 / 로그아웃**: 로그인하지 않으면 계획 화면에 들어갈 수 없습니다.
- **학습 계획 CRUD**: 제목, 과목, 마감일, 목표 학습 시간(분), 메모를 등록·조회·수정·삭제합니다.
- **학습 기록**: 날짜별 학습 시간을 기록하면 누적 시간과 달성률이 바로 반영됩니다.
- **대시보드**: 전체/진행 중/완료 개수, 평균 달성률, 누적 학습 시간, 마감 지난 계획 수를 보여줍니다.
- **필터·정렬**: 상태별 탭과 정렬 기준(마감일, 달성률, 최근 등록, 제목)을 고를 수 있습니다.
- **되돌리기**: 계획 추가·수정과 기록 추가는 알림에서 바로 되돌릴 수 있습니다.
- **저장 실패 처리**: 오프라인이거나 서버가 응답하지 않으면 저장하지 않고 실패 알림을 띄웁니다. 서버에 아직 반영되지 않은 항목은 "저장 대기"로 표시하고 달성률에서 뺍니다. (Issue #1, PR #2)

## 서비스 규칙

| 규칙 | 화면/서비스 | Security Rules |
|------|:---:|:---:|
| 상태 전환은 `시작 전 → 진행 중 → 완료`, 어느 단계에서든 `보관`, 완료·보관 후 `다시 진행/복원` | ✅ | ✅ |
| 시작 전 계획에 첫 기록을 남기면 자동으로 `진행 중` | ✅ | - |
| **완료·보관된 계획은 내용 수정, 기록 추가·삭제 불가** | ✅ | ✅ |
| **기록이 생긴(진행 중 이후) 계획은 삭제 대신 보관** | ✅ | ✅ |
| 새 계획의 마감일은 오늘 이후, 목표 시간 10~100,000분 | ✅ | 범위만 ✅ |
| 학습 기록은 미래 날짜 불가, 1~1440분 | ✅ | 분 범위만 ✅ |
| 같은 날짜의 기록 합계는 1440분(24시간)을 넘을 수 없음 | ✅ | - (합계 계산은 Rules에서 불가) |
| 달성률 = 누적 학습 시간 ÷ 목표 시간 (최대 100%) | ✅ | - |

## 실행 방법

### 1. 준비물
- Node.js 20 이상 (개발 환경: Node 24.18, npm 11.16)
- Firebase 프로젝트 1개

### 2. Firebase 설정
1. [Firebase 콘솔](https://console.firebase.google.com)에서 프로젝트를 만듭니다.
2. **Authentication → 로그인 방법 → 이메일/비밀번호**를 사용 설정합니다.
3. **Firestore Database**를 만듭니다. 처음에는 프로덕션 모드로 만들면 됩니다.
4. **프로젝트 설정 → 내 앱 → 웹 앱 추가**를 누른 뒤 `firebaseConfig` 값을 복사합니다.
5. `.env.example`을 `.env.local`로 복사하고 값을 채웁니다.
6. Security Rules를 배포합니다. 둘 중 하나를 고르세요.
   - CLI: `npx firebase-tools login` → `npx firebase-tools use --add` → `npx firebase-tools deploy --only firestore:rules`
   - 콘솔: Firestore → 규칙 탭에 [`firestore.rules`](firestore.rules) 내용을 붙여넣고 게시합니다.

> `.env.local`은 `.gitignore`에 들어 있어서 저장소에 올라가지 않습니다.

### 3. 명령어

```bash
npm install        # 설치
npm run dev        # 로컬 실행 (http://localhost:5173)
npm test           # 단위 테스트
npm run build      # 배포용 빌드 → dist/
npm run preview    # 빌드 결과 미리보기
```

### 4. JCloud 배포
[docs/JCLOUD_DEPLOY.md](docs/JCLOUD_DEPLOY.md)를 참고하세요.

## 폴더 구조

```
src/
├── domain/                 # 순수 규칙 (Firebase·React 를 모름 → 단위 테스트 대상)
│   ├── planStates.js       # State, Factory Method
│   ├── planFactory.js      # Factory
│   ├── sortStrategies.js   # Strategy
│   ├── progress.js         # 달성률·요약 계산
│   └── validation/         # Chain of Responsibility
├── data/                   # Firebase 접근
│   ├── firebaseClient.js   # Singleton
│   ├── firestoreAdapters.js# Adapter
│   └── repositories.js     # Repository
├── services/               # 화면과 규칙·데이터를 잇는 계층
│   ├── studyPlanService.js # Facade
│   ├── commands.js         # Command
│   ├── observable.js       # Observer
│   └── ...
├── context/ components/ pages/   # React 화면
tests/                      # Vitest 단위 테스트
firestore.rules             # Security Rules
```

계층은 `화면(pages/components) → Command → Facade(Service) → 규칙(domain) / 저장소(data) → Firebase` 순서로만 의존합니다.

## 적용한 디자인 패턴 (11종)

| # | 패턴 | 적용 기능 | 위치 |
|---|------|----------|------|
| 1 | **Singleton** | Firebase 앱·Auth·Firestore 연결을 하나만 유지 | `src/data/firebaseClient.js` `FirebaseClient.getInstance()` |
| 2 | **Repository** | Firestore 쿼리·구독·쓰기를 감추고 테스트 시 메모리 저장소로 교체 | `src/data/repositories.js` `FirestorePlanRepository`, `FirestoreRecordRepository` |
| 3 | **Adapter** | Firestore 문서·Timestamp ↔ 앱 객체 변환 (`FirestoreDataConverter`) | `src/data/firestoreAdapters.js` `planAdapter`, `recordAdapter` |
| 4 | **State** | 계획 상태별 수정·기록·삭제 가능 여부와 다음 상태 | `src/domain/planStates.js` `TodoState` 등 4개 |
| 5 | **Factory Method** | 상태 문자열 → State 객체 생성 | `src/domain/planStates.js` `createPlanState()` |
| 6 | **Factory** | 폼 입력 → 저장용 계획/기록 객체 생성 (정리·기본값) | `src/domain/planFactory.js` `PlanFactory` |
| 7 | **Strategy** | 계획 목록 정렬 기준 교체 | `src/domain/sortStrategies.js` `PlanSorter`, `sortStrategies` |
| 8 | **Chain of Responsibility** | 필수 → 형식 → 범위 → 일일 한도 순서의 입력 검사 | `src/domain/validation/validators.js` |
| 9 | **Observer** | Firestore 실시간 데이터·알림을 화면에 전달 | `src/services/observable.js` `PlanStore`, `NotificationCenter` |
| 10 | **Facade** | 검사·상태 확인·객체 생성·저장을 하나의 메서드로 제공 | `src/services/studyPlanService.js` `StudyPlanService` |
| 11 | **Command** | 사용자 요청을 객체로 만들어 일관된 알림 처리와 되돌리기 제공 | `src/services/commands.js` `CommandInvoker`, `*Command` |

> Factory Method와 Factory를 1종으로 세더라도 10종입니다.
> 패턴별 문제, 선택 이유, 구조도, 전후 비교는 [docs/REPORT_DRAFT.md](docs/REPORT_DRAFT.md)에 있습니다.

## Firestore 데이터 구조

```
plans/{planId}
  ownerId: string (작성자 UID)
  title: string (1~50자)
  subject: string (≤20자, 기본 '기타')
  memo: string (≤300자)
  dueDate: 'YYYY-MM-DD'
  targetMinutes: int (10~100000)
  status: 'todo' | 'in_progress' | 'done' | 'archived'
  createdAt, updatedAt: timestamp

records/{recordId}
  ownerId: string
  planId: string → plans/{planId}
  studyDate: 'YYYY-MM-DD'
  minutes: int (1~1440)
  memo: string (≤200자)
  createdAt: timestamp
```

| 데이터 | 읽기 | 생성 | 수정 | 삭제 |
|--------|------|------|------|------|
| plans | 본인 | 본인, status=todo | 본인, 허용된 상태 전환만, 완료·보관 시 status 외 변경 금지 | 본인, status=todo 일 때만 |
| records | 본인 | 본인, 연결된 계획이 본인 소유이고 todo/in_progress | 불가 | 본인, 연결된 계획이 todo/in_progress |

## 테스트

```
tests/domain.test.js      State, Chain, Factory, Strategy, 달성률(저장 대기 제외), 날짜   21개
tests/service.test.js     Facade(서비스 규칙), Observer, Command(성공/실패/되돌리기)     14개
tests/singleton.test.js   Singleton (같은 인스턴스, new 금지)                            2개
tests/writeGuard.test.js  오프라인·무응답 저장 실패 처리 (Issue #1)                       6개
```

`StudyPlanService`는 저장소를 생성자로 주입받습니다. 그래서 테스트에서는 Firestore 대신 메모리 저장소(`tests/fakes.js`)를 넣어 네트워크 없이 서비스 규칙을 검증합니다.

## 채점용 정보

- 접속 주소: http://s.jedutools.io:22071 (http로 접속, Chrome 주소창의 "주의 요함"은 https가 아니라서 뜨는 표시입니다)
- 테스트 계정은 LMS 제출란에 적습니다. 저장소에는 넣지 않습니다. 계정 A는 데이터 소유자, 계정 B는 권한 확인용 다른 사용자입니다.
- 시연 영상: https://youtu.be/hXqS6mBCXko
- 기능 확인 순서:
  1. 계정 A로 로그인
  2. 새 계획 추가 (빈 제목이나 목표 5분을 넣으면 필드별 오류 표시)
  3. 상세 화면에서 기록 추가 (달성률 자동 계산, 자동으로 진행 중이 됨)
  4. 완료 처리 (수정·기록 버튼이 사라짐)
  5. 새로고침과 재로그인 후 데이터가 남아 있는지 확인
  6. 상세 화면 주소를 복사한 뒤 로그아웃하고 계정 B로 로그인해 그 주소로 접속 → "계획을 찾을 수 없습니다"
- 검증 결과와 캡처: [docs/REPORT_DRAFT.md](docs/REPORT_DRAFT.md) 4장과 부록
