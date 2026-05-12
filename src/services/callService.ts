import { 
  collection, 
  doc, 
  addDoc, 
  onSnapshot, 
  updateDoc, 
  setDoc, 
  getDoc, 
  deleteDoc,
  serverTimestamp,
  query,
  where
} from 'firebase/firestore';
import { db } from './firebase';

export const callService = {
  async initiateCall(chatId: string, callerId: string, receiverId: string, offer: any) {
    const callRef = doc(db, 'calls', chatId);
    await setDoc(callRef, {
      chatId,
      callerId,
      receiverId,
      offer,
      status: 'pending',
      timestamp: serverTimestamp()
    });
  },

  async answerCall(chatId: string, answer: any) {
    const callRef = doc(db, 'calls', chatId);
    await updateDoc(callRef, {
      answer,
      status: 'active'
    });
  },

  async endCall(chatId: string) {
    const callRef = doc(db, 'calls', chatId);
    await updateDoc(callRef, { status: 'ended' });
    // Cleanup candidates
    // In a real app we'd delete the doc, but for logs we might keep it
  },

  listenForCall(chatId: string, callback: (data: any) => void) {
    return onSnapshot(doc(db, 'calls', chatId), (snapshot) => {
      if (snapshot.exists()) {
        callback(snapshot.data());
      }
    });
  },

  listenForIncomingCalls(userId: string, callback: (call: any) => void) {
    const q = query(
      collection(db, 'calls'),
      where('receiverId', '==', userId),
      where('status', '==', 'pending')
    );
    return onSnapshot(q, (snapshot) => {
      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added') {
          callback({ id: change.doc.id, ...change.doc.data() });
        }
      });
    });
  },

  async addIceCandidate(chatId: string, candidate: any, isCaller: boolean) {
    const collectionName = isCaller ? 'callerCandidates' : 'receiverCandidates';
    await addDoc(collection(db, 'calls', chatId, collectionName), {
      ...candidate.toJSON(),
      timestamp: serverTimestamp()
    });
  },

  listenForIceCandidates(chatId: string, isCaller: boolean, callback: (candidate: any) => void) {
    const collectionName = isCaller ? 'receiverCandidates' : 'callerCandidates';
    return onSnapshot(collection(db, 'calls', chatId, collectionName), (snapshot) => {
      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added') {
          callback(change.doc.data());
        }
      });
    });
  }
};
