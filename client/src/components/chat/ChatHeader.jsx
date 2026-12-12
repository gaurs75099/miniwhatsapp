/**
 * @file Chat window header displaying contact/group info, live typing/online/last-seen subtitle, and call triggers.
 */
import React from 'react';
import { ArrowLeft, Info, Phone, Video } from 'lucide-react';
import Avatar from '../common/Avatar';
import { formatLastSeen } from '../../utils/format';

/** Renders the active chat header with Audio Call, Video Call, and Info drawer buttons. */
export default function ChatHeader({
  chat,
  currentUserId,
  otherTypingUsers,
  onStartCall,
  onOpenInfo,
  onBackMobile,
}) {
  let subtitle = '';
  let subtitleIsHighlight = false;

  if (otherTypingUsers.length > 0) {
    subtitleIsHighlight = true;
    subtitle =
      chat.type === 'direct'
        ? 'typing...'
        : otherTypingUsers.length === 1
        ? `${otherTypingUsers[0].name} is typing...`
        : `${otherTypingUsers.map((u) => u.name).join(', ')} are typing...`;
  } else if (chat.type === 'direct' && chat.peer) {
    if (chat.peer.isOnline) {
      subtitle = 'online';
      subtitleIsHighlight = true;
    } else {
      subtitle = formatLastSeen(chat.peer.lastSeen);
    }
  } else {
    const onlineCount = chat.members.filter((m) => m.id !== currentUserId && m.isOnline).length;
    const namesPreview = chat.members
      .map((m) => (m.id === currentUserId ? 'You' : m.name))
      .slice(0, 4)
      .join(', ');
    const extra = chat.members.length > 4 ? ` +${chat.members.length - 4}` : '';
    subtitle = `${namesPreview}${extra}${onlineCount > 0 ? ` · ${onlineCount} online` : ''}`;
  }

  const isDirectOnline = chat.type === 'direct' && chat.peer && chat.peer.isOnline;

  return (
    <header className="chat-header">
      <div className="chat-header-left" onClick={onOpenInfo} role="button" tabIndex={0}>
        <button
          type="button"
          className="icon-btn mobile-back-btn"
          onClick={(e) => {
            e.stopPropagation();
            onBackMobile();
          }}
          aria-label="Back to chats"
        >
          <ArrowLeft size={20} />
        </button>

        <Avatar
          name={chat.name}
          color={chat.avatarColor}
          isGroup={chat.type === 'group'}
          isOnline={isDirectOnline}
          size={40}
        />

        <div className="chat-header-info">
          <div className="chat-header-title">{chat.name}</div>
          <div className={`chat-header-subtitle ${subtitleIsHighlight ? 'highlight' : ''}`}>
            {subtitle}
          </div>
        </div>
      </div>

      <div className="header-actions">
        <button
          type="button"
          className="icon-btn"
          onClick={() => onStartCall(chat, 'audio')}
          title={chat.type === 'group' ? 'Group Audio Call' : 'Audio Call'}
        >
          <Phone size={19} />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={() => onStartCall(chat, 'video')}
          title={chat.type === 'group' ? 'Group Video Call' : 'Video Call'}
        >
          <Video size={20} />
        </button>
        <button type="button" className="icon-btn" onClick={onOpenInfo} title="Chat Info">
          <Info size={20} />
        </button>
      </div>
    </header>
  );
}
