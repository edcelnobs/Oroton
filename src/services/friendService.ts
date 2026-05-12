import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  serverTimestamp,
  doc,
  updateDoc,
  deleteDoc,
  getDocs,
  getDoc,
  writeBatch
} from 'firebase/firestore';
import { db } from './firebase';
import { FriendRequest } from '../types';

export const friendService = {
  async sendFriendRequest(fromId: string, toId: string) {
    // Check if already friends
    const friendRef = doc(db, 'users', fromId, 'friends', toId);
    const friendSnap = await getDoc(friendRef);
    if (friendSnap.exists()) return;

    // Check for existing request
    const q = query(
      collection(db, 'friendRequests'),
      where('from', '==', fromId),
      where('to', '==', toId)
    );
    const snapshot = await getDocs(q);
    if (!snapshot.empty) return;

    await addDoc(collection(db, 'friendRequests'), {
      from: fromId,
      to: toId,
      status: 'pending',
      timestamp: serverTimestamp()
    });
  },

  async acceptFriendRequest(requestId: string, fromId: string, toId: string) {
    const batch = writeBatch(db);
    
    // Update request status
    batch.update(doc(db, 'friendRequests', requestId), { status: 'accepted' });
    
    // Add to each other's friend subcollection
    batch.set(doc(db, 'users', fromId, 'friends', toId), { addedAt: serverTimestamp() });
    batch.set(doc(db, 'users', toId, 'friends', fromId), { addedAt: serverTimestamp() });
    
    await batch.commit();
  },

  async declineFriendRequest(requestId: string) {
    await deleteDoc(doc(db, 'friendRequests', requestId));
  },

  getIncomingRequests(userId: string, callback: (requests: FriendRequest[]) => void) {
    const q = query(
      collection(db, 'friendRequests'),
      where('to', '==', userId),
      where('status', '==', 'pending')
    );
    return onSnapshot(q, (snapshot) => {
      callback(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as FriendRequest)));
    });
  },

  getOutgoingRequests(userId: string, callback: (requests: FriendRequest[]) => void) {
    const q = query(
      collection(db, 'friendRequests'),
      where('from', '==', userId),
      where('status', '==', 'pending')
    );
    return onSnapshot(q, (snapshot) => {
      callback(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as FriendRequest)));
    });
  },

  getFriends(userId: string, callback: (friendIds: string[]) => void) {
    return onSnapshot(collection(db, 'users', userId, 'friends'), (snapshot) => {
      callback(snapshot.docs.map(doc => doc.id));
    });
  }
};
