/**
 * [디자인 패턴] Observer
 * Subject(Observable)가 구독자 목록을 들고 있다가 상태가 바뀌면 모두에게 알린다.
 * - PlanStore: Firestore 실시간 구독 결과를 보관 → 대시보드·상세 화면이 구독
 * - NotificationCenter: 성공/실패 알림 → Toast 컴포넌트가 구독
 * React 에서는 useSyncExternalStore(store.subscribe, store.getState) 로 연결한다.
 */

export class Observable {
  #listeners = new Set();

  /** 구독 등록. 반환된 함수를 호출하면 구독 해제 */
  subscribe = (listener) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  notify() {
    for (const listener of this.#listeners) listener();
  }

  get listenerCount() {
    return this.#listeners.size;
  }
}

const INITIAL_PLAN_STATE = Object.freeze({
  plans: [],
  records: [],
  plansLoaded: false,
  recordsLoaded: false,
  error: null,
});

export class PlanStore extends Observable {
  #state = INITIAL_PLAN_STATE;

  getState = () => this.#state;

  setState(patch) {
    // 매번 새 객체를 만들어야 React 가 변경을 감지한다
    this.#state = { ...this.#state, ...patch };
    this.notify();
  }

  reset() {
    this.#state = INITIAL_PLAN_STATE;
    this.notify();
  }
}

export class NotificationCenter extends Observable {
  #items = [];
  #nextId = 1;

  getState = () => this.#items;

  /** type: 'success' | 'error' | 'info', action: { label, run } */
  push({ type = 'info', message, action = null, duration = 4000 }) {
    const id = this.#nextId++;
    this.#items = [...this.#items, { id, type, message, action }];
    this.notify();
    if (duration > 0) setTimeout(() => this.dismiss(id), duration);
    return id;
  }

  dismiss(id) {
    const next = this.#items.filter((item) => item.id !== id);
    if (next.length !== this.#items.length) {
      this.#items = next;
      this.notify();
    }
  }
}
