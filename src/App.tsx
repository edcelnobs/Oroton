import { useEffect, useState, useRef } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { authService } from './services/authService';
import { callService } from './services/callService';
import { userService } from './services/userService';
import { chatService } from './services/chatService';
import { useAuthStore } from './store/useAuthStore';
import LoginPage from './pages/LoginPage';
import HomePage from './pages/HomePage';
import ChatRoomPage from './pages/ChatRoomPage';
import VideoCallPage from './pages/VideoCallPage';
import AdminPage from './pages/AdminPage';
import { Loader2, Phone, X, Video, MessageSquare } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { AUDIO_ASSETS } from './constants/audio';
import { notificationService } from './services/notificationService';
import { friendService } from './services/friendService';

function GlobalMessageListener() {
  const { user } = useAuthStore();
  const [notification, setNotification] = useState<any>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const lastMessagesRef = useRef<Record<string, string>>({});
  const isFirstLoad = useRef(true);

  useEffect(() => {
    if (!user) return;

    const unsubscribe = chatService.getChats(user.uid, (chats) => {
      chats.forEach(async (chat) => {
        const lastMsg = chat.lastMessage;
        if (!lastMsg) return;

        const chatId = chat.id;
        const msgId = lastMsg.timestamp?.nanoseconds + '-' + lastMsg.timestamp?.seconds;

        if (isFirstLoad.current) {
          lastMessagesRef.current[chatId] = msgId;
          return;
        }

        if (lastMsg.senderId !== user.uid && lastMessagesRef.current[chatId] !== msgId) {
          lastMessagesRef.current[chatId] = msgId;

          const isInChatRoom = location.pathname === `/chat/${chatId}`;
          if (!isInChatRoom) {
            const audio = new Audio(AUDIO_ASSETS.NOTIFICATION);
            audio.play().catch(e => console.log('Audio blocked', e));

            const senderProfile = await userService.getUserProfile(lastMsg.senderId);
            
            // Browser Notification if backgrounded
            notificationService.showNotification(
              chat.type === 'group' ? chat.name || 'Group' : senderProfile?.displayName || 'New Message',
              lastMsg.content,
              senderProfile?.photoURL
            );

            // Show In-app toast
            setNotification({
              chatId,
              senderName: senderProfile?.displayName || 'Someone',
              senderPhoto: senderProfile?.photoURL,
              content: lastMsg.content,
              chatTitle: chat.type === 'group' ? chat.name : senderProfile?.displayName
            });

            setTimeout(() => setNotification(null), 5000);
          }
        }
      });
      isFirstLoad.current = false;
    });

    notificationService.requestPermission();

    return () => unsubscribe();
  }, [user, location.pathname]);

  if (!notification) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, x: 100 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: 100 }}
        onClick={() => {
            navigate(`/chat/${notification.chatId}`);
            setNotification(null);
        }}
        className="fixed bottom-6 right-6 z-[9999] w-full max-w-sm cursor-pointer"
      >
        <div className="mx-4 glass bg-zinc-900/90 border-blue-500/30 p-4 rounded-2xl flex items-center gap-3 shadow-2xl hover:scale-[1.02] transition-transform">
          <div className="w-12 h-12 bg-blue-600 rounded-full flex-shrink-0 flex items-center justify-center overflow-hidden">
            {notification.senderPhoto ? (
              <img src={notification.senderPhoto} alt="" className="w-full h-full object-cover" />
            ) : (
                <MessageSquare className="w-6 h-6 text-white" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold text-blue-500 uppercase tracking-widest truncate">
              New Message from {notification.chatTitle}
            </p>
            <p className="text-sm font-semibold text-white truncate">
                {notification.senderName}: {notification.content}
            </p>
          </div>
          <button 
            onClick={(e) => {
                e.stopPropagation();
                setNotification(null);
            }}
            className="p-1 text-zinc-500 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

function GlobalCallListener() {
  const { user } = useAuthStore();
  const [incomingCall, setIncomingCall] = useState<any>(null);
  const [callerProfile, setCallerProfile] = useState<any>(null);
  const navigate = useNavigate();
  const ringtoneRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!user) return;

    const unsubscribe = callService.listenForIncomingCalls(user.uid, async (call) => {
      setIncomingCall(call);
      if (call) {
        // Start playing ringtone
        if (!ringtoneRef.current) {
          ringtoneRef.current = new Audio(AUDIO_ASSETS.RINGTONE);
          ringtoneRef.current.loop = true;
          ringtoneRef.current.play().catch(e => console.log('Audio auto-play blocked:', e));
        }
        const profile = await userService.getUserProfile(call.callerId);
        setCallerProfile(profile);
      } else {
        // Stop ringtone
        if (ringtoneRef.current) {
          ringtoneRef.current.pause();
          ringtoneRef.current = null;
        }
        setCallerProfile(null);
      }
    });

    return () => {
      unsubscribe();
      if (ringtoneRef.current) {
        ringtoneRef.current.pause();
        ringtoneRef.current = null;
      }
    };
  }, [user]);

  if (!incomingCall) return null;

  return (
    <AnimatePresence>
      <motion.div 
        initial={{ opacity: 0, y: -100 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -100 }}
        className="fixed top-6 left-1/2 -translate-x-1/2 z-[9999] w-full max-w-sm"
      >
        <div className="mx-4 glass bg-zinc-900/90 border-blue-500/30 p-4 rounded-3xl flex items-center justify-between shadow-2xl">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-blue-600 rounded-full flex items-center justify-center animate-pulse overflow-hidden">
              {callerProfile?.photoURL ? (
                <img src={callerProfile.photoURL} alt="" className="w-full h-full object-cover" />
              ) : (
                <Video className="w-6 h-6 text-white" />
              )}
            </div>
            <div>
              <p className="text-xs font-bold text-blue-500 uppercase tracking-widest">Incoming Call</p>
              <p className="text-sm font-semibold truncate max-w-[150px]">
                {callerProfile?.displayName || 'Someone'}
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <button 
              onClick={() => {
                if (ringtoneRef.current) {
                  ringtoneRef.current.pause();
                  ringtoneRef.current = null;
                }
                callService.endCall(incomingCall.id);
                setIncomingCall(null);
              }}
              className="p-3 bg-red-500/20 text-red-500 rounded-2xl hover:bg-red-500/30 transition-all"
            >
              <X className="w-5 h-5" />
            </button>
            <button 
              onClick={() => {
                if (ringtoneRef.current) {
                  ringtoneRef.current.pause();
                  ringtoneRef.current = null;
                }
                navigate(`/call/${incomingCall.id}`);
                setIncomingCall(null);
              }}
              className="p-3 bg-green-500 text-white rounded-2xl shadow-lg shadow-green-900/20 hover:scale-105 transition-all"
            >
              <Phone className="w-5 h-5 fill-current" />
            </button>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

function GlobalFriendRequestListener() {
  const { user } = useAuthStore();
  const prevCount = useRef(0);
  const isFirstLoad = useRef(true);

  useEffect(() => {
    if (!user) return;

    const unsubscribe = friendService.getIncomingRequests(user.uid, async (requests) => {
      if (isFirstLoad.current) {
        prevCount.current = requests.length;
        isFirstLoad.current = false;
        return;
      }

      if (requests.length > prevCount.current) {
        const audio = new Audio(AUDIO_ASSETS.NOTIFICATION);
        audio.play().catch(e => console.log('Audio blocked', e));

        const newestRequest = requests[requests.length - 1];
        const senderProfile = await userService.getUserProfile(newestRequest.from);

        notificationService.showNotification(
          'Friend Request',
          `${senderProfile?.displayName || 'Someone'} sent you a friend request`,
          senderProfile?.photoURL
        );
      }
      prevCount.current = requests.length;
    });

    return () => unsubscribe();
  }, [user]);

  return null;
}

export default function App() {
  const { user, loading } = useAuthStore();

  useEffect(() => {
    authService.init();
  }, []);

  if (loading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-black">
        <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
      </div>
    );
  }

  return (
    <Router>
      {user && <GlobalMessageListener />}
      {user && <GlobalFriendRequestListener />}
      {user && <GlobalCallListener />}
      <Routes>
        <Route 
          path="/login" 
          element={!user ? <LoginPage /> : <Navigate to="/" />} 
        />
        <Route 
          path="/" 
          element={user ? <HomePage /> : <Navigate to="/login" />} 
        />
        <Route 
          path="/chat/:chatId" 
          element={user ? <ChatRoomPage /> : <Navigate to="/login" />} 
        />
        <Route 
          path="/call/:chatId" 
          element={user ? <VideoCallPage /> : <Navigate to="/login" />} 
        />
        <Route 
          path="/admin" 
          element={user?.isAdmin ? <AdminPage /> : <Navigate to="/" />} 
        />
      </Routes>
    </Router>
  );
}

