import { useState } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';
import { toUserMessage } from '../services/errorMessages.js';

export default function AppLayout() {
  const { user, authService, notifications } = useApp();
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await authService.signOut();
    } catch (error) {
      notifications.push({ type: 'error', message: `로그아웃 실패: ${toUserMessage(error)}` });
      setSigningOut(false);
    }
  };

  return (
    <div className="layout">
      <header className="topbar">
        <Link to="/" className="brand">📘 스터디 플래너</Link>
        <div className="topbar-right">
          <span className="user-name">{user.displayName || user.email}</span>
          <button className="btn ghost" onClick={handleSignOut} disabled={signingOut}>
            {signingOut ? '로그아웃 중...' : '로그아웃'}
          </button>
        </div>
      </header>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
