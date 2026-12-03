import { AlertTriangle, BarChart3, Car, ClipboardCheck, Image, Video } from 'lucide-react'
import { Route, Routes } from 'react-router-dom'
import PlaceholderPage from './components/PlaceholderPage'
import ProtectedRoute from './components/ProtectedRoute'
import DashboardLayout from './layouts/DashboardLayout'
import Dashboard from './pages/Dashboard'
import Login from './pages/Login'
import NotFound from './pages/NotFound'

const MODULES = {
  live: {
    icon: Video,
    title: 'Live Monitoring',
    phase: 'Phase 2',
    summary:
      'Upload recorded traffic video or connect a camera, watch YOLO11 detections and ByteTrack IDs in real time, and receive verified violation alerts over WebSocket.',
    capabilities: [
      'Drag-and-drop traffic video upload with validation and size limits',
      'YOLO11 detection overlay: boxes, class labels and confidence',
      'ByteTrack persistent vehicle IDs and movement trails',
      'Live FPS, processed-frame progress and start/stop controls',
      'WebSocket alerts for multi-frame confirmed events',
    ],
  },
  violations: {
    icon: AlertTriangle,
    title: 'Violation Management',
    phase: 'Phase 4 – 7',
    summary:
      'Search, filter and inspect potential violations produced by the detection engines. Every record is backed by temporal evidence and remains pending until human review.',
    capabilities: [
      'Server-side pagination and filters: date, type, plate, status',
      'Confidence, observation count and verification status columns',
      'Evidence preview drawer with plate crop and video clip',
      'Duplicate-event suppression per tracking ID and violation type',
      'Role-restricted review actions with audit history',
    ],
  },
  evidence: {
    icon: Image,
    title: 'Evidence Gallery',
    phase: 'Phase 6',
    summary:
      'Inspect the best-quality frame selected for each event, the number-plate crop, a short clip where available, and the SHA-256 integrity hash.',
    capabilities: [
      'Best-frame selection by sharpness, size and detection confidence',
      'Number-plate crop with preprocessing and OCR confidence',
      'Short MP4 evidence clips around the crossing/event moment',
      'SHA-256 hashes to detect post-capture tampering',
      'Restricted evidence access by role and retention policy',
    ],
  },
  vehicles: {
    icon: Car,
    title: 'Vehicle Records',
    phase: 'Phase 2 – 6',
    summary:
      'Browse tracked vehicles, their recognised Indian registration numbers, detection spans and related violation history.',
    capabilities: [
      'Track ID, vehicle type and registration number search',
      'First/last detected timestamps and camera source',
      'Related violations with confidence and review status',
      'Unrecognized plates routed for manual review',
      'Plate validation against Indian registration formats',
    ],
  },
  analytics: {
    icon: BarChart3,
    title: 'Analytics & Research',
    phase: 'Phase 5 – 8',
    summary:
      'Real, database-derived trends and the research comparison between single-frame detection and the proposed multi-frame verification engine.',
    capabilities: [
      'Daily, weekly and monthly violation trends',
      'Category distribution and camera hotspots',
      'Precision, recall, F1 and false-positive comparison',
      'Duplicate-event count and verification latency',
      'Processing FPS and model performance charts',
    ],
  },
  review: {
    icon: ClipboardCheck,
    title: 'Review Panel',
    phase: 'Phase 7 – 8',
    summary:
      'Authorised reviewers inspect evidence, verify or reject potential violations, add comments and preserve a complete audit trail.',
    capabilities: [
      'Verify, reject or request re-check with mandatory comments',
      'Original evidence and temporal observations side by side',
      'Immutable previous/new status history per reviewer',
      'Pending-review queue ordered by confidence and age',
      'No automatic fines or legal conclusions',
    ],
  },
}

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
        {Object.entries(MODULES).map(([path, props]) => (
          <Route key={path} path={path} element={<PlaceholderPage {...props} />} />
        ))}
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
