import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { StaffProtectedRoute } from '@/components/StaffProtectedRoute';
import { LandingPage } from '@/pages/LandingPage';
import { BookingPage } from '@/pages/BookingPage';
import { BillingPage } from '@/pages/BillingPage';
import { QuickOrderPage } from '@/pages/QuickOrderPage';
import { StaffLoginPage } from '@/pages/staff/StaffLoginPage';
import { OrdersPage } from '@/pages/staff/OrdersPage';
import { KitchenPage } from '@/pages/staff/KitchenPage';
import { WaiterFloorPage } from '@/pages/staff/WaiterFloorPage';
import { LiveFloorPage } from '@/pages/staff/LiveFloorPage';
import { AdminPage } from '@/pages/staff/AdminPage';
import { CustomerLayout } from '@/components/customer/CustomerLayout';
import { CustomerHomePage } from '@/pages/customer/CustomerHomePage';
import { CustomerMenuPage } from '@/pages/customer/CustomerMenuPage';
import { CustomerTabPage } from '@/pages/customer/CustomerTabPage';
import { CustomerPayPage } from '@/pages/customer/CustomerPayPage';
import { CustomerReviewPage } from '@/pages/customer/CustomerReviewPage';
import { CustomerWifiPage } from '@/pages/customer/CustomerWifiPage';
import { CustomerGamesPage } from '@/pages/customer/CustomerGamesPage';
import { defaultRouteForRole } from '@/lib/format';

function StaffIndexRedirect() {
  const { profile, loading } = useAuth();
  if (loading) return null;
  if (!profile) return <Navigate to="/staff/login" replace />;
  return <Navigate to={defaultRouteForRole(profile.role)} replace />;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />

          {/* Customer table routes */}
          <Route path="/t/:token" element={<CustomerLayout />}>
            <Route index element={<CustomerHomePage />} />
            <Route path="menu" element={<CustomerMenuPage />} />
            <Route path="tab" element={<CustomerTabPage />} />
            <Route path="bill" element={<CustomerTabPage defaultView="bill" />} />
            <Route path="pay" element={<CustomerPayPage />} />
            <Route path="review" element={<CustomerReviewPage />} />
            <Route path="wifi" element={<CustomerWifiPage />} />
            <Route path="games" element={<CustomerGamesPage />} />
          </Route>
          <Route path="/book" element={<BookingPage />} />
          <Route path="/billing" element={<BillingPage />} />
          <Route path="/order" element={<QuickOrderPage />} />
          <Route path="/orders" element={<QuickOrderPage />} />

          {/* Staff auth & protected workspaces */}
          <Route path="/staff/login" element={<StaffLoginPage />} />
          <Route path="/staff" element={<StaffIndexRedirect />} />

          <Route
            path="/staff/orders"
            element={
              <StaffProtectedRoute allowedRoles={['admin', 'counter']}>
                <OrdersPage />
              </StaffProtectedRoute>
            }
          />

          <Route
            path="/staff/kitchen"
            element={
              <StaffProtectedRoute allowedRoles={['admin', 'kitchen']}>
                <KitchenPage />
              </StaffProtectedRoute>
            }
          />

          <Route
            path="/staff/waiter"
            element={
              <StaffProtectedRoute allowedRoles={['admin', 'waiter', 'counter']}>
                <WaiterFloorPage />
              </StaffProtectedRoute>
            }
          />

          <Route
            path="/staff/floor"
            element={
              <StaffProtectedRoute allowedRoles={['admin', 'counter', 'waiter']}>
                <LiveFloorPage />
              </StaffProtectedRoute>
            }
          />

          <Route
            path="/staff/admin"
            element={
              <StaffProtectedRoute allowedRoles={['admin']}>
                <AdminPage />
              </StaffProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
