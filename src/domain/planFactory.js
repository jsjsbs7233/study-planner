/**
 * [디자인 패턴] Factory
 * 폼에서 들어온 문자열 입력을 Firestore 에 저장할 "정해진 모양"의 객체로 만든다.
 * 공백 제거, 숫자 변환, 기본값(과목 '기타', 상태 todo) 채우기를 한 곳에서 처리하므로
 * 화면이나 저장소 코드가 객체 생성 규칙을 몰라도 된다. (Security Rules 의 필드 검사와 모양이 일치)
 */
import { STATUS } from './planStates.js';

const clean = (value) => (typeof value === 'string' ? value.trim() : '');

export const PlanFactory = {
  /** 새 계획 (항상 '시작 전' 상태로 생성) */
  createPlan({ ownerId, title, subject, memo, dueDate, targetMinutes }) {
    if (!ownerId) throw new Error('ownerId 가 필요합니다.');
    return {
      ownerId,
      title: clean(title),
      subject: clean(subject) || '기타',
      memo: clean(memo),
      dueDate,
      targetMinutes: Number(targetMinutes),
      status: STATUS.TODO,
    };
  },

  /** 계획 수정에 쓰는 필드만 추린 객체 (ownerId, status 는 수정 대상이 아님) */
  createPlanUpdate({ title, subject, memo, dueDate, targetMinutes }) {
    return {
      title: clean(title),
      subject: clean(subject) || '기타',
      memo: clean(memo),
      dueDate,
      targetMinutes: Number(targetMinutes),
    };
  },

  /** 새 학습 기록 */
  createRecord({ ownerId, planId, studyDate, minutes, memo }) {
    if (!ownerId || !planId) throw new Error('ownerId, planId 가 필요합니다.');
    return {
      ownerId,
      planId,
      studyDate,
      minutes: Number(minutes),
      memo: clean(memo),
    };
  },
};
