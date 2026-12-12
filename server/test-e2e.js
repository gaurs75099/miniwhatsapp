const assert = require('assert');
const { io: Client } = require('socket.io-client');
const { createApp } = require('./src/index');
const Message = require('./src/models/Message');

function waitForEvent(socket, event, predicate = () => true, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timed out waiting for socket event "${event}"`));
    }, timeoutMs);

    function handler(payload) {
      if (predicate(payload)) {
        clearTimeout(timer);
        socket.off(event, handler);
        resolve(payload);
      }
    }

    socket.on(event, handler);
  });
}

function connectSocket(baseUrl, token) {
  return new Promise((resolve, reject) => {
    const socket = Client(baseUrl, {
      auth: { token },
      transports: ['websocket'],
      reconnection: false,
    });
    const timer = setTimeout(() => {
      socket.close();
      reject(new Error('Socket connection timed out'));
    }, 4000);

    socket.once('connect', () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.once('connect_error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

async function api(baseUrl, path, options = {}) {
  const res = await fetch(`${baseUrl}/api${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      ...(options.headers || {}),
    },
  });
  const data = await res.json();
  return { status: res.status, data };
}

async function registerOrLogin(baseUrl, phone, name) {
  const reqRes = await api(baseUrl, '/auth/request-otp', {
    method: 'POST',
    body: JSON.stringify({ phone }),
  });
  assert.strictEqual(reqRes.status, 200, 'request-otp should succeed');
  assert.ok(reqRes.data.devOtp, 'devOtp should be returned in dev mode');

  const verRes = await api(baseUrl, '/auth/verify-otp', {
    method: 'POST',
    body: JSON.stringify({
      phone: reqRes.data.phone,
      otp: reqRes.data.devOtp,
      name,
    }),
  });
  assert.strictEqual(verRes.status, 200, `verify-otp should succeed for ${phone}`);
  assert.ok(verRes.data.token, 'JWT token must be issued');
  return verRes.data;
}

