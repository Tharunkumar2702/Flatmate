import type { ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useApp } from './context/AppContext'
import { Auth } from './pages/Auth'
import { Call } from './pages/Call'
import { ChatThread } from './pages/ChatThread'
import { Chats } from './pages/Chats'
import { Discover } from './pages/Discover'
import { Matches } from './pages/Matches'
import { Onboarding } from './pages/Onboarding'
import { Premium } from './pages/Premium'
import { Profile } from './pages/Profile'
import { Welcome } from './pages/Welcome'

function RequireSession({ children }: { children: ReactNode }) {
  const { sessionUnlocked, chatReady } = useApp()
  if (!sessionUnlocked || !chatReady) {
    return <Navigate to="/login" replace />
  }
  return children
}

function RequireOnboarding({ children }: { children: ReactNode }) {
  const { sessionUnlocked, chatReady, state } = useApp()
  if (!sessionUnlocked || !chatReady) {
    return <Navigate to="/login" replace />
  }
  if (!state.onboardingComplete || !state.profile) {
    return <Navigate to="/onboarding" replace />
  }
  return children
}

export default function App() {
  const {
    storageReady,
    keyError,
    persistError,
    clearPersistError,
    resetApp,
    incomingLikeNotice,
    dismissIncomingLikeNotice,
  } = useApp()

  if (!storageReady) {
    return (
      <div className="app-shell">
        <main className="app-main no-nav safe-top-pad">
          <div className="empty-state" role="status">
            <span className="loader" aria-hidden="true" />
            <h2>Loading</h2>
            <p>Checking local session…</p>
          </div>
        </main>
      </div>
    )
  }

  if (keyError) {
    return (
      <div className="app-shell">
        <main className="app-main no-nav safe-top-pad">
          <div className="empty-state">
            <h2>Cannot unlock local data</h2>
            <p>{keyError}</p>
            <button
              type="button"
              className="btn btn-danger-ghost"
              onClick={() => {
                if (
                  window.confirm(
                    'Reset profile, likes, matches, passphrase, and the stored encryption key on this device?',
                  )
                ) {
                  void resetApp()
                }
              }}
            >
              Reset app data
            </button>
          </div>
        </main>
      </div>
    )
  }

  return (
    <>
      {persistError || incomingLikeNotice ? (
        <div className="app-banners">
          {persistError ? (
            <div className="app-banner is-error" role="alert">
              <p>{persistError}</p>
              <button type="button" onClick={clearPersistError}>
                Dismiss
              </button>
            </div>
          ) : null}
          {incomingLikeNotice ? (
            <div className="app-banner" role="status">
              <p>{incomingLikeNotice.name} liked you. Like back from Matches.</p>
              <button type="button" onClick={dismissIncomingLikeNotice}>
                Dismiss
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
      <Routes>
        <Route path="/" element={<Welcome />} />
        <Route path="/signup" element={<Auth mode="signup" />} />
        <Route path="/login" element={<Auth mode="login" />} />
        <Route
          path="/onboarding"
          element={
            <RequireSession>
              <Onboarding />
            </RequireSession>
          }
        />
        <Route
          path="/discover"
          element={
            <RequireOnboarding>
              <Discover />
            </RequireOnboarding>
          }
        />
        <Route
          path="/matches"
          element={
            <RequireOnboarding>
              <Matches />
            </RequireOnboarding>
          }
        />
        <Route
          path="/chats"
          element={
            <RequireOnboarding>
              <Chats />
            </RequireOnboarding>
          }
        />
        <Route
          path="/chat/:matchId"
          element={
            <RequireOnboarding>
              <ChatThread />
            </RequireOnboarding>
          }
        />
        <Route
          path="/call/:matchId"
          element={
            <RequireOnboarding>
              <Call />
            </RequireOnboarding>
          }
        />
        <Route
          path="/premium"
          element={
            <RequireOnboarding>
              <Premium />
            </RequireOnboarding>
          }
        />
        <Route
          path="/profile"
          element={
            <RequireOnboarding>
              <Profile />
            </RequireOnboarding>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  )
}
