import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  PhoneOff, 
  Mic, 
  MicOff, 
  Video as VideoIcon, 
  VideoOff, 
  Camera,
  Maximize,
  Loader2,
  User as UserIcon
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuthStore } from '../store/useAuthStore';
import { callService } from '../services/callService';
import { chatService } from '../services/chatService';
import { userService } from '../services/userService';
import { Chat, User } from '../types';
import { cn } from '../lib/utils';
import { AUDIO_ASSETS } from '../constants/audio';

export default function VideoCallPage() {
  const { chatId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [status, setStatus] = useState<'connecting' | 'calling' | 'connected' | 'ended'>('connecting');
  const [chat, setChat] = useState<Chat | null>(null);
  const [remoteProfile, setRemoteProfile] = useState<User | null>(null);
  
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const ringtoneRef = useRef<HTMLAudioElement | null>(null);

  const [showControls, setShowControls] = useState(true);
  const controlsTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const pcConfig = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ],
  };

  // Auto-hide controls
  useEffect(() => {
    const handleMouseMove = () => {
      setShowControls(true);
      if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
      controlsTimeoutRef.current = setTimeout(() => setShowControls(false), 3000);
    };
    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  useEffect(() => {
    if (!chatId) return;
    chatService.getChat(chatId, async (data) => {
      setChat(data);
    });
  }, [chatId]);

  useEffect(() => {
    if (chat && !remoteProfile) {
      const remoteId = chat.participants.find(p => p !== user?.uid);
      if (remoteId) {
        userService.getUserProfile(remoteId).then(profile => {
          if (profile) setRemoteProfile(profile);
        });
      }
    }
  }, [chat, user?.uid, remoteProfile]);

  useEffect(() => {
    if (!chatId || !user) return;

    const initCall = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        localStreamRef.current = stream;
        if (localVideoRef.current) localVideoRef.current.srcObject = stream;

        const pc = new RTCPeerConnection(pcConfig);
        pcRef.current = pc;

        stream.getTracks().forEach(track => pc.addTrack(track, stream));

        pc.ontrack = (event) => {
          console.log("Remote track received:", event.streams[0]);
          if (remoteVideoRef.current) {
            remoteVideoRef.current.srcObject = event.streams[0];
            setStatus('connected');
          }
        };

        // Check if we are caller or receiver
        const callData = await new Promise<any>((resolve) => {
          const unsub = callService.listenForCall(chatId!, (data) => {
            if (data && data.status !== 'ended') {
              unsub();
              resolve(data);
            }
          });
          setTimeout(() => { unsub(); resolve(null); }, 3000);
        });

        const isCaller = !callData || callData.status === 'ended' || callData.callerId === user.uid;

        pc.onicecandidate = (event) => {
          if (event.candidate) {
            callService.addIceCandidate(chatId!, event.candidate, isCaller);
          }
        };

        if (isCaller) {
          setStatus('calling');
          const receiverId = chat?.participants.find(p => p !== user.uid) || '';
          
          const offer = await pc.createOffer({
            offerToReceiveAudio: true,
            offerToReceiveVideo: true
          });
          await pc.setLocalDescription(offer);
          await callService.initiateCall(chatId!, user.uid, receiverId, { sdp: offer.sdp, type: offer.type });

          const unsubCall = callService.listenForCall(chatId!, async (data) => {
            if (data.answer && !pc.currentRemoteDescription) {
              const remoteDesc = new RTCSessionDescription(data.answer);
              await pc.setRemoteDescription(remoteDesc);
              setStatus('connected');
            }
            if (data.status === 'ended') endCall();
          });
          
          const unsubIce = callService.listenForIceCandidates(chatId!, isCaller, (candidateData) => {
            if (pcRef.current && pcRef.current.remoteDescription) {
              const candidate = new RTCIceCandidate(candidateData);
              pcRef.current.addIceCandidate(candidate).catch(e => console.error("Error adding ice candidate", e));
            }
          });

          return () => {
            unsubCall();
            unsubIce();
          };
        } else {
          const offerDesc = new RTCSessionDescription(callData.offer);
          await pc.setRemoteDescription(offerDesc);

          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await callService.answerCall(chatId!, { sdp: answer.sdp, type: answer.type });
          setStatus('connected');
          
          const unsubCall = callService.listenForCall(chatId!, (data) => {
            if (data.status === 'ended') endCall();
          });

          const unsubIce = callService.listenForIceCandidates(chatId!, isCaller, (candidateData) => {
            if (pcRef.current && pcRef.current.remoteDescription) {
              const candidate = new RTCIceCandidate(candidateData);
              pcRef.current.addIceCandidate(candidate).catch(e => console.error("Error adding ice candidate", e));
            }
          });

          return () => {
            unsubCall();
            unsubIce();
          };
        }

      } catch (err) {
        console.error('Call initialization failed:', err);
        setStatus('ended');
      }
    };

    if (chat) {
      initCall();
    }

    return () => {
      localStreamRef.current?.getTracks().forEach(t => t.stop());
      pcRef.current?.close();
    };
  }, [chatId, user, !!chat]);

  // Sync mute/video state with tracks
  useEffect(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach(track => {
        track.enabled = !isMuted;
      });
    }
  }, [isMuted]);

  useEffect(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getVideoTracks().forEach(track => {
        track.enabled = !isVideoOff;
      });
    }
  }, [isVideoOff]);

  const toggleMute = () => {
    setIsMuted(prev => !prev);
  };

  const toggleVideo = () => {
    setIsVideoOff(prev => !prev);
  };

  const endCall = () => {
    if (chatId) callService.endCall(chatId);
    if (ringtoneRef.current) {
      ringtoneRef.current.pause();
      ringtoneRef.current = null;
    }
    setStatus('ended');
    setTimeout(() => navigate(`/chat/${chatId}`), 500);
  };

  useEffect(() => {
    if (status === 'calling') {
      const audio = new Audio(AUDIO_ASSETS.CALLING);
      audio.loop = true;
      audio.play().catch(e => console.log("Audio block", e));
      ringtoneRef.current = audio;
    } else if (status === 'connected' || status === 'ended') {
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
  }, [status]);

  return (
    <div className="h-screen w-screen bg-zinc-950 flex flex-col items-center justify-center relative overflow-hidden">
      {/* Remote Video (Full Screen) */}
      <div className="absolute inset-0 bg-zinc-900 flex items-center justify-center">
        <video 
          ref={remoteVideoRef} 
          autoPlay 
          playsInline 
          className={cn("w-full h-full object-cover", status !== 'connected' && "hidden")}
        />
        
        {status !== 'connected' && (
          <div className="flex flex-col items-center gap-4">
            <div className="w-24 h-24 bg-blue-600 rounded-full flex items-center justify-center animate-pulse overflow-hidden">
              {remoteProfile?.photoURL ? (
                <img src={remoteProfile.photoURL} alt="" className="w-full h-full object-cover" />
              ) : (
                <UserIcon className="w-12 h-12 text-white" />
              )}
            </div>
            <div className="text-center">
              <h2 className="text-xl font-bold text-white mb-1">{remoteProfile?.displayName || 'Connecting...'}</h2>
              <p className="text-zinc-400 capitalize tracking-widest text-[10px] font-bold">{status}...</p>
            </div>
          </div>
        )}
      </div>

      {/* Local Video (Small Overlay) */}
      <motion.div 
        drag
        dragConstraints={{ left: -100, right: 100, top: -100, bottom: 100 }}
        className="absolute top-6 right-6 w-28 h-40 md:w-40 md:h-60 bg-black border border-white/10 rounded-2xl overflow-hidden shadow-2xl z-20"
      >
        <video 
          ref={localVideoRef} 
          autoPlay 
          muted 
          playsInline 
          className={cn("w-full h-full object-cover", isVideoOff && "opacity-0")}
        />
        {isVideoOff && (
          <div className="absolute inset-0 flex items-center justify-center bg-zinc-900">
            <VideoOff className="w-8 h-8 text-zinc-700" />
          </div>
        )}
        <div className="absolute bottom-2 left-2 px-1.5 py-0.5 bg-black/40 backdrop-blur-md rounded text-[10px] font-bold">
          YOU
        </div>
      </motion.div>

      {/* Controls */}
      <AnimatePresence>
        {showControls && (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="absolute bottom-10 left-1/2 -translate-x-1/2 flex items-center gap-4 z-30"
          >
            <ControlButton 
              onClick={toggleMute} 
              active={isMuted} 
              icon={isMuted ? <MicOff /> : <Mic />} 
            />
            <ControlButton 
              onClick={toggleVideo} 
              active={isVideoOff} 
              icon={isVideoOff ? <VideoOff /> : <VideoIcon />} 
            />
            <button 
              onClick={endCall}
              className="w-16 h-16 bg-red-500 hover:bg-red-600 text-white rounded-full flex items-center justify-center shadow-lg transition-all hover:scale-110 active:scale-95"
            >
              <PhoneOff className="w-7 h-7" />
            </button>
            <ControlButton icon={<Camera />} />
            <ControlButton icon={<Maximize />} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Overlay Status */}
      <div className="absolute top-6 left-6 z-30 flex flex-col gap-2">
        <div className="glass px-4 py-2 rounded-xl flex items-center gap-2">
          <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
          <span className="text-xs font-bold tracking-widest">LIVE CALL</span>
        </div>
        {status === 'connected' && (
          <div className="glass px-3 py-1.5 rounded-lg">
            <p className="text-[10px] font-bold text-zinc-400 uppercase">Talking with</p>
            <p className="text-sm font-bold text-white">{remoteProfile?.displayName}</p>
          </div>
        )}
      </div>
    </div>
  );
}

function ControlButton({ icon, active = false, onClick }: { icon: React.ReactNode, active?: boolean, onClick?: () => void }) {
  return (
    <button 
      onClick={onClick}
      className={cn(
        "w-12 h-12 rounded-full flex items-center justify-center transition-all hover:scale-105 active:scale-95",
        active ? "bg-red-500/20 text-red-500" : "glass text-white hover:bg-white/10"
      )}
    >
      {icon}
    </button>
  );
}
