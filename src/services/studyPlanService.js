/**
 * [디자인 패턴] Facade
 * 계획 하나를 저장하려면 "입력 검사(Chain) → 상태 규칙 확인(State) → 저장 객체 생성(Factory)
 * → 저장(Repository)" 을 순서대로 거쳐야 한다. 화면이 이 순서를 직접 알면 컴포넌트마다
 * 같은 코드가 반복되므로, StudyPlanService 가 하나의 단순한 창구가 되어 이 과정을 감싼다.
 * 화면(그리고 Command)은 service.createPlan(input) 처럼 한 줄만 호출한다.
 *
 * 저장소·스토어·날짜 함수는 생성자로 주입받으므로 테스트에서 가짜 객체로 교체할 수 있다.
 */
import { ValidationError, RuleViolationError } from '../domain/errors.js';
import { PlanFactory } from '../domain/planFactory.js';
import { createPlanState } from '../domain/planStates.js';
import { minutesOnDate } from '../domain/progress.js';
import { todayString } from '../domain/dateUtils.js';
import { hasErrors, validatePlanInput, validateRecordInput } from '../domain/validation/planValidation.js';
import { toUserMessage } from './errorMessages.js';

export class StudyPlanService {
  constructor({ planRepository, recordRepository, store, today = todayString }) {
    this.planRepository = planRepository;
    this.recordRepository = recordRepository;
    this.store = store;
    this.today = today;
    this.uid = null;
    this.unsubscribers = [];
  }

  /* ---------- 구독 (로그인 / 로그아웃) ---------- */

  start(uid) {
    this.stop();
    this.uid = uid;
    const onError = (error) => this.store.setState({ error: toUserMessage(error) });
    this.unsubscribers = [
      this.planRepository.subscribeByOwner(
        uid,
        (plans) => this.store.setState({ plans, plansLoaded: true, error: null }),
        onError,
      ),
      this.recordRepository.subscribeByOwner(
        uid,
        (records) => this.store.setState({ records, recordsLoaded: true }),
        onError,
      ),
    ];
  }

  stop() {
    this.unsubscribers.forEach((unsubscribe) => unsubscribe());
    this.unsubscribers = [];
    this.uid = null;
    this.store.reset();
  }

  /* ---------- 조회 ---------- */

  findPlan(planId) {
    return this.store.getState().plans.find((plan) => plan.id === planId) ?? null;
  }

  #requireLogin() {
    if (!this.uid) throw new RuleViolationError('로그인이 필요합니다.');
  }

  #requirePlan(planId) {
    const plan = this.findPlan(planId);
    if (!plan) throw new RuleViolationError('계획을 찾을 수 없습니다.');
    return plan;
  }

  /* ---------- 계획 ---------- */

  async createPlan(input) {
    this.#requireLogin();
    const errors = validatePlanInput(input, { today: this.today(), mode: 'create' });
    if (hasErrors(errors)) throw new ValidationError(errors);
    const plan = PlanFactory.createPlan({ ...input, ownerId: this.uid });
    return this.planRepository.create(plan);
  }

  /** 수정 후, 되돌리기에 쓸 수 있도록 수정 전 값을 반환 */
  async updatePlan(planId, input) {
    this.#requireLogin();
    const plan = this.#requirePlan(planId);
    const state = createPlanState(plan.status);
    if (!state.canEdit()) throw new RuleViolationError(state.lockedReason());

    const errors = validatePlanInput(input, { today: this.today(), mode: 'update' });
    if (hasErrors(errors)) throw new ValidationError(errors);

    const previous = PlanFactory.createPlanUpdate(plan);
    await this.planRepository.update(planId, PlanFactory.createPlanUpdate(input));
    return previous;
  }

  async changeStatus(planId, nextStatus) {
    this.#requireLogin();
    const plan = this.#requirePlan(planId);
    const state = createPlanState(plan.status);
    if (!state.canTransitionTo(nextStatus)) {
      const nextLabel = createPlanState(nextStatus).label;
      throw new RuleViolationError(`'${state.label}' 상태에서는 '${nextLabel}'(으)로 바꿀 수 없습니다.`);
    }
    await this.planRepository.update(planId, { status: nextStatus });
    return plan.status;
  }

  async deletePlan(planId) {
    this.#requireLogin();
    const plan = this.#requirePlan(planId);
    const state = createPlanState(plan.status);
    if (!state.canDelete()) {
      throw new RuleViolationError(state.lockedReason() || '이 계획은 삭제할 수 없습니다. 보관 기능을 이용하세요.');
    }
    await this.planRepository.delete(planId);
  }

  /* ---------- 학습 기록 ---------- */

  async addRecord(planId, input) {
    this.#requireLogin();
    const plan = this.#requirePlan(planId);
    const state = createPlanState(plan.status);
    if (!state.canManageRecords()) throw new RuleViolationError(state.lockedReason());

    const { records } = this.store.getState();
    const errors = validateRecordInput(input, {
      today: this.today(),
      minutesOnSameDay: minutesOnDate(records, input.studyDate),
    });
    if (hasErrors(errors)) throw new ValidationError(errors);

    const record = PlanFactory.createRecord({ ...input, ownerId: this.uid, planId });
    const recordId = await this.recordRepository.create(record);

    // State 가 정한 "기록 추가 후 상태"로 자동 전환 (시작 전 → 진행 중)
    const nextStatus = state.statusAfterRecordAdded();
    if (nextStatus !== plan.status) {
      await this.planRepository.update(planId, { status: nextStatus });
    }
    return recordId;
  }

  async deleteRecord(recordId) {
    this.#requireLogin();
    const record = this.store.getState().records.find((r) => r.id === recordId);
    if (!record) throw new RuleViolationError('기록을 찾을 수 없습니다.');
    const state = createPlanState(this.#requirePlan(record.planId).status);
    if (!state.canManageRecords()) throw new RuleViolationError(state.lockedReason());
    await this.recordRepository.delete(recordId);
  }
}
