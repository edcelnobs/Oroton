import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  Send, 
  Paperclip, 
  Image as ImageIcon, 
  Video, 
  MoreVertical, 
  ChevronLeft,
  User as UserIcon,
  Smile,
  Mic,
  MicOff,
  Loader2,
  Check,
  CheckCheck,
  Reply,
  Trash2,
  Search,
  X,
  Camera,
  Maximize,
  VideoOff,
  PhoneOff
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { chatService } from '../services/chatService';
import { userService } from '../services/userService';
import { useAuthStore } from '../store/useAuthStore';
import { Message, Chat, User } from '../types';
import { format } from 'date-fns';
import { cn } from '../lib/utils';
import ImageKit from "imagekit-javascript";

const ik = new ImageKit({
  publicKey: "public_H66C8ZvLPR51BZQH5VFwzRqpmJw=",
  urlEndpoint: "https://ik.imagekit.io/2xdjm6xgbr",
});

export default function ChatRoomPage() {
  const { chatId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const [messages, setMessages] = useState<Message[]>([]);
  const [chat, setChat] = useState<Chat | null>(null);
  const [otherParticipantProfile, setOtherParticipantProfile] = useState<User | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [inputText, setInputText] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [isSearchingMessages, setIsSearchingMessages] = useState(false);
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadType, setUploadType] = useState<'all' | 'image'>('all');
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (!chatId) return;
    
    const unsubMessages = chatService.getMessages(chatId, (data) => {
      setMessages(data);
    });

    const unsubChat = chatService.getChat(chatId, (data) => {
      setChat(data);
    });

    if (user && chatId) {
      chatService.markAllAsSeen(chatId, user.uid);
    }

    return () => {
      unsubMessages();
      unsubChat();
      if (user && chatId) {
        chatService.setTypingStatus(chatId, user.uid, false);
      }
    };
  }, [chatId, user]);

  useEffect(() => {
    if (chat && user && chat.type === 'direct') {
      const otherId = chat.participants.find(p => p !== user.uid);
      if (otherId) {
        userService.getUserProfile(otherId).then(setOtherParticipantProfile);
      }
    } else {
      setOtherParticipantProfile(null);
    }
  }, [chat, user]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setInputText(value);

    if (!user || !chatId) return;

    // Set typing to true
    chatService.setTypingStatus(chatId, user.uid, true);

    // Clear existing timeout
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    // Set timeout to clear typing status
    typingTimeoutRef.current = setTimeout(() => {
      chatService.setTypingStatus(chatId, user.uid, false);
    }, 3000);
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!inputText.trim() || !chatId || !user) return;

    const text = inputText;
    const reply = replyingTo;
    setInputText('');
    setReplyingTo(null);

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    await chatService.setTypingStatus(chatId, user.uid, false);
    
    await chatService.sendMessage(
      chatId, 
      user.uid, 
      text, 
      'text', 
      undefined, 
      reply ? {
        messageId: reply.id,
        content: reply.content,
        senderId: reply.senderId
      } : undefined
    );
  };

  // Determine who is typing (other than current user)
  const typingUsers = Object.entries(chat?.typing || {})
    .filter(([uid, isTyping]) => isTyping && uid !== user?.uid)
    .map(([uid]) => uid);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !chatId || !user) return;

    console.log('Starting ImageKit upload:', file.name, file.type, file.size);
    setUploading(true);
    try {
      // 1. Get authentication parameters from our server
      const authResponse = await fetch('/api/imagekit-auth');
      const authData = await authResponse.json();

      // 2. Perform upload
      const uploadResult = await ik.upload({
        file: file,
        fileName: file.name,
        useUniqueFileName: true,
        folder: `chats/${chatId}`,
        signature: authData.signature,
        token: authData.token,
        expire: authData.expire,
      });
      
      console.log('Upload successful:', uploadResult.url);
      const url = uploadResult.url;
      
      const type = file.type.startsWith('image/') ? 'image' : file.type.startsWith('video/') ? 'video' : 'file';
      await chatService.sendMessage(chatId, user.uid, file.name, type, url);
      console.log('Message sent successfully with ImageKit file');
    } catch (error: any) {
      console.error('ImageKit upload failed:', error);
      alert(`Failed to upload file: ${error.message || 'Unknown error'}`);
    } finally {
      setUploading(false);
      // Reset input
      e.target.value = '';
    }
  };

  const filteredMessages = messages.filter(m => 
    m.content.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="flex h-screen bg-black overflow-hidden font-sans">
      <div className="flex-1 flex flex-col relative">
        {/* Header */}
        <header className="h-16 flex items-center justify-between px-4 border-b border-zinc-900 bg-zinc-950/80 backdrop-blur-md z-10">
          <div className="flex items-center gap-3">
            <button 
              onClick={() => navigate('/')}
              className="p-2 hover:bg-zinc-900 rounded-full transition-colors"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            {isSearchingMessages ? (
              <div className="flex items-center gap-2 bg-zinc-900 px-3 py-1.5 rounded-xl border border-zinc-800">
                <Search className="w-4 h-4 text-zinc-500" />
                <input 
                  autoFocus
                  placeholder="Search messages..." 
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="bg-transparent text-sm outline-none w-32 sm:w-64"
                />
                <button onClick={() => { setIsSearchingMessages(false); setSearchTerm(''); }} className="p-1 hover:bg-zinc-800 rounded">
                  <X className="w-4 h-4 text-zinc-500" />
                </button>
              </div>
            ) : (
              <>
                <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center overflow-hidden">
                  {otherParticipantProfile?.photoURL ? (
                    <img src={otherParticipantProfile.photoURL} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <UserIcon className="w-5 h-5 text-white" />
                  )}
                </div>
                <div>
                  <p className="text-sm font-semibold">
                    {chat?.type === 'group' 
                      ? (chat.name || 'Group Chat') 
                      : (otherParticipantProfile?.displayName || 'Loading...')}
                  </p>
                  <div className="flex items-center gap-1">
                    <div className="w-1.5 h-1.5 bg-green-500 rounded-full" />
                    <span className="text-[10px] text-zinc-500 uppercase font-bold">Online</span>
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button 
              onClick={() => setIsSearchingMessages(!isSearchingMessages)}
              className={cn(
                "p-2 rounded-lg transition-all",
                isSearchingMessages ? "bg-blue-600 text-white" : "text-zinc-400 hover:text-white hover:bg-zinc-900"
              )}
            >
              <Search className="w-5 h-5" />
            </button>
            <button 
              onClick={() => navigate(`/call/${chatId}`)}
              className="p-2 text-zinc-400 hover:text-white hover:bg-zinc-900 rounded-lg transition-all"
            >
              <Video className="w-5 h-5" />
            </button>
            <button className="p-2 text-zinc-400 hover:text-white hover:bg-zinc-900 rounded-lg transition-all">
              <MoreVertical className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Messages */}
        <div 
          ref={scrollRef}
          className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar"
        >
          {filteredMessages.map((msg) => (
            <MessageBubble 
              key={msg.id} 
              message={msg} 
              isMe={msg.senderId === user?.uid} 
              showAvatar={true}
              chatId={chatId || ''}
              onReact={(emoji) => chatService.addReaction(chatId!, msg.id, user!.uid, emoji)}
              onReply={() => setReplyingTo(msg)}
              onDelete={() => chatService.deleteMessage(chatId!, msg.id)}
            />
          ))}

          <AnimatePresence>
            {typingUsers.length > 0 && (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className="flex items-center gap-2 mb-4"
              >
                <div className="flex gap-1 bg-zinc-900 px-3 py-2 rounded-2xl rounded-bl-none border border-zinc-800">
                  <span className="w-1.5 h-1.5 bg-zinc-600 rounded-full animate-bounce [animation-delay:-0.3s]" />
                  <span className="w-1.5 h-1.5 bg-zinc-600 rounded-full animate-bounce [animation-delay:-0.15s]" />
                  <span className="w-1.5 h-1.5 bg-zinc-600 rounded-full animate-bounce" />
                </div>
                <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider">
                  Someone is typing...
                </span>
              </motion.div>
            )}
          </AnimatePresence>

          {uploading && (
            <div className="flex justify-end">
              <div className="glass px-4 py-2 rounded-2xl flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
                <span className="text-xs text-zinc-400">Uploading file...</span>
              </div>
            </div>
          )}
        </div>

        {/* Input */}
        <div className="p-4 bg-black">
          <AnimatePresence>
            {replyingTo && (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className="mb-2 bg-zinc-900 border border-zinc-800 rounded-xl p-2 flex items-center justify-between"
              >
                <div className="flex items-center gap-2 overflow-hidden">
                  <div className="w-1 h-8 bg-blue-500 rounded-full" />
                  <div className="min-w-0">
                    <p className="text-[10px] text-blue-400 font-bold uppercase tracking-widest">
                      Replying to {replyingTo.senderId === user?.uid ? 'yourself' : 'message'}
                    </p>
                    <p className="text-xs text-zinc-400 truncate">{replyingTo.content}</p>
                  </div>
                </div>
                <button onClick={() => setReplyingTo(null)} className="p-1 hover:bg-zinc-800 rounded-lg">
                   <ChevronLeft className="w-4 h-4 text-zinc-500 rotate-90" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          <form 
            onSubmit={handleSendMessage}
            className="flex items-end gap-2 bg-zinc-900/50 border border-zinc-800 rounded-2xl p-2 focus-within:border-blue-500/30 transition-all"
          >
            <button 
              type="button"
              onClick={() => imageInputRef.current?.click()}
              className="p-2 text-zinc-500 hover:text-white transition-colors"
              title="Send Image"
            >
              <ImageIcon className="w-5 h-5" />
            </button>
            <input 
              type="file" 
              ref={imageInputRef} 
              onChange={handleFileUpload}
              accept="image/*"
              className="hidden" 
            />

            <button 
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="p-2 text-zinc-500 hover:text-white transition-colors"
              title="Send File"
            >
              <Paperclip className="w-5 h-5" />
            </button>
            <input 
              type="file" 
              ref={fileInputRef} 
              onChange={handleFileUpload}
              className="hidden" 
            />
            
            {isRecording ? (
              <div className="flex-1 flex items-center justify-between px-4 py-2 bg-blue-600/10 rounded-xl border border-blue-600/20">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                  <span className="text-xs font-bold text-blue-400">Recording...</span>
                </div>
                <button 
                  onClick={() => setIsRecording(false)}
                  className="text-[10px] font-bold uppercase text-red-500 hover:underline"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <textarea
                value={inputText}
                onChange={handleInputChange}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage();
                  }
                }}
                placeholder="Type a message..."
                className="flex-1 bg-transparent border-none focus:ring-0 py-2 text-sm max-h-32 resize-none placeholder-zinc-600"
                rows={1}
              />
            )}

            <button 
              type="button"
              onClick={() => {
                if (inputText.trim()) {
                  handleSendMessage();
                } else {
                  setIsRecording(!isRecording);
                }
              }}
              className={cn(
                "p-2 rounded-xl transition-all",
                (inputText.trim() || isRecording) ? "bg-blue-600 text-white" : "text-zinc-600"
              )}
            >
              {inputText.trim() ? <Send className="w-5 h-5" /> : (isRecording ? <Send className="w-5 h-5" /> : <Mic className="w-5 h-5" />)}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

interface MessageBubbleProps {
  key?: React.Key;
  message: Message;
  isMe: boolean;
  showAvatar: boolean;
  onReact: (emoji: string) => void;
  onReply: () => void;
  onDelete: () => void;
  chatId: string;
}

function MessageBubble({ 
  message, 
  isMe, 
  showAvatar,
  onReact,
  onReply,
  onDelete,
  chatId
}: MessageBubbleProps) {
  const [showReactions, setShowReactions] = useState(false);
  const [hoveredReaction, setHoveredReaction] = useState<string | null>(null);
  const [reactorNames, setReactorNames] = useState<Record<string, string>>({});

  // Group reactions by emoji
  const reactions = Object.entries(message.reactions || {});
  const groupedReactions = reactions.reduce((acc, [uid, emoji]) => {
    if (!acc[emoji]) acc[emoji] = [];
    acc[emoji].push(uid);
    return acc;
  }, {} as Record<string, string[]>);

  // Fetch names for hover state
  useEffect(() => {
    if (hoveredReaction) {
      const uids = groupedReactions[hoveredReaction] || [];
      uids.forEach(uid => {
        if (!reactorNames[uid]) {
          userService.getUserProfile(uid).then(profile => {
            if (profile) {
              setReactorNames(prev => ({ ...prev, [uid]: profile.displayName || 'User' }));
            }
          });
        }
      });
    }
  }, [hoveredReaction]);

  return (
    <div className={cn(
      "flex items-end gap-2 max-w-[80%]",
      isMe ? "ml-auto flex-row-reverse" : "mr-auto"
    )}>
      <div className={cn(
        "w-6 h-6 rounded-full bg-zinc-800 flex-shrink-0 flex items-center justify-center overflow-hidden transition-opacity",
        showAvatar ? "opacity-100" : "opacity-0"
      )}>
        <UserIcon className="w-3 h-3 text-zinc-500" />
      </div>

      <div className="flex flex-col gap-1">
        <div className={cn(
          "px-4 py-2.5 rounded-2xl text-sm relative group mb-0.5 shadow-lg",
          message.isDeleted ? "bg-zinc-900/50 border border-zinc-800 text-zinc-600 italic" : (
            isMe 
              ? "bg-blue-600 text-white rounded-br-none" 
              : "bg-zinc-900 border border-zinc-800 text-zinc-100 rounded-bl-none"
          )
        )}>
          {/* Reply Quote */}
          {message.replyTo && !message.isDeleted && (
            <div className={cn(
              "mb-2 p-2 rounded-lg text-[10px] border-l-2 bg-black/20",
              isMe ? "border-blue-300" : "border-zinc-500"
            )}>
              <p className="font-bold opacity-60 uppercase mb-0.5">Replying to message</p>
              <p className="line-clamp-2 italic">{message.replyTo.content}</p>
            </div>
          )}

          {message.type === 'text' && message.content}
          
          {message.type === 'image' && !message.isDeleted && (
            <div className="space-y-2">
              <img src={message.fileURL} alt="" className="rounded-lg max-h-60 object-cover" />
              <p className="text-[10px] opacity-70">{message.content}</p>
            </div>
          )}

          {message.type === 'video' && !message.isDeleted && (
            <div className="space-y-2">
              <video src={message.fileURL} controls className="rounded-lg max-h-60" />
              <p className="text-[10px] opacity-70">{message.content}</p>
            </div>
          )}

          {message.type === 'file' && !message.isDeleted && (
            <a 
              href={message.fileURL} 
              target="_blank" 
              rel="noreferrer"
              className="flex items-center gap-2 underline"
            >
              <Paperclip className="w-4 h-4" />
              {message.content}
            </a>
          )}

          {/* Actions Hook */}
          {!message.isDeleted && (
            <div className={cn(
              "absolute top-0 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity",
              isMe ? "left-0 -translate-x-full pr-2" : "right-0 translate-x-full pl-2"
            )}>
              <button 
                onClick={onReply}
                className="p-1 hover:bg-zinc-800 rounded-lg text-zinc-500 transition-colors"
                title="Reply"
              >
                <Reply className="w-3.5 h-3.5" />
              </button>
              <button 
                onClick={() => setShowReactions(!showReactions)}
                className={cn(
                  "p-1 rounded-lg transition-colors",
                  showReactions ? "bg-blue-600/20 text-blue-400" : "hover:bg-zinc-800 text-zinc-500"
                )}
                title="React"
              >
                <Smile className="w-3.5 h-3.5" />
              </button>
              {isMe && (
                <button 
                  onClick={onDelete}
                  className="p-1 hover:bg-red-500/10 hover:text-red-500 rounded-lg text-zinc-500 transition-colors"
                  title="Delete"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Reactions Panel */}
          <AnimatePresence>
            {showReactions && !message.isDeleted && (
              <motion.div 
                initial={{ opacity: 0, scale: 0.9, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9, y: 10 }}
                className={cn(
                  "absolute bottom-full mb-1 z-40 flex gap-1 bg-zinc-900 border border-zinc-800 p-1.5 rounded-2xl shadow-2xl backdrop-blur-xl",
                  isMe ? "right-0" : "left-0"
                )}
              >
                {['❤️', '👍', '🔥', '😂', '😮', '🙏', '💯', '🎉'].map((emoji, i) => (
                  <motion.button 
                    key={emoji}
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.03 }}
                    onClick={() => {
                      onReact(emoji);
                      setShowReactions(false);
                    }}
                    className="hover:bg-zinc-800 w-8 h-8 flex items-center justify-center rounded-xl transition-all hover:scale-125 hover:rotate-3 active:scale-95 text-lg"
                  >
                    {emoji}
                  </motion.button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Displayed Grouped Reactions */}
          {Object.keys(groupedReactions).length > 0 && (
            <div className={cn(
              "absolute -bottom-2.5 flex gap-1 items-center",
              isMe ? "right-2" : "left-2"
            )}>
              {Object.entries(groupedReactions).map(([emoji, uids]) => (
                <div 
                  key={emoji} 
                  className="relative group/react"
                  onMouseEnter={() => setHoveredReaction(emoji)}
                  onMouseLeave={() => setHoveredReaction(null)}
                >
                  <button
                    onClick={() => onReact(emoji)} // Toggle off or change
                    className={cn(
                      "bg-zinc-900 border border-zinc-800 rounded-full px-1.5 py-0.5 text-[10px] shadow-sm flex items-center gap-1 transition-all hover:scale-110 active:scale-95",
                      uids.includes(useAuthStore.getState().user?.uid || '') ? "border-blue-500/50 bg-blue-500/10" : ""
                    )}
                  >
                    <span>{emoji}</span>
                    {uids.length > 1 && <span className="opacity-60">{uids.length}</span>}
                  </button>
                  
                  {/* Tooltip for reactors */}
                  <AnimatePresence>
                    {hoveredReaction === emoji && (
                      <motion.div 
                        initial={{ opacity: 0, y: -5 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 bg-zinc-950 border border-zinc-800 px-3 py-1.5 rounded-xl shadow-2xl z-50 whitespace-nowrap"
                      >
                        <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-tighter mb-1">Reacted by</p>
                        <div className="flex flex-col gap-0.5">
                          {uids.map(uid => (
                            <div key={uid} className="text-[10px] text-white font-medium flex items-center gap-1.5">
                              <div className="w-1 h-1 bg-blue-500 rounded-full" />
                              {uid === useAuthStore.getState().user?.uid ? 'You' : (reactorNames[uid] || '...')}
                            </div>
                          ))}
                        </div>
                        <div className="absolute top-full left-1/2 -translate-x-1/2 w-2 h-2 bg-zinc-950 border-r border-b border-zinc-800 rotate-45 -mt-1" />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Status and Time */}
        <div className={cn(
          "flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-zinc-600 px-2 group-hover:opacity-100 transition-opacity",
          isMe ? "flex-row-reverse" : ""
        )}>
          {format(message.timestamp?.toDate() || new Date(), 'HH:mm')}
          {isMe && !message.isDeleted && (
            <span className="ml-1">
              {message.status === 'seen' ? (
                <CheckCheck className="w-3 h-3 text-blue-400" />
              ) : (
                <Check className="w-3 h-3" />
              )}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
