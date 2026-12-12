/**
 * @file React hook orchestrating 1-on-1 & mesh group WebRTC audio/video calling.
 */
import { useState, useEffect, useRef, useCallback } from 'react';
import { acquireLocalMedia, stopMediaStream } from '../utils/mediaDevices';
import { createPeerManager } from '../utils/peerManager';

/**
 * Manages call lifecycle, incoming call prompts, local media tracks, and remote peer streams.
 */
export function useWebRTC({ socket, currentUser, onToast }) {
  const [activeCall, setActiveCall] = useState(null);
  const [incomingCall, setIncomingCall] = useState(null);
  const [activeCallsByChat, setActiveCallsByChat] = useState({});
  const [localStream, setLocalStream] = useState(null);
  const [remotePeers, setRemotePeers] = useState([]);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [videoEnabled, setVideoEnabled] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);

  const localStreamRef = useRef(null);
  const activeCallRef = useRef(null);
  const socketRef = useRef(socket);
  socketRef.current = socket;
  activeCallRef.current = activeCall;

  const notify = useCallback(
    (msg) => {
      if (typeof onToast === 'function') onToast(msg);
    },
    [onToast]
  );

  const upsertRemotePeer = useCallback((peerInfo) => {
    setRemotePeers((prev) => {
      const idx = prev.findIndex((p) => p.socketId === peerInfo.socketId);
      if (idx === -1) return [...prev, peerInfo];
      return prev.map((p) => (p.socketId === peerInfo.socketId ? { ...p, ...peerInfo } : p));
    });
  }, []);

  const peerManagerRef = useRef(null);
  if (!peerManagerRef.current) {
    peerManagerRef.current = createPeerManager({
      getSocket: () => socketRef.current,
      getLocalStream: () => localStreamRef.current,
      onUpsertPeer: upsertRemotePeer,
      onRemovePeer: (sid) => setRemotePeers((prev) => prev.filter((p) => p.socketId !== sid)),
    });
  }

  const cleanupMediaAndPeers = useCallback(() => {
    peerManagerRef.current.closeAll();
    stopMediaStream(localStreamRef.current);
    localStreamRef.current = null;
    setLocalStream(null);
    setRemotePeers([]);
    setAudioEnabled(true);
    setVideoEnabled(false);
    setCallSeconds(0);
  }, []);

  const setupLocalMedia = useCallback(
    async (mediaType) => {
      const { stream, actualVideo } = await acquireLocalMedia(mediaType, notify);
      localStreamRef.current = stream;
      setLocalStream(stream);
      setAudioEnabled(true);
      setVideoEnabled(actualVideo);
      return { stream, actualVideo };
    },
    [notify]
  );

  // Live call duration timer
  useEffect(() => {
    if (!activeCall) {
      setCallSeconds(0);
      return undefined;
    }
    const timer = setInterval(() => {
      const base = activeCall.connectedAt || (remotePeers.length > 0 ? activeCall.startedAt : null);
      if (base) setCallSeconds(Math.max(0, Math.floor((Date.now() - base) / 1000)));
    }, 1000);
    return () => clearInterval(timer);
  }, [activeCall, remotePeers.length]);

  // Socket signaling listeners
  useEffect(() => {
    if (!socket || !currentUser) return undefined;
    const pm = peerManagerRef.current;

    const onActiveList = ({ calls }) => {
      const map = {};
      (calls || []).forEach((c) => {
        map[c.chatId] = c;
      });
      setActiveCallsByChat(map);
    };

    const onIncoming = ({ call, caller }) => {
      if (!call) return;
      setActiveCallsByChat((prev) => ({ ...prev, [call.chatId]: call }));
      if (!activeCallRef.current) setIncomingCall({ call, caller });
    };

    const onCallState = ({ chatId, call }) => {
      if (!chatId || !call) return;
      setActiveCallsByChat((prev) => ({ ...prev, [chatId]: call }));
      setActiveCall((prev) => (prev && prev.chatId === chatId ? call : prev));
    };

    const onParticipantJoined = ({ chatId, participant }) => {
      if (!activeCallRef.current || activeCallRef.current.chatId !== chatId || !participant) return;
      // Existing peers wait for the new joiner's SDP offer to prevent offer glare
      pm.ensurePeerConnection(chatId, participant, false).catch((err) => {
        console.error('ensurePeerConnection error:', err);
      });
    };

    const onParticipantLeft = ({ chatId, socketId }) => {
      if (activeCallRef.current?.chatId === chatId) pm.removePeer(socketId);
    };

    const onSignal = (payload) => {
      if (!activeCallRef.current || activeCallRef.current.chatId !== payload.chatId || !payload.data) return;
      pm.handleSignal({
        ...payload,
        defaultVideo: activeCallRef.current.mediaType === 'video',
      }).catch((err) => console.error('WebRTC signal error:', err));
    };

    const onMediaState = ({ chatId, socketId, audioEnabled: a, videoEnabled: v }) => {
      if (activeCallRef.current?.chatId === chatId) {
        upsertRemotePeer({ socketId, audioEnabled: a, videoEnabled: v });
      }
    };

    const onRejected = ({ chatId, byName }) => {
      if (activeCallRef.current?.chatId === chatId) {
        notify(`${byName || 'Recipient'} declined the call`);
        setActiveCall(null);
        cleanupMediaAndPeers();
      }
    };

    const onEnded = ({ chatId }) => {
      setActiveCallsByChat((prev) => {
        const next = { ...prev };
        delete next[chatId];
        return next;
      });
      setIncomingCall((prev) => (prev && prev.call.chatId === chatId ? null : prev));
      if (activeCallRef.current?.chatId === chatId) {
        setActiveCall(null);
        cleanupMediaAndPeers();
      }
    };

    socket.on('call:active_list', onActiveList);
    socket.on('call:incoming', onIncoming);
    socket.on('call:state', onCallState);
    socket.on('call:participant_joined', onParticipantJoined);
    socket.on('call:participant_left', onParticipantLeft);
    socket.on('call:signal', onSignal);
    socket.on('call:media_state', onMediaState);
    socket.on('call:rejected', onRejected);
    socket.on('call:ended', onEnded);

    return () => {
      socket.off('call:active_list', onActiveList);
      socket.off('call:incoming', onIncoming);
      socket.off('call:state', onCallState);
      socket.off('call:participant_joined', onParticipantJoined);
      socket.off('call:participant_left', onParticipantLeft);
      socket.off('call:signal', onSignal);
      socket.off('call:media_state', onMediaState);
      socket.off('call:rejected', onRejected);
      socket.off('call:ended', onEnded);
    };
  }, [socket, currentUser, upsertRemotePeer, cleanupMediaAndPeers, notify]);

  useEffect(() => () => cleanupMediaAndPeers(), [cleanupMediaAndPeers]);

  const joinCallFlow = useCallback(
    async (chatId, mediaType) => {
      if (!socketRef.current) return;
      const { actualVideo } = await setupLocalMedia(mediaType);

      await new Promise((resolve, reject) => {
        socketRef.current.emit('call:join', { chatId }, async (ack) => {
          if (!ack || !ack.ok) {
            cleanupMediaAndPeers();
            reject(new Error((ack && ack.error) || 'Failed to join call.'));
            return;
          }
          setActiveCall(ack.call);
          setIncomingCall(null);

          if (!actualVideo && mediaType === 'video') {
            socketRef.current.emit('call:media_state', { chatId, audioEnabled: true, videoEnabled: false });
          }
          // Started as audio-only and user enables camera mid-call: acquire video & renegotiate
    try {
            for (const p of ack.existingParticipants || []) {
              await peerManagerRef.current.ensurePeerConnection(chatId, p, true);
            }
            resolve();
          } catch (err) {
            reject(err);
          }
        });
      });
    },
    [setupLocalMedia, cleanupMediaAndPeers]
  );

  const startCall = useCallback(
    async (chat, mediaType) => {
      if (!socketRef.current || !chat) return;
      if (activeCallRef.current) {
        notify('You are already in a call');
        return;
      }

      // Started as audio-only and user enables camera mid-call: acquire video & renegotiate
    try {
        const { actualVideo } = await setupLocalMedia(mediaType);
        socketRef.current.emit('call:start', { chatId: chat.id, mediaType }, async (ack) => {
          if (!ack || !ack.ok) {
            cleanupMediaAndPeers();
            notify((ack && ack.error) || 'Failed to start call');
            return;
          }
          if (ack.alreadyActive) {
            socketRef.current.emit('call:join', { chatId: chat.id }, async (joinAck) => {
              if (!joinAck || !joinAck.ok) {
                cleanupMediaAndPeers();
                notify((joinAck && joinAck.error) || 'Failed to join call');
                return;
              }
              setActiveCall(joinAck.call);
              for (const p of joinAck.existingParticipants || []) {
                await peerManagerRef.current.ensurePeerConnection(chat.id, p, true);
              }
            });
          } else {
            setActiveCall(ack.call);
            if (!actualVideo && mediaType === 'video') {
              socketRef.current.emit('call:media_state', { chatId: chat.id, audioEnabled: true, videoEnabled: false });
            }
          }
        });
      } catch (err) {
        cleanupMediaAndPeers();
        notify(err.message || 'Unable to access microphone/camera');
      }
    },
    [setupLocalMedia, cleanupMediaAndPeers, notify]
  );

  const acceptIncomingCall = useCallback(async () => {
    if (!incomingCall) return;
    // Started as audio-only and user enables camera mid-call: acquire video & renegotiate
    try {
      await joinCallFlow(incomingCall.call.chatId, incomingCall.call.mediaType);
    } catch (err) {
      notify(err.message || 'Could not join call');
      setIncomingCall(null);
    }
  }, [incomingCall, joinCallFlow, notify]);

  const rejectIncomingCall = useCallback(() => {
    if (!incomingCall || !socketRef.current) return;
    socketRef.current.emit('call:reject', { chatId: incomingCall.call.chatId });
    setIncomingCall(null);
  }, [incomingCall]);

  const joinOngoingCall = useCallback(
    async (chat) => {
      const ongoing = activeCallsByChat[chat.id];
      if (!ongoing) return;
      // Started as audio-only and user enables camera mid-call: acquire video & renegotiate
    try {
        await joinCallFlow(chat.id, ongoing.mediaType);
      } catch (err) {
        notify(err.message || 'Could not join call');
      }
    },
    [activeCallsByChat, joinCallFlow, notify]
  );

  const toggleAudio = useCallback(() => {
    if (!localStreamRef.current) return;
    const next = !audioEnabled;
    localStreamRef.current.getAudioTracks().forEach((t) => {
      t.enabled = next;
    });
    setAudioEnabled(next);
    if (socketRef.current && activeCallRef.current) {
      socketRef.current.emit('call:media_state', {
        chatId: activeCallRef.current.chatId,
        audioEnabled: next,
        videoEnabled,
      });
    }
  }, [audioEnabled, videoEnabled]);

  const toggleVideo = useCallback(async () => {
    if (!localStreamRef.current || !activeCallRef.current) return;
    const videoTracks = localStreamRef.current.getVideoTracks();
    if (videoTracks.length > 0) {
      const next = !videoEnabled;
      videoTracks.forEach((t) => {
        t.enabled = next;
      });
      setVideoEnabled(next);
      socketRef.current?.emit('call:media_state', {
        chatId: activeCallRef.current.chatId,
        audioEnabled,
        videoEnabled: next,
      });
      return;
    }

    // Started as audio-only and user enables camera mid-call: acquire video & renegotiate
    try {
      const camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      const newTrack = camStream.getVideoTracks()[0];
      if (!newTrack) return;
      localStreamRef.current.addTrack(newTrack);
      setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
      setVideoEnabled(true);
      await peerManagerRef.current.addTrackAndRenegotiate(
        activeCallRef.current.chatId,
        newTrack,
        localStreamRef.current
      );
      socketRef.current?.emit('call:media_state', {
        chatId: activeCallRef.current.chatId,
        audioEnabled,
        videoEnabled: true,
      });
    } catch {
      notify('Camera is unavailable');
    }
  }, [audioEnabled, videoEnabled, notify]);

  const leaveCall = useCallback(() => {
    if (socketRef.current && activeCallRef.current) {
      socketRef.current.emit('call:leave', { chatId: activeCallRef.current.chatId });
    }
    setActiveCall(null);
    cleanupMediaAndPeers();
  }, [cleanupMediaAndPeers]);

  return {
    activeCall,
    incomingCall,
    activeCallsByChat,
    localStream,
    remotePeers,
    audioEnabled,
    videoEnabled,
    callSeconds,
    startCall,
    acceptIncomingCall,
    rejectIncomingCall,
    joinOngoingCall,
    toggleAudio,
    toggleVideo,
    leaveCall,
  };
}
