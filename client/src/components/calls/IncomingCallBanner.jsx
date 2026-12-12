/**
 * @file Floating incoming audio/video call notification card with Accept and Decline buttons.
 */
import React from 'react';
import { Phone, Video, PhoneOff } from 'lucide-react';
import Avatar from '../common/Avatar';

/** Displays caller avatar, chat/group name, call type, and Accept/Decline actions. */
export default function IncomingCallBanner({ incomingCall, onAccept, onReject }) {
  if (!incomingCall || !incomingCall.call) return null;
  const { call, caller } = incomingCall;
  const isVideo = call.mediaType === 'video';

  return (
    <div className="incoming-call-backdrop">
      <div className="incoming-call-card">
        <div className="incoming-pulse">
          <Avatar
            name={(caller && caller.name) || call.chatName}
            color={(caller && caller.avatarColor) || '#00a884'}
            size={64}
          />
        </div>

        <div className="incoming-call-info">
          <div className="incoming-call-type">
            Incoming {call.chatType === 'group' ? 'Group ' : ''}
            {isVideo ? 'Video' : 'Audio'} Call
          </div>
          <div className="incoming-call-name">
            {call.chatType === 'group' ? call.chatName : caller?.name || call.chatName}
          </div>
          {call.chatType === 'group' && caller && (
            <div className="incoming-call-caller">Started by {caller.name}</div>
          )}
        </div>

        <div className="incoming-call-actions">
          <button type="button" className="incoming-btn decline" onClick={onReject} title="Decline">
            <PhoneOff size={22} />
            <span>Decline</span>
          </button>
          <button type="button" className="incoming-btn accept" onClick={onAccept} title="Accept">
            {isVideo ? <Video size={22} /> : <Phone size={22} />}
            <span>Accept</span>
          </button>
        </div>
      </div>
    </div>
  );
}
