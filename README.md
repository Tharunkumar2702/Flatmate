# FlatMatch

A mobile-first flatmate matching web app with dating-app energy — swipe cards, likes/passes, mutual matches, lifestyle compatibility scores, and encrypted chat. Everything runs in the browser; profile, activity, and messages persist in `localStorage`.

## Run locally

```bash
npm install
npm run dev
```

Open the URL Vite prints (usually `http://localhost:5173`).

## Build

```bash
npm run build
npm run preview
```

## What’s included

- Welcome splash and 8-step preference onboarding
- Discover deck with like/pass (buttons + swipe gesture)
- Compatibility % from hobbies, sleep, smoking, drinking, food, cleanliness, and budget
- Matches list when likes are mutual (mock “liked you” set)
- **Chats** — open a thread from Matches / “Say hi”, message bubbles, mock flatmate replies
- Profile view + inline preference editor
- 12 mock flatmate profiles with varied lifestyles

## End-to-end encryption (at rest)

Message **bodies** are encrypted in the browser with the **Web Crypto API** before writing to `localStorage`:

- A user **master key** (AES-KW) is created on first use and stored as a JWK
- Each conversation gets its own **AES-GCM** key, wrapped with the master key
- Ciphertext + IV are stored; plaintext is decrypted only in memory for display

This is credible **client-side E2E at rest** for a no-backend demo. It is **not** multi-device Signal Protocol / double-ratchet messaging — that would need a server and key exchange between devices.

## Stack

Vite · React · TypeScript · React Router · Web Crypto · plain CSS
