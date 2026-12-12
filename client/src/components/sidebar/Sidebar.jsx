/**
 * @file Left-pane sidebar with current user profile trigger, chat search, and chat list.
 */
import React, { useState, useMemo } from 'react';
import { MessageSquarePlus, Users, LogOut, Search, AlertCircle, RotateCcw, Bot } from 'lucide-react';
import Avatar from '../common/Avatar';
import ChatListItem from './ChatListItem';

/** Renders the sidebar header actions, search input, error/retry fallback, and filtered chats. */
export default function Sidebar({
  currentUser,
  chats,
  chatsError,
  onRetryLoadChats,
  activeChatId,
  isAiChatOpen,
  typingByChat,
  onSelectChat,
  onOpenAiChat,
  onOpenNewChat,
  onOpenNewGroup,
  onOpenProfile,
  onLogout,
}) {
  const [search, setSearch] = useState('');

  const filteredChats = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return chats;
    return chats.filter((c) => {
      if (c.name.toLowerCase().includes(q)) return true;
      return Boolean(c.peer?.phone?.toLowerCase().includes(q));
    });
  }, [chats, search]);

  return (
    <aside className="sidebar">
      <header className="sidebar-header">
        <button className="profile-trigger" onClick={onOpenProfile} title="Edit profile">
          <Avatar name={currentUser.name} color={currentUser.avatarColor} isOnline={true} size={40} />
          <div className="profile-trigger-text">
            <span className="profile-name">{currentUser.name}</span>
            <span className="profile-phone">{currentUser.phone}</span>
          </div>
        </button>

        <div className="header-actions">
          <button
            className={`icon-btn ai-header-btn ${isAiChatOpen ? 'active' : ''}`}
            onClick={onOpenAiChat}
            title="Ask MiniAI Chatbot"
          >
            <Bot size={20} />
          </button>
          <button className="icon-btn" onClick={onOpenNewChat} title="New 1-on-1 Chat">
            <MessageSquarePlus size={20} />
          </button>
          <button className="icon-btn" onClick={onOpenNewGroup} title="New Group Chat">
            <Users size={20} />
          </button>
          <button className="icon-btn" onClick={onLogout} title="Logout">
            <LogOut size={20} />
          </button>
        </div>
      </header>

      <div className="sidebar-search">
        <div className="search-box">
          <Search size={16} className="search-icon" />
          <input
            type="text"
            placeholder="Search chats or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="chat-list">
        <div
          className={`chat-row ai-sidebar-entry ${isAiChatOpen ? 'active' : ''}`}
          onClick={onOpenAiChat}
        >
          <div className="ai-avatar-badge">
            <Bot size={22} color="#fff" />
          </div>
          <div className="chat-row-body">
            <div className="chat-row-top">
              <span className="chat-row-name">MiniAI Assistant</span>
              <span className="ai-engine-pill">AI / ML</span>
            </div>
            <div className="chat-row-bottom">
              <div className="chat-row-preview">
                <span className="preview-text">Ask any doubt — coding, math, or help</span>
              </div>
            </div>
          </div>
        </div>

        {chatsError && chats.length === 0 ? (
          <div className="inline-error-box">
            <AlertCircle size={22} color="#ef5350" />
            <p>{chatsError}</p>
            <button type="button" className="btn-secondary retry-inline-btn" onClick={onRetryLoadChats}>
              <RotateCcw size={14} /> Retry
            </button>
          </div>
        ) : filteredChats.length === 0 ? (
          <div className="empty-list">
            <p>{chats.length === 0 ? 'No chats yet.' : 'No matching chats.'}</p>
            {chats.length === 0 && (
              <button className="btn-secondary" onClick={onOpenNewChat}>
                Start a chat
              </button>
            )}
          </div>
        ) : (
          filteredChats.map((chat) => (
            <ChatListItem
              key={chat.id}
              chat={chat}
              isActive={chat.id === activeChatId}
              currentUserId={currentUser.id}
              typingUsers={typingByChat[chat.id]}
              onSelect={onSelectChat}
            />
          ))
        )}
      </div>
    </aside>
  );
}
