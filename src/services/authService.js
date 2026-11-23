import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';

/** Firebase Authentication 호출을 감싼 인증 서비스 */
export class AuthService {
  constructor(auth) {
    this.auth = auth;
  }

  onChange(callback) {
    return onAuthStateChanged(this.auth, callback);
  }

  async signUp({ email, password, displayName }) {
    const credential = await createUserWithEmailAndPassword(this.auth, email.trim(), password);
    if (displayName?.trim()) {
      await updateProfile(credential.user, { displayName: displayName.trim() });
    }
    return credential.user;
  }

  async signIn({ email, password }) {
    const credential = await signInWithEmailAndPassword(this.auth, email.trim(), password);
    return credential.user;
  }

  async signOut() {
    await signOut(this.auth);
  }
}
