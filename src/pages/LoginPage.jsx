import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';
import FormField from '../components/FormField.jsx';
import { toUserMessage } from '../services/errorMessages.js';

export default function LoginPage() {
  const { authService } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!email.trim() || !password) {
      setError('이메일과 비밀번호를 모두 입력해주세요.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await authService.signIn({ email, password });
      // 성공하면 onAuthStateChanged → GuestOnly 가 대시보드로 이동시킨다
    } catch (err) {
      setError(toUserMessage(err));
      setSubmitting(false);
    }
  };

  return (
    <main className="center-page">
      <div className="card narrow">
        <h1 className="auth-title">📘 스터디 플래너</h1>
        <p className="muted">학습 계획을 세우고, 기록하고, 달성률을 확인하세요.</p>
        <form className="form" onSubmit={handleSubmit} noValidate>
          <FormField label="이메일">
            <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </FormField>
          <FormField label="비밀번호">
            <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </FormField>
          {error && <p className="error-box">{error}</p>}
          <button type="submit" className="btn primary block" disabled={submitting}>
            {submitting ? '로그인 중...' : '로그인'}
          </button>
        </form>
        <p className="muted center">
          계정이 없나요? <Link to="/signup">회원가입</Link>
        </p>
      </div>
    </main>
  );
}
