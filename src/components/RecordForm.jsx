import { useState } from 'react';
import FormField from './FormField.jsx';
import { todayString } from '../domain/dateUtils.js';

export default function RecordForm({ onSubmit }) {
  const [values, setValues] = useState(() => ({ studyDate: todayString(), minutes: '', memo: '' }));
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const update = (field) => (event) => setValues((prev) => ({ ...prev, [field]: event.target.value }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    const result = await onSubmit(values);
    setSubmitting(false);
    if (result.ok) {
      setFieldErrors({});
      setValues((prev) => ({ ...prev, minutes: '', memo: '' }));
    } else {
      setFieldErrors(result.error?.fieldErrors ?? {});
    }
  };

  return (
    <form className="form record-form" onSubmit={handleSubmit} noValidate>
      <div className="form-grid three">
        <FormField label="학습 날짜" error={fieldErrors.studyDate}>
          <input type="date" value={values.studyDate} max={todayString()} onChange={update('studyDate')} />
        </FormField>
        <FormField label="학습 시간(분)" error={fieldErrors.minutes}>
          <input type="number" inputMode="numeric" value={values.minutes} onChange={update('minutes')} placeholder="예: 50" />
        </FormField>
        <FormField label="메모" error={fieldErrors.memo}>
          <input value={values.memo} onChange={update('memo')} placeholder="공부한 내용" />
        </FormField>
      </div>
      <div className="form-actions">
        <button type="submit" className="btn primary" disabled={submitting}>
          {submitting ? '저장 중...' : '기록 추가'}
        </button>
      </div>
    </form>
  );
}
