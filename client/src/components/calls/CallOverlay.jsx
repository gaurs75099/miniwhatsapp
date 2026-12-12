/**
 * @file Full-screen WebRTC audio/video call overlay for 1-on-1 and group calls.
 */
import React, { useEffect, useRef } from 'react';
import { Mic, MicOff, Video, VideoOff, PhoneOff, Users } from 'lucide-react';
import Avatar from '../common/Avatar';

/** Formats call elapsed seconds into `MM:SS`. */
function formatTimer(totalSec) {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/** Renders a remote participant's video/audio stream with avatar fallback and mute badge. */
function RemoteMediaTile({ peer }) {
  const videoRef = useRef(null);
  const audioRef = useRef(null);
  const hasVideo = Boolean(peer.stream && peer.videoEnabled && peer.stream.getVideoTracks().length > 0);

  useEffect(() => {
    if (videoRef.current && peer.stream && hasVideo) videoRef.current.srcObject = peer.stream;
  }, [peer.stream, hasVideo]);

  useEffect(() => {
    if (audioRef.current && peer.stream) audioRef.current.srcObject = peer.stream;
  }, [peer.stream]);

  return (
    <div className="call-tile">
      {peer.stream && <audio ref={audioRef} autoPlay playsInline />}
      {hasVideo ? (
        <video ref={videoRef} autoPlay playsInline className="call-video" />
      ) : (
        <div className="call-avatar-stage">
          <Avatar name={peer.name} color={peer.avatarColor} size={86} />
        </div>
      )}

      <div className="call-tile-footer">
        <span className="call-tile-name">{peer.name}</span>
        <div className="call-tile-badges">
          {!peer.audioEnabled && (
            <span className="call-muted-pill" title="Muted">
              <MicOff size={13} />
            </span>
          )}
          {peer.connectionState && peer.connectionState !== 'connected' && (
            <span className="call-state-pill">{peer.connectionState}...</span>
          )}
        </div>
      </div>
    </div>
  );
}

/** Renders the full-screen call grid, muted local PiP preview, and mic/cam/end controls. */
export default function CallOverlay({
  activeCall,
  currentUser,
  localStream,
  remotePeers,
  audioEnabled,
  videoEnabled,
  callSeconds,
  onToggleAudio,
  onToggleVideo,
  onLeaveCall,
}) {
  const localVideoRef = useRef(null);
  const hasLocalVideo = Boolean(localStream && videoEnabled && localStream.getVideoTracks().length > 0);

  useEffect(() => {
    if (localVideoRef.current && localStream && hasLocalVideo) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream, hasLocalVideo]);

  if (!activeCall) return null;

  const participantCount = Math.max(1, remotePeers.length + 1);
  const statusLabel =
    remotePeers.length === 0
      ? 'Calling...'
      : activeCall.connectedAt || callSeconds > 0
      ? formatTimer(callSeconds)
      : 'Connecting...';

  return (
    <div className="call-overlay">
      <header className="call-header">
        <div>
          <div className="call-title">{activeCall.chatName}</div>
          <div className="call-subtitle">
            <span>{activeCall.mediaType === 'video' ? 'Video Call' : 'Audio Call'}</span>
            <span>·</span>
            <span>{statusLabel}</span>
            {activeCall.chatType === 'group' && (
              <>
                <span>·</span>
                <span className="call-count-chip">
                  <Users size={13} /> {participantCount}
                </span>
              </>
            )}
          </div>
        </div>
      </header>

      <div className={`call-grid count-${Math.min(Math.max(remotePeers.length, 1), 4)}`}>
        {remotePeers.length === 0 ? (
          <div className="call-tile waiting-tile">
            <Avatar name={activeCall.chatName} color="#00a884" isGroup={activeCall.chatType === 'group'} size={96} />
            <p className="call-waiting-text">Waiting for others to join...</p>
          </div>
        ) : (
          remotePeers.map((peer) => <RemoteMediaTile key={peer.socketId} peer={peer} />)
        )}

        <div className="call-local-pip">
          {hasLocalVideo ? (
            <video ref={localVideoRef} autoPlay playsInline muted className="call-video mirror" />
          ) : (
            <div className="call-local-avatar">
              <Avatar name={currentUser.name} color={currentUser.avatarColor} size={48} />
            </div>
          )}
          <span className="call-local-label">You {!audioEnabled ? '(Muted)' : ''}</span>
        </div>
      </div>

      <footer className="call-controls">
        <button
          type="button"
          className={`call-ctrl-btn ${!audioEnabled ? 'off' : ''}`}
          onClick={onToggleAudio}
          title={audioEnabled ? 'Mute mic' : 'Unmute mic'}
        >
          {audioEnabled ? <Mic size={22} /> : <MicOff size={22} />}
        </button>

        <button
          type="button"
          className={`call-ctrl-btn ${!videoEnabled ? 'off' : ''}`}
          onClick={onToggleVideo}
          title={videoEnabled ? 'Turn camera off' : 'Turn camera on'}
        >
          {videoEnabled ? <Video size={22} /> : <VideoOff size={22} />}
        </button>

        <button type="button" className="call-ctrl-btn end" onClick={onLeaveCall} title="End call">
          <PhoneOff size={22} />
        </button>
      </footer>
    </div>
  );
}
