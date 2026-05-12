import { 
  collection, 
  query, 
  where, 
  orderBy, 
  onSnapshot, 
  addDoc, 
  serverTimestamp,
  doc,
  updateDoc,
  getDocs,
  limit,
  Timestamp,
  writeBatch
} from 'firebase/firestore';
import { db } from './firebase';
import { Chat, Message } from '../types';

export const chatService = {
  getChats(userId: string, callback: (chats: Chat[]) => void) {
    const q = query(
      collection(db, 'chats'),
      where('participants', 'array-contains', userId),
      orderBy('updatedAt', 'desc')
    );

    return onSnapshot(q, (snapshot) => {
      const chats = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Chat));
      callback(chats);
    });
  },

  getChat(chatId: string, callback: (chat: Chat) => void) {
    return onSnapshot(doc(db, 'chats', chatId), (doc) => {
      if (doc.exists()) {
        callback({ id: doc.id, ...doc.data() } as Chat);
      }
    });
  },

  async setTypingStatus(chatId: string, userId: string, isTyping: boolean) {
    await updateDoc(doc(db, 'chats', chatId), {
      [`typing.${userId}`]: isTyping
    });
  },

  getMessages(chatId: string, callback: (messages: Message[]) => void) {
    const q = query(
      collection(db, 'chats', chatId, 'messages'),
      orderBy('timestamp', 'asc'),
      limit(100)
    );

    return onSnapshot(q, (snapshot) => {
      const messages = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Message));
      callback(messages);
    });
  },

  async sendMessage(chatId: string, senderId: string, content: string, type: 'text' | 'image' | 'video' | 'file' | 'voice' = 'text', fileURL?: string, replyTo?: any) {
    const messageData: any = {
      chatId,
      senderId,
      content,
      type,
      timestamp: serverTimestamp(),
      status: 'sent'
    };

    if (fileURL !== undefined) messageData.fileURL = fileURL;
    if (replyTo !== undefined) messageData.replyTo = replyTo;

    await addDoc(collection(db, 'chats', chatId, 'messages'), messageData);
    await updateDoc(doc(db, 'chats', chatId), {
      lastMessage: messageData,
      updatedAt: serverTimestamp()
    });
  },

  async findOrCreateDirectChat(userA: string, userB: string) {
    const q = query(
      collection(db, 'chats'),
      where('type', '==', 'direct'),
      where('participants', 'array-contains', userA)
    );
    
    const snapshot = await getDocs(q);
    const existingChat = snapshot.docs.find(doc => {
      const data = doc.data() as Chat;
      return data.participants.includes(userB);
    });

    if (existingChat) {
      return existingChat.id;
    }

    const newChat = await addDoc(collection(db, 'chats'), {
      type: 'direct',
      participants: [userA, userB],
      updatedAt: serverTimestamp()
    });

    return newChat.id;
  },

  async markAsSeen(chatId: string, messageId: string) {
    await updateDoc(doc(db, 'chats', chatId, 'messages', messageId), {
      status: 'seen'
    });
  },

  async markAllAsSeen(chatId: string, userId: string) {
    const q = query(
      collection(db, 'chats', chatId, 'messages'),
      where('status', 'in', ['sent', 'delivered']),
      limit(50)
    );
    const snapshot = await getDocs(q);
    const batch = writeBatch(db);
    snapshot.docs.forEach(doc => {
      const data = doc.data();
      if (data.senderId !== userId) {
        batch.update(doc.ref, { status: 'seen' });
      }
    });
    await batch.commit();
  },

  async deleteMessage(chatId: string, messageId: string) {
    await updateDoc(doc(db, 'chats', chatId, 'messages', messageId), {
      content: 'This message was deleted',
      isDeleted: true,
      fileURL: null,
      type: 'text'
    });
  },

  async addReaction(chatId: string, messageId: string, userId: string, emoji: string) {
    const messageRef = doc(db, 'chats', chatId, 'messages', messageId);
    await updateDoc(messageRef, {
      [`reactions.${userId}`]: emoji
    });
  },

  async createGroupChat(participantIds: string[], name: string) {
    const newChat = await addDoc(collection(db, 'chats'), {
      type: 'group',
      name,
      participants: participantIds,
      updatedAt: serverTimestamp(),
      createdAt: serverTimestamp()
    });
    return newChat.id;
  }
};
