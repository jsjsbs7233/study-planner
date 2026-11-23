/**
 * [디자인 패턴] Strategy
 * 계획 목록의 정렬 기준을 교체 가능한 전략 객체로 분리한다.
 * PlanSorter(Context)는 어떤 기준인지 모른 채 strategy.compare 만 호출한다.
 * 새 정렬 기준이 필요하면 전략 객체만 추가하면 되고 화면/정렬 코드는 바뀌지 않는다.
 */

export const sortStrategies = {
  dueDate: {
    label: '마감일 빠른 순',
    compare: (a, b) => a.dueDate.localeCompare(b.dueDate) || a.title.localeCompare(b.title),
  },
  progress: {
    label: '달성률 높은 순',
    compare: (a, b) => b.progress.rate - a.progress.rate || a.dueDate.localeCompare(b.dueDate),
  },
  lowProgress: {
    label: '달성률 낮은 순',
    compare: (a, b) => a.progress.rate - b.progress.rate || a.dueDate.localeCompare(b.dueDate),
  },
  recent: {
    label: '최근 등록 순',
    compare: (a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0),
  },
  title: {
    label: '제목 가나다 순',
    compare: (a, b) => a.title.localeCompare(b.title, 'ko'),
  },
};

export class PlanSorter {
  constructor(strategy = sortStrategies.dueDate) {
    this.strategy = strategy;
  }

  setStrategy(strategy) {
    this.strategy = strategy;
    return this;
  }

  /** 원본 배열을 바꾸지 않고 정렬된 새 배열을 반환 */
  sort(items) {
    return [...items].sort(this.strategy.compare);
  }
}
