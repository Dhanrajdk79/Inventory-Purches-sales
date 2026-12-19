
import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  Boxes,
  Tags,
  Truck,
  Users,
  ShoppingCart,
  Receipt,
  BarChart3,
  UserCog,
  Warehouse,
  LogOut,
  CircleUserRound,
  LockKeyhole,
  ChevronUp,
  ChevronDown,
  X,
} from 'lucide-react';

import { useAuth } from '../../context/AuthContext';

const navigation = [
  { name: 'Dashboard', path: '/', icon: LayoutDashboard, roles: ['ADMIN', 'INVENTORY_MANAGER', 'SALES_STAFF'] },
  { name: 'Products', path: '/products', icon: Package, roles: ['ADMIN', 'INVENTORY_MANAGER', 'SALES_STAFF'] },
  { name: 'Inventory', path: '/inventory', icon: Boxes, roles: ['ADMIN', 'INVENTORY_MANAGER', 'SALES_STAFF'] },
  { name: 'Categories', path: '/categories', icon: Tags, roles: ['ADMIN', 'INVENTORY_MANAGER', 'SALES_STAFF'] },
  { name: 'Suppliers', path: '/suppliers', icon: Truck, roles: ['ADMIN', 'INVENTORY_MANAGER', 'SALES_STAFF'] },
  { name: 'Customers', path: '/customers', icon: Users, roles: ['ADMIN', 'INVENTORY_MANAGER', 'SALES_STAFF'] },
  { name: 'Purchases', path: '/purchases', icon: ShoppingCart, roles: ['ADMIN', 'INVENTORY_MANAGER'] },
  { name: 'Sales', path: '/sales', icon: Receipt, roles: ['ADMIN', 'SALES_STAFF'] },
  { name: 'Reports', path: '/reports', icon: BarChart3, roles: ['ADMIN', 'INVENTORY_MANAGER', 'SALES_STAFF'] },
  { name: 'Users', path: '/users', icon: UserCog, roles: ['ADMIN'] },
];

const roleLabels: Record<string, string> = {
  ADMIN: 'Administrator',
  INVENTORY_MANAGER: 'Inventory Manager',
  SALES_STAFF: 'Sales Staff',
};

interface SidebarProps {
  // Off-canvas state on small screens (below md).
  mobileOpen: boolean;
  onClose: () => void;
}

