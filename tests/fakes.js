/**
 * 테스트용 메모리 저장소. Firestore 저장소와 같은 메서드를 가지므로
 * StudyPlanService 에 그대로 주입할 수 있다 (Repository 패턴 덕분에 가능).
 */
class InMemoryRepository {
  constructor(prefix) {
    this.prefix = prefix;
    this.items = new Map();
    this.listeners = [];
    this.seq = 1;
    this.failNext = null;
  }

  #emit() {
    const list = [...this.items.values()];
    this.listeners.forEach(({ ownerId, onData }) => onData(list.filter((i) => i.ownerId === ownerId)));
  }

  #maybeFail() {
    if (this.failNext) {
      const error = this.failNext;
      this.failNext = null;
      throw error;
    }
  }

  subscribeByOwner(ownerId, onData) {
    const entry = { ownerId, onData };
    this.listeners.push(entry);
    this.#emit();
    return () => {
      this.listeners = this.listeners.filter((l) => l !== entry);
    };
  }

  async create(data) {
    this.#maybeFail();
    const id = `${this.prefix}${this.seq++}`;
    this.items.set(id, { ...data, id, createdAt: Date.now() });
    this.#emit();
    return id;
  }

  async update(id, fields) {
    this.#maybeFail();
    this.items.set(id, { ...this.items.get(id), ...fields });
    this.#emit();
  }

  async delete(id) {
    this.#maybeFail();
    this.items.delete(id);
    this.#emit();
  }
}

export const createFakeRepositories = () => ({
  planRepository: new InMemoryRepository('plan-'),
  recordRepository: new InMemoryRepository('rec-'),
});
