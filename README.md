# FlatMatch

A mobile-first flatmate matching web app with dating-app energy — swipe cards, likes/passes, mutual matches, lifestyle compatibility scores, and chat encrypted at rest in the browser. Everything runs locally; profile, activity, and messages persist in this browser.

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

- Welcome splash, local passphrase signup/login, and 8-step preference onboarding
- Discover deck with like/pass (buttons + swipe gesture)
- Compatibility % from hobbies, sleep, smoking, drinking, food, cleanliness, and budget
- Matches list when likes are mutual (mock “liked you” set)
- **Chats** — open a thread from Matches / “Say hi”, message bubbles, mock flatmate replies
- Profile view + inline preference editor
- 12 mock flatmate profiles with varied lifestyles

## Local passphrase session

FlatMatch uses a **local passphrase session**, not a server account.

- On first use you set a passphrase (minimum length enforced in the UI)
- The passphrase itself is never stored. A PBKDF2 key-encryption key unwraps the master key; unlock fails closed if unwrap fails
- After a successful unwrap, the session exists in memory only
- Reloading the page locks the app again; profile, match activity, and chat plaintext are not shown until the passphrase is entered
- Editing `localStorage` flags such as `onboardingComplete`, replacing a leftover hash, or deleting `flatmatch_auth_v1` does not unlock the vault
- There is no backend login, no server-side authentication, and no recovery if the passphrase is forgotten besides resetting local app data

Onboarding still runs after signup/login.

## Local encryption at rest

Profile fields, lifestyle preferences, likes/passes/matches, chat metadata, and message **bodies** are encrypted in the browser with the **Web Crypto API** before writing to `localStorage`:

- A user **master key** (AES-KW) is wrapped with a passphrase-derived KEK (PBKDF2) and stored in **IndexedDB** only as ciphertext, not as a live `CryptoKey` or JWK
- Unlocking unwraps that blob to a **non-extractable** `CryptoKey` in memory. Without the passphrase the stored blob cannot decrypt the vault
- If a legacy `flatmatch_master_key_v1` JWK is present, it is read once into memory and deleted from `localStorage` immediately. It is never written back. After the passphrase is entered, the key is wrapped and the memory copy is wiped. Reloading before that unlock fails closed and requires a reset if the key cannot be recovered
- A pre-upgrade live `CryptoKey` in IndexedDB is captured into memory and deleted from disk at startup, before unlock. It is rewritten only as a passphrase-wrapped blob after a successful unlock. Reloading before that unlock fails closed if the key cannot be recovered
- If IndexedDB cannot store the wrapped key, the app fails closed instead of writing key material to `localStorage`
- A missing or corrupt key does not silently mint a replacement that would orphan saved data
- On startup, while the app is still locked, leftover v1/v2 plaintext and any other readable `flatmatch_` records are removed from disk and held in memory only. No live quarantine `CryptoKey` is written to IndexedDB or localStorage. A leftover IndexedDB quarantine key from the previous scheme is captured into memory, used once to recover sealed leftovers in that same session, and then deleted from disk. The locked UI does not decrypt or display quarantined data. After a successful passphrase unlock, in-memory leftovers are migrated into the wrapped vault and the quarantine marker is removed. Reloading before unlock does not restore readable leftovers or a script-usable key; the app fails closed with a reset path
- Each conversation and private record gets its own **AES-GCM** key, wrapped with the master key
- Ciphertext + IV are stored; plaintext is decrypted only in memory after the passphrase session is unlocked
- Message ciphertext is bound to sender id, message id, and match id
- Chat open/send/load also requires the unlocked session and current match membership

This is **local encryption at rest** for a no-backend demo. It is **not** end-to-end encryption: there is no second device and no key exchange with a match. Someone who can run script on this origin after you unlock can still access in-memory plaintext for that session.

## Stack

Vite · React · TypeScript · React Router · Web Crypto · IndexedDB · plain CSS
