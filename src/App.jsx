import './App.css'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext.jsx'
import { Toaster } from './components/ui/sonner.jsx'
import BackendStatus from './components/BackendStatus.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import Login from './pages/Login.jsx'
import Register from './pages/Register.jsx'
import SetPassword from './pages/SetPassword.jsx'
import ForgotPassword from './pages/ForgotPassword.jsx'
import ResetPassword from './pages/ResetPassword.jsx'
import Onboarding from './pages/Onboarding.jsx'
import AdminDashboard from './pages/AdminDashboard.jsx'
import FinanceDashboard from './pages/FinanceDashboard.jsx'
import UserDashboard from './pages/UserDashboard.jsx'
import SecretaryDashboard from './pages/SecretaryDashboard.jsx'
import GuarantorRequest from './pages/GuarantorRequest.jsx'
import DashboardRedirect from './routes/DashboardRedirect.jsx'
import ProtectedRoute from './routes/ProtectedRoute.jsx'
import PublicRoute from './routes/PublicRoute.jsx'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: (failureCount, error) => {
        if ([401, 403, 429].includes(error?.status)) return false
        return failureCount < 2
      },
      staleTime: 60 * 1000,
      gcTime: 10 * 60 * 1000,
    },
  },
})

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<ProtectedRoute element={<DashboardRedirect />} />} />
              <Route path="/login" element={<PublicRoute element={<Login />} />} />
              <Route path="/register" element={<PublicRoute element={<Register />} />} />
              <Route path="/forgot-password" element={<PublicRoute element={<ForgotPassword />} />} />
              <Route path="/reset-password" element={<PublicRoute element={<ResetPassword />} />} />
              <Route
                path="/onboarding"
                element={
                  <ProtectedRoute
                    allowedRoles={['PENDING', 'MEMBER', 'EMPLOYEE']}
                    element={<Onboarding />}
                  />
                }
              />
              <Route path="/set-password" element={<PublicRoute element={<SetPassword />} />} />
              <Route path="/guarantor-request/:token" element={<GuarantorRequest />} />
              <Route
                path="/dashboard"
                element={<ProtectedRoute element={<DashboardRedirect />} />}
              />
              <Route
                path="/dashboard/admin/*"
                element={
                  <ProtectedRoute
                    allowedRoles={['ADMIN', 'SUPERADMIN']}
                    element={<AdminDashboard />}
                  />
                }
              />
              <Route
                path="/dashboard/finance/*"
                element={
                  <ProtectedRoute
                    allowedRoles={['FINANCE']}
                    element={<FinanceDashboard />}
                  />
                }
              />
              <Route
                path="/dashboard/secretary/*"
                element={<ProtectedRoute allowedRoles={['SECRETARY']} element={<SecretaryDashboard />} />}
              />
              <Route
                path="/dashboard/user/*"
                element={
                  <ProtectedRoute
                    allowedRoles={['MEMBER', 'EMPLOYEE']}
                    element={<UserDashboard />}
                  />
                }
              />
              <Route
                path="/dashboard/*"
                element={<ProtectedRoute element={<DashboardRedirect />} />}
              />
              <Route path="*" element={<Navigate to="/login" replace />} />
            </Routes>
            <BackendStatus />
            <Toaster position="top-right" richColors />
          </BrowserRouter>
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  )
}
