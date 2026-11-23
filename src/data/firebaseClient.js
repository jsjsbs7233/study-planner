/**
 * [디자인 패턴] Singleton
 * Firebase 앱·Auth·Firestore 연결은 프로그램 전체에서 하나만 있어야 한다.
 * (여러 번 initializeApp 하면 "duplicate app" 오류가 나고, 인증 상태가 갈라진다)
 * - #instance: 유일한 인스턴스를 클래스 자체(static private 필드)에 보관
 * - constructor: #creating 플래그로 외부의 new FirebaseClient() 호출을 막음
 * - getInstance(): 최초 호출 때만 생성하고 이후엔 같은 객체를 반환
 */
import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

function readConfig() {
  const env = import.meta.env;
  const config = {
    apiKey: env.VITE_FIREBASE_API_KEY,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: env.VITE_FIREBASE_APP_ID,
  };
  const missing = Object.entries(config)
    .filter(([, value]) => !value)
    .map(([key]) => key);
  if (missing.length > 0) {
    throw new Error(
      `Firebase 설정이 비어 있습니다: ${missing.join(', ')}\n.env.example 을 복사해 .env.local 을 만들고 값을 채운 뒤 다시 빌드하세요.`,
    );
  }
  return config;
}

export class FirebaseClient {
  static #instance = null;
  static #creating = false;

  constructor(config) {
    if (!FirebaseClient.#creating) {
      throw new Error('FirebaseClient 는 new 로 만들 수 없습니다. FirebaseClient.getInstance() 를 사용하세요.');
    }
    this.app = initializeApp(config);
    this.auth = getAuth(this.app);
    this.db = getFirestore(this.app);
  }

  static getInstance() {
    if (!FirebaseClient.#instance) {
      FirebaseClient.#creating = true;
      try {
        FirebaseClient.#instance = new FirebaseClient(readConfig());
      } finally {
        FirebaseClient.#creating = false;
      }
    }
    return FirebaseClient.#instance;
  }
}
