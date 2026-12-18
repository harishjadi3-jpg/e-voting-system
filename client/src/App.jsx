import { Routes, Route, Navigate } from 'react-router-dom';
import Navbar from './components/Navbar.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import LandingPortal from './pages/LandingPortal.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import RequestAdmin from './pages/RequestAdmin.jsx';
import HomeElections from './pages/HomeElections.jsx';
import PreElectionRegister from './pages/PreElectionRegister.jsx';
import ElectionGate from './pages/ElectionGate.jsx';
import VotingBallot from './pages/VotingBallot.jsx';
import ResultsPage from './pages/ResultsPage.jsx';
import AdminDashboard from './pages/AdminDashboard.jsx';
import SuperAdminDashboard from './pages/SuperAdminDashboard.jsx';

export default function App() {
  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:py-8">
        <Routes>
          <Route path="/" element={<LandingPortal />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/request-admin" element={<RequestAdmin />} />
          <Route path="/elections" element={<ProtectedRoute role="user"><HomeElections /></ProtectedRoute>} />
          <Route path="/elections/:id" element={<ProtectedRoute role="user"><PreElectionRegister /></ProtectedRoute>} />
          <Route path="/elections/:id/verify" element={<ProtectedRoute role="user"><ElectionGate /></ProtectedRoute>} />
          <Route path="/elections/:id/vote" element={<ProtectedRoute role="user"><VotingBallot /></ProtectedRoute>} />
          <Route path="/elections/:id/results" element={<ProtectedRoute><ResultsPage /></ProtectedRoute>} />
          <Route path="/admin" element={<ProtectedRoute role="admin"><AdminDashboard /></ProtectedRoute>} />
          <Route path="/super-admin" element={<ProtectedRoute role="super_admin"><SuperAdminDashboard /></ProtectedRoute>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}
