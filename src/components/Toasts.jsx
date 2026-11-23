import { useApp, useNotifications } from '../context/AppContext.jsx';

/** NotificationCenter 를 구독해 알림을 표시 (Observer) */
export default function Toasts() {
  const items = useNotifications();
  const { notifications } = useApp();

  return (
    <div className="toasts" aria-live="polite">
      {items.map((item) => (
        <div key={item.id} className={`toast ${item.type}`}>
          <span>{item.message}</span>
          {item.action && (
            <button
              className="toast-action"
              onClick={() => {
                notifications.dismiss(item.id);
                item.action.run();
              }}
            >
              {item.action.label}
            </button>
          )}
          <button className="toast-close" aria-label="닫기" onClick={() => notifications.dismiss(item.id)}>
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
