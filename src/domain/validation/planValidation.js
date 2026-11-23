import {
  chain,
  RequiredValidator,
  MaxLengthValidator,
  IntegerRangeValidator,
  DateFormatValidator,
  NotPastDateValidator,
  NotFutureDateValidator,
  DailyLimitValidator,
} from './validators.js';

export const LIMITS = Object.freeze({
  TITLE_MAX: 50,
  SUBJECT_MAX: 20,
  PLAN_MEMO_MAX: 300,
  RECORD_MEMO_MAX: 200,
  TARGET_MIN: 10,
  TARGET_MAX: 100000,
  RECORD_MIN: 1,
  RECORD_MAX: 1440,
});

function runChains(chains, input, context) {
  const errors = {};
  for (const [field, validator] of Object.entries(chains)) {
    const message = validator.validate(input[field], context);
    if (message) errors[field] = message;
  }
  return errors;
}

/**
 * 계획 입력 검사.
 * mode 'create' 에서는 마감일이 오늘 이후여야 하고,
 * mode 'update' 에서는 기존에 지난 마감일을 그대로 둘 수 있도록 날짜 형식만 검사한다.
 */
export function validatePlanInput(input, { today, mode = 'create' }) {
  const dueDateChain =
    mode === 'create'
      ? chain(new RequiredValidator('마감일'), new DateFormatValidator('마감일'), new NotPastDateValidator('마감일'))
      : chain(new RequiredValidator('마감일'), new DateFormatValidator('마감일'));

  return runChains(
    {
      title: chain(new RequiredValidator('제목'), new MaxLengthValidator('제목', LIMITS.TITLE_MAX)),
      subject: new MaxLengthValidator('과목', LIMITS.SUBJECT_MAX),
      memo: new MaxLengthValidator('메모', LIMITS.PLAN_MEMO_MAX),
      dueDate: dueDateChain,
      targetMinutes: chain(
        new RequiredValidator('목표 시간'),
        new IntegerRangeValidator('목표 시간', LIMITS.TARGET_MIN, LIMITS.TARGET_MAX, '분'),
      ),
    },
    input,
    { today },
  );
}

/** 학습 기록 입력 검사. minutesOnSameDay: 같은 날짜에 이미 기록된 분 합계 */
export function validateRecordInput(input, { today, minutesOnSameDay = 0 }) {
  return runChains(
    {
      studyDate: chain(
        new RequiredValidator('학습 날짜'),
        new DateFormatValidator('학습 날짜'),
        new NotFutureDateValidator('학습 날짜'),
      ),
      minutes: chain(
        new RequiredValidator('학습 시간'),
        new IntegerRangeValidator('학습 시간', LIMITS.RECORD_MIN, LIMITS.RECORD_MAX, '분'),
        new DailyLimitValidator(LIMITS.RECORD_MAX),
      ),
      memo: new MaxLengthValidator('메모', LIMITS.RECORD_MEMO_MAX),
    },
    input,
    { today, minutesOnSameDay },
  );
}

export const hasErrors = (errors) => Object.keys(errors).length > 0;
