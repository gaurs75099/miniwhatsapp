/**
 * @file Modular topic-wise interview Q&A bank for Backend, Database, Real-Time, DevOps,
 * DSA, and System Design topics, structured in ChatGPT Question -> Answer style.
 */

const BACKEND_QA_TOPICS = [
  {
    key: 'springboot_java',
    title: 'Java & Spring Boot',
    aliases: [/\b(?:java|spring(?:\s*boot)?)\b/i],
    sections: [
      {
        topic: 'Core Java, JVM & Memory Management',
        items: [
          {
            q: 'Explain JVM architecture (Heap, Stack, Metaspace) and G1 Garbage Collection.',
            a: 'Each thread gets a Stack frame for primitives/references; shared objects live in the Heap, and class metadata lives in native Metaspace. G1GC splits heap into regions and collects garbage-dense regions concurrently to minimize pause spikes.',
          },
          {
            q: 'Why must `equals()` and `hashCode()` stay consistent in Java?',
            a: '`HashMap` and `HashSet` locate buckets using `hashCode()` first and compare keys with `equals()`. Two equal objects with different hashCodes will disappear into wrong buckets.',
          },
          {
            q: 'Difference between `String`, `StringBuilder`, and `StringBuffer`?',
            a: '`String` is immutable (thread-safe); `StringBuilder` is mutable and fast for single-threaded loops; `StringBuffer` synchronizes methods for thread safety.',
          },
        ],
      },
      {
        topic: 'Multithreading, Streams & Collections',
        items: [
          {
            q: 'How does `ConcurrentHashMap` achieve thread safety without locking the entire map?',
            a: 'Java 8 `ConcurrentHashMap` uses lock-free CAS (`Compare-And-Swap`) for head inserts and synchronizes only individual hash buckets instead of a global lock.',
          },
          {
            q: 'Compare `CompletableFuture` vs `ExecutorService` for async pipelines.',
            a: '`ExecutorService.submit()` returns a blocking `Future.get()`, whereas `CompletableFuture` supports non-blocking chaining (`thenApply`, `thenCompose`, `allOf`, `exceptionally`).',
          },
        ],
      },
      {
        topic: 'Spring Boot Architecture, DI & Transactions',
        items: [
          {
            q: 'Why prefer Constructor Injection over Field Injection (`@Autowired`) in Spring Boot?',
            a: 'Constructor injection guarantees immutable `final` dependencies, prevents `NullPointerException` during plain unit tests without Spring context, and detects circular dependencies at startup.',
          },
          {
            q: 'How does `@Transactional` work internally and when can it silently fail?',
            a: 'Spring creates an AOP proxy around the bean to start/commit/rollback transactions. Calling a `@Transactional` method from *another method inside the same class* (`this.saveData()`) bypasses the proxy so no transaction wraps it!',
          },
          {
            q: 'How do you handle global exceptions cleanly in Spring Boot REST APIs?',
            a: 'Use `@RestControllerAdvice` + `@ExceptionHandler` methods returning standardized JSON payloads and HTTP status codes.',
          },
        ],
      },
    ],
  },
  {
    key: 'webrtc_realtime',
    title: 'WebRTC & Socket.IO',
    aliases: [/\b(?:webrtc|socket\.?io|websockets?)\b/i],
    sections: [
      {
        topic: 'Socket.IO & WebSockets Architecture',
        items: [
          {
            q: 'How does WebSocket differ from HTTP Polling / SSE?',
            a: 'HTTP polling repeats full request headers; SSE is server-to-client one-way streaming over HTTP; WebSocket upgrades once into a full-duplex persistent TCP channel for low-latency bidirectional chat.',
          },
          {
            q: 'How do Socket.IO rooms, acknowledgements, and reconnection sync work?',
            a: 'Verify JWT inside `io.use()`, join `user:<id>` and `chat:<id>` rooms synchronously on connect, use ack callbacks (`socket.emit(ev, data, ack)`) for delivery guarantees, and sweep pending messages on reconnect.',
          },
        ],
      },
      {
        topic: 'WebRTC Signaling, STUN & TURN',
        items: [
          {
            q: 'Explain SDP Offer/Answer, ICE candidates, STUN, and TURN.',
            a: 'SDP negotiates audio/video codecs and media tracks via signaling (Socket.IO). ICE gathers reachable IP:port paths — STUN discovers public NAT mappings while TURN relays encrypted media if symmetric NAT blocks direct P2P.',
          },
          {
            q: 'What causes WebRTC `addIceCandidate` errors during call setup?',
            a: 'Adding remote ICE candidates *before* `setRemoteDescription()` resolves fails. Always buffer early candidates in an array and flush them right after setting remote SDP.',
          },
        ],
      },
      {
        topic: 'Scaling Real-Time Chat & Group Video Calls',
        items: [
          {
            q: 'Compare Mesh vs SFU architecture for group video calls.',
            a: 'Mesh connects every peer directly (`N*(N-1)/2` streams — zero media server cost, ideal for small 2–6 user groups). An SFU receives one upstream per peer and selectively forwards streams, scaling to larger calls.',
          },
          {
            q: 'How do you scale Socket.IO across multiple Node.js worker processes/servers?',
            a: 'Attach `@socket.io/redis-adapter` so room broadcasts pub/sub via Redis across all server instances behind sticky-session load balancing.',
          },
        ],
      },
    ],
  },
  {
    key: 'nodejs',
    title: 'Node.js & Express',
    aliases: [/\b(?:node(?:\.?js)?|express(?:\.?js)?)\b/i],
    sections: [
      {
        topic: 'Event Loop & Non-Blocking I/O',
        items: [
          {
            q: 'How does single-threaded Node.js handle thousands of concurrent requests?',
            a: 'JS runs on one V8 thread, while I/O (network sockets, DNS, DB, files) delegates to the OS kernel and libuv thread pool. Completed callbacks enter the Event Loop phases (`timers -> poll -> check`) without blocking.',
          },
          {
            q: 'Order of `process.nextTick`, `Promise.then`, `setTimeout(..., 0)`, and `setImmediate`?',
            a: '`process.nextTick` drains first right after current sync code -> then `Promise` microtask queue -> then `setTimeout` (timers phase) / `setImmediate` (check phase, deterministic inside I/O callbacks).',
          },
          {
            q: 'What blocks the Node.js Event Loop and how do you avoid it?',
            a: 'Heavy CPU work (`bcrypt` sync, huge JSON parsing, complex regexes, image compression) freezes all users. Offload CPU-heavy tasks to `worker_threads` or background queues.',
          },
        ],
      },
      {
        topic: 'Express Middleware, Architecture & Error Handling',
        items: [
          {
            q: 'How do you structure a production Node.js / Express backend cleanly?',
            a: 'Follow Layered Architecture: `routes` (HTTP mapping) -> `controllers` (req/res) -> `services` (business rules) -> `repositories/models` (DB queries), keeping handlers thin and testable.',
          },
          {
            q: 'How does Express 4 error middleware catch async errors cleanly?',
            a: 'Wrap async controllers with `asyncHandler(fn)` forwarding rejections to `next(err)`, handled centrally by a 4-argument `(err, req, res, next)` error middleware.',
            code: 'const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);',
          },
        ],
      },
      {
        topic: 'Streams, Security & Auth',
        items: [
          {
            q: 'Why use `stream.pipeline()` instead of `fs.readFile` for large files?',
            a: '`fs.readFile` loads the entire file into RAM at once (risking OOM crashes). Streams process small chunks and `pipeline()` automatically handles backpressure and cleanup on errors.',
          },
          {
            q: 'How do you secure Express REST APIs against common attacks?',
            a: 'Verify short-lived JWTs cleanly, validate payloads before DB writes, use Helmet headers, strict CORS origins, rate limiting, and sanitize upload sizes/types (`multer` limits + magic/extension checks).',
          },
        ],
      },
      {
        topic: 'Performance, Scaling & Diagnostics',
        items: [
          {
            q: 'How do `cluster` module / PM2 utilize multi-core CPUs?',
            a: 'Node runs one process per CPU core by default; `cluster` or PM2 cluster mode forks N worker processes sharing the listening port to multiply throughput.',
          },
          {
            q: 'Common causes of Memory Leaks in Node.js and how to debug them?',
            a: 'Unbounded in-memory caches/Maps, forgotten event listeners/timers, and global closures. Inspect heap snapshots via Chrome DevTools (`node --inspect`) comparing allocation timelines.',
          },
          {
            q: 'How does Server-Sent Events (`text/event-stream`) work in Express?',
            a: 'Flush `text/event-stream` headers, stream `event: chunk\\ndata: ...\\n\\n` frames as tokens arrive, and watch `res.on("close")` (checking `!res.writableEnded`) to abort work if the user clicks Stop.',
          },
        ],
      },
    ],
  },
  {
    key: 'mongodb',
    title: 'MongoDB & Mongoose',
    aliases: [/\b(?:mongodb|mongo|mongoose|nosql)\b/i],
    sections: [
      {
        topic: 'Data Modeling: Embedding vs Referencing',
        items: [
          {
            q: 'When should you Embed subdocuments vs Reference another collection?',
            a: 'Embed small, bounded 1:few subdocuments always read together (like `receipts` on a message or CV `analysis`). Reference with `ObjectId` for unbounded 1:many lists (like chat messages) to stay far below the 16 MB BSON limit.',
          },
          {
            q: 'SQL vs MongoDB — when does MongoDB shine?',
            a: 'MongoDB excels for flexible schemas, hierarchical JSON documents, rapid feature iteration, and horizontal sharding; SQL excels for strict multi-table relational integrity and ad-hoc cross-table joins.',
          },
        ],
      },
      {
        topic: 'Indexing & Query Performance',
        items: [
          {
            q: 'Explain Compound Indexes and the ESR Rule (Equality, Sort, Range).',
            a: 'Order compound index keys as Equality fields first, Sort fields second, and Range fields last — e.g. `{ chatId: 1, createdAt: -1 }` lets chat history load newest messages using index order with zero in-memory sort.',
          },
          {
            q: 'Why does `.lean()` speed up Mongoose read endpoints significantly?',
            a: 'Without `.lean()`, Mongoose wraps every row into heavy hydrated Document objects with getters/setters and change tracking. `.lean()` returns plain lightweight JS objects directly.',
          },
          {
            q: 'Why is Cursor Pagination (`_id < beforeId`) better than `.skip()`?',
            a: '`.skip(10000)` still scans and discards 10,000 index entries, getting slower on every page and causing duplicates when live messages arrive. Cursor pagination jumps via B-Tree index in `O(log N)` time.',
          },
        ],
      },
      {
        topic: 'Aggregation, Transactions & Reliability',
        items: [
          {
            q: 'How do you optimize a MongoDB Aggregation Pipeline?',
            a: 'Put `$match` and `$sort` as early as possible so they leverage indexes, filter fields early with `$project`, and avoid large `$unwind` before filtering.',
          },
          {
            q: 'Does MongoDB support ACID transactions?',
            a: 'Single-document writes are always atomic. Since MongoDB 4.0+, multi-document ACID transactions are supported across Replica Sets using `session.withTransaction()`.',
          },
          {
            q: 'Explain Replica Set vs Sharding.',
            a: 'Replica Sets duplicate data across Primary + Secondary nodes for high availability and automatic failover. Sharding partitions large collections horizontally across multiple servers to scale write/storage capacity.',
          },
          {
            q: 'What does `explain("executionStats")` tell you?',
            a: 'Look for `IXSCAN` (index used) vs `COLLSCAN` (full collection scan — needs an index!) and compare `totalDocsExamined` vs `nReturned`.',
          },
        ],
      },
    ],
  },
  {
    key: 'sql',
    title: 'SQL / PostgreSQL / MySQL',
    aliases: [/\b(?:sql|mysql|postgres(?:ql)?|rdbms)\b/i],
    sections: [
      {
        topic: 'Joins, Keys & Normalization',
        items: [
          {
            q: 'Explain `INNER JOIN`, `LEFT JOIN`, and `FULL OUTER JOIN`.',
            a: '`INNER JOIN` returns rows matching in both tables; `LEFT JOIN` keeps all left rows (filling `NULL` where right is absent); `FULL OUTER JOIN` keeps unmatched rows from both sides.',
          },
          {
            q: 'What are Normalization (1NF, 2NF, 3NF) and when do you Denormalize?',
            a: 'Normalization removes redundant data and update anomalies cleanly. Read-heavy analytics or high-QPS feeds sometimes selectively denormalize (or materialize summaries) to eliminate expensive multi-table joins.',
          },
        ],
      },
      {
        topic: 'Indexes, N+1 Queries & Query Optimization',
        items: [
          {
            q: 'How do B-Tree indexes speed up queries, and what is their trade-off?',
            a: 'B-Tree indexes keep sorted pointers reducing `O(N)` table scans to `O(log N)` lookups. The trade-off is extra storage and slightly slower `INSERT`/`UPDATE`/`DELETE` because indexes must update too.',
          },
          {
            q: 'What is the N+1 Query Problem and how do you eliminate it?',
            a: 'Fetching N parent rows (1 query) and looping to run N individual child queries. Fix it using a single `JOIN` or batching via `WHERE parent_id IN (...)`.',
          },
          {
            q: 'Difference between `WHERE` and `HAVING`?',
            a: '`WHERE` filters individual rows *before* grouping; `HAVING` filters aggregated groups created by `GROUP BY`.',
          },
        ],
      },
      {
        topic: 'Transactions, Isolation Levels & Window Functions',
        items: [
          {
            q: 'Explain ACID properties and Isolation Levels (Read Committed vs Serializable).',
            a: 'Atomicity, Consistency, Isolation, Durability guarantee safe transactions. `Read Committed` avoids dirty reads; `Repeatable Read` protects mid-transaction reads; `Serializable` prevents phantom writes at higher lock/retry cost.',
          },
          {
            q: 'How do Window Functions (`ROW_NUMBER`, `RANK`, `DENSE_RANK`) differ from `GROUP BY`?',
            a: 'Window functions (`OVER (PARTITION BY ... ORDER BY ...)`) compute rankings or running totals *without collapsing* rows like `GROUP BY` does.',
          },
          {
            q: 'Compare Clustered vs Non-Clustered Indexes.',
            a: 'A table can have only ONE Clustered index defining physical row order on disk (usually Primary Key), while multiple Non-Clustered indexes store key pointers to rows.',
          },
        ],
      },
    ],
  },
  {
    key: 'python',
    title: 'Python & Backend (Django/FastAPI)',
    aliases: [/\b(?:python|django|fastapi)\b/i],
    sections: [
      {
        topic: 'Core Language & Memory Model',
        items: [
          {
            q: 'Explain Mutable vs Immutable types in Python and the default mutable argument trap.',
            a: '`int`, `str`, `tuple` are immutable; `list`, `dict`, `set` are mutable. Never write `def add(x, items=[])` because the list is evaluated once at definition time — use `items=None` instead.',
          },
          {
            q: 'What is the GIL (Global Interpreter Lock) and how do you handle CPU vs I/O tasks?',
            a: 'CPython’s GIL lets one thread execute Python bytecode per process. Use `asyncio`/threads for concurrent I/O (APIs, DB) and `multiprocessing` for CPU-intensive parallel tasks.',
          },
          {
            q: 'Difference between `is` and `==` in Python?',
            a: '`==` compares values; `is` checks object identity (`id(a) == id(b)`), used cleanly for `x is None`.',
          },
        ],
      },
      {
        topic: 'Decorators, Generators & Context Managers',
        items: [
          {
            q: 'How do Generators (`yield`) save memory?',
            a: 'Generators compute items lazily one at a time (`O(1)` memory) instead of allocating an entire list in RAM.',
          },
          {
            q: 'Explain Python Decorators and Context Managers (`with`).',
            a: 'Decorators wrap functions to cleanly inject logging, auth, or timing (`@functools.wraps`). Context managers (`with open(...)` / `__enter__` + `__exit__`) guarantee resources close cleanly even on exceptions.',
          },
        ],
      },
      {
        topic: 'FastAPI / Django Web Concepts',
        items: [
          {
            q: 'Why is FastAPI so fast and popular for AI/ML APIs?',
            a: 'Built on Starlette + ASGI (`async/await`) with Pydantic type validation and automatic OpenAPI/Swagger docs out of the box.',
          },
          {
            q: 'List vs Tuple vs Set vs Dict — lookup complexity?',
            a: '`dict` and `set` lookups are `O(1)` average hash lookups; `list`/`tuple` membership (`x in lst`) is `O(N)` linear scan.',
          },
          {
            q: 'How do Deep Copy (`copy.deepcopy`) and Shallow Copy (`copy.copy`) differ?',
            a: 'Shallow copy duplicates only the outer container; `deepcopy` recursively clones nested objects cleanly.',
          },
        ],
      },
    ],
  },
  {
    key: 'devops',
    title: 'Docker, Kubernetes & CI/CD',
    aliases: [/\b(?:docker|kubernetes|k8s|devops|ci\/cd)\b/i],
    sections: [
      {
        topic: 'Docker Containers & Image Optimization',
        items: [
          {
            q: 'How do Multi-Stage Dockerfiles shrink production images?',
            a: 'Build/compile in stage 1 (`node:20`), then copy only `dist/` and production `node_modules` into a tiny `node:20-alpine` runtime stage — reducing size by 70%+ and removing build tools/attack surface.',
          },
          {
            q: 'Why `COPY package*.json` and `npm ci` BEFORE `COPY . .`?',
            a: 'Docker caches unchanged layers. Copying dependency manifests first reuses cached `npm ci` whenever only app source files edit.',
          },
          {
            q: 'Difference between `CMD` and `ENTRYPOINT`?',
            a: '`ENTRYPOINT` fixes the main executable; `CMD` supplies default flags/args that users can override easily on `docker run`.',
          },
        ],
      },
      {
        topic: 'Kubernetes Architecture & Probes',
        items: [
          {
            q: 'Explain Pod, Deployment, Service, and Ingress in Kubernetes.',
            a: 'Pod wraps 1+ tightly coupled containers; Deployment manages rolling updates & replica counts; Service provides stable virtual IP/DNS load-balancing; Ingress routes external HTTP/HTTPS traffic.',
          },
          {
            q: 'Compare Readiness Probe vs Liveness Probe vs Startup Probe.',
            a: 'Readiness removes an unready Pod from Service traffic temporarily; Liveness restarts a stuck/deadlocked Pod; Startup gives slow-booting apps extra startup grace.',
          },
          {
            q: 'How does Horizontal Pod Autoscaler (HPA) work?',
            a: 'HPA polls `metrics-server` CPU/memory or custom QPS metrics and adjusts ReplicaSet count dynamically between `minReplicas` and `maxReplicas`.',
          },
        ],
      },
      {
        topic: 'CI/CD & Production Hygiene',
        items: [
          {
            q: 'What steps belong in a reliable CI/CD pipeline?',
            a: 'Lint/typecheck -> unit & integration tests -> build image -> vulnerability/secret scan -> deploy to staging -> smoke test -> zero-downtime rolling/blue-green deploy to prod.',
          },
          {
            q: 'Difference between Blue-Green and Canary deployments?',
            a: 'Blue-Green switches 100% traffic cleanly between two identical environments for instant rollback; Canary routes 5% -> 25% -> 100% gradually to validate error rates safely.',
          },
        ],
      },
    ],
  },
  {
    key: 'system_design',
    title: 'System Design & Scalability',
    aliases: [/\b(?:system\s*design|microservices?|scalability|architecture)\b/i],
    sections: [
      {
        topic: 'Traffic, Caching & Load Balancing',
        items: [
          {
            q: 'Where do CDN, Load Balancer, and Redis Cache sit in a scalable architecture?',
            a: 'CDN caches static/edge assets near users; L7 Load Balancers terminate TLS and distribute API traffic cleanly; Redis serves hot reads (`O(1)`) in RAM to shield the primary database.',
          },
          {
            q: 'Explain Cache-Aside vs Write-Through and how to prevent Cache Stampede.',
            a: 'Cache-Aside checks Redis first, loads DB on miss, and sets TTL. Prevent stampedes using randomized TTL jitter, mutex locks per missing key, or background refresh.',
          },
        ],
      },
      {
        topic: 'Database Scaling & Async Queues',
        items: [
          {
            q: 'Read Replicas vs Database Sharding — when to use each?',
            a: 'Add Read Replicas first when reads dominate (`90%+`); shard horizontally across partition keys (e.g., `chatId` or `tenantId`) when write throughput or dataset size exceeds one machine.',
          },
          {
            q: 'Why use Message Queues (Kafka / RabbitMQ) in Microservices?',
            a: 'Queues decouple slow tasks (emails, push notifications, video transcoding) from user requests, smooth traffic bursts cleanly, and support reliable retries + Dead-Letter Queues.',
          },
        ],
      },
      {
        topic: 'Designing Real-Time Chat & Resilience',
        items: [
          {
            q: 'How would you design a WhatsApp-scale real-time chat system?',
            a: 'Stateful WebSocket Gateways mapped via Redis presence store, Kafka/Queue fanout for group messages, DB partitioned by `chatId` using cursor pagination, per-recipient `deliveredAt`/`seenAt` tracking, and S3+CDN for media.',
          },
          {
            q: 'What are Rate Limiting (Token Bucket / Sliding Window) and Circuit Breakers?',
            a: 'Rate Limiting protects APIs from abuse/DDoS using Redis counters; Circuit Breakers fast-fail calls to a struggling downstream dependency instead of exhausting thread pools/connections.',
          },
          {
            q: 'Explain the CAP Theorem in distributed databases.',
            a: 'During a network Partition (`P`), a distributed store must choose between Consistency (`C` — every read sees latest write) or Availability (`A` — every request responds).',
          },
        ],
      },
    ],
  },
  {
    key: 'dsa',
    title: 'DSA & Problem-Solving Patterns',
    aliases: [/\b(?:dsa|data\s*structures?|algorithms?|leetcode)\b/i],
    sections: [
      {
        topic: 'Arrays, Hashing & Two Pointers',
        items: [
          {
            q: 'When do you apply HashMap vs Two Pointers vs Sliding Window?',
            a: 'Use HashMap for `O(1)` frequency/complement lookups (Two Sum, Group Anagrams); Two Pointers on sorted arrays; Sliding Window for contiguous subarray/substring problems (Longest Unique Substring).',
          },
          {
            q: 'Explain Kadane’s Algorithm and Prefix Sums.',
            a: 'Prefix Sums turn repeated subarray sum queries into `O(1)` subtraction (`pref[r] - pref[l-1]`). Kadane’s finds maximum subarray sum in `O(N)` time and `O(1)` space.',
          },
        ],
      },
      {
        topic: 'Trees, Graphs & Traversals',
        items: [
          {
            q: 'Compare BFS vs DFS and their real-world uses.',
            a: 'BFS uses a Queue (`O(V+E)`) to explore level-by-level — ideal for shortest unweighted paths. DFS uses Recursion/Stack (`O(V+E)`) — ideal for cycle detection, topological sort, and backtracking.',
          },
          {
            q: 'How do you find Lowest Common Ancestor (LCA) or validate a BST?',
            a: 'Validate BST recursively by passing valid `(min, max)` bounds down each subtree (`O(N)`). Find LCA by checking left and right subtree hits.',
          },
          {
            q: 'When to use a Heap / Priority Queue?',
            a: 'Top-K elements, Merge K Sorted Lists, or Dijkstra’s shortest weighted path (`O((V+E) log V)`).',
          },
        ],
      },
      {
        topic: 'Dynamic Programming & Big-O Complexity',
        items: [
          {
            q: 'Difference between Memoization (Top-Down) and Tabulation (Bottom-Up DP)?',
            a: 'Memoization caches recursive subproblems in a map/array cleanly; Tabulation fills an iterative DP table avoiding recursion stack overflow and making `O(1)` space optimization easy.',
          },
          {
            q: 'Compare Merge Sort vs Quick Sort complexities.',
            a: 'Merge Sort guarantees `O(N log N)` worst-case and is stable (`O(N)` extra space). Quick Sort averages `O(N log N)` in-place (`O(log N)` stack) with randomized pivot to avoid `O(N^2)`.',
          },
          {
            q: 'How do you approach an unseen DSA problem cleanly in an interview?',
            a: 'Clarify constraints & edge cases -> explain brute force (`O(N^2)`) -> identify bottleneck -> apply HashMap/Sort/Sliding Window/DP -> dry-run sample + state exact Time & Space Big-O.',
          },
        ],
      },
    ],
  },
];

module.exports = { BACKEND_QA_TOPICS };