async function runTests() {
  const { server, io, closeDb } = await createApp({ inMemory: true, clientOrigin: '*' });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  console.log(`Test server started at ${baseUrl}`);

  const socketsToClose = [];

  try {
    // 1. Mobile + OTP Validation & Auth
    const badPhone = await api(baseUrl, '/auth/request-otp', {
      method: 'POST',
      body: JSON.stringify({ phone: '123' }),
    });
    assert.strictEqual(badPhone.status, 400);
    assert.strictEqual(badPhone.data.code, 'INVALID_PHONE');

    const otpReqA = await api(baseUrl, '/auth/request-otp', {
      method: 'POST',
      body: JSON.stringify({ phone: '9876543210' }),
    });
    assert.strictEqual(otpReqA.status, 200);
    assert.strictEqual(otpReqA.data.phone, '+919876543210');
    assert.strictEqual(otpReqA.data.isExistingUser, false);

    const wrongOtp = await api(baseUrl, '/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ phone: '+919876543210', otp: '000000', name: 'Rahul' }),
    });
    assert.strictEqual(wrongOtp.status, 400, 'Invalid OTP should return 400');
    assert.strictEqual(wrongOtp.data.code, 'OTP_MISMATCH');

    const missingName = await api(baseUrl, '/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ phone: '+919876543210', otp: otpReqA.data.devOtp }),
    });
    assert.strictEqual(missingName.status, 400);
    assert.strictEqual(missingName.data.needsName, true);
    assert.strictEqual(missingName.data.code, 'NAME_REQUIRED');

    const loginA = await api(baseUrl, '/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ phone: '+919876543210', otp: otpReqA.data.devOtp, name: 'Rahul' }),
    });
    assert.strictEqual(loginA.status, 200);
    const userA = loginA.data.user;
    const tokenA = loginA.data.token;

    // Re-login as existing user without needing name
    const otpReA = await api(baseUrl, '/auth/request-otp', {
      method: 'POST',
      body: JSON.stringify({ phone: '9876543210' }),
    });
    assert.strictEqual(otpReA.data.isExistingUser, true);
    const reLoginA = await api(baseUrl, '/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ phone: otpReA.data.phone, otp: otpReA.data.devOtp }),
    });
    assert.strictEqual(reLoginA.status, 200);

    const { token: tokenB, user: userB } = await registerOrLogin(baseUrl, '9876543211', 'Priya');
    const { token: tokenC, user: userC } = await registerOrLogin(baseUrl, '9876543212', 'Amit');
    console.log('✓ Mobile + OTP auth & JWT verification passed');

    // 2. Presence: Online & Offline + Last Seen
    const socketA = await connectSocket(baseUrl, tokenA);
    socketsToClose.push(socketA);

    const onlinePromiseB = waitForEvent(
      socketA,
      'presence:update',
      (p) => p.userId === userB.id && p.isOnline === true
    );
    let socketB = await connectSocket(baseUrl, tokenB);
    socketsToClose.push(socketB);
    await onlinePromiseB;

    const offlinePromiseB = waitForEvent(
      socketA,
      'presence:update',
      (p) => p.userId === userB.id && p.isOnline === false && typeof p.lastSeen === 'number'
    );
    socketB.disconnect();
    const offlineEvent = await offlinePromiseB;
    assert.ok(offlineEvent.lastSeen > 0, 'lastSeen timestamp should be recorded on disconnect');
    console.log('✓ Online / Offline presence & last_seen passed');

    // 3. 1-on-1 Chat: Deduplication, Offline Send -> Delivered on Reconnect -> Seen
    const directRes1 = await api(baseUrl, '/chats/direct', {
      method: 'POST',
      token: tokenA,
      body: JSON.stringify({ targetUserId: userB.id }),
    });
    assert.strictEqual(directRes1.status, 201);
    const directChatId = directRes1.data.chat.id;

    const directRes2 = await api(baseUrl, '/chats/direct', {
      method: 'POST',
      token: tokenA,
      body: JSON.stringify({ targetUserId: userB.id }),
    });
    assert.strictEqual(directRes2.status, 200);
    assert.strictEqual(directRes2.data.chat.id, directChatId, 'Direct chat should deduplicate');

    const sentMsg1 = await new Promise((resolve) => {
      socketA.emit(
        'message:send',
        { chatId: directChatId, content: 'Hey Priya, are you there?', clientTempId: 't1' },
        (ack) => resolve(ack)
      );
    });
    assert.strictEqual(sentMsg1.ok, true);
    assert.strictEqual(sentMsg1.message.status, 'sent', 'Offline recipient -> status must be sent (1 tick)');
    assert.ok(sentMsg1.message.createdAt > 0, 'Message must have sent timestamp');

    // Reconnect Priya -> pending delivery sweep should upgrade message to delivered
    const deliveredUpdatePromise = waitForEvent(
      socketA,
      'message:status_update',
      (u) =>
        u.chatId === directChatId &&
        u.updates.some((x) => x.messageId === sentMsg1.message.id && x.status === 'delivered')
    );
    socketB = await connectSocket(baseUrl, tokenB);
    socketsToClose.push(socketB);
    await deliveredUpdatePromise;

    // Fetch 1-on-1 chat history
    const historyB = await api(baseUrl, `/chats/${directChatId}/messages`, { token: tokenB });
    assert.strictEqual(historyB.status, 200);
    assert.strictEqual(historyB.data.messages.length, 1);
    assert.strictEqual(historyB.data.messages[0].content, 'Hey Priya, are you there?');
    assert.strictEqual(historyB.data.messages[0].status, 'delivered');

    // Priya marks chat as seen -> Rahul receives seen (blue tick) update
    const seenUpdatePromise = waitForEvent(
      socketA,
      'message:status_update',
      (u) =>
        u.chatId === directChatId &&
        u.updates.some((x) => x.messageId === sentMsg1.message.id && x.status === 'seen')
    );
    socketB.emit('chat:seen', { chatId: directChatId });
    await seenUpdatePromise;
    console.log('✓ 1-on-1 chat history, sent -> delivered -> seen ticks passed');

    // 4. Typing Indicators
    const typingStartPromise = waitForEvent(
      socketA,
      'typing:update',
      (t) => t.chatId === directChatId && t.typingUsers.some((u) => u.id === userB.id)
    );
    socketB.emit('typing:start', { chatId: directChatId });
    await typingStartPromise;

    const typingStopPromise = waitForEvent(
      socketA,
      'typing:update',
      (t) => t.chatId === directChatId && t.typingUsers.length === 0
    );
    socketB.emit('typing:stop', { chatId: directChatId });
    await typingStopPromise;
    console.log('✓ Real-time typing start & stop indicators passed');

    // 5. Group Chat: Creation, Partial vs Full Delivery & Seen, Group History
    const groupCreatedForB = waitForEvent(
      socketB,
      'chat:created',
      (payload) => payload.chat && payload.chat.type === 'group' && payload.chat.name === 'College Friends'
    );
    const groupRes = await api(baseUrl, '/chats/group', {
      method: 'POST',
      token: tokenA,
      body: JSON.stringify({
        name: 'College Friends',
        description: 'Weekend plans',
        memberIds: [userB.id, userC.id],
      }),
    });
    assert.strictEqual(groupRes.status, 201);
    const groupChatId = groupRes.data.chat.id;
    assert.strictEqual(groupRes.data.chat.members.length, 3);
    await groupCreatedForB;

    // Rahul sends group message while Priya is online & Amit is offline
    const groupSendAck = await new Promise((resolve) => {
      socketA.emit(
        'message:send',
        { chatId: groupChatId, content: 'Welcome to the group!' },
        (ack) => resolve(ack)
      );
    });
    assert.strictEqual(groupSendAck.ok, true);
    assert.strictEqual(groupSendAck.message.status, 'sent', 'Group status stays sent while Amit is offline');
    const priyaReceipt = groupSendAck.message.receipts.find((r) => r.userId === userB.id);
    const amitReceipt = groupSendAck.message.receipts.find((r) => r.userId === userC.id);
    assert.ok(priyaReceipt && priyaReceipt.deliveredAt, 'Online member Priya should have deliveredAt');
    assert.strictEqual(amitReceipt.deliveredAt, null, 'Offline member Amit should have null deliveredAt');

    // Priya sees the message while Amit is still offline -> aggregate stays 'sent'
    socketB.emit('chat:seen', { chatId: groupChatId });
    await new Promise((r) => setTimeout(r, 150));

    // Amit connects -> delivered to everyone -> aggregate becomes 'delivered'
    const groupDeliveredPromise = waitForEvent(
      socketA,
      'message:status_update',
      (u) =>
        u.chatId === groupChatId &&
        u.updates.some((x) => x.messageId === groupSendAck.message.id && x.status === 'delivered')
    );
    const socketC = await connectSocket(baseUrl, tokenC);
    socketsToClose.push(socketC);
    await groupDeliveredPromise;

    // Amit sees the message -> seen by everyone -> aggregate becomes 'seen'
    const groupSeenPromise = waitForEvent(
      socketA,
      'message:status_update',
      (u) =>
        u.chatId === groupChatId &&
        u.updates.some((x) => x.messageId === groupSendAck.message.id && x.status === 'seen')
    );
    socketC.emit('chat:seen', { chatId: groupChatId });
    await groupSeenPromise;

    // Check group history persistence (2 system activity msgs + 1 text msg)
    const groupHist = await api(baseUrl, `/chats/${groupChatId}/messages`, { token: tokenC });
    assert.strictEqual(groupHist.status, 200);
    assert.strictEqual(groupHist.data.messages.length, 3);
    assert.strictEqual(groupHist.data.messages[0].type, 'system');
    assert.ok(groupHist.data.messages[0].content.includes('created group'));
    assert.strictEqual(groupHist.data.messages[1].type, 'system');
    assert.ok(groupHist.data.messages[1].content.includes('added'));
    const textMsg = groupHist.data.messages[2];
    assert.strictEqual(textMsg.type, 'text');
    assert.strictEqual(textMsg.status, 'seen');
    assert.strictEqual(textMsg.senderName, 'Rahul');
    assert.ok(textMsg.receipts.every((r) => typeof r.seenAt === 'number' && r.seenAt > 0));
    console.log('✓ Group chat creation, activity messages, history & multi-member delivery/seen ticks passed');

    // 6. Group leave & re-add activity messages + Forwarded message
    const leftMsgPromise = waitForEvent(
      socketA,
      'message:new',
      (p) => p.message && p.message.chatId === groupChatId && p.message.type === 'system' && p.message.content.includes('left the group')
    );
    const leaveRes = await api(baseUrl, `/chats/${groupChatId}/members/${userC.id}`, {
      method: 'DELETE',
      token: tokenC,
    });
    assert.strictEqual(leaveRes.status, 200);
    await leftMsgPromise;

    const addMsgPromise = waitForEvent(
      socketA,
      'message:new',
      (p) => p.message && p.message.chatId === groupChatId && p.message.type === 'system' && p.message.content.includes('added Amit to the group')
    );
    const addRes = await api(baseUrl, `/chats/${groupChatId}/members`, {
      method: 'POST',
      token: tokenA,
      body: JSON.stringify({ userIds: [userC.id] }),
    });
    assert.strictEqual(addRes.status, 200);
    await addMsgPromise;

    // Forward message into direct chat
    const fwdAck = await new Promise((resolve) => {
      socketA.emit(
        'message:send',
        { chatId: directChatId, content: 'Welcome to the group!', isForwarded: true },
        (ack) => resolve(ack)
      );
    });
    assert.strictEqual(fwdAck.ok, true);
    assert.strictEqual(fwdAck.message.isForwarded, true);
    const fwdSeenPromise = waitForEvent(
      socketA,
      'message:status_update',
      (u) =>
        u.chatId === directChatId &&
        u.updates.some(
          (x) =>
            x.messageId === fwdAck.message.id &&
            x.status === 'seen' &&
            x.receipts.some((r) => r.userId === userB.id && typeof r.seenAt === 'number')
        )
    );
    socketB.emit('chat:seen', { chatId: directChatId });
    await fwdSeenPromise;
    console.log('✓ Group leave/add activity messages & forwarded message with seenAt passed');

    // 7. Centralized Error Handling (404 & Invalid JSON 400)
    const notFoundRes = await api(baseUrl, '/does-not-exist');
    assert.strictEqual(notFoundRes.status, 404);
    assert.strictEqual(notFoundRes.data.code, 'NOT_FOUND');

    const badJsonRaw = await fetch(`${baseUrl}/api/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid-json',
    });
    assert.strictEqual(badJsonRaw.status, 400);
    const badJsonData = await badJsonRaw.json();
    assert.strictEqual(badJsonData.code, 'INVALID_JSON');
    console.log('✓ Centralized error handling (404 & malformed JSON 400) passed');

    // 8. Lazy-Loading Cursor Pagination
    await new Promise((resolve) => {
      socketA.emit('message:send', { chatId: directChatId, content: 'Page check msg 3' }, resolve);
    });
    const page1 = await api(baseUrl, `/chats/${directChatId}/messages?limit=2`, { token: tokenA });
    assert.strictEqual(page1.status, 200);
    assert.strictEqual(page1.data.messages.length, 2);
    assert.strictEqual(page1.data.hasMore, true);

    const oldestPage1Id = page1.data.messages[0].id;
    const page2 = await api(baseUrl, `/chats/${directChatId}/messages?limit=2&beforeId=${oldestPage1Id}`, {
      token: tokenA,
    });
    assert.strictEqual(page2.status, 200);
    assert.strictEqual(page2.data.messages.length, 1);
    assert.strictEqual(page2.data.hasMore, false);
    assert.ok(String(page2.data.messages[0].id) < String(oldestPage1Id));
    console.log('✓ Lazy-loading cursor pagination (limit + beforeId + hasMore) passed');

    // 9. 5-Minute Message Edit Window
    const editBroadcastPromise = waitForEvent(
      socketB,
      'message:edited',
      (p) => p.chatId === directChatId && p.message.id === fwdAck.message.id
    );
    const editOkAck = await new Promise((resolve) => {
      socketA.emit(
        'message:edit',
        { messageId: fwdAck.message.id, content: 'Edited within 5 min!' },
        resolve
      );
    });
    assert.strictEqual(editOkAck.ok, true);
    assert.strictEqual(editOkAck.message.content, 'Edited within 5 min!');
    assert.ok(editOkAck.message.editedAt > 0);
    await editBroadcastPromise;

    // Non-sender cannot edit
    const editForbiddenAck = await new Promise((resolve) => {
      socketB.emit(
        'message:edit',
        { messageId: fwdAck.message.id, content: 'Hijack edit' },
        resolve
      );
    });
    assert.strictEqual(editForbiddenAck.ok, false);
    assert.strictEqual(editForbiddenAck.code, 'FORBIDDEN');

    // Backdate createdAt by 6 minutes -> must fail with EDIT_WINDOW_EXPIRED
    await Message.updateOne(
      { _id: fwdAck.message.id },
      { $set: { createdAt: Date.now() - 6 * 60 * 1000 } }
    );
    const editExpiredAck = await new Promise((resolve) => {
      socketA.emit(
        'message:edit',
        { messageId: fwdAck.message.id, content: 'Too late edit' },
        resolve
      );
    });
    assert.strictEqual(editExpiredAck.ok, false);
    assert.strictEqual(editExpiredAck.code, 'EDIT_WINDOW_EXPIRED');
    console.log('✓ 5-minute message editing (valid, forbidden, expired) passed');

    // 10. 1-on-1 & Group Audio/Video Call WebRTC Signaling
    const incomingDirectCall = waitForEvent(
      socketB,
      'call:incoming',
      (p) => p.call && p.call.chatId === directChatId && p.call.mediaType === 'video'
    );
    const startDirectAck = await new Promise((resolve) => {
      socketA.emit('call:start', { chatId: directChatId, mediaType: 'video' }, resolve);
    });
    assert.strictEqual(startDirectAck.ok, true);
    await incomingDirectCall;

    const joinedNotifA = waitForEvent(
      socketA,
      'call:participant_joined',
      (p) => p.chatId === directChatId && p.participant.userId === userB.id
    );
    const joinDirectAck = await new Promise((resolve) => {
      socketB.emit('call:join', { chatId: directChatId }, resolve);
    });
    assert.strictEqual(joinDirectAck.ok, true);
    assert.strictEqual(joinDirectAck.existingParticipants.length, 1);
    await joinedNotifA;

    const signalPromise = waitForEvent(
      socketA,
      'call:signal',
      (p) => p.chatId === directChatId && p.data && p.data.type === 'offer'
    );
    socketB.emit('call:signal', {
      chatId: directChatId,
      targetSocketId: joinDirectAck.existingParticipants[0].socketId,
      data: { type: 'offer', sdp: { type: 'offer', sdp: 'fake-sdp' } },
    });
    await signalPromise;

    const mediaStatePromise = waitForEvent(
      socketB,
      'call:media_state',
      (p) => p.chatId === directChatId && p.audioEnabled === false
    );
    socketA.emit('call:media_state', { chatId: directChatId, audioEnabled: false, videoEnabled: true });
    await mediaStatePromise;

    const directCallEndedB = waitForEvent(socketB, 'call:ended', (p) => p.chatId === directChatId);
    const callLogPromise = waitForEvent(
      socketB,
      'message:new',
      (p) => p.message && p.message.chatId === directChatId && p.message.type === 'system' && p.message.content.includes('Video call ended')
    );
    await new Promise((resolve) => socketA.emit('call:leave', { chatId: directChatId }, resolve));
    await directCallEndedB;
    await callLogPromise;

    // Group audio call with 3 members
    const groupIncomingC = waitForEvent(
      socketC,
      'call:incoming',
      (p) => p.call && p.call.chatId === groupChatId && p.call.mediaType === 'audio'
    );
    const startGroupCallAck = await new Promise((resolve) => {
      socketA.emit('call:start', { chatId: groupChatId, mediaType: 'audio' }, resolve);
    });
    assert.strictEqual(startGroupCallAck.ok, true);
    await groupIncomingC;

    const joinGroupBAck = await new Promise((resolve) => {
      socketB.emit('call:join', { chatId: groupChatId }, resolve);
    });
    assert.strictEqual(joinGroupBAck.existingParticipants.length, 1);

    const joinGroupCAck = await new Promise((resolve) => {
      socketC.emit('call:join', { chatId: groupChatId }, resolve);
    });
    assert.strictEqual(joinGroupCAck.existingParticipants.length, 2, 'Group call mesh returns both existing participants');

    // Leaving one member keeps group call active for remaining 2
    await new Promise((resolve) => socketC.emit('call:leave', { chatId: groupChatId }, resolve));
    await new Promise((resolve) => socketB.emit('call:leave', { chatId: groupChatId }, resolve));
    const groupCallEnded = waitForEvent(socketA, 'call:ended', (p) => p.chatId === groupChatId);
    await new Promise((resolve) => socketA.emit('call:leave', { chatId: groupChatId }, resolve));
    await groupCallEnded;
    console.log('✓ 1-on-1 & Group Audio/Video WebRTC signaling + call log passed');

    // 11. MiniAI Assistant (Local ML TF-IDF + Math Solver + MongoDB History)
    const emptyAiRes = await api(baseUrl, '/ai/ask', {
      method: 'POST',
      token: tokenA,
      body: JSON.stringify({ prompt: '   ' }),
    });
    assert.strictEqual(emptyAiRes.status, 400);
    assert.strictEqual(emptyAiRes.data.code, 'INVALID_PROMPT');

    const mathAiRes = await api(baseUrl, '/ai/ask', {
      method: 'POST',
      token: tokenA,
      body: JSON.stringify({ prompt: 'What is 18% of 2500?' }),
    });
    assert.strictEqual(mathAiRes.status, 201);
    assert.strictEqual(mathAiRes.data.assistantMessage.engine, 'local-ml');
    assert.strictEqual(mathAiRes.data.assistantMessage.intent, 'math_solver');
    assert.ok(mathAiRes.data.assistantMessage.content.includes('450'));

    const mlAiRes = await api(baseUrl, '/ai/ask', {
      method: 'POST',
      token: tokenA,
      body: JSON.stringify({ prompt: 'Explain React useEffect and useState hooks' }),
    });
    assert.strictEqual(mlAiRes.status, 201);
    assert.strictEqual(mlAiRes.data.assistantMessage.intent, 'react_hooks');
    assert.ok(mlAiRes.data.assistantMessage.confidence > 0.14);

    const aiHistoryRes = await api(baseUrl, '/ai/messages', { token: tokenA });
    assert.strictEqual(aiHistoryRes.status, 200);
    assert.strictEqual(aiHistoryRes.data.messages.length, 4);

    const clearAiRes = await api(baseUrl, '/ai/messages', { method: 'DELETE', token: tokenA });
    assert.strictEqual(clearAiRes.status, 200);
    const aiHistoryAfterClear = await api(baseUrl, '/ai/messages', { token: tokenA });
    assert.strictEqual(aiHistoryAfterClear.data.messages.length, 0);

    // 12. MiniAI SSE Chunk Streaming (/api/ai/stream)
    const sseBadRes = await api(baseUrl, '/ai/stream', {
      method: 'POST',
      token: tokenA,
      body: JSON.stringify({ prompt: '' }),
    });
    assert.strictEqual(sseBadRes.status, 400);
    assert.strictEqual(sseBadRes.data.code, 'INVALID_PROMPT');

    const sseRes = await fetch(`${baseUrl}/api/ai/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({ prompt: 'How does WebRTC work?' }),
    });
    assert.strictEqual(sseRes.status, 200);
    assert.ok((sseRes.headers.get('content-type') || '').includes('text/event-stream'));

    const sseReader = sseRes.body.getReader();
    const sseDecoder = new TextDecoder('utf-8');
    let sseBuf = '';
    let gotUserEvent = false;
    let donePayload = null;
    const chunks = [];

    while (true) {
      const { done, value } = await sseReader.read();
      if (done) break;
      sseBuf += sseDecoder.decode(value, { stream: true });
      const frames = sseBuf.split(/\r?\n\r?\n/);
      sseBuf = frames.pop() || '';
      for (const frame of frames) {
        if (!frame.trim()) continue;
        let ev = 'message';
        let dataStr = '';
        for (const line of frame.split(/\r?\n/)) {
          if (line.startsWith('event:')) ev = line.slice(6).trim();
          else if (line.startsWith('data:')) dataStr += line.slice(5).trim();
        }
        const parsed = JSON.parse(dataStr);
        if (ev === 'user_message') gotUserEvent = true;
        else if (ev === 'chunk') chunks.push(parsed.delta);
        else if (ev === 'done') donePayload = parsed;
      }
    }

    assert.strictEqual(gotUserEvent, true, 'SSE must emit user_message event');
    assert.ok(chunks.length >= 3, `SSE must stream multiple chunks (got ${chunks.length})`);
    assert.ok(donePayload && donePayload.assistantMessage, 'SSE must emit done event');
    assert.strictEqual(
      chunks.join('').trim(),
      donePayload.assistantMessage.content.trim(),
      'Concatenated SSE chunks must match persisted assistantMessage'
    );
    const afterStreamHist = await api(baseUrl, '/ai/messages', { token: tokenA });
    assert.strictEqual(afterStreamHist.data.messages.length, 2);
    console.log('✓ MiniAI Assistant (Math, TF-IDF ML, MongoDB history & SSE chunk streaming) passed');

    // 13. MiniAI Live Web Search + CV Upload & Personalized Interview Preparation
    // Reject unsupported file extension (.png)
    const badCvForm = new FormData();
    badCvForm.append('resume', new Blob(['fake image'], { type: 'image/png' }), 'photo.png');
    const badCvRes = await fetch(`${baseUrl}/api/ai/resume`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: badCvForm,
    });
    assert.strictEqual(badCvRes.status, 400);
    const badCvData = await badCvRes.json();
    assert.strictEqual(badCvData.code, 'INVALID_RESUME_FILE');

    // Upload a realistic developer CV (.txt)
    const sampleCvText = [
      'ROHIT VERMA — Senior Full-Stack Developer (4 years experience)',
      'Summary: Experienced software engineer building scalable real-time web applications.',
      'Technical Skills: React, Node.js, Express, MongoDB, Docker, Socket.IO, WebRTC, REST API, Git',
      'Projects:',
      '- Built MiniWhatsApp real-time messaging & WebRTC group calling platform using React, Node.js, MongoDB.',
      '- Optimized API throughput and reduced database query latency by 35% serving 15k users.',
      'Education: B.Tech in Computer Science, NIT Jaipur',
    ].join('\n');

    const goodCvForm = new FormData();
    goodCvForm.append('resume', new Blob([sampleCvText], { type: 'text/plain' }), 'rohit_cv.txt');
    const goodCvRes = await fetch(`${baseUrl}/api/ai/resume`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: goodCvForm,
    });
    assert.strictEqual(goodCvRes.status, 201);
    const goodCvData = await goodCvRes.json();
    assert.ok(goodCvData.resume && goodCvData.resume.fileName === 'rohit_cv.txt');
    assert.ok(goodCvData.resume.analysis.skills.includes('React'));
    assert.ok(goodCvData.resume.analysis.skills.includes('Node.js'));
    assert.ok(goodCvData.resume.analysis.skills.includes('MongoDB'));
    assert.ok(goodCvData.resume.analysis.skills.includes('Docker'));
    assert.ok(goodCvData.resume.analysis.atsScore >= 70, `Expected ATS >= 70, got ${goodCvData.resume.analysis.atsScore}`);
    assert.ok(goodCvData.summaryMessage && goodCvData.summaryMessage.engine === 'cv-prep');

    // Verify GET /api/ai/resume returns persisted CV metadata
    const getCvRes = await api(baseUrl, '/ai/resume', { token: tokenA });
    assert.strictEqual(getCvRes.status, 200);
    assert.strictEqual(getCvRes.data.resume.fileName, 'rohit_cv.txt');

    // Helper to consume an SSE stream and return donePayload + concatenated text
    async function consumeAiSse(promptText) {
      const resp = await fetch(`${baseUrl}/api/ai/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
          Authorization: `Bearer ${tokenA}`,
        },
        body: JSON.stringify({ prompt: promptText }),
      });
      assert.strictEqual(resp.status, 200);
      const rdr = resp.body.getReader();
      const dec = new TextDecoder('utf-8');
      let buf = '';
      let doneObj = null;
      const parts = [];
      while (true) {
        const { done, value } = await rdr.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const frames = buf.split(/\r?\n\r?\n/);
        buf = frames.pop() || '';
        for (const frame of frames) {
          if (!frame.trim()) continue;
          let ev = 'message';
          let dataStr = '';
          for (const line of frame.split(/\r?\n/)) {
            if (line.startsWith('event:')) ev = line.slice(6).trim();
            else if (line.startsWith('data:')) dataStr += line.slice(5).trim();
          }
          const parsed = JSON.parse(dataStr);
          if (ev === 'chunk') parts.push(parsed.delta);
          else if (ev === 'done') doneObj = parsed;
        }
      }
      return { text: parts.join(''), donePayload: doneObj };
    }

    // Stream personalized Interview Prep grounded in the attached CV
    const cvPrepStream = await consumeAiSse('Prepare technical interview questions from my CV');
    assert.strictEqual(cvPrepStream.donePayload.assistantMessage.engine, 'cv-prep');
    assert.ok(cvPrepStream.text.includes('rohit_cv.txt'));
    assert.ok(cvPrepStream.text.includes('React'));

    // Stream an out-of-KB general question using live Web Search
    const webStream = await consumeAiSse('What is Kubernetes container orchestration?');
    assert.strictEqual(webStream.donePayload.assistantMessage.engine, 'web-search');
    assert.ok(
      webStream.text.toLowerCase().includes('kubernetes'),
      'Live web-search reply must explain Kubernetes'
    );
    assert.ok(webStream.text.includes('Sources:'), 'Web-search reply must cite sources');

    // Delete CV and confirm removal
    const delCvRes = await api(baseUrl, '/ai/resume', { method: 'DELETE', token: tokenA });
    assert.strictEqual(delCvRes.status, 200);
    const afterDelCv = await api(baseUrl, '/ai/resume', { token: tokenA });
    assert.strictEqual(afterDelCv.data.resume, null);
    console.log('✓ MiniAI Live Web Search & CV Upload / Personalized Interview Prep passed');

    // 14. Topic-Wise ChatGPT-Style Interview Q&A (React, Typo Tolerance, CV Precedence, Uncatalogued Topic)
    const reactQaStream = await consumeAiSse('reast interv question');
    assert.strictEqual(reactQaStream.donePayload.assistantMessage.engine, 'interview-qa');
    assert.ok(reactQaStream.text.includes('### 1.'), 'Must include numbered topic headings');
    assert.ok(reactQaStream.text.includes('**Q1.'), 'Must include numbered Q1');
    assert.ok(reactQaStream.text.includes('**Q10.'), 'Must include full topic-wise list (>= 10 questions)');
    assert.ok(reactQaStream.text.includes('**Answer:**'), 'Must format Answer below Question');

    // Verify CV upload + explicit React topic query still routes to comprehensive React topic-wise Q&A
    const reUploadCv = new FormData();
    reUploadCv.append('resume', new Blob([sampleCvText], { type: 'text/plain' }), 'rohit_cv.txt');
    const reUploadRes = await fetch(`${baseUrl}/api/ai/resume`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: reUploadCv,
    });
    assert.strictEqual(reUploadRes.status, 201);

    const reactWithCvStream = await consumeAiSse('react interview questions');
    assert.strictEqual(reactWithCvStream.donePayload.assistantMessage.engine, 'interview-qa');

    const cvPrepFormatStream = await consumeAiSse('prepare interview questions from my CV');
    assert.strictEqual(cvPrepFormatStream.donePayload.assistantMessage.engine, 'cv-prep');
    assert.ok(cvPrepFormatStream.text.includes('### 1.'));
    assert.ok(cvPrepFormatStream.text.includes('**Q1.'));
    assert.ok(cvPrepFormatStream.text.includes('**Answer:**'));

    // Uncatalogued topic ("Flutter interview questions") dynamically builds Topic -> Q -> Answer guide
    const flutterQaStream = await consumeAiSse('Flutter interview questions');
    assert.strictEqual(flutterQaStream.donePayload.assistantMessage.engine, 'interview-qa');
    assert.ok(flutterQaStream.text.includes('Flutter'));
    assert.ok(flutterQaStream.text.includes('### 1.'));
    assert.ok(flutterQaStream.text.includes('**Q1.'));
    assert.ok(flutterQaStream.text.includes('**Answer:**'));

    await api(baseUrl, '/ai/resume', { method: 'DELETE', token: tokenA });
    console.log('✓ Topic-Wise ChatGPT-Style Interview Q&A passed');

    console.log('\nALL E2E TESTS PASSED!');
  } finally {
    for (const s of socketsToClose) {
      if (s && s.connected) s.disconnect();
    }
    io.close();
    await new Promise((resolve) => server.close(resolve));
    await closeDb();
  }
}

runTests().catch((err) => {
  console.error('E2E Test Failed:', err);
  process.exit(1);
});
