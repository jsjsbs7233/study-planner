import { describe, expect, it } from 'vitest';
import { STATUS, createPlanState } from '../src/domain/planStates.js';
import { validatePlanInput, validateRecordInput } from '../src/domain/validation/planValidation.js';
import { chain, RequiredValidator, MaxLengthValidator } from '../src/domain/validation/validators.js';
import { PlanFactory } from '../src/domain/planFactory.js';
import { PlanSorter, sortStrategies } from '../src/domain/sortStrategies.js';
import { buildPlanViews, calculateProgress, isOverdue, summarize } from '../src/domain/progress.js';
import { dDayLabel, isDateString } from '../src/domain/dateUtils.js';

const TODAY = '2026-12-01';

describe('State: 계획 상태별 허용 행동', () => {
  it('시작 전 계획은 수정·기록·삭제 가능, 기록 추가 시 진행 중으로 전환', () => {
    const s = createPlanState(STATUS.TODO);
    expect([s.canEdit(), s.canManageRecords(), s.canDelete()]).toEqual([true, true, true]);
    expect(s.statusAfterRecordAdded()).toBe(STATUS.IN_PROGRESS);
  });

  it('진행 중 계획은 삭제 불가, 완료로 전환 가능', () => {
    const s = createPlanState(STATUS.IN_PROGRESS);
    expect(s.canDelete()).toBe(false);
    expect(s.canTransitionTo(STATUS.DONE)).toBe(true);
    expect(s.canTransitionTo(STATUS.TODO)).toBe(false);
  });

  it('완료된 계획은 수정·기록 불가, 다시 진행/보관만 가능', () => {
    const s = createPlanState(STATUS.DONE);
    expect([s.canEdit(), s.canManageRecords(), s.canDelete()]).toEqual([false, false, false]);
    expect(s.nextActions().map((a) => a.to)).toEqual([STATUS.IN_PROGRESS, STATUS.ARCHIVED]);
  });

  it('보관된 계획은 복원만 가능', () => {
    const s = createPlanState(STATUS.ARCHIVED);
    expect(s.canTransitionTo(STATUS.IN_PROGRESS)).toBe(true);
    expect(s.canTransitionTo(STATUS.DONE)).toBe(false);
  });

  it('알 수 없는 상태는 Factory Method 에서 오류', () => {
    expect(() => createPlanState('unknown')).toThrow();
  });
});

describe('Chain of Responsibility: 입력 검사', () => {
  it('사슬의 첫 실패 메시지만 반환', () => {
    const v = chain(new RequiredValidator('제목'), new MaxLengthValidator('제목', 3));
    expect(v.validate('')).toBe('제목을(를) 입력해주세요.');
    expect(v.validate('abcd')).toBe('제목은(는) 3자 이하로 입력해주세요.');
    expect(v.validate('abc')).toBeNull();
  });

  const valid = { title: '자료구조', subject: '', memo: '', dueDate: '2026-12-10', targetMinutes: '600' };

  it('정상 계획 입력은 오류 없음', () => {
    expect(validatePlanInput(valid, { today: TODAY })).toEqual({});
  });

  it('빈 제목, 지난 마감일, 범위 밖 목표 시간을 거절', () => {
    const errors = validatePlanInput(
      { ...valid, title: '  ', dueDate: '2026-11-30', targetMinutes: '5' },
      { today: TODAY },
    );
    expect(Object.keys(errors).sort()).toEqual(['dueDate', 'targetMinutes', 'title']);
  });

  it('소수/문자 목표 시간을 거절', () => {
    expect(validatePlanInput({ ...valid, targetMinutes: '12.5' }, { today: TODAY }).targetMinutes).toMatch('정수');
    expect(validatePlanInput({ ...valid, targetMinutes: 'abc' }, { today: TODAY }).targetMinutes).toMatch('정수');
  });

  it('수정 모드에서는 지난 마감일을 허용', () => {
    expect(validatePlanInput({ ...valid, dueDate: '2026-11-01' }, { today: TODAY, mode: 'update' })).toEqual({});
  });

  it('학습 기록: 미래 날짜, 하루 1440분 초과를 거절', () => {
    expect(validateRecordInput({ studyDate: '2026-12-02', minutes: '30' }, { today: TODAY }).studyDate).toBeTruthy();
    const errors = validateRecordInput({ studyDate: TODAY, minutes: '100' }, { today: TODAY, minutesOnSameDay: 1400 });
    expect(errors.minutes).toMatch('1440');
    expect(validateRecordInput({ studyDate: TODAY, minutes: '40' }, { today: TODAY, minutesOnSameDay: 1400 })).toEqual({});
  });
});

