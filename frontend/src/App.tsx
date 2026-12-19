import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';

import { AuthProvider } from './context/AuthContext';
import MainLayout from './components/layout/MainLayout';
import ProtectedRoute from './routes/ProtectedRoute';
import RequireRole from './routes/RequireRole';
import LoginPage from './pages/auth/LoginPage';

// Pages load on first visit so the login screen stays small.
const DashboardPage = lazy(() => import('./pages/dashboard/DashboardPage'));
const SalesPage = lazy(() => import('./pages/sales/SalesPage'));
const InventoryPage = lazy(() => import('./pages/inventory/InventoryPage'));
const PurchasesPage = lazy(() => import('./pages/purchases/PurchasesPage'));
const ProductsPage = lazy(() => import('./pages/products/ProductsPage'));
const CategoriesPage = lazy(() => import('./pages/categories/CategoriesPage'));
const SuppliersPage = lazy(() => import('./pages/suppliers/SuppliersPage'));
const CustomersPage = lazy(() => import('./pages/customers/CustomersPage'));
const ReportsPage = lazy(() => import('./pages/reports/ReportsPage'));
const UsersPage = lazy(() => import('./pages/users/UsersPage'));
const ChangePasswordPage = lazy(() => import('./pages/auth/ChangePasswordPage'));

function PageLoading() {
  return <div className="p-10 text-center text-sm text-gray-500">Loading…</div>;
}

function App() {
  return (
    <AuthProvider>
      {/* basename: "/" locally, "/<repo>/" on GitHub Pages */}
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <Suspense fallback={<PageLoading />}>
          <Routes>
            {/* Public route */}
            <Route path="/login" element={<LoginPage />} />

            {/* Signed-in routes */}
            <Route element={<ProtectedRoute />}>
              {/* Password change - without the app layout */}
              <Route path="/change-password" element={<ChangePasswordPage />} />

              <Route path="/" element={<MainLayout />}>
                <Route index element={<DashboardPage />} />
                <Route path="products" element={<ProductsPage />} />
                <Route path="inventory" element={<InventoryPage />} />
                <Route path="categories" element={<CategoriesPage />} />
                <Route path="suppliers" element={<SuppliersPage />} />
                <Route path="customers" element={<CustomersPage />} />
                <Route path="reports" element={<ReportsPage />} />
                <Route
                  path="purchases"
                  element={
                    <RequireRole roles={['ADMIN', 'INVENTORY_MANAGER']}>
                      <PurchasesPage />
                    </RequireRole>
                  }
                />
                <Route
                  path="sales"
                  element={
                    <RequireRole roles={['ADMIN', 'SALES_STAFF']}>
                      <SalesPage />
                    </RequireRole>
                  }
                />
                <Route
                  path="users"
                  element={
                    <RequireRole roles={['ADMIN']}>
                      <UsersPage />
                    </RequireRole>
                  }
                />
              </Route>
            </Route>

            {/* Unknown routes */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
