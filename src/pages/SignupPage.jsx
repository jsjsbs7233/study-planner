import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';
import FormField from '../components/FormField.jsx';
import { toUserMessage } from '../services/errorMessages.js';

function validate({ displayName, email, password, passwordConfirm }) {
  const errors = {};
  if (!displayName.trim()) errors.displayName = '이름을 입력해주세요.';
  else if (displayName.trim().length > 20) errors.displayName = '이름은 20자 이하로 입력해주세요.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errors.email = '올바른 이메일을 입력해주세요.';
  if (password.length < 6) errors.password = '비밀번호는 6자 이상이어야 합니다.';
  if (password !== passwordConfirm) errors.passwordConfirm = '비밀번호가 일치하지 않습니다.';
  return errors;
}

export default function SignupPage() {
  const { signUp } = useApp();
  const [values, setValues] = useState({ displayName: '', email: '', password: '', passwordConfirm: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const update = (field) => (event) => setValues((prev) => ({ ...prev, [field]: event.target.value }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    const errors = validate(values);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    setError('');
    try {
      await signUp(values);
    } catch (err) {
      setError(toUserMessage(err));
      setSubmitting(false);
    }
  };

  return (
    <main className="center-page">
      <div className="card narrow">
        <h1 className="auth-title">회원가입</h1>
        <form className="form" onSubmit={handleSubmit} noValidate>
          <FormField label="이름" error={fieldErrors.displayName}>
            <input value={values.displayName} onChange={update('displayName')} />
          </FormField>
          <FormField label="이메일" error={fieldErrors.email}>
            <input type="email" autoComplete="email" value={values.email} onChange={update('email')} />
          </FormField>
          <FormField label="비밀번호" error={fieldErrors.password} hint="6자 이상">
            <input type="password" autoComplete="new-password" value={values.password} onChange={update('password')} />
          </FormField>
          <FormField label="비밀번호 확인" error={fieldErrors.passwordConfirm}>
            <input type="password" autoComplete="new-password" value={values.passwordConfirm} onChange={update('passwordConfirm')} />
          </FormField>
          {error && <p className="error-box">{error}</p>}
          <button type="submit" className="btn primary block" disabled={submitting}>
            {submitting ? '가입 중...' : '가입하기'}
          </button>
        </form>
        <p className="muted center">
          이미 계정이 있나요? <Link to="/login">로그인</Link>
        </p>
      </div>
    </main>
  );
}
