import { useEffect } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router'
import { takeReturn } from '@/lib/after-login'
import { AppShell } from '@/components/layout/AppShell'
import { Toaster } from '@/components/ui/Toaster'
import { UpdatePrompt } from '@/components/layout/UpdatePrompt'
import { createQueryClient } from '@/lib/query-client'
import { AuthProvider } from '@/features/auth/AuthProvider'
import { useAuth } from '@/features/auth/auth-context'
import { LoginPage } from '@/features/auth/LoginPage'
import { TodayPage } from '@/features/today/TodayPage'
import { SchedulePage } from '@/features/schedule/SchedulePage'
import { TasksPage } from '@/features/tasks/TasksPage'
import { GymPage } from '@/features/gym/GymPage'
import { WorkoutPage } from '@/features/gym/WorkoutPage'
import { WorkoutSummary } from '@/features/gym/WorkoutSummary'
import { RoutinesPage } from '@/features/gym/RoutinesPage'
import { HistoryPage, SessionDetailPage } from '@/features/gym/HistoryPage'
import { ProgressPage } from '@/features/gym/ProgressPage'
import { MoneyPage } from '@/features/money/MoneyPage'
import { SettingsLayout } from '@/features/settings/SettingsLayout'
import { SettingsIndex } from '@/features/settings/SettingsIndex'
import { AccountPage } from '@/features/settings/AccountPage'
import { PreferencesPage } from '@/features/settings/PreferencesPage'
import { AppearancePage } from '@/features/settings/AppearancePage'
import { GymSettingsPage } from '@/features/settings/GymSettingsPage'
import { ArchivedPage } from '@/features/settings/ArchivedPage'
import { ExportPage } from '@/features/settings/ExportPage'
import { ImportPage } from '@/features/settings/ImportPage'
import { ConnectionsPage } from '@/features/settings/ConnectionsPage'
import { HelpPage } from '@/features/settings/HelpPage'
import { ShortcutsPage } from '@/features/settings/ShortcutsPage'
import { ConsentPage } from '@/features/oauth/ConsentPage'

const queryClient = createQueryClient()

/**
 * Decide entre login y app.
 *
 * Va acá y no en cada ruta a propósito: la sesión se pregunta una sola vez y
 * ninguna pantalla de adentro tiene que acordarse de comprobarla. Lo que de
 * verdad protege los datos igual no es esto, es RLS en la base.
 */
function Rutas() {
  const { session, loading } = useAuth()

  // Mientras se restaura la sesión guardada no se muestra ninguna de las dos:
  // enseñar el login medio segundo y cambiarlo se ve como un error.
  if (loading) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <p className="text-sm text-ink-muted">Cargando…</p>
      </div>
    )
  }

  if (!session) return <LoginPage />

  return (
    <>
      <VolverTrasLogin />
      <Routes>
        {/* La pantalla de permiso del MCP (D39) va sin la cáscara: es una decisión, no un área. */}
        <Route path="oauth/consent" element={<ConsentPage />} />
        <Route element={<AppShell />}>
          <Route index element={<TodayPage />} />
          <Route path="schedule" element={<SchedulePage />} />
          <Route path="tasks" element={<TasksPage />} />
          <Route path="gym" element={<GymPage />} />
          <Route path="gym/session/:workoutId" element={<WorkoutPage />} />
          <Route path="gym/session/:workoutId/summary" element={<WorkoutSummary />} />
          <Route path="gym/routines" element={<RoutinesPage />} />
          <Route path="gym/history" element={<HistoryPage />} />
          <Route path="gym/history/:workoutId" element={<SessionDetailPage />} />
          <Route path="gym/progress" element={<ProgressPage />} />
          <Route path="money" element={<MoneyPage />} />
          <Route path="settings" element={<SettingsLayout />}>
            <Route index element={<SettingsIndex />} />
            <Route path="account" element={<AccountPage />} />
            <Route path="preferences" element={<PreferencesPage />} />
            <Route path="appearance" element={<AppearancePage />} />
            <Route path="gym" element={<GymSettingsPage />} />
            <Route path="shortcuts" element={<ShortcutsPage />} />
            <Route path="help" element={<HelpPage />} />
            <Route path="archived" element={<ArchivedPage />} />
            <Route path="connections" element={<ConnectionsPage />} />
            <Route path="import" element={<ImportPage />} />
            <Route path="export" element={<ExportPage />} />
            {/* Borrar la cuenta vive en Cuenta desde Ajustes v2. */}
            <Route path="delete-account" element={<Navigate to="/settings/account" replace />} />
            <Route path="*" element={<Navigate to="/settings" replace />} />
          </Route>
          {/* Cualquier otra cosa vuelve a Hoy: con tan pocas rutas fijas, una
              pantalla de "no encontrado" sería más ruido que ayuda. */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </>
  )
}

/**
 * Si antes de ir a Google se anotó una pantalla que necesitaba la sesión (la
 * de permiso del MCP), al volver se va a ella una vez (`lib/after-login.ts`).
 */
function VolverTrasLogin() {
  const navigate = useNavigate()
  useEffect(() => {
    const ruta = takeReturn()
    if (ruta) void navigate(ruta, { replace: true })
  }, [navigate])
  return null
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <Rutas />
        </AuthProvider>
        <Toaster />
        <UpdatePrompt />
      </BrowserRouter>
    </QueryClientProvider>
  )
}
