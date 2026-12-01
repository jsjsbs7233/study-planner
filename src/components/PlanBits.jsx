import { Link } from 'react-router-dom';
import { dDayLabel } from '../domain/dateUtils.js';
import { formatMinutes } from '../domain/progress.js';

export function StatusBadge({ state }) {
  return <span className={`badge status-${state.status}`}>{state.label}</span>;
}

export function ProgressBar({ rate }) {
  return (
    <div className="progress" role="progressbar" aria-valuenow={rate} aria-valuemin={0} aria-valuemax={100}>
      <div className="progress-fill" style={{ width: `${rate}%` }} />
    </div>
  );
}

export function PlanCard({ plan, today }) {
  return (
    <Link to={`/plans/${plan.id}`} className={`plan-card ${plan.overdue ? 'overdue' : ''}`}>
      <div className="plan-card-head">
        <StatusBadge state={plan.state} />
        <span className="subject">{plan.subject}</span>
        <span className={`dday ${plan.overdue ? 'late' : ''}`}>{dDayLabel(plan.dueDate, today)}</span>
      </div>
      <h3>
        {plan.title}
        {plan.pending && <span className="pending-tag">저장 대기</span>}
      </h3>
      <ProgressBar rate={plan.progress.rate} />
      <div className="plan-card-foot">
        <span>
          {formatMinutes(plan.progress.totalMinutes)} / {formatMinutes(plan.targetMinutes)}
        </span>
        <strong>{plan.progress.rate}%</strong>
      </div>
      {plan.overdue && <p className="warn-text">마감일이 지났습니다</p>}
    </Link>
  );
}

export function SummaryCards({ summary }) {
  const items = [
    { label: '전체 계획', value: summary.total },
    { label: '진행 중', value: summary.inProgress },
    { label: '완료', value: summary.done },
    { label: '평균 달성률', value: `${summary.averageRate}%` },
    { label: '누적 학습', value: formatMinutes(summary.totalMinutes) },
    { label: '마감 지남', value: summary.overdue, warn: summary.overdue > 0 },
  ];
  return (
    <section className="summary">
      {items.map((item) => (
        <div key={item.label} className={`summary-item ${item.warn ? 'warn' : ''}`}>
          <span className="summary-label">{item.label}</span>
          <strong className="summary-value">{item.value}</strong>
        </div>
      ))}
    </section>
  );
}
