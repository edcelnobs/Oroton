import { 
  collection, 
  query, 
  where, 
  onSnapshot,
  doc,
  updateDoc,
  serverTimestamp,
  getDocs,
  getDoc,
  limit
} from 'firebase/firestore';
import { db } from './firebase';
import { User } from '../types';

export const userService = {
  getOnlineUsers(callback: (users: User[]) => void) {
    const q = query(
      collection(db, 'users'),
      where('isOnline', '==', true),
      limit(20)
    );

    return onSnapshot(q, (snapshot) => {
      const users = snapshot.docs.map(doc => doc.data() as User);
      callback(users);
    });
  },

  async searchUsers(searchTerm: string) {
    // Simple direct match for demo. Firestore doesn't support full-text search easily without Algolia.
    const q = query(
      collection(db, 'users'),
      where('displayName', '>=', searchTerm),
      where('displayName', '<=', searchTerm + '\uf8ff'),
      limit(10)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => doc.data() as User);
  },

  async setPresence(userId: string, isOnline: boolean) {
    const userRef = doc(db, 'users', userId);
    await updateDoc(userRef, {
      isOnline,
      lastSeen: serverTimestamp()
    });
  },

  async getUserProfile(userId: string) {
    const userRef = doc(db, 'users', userId);
    const userDoc = await getDoc(userRef);
    return userDoc.exists() ? userDoc.data() as User : null;
  },

  async updateProfile(userId: string, data: Partial<User>) {
    const userRef = doc(db, 'users', userId);
    await updateDoc(userRef, {
      ...data,
      updatedAt: serverTimestamp()
    });
  }
};
