import { STATUS, createPlanState } from './planStates.js';

/**
 * 계획 1개의 달성 현황: 누적 학습 시간 / 목표 시간
 * 서버에 아직 반영되지 않은 기록(pending)은 저장이 확정되지 않았으므로 계산에서 뺀다. (Issue #1)
 */
export function calculateProgress(plan, allRecords) {
  const records = allRecords.filter((r) => !r.pending);
  const totalMinutes = records.reduce((sum, r) => sum + r.minutes, 0);
  const rate = plan.targetMinutes > 0 ? Math.min(100, Math.floor((totalMinutes / plan.targetMinutes) * 100)) : 0;
  return {
    totalMinutes,
    remainingMinutes: Math.max(0, plan.targetMinutes - totalMinutes),
    rate,
    achieved: totalMinutes >= plan.targetMinutes,
    recordCount: records.length,
  };
}

/** 마감일이 지났는데 아직 끝나지 않은 계획인지 */
export function isOverdue(plan, today) {
  return (plan.status === STATUS.TODO || plan.status === STATUS.IN_PROGRESS) && plan.dueDate < today;
}

/** 화면 표시용 계획 정보(진행률·상태 객체·지연 여부 포함) */
export function buildPlanViews(plans, records, today) {
  const byPlan = new Map();
  for (const record of records) {
    if (!byPlan.has(record.planId)) byPlan.set(record.planId, []);
    byPlan.get(record.planId).push(record);
  }
  return plans.map((plan) => ({
    ...plan,
    state: createPlanState(plan.status),
    progress: calculateProgress(plan, byPlan.get(plan.id) ?? []),
    overdue: isOverdue(plan, today),
  }));
}

/** 대시보드 요약 (보관된 계획은 통계에서 제외) */
export function summarize(planViews) {
  const active = planViews.filter((p) => p.status !== STATUS.ARCHIVED);
  const count = (status) => active.filter((p) => p.status === status).length;
  const totalMinutes = active.reduce((sum, p) => sum + p.progress.totalMinutes, 0);
  const averageRate = active.length
    ? Math.round(active.reduce((sum, p) => sum + p.progress.rate, 0) / active.length)
    : 0;
  return {
    total: active.length,
    todo: count(STATUS.TODO),
    inProgress: count(STATUS.IN_PROGRESS),
    done: count(STATUS.DONE),
    overdue: active.filter((p) => p.overdue).length,
    totalMinutes,
    averageRate,
  };
}

/** 특정 날짜에 이미 기록된 분 합계 (모든 계획 합산) */
export function minutesOnDate(records, studyDate) {
  return records.filter((r) => r.studyDate === studyDate).reduce((sum, r) => sum + r.minutes, 0);
}

export function formatMinutes(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}분`;
  return m === 0 ? `${h}시간` : `${h}시간 ${m}분`;
}
