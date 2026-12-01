import { ValidationError, RuleViolationError } from '../domain/errors.js';

const FIREBASE_MESSAGES = {
  'auth/invalid-credential': '이메일 또는 비밀번호가 올바르지 않습니다.',
  'auth/invalid-email': '이메일 형식이 올바르지 않습니다.',
  'auth/user-not-found': '이메일 또는 비밀번호가 올바르지 않습니다.',
  'auth/wrong-password': '이메일 또는 비밀번호가 올바르지 않습니다.',
  'auth/email-already-in-use': '이미 가입된 이메일입니다.',
  'auth/weak-password': '비밀번호는 6자 이상이어야 합니다.',
  'auth/too-many-requests': '로그인 시도가 너무 많습니다. 잠시 후 다시 시도해주세요.',
  'auth/network-request-failed': '네트워크 연결을 확인해주세요.',
  'permission-denied': '권한이 없는 요청입니다. (Security Rules 에 의해 거절됨)',
  unavailable: '서버에 연결할 수 없습니다. 네트워크를 확인해주세요.',
  'not-found': '대상 데이터를 찾을 수 없습니다. 이미 삭제되었을 수 있습니다.',
  'app/offline': '오프라인 상태라 저장하지 않았습니다. 네트워크 연결을 확인한 뒤 다시 시도해주세요.',
  'app/write-timeout':
    '서버 응답이 없어 저장을 확인하지 못했습니다. 연결이 복구되면 자동으로 반영될 수 있으니, "저장 대기" 표시가 사라지는지 확인해주세요.',
};

/** 어떤 오류든 사용자에게 보여줄 한국어 문장으로 바꾼다 */
export function toUserMessage(error) {
  if (!error) return '알 수 없는 오류가 발생했습니다.';
  if (error instanceof ValidationError || error instanceof RuleViolationError) return error.message;
  if (error.code && FIREBASE_MESSAGES[error.code]) return FIREBASE_MESSAGES[error.code];
  if (error.code) return `요청을 처리하지 못했습니다. (${error.code})`;
  return error.message || '알 수 없는 오류가 발생했습니다.';
}
