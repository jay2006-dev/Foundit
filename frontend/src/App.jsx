import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import DashboardLayout from "./layouts/DashboardLayout";
import LandingPage from "./pages/LandingPage";
import AuthPage from "./pages/AuthPage";
import OverviewPage from "./pages/OverviewPage";
import DiscoverPage from "./pages/DiscoverPage";
import ReportWizardPage from "./pages/ReportWizardPage";
import MatchesPage from "./pages/MatchesPage";
import VerifyPage from "./pages/VerifyPage";
import ClaimsRecoveryPage from "./pages/ClaimsRecoveryPage";
import MessagesPage from "./pages/MessagesPage";
import AgentActivityPage from "./pages/AgentActivityPage";
import NotificationsPage from "./pages/NotificationsPage";
import AISearchPage from "./pages/AISearchPage";
import AdminPage from "./pages/AdminPage";
import ProfilePage from "./pages/ProfilePage";

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<AuthPage />} />
          <Route element={<DashboardLayout />}>
            <Route path="/dashboard" element={<OverviewPage />} />
            <Route path="/discover" element={<DiscoverPage />} />
            <Route path="/my-reports" element={<DiscoverPage mineOnly />} />
            <Route path="/report" element={<ReportWizardPage />} />
            <Route path="/matches" element={<MatchesPage />} />
            <Route path="/verify" element={<VerifyPage />} />
            <Route path="/claims" element={<ClaimsRecoveryPage />} />
            <Route path="/messages" element={<MessagesPage />} />
            <Route path="/ai-search" element={<AISearchPage />} />
            <Route path="/ai-activity" element={<AgentActivityPage />} />
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/admin" element={<AdminPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
