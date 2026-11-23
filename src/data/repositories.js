/**
 * [디자인 패턴] Repository
 * Firestore 의 컬렉션 경로, 쿼리, 실시간 구독(onSnapshot) 코드를 저장소 클래스 안에 가둔다.
 * 서비스(StudyPlanService)는 "계획을 만든다 / 구독한다" 같은 메서드만 알면 되고,
 * 테스트에서는 같은 메서드를 가진 메모리 저장소로 바꿔 끼울 수 있다. (tests/fakes.js)
 *
 * 주의: Security Rules 는 필터가 아니므로, 목록 조회는 반드시 where('ownerId','==',uid) 로
 * 본인 데이터만 요청해야 규칙을 통과한다.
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

export class FirestorePlanRepository {
  constructor(db) {
    this.db = db;
    this.collectionRef = collection(db, 'plans').withConverter(planAdapter);
  }

  /** 본인 계획 실시간 구독. 반환값을 호출하면 구독 해제 */
  subscribeByOwner(ownerId, onData, onError) {
    const q = query(this.collectionRef, where('ownerId', '==', ownerId));
    return onSnapshot(
      q,
      (snapshot) => onData(snapshot.docs.map((d) => d.data())),
      onError,
    );
  }

  async create(plan) {
    const ref = await addDoc(this.collectionRef, plan);
    return ref.id;
  }

  async update(planId, fields) {
    await updateDoc(doc(this.db, 'plans', planId), { ...fields, updatedAt: serverTimestamp() });
  }

  async delete(planId) {
    await deleteDoc(doc(this.db, 'plans', planId));
  }
}

export class FirestoreRecordRepository {
  constructor(db) {
    this.db = db;
    this.collectionRef = collection(db, 'records').withConverter(recordAdapter);
  }

  subscribeByOwner(ownerId, onData, onError) {
    const q = query(this.collectionRef, where('ownerId', '==', ownerId));
    return onSnapshot(
      q,
      (snapshot) => onData(snapshot.docs.map((d) => d.data())),
      onError,
    );
  }

  async create(record) {
    const ref = await addDoc(this.collectionRef, record);
    return ref.id;
  }

  async delete(recordId) {
    await deleteDoc(doc(this.db, 'records', recordId));
  }
}
