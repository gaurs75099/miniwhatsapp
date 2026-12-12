/**
 * @file WebRTC RTCPeerConnection pool and ICE candidate buffering manager for 1-on-1 & group mesh calls.
 */
const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

/**
 * Manages RTCPeerConnections and buffered ICE candidates for 1-on-1 & mesh group calls.
 */
export function createPeerManager({ getSocket, getLocalStream, onUpsertPeer, onRemovePeer }) {
  const pcs = new Map(); // remoteSocketId -> RTCPeerConnection
  const pendingIce = new Map(); // remoteSocketId -> RTCIceCandidateInit[]

  /** Drains any ICE candidates that arrived before `setRemoteDescription` completed. */
  async function flushPendingIce(remoteSocketId, pc) {
    const queued = pendingIce.get(remoteSocketId) || [];
    pendingIce.delete(remoteSocketId);
    for (const cand of queued) {
      await pc.addIceCandidate(new RTCIceCandidate(cand));
    }
  }

  /** Creates (or returns) an RTCPeerConnection for `participant` and optionally sends an SDP offer. */
  async function ensurePeerConnection(chatId, participant, shouldCreateOffer) {
    const remoteSocketId = participant.socketId;
    if (pcs.has(remoteSocketId)) return pcs.get(remoteSocketId);

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    pcs.set(remoteSocketId, pc);

    onUpsertPeer({
      socketId: remoteSocketId,
      userId: participant.userId,
      name: participant.name,
      avatarColor: participant.avatarColor,
      audioEnabled: participant.audioEnabled !== false,
      videoEnabled: Boolean(participant.videoEnabled),
      stream: null,
      connectionState: 'connecting',
    });

    const localStream = getLocalStream();
    if (localStream) {
      localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));
    }

    pc.ontrack = (event) => {
      let stream = event.streams && event.streams[0];
      if (!stream) {
        stream = new MediaStream();
        stream.addTrack(event.track);
      }
      onUpsertPeer({ socketId: remoteSocketId, stream });
    };

    pc.onicecandidate = (event) => {
      const socket = getSocket();
      if (event.candidate && socket) {
        socket.emit('call:signal', {
          chatId,
          targetSocketId: remoteSocketId,
          data: { type: 'candidate', candidate: event.candidate },
        });
      }
    };

    pc.onconnectionstatechange = () => {
      onUpsertPeer({ socketId: remoteSocketId, connectionState: pc.connectionState });
    };

    if (shouldCreateOffer) {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      const socket = getSocket();
      if (socket) {
        socket.emit('call:signal', {
          chatId,
          targetSocketId: remoteSocketId,
          data: { type: 'offer', sdp: pc.localDescription },
        });
      }
    }

    return pc;
  }

  /** Processes incoming SDP offers/answers and buffers or applies ICE candidates. */
  async function handleSignal({ chatId, fromUserId, fromSocketId, fromName, fromAvatarColor, data, defaultVideo }) {
    const socket = getSocket();
    let pc = pcs.get(fromSocketId);
    if (!pc) {
      pc = await ensurePeerConnection(
        chatId,
        {
          socketId: fromSocketId,
          userId: fromUserId,
          name: fromName,
          avatarColor: fromAvatarColor,
          audioEnabled: true,
          videoEnabled: defaultVideo,
        },
        false
      );
    }

    if (data.type === 'offer' && data.sdp) {
      await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
      await flushPendingIce(fromSocketId, pc);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      if (socket) {
        socket.emit('call:signal', {
          chatId,
          targetSocketId: fromSocketId,
          data: { type: 'answer', sdp: pc.localDescription },
        });
      }
    } else if (data.type === 'answer' && data.sdp) {
      await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
      await flushPendingIce(fromSocketId, pc);
    } else if (data.type === 'candidate' && data.candidate) {
      if (pc.remoteDescription && pc.remoteDescription.type) {
        await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
      } else {
        const list = pendingIce.get(fromSocketId) || [];
        list.push(data.candidate);
        pendingIce.set(fromSocketId, list);
      }
    }
  }

  /** Adds a newly enabled local track (e.g. camera mid-call) and renegotiates with all active peers. */
  async function addTrackAndRenegotiate(chatId, track, stream) {
    const socket = getSocket();
    for (const [remoteSocketId, pc] of pcs.entries()) {
      pc.addTrack(track, stream);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      if (socket) {
        socket.emit('call:signal', {
          chatId,
          targetSocketId: remoteSocketId,
          data: { type: 'offer', sdp: pc.localDescription },
        });
      }
    }
  }

  function removePeer(remoteSocketId) {
    const pc = pcs.get(remoteSocketId);
    if (pc) {
      try {
        pc.close();
      } catch {
        // Ignore close errors
      }
      pcs.delete(remoteSocketId);
    }
    pendingIce.delete(remoteSocketId);
    onRemovePeer(remoteSocketId);
  }

  function closeAll() {
    for (const pc of pcs.values()) {
      try {
        pc.ontrack = null;
        pc.onicecandidate = null;
        pc.onconnectionstatechange = null;
        pc.close();
      } catch {
        // Ignore close errors
      }
    }
    pcs.clear();
    pendingIce.clear();
  }

  return {
    ensurePeerConnection,
    handleSignal,
    addTrackAndRenegotiate,
    removePeer,
    closeAll,
  };
}
