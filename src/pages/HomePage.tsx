import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Search, 
  MessageSquare, 
  Users, 
  Settings, 
  LogOut, 
  Plus, 
  MoreVertical,
  User as UserIcon,
  Video as VideoIcon,
  UserPlus,
  Check,
  X,
  Bell,
  Phone,
  PhoneOff
} from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore';
import { authService } from '../services/authService';
import { chatService } from '../services/chatService';
import { userService } from '../services/userService';
import { friendService } from '../services/friendService';
import { callService } from '../services/callService';
import { Chat, User, FriendRequest } from '../types';
import { formatDistanceToNow } from 'date-fns';
import { cn } from '../lib/utils';
import { AUDIO_ASSETS } from '../constants/audio';

import { notificationService } from '../services/notificationService';

import { usePresence } from '../hooks/usePresence';

export default function HomePage() {
  const { user } = useAuthStore();
  usePresence(user?.uid);
  const navigate = useNavigate();
  const [chats, setChats] = useState<Chat[]>([]);
  const [chatProfiles, setChatProfiles] = useState<{[key: string]: User}>({});
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [requestProfiles, setRequestProfiles] = useState<{[key: string]: User}>({});
  const [outgoingRequests, setOutgoingRequests] = useState<FriendRequest[]>([]);
  const [friends, setFriends] = useState<string[]>([]);
  const [friendProfiles, setFriendProfiles] = useState<User[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<User[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [activeTab, setActiveTab] = useState<'chats' | 'friends' | 'requests' | 'settings' | 'calls'>('chats');
  const [groupSelected, setGroupSelected] = useState<string[]>([]);
  const [groupName, setGroupName] = useState('');
  const [isCreatingGroup, setIsCreatingGroup] = useState(false);
  const [updatingProfile, setUpdatingProfile] = useState(false);
  const [incomingCall, setIncomingCall] = useState<any>(null);
  const [callerProfile, setCallerProfile] = useState<User | null>(null);
  const [newDisplayName, setNewDisplayName] = useState(user?.displayName || '');
  const [newPhotoURL, setNewPhotoURL] = useState(user?.photoURL || '');

  const ringtoneRef = React.useRef<HTMLAudioElement | null>(null);
  const prevChatsRef = React.useRef<Chat[]>([]);
  const prevRequestsRef = React.useRef<FriendRequest[]>([]);

  useEffect(() => {
    if (!user) return;
    
    const unsubChats = chatService.getChats(user.uid, (data) => {
      setChats(data);
      // Fetch profiles for participants we don't have yet
      const otherParticipants = new Set<string>();
      data.forEach(c => {
        c.participants.forEach(p => {
          if (p !== user.uid) otherParticipants.add(p);
        });
      });
      otherParticipants.forEach(async (id) => {
        if (!chatProfiles[id]) {
          const profile = await userService.getUserProfile(id);
          if (profile) setChatProfiles(prev => ({ ...prev, [id]: profile }));
        }
      });
    });

    const unsubRequests = friendService.getIncomingRequests(user.uid, (data) => {
      setFriendRequests(data);
      data.forEach(async (req) => {
        if (!requestProfiles[req.from]) {
          const profile = await userService.getUserProfile(req.from);
          if (profile) setRequestProfiles(prev => ({ ...prev, [req.from]: profile }));
        }
      });
    });
    const unsubOutgoing = friendService.getOutgoingRequests(user.uid, setOutgoingRequests);
    const unsubFriends = friendService.getFriends(user.uid, (ids) => {
      setFriends(ids);
      // Fetch friend profiles
      Promise.all(ids.map(id => userService.getUserProfile(id)))
        .then(profiles => setFriendProfiles(profiles.filter(p => p !== null) as User[]));
    });

    const unsubIncomingCalls = callService.listenForIncomingCalls(user.uid, (call) => {
      // Handled by App.tsx GlobalCallListener
    });

    return () => {
      unsubChats();
      unsubRequests();
      unsubOutgoing();
      unsubFriends();
      unsubIncomingCalls();
    };
  }, [user]);

  // Ringtone Management
  useEffect(() => {
    if (incomingCall) {
      const audio = new Audio(AUDIO_ASSETS.RINGTONE);
      audio.loop = true;
      audio.play().catch(e => console.log("Audio block", e));
      ringtoneRef.current = audio;
    } else {
      if (ringtoneRef.current) {
        ringtoneRef.current.pause();
        ringtoneRef.current = null;
      }
    }
    return () => {
      if (ringtoneRef.current) {
        ringtoneRef.current.pause();
      }
    };
  }, [incomingCall]);

  const startChat = async (targetUser: User) => {
    if (!user) return;
    try {
      // Logic for findOrCreateDirectChat was removed in previous edit by mistake or refactoring? 
      // Actually it was replaced by seen logic in chatService. 
      // Let me re-add or use a fixed logic.
      // Assuming findOrCreateDirectChat is still needed.
      const chatId = await chatService.findOrCreateDirectChat(user.uid, targetUser.uid);
      navigate(`/chat/${chatId}`);
    } catch (error) {
      console.error("Error starting chat:", error);
    }
  };

  const startCallWithUser = async (targetUser: User) => {
    if (!user) return;
    try {
      const chatId = await chatService.findOrCreateDirectChat(user.uid, targetUser.uid);
      navigate(`/call/${chatId}`);
    } catch (error) {
      console.error("Error starting call:", error);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      setIsSearching(false);
      return;
    }
    setIsSearching(true);
    const results = await userService.searchUsers(searchQuery);
    setSearchResults(results.filter(u => u.uid !== user?.uid));
  };

  const handleCreateGroup = async () => {
    if (!user || groupSelected.length < 1 || !groupName.trim()) return;
    try {
      const chatId = await chatService.createGroupChat([user.uid, ...groupSelected], groupName);
      setIsCreatingGroup(false);
      setGroupSelected([]);
      setGroupName('');
      navigate(`/chat/${chatId}`);
    } catch (error) {
      console.error("Error creating group:", error);
    }
  };

  const handleUpdateProfile = async () => {
    if (!user) return;
    setUpdatingProfile(true);
    try {
      await userService.updateProfile(user.uid, {
        displayName: newDisplayName,
        photoURL: newPhotoURL
      });
      // Optionally reload or update local store if needed
      // useAuthStore.getState().setUser(...) if the store doesn't listen to FS
    } catch (error) {
      console.error("Error updating profile:", error);
    } finally {
      setUpdatingProfile(false);
    }
  };

  return (
    <div className="flex flex-col md:flex-row h-screen bg-black overflow-hidden relative">
      {/* Navigation Rail - Hidden on Mobile */}
      <div className="hidden md:flex w-16 flex-col items-center py-6 border-r border-zinc-900 bg-zinc-950/50">
        <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center mb-10">
          <MessageSquare className="w-6 h-6 text-white" />
        </div>
        
        <div className="flex flex-col gap-6 flex-1">
          <NavIcon 
            icon={<MessageSquare className="w-5 h-5" />} 
            active={activeTab === 'chats'} 
            onClick={() => setActiveTab('chats')} 
          />
          <NavIcon 
            icon={<Users className="w-5 h-5" />} 
            active={activeTab === 'friends'} 
            onClick={() => setActiveTab('friends')} 
          />
          <NavIcon 
            icon={
              <div className="relative">
                <Bell className="w-5 h-5" />
                {friendRequests.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full border-2 border-zinc-950" />
                )}
              </div>
            } 
            active={activeTab === 'requests'} 
            onClick={() => setActiveTab('requests')} 
          />
          <NavIcon 
            icon={<VideoIcon className="w-5 h-5" />} 
            active={activeTab === 'calls'}
            onClick={() => setActiveTab('calls')}
          />
          <NavIcon 
            icon={<Settings className="w-5 h-5" />} 
            active={activeTab === 'settings'}
            onClick={() => setActiveTab('settings')}
          />
        </div>

        <button 
          onClick={() => authService.logout()}
          className="p-3 text-zinc-500 hover:text-white transition-colors"
        >
          <LogOut className="w-5 h-5" />
        </button>
      </div>

      {/* Sidebar - Full width on Mobile */}
      <div className="w-full md:w-80 flex flex-col border-r border-zinc-900 bg-zinc-950/20 h-full pb-16 md:pb-0">
        <div className="p-6">
          <div className="flex justify-between items-center mb-6">
            <h1 className="text-2xl font-display font-bold">
              {activeTab === 'chats' ? 'Messages' : activeTab === 'friends' ? 'Friends' : activeTab === 'requests' ? 'Requests' : activeTab === 'calls' ? 'Calls' : 'Settings'}
            </h1>
            <div className="w-10 h-10 bg-blue-600 rounded-xl flex md:hidden items-center justify-center">
              <MessageSquare className="w-5 h-5 text-white" />
            </div>
          </div>
          <form onSubmit={handleSearch} className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
            <input
              type="text"
              placeholder="Search people..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-zinc-900/50 border border-zinc-800 rounded-xl py-2 pl-10 pr-4 text-sm focus:outline-none focus:border-blue-500/50"
            />
          </form>
        </div>

        <div className="flex-1 overflow-y-auto px-2 pb-6 custom-scrollbar">
          {isSearching ? (
            <div className="space-y-1">
              <p className="px-4 py-2 text-xs font-bold text-zinc-500 uppercase tracking-widest">Search Results</p>
              {searchResults.length > 0 ? (
                searchResults.map(u => (
                  <UserCard 
                    key={u.uid} 
                    user={u} 
                    onClick={() => startChat(u)} 
                    action={
                      <div className="flex items-center gap-1">
                        {friends.includes(u.uid) ? (
                          <>
                            <button 
                              onClick={(e) => {
                                e.stopPropagation();
                                startCallWithUser(u);
                              }}
                              className="p-2 hover:bg-white/10 rounded-lg text-blue-500"
                            >
                              <VideoIcon className="w-4 h-4" />
                            </button>
                            <Check className="w-4 h-4 text-green-500" />
                          </>
                        ) : outgoingRequests.some(r => r.to === u.uid) ? (
                          <span className="text-[10px] bg-zinc-800 text-zinc-400 px-2 py-1 rounded-lg uppercase font-bold tracking-wider">
                            Requested
                          </span>
                        ) : (
                          <button 
                            onClick={(e) => {
                              e.stopPropagation();
                              friendService.sendFriendRequest(user!.uid, u.uid);
                            }}
                            className="p-2 hover:bg-white/10 rounded-lg text-blue-500"
                          >
                            <UserPlus className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    }
                  />
                ))
              ) : (
                <p className="px-4 py-4 text-sm text-zinc-500">No users found</p>
              )}
              <button 
                onClick={() => { setIsSearching(false); setSearchQuery(''); }}
                className="w-full text-blue-500 text-xs py-2 hover:underline"
              >
                Clear Search
              </button>
            </div>
          ) : (
            <div className="space-y-1">
              {(activeTab === 'chats' || activeTab === 'calls') && (
                <>
                  <p className="px-4 py-2 text-xs font-bold text-zinc-500 uppercase tracking-widest">
                    {activeTab === 'calls' ? 'Recent Calls' : 'Recent Chats'}
                  </p>
                  {chats.map(chat => {
                    const otherId = chat.participants.find(p => p !== user!.uid);
                    const participant = otherId ? chatProfiles[otherId] : null;
                    return (
                      <ChatCard 
                        key={chat.id} 
                        chat={chat} 
                        currentUserId={user!.uid} 
                        participant={participant}
                        onClick={() => navigate(`/chat/${chat.id}`)} 
                        onCall={() => navigate(`/call/${chat.id}`)}
                      />
                    );
                  })}
                  {chats.length === 0 && (
                    <p className="px-4 py-6 text-sm text-zinc-600 italic">No recent conversations</p>
                  )}
                </>
              )}

              {activeTab === 'friends' && (
                <>
                  <p className="px-4 py-2 text-xs font-bold text-zinc-500 uppercase tracking-widest">My Friends</p>
                  {friendProfiles.map(friend => (
                    <UserCard 
                      key={friend.uid} 
                      user={friend} 
                      onClick={() => startChat(friend)} 
                      action={
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            startCallWithUser(friend);
                          }}
                          className="p-2 hover:bg-white/10 rounded-lg text-blue-500"
                        >
                          <VideoIcon className="w-4 h-4" />
                        </button>
                      }
                    />
                  ))}
                  {friendProfiles.length === 0 && (
                    <p className="px-4 py-4 text-xs text-zinc-600 italic">Friends will appear here once you've connected.</p>
                  )}
                </>
              )}

              {activeTab === 'requests' && (
                <>
                  <p className="px-4 py-2 text-xs font-bold text-zinc-500 uppercase tracking-widest">Friend Requests</p>
                  {friendRequests.map(req => {
                    const profile = requestProfiles[req.from];
                    return (
                      <div key={req.id} className="flex items-center justify-between p-3 glass rounded-xl mb-2">
                        <div className="flex items-center gap-2 overflow-hidden">
                          <div className="w-8 h-8 rounded-full bg-zinc-800 flex items-center justify-center overflow-hidden flex-shrink-0">
                            {profile?.photoURL ? <img src={profile.photoURL} alt="" /> : <UserIcon className="w-4 h-4 text-zinc-500" />}
                          </div>
                          <span className="text-xs font-bold truncate">{profile?.displayName || 'Loading...'}</span>
                        </div>
                        <div className="flex gap-1 flex-shrink-0">
                          <button 
                            onClick={() => friendService.acceptFriendRequest(req.id, req.from, req.to)}
                            className="p-1.5 bg-green-500 rounded-lg"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                          <button 
                            onClick={() => friendService.declineFriendRequest(req.id)}
                            className="p-1.5 bg-zinc-800 rounded-lg"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  {friendRequests.length === 0 && (
                    <p className="px-4 py-6 text-sm text-zinc-600 italic">No pending requests</p>
                  )}
                </>
              )}

              {activeTab === 'settings' && (
                <div className="p-4 space-y-6">
                  <p className="text-xs font-bold text-zinc-500 uppercase tracking-widest">Settings</p>
                  <div className="space-y-4">
                    <div>
                      <label className="text-[10px] text-zinc-500 uppercase font-bold mb-1 block">Display Name</label>
                      <input 
                        type="text" 
                        value={newDisplayName}
                        onChange={(e) => setNewDisplayName(e.target.value)}
                        className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-sm focus:border-blue-500 outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-zinc-500 uppercase font-bold mb-1 block">Photo URL</label>
                      <input 
                        type="text" 
                        value={newPhotoURL}
                        onChange={(e) => setNewPhotoURL(e.target.value)}
                        className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-sm focus:border-blue-500 outline-none"
                      />
                    </div>
                    <button 
                      onClick={handleUpdateProfile}
                      disabled={updatingProfile}
                      className="w-full py-2 bg-blue-600 text-white rounded-lg text-sm font-bold shadow-lg shadow-blue-600/20"
                    >
                      {updatingProfile ? 'Updating...' : 'Save Profile'}
                    </button>
                    <button 
                      onClick={() => authService.logout()}
                      className="w-full md:hidden py-2 bg-zinc-900 text-red-500 border border-zinc-800 rounded-lg text-sm font-bold mt-4"
                    >
                      Logout
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="p-4 border-t border-zinc-900 bg-zinc-950/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center overflow-hidden">
              {user?.photoURL ? <img src={user.photoURL} alt="" /> : <UserIcon className="w-5 h-5" />}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold truncate">{user?.displayName}</p>
              <p className="text-xs text-zinc-500 truncate">{user?.email}</p>
            </div>
            {user?.isAdmin && (
               <button onClick={() => navigate('/admin')} className="p-2 text-blue-500 hover:bg-blue-500/10 rounded-lg">
                 <Settings className="w-4 h-4" />
               </button>
            )}
          </div>
        </div>
        
        {/* Footer */}
        <div className="py-3 px-6 text-center border-t border-zinc-900 bg-zinc-950/20">
          <p className="text-[10px] text-zinc-600 font-medium tracking-widest uppercase">
            Develop by : Edcel Bogay
          </p>
        </div>
      </div>

      {/* Main Content Placeholder - Hidden on Mobile */}
      <div className="hidden md:flex flex-1 flex flex-col items-center justify-center p-12 text-center bg-zinc-950/10 relative">
        <AnimatePresence>
          {isCreatingGroup && (
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="absolute inset-0 z-50 glass flex items-center justify-center p-6"
            >
              <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-3xl p-6 shadow-2xl">
                <div className="flex justify-between items-center mb-6">
                  <h3 className="text-xl font-bold">New Group Chat</h3>
                  <button onClick={() => setIsCreatingGroup(false)} className="p-2 hover:bg-zinc-800 rounded-lg">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                
                <div className="space-y-4">
                  <input 
                    type="text" 
                    placeholder="Group Name" 
                    value={groupName}
                    onChange={(e) => setGroupName(e.target.value)}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-xl px-4 py-3 focus:border-blue-500 outline-none"
                  />
                  
                  <div className="max-h-60 overflow-y-auto space-y-1">
                    <p className="text-[10px] text-zinc-500 uppercase font-bold tracking-widest px-2">Select Friends</p>
                    {friendProfiles.map(friend => (
                      <div 
                        key={friend.uid}
                        onClick={() => {
                          if (groupSelected.includes(friend.uid)) {
                            setGroupSelected(groupSelected.filter(id => id !== friend.uid));
                          } else {
                            setGroupSelected([...groupSelected, friend.uid]);
                          }
                        }}
                        className={cn(
                          "flex items-center gap-3 p-3 rounded-xl cursor-pointer transition-colors",
                          groupSelected.includes(friend.uid) ? "bg-blue-600/20 border border-blue-600/30" : "hover:bg-zinc-800"
                        )}
                      >
                        <div className="w-8 h-8 rounded-full bg-zinc-700 overflow-hidden">
                          {friend.photoURL ? <img src={friend.photoURL} alt="" /> : <UserIcon className="w-4 h-4 m-2 text-zinc-500" />}
                        </div>
                        <span className="text-sm flex-1">{friend.displayName}</span>
                        {groupSelected.includes(friend.uid) && <Check className="w-4 h-4 text-blue-500" />}
                      </div>
                    ))}
                  </div>

                  <button 
                    onClick={handleCreateGroup}
                    disabled={groupSelected.length < 1 || !groupName.trim()}
                    className="w-full bg-blue-600 disabled:opacity-50 text-white font-bold py-3 rounded-xl shadow-lg shadow-blue-600/20"
                  >
                    Create Group ({groupSelected.length + 1} members)
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="w-24 h-24 bg-zinc-900 rounded-3xl flex items-center justify-center mb-6">
          <MessageSquare className="w-10 h-10 text-zinc-700" />
        </div>
        <h2 className="text-2xl font-display font-bold mb-2">Welcome to OROTON</h2>
        <p className="text-zinc-500 max-w-sm">Select a conversation or start a new one to begin collaborating with your team.</p>
        <div className="flex gap-3 mt-8">
          <button 
            onClick={() => setIsSearching(true)}
            className="px-6 py-3 bg-white text-black font-bold rounded-xl hover:bg-zinc-200 transition-all flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            New Direct Message
          </button>
          <button 
            onClick={() => setIsCreatingGroup(true)}
            className="px-6 py-3 bg-zinc-900 border border-zinc-800 text-white font-bold rounded-xl hover:bg-zinc-800 transition-all flex items-center gap-2"
          >
            <Users className="w-4 h-4" />
            Create Group
          </button>
        </div>
      </div>

      {/* Bottom Navigation for Mobile */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 h-16 bg-zinc-950/90 backdrop-blur-lg border-t border-zinc-900 flex items-center justify-around px-4 z-40">
        <NavIcon 
          icon={<MessageSquare className="w-5 h-5" />} 
          active={activeTab === 'chats'} 
          onClick={() => setActiveTab('chats')} 
        />
        <NavIcon 
          icon={<Users className="w-5 h-5" />} 
          active={activeTab === 'friends'} 
          onClick={() => setActiveTab('friends')} 
        />
        <NavIcon 
          icon={<Plus className={cn("w-6 h-6 p-1 bg-blue-600 text-white rounded-full transition-transform", isCreatingGroup ? "rotate-45" : "")} />} 
          active={false} 
          onClick={() => setIsCreatingGroup(!isCreatingGroup)} 
        />
        <NavIcon 
          icon={<VideoIcon className="w-5 h-5" />} 
          active={activeTab === 'calls'}
          onClick={() => setActiveTab('calls')}
        />
        <NavIcon 
          icon={<Settings className="w-5 h-5" />} 
          active={activeTab === 'settings'}
          onClick={() => setActiveTab('settings')}
        />
      </div>

      {/* Create Group Modal for Mobile */}
      <AnimatePresence>
        {isCreatingGroup && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="md:hidden fixed inset-0 z-50 bg-black/80 backdrop-blur-sm p-4 flex items-center justify-center"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="w-full max-w-sm bg-zinc-900 border border-zinc-800 rounded-3xl p-6 shadow-2xl"
            >
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-bold">New Group</h3>
                <button onClick={() => setIsCreatingGroup(false)} className="p-2 hover:bg-zinc-800 rounded-lg">
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div className="space-y-4">
                <input 
                  type="text" 
                  placeholder="Group Name" 
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-xl px-4 py-3 outline-none"
                />
                
                <div className="max-h-60 overflow-y-auto space-y-1">
                  {friendProfiles.map(friend => (
                    <div 
                      key={friend.uid}
                      onClick={() => {
                        if (groupSelected.includes(friend.uid)) {
                          setGroupSelected(groupSelected.filter(id => id !== friend.uid));
                        } else {
                          setGroupSelected([...groupSelected, friend.uid]);
                        }
                      }}
                      className={cn(
                        "flex items-center gap-3 p-3 rounded-xl",
                        groupSelected.includes(friend.uid) ? "bg-blue-600/20" : ""
                      )}
                    >
                      <img src={friend.photoURL || ''} alt="" className="w-8 h-8 rounded-full bg-zinc-700" />
                      <span className="text-sm flex-1">{friend.displayName}</span>
                      {groupSelected.includes(friend.uid) && <Check className="w-4 h-4 text-blue-500" />}
                    </div>
                  ))}
                </div>

                <button 
                  onClick={handleCreateGroup}
                  className="w-full bg-blue-600 text-white font-bold py-3 rounded-xl"
                >
                  Create Group
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function NavIcon({ icon, active = false, onClick }: { icon: React.ReactNode, active?: boolean, onClick?: () => void }) {
  return (
    <div 
      onClick={onClick}
      className={cn(
        "p-3 rounded-xl cursor-pointer transition-all",
        active ? "bg-blue-600/10 text-blue-500" : "text-zinc-500 hover:text-white"
      )}
    >
      {icon}
    </div>
  );
}

interface UserCardProps {
  key?: React.Key;
  user: User;
  onClick: () => void | Promise<void>;
  action?: React.ReactNode;
}

function UserCard({ user, onClick, action }: UserCardProps) {
  return (
    <div 
      onClick={onClick}
      className="flex items-center gap-3 p-3 rounded-xl hover:bg-zinc-900/50 cursor-pointer transition-colors"
    >
      <div className="w-12 h-12 rounded-full bg-zinc-800 flex items-center justify-center overflow-hidden">
        {user.photoURL ? <img src={user.photoURL} alt="" /> : <UserIcon className="w-6 h-6 text-zinc-500" />}
      </div>
      <div className="flex-1">
        <p className="text-sm font-semibold">{user.displayName}</p>
        <p className="text-xs text-zinc-500">{user.isOnline ? 'Online' : 'Offline'}</p>
      </div>
      {action}
    </div>
  );
}

interface ChatCardProps {
  key?: React.Key;
  chat: Chat;
  currentUserId: string;
  participant?: User | null;
  onClick: () => void | Promise<void>;
  onCall?: () => void | Promise<void>;
}

function ChatCard({ chat, currentUserId, participant, onClick, onCall }: ChatCardProps) {
  return (
    <div 
      onClick={onClick}
      className="flex items-center gap-3 p-3 rounded-xl hover:bg-zinc-900/50 cursor-pointer transition-colors group"
    >
      <div className="w-12 h-12 rounded-full bg-zinc-800 flex items-center justify-center overflow-hidden border border-zinc-800">
        {participant?.photoURL ? (
          <img src={participant.photoURL} alt="" />
        ) : (
          <div className="w-full h-full bg-blue-900/20 flex items-center justify-center">
            <MessageSquare className="w-6 h-6 text-blue-500" />
          </div>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex justify-between items-center mb-0.5">
          <p className="text-sm font-semibold truncate">
            {participant?.displayName || (chat.type === 'direct' ? 'Loading...' : 'Group Chat')}
          </p>
          <span className="text-[10px] text-zinc-600 uppercase font-bold tracking-tight">
            {chat.updatedAt ? formatDistanceToNow(chat.updatedAt.toDate(), { addSuffix: false }) : 'Just now'}
          </span>
        </div>
        <p className="text-xs text-zinc-500 truncate">
          {chat.lastMessage?.content || 'Started a conversation'}
        </p>
      </div>
      <div className="flex items-center gap-2">
        {onCall && (
          <button 
            onClick={(e) => {
              e.stopPropagation();
              onCall();
            }}
            className="p-2 text-zinc-500 hover:text-white hover:bg-zinc-800 rounded-lg md:opacity-0 md:group-hover:opacity-100 transition-all"
          >
            <VideoIcon className="w-4 h-4" />
          </button>
        )}
        {participant?.isOnline && (
          <div className="w-2 h-2 bg-green-500 rounded-full" />
        )}
      </div>
    </div>
  );
}
