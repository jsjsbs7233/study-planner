import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StudyPlanService } from '../src/services/studyPlanService.js';
import { NotificationCenter, PlanStore } from '../src/services/observable.js';
import { AddRecordCommand, CommandInvoker, CreatePlanCommand, UpdatePlanCommand } from '../src/services/commands.js';
import { ValidationError, RuleViolationError } from '../src/domain/errors.js';
import { STATUS } from '../src/domain/planStates.js';
import { createFakeRepositories } from './fakes.js';

const TODAY = '2026-12-01';
const PLAN_INPUT = { title: '운영체제', subject: 'OS', memo: '', dueDate: '2026-12-15', targetMinutes: '120' };

let repos;
let store;
let service;

beforeEach(() => {
  repos = createFakeRepositories();
  store = new PlanStore();
  service = new StudyPlanService({ ...repos, store, today: () => TODAY });
  service.start('user-A');
});

const planOf = (id) => store.getState().plans.find((p) => p.id === id);

describe('Facade: StudyPlanService', () => {
  it('계획 생성 → 스토어에 반영 (본인 ownerId, todo 상태)', async () => {
    const id = await service.createPlan(PLAN_INPUT);
    expect(planOf(id)).toMatchObject({ ownerId: 'user-A', status: STATUS.TODO, targetMinutes: 120 });
  });

  it('잘못된 입력은 저장하지 않고 ValidationError', async () => {
    await expect(service.createPlan({ ...PLAN_INPUT, title: '' })).rejects.toBeInstanceOf(ValidationError);
    expect(store.getState().plans).toHaveLength(0);
  });

  it('첫 기록을 추가하면 시작 전 → 진행 중으로 자동 전환', async () => {
    const id = await service.createPlan(PLAN_INPUT);
    await service.addRecord(id, { studyDate: TODAY, minutes: '30', memo: '' });
    expect(planOf(id).status).toBe(STATUS.IN_PROGRESS);
    expect(store.getState().records).toHaveLength(1);
  });

  it('완료된 계획은 수정·기록 추가가 거절된다', async () => {
    const id = await service.createPlan(PLAN_INPUT);
    await service.changeStatus(id, STATUS.IN_PROGRESS);
    await service.changeStatus(id, STATUS.DONE);
    await expect(service.updatePlan(id, PLAN_INPUT)).rejects.toBeInstanceOf(RuleViolationError);
    await expect(service.addRecord(id, { studyDate: TODAY, minutes: '10' })).rejects.toBeInstanceOf(RuleViolationError);
  });

  it('허용되지 않은 상태 전환은 거절 (시작 전 → 완료)', async () => {
    const id = await service.createPlan(PLAN_INPUT);
    await expect(service.changeStatus(id, STATUS.DONE)).rejects.toThrow('바꿀 수 없습니다');
    expect(planOf(id).status).toBe(STATUS.TODO);
  });

  it('진행 중 계획은 삭제 불가, 시작 전 계획은 삭제 가능', async () => {
    const a = await service.createPlan(PLAN_INPUT);
    const b = await service.createPlan(PLAN_INPUT);
    await service.changeStatus(a, STATUS.IN_PROGRESS);
    await expect(service.deletePlan(a)).rejects.toBeInstanceOf(RuleViolationError);
    await service.deletePlan(b);
    expect(planOf(b)).toBeUndefined();
  });

  it('같은 날 기록 합계가 1440분을 넘으면 거절', async () => {
    const id = await service.createPlan(PLAN_INPUT);
    await service.addRecord(id, { studyDate: TODAY, minutes: '1400' });
    await expect(service.addRecord(id, { studyDate: TODAY, minutes: '41' })).rejects.toBeInstanceOf(ValidationError);
  });

  it('다른 사용자의 계획은 스토어에 들어오지 않는다', async () => {
    await repos.planRepository.create({ ...PLAN_INPUT, ownerId: 'user-B', status: STATUS.TODO });
    expect(store.getState().plans).toHaveLength(0);
  });

  it('로그아웃(stop) 후에는 요청이 거절되고 스토어가 비워진다', async () => {
    await service.createPlan(PLAN_INPUT);
    service.stop();
    expect(store.getState().plans).toHaveLength(0);
    await expect(service.createPlan(PLAN_INPUT)).rejects.toThrow('로그인');
  });
});

describe('Observer: PlanStore', () => {
  it('상태가 바뀌면 구독자에게 알리고, 해제 후에는 알리지 않는다', () => {
    const s = new PlanStore();
    const listener = vi.fn();
    const unsubscribe = s.subscribe(listener);
    s.setState({ plans: [] });
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    s.setState({ plans: [] });
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe('Command: CommandInvoker', () => {
  let notifications;
  let invoker;

  beforeEach(() => {
    vi.useFakeTimers();
    notifications = new NotificationCenter();
    invoker = new CommandInvoker(notifications);
  });

  it('성공하면 success 알림 + 되돌리기 버튼', async () => {
    const result = await invoker.run(new CreatePlanCommand(service, PLAN_INPUT));
    expect(result.ok).toBe(true);
    const [toast] = notifications.getState();
    expect(toast.type).toBe('success');
    expect(toast.action.label).toBe('되돌리기');
  });

  it('실패하면 성공 알림 없이 error 알림만 표시 (예외는 밖으로 던지지 않음)', async () => {
    repos.planRepository.failNext = Object.assign(new Error('denied'), { code: 'permission-denied' });
    const result = await invoker.run(new CreatePlanCommand(service, PLAN_INPUT));
    expect(result.ok).toBe(false);
    const toasts = notifications.getState();
    expect(toasts).toHaveLength(1);
    expect(toasts[0].type).toBe('error');
    expect(toasts[0].message).toMatch('권한');
    expect(store.getState().plans).toHaveLength(0);
  });

  it('기록 추가를 되돌리면 기록이 삭제된다', async () => {
    const id = await service.createPlan(PLAN_INPUT);
    const command = new AddRecordCommand(service, id, { studyDate: TODAY, minutes: '20' });
    await invoker.run(command);
    expect(store.getState().records).toHaveLength(1);
    await invoker.undo(command);
    expect(store.getState().records).toHaveLength(0);
  });

  it('계획 수정을 되돌리면 이전 값으로 복구된다', async () => {
    const id = await service.createPlan(PLAN_INPUT);
    const command = new UpdatePlanCommand(service, id, { ...PLAN_INPUT, title: '바뀐 제목', targetMinutes: '300' });
    await invoker.run(command);
    expect(planOf(id).title).toBe('바뀐 제목');
    await invoker.undo(command);
    expect(planOf(id)).toMatchObject({ title: '운영체제', targetMinutes: 120 });
  });
});
