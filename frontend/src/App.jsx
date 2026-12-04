import { Route, Routes } from 'react-router-dom'
import ProtectedRoute from './components/ProtectedRoute'
import DashboardLayout from './layouts/DashboardLayout'
import Analytics from './pages/Analytics'
import Dashboard from './pages/Dashboard'
import Evidence from './pages/Evidence'
import LiveMonitoring from './pages/LiveMonitoring'
import Login from './pages/Login'
import NotFound from './pages/NotFound'
import Review from './pages/Review'
import Vehicles from './pages/Vehicles'
import Violations from './pages/Violations'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />

      <Route
        element={
          <ProtectedRoute>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="live" element={<LiveMonitoring />} />
        <Route path="violations" element={<Violations />} />
        <Route path="evidence" element={<Evidence />} />
        <Route path="vehicles" element={<Vehicles />} />
        <Route path="analytics" element={<Analytics />} />
        <Route path="review" element={<Review />} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
