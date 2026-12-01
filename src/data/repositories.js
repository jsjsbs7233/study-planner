/**
 * [디자인 패턴] Repository
 * Firestore 의 컬렉션 경로, 쿼리, 실시간 구독(onSnapshot) 코드를 저장소 클래스 안에 가둔다.
 * 서비스(StudyPlanService)는 "계획을 만든다 / 구독한다" 같은 메서드만 알면 되고,
 * 테스트에서는 같은 메서드를 가진 메모리 저장소로 바꿔 끼울 수 있다. (tests/fakes.js)
 *
 * 주의: Security Rules 는 필터가 아니므로, 목록 조회는 반드시 where('ownerId','==',uid) 로
 * 본인 데이터만 요청해야 규칙을 통과한다.
 *
 * 쓰기는 모두 writeGuard 로 감싸 오프라인·무응답일 때 성공처럼 보이지 않게 한다. (Issue #1)
 * 구독 결과의 각 항목에는 서버에 아직 반영되지 않았는지(pending)를 함께 담는다.
 */
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { planAdapter, recordAdapter } from './firestoreAdapters.js';
import { createWriteGuard } from './writeGuard.js';

/** 본인 문서 실시간 구독. 서버 확인 여부가 바뀔 때도 다시 알려 pending 표시가 풀리게 한다 */
function subscribeOwned(collectionRef, ownerId, onData, onError) {
  const q = query(collectionRef, where('ownerId', '==', ownerId));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => onData(snapshot.docs.map((d) => ({ ...d.data(), pending: d.metadata.hasPendingWrites }))),
    onError,
  );
}

export class FirestorePlanRepository {
  constructor(db, guardWrite = createWriteGuard()) {
    this.db = db;
    this.guardWrite = guardWrite;
    this.collectionRef = collection(db, 'plans').withConverter(planAdapter);
  }

  /** 본인 계획 실시간 구독. 반환값을 호출하면 구독 해제 */
  subscribeByOwner(ownerId, onData, onError) {
    return subscribeOwned(this.collectionRef, ownerId, onData, onError);
  }

  async create(plan) {
    const ref = await this.guardWrite(() => addDoc(this.collectionRef, plan));
    return ref.id;
  }

  async update(planId, fields) {
    await this.guardWrite(() =>
      updateDoc(doc(this.db, 'plans', planId), { ...fields, updatedAt: serverTimestamp() }),
    );
  }

  async delete(planId) {
    await this.guardWrite(() => deleteDoc(doc(this.db, 'plans', planId)));
  }
}

export class FirestoreRecordRepository {
  constructor(db, guardWrite = createWriteGuard()) {
    this.db = db;
    this.guardWrite = guardWrite;
    this.collectionRef = collection(db, 'records').withConverter(recordAdapter);
  }

  subscribeByOwner(ownerId, onData, onError) {
    return subscribeOwned(this.collectionRef, ownerId, onData, onError);
  }

  async create(record) {
    const ref = await this.guardWrite(() => addDoc(this.collectionRef, record));
    return ref.id;
  }

  async delete(recordId) {
    await this.guardWrite(() => deleteDoc(doc(this.db, 'records', recordId)));
  }
}
