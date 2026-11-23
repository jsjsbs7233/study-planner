/**
 * [디자인 패턴] Chain of Responsibility
 * 검사기 여러 개를 사슬로 연결하고, 앞 검사기가 통과시킨 값만 다음 검사기로 넘긴다.
 * 첫 번째로 실패한 검사기의 메시지를 돌려주므로 "필수 → 형식 → 범위" 순서가 보장된다.
 * 새 규칙이 필요하면 검사기 클래스를 하나 더 만들어 사슬에 끼우면 된다.
 */
import { isDateString } from '../dateUtils.js';

export class Validator {
  constructor() {
    this.next = null;
  }

  /** 다음 검사기를 연결하고, 연속 호출을 위해 다음 검사기를 반환한다 */
  setNext(validator) {
    this.next = validator;
    return validator;
  }

  /** 실패하면 메시지, 통과하면 null */
  validate(value, context = {}) {
    const error = this.check(value, context);
    if (error) return error;
    return this.next ? this.next.validate(value, context) : null;
  }

  // eslint-disable-next-line no-unused-vars
  check(value, context) {
    return null;
  }
}

export class RequiredValidator extends Validator {
  constructor(label) {
    super();
    this.label = label;
  }
  check(value) {
    if (value === undefined || value === null || String(value).trim() === '') {
      return `${this.label}을(를) 입력해주세요.`;
    }
    return null;
  }
}

export class MaxLengthValidator extends Validator {
  constructor(label, max) {
    super();
    this.label = label;
    this.max = max;
  }
  check(value) {
    if (value && String(value).trim().length > this.max) {
      return `${this.label}은(는) ${this.max}자 이하로 입력해주세요.`;
    }
    return null;
  }
}

export class IntegerRangeValidator extends Validator {
  constructor(label, min, max, unit = '') {
    super();
    this.label = label;
    this.min = min;
    this.max = max;
    this.unit = unit;
  }
  check(value) {
    const num = Number(value);
    if (!Number.isInteger(num)) {
      return `${this.label}은(는) 정수로 입력해주세요.`;
    }
    if (num < this.min || num > this.max) {
      return `${this.label}은(는) ${this.min}~${this.max}${this.unit} 사이여야 합니다.`;
    }
    return null;
  }
}

export class DateFormatValidator extends Validator {
  constructor(label) {
    super();
    this.label = label;
  }
  check(value) {
    return isDateString(value) ? null : `${this.label} 형식이 올바르지 않습니다.`;
  }
}

/** context.today 이전 날짜 거절 */
export class NotPastDateValidator extends Validator {
  constructor(label) {
    super();
    this.label = label;
  }
  check(value, context) {
    return value < context.today ? `${this.label}은(는) 오늘 이후 날짜여야 합니다.` : null;
  }
}

/** context.today 이후 날짜 거절 */
export class NotFutureDateValidator extends Validator {
  constructor(label) {
    super();
    this.label = label;
  }
  check(value, context) {
    return value > context.today ? `${this.label}은(는) 미래 날짜일 수 없습니다.` : null;
  }
}

/** 같은 날짜의 기록 합계가 하루(1440분)를 넘지 않도록 검사 */
export class DailyLimitValidator extends Validator {
  constructor(limitMinutes = 1440) {
    super();
    this.limit = limitMinutes;
  }
  check(value, context) {
    const used = context.minutesOnSameDay ?? 0;
    if (used + Number(value) > this.limit) {
      return `하루 학습 시간 합계는 ${this.limit}분을 넘을 수 없습니다. (이미 ${used}분 기록됨)`;
    }
    return null;
  }
}

/** 검사기들을 순서대로 연결하고 사슬의 첫 번째 검사기를 반환 */
export function chain(...validators) {
  validators.reduce((prev, next) => prev.setNext(next));
  return validators[0];
}
