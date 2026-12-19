import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';

import { useAuth, type UserRole } from '../context/AuthContext';

// Shows the page only to the given roles. The API enforces the same rule;
// this just replaces a wall of 403 errors with a clear message.
function RequireRole({ roles, children }: { roles: UserRole[]; children: ReactNode }) {
  const { user } = useAuth();

  if (user && roles.includes(user.role)) {
    return <>{children}</>;
  }

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="max-w-md rounded-xl border border-gray-200 bg-white p-8 text-center shadow-sm">
        <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-amber-500" />
        <h1 className="text-lg font-semibold text-gray-800">You don't have access to this page</h1>
        <p className="mt-2 text-sm text-gray-500">
          Your role does not include this area. Ask an administrator if you need access.
        </p>
        <Link to="/" className="mt-5 inline-block rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}

export default RequireRole;
