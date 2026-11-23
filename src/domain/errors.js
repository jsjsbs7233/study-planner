/** 입력값 검사 실패. fieldErrors: { 필드명: 메시지 } */
export class ValidationError extends Error {
  constructor(fieldErrors) {
    super(Object.values(fieldErrors)[0] ?? '입력값을 확인해주세요.');
    this.name = 'ValidationError';
    this.fieldErrors = fieldErrors;
  }
}

/** 서비스 규칙 위반 (예: 완료된 계획 수정 시도) */
export class RuleViolationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'RuleViolationError';
  }
}
