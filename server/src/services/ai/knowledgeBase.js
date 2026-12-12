/**
 * @file Curated multi-domain training corpus for the local TF-IDF ML doubt classifier.
 * Covers MiniWhatsApp help, React, Node.js, MongoDB, Socket.IO, WebRTC, JS, DSA, Git, ML/AI, and Hinglish greetings.
 */

const KNOWLEDGE_BASE = [
  {
    intent: 'greeting',
    samples: [
      'hi hello hey namaste',
      'hii bhai kaisa hai',
      'good morning afternoon evening',
      'what can you do help me',
      'who are you miniai assistant',
    ],
    reply:
      'Namaste! Main **MiniAI Assistant** hoon — aapka built-in AI & ML doubt helper.\n\nAap mujhse pooch sakte hain:\n- **Coding & Tech doubts:** React, Node.js, MongoDB, JavaScript, Socket.IO, WebRTC, DSA, Git, Python/ML\n- **Math & Calculations:** jaise `What is 18% of 2500?` ya `(45 * 12) + 180`\n- **MiniWhatsApp Help:** OTP login, group video call, 5-min edit, forward, ya seen status.',
  },
  {
    intent: 'miniwhatsapp_calling',
    samples: [
      'how to make audio video call group call',
      'video call kaise kare audio call',
      'camera mic not working call join',
      'webrtc call in miniwhatsapp',
    ],
    reply:
      '**Audio / Video & Group Calls in MiniWhatsApp:**\n1. Kisi bhi 1-on-1 ya Group chat ke header mein **Phone** (Audio) ya **Video** icon par click karein.\n2. Group call chal rahi ho to dusre members ko **Ongoing Call -> Join Call** banner dikhega.\n3. PC par `http://localhost:5173` par mic/camera direct chalta hai; mobile LAN par camera/mic ke liye `VITE_HTTPS=true` ke saath HTTPS zaroori hota hai.',
  },
  {
    intent: 'miniwhatsapp_features',
    samples: [
      'how to edit message forward copy seen time',
      'message edit 5 min 3 dot menu',
      'single tick double blue tick delivered seen',
      'how to create group chat add member',
      'otp login multiple accounts test',
    ],
    reply:
      '**MiniWhatsApp Quick Guide:**\n- **3-Dot Message Menu:** Har message par click karke **Message Info** (exact Delivered/Seen time), **Edit (5 min)**, **Copy**, aur **Forward** use kar sakte hain.\n- **Ticks:** Single grey = sent (offline), Double grey = delivered, Double blue = seen.\n- **Multi-Account Test:** Browser mein `?u=2`, `?u=3` add karke alag mobile numbers se test karein.',
  },
  {
    intent: 'react_hooks',
    samples: [
      'explain react useeffect usestate hooks',
      'how does react lazy suspense work',
      'react virtual dom re render state props',
      'usecallback usememo difference react',
    ],
    reply:
      '**React Hooks Quick Summary:**\n- `useState`: Component ke andar local UI state store karta hai aur update hone par re-render trigger karta hai.\n- `useEffect`: Side effects (API calls, Socket listeners, timers) run karta hai. Cleanup function return karna memory leaks rokta hai.\n- `useCallback` / `useMemo`: Functions aur computed values ko memoize karte hain taaki unnecessary child re-renders na hon.\n- `React.lazy` + `Suspense`: Modals/pages ko separate JS chunks mein split karke app fast load karta hai.',
  },
  {
    intent: 'nodejs_express',
    samples: [
      'how does nodejs event loop work',
      'express middleware error handling async',
      'rest api status codes 400 401 404 500',
      'jwt authentication token bearer node',
    ],
    reply:
      '**Node.js & Express Architecture:**\n- **Event Loop:** Non-blocking I/O operations (DB, network) libuv ko offload hote hain aur callbacks phase-wise execute hote hain.\n- **Middleware:** `(req, res, next)` chain request parse, JWT auth check, aur centralized `errorHandler(err, req, res, next)` handle karti hai.\n- **HTTP Status Codes:** `200/201` Success, `400` Bad Input, `401` Unauthorized, `403` Forbidden, `404` Not Found, `500/503` Server Error.\n```js\nconst asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);\n```',
  },
  {
    intent: 'mongodb_mongoose',
    samples: [
      'mongodb mongoose schema model index',
      'sql vs nosql mongodb difference',
      'objectid populate lean query performance',
      'cursor pagination mongodb beforeId limit',
    ],
    reply:
      '**MongoDB & Mongoose Best Practices:**\n- **Schemas & Indexes:** Frequent queries (jaise `{ chatId: 1, createdAt: -1 }`) par compound index lagane se reads fast rehti hain.\n- **`.lean()`:** Read-only API queries mein `.lean()` plain JS objects return karta hai (Mongoose hydration overhead bachta hai).\n- **Cursor Pagination:** `skip()` bade datasets par slow hota hai; `_id < lastId` cursor + `limit + 1` lookahead O(log N) speed deta hai.',
  },
  {
    intent: 'socketio_realtime',
    samples: [
      'how does socket io websocket work',
      'real time chat typing indicator rooms',
      'websocket vs http polling difference',
      'socket disconnect reconnect room join',
    ],
    reply:
      '**Socket.IO Real-Time Messaging:**\n- **Rooms:** Har user `user:<id>` room aur har chat `chat:<id>` room join karta hai, isliye targeted broadcasts fast aur clean rehte hain.\n- **Acknowledgements:** `socket.emit(event, payload, (ack) => ...)` se sender ko confirm milta hai ki message DB mein save ho gaya.\n- **Presence & Typing:** Ephemeral state (online sockets, typing timers) in-memory Map mein rakhna best rehta hai.',
  },
  {
    intent: 'webrtc_calls',
    samples: [
      'how does webrtc work peer connection',
      'sdp offer answer ice candidate stun turn',
      'video audio call mesh architecture',
      'getusermedia camera microphone https',
    ],
    reply:
      '**How WebRTC Audio/Video Calls Work:**\n1. **Media Capture:** `navigator.mediaDevices.getUserMedia()` se mic/camera stream li jaati hai (HTTPS ya `localhost` required).\n2. **Signaling (Socket.IO):** Peers SDP **Offer / Answer** aur **ICE Candidates** exchange karte hain.\n3. **STUN/TURN:** STUN public IP/port discover karta hai; peers directly encrypted RTP media stream bhejte hain.',
  },
  {
    intent: 'javascript_async',
    samples: [
      'javascript promise async await closure',
      'var let const hoisting scope difference',
      'event delegation debouncing throttling js',
      'map filter reduce array methods',
    ],
    reply:
      '**Core JavaScript Concepts:**\n- **Closures:** Inner function apne outer lexical scope ke variables ko remember rakhta hai even after outer function returns.\n- **`async/await`:** Promises ke upar clean syntax hai; parallel independent calls ke liye `Promise.all([...])` use karein.\n- **Debounce vs Throttle:** Debounce wait karta hai jab tak user ruk na jaye (e.g. `typing:stop`); Throttle fixed interval par run karta hai (e.g. `typing:start`).',
  },
  {
    intent: 'dsa_complexity',
    samples: [
      'time complexity big o notation dsa',
      'hash map array linked list tree graph',
      'binary search sorting merge quicksort',
      'algorithm interview data structures',
    ],
    reply:
      '**DSA & Big-O Cheat Sheet:**\n- **Array / HashMap:** Lookup `O(1)` average in Map/Set; Binary Search sorted array par `O(log N)`.\n- **Sorting:** Merge Sort & Quick Sort average `O(N log N)`.\n- **BFS / DFS (Graphs & Trees):** `O(V + E)` time; shortest unweighted path ke liye BFS, backtracking/cycles ke liye DFS.',
  },
  {
    intent: 'ai_ml_basics',
    samples: [
      'what is machine learning artificial intelligence',
      'how does tfidf cosine similarity nlp work',
      'supervised unsupervised deep learning neural network',
      'chatbot nlp llm transformer gpt',
    ],
    reply:
      '**AI & ML Fundamentals:**\n- **Supervised Learning:** Labeled data se predict karta hai (Classification / Regression).\n- **TF-IDF + Cosine Similarity (Local NLP):** Har query ko weighted word-importance vector mein convert karke cosine angle se best matching intent classify karta hai — MiniAI abhi isi local ML engine se offline bhi kaam karta hai!\n- **LLMs (Transformers):** Attention mechanism par trained hote hain; `.env` mein `GEMINI_API_KEY` ya `OPENAI_API_KEY` daalne par MiniAI automatic cloud LLM par upgrade ho jaata hai.',
  },
  {
    intent: 'git_workflow',
    samples: [
      'git commit push pull branch merge rebase',
      'how to resolve merge conflict github',
      'git status diff stash reset',
    ],
    reply:
      '**Essential Git Commands:**\n```bash\ngit checkout -b feature/my-change\ngit add .\ngit commit -m "feat: add modular chatbot"\ngit pull origin main --rebase\ngit push -u origin feature/my-change\n```\nConflict aane par conflicting markers (`<<<<<<<`, `=======`, `>>>>>>>`) edit karke `git add` + `git commit` karein.',
  },
  {
    intent: 'css_layout',
    samples: [
      'css flexbox grid responsive media query',
      'center div css position sticky fixed',
      'how to make website mobile responsive',
    ],
    reply:
      '**Modern CSS Layout Tips:**\n- **Flexbox:** 1D alignment (`display: flex; align-items: center; justify-content: space-between;`).\n- **CSS Grid:** 2D responsive grids (`grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));`).\n- **Scroll inside Flex:** Flex child par `min-height: 0` aur `overflow-y: auto` lagana zaroori hai taaki page scroll ki jagah sirf chat container scroll ho.',
  },
  {
    intent: 'interview_tips',
    samples: [
      'nodejs react interview questions tips',
      'system design backend fullstack resume',
      'how to prepare coding interview',
    ],
    reply:
      '**Full-Stack Interview Preparation Tips:**\n1. **Projects Explain Karna Seekho:** MiniWhatsApp jaise project mein batao ki aapne Layered Architecture (`routes -> controllers -> services -> repositories`), Cursor Pagination (`beforeId`), WebRTC signaling, aur Socket rooms kyun choose kiye.\n2. **Trade-offs:** SQL vs MongoDB, WebSockets vs HTTP polling, aur Error Handling par clear reasoning rakho.\n3. **DSA:** Arrays, HashMaps, Sliding Window, aur Trees ke 30–40 core patterns practice karo.',
  },
];

module.exports = { KNOWLEDGE_BASE };