function Sidebar({ mobileOpen, onClose }: SidebarProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [isProfileOpen, setIsProfileOpen] = useState(false);

  const filteredNavigation = navigation.filter((item) =>
    user && item.roles.includes(user.role),
  );

  const handleLogout = () => {
    setIsProfileOpen(false);
    onClose();
    logout();
    navigate('/login', { replace: true });
  };

  const handleChangePassword = () => {
    setIsProfileOpen(false);
    onClose();
    navigate('/change-password');
  };

  return (
    <aside
      id="app-sidebar"
      className={`peer group/sidebar fixed left-0 top-0 z-50 flex h-screen w-64 flex-col overflow-x-hidden overflow-y-auto bg-slate-900 text-white shadow-xl transition-[width,transform] duration-300 ease-in-out md:w-[72px] md:translate-x-0 md:hover:w-64 ${
        mobileOpen ? 'translate-x-0' : '-translate-x-full'
      }`}
    >

      {/* Branding */}
      <div className="flex h-[88px] min-w-[256px] items-center gap-3 border-b border-slate-700 px-[18px]">
        <div className="shrink-0 rounded-lg bg-blue-600 p-2">
          <Warehouse size={24} />
        </div>

        <div className="w-0 overflow-hidden opacity-0 transition-all duration-300 group-hover/sidebar:w-auto group-hover/sidebar:opacity-100 max-md:w-auto max-md:opacity-100">
          <h1 className="whitespace-nowrap text-lg font-bold">StockMaster</h1>
          <p className="whitespace-nowrap text-xs text-slate-400">
            Inventory Management
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close menu"
          className="ml-auto rounded-lg p-2 text-slate-300 hover:bg-slate-800 md:hidden"
        >
          <X size={20} />
        </button>
      </div>

      {/* Navigation */}
      <nav className="min-w-[256px] flex-1 space-y-1 px-3 py-5">
        <p className="mb-3 h-4 overflow-hidden whitespace-nowrap px-3 text-xs font-semibold uppercase tracking-wider text-slate-500 opacity-0 transition-opacity duration-300 group-hover/sidebar:opacity-100 max-md:opacity-100">
          Main Menu
        </p>

        {filteredNavigation.map((item) => {
          const Icon = item.icon;

          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              onClick={onClose}
              title={item.name}
              className={({ isActive }) =>
                `flex h-11 items-center gap-3 rounded-lg px-[11px] text-sm font-medium transition ${
                  isActive
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`
              }
            >
              <Icon size={21} className="shrink-0" />

              <span className="whitespace-nowrap opacity-0 transition-opacity duration-200 group-hover/sidebar:opacity-100 max-md:opacity-100">
                {item.name}
              </span>
            </NavLink>
          );
        })}
      </nav>

      {/* User Profile Section */}
      <div className="relative min-w-[256px] border-t border-slate-700 px-3 py-4">

        {/* Clickable User Information */}
        <button
          type="button"
          onClick={() => setIsProfileOpen((previous) => !previous)}
          aria-expanded={isProfileOpen}
          title="Open profile menu"
          className={`flex h-12 w-full items-center gap-3 rounded-lg px-[3px] text-left transition-colors group-hover/sidebar:px-2 max-md:px-2 ${
            isProfileOpen
              ? 'bg-slate-800'
              : 'hover:bg-slate-800'
          }`}
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white">
            <CircleUserRound size={22} />
          </div>

          <div className="min-w-0 flex-1 overflow-hidden opacity-0 transition-opacity duration-300 group-hover/sidebar:opacity-100 max-md:opacity-100">
            <p className="truncate text-sm font-semibold text-white">
              {user?.name || 'User'}
            </p>

            <p className="truncate text-xs text-blue-400">
              {user ? roleLabels[user.role] || user.role : ''}
            </p>

            <p className="truncate text-xs text-slate-400">
              {user?.email || ''}
            </p>
          </div>

          <div className="shrink-0 opacity-0 transition-opacity duration-300 group-hover/sidebar:opacity-100 max-md:opacity-100">
            {isProfileOpen ? (
              <ChevronDown size={17} />
            ) : (
              <ChevronUp size={17} />
            )}
          </div>
        </button>

        {/* Expandable Profile Menu */}
        {isProfileOpen && (
          <div className="mt-2 space-y-1 rounded-lg border border-slate-700 bg-slate-800 p-2">

            <button
              type="button"
              onClick={handleChangePassword}
              className="flex h-10 w-full items-center gap-3 rounded-md px-3 text-sm font-medium text-slate-200 transition hover:bg-slate-700 hover:text-white"
            >
              <LockKeyhole size={18} className="shrink-0" />
              <span>Change Password</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="flex h-10 w-full items-center gap-3 rounded-md px-3 text-sm font-medium text-red-300 transition hover:bg-slate-700 hover:text-red-200"
            >
              <LogOut size={18} className="shrink-0" />
              <span>Logout</span>
            </button>

          </div>
        )}

        {/* Footer */}
        <div className="mt-3 h-12 overflow-hidden border-t border-slate-700 pt-3 opacity-0 transition-opacity duration-300 group-hover/sidebar:opacity-100 max-md:opacity-100">
          <p className="whitespace-nowrap text-xs text-slate-400">
            Inventory Management System
          </p>
          <p className="mt-1 whitespace-nowrap text-xs text-slate-500">
            Version 1.0.0
          </p>
        </div>

      </div>
    </aside>
  );
}

export default Sidebar;
