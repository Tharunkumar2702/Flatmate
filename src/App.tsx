import type { ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useApp } from './context/AppContext'
import { ChatThread } from './pages/ChatThread'
import { Chats } from './pages/Chats'
import { Discover } from './pages/Discover'
import { Matches } from './pages/Matches'
import { Onboarding } from './pages/Onboarding'
import { Profile } from './pages/Profile'
import { Welcome } from './pages/Welcome'

function RequireOnboarding({ children }: { children: ReactNode }) {
  const { state } = useApp()
  if (!state.onboardingComplete || !state.profile) {
    return <Navigate to="/onboarding" replace />
  }
  return children
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Welcome />} />
      <Route path="/onboarding" element={<Onboarding />} />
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
        path="/profile"
        element={
          <RequireOnboarding>
            <Profile />
          </RequireOnboarding>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
