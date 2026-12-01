import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useApp, usePlanStore } from '../context/AppContext.jsx';
import Loading from '../components/Loading.jsx';
import PlanForm from '../components/PlanForm.jsx';
import RecordForm from '../components/RecordForm.jsx';
import { ProgressBar, StatusBadge } from '../components/PlanBits.jsx';
import {
  AddRecordCommand,
  ChangeStatusCommand,
  DeletePlanCommand,
  DeleteRecordCommand,
  UpdatePlanCommand,
} from '../services/commands.js';
import { buildPlanViews, formatMinutes } from '../domain/progress.js';
import { dDayLabel, todayString } from '../domain/dateUtils.js';

export default function PlanDetailPage() {
  const { planId } = useParams();
  const navigate = useNavigate();
  const { planService, invoker } = useApp();
  const { plans, records, plansLoaded, recordsLoaded } = usePlanStore();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const today = todayString();

  const plan = useMemo(() => {
    const target = plans.filter((p) => p.id === planId);
    return buildPlanViews(target, records, today)[0] ?? null;
  }, [plans, records, planId, today]);

  const planRecords = useMemo(
    () =>
      records
        .filter((r) => r.planId === planId)
        .sort((a, b) => b.studyDate.localeCompare(a.studyDate) || (b.createdAt ?? 0) - (a.createdAt ?? 0)),
    [records, planId],
  );

  if (!plansLoaded || !recordsLoaded) return <Loading />;
  if (!plan) {
    return (
      <div className="empty">
        <p>계획을 찾을 수 없습니다. 삭제되었거나 접근 권한이 없습니다.</p>
        <Link to="/" className="btn ghost">목록으로</Link>
      </div>
    );
  }

  const { state, progress } = plan;

  const runBusy = async (command) => {
    setBusy(true);
    const result = await invoker.run(command);
    setBusy(false);
    return result;
  };

  const handleUpdate = async (values) => {
    const result = await invoker.run(new UpdatePlanCommand(planService, plan.id, values));
    if (result.ok) setEditing(false);
    return result;
  };

  const handleDelete = async () => {
    if (!window.confirm(`'${plan.title}' 계획을 삭제할까요?`)) return;
    const result = await runBusy(new DeletePlanCommand(planService, plan.id));
    if (result.ok) navigate('/', { replace: true });
  };

  return (
    <div className="stack">
      <Link to="/" className="back-link">← 목록으로</Link>

      <section className="card">
        <div className="detail-head">
          <div>
            <div className="plan-card-head">
              <StatusBadge state={state} />
              <span className="subject">{plan.subject}</span>
              <span className={`dday ${plan.overdue ? 'late' : ''}`}>{dDayLabel(plan.dueDate, today)}</span>
            </div>
            <h1>{plan.title}</h1>
            <p className="muted">마감일 {plan.dueDate}</p>
            {plan.memo && <p className="memo">{plan.memo}</p>}
          </div>
          <div className="detail-actions">
            {state.nextActions().map((action) => (
              <button
                key={action.to}
                className="btn"
                disabled={busy}
                onClick={() => runBusy(new ChangeStatusCommand(planService, plan.id, action.to))}
              >
                {action.label}
              </button>
            ))}
            {state.canEdit() && !editing && (
              <button className="btn ghost" onClick={() => setEditing(true)} disabled={busy}>
                수정
              </button>
            )}
            {state.canDelete() && (
              <button className="btn danger" onClick={handleDelete} disabled={busy}>
                삭제
              </button>
            )}
          </div>
        </div>

        <div className="progress-block">
          <ProgressBar rate={progress.rate} />
          <div className="plan-card-foot">
            <span>
              {formatMinutes(progress.totalMinutes)} / 목표 {formatMinutes(plan.targetMinutes)}
              {!progress.achieved && ` · 남은 시간 ${formatMinutes(progress.remainingMinutes)}`}
            </span>
            <strong>{progress.rate}%</strong>
          </div>
          {progress.achieved && plan.status === 'in_progress' && (
            <p className="info-text">🎉 목표 시간을 달성했습니다! '완료 처리'를 눌러 마무리하세요.</p>
          )}
        </div>

        {state.lockedReason() && !state.canEdit() && <p className="info-text">🔒 {state.lockedReason()}</p>}

        {editing && (
          <div className="edit-box">
            <h2>계획 수정</h2>
            <PlanForm
              initialValues={{
                title: plan.title,
                subject: plan.subject,
                dueDate: plan.dueDate,
                targetMinutes: String(plan.targetMinutes),
                memo: plan.memo,
              }}
              submitLabel="수정 저장"
              onSubmit={handleUpdate}
              onCancel={() => setEditing(false)}
            />
          </div>
        )}
      </section>

      <section className="card">
        <h2>학습 기록 <span className="muted">({planRecords.length}건)</span></h2>
        {state.canManageRecords() && (
          <RecordForm onSubmit={(values) => invoker.run(new AddRecordCommand(planService, plan.id, values))} />
        )}
        {planRecords.length === 0 ? (
          <p className="empty-inline">아직 학습 기록이 없습니다.</p>
        ) : (
          <ul className="record-list">
            {planRecords.map((record) => (
              <li key={record.id}>
                <span className="record-date">{record.studyDate}</span>
                <strong>{formatMinutes(record.minutes)}</strong>
                {record.pending && (
                  <span className="pending-tag" title="서버에 아직 반영되지 않아 달성률에 포함하지 않았습니다">저장 대기</span>
                )}
                <span className="record-memo">{record.memo}</span>
                {state.canManageRecords() && (
                  <button
                    className="btn small ghost"
                    disabled={busy}
                    onClick={() => runBusy(new DeleteRecordCommand(planService, record.id))}
                  >
                    삭제
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
