/**
 * @file Modular topic-wise interview Q&A bank for Frontend technologies
 * (React, Next.js, TypeScript, JavaScript, HTML & CSS), formatted for ChatGPT-style output.
 */

const FRONTEND_QA_TOPICS = [
  {
    key: 'nextjs',
    title: 'Next.js',
    aliases: [/\bnext(?:\.?js)\b/i],
    sections: [
      {
        topic: 'Rendering Strategies (SSR, SSG, ISR, CSR)',
        items: [
          {
            q: 'What is the difference between CSR, SSR, SSG, and ISR in Next.js?',
            a: 'CSR renders in the browser after JS loads. SSR generates HTML on the server per request. SSG pre-renders HTML at build time, while ISR updates static pages in the background after a `revalidate` interval.',
          },
          {
            q: 'When should you choose SSR vs SSG in production?',
            a: 'Use SSG/ISR for blogs, landing pages, and product catalogs where SEO and CDN speed matter; use SSR for personalized dashboards or real-time pricing that must be computed per request.',
          },
        ],
      },
      {
        topic: 'App Router: Server vs Client Components',
        items: [
          {
            q: 'What are React Server Components (RSC) in Next.js App Router?',
            a: 'Components in `app/` are Server Components by default — they run only on the server, can query databases directly, and send zero client JS bundle. Add `"use client"` only when hooks (`useState`, `useEffect`) or DOM events are needed.',
          },
          {
            q: 'Can a Server Component import a Client Component, and vice versa?',
            a: 'A Server Component can import a Client Component, but a Client Component cannot directly import a Server Component — instead pass Server Components as `children` or props.',
          },
        ],
      },
      {
        topic: 'Routing, Caching & Optimization',
        items: [
          {
            q: 'How does Next.js Middleware work?',
            a: 'Middleware runs at the Edge BEFORE a request completes, letting you verify auth cookies, redirect/rewrite URLs, or inject headers cleanly.',
          },
          {
            q: 'How do `next/image` and `next/font` improve Core Web Vitals?',
            a: '`next/image` serves responsive WebP/AVIF formats with lazy loading and reserves dimensions to prevent CLS layout shift; `next/font` self-hosts fonts at build time.',
          },
          {
            q: 'What are Server Actions in Next.js?',
            a: 'Async functions marked `"use server"` that execute securely on the server when invoked from forms or client handlers, eliminating manual boilerplate REST endpoints for mutations.',
          },
        ],
      },
    ],
  },
  {
    key: 'react',
    title: 'React.js',
    aliases: [/\breact(?:\.?js)?\b/i, /\breast\b/i],
    sections: [
      {
        topic: 'Core Fundamentals & Virtual DOM',
        items: [
          {
            q: 'What is the Virtual DOM and how does React Reconciliation (Fiber) work?',
            a: 'The Virtual DOM is a lightweight JS tree representing the UI. When state changes, React diffs the new tree against the previous one; React Fiber splits work into interruptible priority units so high-priority interactions stay smooth and only changed DOM nodes mutate.',
          },
          {
            q: 'Why are stable `key` props required in lists, and why avoid array index keys?',
            a: '`key` helps React match each element across renders. Using array indexes causes state mix-ups and broken animations when items are inserted, deleted, or reordered — always use a unique DB ID.',
          },
          {
            q: 'What is the difference between Props and State?',
            a: 'Props are read-only inputs passed down from a parent component. State is mutable data owned internally by a component whose updates (`setState`) trigger re-renders.',
          },
        ],
      },
      {
        topic: 'React Hooks Deep Dive',
        items: [
          {
            q: 'How does `useState` batching and functional updates work?',
            a: 'React 18 automatically batches multiple `setState` calls inside events, timers, and promises into one render. When the next state depends on the previous value, always use functional updates (`setCount((prev) => prev + 1)`) to avoid stale state.',
            code: 'setCount((prev) => prev + 1); // safe under rapid clicks / async callbacks',
          },
          {
            q: 'Explain `useEffect` lifecycle, cleanup function, and stale closures.',
            a: '`useEffect` runs after paint whenever listed dependencies change. Returning a cleanup function cancels subscriptions, timers, or Socket listeners before the next run or unmount. Omitting used dependencies creates stale closures referencing old state.',
            code: 'useEffect(() => {\n  const timer = setInterval(tick, 1000);\n  return () => clearInterval(timer); // prevents memory leaks\n}, [tick]);',
          },
          {
            q: 'What is the difference between `useMemo` and `useCallback`?',
            a: '`useMemo(() => compute(a), [a])` caches the computed *result value*; `useCallback((x) => fn(x), [dep])` caches the *function reference* itself so `React.memo` child components do not re-render unnecessarily.',
          },
          {
            q: 'When should you use `useRef` instead of `useState`?',
            a: 'Use `useRef` to hold mutable values across renders WITHOUT triggering a re-render (e.g., DOM refs, previous values, timer IDs, WebRTC peer maps, or `AbortController` instances).',
          },
          {
            q: 'What are Custom Hooks and why do teams use them?',
            a: 'Custom hooks (like `useChatStore` or `useAiChat`) encapsulate stateful logic, effects, and API calls into reusable functions starting with `use`, keeping UI components clean and focused.',
          },
        ],
      },
      {
        topic: 'State Management & Forms',
        items: [
          {
            q: 'Controlled vs Uncontrolled Components in React forms?',
            a: 'Controlled inputs keep their `value` in React state (`onChange`) enabling live validation and conditional submit buttons. Uncontrolled inputs rely on DOM `ref`s (`ref.current.value`), useful for file inputs (`<input type="file">`) or huge forms.',
          },
          {
            q: 'When do you use Context API vs Redux Toolkit / Zustand?',
            a: 'Context API is great for low-frequency shared state (Auth user, Theme, Locale) — avoid putting fast-changing values inside one giant Context because every consumer re-renders. Use Zustand/Redux Toolkit for complex app state with selector subscriptions.',
          },
          {
            q: 'What is Lifting State Up and how do you avoid Prop Drilling?',
            a: 'Moving shared state to the closest common parent keeps sibling components in sync. Deep prop drilling can be solved cleanly via Component Composition (`children`), Custom Hooks, or scoped Contexts.',
          },
        ],
      },
      {
        topic: 'Performance & Rendering Optimization',
        items: [
          {
            q: 'How do you prevent unnecessary re-renders in a large React app?',
            a: 'Keep state local to where it is used, split contexts (data vs actions), wrap pure heavy rows in `React.memo` with `useCallback` handlers, memoize sorted/filtered arrays with `useMemo`, and virtualize 1,000+ item lists.',
          },
          {
            q: 'How does Code Splitting with `React.lazy` and `Suspense` improve load time?',
            a: '`React.lazy(() => import("./Modal"))` splits secondary screens/modals into separate JS chunks downloaded only when opened, keeping initial bundle size small.',
          },
        ],
      },
      {
        topic: 'Architecture, Error Handling & Real-World Scenarios',
        items: [
          {
            q: 'How do Error Boundaries work in React and what do they NOT catch?',
            a: 'Error Boundaries (`componentDidCatch` / `getDerivedStateFromError`) catch render/lifecycle errors in child trees and show a fallback UI. They do NOT catch async event-handler/fetch errors — handle those with `try/catch` + error states.',
          },
          {
            q: 'How do you fix API race conditions when a user switches chats or types fast in search?',
            a: 'Use an `AbortController` in `useEffect` cleanup (or ignore stale responses via a request counter/cleanup flag) so an older slow response never overwrites newer state.',
            code: 'useEffect(() => {\n  const ac = new AbortController();\n  fetch(`/api/chats/${chatId}`, { signal: ac.signal }).then(...);\n  return () => ac.abort();\n}, [chatId]);',
          },
        ],
      },
    ],
  },
  {
    key: 'typescript',
    title: 'TypeScript',
    aliases: [/\b(?:typescript|ts)\b/i],
    sections: [
      {
        topic: 'Type System Core (`type` vs `interface`, `unknown` vs `any`)',
        items: [
          {
            q: 'What is the difference between `interface` and `type`?',
            a: '`interface` supports declaration merging and OOP `extends` cleanly; `type` is required for union types (`A | B`), tuples, mapped types, and conditional types.',
          },
          {
            q: 'Why prefer `unknown` over `any`?',
            a: '`any` disables type checking completely and leaks runtime bugs. `unknown` forces you to narrow the type (`typeof`, `instanceof`, Zod schema) before using properties or calling methods.',
          },
          {
            q: 'Explain Structural Typing (Duck Typing) in TypeScript.',
            a: 'Two types are compatible if their shapes match, even without sharing an explicit `implements` keyword.',
          },
        ],
      },
      {
        topic: 'Generics & Utility Types',
        items: [
          {
            q: 'How do Generics make API helpers safer?',
            a: 'Generics preserve input-to-output type relationships, e.g., `async function apiGet<T>(url: string): Promise<T>` gives full autocomplete on the returned JSON.',
          },
          {
            q: 'Explain `Partial<T>`, `Pick<T, K>`, `Omit<T, K>`, and `Record<K, V>`.',
            a: '`Partial` makes fields optional (PATCH payloads), `Pick`/`Omit` include or exclude keys cleanly (e.g., omitting `password`), and `Record<K, V>` types key-value maps.',
          },
        ],
      },
      {
        topic: 'Type Narrowing & Discriminated Unions',
        items: [
          {
            q: 'What is a Discriminated Union and exhaustiveness checking (`never`)?',
            a: 'A union sharing a literal tag property (like `status: "loading" | "success" | "error"`). Switching on `status` narrows each branch and assigning default to `never` guarantees compile-time error if a new status is added.',
          },
          {
            q: 'How do Custom Type Guards (`x is Foo`) work?',
            a: 'A predicate function returning `val is User` tells TypeScript the variable is narrowed to `User` inside the `if` block.',
          },
          {
            q: 'How do you type React `useState` and `onChange` events cleanly?',
            a: '`useState<User | null>(null)` types nullable objects, and `React.ChangeEvent<HTMLInputElement>` types input handlers accurately.',
          },
        ],
      },
    ],
  },
  {
    key: 'javascript',
    title: 'JavaScript (ES6+)',
    aliases: [/\b(?:javascript|js|ecmascript)\b/i],
    sections: [
      {
        topic: 'Execution Context, Hoisting & Closures',
        items: [
          {
            q: 'Explain Hoisting and the Temporal Dead Zone (TDZ) for `var`, `let`, and `const`.',
            a: '`var` is function-scoped and hoisted initialized as `undefined`. `let`/`const` are block-scoped and hoisted into the TDZ — accessing them before their declaration throws a `ReferenceError`.',
          },
          {
            q: 'What is a Closure and name two real-world uses?',
            a: 'A closure is a function retaining access to variables from its outer lexical scope even after the outer function returns. Used in debouncing/throttling, data privacy, currying, and React hooks.',
          },
          {
            q: 'What is the difference between `==` and `===`?',
            a: '`==` performs implicit type coercion (`"5" == 5` is `true`); `===` checks strict value + type equality (`"5" === 5` is `false`).',
          },
        ],
      },
      {
        topic: 'Event Loop & Async JavaScript',
        items: [
          {
            q: 'Explain Call Stack, Microtask Queue, and Macrotask Queue execution order.',
            a: 'Synchronous code runs on the Call Stack first. After each stack finishes, ALL Microtasks (`Promise.then`, `queueMicrotask`, `await` continuations) drain completely BEFORE the next Macrotask (`setTimeout`, `setInterval`) runs.',
            code: 'console.log("1");\nsetTimeout(() => console.log("4"), 0);\nPromise.resolve().then(() => console.log("3"));\nconsole.log("2"); // Output: 1, 2, 3, 4',
          },
          {
            q: 'Compare `Promise.all`, `Promise.allSettled`, `Promise.race`, and `Promise.any`.',
            a: '`Promise.all` fails fast on first rejection; `allSettled` waits for every outcome (`fulfilled`/`rejected`); `race` settles with the fastest promise; `any` resolves with the first *fulfilled* promise.',
          },
        ],
      },
      {
        topic: '`this`, Prototypes & `call / apply / bind`',
        items: [
          {
            q: 'How does `this` behave in regular functions vs Arrow functions?',
            a: 'Regular functions bind `this` dynamically based on *how* they are called. Arrow functions have no own `this` — they lexically inherit `this` from the enclosing scope.',
          },
          {
            q: 'Difference between `call`, `apply`, and `bind`?',
            a: '`call(ctx, a, b)` invokes immediately with comma-separated args; `apply(ctx, [a, b])` takes an args array; `bind(ctx)` returns a new permanently bound function to invoke later.',
          },
        ],
      },
      {
        topic: 'Browser Performance & Utility Patterns',
        items: [
          {
            q: 'Explain Debouncing vs Throttling with chat/UI examples.',
            a: 'Debounce waits until user stops triggering an event for N ms (e.g., search input, typing stop timer). Throttle limits execution to once every N ms (e.g., scroll tracking, resize handlers).',
          },
          {
            q: 'What is Event Delegation and why is it faster?',
            a: 'Attaching ONE event listener on a parent container and checking `e.target.closest(...)` relies on event bubbling, saving memory on dynamic lists.',
          },
          {
            q: 'Shallow Copy vs Deep Copy (`structuredClone`)?',
            a: '`{ ...obj }` and `Object.assign` only copy top-level keys (nested objects stay shared references). Use `structuredClone(obj)` for safe deep clones including Dates, Maps, and nested arrays.',
          },
        ],
      },
    ],
  },
  {
    key: 'html_css',
    title: 'HTML5 & CSS3',
    aliases: [/\b(?:html5?|css3?|tailwind)\b/i],
    sections: [
      {
        topic: 'Semantic HTML & Accessibility',
        items: [
          {
            q: 'Why use Semantic HTML tags (`<header>`, `<main>`, `<nav>`, `<article>`) instead of `<div>`?',
            a: 'Semantic tags give screen readers keyboard landmarks (`a11y`), improve SEO indexing, and keep code self-documenting.',
          },
          {
            q: 'Difference between `defer` and `async` script loading attributes?',
            a: '`async` downloads in parallel and interrupts HTML parsing immediately to run in arrival order. `defer` downloads in parallel and waits cleanly until HTML parsing finishes in document order.',
          },
        ],
      },
      {
        topic: 'CSS Box Model, Specificity & Positioning',
        items: [
          {
            q: 'Explain `box-sizing: border-box` vs `content-box`.',
            a: 'With `content-box` (default), `padding` and `border` add onto `width`. With `border-box`, declared `width` includes content + padding + border cleanly.',
          },
          {
            q: 'Compare CSS `relative`, `absolute`, `fixed`, and `sticky` positioning.',
            a: '`relative` offsets from its normal spot and acts as anchor; `absolute` positions relative to nearest positioned ancestor; `fixed` sticks to viewport; `sticky` toggles between relative and fixed at a scroll threshold.',
          },
          {
            q: 'How does CSS Specificity calculate priority?',
            a: 'Inline style `(1000)` > ID `#id` `(100)` > Class/pseudo-class `.btn:hover` `(10)` > Element `div` `(1)`. Prefer low-specificity utility/class selectors over `!important`.',
          },
        ],
      },
      {
        topic: 'Flexbox, CSS Grid & Responsive Layouts',
        items: [
          {
            q: 'When should you choose Flexbox vs CSS Grid?',
            a: 'Flexbox excels at 1D single-axis rows/columns (headers, composer bars, navbars). CSS Grid excels at 2D layouts with explicit rows and columns.',
          },
          {
            q: 'Why does scrolling break inside a Flexbox child unless `min-height: 0` is set?',
            a: 'Flex items default to `min-height: auto`, refusing to shrink below content height. Setting `min-height: 0` + `overflow-y: auto` ensures the chat message list scrolls independently inside the viewport.',
          },
          {
            q: 'Difference between `em`, `rem`, `vw/vh`, and `%` units?',
            a: '`rem` scales relative to root `<html>` font-size (consistent spacing/typography); `em` scales relative to parent font-size; `%` relates to parent dimension; `vw/vh` scale with viewport size.',
          },
        ],
      },
    ],
  },
];

module.exports = { FRONTEND_QA_TOPICS };
