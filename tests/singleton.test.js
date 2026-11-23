import { describe, expect, it, vi } from 'vitest';

// Firebase SDK 를 가짜로 바꿔 네트워크 없이 Singleton 동작만 검증
vi.mock('firebase/app', () => ({ initializeApp: vi.fn(() => ({ name: 'fake-app' })) }));
vi.mock('firebase/auth', () => ({ getAuth: vi.fn(() => ({ kind: 'auth' })) }));
vi.mock('firebase/firestore', () => ({ getFirestore: vi.fn(() => ({ kind: 'db' })) }));

vi.stubEnv('VITE_FIREBASE_API_KEY', 'k');
vi.stubEnv('VITE_FIREBASE_AUTH_DOMAIN', 'd');
vi.stubEnv('VITE_FIREBASE_PROJECT_ID', 'p');
vi.stubEnv('VITE_FIREBASE_STORAGE_BUCKET', 's');
vi.stubEnv('VITE_FIREBASE_MESSAGING_SENDER_ID', 'm');
vi.stubEnv('VITE_FIREBASE_APP_ID', 'a');

const { FirebaseClient } = await import('../src/data/firebaseClient.js');
const { initializeApp } = await import('firebase/app');

describe('Singleton: FirebaseClient', () => {
  it('getInstance() 를 여러 번 호출해도 같은 인스턴스, initializeApp 은 1회', () => {
    const first = FirebaseClient.getInstance();
    const second = FirebaseClient.getInstance();
    expect(first).toBe(second);
    expect(initializeApp).toHaveBeenCalledTimes(1);
  });

  it('new 로 직접 생성할 수 없다', () => {
    expect(() => new FirebaseClient({})).toThrow('getInstance');
  });
});