describe('Factory: 저장용 객체 생성', () => {
  it('공백 제거, 숫자 변환, 기본값 채우기', () => {
    const plan = PlanFactory.createPlan({
      ownerId: 'u1', title: '  알고리즘 ', subject: ' ', memo: undefined, dueDate: '2026-12-10', targetMinutes: '300',
    });
    expect(plan).toEqual({
      ownerId: 'u1', title: '알고리즘', subject: '기타', memo: '', dueDate: '2026-12-10', targetMinutes: 300, status: STATUS.TODO,
    });
  });

  it('ownerId 없이 생성하면 오류', () => {
    expect(() => PlanFactory.createPlan({ title: 'a' })).toThrow();
  });
});

describe('Strategy: 정렬 기준 교체', () => {
  const items = [
    { title: 'B', dueDate: '2026-12-20', createdAt: 1, progress: { rate: 10 } },
    { title: 'A', dueDate: '2026-12-05', createdAt: 3, progress: { rate: 90 } },
    { title: 'C', dueDate: '2026-12-10', createdAt: 2, progress: { rate: 50 } },
  ];

  it('같은 Sorter 에 전략만 바꿔 다른 순서를 얻는다', () => {
    const sorter = new PlanSorter(sortStrategies.dueDate);
    expect(sorter.sort(items).map((i) => i.title)).toEqual(['A', 'C', 'B']);
    expect(sorter.setStrategy(sortStrategies.lowProgress).sort(items).map((i) => i.title)).toEqual(['B', 'C', 'A']);
    expect(sorter.setStrategy(sortStrategies.recent).sort(items).map((i) => i.title)).toEqual(['A', 'C', 'B']);
  });

  it('원본 배열은 바뀌지 않는다', () => {
    new PlanSorter(sortStrategies.title).sort(items);
    expect(items[0].title).toBe('B');
  });
});

describe('달성률 계산', () => {
  const plan = { id: 'p1', targetMinutes: 200, status: STATUS.IN_PROGRESS, dueDate: '2026-11-30' };

  it('누적/목표 비율을 내림해서 계산하고 100% 를 넘지 않는다', () => {
    expect(calculateProgress(plan, [{ minutes: 50 }, { minutes: 49 }]).rate).toBe(49);
    const over = calculateProgress(plan, [{ minutes: 300 }]);
    expect(over.rate).toBe(100);
    expect(over.achieved).toBe(true);
    expect(over.remainingMinutes).toBe(0);
  });

  it('서버에 반영되지 않은(저장 대기) 기록은 달성률에 포함하지 않는다 (Issue #1)', () => {
    const progress = calculateProgress(plan, [{ minutes: 30 }, { minutes: 10, pending: true }]);
    expect(progress).toMatchObject({ totalMinutes: 30, rate: 15, recordCount: 1 });
  });

  it('마감이 지난 미완료 계획만 지연으로 표시', () => {
    expect(isOverdue(plan, TODAY)).toBe(true);
    expect(isOverdue({ ...plan, status: STATUS.DONE }, TODAY)).toBe(false);
  });

  it('요약 통계는 보관된 계획을 제외한다', () => {
    const views = buildPlanViews(
      [
        { id: 'a', targetMinutes: 100, status: STATUS.DONE, dueDate: '2026-12-10' },
        { id: 'b', targetMinutes: 100, status: STATUS.IN_PROGRESS, dueDate: '2026-12-10' },
        { id: 'c', targetMinutes: 100, status: STATUS.ARCHIVED, dueDate: '2026-12-10' },
      ],
      [
        { planId: 'a', minutes: 100 },
        { planId: 'b', minutes: 50 },
        { planId: 'c', minutes: 100 },
      ],
      TODAY,
    );
    expect(summarize(views)).toMatchObject({ total: 2, done: 1, inProgress: 1, averageRate: 75, totalMinutes: 150 });
  });
});

describe('날짜 유틸', () => {
  it('존재하지 않는 날짜를 거절', () => {
    expect(isDateString('2026-02-30')).toBe(false);
    expect(isDateString('2026-02-28')).toBe(true);
  });
  it('D-day 라벨', () => {
    expect(dDayLabel('2026-12-03', TODAY)).toBe('D-2');
    expect(dDayLabel(TODAY, TODAY)).toBe('D-Day');
    expect(dDayLabel('2026-11-30', TODAY)).toBe('D+1');
  });
});
