/**
 * @file Top-level application orchestrator connecting Auth, ChatStore, WebRTC, and lazy-loaded UI modals.
 */
import React, { useState, useCallback, Suspense, lazy } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import ErrorBoundary from './components/common/ErrorBoundary';
import ConnectionBanner from './components/common/ConnectionBanner';
import ServerErrorScreen from './components/common/ServerErrorScreen';
import Sidebar from './components/sidebar/Sidebar';
import ChatWindow from './components/chat/ChatWindow';
import IncomingCallBanner from './components/calls/IncomingCallBanner';
import { useToast } from './hooks/useToast';
import { useConnectionStatus } from './hooks/useConnectionStatus';
import { useChatStore } from './hooks/useChatStore';
import { useWebRTC } from './hooks/useWebRTC';
import { useAiChat } from './hooks/useAiChat';
import { copyTextToClipboard } from './utils/format';

// Lazy-load secondary screens, modals, and the full-screen call UI to keep initial bundle light
const AuthScreen = lazy(() => import('./components/auth/AuthScreen'));
const NewChatModal = lazy(() => import('./components/modals/NewChatModal'));
const NewGroupModal = lazy(() => import('./components/modals/NewGroupModal'));
const GroupInfoDrawer = lazy(() => import('./components/modals/GroupInfoDrawer'));
const ProfileModal = lazy(() => import('./components/modals/ProfileModal'));
const MessageInfoModal = lazy(() => import('./components/modals/MessageInfoModal'));
const ForwardModal = lazy(() => import('./components/modals/ForwardModal'));
const CallOverlay = lazy(() => import('./components/calls/CallOverlay'));
const AiChatWindow = lazy(() => import('./components/ai/AiChatWindow'));

