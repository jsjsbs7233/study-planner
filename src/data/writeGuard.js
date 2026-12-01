/**
 * Firestore 쓰기 보호 (Issue #1)
 *
 * Firestore 는 오프라인일 때 쓰기를 실패시키지 않고 로컬 캐시에 먼저 반영한 뒤
 * 연결이 돌아오면 서버로 보낸다. 이때 addDoc/updateDoc 의 Promise 는 서버가 응답할 때까지
 * 끝나지 않으므로, 화면은 "저장 중..."에 멈추고 실시간 구독은 저장된 것처럼 값을 보여준다.
 *
 * 그래서 저장소의 모든 쓰기를 이 함수로 감싼다.
 *  1) 오프라인이면 쓰기 요청을 아예 보내지 않고 바로 실패시킨다. (로컬 캐시에도 남지 않음)
 *  2) 서버 응답이 timeoutMs 안에 오지 않으면 실패로 처리해 화면이 멈추지 않게 한다.
 */

export const WRITE_ERROR = {
  OFFLINE: 'app/offline',
  TIMEOUT: 'app/write-timeout',
};

function writeError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function browserIsOnline() {
  // 브라우저가 아닌 환경(테스트 등)에서는 온라인으로 간주
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

export function createWriteGuard({ isOnline = browserIsOnline, timeoutMs = 10000 } = {}) {
  return async function guardWrite(write) {
    if (!isOnline()) {
      throw writeError(WRITE_ERROR.OFFLINE, 'offline');
    }
    let timer;
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(writeError(WRITE_ERROR.TIMEOUT, 'write timeout')), timeoutMs);
    });
    try {
      return await Promise.race([write(), timeout]);
    } finally {
      clearTimeout(timer);
    }
  };
}
