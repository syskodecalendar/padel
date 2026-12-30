import { Routes, Route } from 'react-router-dom';
import { ScrollToTop } from './components/routing/ScrollToTop';
import { ProtectedRoute } from './components/routing/ProtectedRoute';
import { GuestRoute } from './components/routing/GuestRoute';
import { RootRedirect } from './components/routing/RootRedirect';
import { LoginPage } from './pages/auth/LoginPage';
import { DashboardPage } from './pages/dashboard/DashboardPage';
import { BookingsPage } from './pages/bookings/BookingsPage';
import { SchedulePage } from './pages/schedule/SchedulePage';
import { CourtsPage } from './pages/courts/CourtsPage';
import { PaymentsPage } from './pages/payments/PaymentsPage';
import { EquipmentPage } from './pages/equipment/EquipmentPage';
import { MembersPage } from './pages/members/MembersPage';
import { AdminManagementPage } from './pages/admin-management/AdminManagementPage';
import { ReportsHubPage } from './pages/reports/ReportsHubPage';
import { BookingsReportPage } from './pages/reports/BookingsReportPage';
import { RevenueReportPage } from './pages/reports/RevenueReportPage';
import { PaymentsReportPage } from './pages/reports/PaymentsReportPage';
import { UtilizationReportPage } from './pages/reports/UtilizationReportPage';
import { CustomersReportPage } from './pages/reports/CustomersReportPage';
import { OperationsReportPage } from './pages/reports/OperationsReportPage';
import { OffersReportPage } from './pages/reports/OffersReportPage';
import { AuditReportPage } from './pages/reports/AuditReportPage';
import { NotificationsPage } from './pages/notifications/NotificationsPage';
import { AccountPage } from './pages/account/AccountPage';
import { SettingsPage } from './pages/settings/SettingsPage';
import { PartnerEnquiryPage } from './pages/partner-enquiry/PartnerEnquiryPage';
import { OffersPage } from './pages/offers/OffersPage';
import { AboutFacilitiesPage } from './pages/website/AboutFacilitiesPage';
import { CatchAllRoute } from './components/routing/CatchAllRoute';
import { ReportScopeRoute } from './components/routing/ReportScopeRoute';
import { TournamentsPage } from './pages/growth/TournamentsPage';
import { LoyaltyPage } from './pages/growth/LoyaltyPage';
import { FeedbackPage } from './pages/growth/FeedbackPage';

function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
      <Route
        path="/login"
        element={
          <GuestRoute>
            <LoginPage />
          </GuestRoute>
        }
      />
      <Route path="/" element={<RootRedirect />} />
      <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
      <Route path="/bookings" element={<ProtectedRoute><BookingsPage /></ProtectedRoute>} />
      <Route path="/schedule" element={<ProtectedRoute><SchedulePage /></ProtectedRoute>} />
      <Route path="/courts" element={<ProtectedRoute><CourtsPage /></ProtectedRoute>} />
      <Route path="/payments" element={<ProtectedRoute><PaymentsPage /></ProtectedRoute>} />
      <Route path="/equipment" element={<ProtectedRoute><EquipmentPage /></ProtectedRoute>} />
      <Route path="/members" element={<ProtectedRoute><MembersPage /></ProtectedRoute>} />
      <Route path="/tournaments" element={<ProtectedRoute><TournamentsPage /></ProtectedRoute>} />
      <Route path="/tournaments/:id" element={<ProtectedRoute><TournamentsPage /></ProtectedRoute>} />
      <Route path="/loyalty" element={<ProtectedRoute><LoyaltyPage /></ProtectedRoute>} />
      <Route path="/feedback" element={<ProtectedRoute><FeedbackPage /></ProtectedRoute>} />
      <Route path="/admin-management" element={<ProtectedRoute><AdminManagementPage /></ProtectedRoute>} />
      <Route path="/reports" element={<ProtectedRoute><ReportsHubPage /></ProtectedRoute>} />
      <Route path="/reports/bookings" element={<ProtectedRoute><BookingsReportPage /></ProtectedRoute>} />
      <Route path="/reports/revenue" element={<ProtectedRoute><ReportScopeRoute scope="reports_financial"><RevenueReportPage /></ReportScopeRoute></ProtectedRoute>} />
      <Route path="/reports/payments" element={<ProtectedRoute><ReportScopeRoute scope="reports_financial"><PaymentsReportPage /></ReportScopeRoute></ProtectedRoute>} />
      <Route path="/reports/utilization" element={<ProtectedRoute><UtilizationReportPage /></ProtectedRoute>} />
      <Route path="/reports/offers" element={<ProtectedRoute><OffersReportPage /></ProtectedRoute>} />
      <Route path="/reports/customers" element={<ProtectedRoute><CustomersReportPage /></ProtectedRoute>} />
      <Route path="/reports/operations" element={<ProtectedRoute><OperationsReportPage /></ProtectedRoute>} />
      <Route path="/reports/audit" element={<ProtectedRoute><ReportScopeRoute scope="reports_audit"><AuditReportPage /></ReportScopeRoute></ProtectedRoute>} />
      <Route path="/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
      <Route path="/account" element={<ProtectedRoute><AccountPage /></ProtectedRoute>} />
      <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
      <Route path="/partner-enquiry" element={<ProtectedRoute><PartnerEnquiryPage /></ProtectedRoute>} />
      <Route path="/offer-management" element={<ProtectedRoute><OffersPage /></ProtectedRoute>} />
      <Route path="/website/about-facilities" element={<ProtectedRoute><AboutFacilitiesPage /></ProtectedRoute>} />
      <Route path="*" element={<CatchAllRoute />} />
    </Routes>
    </>
  );
}

export default App;
