import { Timestamp } from 'firebase/firestore';

export interface User {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  status?: string;
  lastSeen?: Timestamp;
  isOnline?: boolean;
  isAdmin?: boolean;
}

export interface Chat {
  id: string;
  type: 'direct' | 'group';
  name?: string;
  participants: string[];
  typing?: { [userId: string]: boolean };
  lastMessage?: Message;
  updatedAt: Timestamp;
}

export interface Message {
  id: string;
  chatId: string;
  senderId: string;
  content: string;
  type: 'text' | 'image' | 'video' | 'file' | 'voice';
  fileURL?: string;
  timestamp: Timestamp;
  status: 'sent' | 'delivered' | 'seen';
  reactions?: { [userId: string]: string };
  replyTo?: {
    messageId: string;
    content: string;
    senderId: string;
  };
  isDeleted?: boolean;
}

export interface FriendRequest {
  id: string;
  from: string;
  to: string;
  status: 'pending' | 'accepted' | 'rejected';
  timestamp: Timestamp;
}

export interface CallSignal {
  id: string;
  chatId: string;
  from: string;
  to: string;
  type: 'offer' | 'answer' | 'ice-candidate';
  data: any;
  timestamp: Timestamp;
}
