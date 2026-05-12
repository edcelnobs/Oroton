import { 
  signInWithPopup, 
  GoogleAuthProvider, 
  signOut, 
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile
} from 'firebase/auth';
import { auth, db } from './firebase';
import { doc, setDoc, getDoc, serverTimestamp } from 'firebase/firestore';
import { useAuthStore } from '../store/useAuthStore';

const googleProvider = new GoogleAuthProvider();

export const authService = {
  async signInWithGoogle() {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      await this.syncUser(result.user);
    } catch (error) {
      console.error('Google Sign In Error:', error);
      throw error;
    }
  },

  async signUp(email: string, pass: string, name: string) {
    const result = await createUserWithEmailAndPassword(auth, email, pass);
    await updateProfile(result.user, { displayName: name });
    await this.syncUser(result.user);
  },

  async signIn(email: string, pass: string) {
    await signInWithEmailAndPassword(auth, email, pass);
  },

  async logout() {
    await signOut(auth);
  },

  async syncUser(firebaseUser: any) {
    const userRef = doc(db, 'users', firebaseUser.uid);
    const userDoc = await getDoc(userRef);
    
    if (!userDoc.exists()) {
      await setDoc(userRef, {
        uid: firebaseUser.uid,
        displayName: firebaseUser.displayName,
        email: firebaseUser.email,
        photoURL: firebaseUser.photoURL,
        isOnline: true,
        lastSeen: serverTimestamp(),
        isAdmin: firebaseUser.email === 'edcelbogay26@gmail.com', // Auto-admin for the creator
      });
    } else {
      if (userDoc.data().isBanned) {
        await signOut(auth);
        throw new Error('Your account has been suspended.');
      }
      await setDoc(userRef, {
        isOnline: true,
        lastSeen: serverTimestamp(),
      }, { merge: true });
    }
  },

  init() {
    onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        const userRef = doc(db, 'users', firebaseUser.uid);
        const userDoc = await getDoc(userRef);
        if (userDoc.exists()) {
          useAuthStore.getState().setUser(userDoc.data() as any);
        } else {
          // Should not happen if syncUser is called, but safety first
          useAuthStore.getState().setUser({
            uid: firebaseUser.uid,
            displayName: firebaseUser.displayName,
            email: firebaseUser.email,
            photoURL: firebaseUser.photoURL,
          } as any);
        }
      } else {
        useAuthStore.getState().setUser(null);
      }
      useAuthStore.getState().setLoading(false);
    });
  }
};
