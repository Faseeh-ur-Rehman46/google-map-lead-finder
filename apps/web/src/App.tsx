import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './contexts/AuthContext';
import { DashboardLayout } from './components/layout/DashboardLayout';

// Auth Pages
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';

// App Pages
import { DashboardPage } from './pages/dashboard/DashboardPage';
import { LeadDiscoveryPage } from './pages/discovery/LeadDiscoveryPage';
import { AutomatedSearchesPage } from './pages/discovery/AutomatedSearchesPage';
import { LocationsPage } from './pages/locations/LocationsPage';
import { LeadsCrmPage } from './pages/crm/LeadsCrmPage';
import { LeadDetailsPage } from './pages/crm/LeadDetailsPage';
import { WebsiteAnalysisPage } from './pages/website/WebsiteAnalysisPage';
import { EmailCenterPage } from './pages/email/EmailCenterPage';
import { FollowupsPage } from './pages/email/FollowupsPage';
import { CampaignsPage } from './pages/campaigns/CampaignsPage';
import { AnalyticsPage } from './pages/analytics/AnalyticsPage';
import { TeamPage } from './pages/team/TeamPage';
import { IntegrationsPage } from './pages/integrations/IntegrationsPage';
import { SettingsPage } from './pages/settings/SettingsPage';
import { AuditLogsPage } from './pages/audit/AuditLogsPage';

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs text-slate-500 font-medium">Loading LeadFinder...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
};

export default function App() {
  return (
    <Routes>
      {/* Public Auth Routes */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      {/* Protected Dashboard Shell */}
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="discovery" element={<LeadDiscoveryPage />} />
        <Route path="automated-searches" element={<AutomatedSearchesPage />} />
        <Route path="locations" element={<LocationsPage />} />
        <Route path="crm" element={<LeadsCrmPage />} />
        <Route path="crm/:leadId" element={<LeadDetailsPage />} />
        <Route path="website-analysis" element={<WebsiteAnalysisPage />} />
        <Route path="email-center" element={<EmailCenterPage />} />
        <Route path="followups" element={<FollowupsPage />} />
        <Route path="campaigns" element={<CampaignsPage />} />
        <Route path="analytics" element={<AnalyticsPage />} />
        <Route path="team" element={<TeamPage />} />
        <Route path="integrations" element={<IntegrationsPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="audit-logs" element={<AuditLogsPage />} />
      </Route>

      {/* Catch-all */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
