/**
 * [디자인 패턴] Adapter
 * Firestore 문서(DocumentSnapshot, Timestamp, 대기 중인 serverTimestamp 등)는
 * 앱이 쓰는 평범한 객체 { id, ..., createdAt: number } 와 모양이 다르다.
 * Firestore 의 FirestoreDataConverter 인터페이스(toFirestore / fromFirestore)에 맞춘
 * 어댑터를 두어, 저장소 바깥의 코드는 Firestore 타입을 전혀 몰라도 되게 한다.
 */
import { serverTimestamp } from 'firebase/firestore';

/** Timestamp | Date | null → epoch millis | null */
export function toMillis(value) {
  if (!value) return null;
  if (typeof value.toMillis === 'function') return value.toMillis();
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return value;
  return null;
}

/** id 필드는 문서 경로에 있으므로 저장 데이터에서 제외하고, 생성/수정 시각을 서버 시간으로 채운다 */
function toFirestoreWithTimestamps(model) {
  // eslint-disable-next-line no-unused-vars
  const { id, createdAt, updatedAt, ...data } = model;
  return { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() };
}

export const planAdapter = {
  toFirestore: toFirestoreWithTimestamps,
  fromFirestore(snapshot, options) {
    const data = snapshot.data({ ...options, serverTimestamps: 'estimate' });
    return {
      id: snapshot.id,
      ownerId: data.ownerId,
      title: data.title ?? '',
      subject: data.subject ?? '기타',
      memo: data.memo ?? '',
      dueDate: data.dueDate,
      targetMinutes: Number(data.targetMinutes ?? 0),
      status: data.status,
      createdAt: toMillis(data.createdAt),
      updatedAt: toMillis(data.updatedAt),
    };
  },
};

export const recordAdapter = {
  toFirestore(model) {
    // eslint-disable-next-line no-unused-vars
    const { id, createdAt, updatedAt, ...data } = model;
    return { ...data, createdAt: serverTimestamp() };
  },
  fromFirestore(snapshot, options) {
    const data = snapshot.data({ ...options, serverTimestamps: 'estimate' });
    return {
      id: snapshot.id,
      ownerId: data.ownerId,
      planId: data.planId,
      studyDate: data.studyDate,
      minutes: Number(data.minutes ?? 0),
      memo: data.memo ?? '',
      createdAt: toMillis(data.createdAt),
    };
  },
};
