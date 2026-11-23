/**
 * [디자인 패턴] State
 * 계획의 상태(todo / in_progress / done / archived)마다 허용되는 행동이 다르다.
 * if/switch 를 화면 곳곳에 흩어 두는 대신, 상태별 클래스가 "무엇을 할 수 있는지"를 스스로 답한다.
 *
 * [디자인 패턴] Factory Method
 * createPlanState(status) 가 문자열 상태값을 알맞은 State 객체로 바꿔 준다.
 */

export const STATUS = Object.freeze({
  TODO: 'todo',
  IN_PROGRESS: 'in_progress',
  DONE: 'done',
  ARCHIVED: 'archived',
});

export class PlanState {
  constructor(status, label) {
    this.status = status;
    this.label = label;
  }

  /** 제목·마감일·목표 시간 등 내용 수정 가능 여부 */
  canEdit() {
    return false;
  }

  /** 학습 기록 추가·삭제 가능 여부 */
  canManageRecords() {
    return false;
  }

  /** 계획 삭제 가능 여부 (기록이 쌓인 계획은 삭제 대신 보관) */
  canDelete() {
    return false;
  }

  /** 이 상태에서 이동할 수 있는 다음 상태와 버튼 문구 */
  nextActions() {
    return [];
  }

  canTransitionTo(status) {
    return this.nextActions().some((action) => action.to === status);
  }

  /** 학습 기록이 추가된 뒤의 상태 (기본: 그대로) */
  statusAfterRecordAdded() {
    return this.status;
  }

  /** 이 상태에서 거절되는 이유 (화면 안내용) */
  lockedReason() {
    return '';
  }
}

class TodoState extends PlanState {
  constructor() {
    super(STATUS.TODO, '시작 전');
  }
  canEdit() {
    return true;
  }
  canManageRecords() {
    return true;
  }
  canDelete() {
    return true;
  }
  nextActions() {
    return [
      { to: STATUS.IN_PROGRESS, label: '학습 시작' },
      { to: STATUS.ARCHIVED, label: '보관' },
    ];
  }
  /** 시작 전 계획에 첫 기록을 남기면 자동으로 '진행 중'이 된다 */
  statusAfterRecordAdded() {
    return STATUS.IN_PROGRESS;
  }
}

class InProgressState extends PlanState {
  constructor() {
    super(STATUS.IN_PROGRESS, '진행 중');
  }
  canEdit() {
    return true;
  }
  canManageRecords() {
    return true;
  }
  nextActions() {
    return [
      { to: STATUS.DONE, label: '완료 처리' },
      { to: STATUS.ARCHIVED, label: '보관' },
    ];
  }
  lockedReason() {
    return '진행 기록이 있는 계획은 삭제할 수 없습니다. 보관 기능을 이용하세요.';
  }
}

class DoneState extends PlanState {
  constructor() {
    super(STATUS.DONE, '완료');
  }
  nextActions() {
    return [
      { to: STATUS.IN_PROGRESS, label: '다시 진행' },
      { to: STATUS.ARCHIVED, label: '보관' },
    ];
  }
  lockedReason() {
    return '완료된 계획은 수정하거나 기록을 바꿀 수 없습니다. 수정하려면 "다시 진행"을 누르세요.';
  }
}

class ArchivedState extends PlanState {
  constructor() {
    super(STATUS.ARCHIVED, '보관됨');
  }
  nextActions() {
    return [{ to: STATUS.IN_PROGRESS, label: '복원' }];
  }
  lockedReason() {
    return '보관된 계획은 읽기 전용입니다. 수정하려면 먼저 복원하세요.';
  }
}

const STATE_INSTANCES = {
  [STATUS.TODO]: new TodoState(),
  [STATUS.IN_PROGRESS]: new InProgressState(),
  [STATUS.DONE]: new DoneState(),
  [STATUS.ARCHIVED]: new ArchivedState(),
};

/** Factory Method: 상태 문자열 → State 객체 */
export function createPlanState(status) {
  const state = STATE_INSTANCES[status];
  if (!state) {
    throw new Error(`알 수 없는 계획 상태입니다: ${status}`);
  }
  return state;
}

export const STATUS_OPTIONS = Object.values(STATUS).map((status) => ({
  value: status,
  label: createPlanState(status).label,
}));
