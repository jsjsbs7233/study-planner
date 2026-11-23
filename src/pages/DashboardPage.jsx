import { useMemo, useState } from 'react';
import { useApp, usePlanStore } from '../context/AppContext.jsx';
import Loading from '../components/Loading.jsx';
import PlanForm from '../components/PlanForm.jsx';
import { PlanCard, SummaryCards } from '../components/PlanBits.jsx';
import { CreatePlanCommand } from '../services/commands.js';
import { buildPlanViews, summarize } from '../domain/progress.js';
import { PlanSorter, sortStrategies } from '../domain/sortStrategies.js';
import { STATUS } from '../domain/planStates.js';
import { todayString } from '../domain/dateUtils.js';

const FILTERS = {
  active: { label: '진행할 계획', match: (p) => p.status === STATUS.TODO || p.status === STATUS.IN_PROGRESS },
  done: { label: '완료', match: (p) => p.status === STATUS.DONE },
  archived: { label: '보관됨', match: (p) => p.status === STATUS.ARCHIVED },
  all: { label: '전체', match: () => true },
};

export default function DashboardPage() {
  const { planService, invoker, user } = useApp();
  const { plans, records, plansLoaded, recordsLoaded, error } = usePlanStore();
  const [showForm, setShowForm] = useState(false);
  const [filterKey, setFilterKey] = useState('active');
  const [sortKey, setSortKey] = useState('dueDate');
  const today = todayString();

  const views = useMemo(() => buildPlanViews(plans, records, today), [plans, records, today]);
  const summary = useMemo(() => summarize(views), [views]);
  const visible = useMemo(() => {
    const sorter = new PlanSorter(sortStrategies[sortKey]); // Strategy 교체
    return sorter.sort(views.filter(FILTERS[filterKey].match));
  }, [views, filterKey, sortKey]);

  const handleCreate = async (values) => {
    const result = await invoker.run(new CreatePlanCommand(planService, values));
    if (result.ok) setShowForm(false);
    return result;
  };

  if (error) {
    return (
      <div className="card">
        <h2>데이터를 불러오지 못했습니다</h2>
        <p className="error-box">{error}</p>
      </div>
    );
  }
  if (!plansLoaded || !recordsLoaded) return <Loading message="학습 계획을 불러오는 중..." />;

  return (
    <div className="stack">
      <section className="page-head">
        <div>
          <h1>{user.displayName ? `${user.displayName}님의 학습 계획` : '나의 학습 계획'}</h1>
          <p className="muted">오늘은 {today} 입니다.</p>
        </div>
        <button className="btn primary" onClick={() => setShowForm((v) => !v)}>
          {showForm ? '닫기' : '+ 새 계획'}
        </button>
      </section>

      <SummaryCards summary={summary} />

      {showForm && (
        <section className="card">
          <h2>새 학습 계획</h2>
          <PlanForm submitLabel="계획 추가" onSubmit={handleCreate} onCancel={() => setShowForm(false)} />
        </section>
      )}

      <section className="toolbar">
        <div className="tabs" role="tablist">
          {Object.entries(FILTERS).map(([key, filter]) => (
            <button
              key={key}
              role="tab"
              aria-selected={filterKey === key}
              className={`tab ${filterKey === key ? 'active' : ''}`}
              onClick={() => setFilterKey(key)}
            >
              {filter.label}
            </button>
          ))}
        </div>
        <select value={sortKey} onChange={(e) => setSortKey(e.target.value)} aria-label="정렬 기준">
          {Object.entries(sortStrategies).map(([key, strategy]) => (
            <option key={key} value={key}>
              {strategy.label}
            </option>
          ))}
        </select>
      </section>

      {visible.length === 0 ? (
        <div className="empty">
          {plans.length === 0 ? (
            <>
              <p>아직 학습 계획이 없습니다.</p>
              <button className="btn primary" onClick={() => setShowForm(true)}>
                첫 계획 만들기
              </button>
            </>
          ) : (
            <p>'{FILTERS[filterKey].label}'에 해당하는 계획이 없습니다.</p>
          )}
        </div>
      ) : (
        <section className="plan-grid">
          {visible.map((plan) => (
            <PlanCard key={plan.id} plan={plan} today={today} />
          ))}
        </section>
      )}
    </div>
  );
}
