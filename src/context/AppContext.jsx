import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react';

const AppContext = createContext(null);

/** 서비스 객체 공유 + 로그인 상태 추적 + 로그인 사용자 기준 데이터 구독 시작/해제 */
export function AppProvider({ services, children }) {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  // 회원가입 직후 updateProfile 로 바뀐 이름은 onAuthStateChanged 가 다시 알려주지 않으므로 직접 갱신
  const [profileVersion, setProfileVersion] = useState(0);

  useEffect(() => {
    return services.authService.onChange((nextUser) => {
      setUser(nextUser);
      setAuthLoading(false);
    });
  }, [services]);

  useEffect(() => {
    if (!user) return undefined;
    services.planService.start(user.uid);
    return () => services.planService.stop();
  }, [user, services]);

  const value = useMemo(
    () => ({
      ...services,
      user,
      authLoading,
      profileVersion,
      signUp: async (input) => {
        await services.authService.signUp(input);
        setProfileVersion((v) => v + 1);
      },
    }),
    [services, user, authLoading, profileVersion],
  );
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error('AppProvider 안에서만 사용할 수 있습니다.');
  return context;
}

/** PlanStore(Observer Subject)를 구독 */
export function usePlanStore() {
  const { store } = useApp();
  return useSyncExternalStore(store.subscribe, store.getState);
}

/** NotificationCenter(Observer Subject)를 구독 */
export function useNotifications() {
  const { notifications } = useApp();
  return useSyncExternalStore(notifications.subscribe, notifications.getState);
}
