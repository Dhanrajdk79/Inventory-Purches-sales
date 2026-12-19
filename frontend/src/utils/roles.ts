import type { User, UserRole } from '../context/AuthContext';

// Mirrors the @Roles(...) checks of the API so the UI only offers what the
// user is allowed to do. The API still enforces every rule.
export const hasRole = (user: User | null, ...roles: UserRole[]) =>
  !!user && roles.includes(user.role);

export const canManageInventory = (user: User | null) =>
  hasRole(user, 'ADMIN', 'INVENTORY_MANAGER');

export const canSell = (user: User | null) =>
  hasRole(user, 'ADMIN', 'SALES_STAFF');
