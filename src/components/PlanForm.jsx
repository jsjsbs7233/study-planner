import { useState } from 'react';
import FormField from './FormField.jsx';
import { LIMITS } from '../domain/validation/planValidation.js';
import { todayString } from '../domain/dateUtils.js';

const EMPTY = { title: '', subject: '', dueDate: '', targetMinutes: '', memo: '' };

/**
 * 계획 등록/수정 폼. 화면은 입력과 오류 표시만 담당하고,
 * 실제 저장은 onSubmit(Command 실행)에 맡긴다. onSubmit 은 { ok, error } 를 반환.
 */
export default function PlanForm({ initialValues, submitLabel = '저장', onSubmit, onCancel }) {
  const [values, setValues] = useState(() => ({ ...EMPTY, ...initialValues }));
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const isCreate = !initialValues;

  const update = (field) => (event) => setValues((prev) => ({ ...prev, [field]: event.target.value }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    const result = await onSubmit(values);
    setSubmitting(false);
    if (result.ok) {
      setFieldErrors({});
      if (isCreate) setValues(EMPTY);
    } else {
      setFieldErrors(result.error?.fieldErrors ?? {});
    }
  };

  return (
    <form className="form" onSubmit={handleSubmit} noValidate>
      <div className="form-grid">
        <FormField label="제목 *" error={fieldErrors.title}>
          <input value={values.title} onChange={update('title')} maxLength={LIMITS.TITLE_MAX + 10} placeholder="예: 자료구조 기말고사 대비" />
        </FormField>
        <FormField label="과목" error={fieldErrors.subject} hint="비우면 '기타'">
          <input value={values.subject} onChange={update('subject')} placeholder="예: 자료구조" />
        </FormField>
        <FormField label="마감일 *" error={fieldErrors.dueDate}>
          <input type="date" value={values.dueDate} onChange={update('dueDate')} min={isCreate ? todayString() : undefined} />
        </FormField>
        <FormField label="목표 학습 시간(분) *" error={fieldErrors.targetMinutes} hint={`${LIMITS.TARGET_MIN}~${LIMITS.TARGET_MAX}분`}>
          <input type="number" inputMode="numeric" value={values.targetMinutes} onChange={update('targetMinutes')} placeholder="예: 600" />
        </FormField>
      </div>
      <FormField label="메모" error={fieldErrors.memo}>
        <textarea rows={2} value={values.memo} onChange={update('memo')} placeholder="범위, 참고 자료 등" />
      </FormField>
      <div className="form-actions">
        {onCancel && (
          <button type="button" className="btn ghost" onClick={onCancel} disabled={submitting}>
            취소
          </button>
        )}
        <button type="submit" className="btn primary" disabled={submitting}>
          {submitting ? '저장 중...' : submitLabel}
        </button>
      </div>
    </form>
  );
}