/** Main authenticated workspace coordinating sidebar, active chat, calls, and modals. */
function ChatApp() {
  const { user, token, loading, serverError, retrySession, logout, updateUser } = useAuth();
  const { toast, showToast } = useToast();

  const chatStore = useChatStore({ user, token, onToast: showToast });
  const connectionStatus = useConnectionStatus(chatStore.socket);
  const webrtc = useWebRTC({ socket: chatStore.socket, currentUser: user, onToast: showToast });
  const aiChat = useAiChat({ user, onToast: showToast });

  const [showAiChat, setShowAiChat] = useState(false);
  const [showNewChat, setShowNewChat] = useState(false);
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [showInfoDrawer, setShowInfoDrawer] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [infoMessageRef, setInfoMessageRef] = useState(null);
  const [forwardMessage, setForwardMessage] = useState(null);

  const handleSelectChat = useCallback(
    (chatId) => {
      setShowAiChat(false);
      setShowInfoDrawer(false);
      chatStore.selectChat(chatId);
    },
    [chatStore.selectChat]
  );

  const handleOpenAiChat = useCallback(() => {
    setShowInfoDrawer(false);
    chatStore.setActiveChatId(null);
    setShowAiChat(true);
  }, [chatStore.setActiveChatId]);

  const handleCopyMessage = useCallback(
    async (msg) => {
      const ok = await copyTextToClipboard(msg.content);
      showToast(ok ? 'Message copied' : 'Unable to copy message');
    },
    [showToast]
  );

  const handleConfirmForward = useCallback(
    (targetChatIds, msg) => {
      targetChatIds.forEach((cid) => chatStore.sendMessage(cid, msg.content, { isForwarded: true }));
      setForwardMessage(null);
      if (targetChatIds.length === 1) handleSelectChat(targetChatIds[0]);
      showToast(
        targetChatIds.length === 1 ? 'Message forwarded' : `Forwarded to ${targetChatIds.length} chats`
      );
    },
    [chatStore.sendMessage, handleSelectChat, showToast]
  );

  if (loading) {
    return (
      <div className="splash-screen">
        <div className="spinner" />
        <p>Loading MiniWhatsApp...</p>
      </div>
    );
  }

  if (serverError && !user) {
    return <ServerErrorScreen message={serverError} onRetry={retrySession} onLogout={logout} />;
  }

  if (!user) {
    return (
      <Suspense fallback={<div className="splash-screen"><div className="spinner" /></div>}>
        <AuthScreen />
      </Suspense>
    );
  }

  const activeChat = chatStore.chats.find((c) => c.id === chatStore.activeChatId) || null;
  const activeMessages = activeChat ? chatStore.messagesByChat[activeChat.id] || [] : [];
  const activePagination = activeChat ? chatStore.paginationByChat[activeChat.id] || {} : {};
  // Read the live message from state so MessageInfoModal updates in real time when recipients read it
  const liveInfoMessage = infoMessageRef
    ? (chatStore.messagesByChat[infoMessageRef.chatId] || []).find(
        (m) => m.id === infoMessageRef.messageId
      ) || infoMessageRef.fallback
    : null;
  const ongoingCall = activeChat ? webrtc.activeCallsByChat[activeChat.id] || null : null;
  const isInThisCall = Boolean(webrtc.activeCall && activeChat && webrtc.activeCall.chatId === activeChat.id);

  return (
    <div className="app-root">
      <ConnectionBanner status={connectionStatus} onRetry={chatStore.reconnectSocket} />

      <div className={`app-shell ${activeChat || showAiChat ? 'has-active-chat' : ''}`}>
        <Sidebar
          currentUser={user}
          chats={chatStore.chats}
          chatsError={chatStore.chatsError}
          onRetryLoadChats={chatStore.loadChats}
          activeChatId={chatStore.activeChatId}
          isAiChatOpen={showAiChat}
          typingByChat={chatStore.typingByChat}
          onSelectChat={handleSelectChat}
          onOpenAiChat={handleOpenAiChat}
          onOpenNewChat={() => setShowNewChat(true)}
          onOpenNewGroup={() => setShowNewGroup(true)}
          onOpenProfile={() => setShowProfileModal(true)}
          onLogout={logout}
        />

        {showAiChat ? (
          <Suspense fallback={<main className="chat-empty"><div className="spinner" /></main>}>
            <AiChatWindow
              messages={aiChat.messages}
              provider={aiChat.provider}
              resume={aiChat.resume}
              uploadingResume={aiChat.uploadingResume}
              loading={aiChat.loading}
              sending={aiChat.sending}
              error={aiChat.error}
              onLoadHistory={aiChat.loadHistory}
              onUploadResume={aiChat.uploadResume}
              onRemoveResume={aiChat.removeResume}
              onSendPrompt={aiChat.sendPrompt}
              onStopGenerating={aiChat.stopGenerating}
              onClearHistory={aiChat.clearHistory}
              onBackMobile={() => setShowAiChat(false)}
              onToast={showToast}
            />
          </Suspense>
        ) : (
          <ChatWindow
          chat={activeChat}
          messages={activeMessages}
          loadingMessages={chatStore.loadingMessagesFor === chatStore.activeChatId && activeMessages.length === 0}
          messagesError={activeChat ? chatStore.messagesErrorByChat[activeChat.id] || '' : ''}
          onRetryLoadMessages={chatStore.loadMessages}
          hasMoreMessages={Boolean(activePagination.hasMore)}
          loadingOlderMessages={Boolean(activePagination.loadingOlder)}
          onLoadOlderMessages={chatStore.loadOlderMessages}
          currentUser={user}
          typingUsers={activeChat ? chatStore.typingByChat[activeChat.id] || [] : []}
          onSendMessage={chatStore.sendMessage}
          onRetryFailedMessage={chatStore.retryFailedMessage}
          onDismissFailedMessage={chatStore.dismissFailedMessage}
          onEditMessage={chatStore.editMessage}
          onEmitTypingStart={chatStore.emitTypingStart}
          onEmitTypingStop={chatStore.emitTypingStop}
          onMarkSeen={chatStore.markSeen}
          onOpenInfo={() => setShowInfoDrawer((prev) => !prev)}
          onBackMobile={() => {
            chatStore.setActiveChatId(null);
            setShowInfoDrawer(false);
          }}
          onOpenMessageInfo={(msg) =>
            setInfoMessageRef({ chatId: msg.chatId, messageId: msg.id, fallback: msg })
          }
          onCopyMessage={handleCopyMessage}
          onOpenForward={(msg) => setForwardMessage(msg)}
          onStartCall={webrtc.startCall}
          ongoingCall={ongoingCall}
          isInThisCall={isInThisCall}
          onJoinOngoingCall={webrtc.joinOngoingCall}
        />
        )}

        <Suspense fallback={null}>
          {showInfoDrawer && activeChat && (
            <GroupInfoDrawer
              chat={activeChat}
              currentUser={user}
              onClose={() => setShowInfoDrawer(false)}
              onChatUpdated={chatStore.upsertChat}
              onLeftGroup={(removedId) => {
                chatStore.removeChat(removedId);
                setShowInfoDrawer(false);
              }}
            />
          )}
          {showNewChat && (
            <NewChatModal
              onClose={() => setShowNewChat(false)}
              onChatStarted={(chat) => {
                chatStore.upsertChat(chat);
                setShowNewChat(false);
                handleSelectChat(chat.id);
              }}
            />
          )}
          {showNewGroup && (
            <NewGroupModal
              onClose={() => setShowNewGroup(false)}
              onGroupCreated={(chat) => {
                chatStore.upsertChat(chat);
                setShowNewGroup(false);
                handleSelectChat(chat.id);
              }}
            />
          )}
          {showProfileModal && (
            <ProfileModal user={user} onClose={() => setShowProfileModal(false)} onUpdated={updateUser} />
          )}
          {liveInfoMessage && (
            <MessageInfoModal
              message={liveInfoMessage}
              currentUserId={user.id}
              onClose={() => setInfoMessageRef(null)}
            />
          )}
          {forwardMessage && (
            <ForwardModal
              message={forwardMessage}
              chats={chatStore.chats}
              onClose={() => setForwardMessage(null)}
              onConfirmForward={handleConfirmForward}
            />
          )}
          {webrtc.activeCall && (
            <CallOverlay
              activeCall={webrtc.activeCall}
              currentUser={user}
              localStream={webrtc.localStream}
              remotePeers={webrtc.remotePeers}
              audioEnabled={webrtc.audioEnabled}
              videoEnabled={webrtc.videoEnabled}
              callSeconds={webrtc.callSeconds}
              onToggleAudio={webrtc.toggleAudio}
              onToggleVideo={webrtc.toggleVideo}
              onLeaveCall={webrtc.leaveCall}
            />
          )}
        </Suspense>

        <IncomingCallBanner
          incomingCall={webrtc.incomingCall}
          onAccept={webrtc.acceptIncomingCall}
          onReject={webrtc.rejectIncomingCall}
        />
        {toast && <div className="toast-banner">{toast}</div>}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <ChatApp />
      </AuthProvider>
    </ErrorBoundary>
  );
}
