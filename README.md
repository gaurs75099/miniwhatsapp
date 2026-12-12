# MiniWhatsApp

A full-stack **MiniWhatsApp** application built with **Node.js (Express + Socket.IO + MongoDB/Mongoose)** and **React (Vite)**.

## Features
- **Mobile + OTP Login**: 6-digit OTP authentication with 5-minute expiry, attempt limits, JWT session persistence, and new-user profile setup. (In development mode, the OTP is logged in the backend console and shown in a helper banner on the UI.)
- **1-on-1 & Group Chats**: Start direct chats with any registered mobile user or create group chats, add/remove members, leave groups, and view system activity messages (`created group`, `added`, `left`, `removed`, call logs).
- **Lazy Loading & Exact Timestamps**: Code-split React modals/call screens (`React.lazy`) plus cursor-based message pagination (`limit=30`, `beforeId`, `hasMore`) that preserves scroll position when loading older history.
- **5-Minute Edit, Copy & Forward**: 3-dot message action menu for **Message Info** (exact Delivered & Seen timestamps), **Edit (5 min)**, **Copy**, and **Forward** to multiple chats/groups.
- **Sent / Delivered / Seen Ticks**: Single grey tick (`sent`), double grey tick (`delivered`), and double blue tick (`seen`) with automatic pending delivery sweep on reconnect.
- **Online / Last Seen & Live Typing Indicators**: Real-time presence and `typing...` / `<Name> is typing...` indicators.
- **1-on-1 & Group Audio/Video Calls**: Mesh WebRTC calling with mic/camera toggles, audio-only fallback, incoming call card, and joinable ongoing group calls.
- **Resilient Error Handling**: Structured API error codes, SQLite/MongoDB error mapping, auto-retrying session recovery, inline Retry UI, and failed message Retry/Dismiss.

## Project Structure

### Backend (`server/src/`)
```text
server/src/
├── config/env.js             # Environment & MongoDB config
├── db/connection.js          # MongoDB connection (env URI, local 27017, or embedded persistent)
├── models/                   # Mongoose schemas (User, Otp, Chat, Message)
├── repositories/             # Data access & hydration (user, chat, message)
├── services/                 # Business logic (authService, chatService)
├── controllers/              # Thin Express controllers (auth, user, chat)
├── routes/                   # Route definitions (/api/auth, /api/users, /api/chats)
├── middleware/auth.js        # JWT sign/verify & requireAuth middleware
├── socket/                   # Real-time managers & handlers
│   ├── presenceManager.js
│   ├── typingManager.js
│   ├── callManager.js
│   ├── messageHandlers.js
│   ├── callHandlers.js
│   └── index.js
├── utils/                    # phone.js, errors.js (AppError, asyncHandler, errorHandler)
└── index.js                  # Express + Socket.IO app bootstrap
```

### Frontend (`client/src/`)
```text
client/src/
├── api/                      # apiRequest/ApiError client.js + socket.js
├── context/AuthContext.jsx   # JWT session, profile updates & auto-retry recovery
├── hooks/                    # useChatStore, useWebRTC, useConnectionStatus, useToast
├── utils/                    # format.js, mediaDevices.js, peerManager.js
├── components/
│   ├── common/               # Avatar, ErrorBoundary, ConnectionBanner, ServerErrorScreen
│   ├── auth/                 # AuthScreen (lazy-loaded)
│   ├── sidebar/              # Sidebar, ChatListItem
│   ├── chat/                 # ChatWindow, ChatHeader, MessageBubble, MessageActionMenu, MessageComposer, MessageStatus, ChatEmptyState
│   ├── calls/                # CallOverlay (lazy-loaded), IncomingCallBanner
│   └── modals/               # NewChatModal, NewGroupModal, GroupInfoDrawer, ProfileModal, MessageInfoModal, ForwardModal (lazy-loaded)
└── styles/                   # Domain CSS (base, auth, layout, chat, modals, calls, index)
```

## Quick Start

```bash
npm run install:all
npm run dev
```

- **Frontend:** `http://localhost:5173` (use `VITE_HTTPS=true` when testing camera/mic calls from another device on LAN)
- **Backend:** `http://localhost:5000`

### Multi-Account Local Testing
- Tab 1: `http://localhost:5173`
- Tab 2: `http://localhost:5173/?u=2`
- Tab 3: `http://localhost:5173/?u=3`

### Run E2E Tests
```bash
npm test
```
