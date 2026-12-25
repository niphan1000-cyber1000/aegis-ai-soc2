import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ComplianceProvider } from './context/ComplianceContext';
import { RcaProvider } from './context/RcaContext';
import { AppShell } from './components/AppShell';
import { AegisCopilotDrawer } from './components/AegisCopilotDrawer';
import { OverviewPage } from './pages/OverviewPage';
import { TrustServicesPage } from './pages/TrustServicesPage';
import { ControlLibraryPage } from './pages/ControlLibraryPage';
import { EvidenceVaultPage } from './pages/EvidenceVaultPage';
import { GapAnalysisPage } from './pages/GapAnalysisPage';
import { IncidentsPage } from './pages/IncidentsPage';
import { IncidentRcaPage } from './pages/IncidentRcaPage';
import { RiskRegisterPage } from './pages/RiskRegisterPage';
import { PolicyGeneratorPage } from './pages/PolicyGeneratorPage';
import { AuditTimelinePage } from './pages/AuditTimelinePage';
import { ReportCenterPage } from './pages/ReportCenterPage';
import { SettingsPage } from './pages/SettingsPage';

export default function App() {
  return (
    <ComplianceProvider>
      <RcaProvider>
        <HashRouter>
          <AppShell>
            <Routes>
              <Route path="/" element={<OverviewPage />} />
              <Route path="/trust-services" element={<TrustServicesPage />} />
              <Route path="/controls" element={<ControlLibraryPage />} />
              <Route path="/evidence" element={<EvidenceVaultPage />} />
              <Route path="/incidents" element={<IncidentsPage />} />
              <Route path="/incidents/:id/rca" element={<IncidentRcaPage />} />
              <Route path="/gap-analysis" element={<GapAnalysisPage />} />
              <Route path="/risks" element={<RiskRegisterPage />} />
              <Route path="/policies" element={<PolicyGeneratorPage />} />
              <Route path="/timeline" element={<AuditTimelinePage />} />
              <Route path="/reports" element={<ReportCenterPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </AppShell>
          <AegisCopilotDrawer />
        </HashRouter>
      </RcaProvider>
    </ComplianceProvider>
  );
}
