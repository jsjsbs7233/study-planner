import { Navigate, Route, Routes } from 'react-router-dom';
import { useApp } from './context/AppContext.jsx';
import AppLayout from './components/AppLayout.jsx';
import Toasts from './components/Toasts.jsx';
import Loading from './components/Loading.jsx';
import LoginPage from './pages/LoginPage.jsx';
import SignupPage from './pages/SignupPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import PlanDetailPage from './pages/PlanDetailPage.jsx';

/** 로그인한 사용자만 접근 */
function RequireAuth({ children }) {
  const { user, authLoading } = useApp();
  if (authLoading) return <Loading message="로그인 상태 확인 중..." />;
  return user ? children : <Navigate to="/login" replace />;
}

/** 로그인하지 않은 사용자만 접근 (로그인/회원가입) */
function GuestOnly({ children }) {
  const { user, authLoading } = useApp();
  if (authLoading) return <Loading message="로그인 상태 확인 중..." />;
  return user ? <Navigate to="/" replace /> : children;
}

export default function App() {
  return (
    <>
      <Routes>
        <Route path="/login" element={<GuestOnly><LoginPage /></GuestOnly>} />
        <Route path="/signup" element={<GuestOnly><SignupPage /></GuestOnly>} />
        <Route
          element={
            <RequireAuth>
              <AppLayout />
            </RequireAuth>
          }
        >
          <Route index element={<DashboardPage />} />
          <Route path="plans/:planId" element={<PlanDetailPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toasts />
    </>
  );
}
