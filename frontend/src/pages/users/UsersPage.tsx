
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Users,
  UserCheck,
  UserX,
  Search,
  RefreshCw,
  Pencil,
  Check,
  X,
  ShieldCheck,
  Mail,
  Plus,
  Eye,
  EyeOff,
  KeyRound,
  Clock,
  CheckCircle,
  XCircle,
} from 'lucide-react';

import api from '../../services/api';
import { getErrorMessage } from '../../utils/errors';
import { useAuth, type User, type UserRole } from '../../context/AuthContext';

interface ManagedUser extends User {
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface PasswordResetRequest {
  id: number;
  userId: number;
  status: string;
  requestedAt: string;
  user: {
    id: number;
    name: string;
    email: string;
    role: UserRole;
    isActive: boolean;
  };
}

const roleLabels: Record<UserRole, string> = {
  ADMIN: 'Administrator',
  INVENTORY_MANAGER: 'Inventory Manager',
  SALES_STAFF: 'Sales Staff',
};

const roleStyles: Record<UserRole, string> = {
  ADMIN: 'bg-purple-100 text-purple-700',
  INVENTORY_MANAGER: 'bg-blue-100 text-blue-700',
  SALES_STAFF: 'bg-orange-100 text-orange-700',
};

function formatDate(date: string): string {
  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return 'Unknown date';
  }

  return parsedDate.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function UsersPage() {
  const { user: currentUser } = useAuth();

  const isAdmin = currentUser?.role === 'ADMIN';

  // User Management state
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [savingId, setSavingId] = useState<number | null>(null);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [selectedRole, setSelectedRole] = useState<UserRole>('SALES_STAFF');

  // Add User form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [creatingUser, setCreatingUser] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [newUser, setNewUser] = useState({
    name: '',
    email: '',
    password: '',
    role: 'SALES_STAFF' as UserRole,
  });

  // Password Reset Request state
  const [resetRequests, setResetRequests] = useState<PasswordResetRequest[]>([]);
  const [resetLoading, setResetLoading] = useState(true);
  const [resetRefreshing, setResetRefreshing] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetSuccess, setResetSuccess] = useState('');

  const [approvingId, setApprovingId] = useState<number | null>(null);
  const [rejectingId, setRejectingId] = useState<number | null>(null);

  const [approvalFormId, setApprovalFormId] = useState<number | null>(null);
  const [temporaryPassword, setTemporaryPassword] = useState('');
  const [showTemporaryPassword, setShowTemporaryPassword] = useState(false);

  // Fetch registered users
  // The first load uses the initial `loading` state; later calls pass
  // isRefresh so only the refresh spinner shows.
  const fetchUsers = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    }

    try {
      const response = await api.get('/users');
      const data = response.data;

      const usersList = Array.isArray(data)
        ? data
        : data?.users ?? data?.data ?? [];

      setUsers(usersList);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load users.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Fetch pending password-reset requests
  const fetchResetRequests = useCallback(async (isRefresh = false) => {
    if (!isAdmin) return;

    if (isRefresh) {
      setResetRefreshing(true);
    }

    try {
      const response = await api.get('/users/password-reset-requests');

      const requests = response.data?.requests ?? [];

      setResetRequests(
        requests.filter(
          (request: PasswordResetRequest) =>
            request.status?.toUpperCase() === 'PENDING',
        ),
      );
      setResetError('');
    } catch (err) {
      setResetError(
        getErrorMessage(err, 'Unable to load password-reset requests.'),
      );
    } finally {
      setResetLoading(false);
      setResetRefreshing(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    const load = async () => {
      await fetchUsers();
    };
    void load();
  }, [fetchUsers]);

  useEffect(() => {
    const load = async () => {
      await fetchResetRequests();
    };
    if (isAdmin) {
      void load();
    }
  }, [isAdmin, fetchResetRequests]);

  // Search registered users
  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return users;

    return users.filter(
      (item) =>
        item.name.toLowerCase().includes(query) ||
        item.email.toLowerCase().includes(query) ||
        roleLabels[item.role].toLowerCase().includes(query),
    );
  }, [users, search]);

  const activeCount = users.filter((item) => item.isActive).length;
  const inactiveCount = users.length - activeCount;

  const adminCount = users.filter(
    (item) => item.role === 'ADMIN' && item.isActive,
  ).length;

  // Create user
  const handleCreateUser = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setError('');
    setSuccess('');
    setCreatingUser(true);

    try {
      await api.post('/users', {
        name: newUser.name.trim(),
        email: newUser.email.trim(),
        password: newUser.password,
        role: newUser.role,
      });

      setSuccess(`User "${newUser.name.trim()}" created successfully.`);

      setNewUser({
        name: '',
        email: '',
        password: '',
        role: 'SALES_STAFF',
      });

      setShowAddForm(false);
      setShowPassword(false);

      await fetchUsers(true);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to create user.'));
    } finally {
      setCreatingUser(false);
    }
  };

  const closeAddForm = () => {
    setShowAddForm(false);
    setShowPassword(false);
    setNewUser({
      name: '',
      email: '',
      password: '',
      role: 'SALES_STAFF',
    });
    setError('');
  };

  // Edit user role
  const startEditing = (item: ManagedUser) => {
    setEditingId(item.id);
    setSelectedRole(item.role);
    setError('');
    setSuccess('');
  };

  const cancelEditing = () => {
    setEditingId(null);
  };

  const saveRole = async (id: number) => {
    setSavingId(id);
    setError('');
    setSuccess('');

    try {
      await api.patch(`/users/${id}`, {
        role: selectedRole,
      });

      setEditingId(null);
      setSuccess('User role updated successfully.');
      await fetchUsers(true);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to update user role.'));
    } finally {
      setSavingId(null);
    }
  };

  // Activate / deactivate user
  const toggleStatus = async (item: ManagedUser) => {
    if (item.id === currentUser?.id) {
      setError('You cannot deactivate your own account from this page.');
      return;
    }

    const action = item.isActive ? 'deactivate' : 'activate';

    const confirmed = window.confirm(
      `Are you sure you want to ${action} ${item.name}'s account?`,
    );

    if (!confirmed) return;

    setSavingId(item.id);
    setError('');
    setSuccess('');

    try {
      await api.patch(`/users/${item.id}/status`, {
        isActive: !item.isActive,
      });

      setSuccess(`User account ${action}d successfully.`);
      await fetchUsers(true);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to update account status.'));
    } finally {
      setSavingId(null);
    }
  };

  // Open temporary password form
  const openApprovalForm = (requestId: number) => {
    setApprovalFormId(requestId);
    setTemporaryPassword('');
    setShowTemporaryPassword(false);
    setResetError('');
    setResetSuccess('');
  };

  const closeApprovalForm = () => {
    setApprovalFormId(null);
    setTemporaryPassword('');
    setShowTemporaryPassword(false);
  };

  // Approve password-reset request
  const handleApproveRequest = async (
    event: FormEvent<HTMLFormElement>,
    requestId: number,
  ) => {
    event.preventDefault();

    if (!isAdmin) return;

    if (temporaryPassword.length < 8) {
      setResetError('Temporary password must contain at least 8 characters.');
      return;
    }

    setApprovingId(requestId);
    setResetError('');
    setResetSuccess('');

    try {
      await api.patch(
        `/users/password-reset-requests/${requestId}/approve`,
        {
          newPassword: temporaryPassword,
        },
      );

      setResetSuccess('Password-reset request approved successfully.');

      closeApprovalForm();

      await fetchResetRequests(true);
    } catch (err) {
      setResetError(
        getErrorMessage(err, 'Unable to approve password-reset request.'),
      );
    } finally {
      setApprovingId(null);
    }
  };

  // Reject password-reset request
  const handleRejectRequest = async (requestId: number, userName: string) => {
    if (!isAdmin) return;

    const confirmed = window.confirm(
      `Are you sure you want to reject the password-reset request from ${userName}?`,
    );

    if (!confirmed) return;

    setRejectingId(requestId);
    setResetError('');
    setResetSuccess('');

    try {
      await api.patch(
        `/users/password-reset-requests/${requestId}/reject`,
      );

      if (approvalFormId === requestId) {
        closeApprovalForm();
      }

      setResetSuccess('Password-reset request rejected successfully.');

      await fetchResetRequests(true);
    } catch (err) {
      setResetError(
        getErrorMessage(err, 'Unable to reject password-reset request.'),
      );
    } finally {
      setRejectingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-4 sm:p-6 lg:p-8">

      {/* Page Header */}
      <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            User Management
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Manage registered users, roles and account access.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setShowAddForm(!showAddForm);
              setError('');
              setSuccess('');
            }}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700"
          >
            {showAddForm ? <X size={17} /> : <Plus size={17} />}
            {showAddForm ? 'Close Form' : 'Add User'}
          </button>

          <button
            onClick={() => fetchUsers(true)}
            disabled={refreshing || loading}
            className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-100 disabled:opacity-50"
          >
            <RefreshCw
              size={17}
              className={refreshing ? 'animate-spin' : ''}
            />
            Refresh
          </button>
        </div>
      </div>

      {/* Add User Form */}
      {showAddForm && (
        <div className="mb-7 rounded-xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-5">
            <h2 className="text-lg font-semibold text-gray-900">
              Create New User
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Enter the account details and assign a role.
            </p>
          </div>

          <form onSubmit={handleCreateUser}>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={newUser.name}
                  onChange={(event) =>
                    setNewUser({ ...newUser, name: event.target.value })
                  }
                  placeholder="Enter full name"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={newUser.email}
                  onChange={(event) =>
                    setNewUser({ ...newUser, email: event.target.value })
                  }
                  placeholder="Enter email address"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Password *
                </label>

                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={newUser.password}
                    onChange={(event) =>
                      setNewUser({ ...newUser, password: event.target.value })
                    }
                    placeholder="Enter password"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 pr-11 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700"
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  User Role *
                </label>
                <select
                  required
                  value={newUser.role}
                  onChange={(event) =>
                    setNewUser({
                      ...newUser,
                      role: event.target.value as UserRole,
                    })
                  }
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                >
                  <option value="ADMIN">Administrator</option>
                  <option value="INVENTORY_MANAGER">Inventory Manager</option>
                  <option value="SALES_STAFF">Sales Staff</option>
                </select>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button
                type="button"
                onClick={closeAddForm}
                disabled={creatingUser}
                className="rounded-lg border border-gray-300 bg-white px-5 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={creatingUser}
                className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {creatingUser && (
                  <RefreshCw size={16} className="animate-spin" />
                )}
                {creatingUser ? 'Creating...' : 'Create User'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Dashboard Cards */}
      <div className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Total Users</p>
            <div className="rounded-lg bg-blue-50 p-2 text-blue-600">
              <Users size={21} />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold text-gray-900">
            {users.length}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Active Users</p>
            <div className="rounded-lg bg-green-50 p-2 text-green-600">
              <UserCheck size={21} />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold text-gray-900">
            {activeCount}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Inactive Users</p>
            <div className="rounded-lg bg-red-50 p-2 text-red-600">
              <UserX size={21} />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold text-gray-900">
            {inactiveCount}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Active Administrators</p>
            <div className="rounded-lg bg-purple-50 p-2 text-purple-600">
              <ShieldCheck size={21} />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold text-gray-900">
            {adminCount}
          </p>
        </div>

      </div>

      {/* Success Message */}
      {success && (
        <div className="mb-5 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          {success}
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Admin Password Reset Requests */}
      {isAdmin && (
        <section className="mb-7 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">

          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 p-5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <KeyRound size={20} className="text-purple-600" />
                <h2 className="font-semibold text-gray-900">
                  Password Reset Requests
                </h2>

                <span className="rounded-full bg-orange-100 px-2.5 py-1 text-xs font-bold text-orange-700">
                  {resetRequests.length} Pending
                </span>
              </div>

              <p className="mt-1 text-xs text-gray-500">
                Review and manage password-reset requests from registered users.
              </p>
            </div>

            <button
              type="button"
              onClick={() => fetchResetRequests(true)}
              disabled={resetRefreshing || resetLoading}
              className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-100 disabled:opacity-50"
            >
              <RefreshCw
                size={16}
                className={resetRefreshing ? 'animate-spin' : ''}
              />
              Refresh Requests
            </button>
          </div>

          {resetSuccess && (
            <div className="mx-5 mt-4 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
              <CheckCircle size={16} className="mr-2 inline" />
              {resetSuccess}
            </div>
          )}

          {resetError && (
            <div className="mx-5 mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <XCircle size={16} className="mr-2 inline" />
              {resetError}
            </div>
          )}

          {resetLoading ? (
            <div className="p-10 text-center text-sm text-gray-500">
              <RefreshCw size={20} className="mx-auto mb-2 animate-spin" />
              Loading password-reset requests...
            </div>
          ) : resetRequests.length === 0 ? (
            <div className="p-10 text-center">
              <CheckCircle size={36} className="mx-auto mb-3 text-green-500" />
              <p className="font-medium text-gray-700">
                No pending password-reset requests
              </p>
              <p className="mt-1 text-sm text-gray-500">
                New requests will appear here when users request a password reset.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {resetRequests.map((request) => (
                <div key={request.id} className="p-5 transition hover:bg-gray-50">

                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">

                    <div className="flex items-start gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-purple-50 font-semibold text-purple-700">
                        {request.user.name.charAt(0).toUpperCase()}
                      </div>

                      <div>
                        <p className="font-semibold text-gray-900">
                          {request.user.name}
                        </p>

                        <p className="mt-1 flex items-center gap-2 text-sm text-gray-500">
                          <Mail size={14} />
                          {request.user.email}
                        </p>

                        <p className="mt-1 flex items-center gap-2 text-xs text-gray-500">
                          <Clock size={13} />
                          Requested: {formatDate(request.requestedAt)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">

                      {approvalFormId !== request.id && (
                        <button
                          type="button"
                          onClick={() => openApprovalForm(request.id)}
                          disabled={approvingId !== null || rejectingId !== null}
                          className="flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-green-700 disabled:opacity-50"
                        >
                          <Check size={16} />
                          Approve
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          handleRejectRequest(request.id, request.user.name)
                        }
                        disabled={approvingId !== null || rejectingId !== null}
                        className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-medium text-red-700 transition hover:bg-red-100 disabled:opacity-50"
                      >
                        {rejectingId === request.id ? (
                          <RefreshCw size={16} className="animate-spin" />
                        ) : (
                          <X size={16} />
                        )}
                        {rejectingId === request.id ? 'Rejecting...' : 'Reject'}
                      </button>

                    </div>
                  </div>

                  {/* Temporary Password Form */}
                  {approvalFormId === request.id && (
                    <form
                      onSubmit={(event) =>
                        handleApproveRequest(event, request.id)
                      }
                      className="mt-5 rounded-lg border border-green-200 bg-green-50 p-4"
                    >
                      <div className="mb-3">
                        <h3 className="font-semibold text-gray-900">
                          Approve Password Reset
                        </h3>
                        <p className="mt-1 text-sm text-gray-600">
                          Set a temporary password for {request.user.name}.
                        </p>
                      </div>

                      <label className="mb-2 block text-sm font-medium text-gray-700">
                        Temporary Password *
                      </label>

                      <div className="relative max-w-md">
                        <input
                          type={showTemporaryPassword ? 'text' : 'password'}
                          required
                          minLength={8}
                          maxLength={72}
                          autoComplete="new-password"
                          value={temporaryPassword}
                          onChange={(event) =>
                            setTemporaryPassword(event.target.value)
                          }
                          placeholder="Enter temporary password (minimum 8 characters)"
                          className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 pr-11 text-sm outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
                        />

                        <button
                          type="button"
                          onClick={() =>
                            setShowTemporaryPassword(!showTemporaryPassword)
                          }
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700"
                          title={
                            showTemporaryPassword
                              ? 'Hide password'
                              : 'Show password'
                          }
                        >
                          {showTemporaryPassword ? (
                            <EyeOff size={18} />
                          ) : (
                            <Eye size={18} />
                          )}
                        </button>
                      </div>

                      <p className="mt-2 text-xs text-gray-500">
                        The temporary password must contain at least 8 characters.
                      </p>

                      <div className="mt-4 flex flex-wrap gap-2">
                        <button
                          type="submit"
                          disabled={
                            approvingId !== null ||
                            temporaryPassword.length < 8
                          }
                          className="flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {approvingId === request.id ? (
                            <RefreshCw size={16} className="animate-spin" />
                          ) : (
                            <Check size={16} />
                          )}
                          {approvingId === request.id
                            ? 'Approving...'
                            : 'Confirm Approval'}
                        </button>

                        <button
                          type="button"
                          onClick={closeApprovalForm}
                          disabled={approvingId !== null}
                          className="rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}

                </div>
              ))}
            </div>
          )}

          <div className="border-t border-gray-200 bg-gray-50 px-5 py-3 text-xs text-gray-500">
            Only Administrators can approve or reject password-reset requests.
          </div>

        </section>
      )}

      {/* Registered Users Table */}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">

        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 p-5">
          <div>
            <h2 className="font-semibold text-gray-900">
              Registered Users
            </h2>
            <p className="mt-1 text-xs text-gray-500">
              {filteredUsers.length} users found
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, email or role..."
              className="w-full rounded-lg border border-gray-300 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center text-sm text-gray-500">
            Loading users...
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-12 text-center">
            <Users size={35} className="mx-auto mb-3 text-gray-300" />
            <p className="font-medium text-gray-700">No users found</p>
            <p className="mt-1 text-sm text-gray-500">
              Try another search term.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">

              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-5 py-4">User</th>
                  <th className="px-5 py-4">Email Address</th>
                  <th className="px-5 py-4">Role</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4">Joined</th>
                  <th className="px-5 py-4 text-center">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {filteredUsers.map((item) => (
                  <tr key={item.id} className="transition hover:bg-gray-50">

                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 font-semibold text-blue-700">
                          {item.name.charAt(0).toUpperCase()}
                        </div>

                        <div>
                          <p className="font-semibold text-gray-800">
                            {item.name}
                          </p>
                          {item.id === currentUser?.id && (
                            <span className="text-xs text-blue-600">
                              Your account
                            </span>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2 text-gray-600">
                        <Mail size={15} className="shrink-0 text-gray-400" />
                        {item.email}
                      </div>
                    </td>

                    <td className="px-5 py-4">
                      {editingId === item.id ? (
                        <select
                          value={selectedRole}
                          onChange={(event) =>
                            setSelectedRole(event.target.value as UserRole)
                          }
                          disabled={savingId === item.id}
                          className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
                        >
                          <option value="ADMIN">Administrator</option>
                          <option value="INVENTORY_MANAGER">Inventory Manager</option>
                          <option value="SALES_STAFF">Sales Staff</option>
                        </select>
                      ) : (
                        <span className={`inline-block rounded-full px-3 py-1.5 text-xs font-semibold ${roleStyles[item.role]}`}>
                          {roleLabels[item.role]}
                        </span>
                      )}
                    </td>

                    <td className="px-5 py-4">
                      <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${
                        item.isActive
                          ? 'bg-green-100 text-green-700'
                          : 'bg-red-100 text-red-700'
                      }`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${
                          item.isActive ? 'bg-green-600' : 'bg-red-600'
                        }`} />
                        {item.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>

                    <td className="px-5 py-4 text-gray-500">
                      {new Date(item.createdAt).toLocaleDateString('en-IN')}
                    </td>

                    <td className="px-5 py-4">
                      <div className="flex items-center justify-center gap-2">

                        {editingId === item.id ? (
                          <>
                            <button
                              onClick={() => saveRole(item.id)}
                              disabled={savingId === item.id || selectedRole === item.role}
                              title="Save role"
                              className="rounded-lg bg-green-50 p-2 text-green-700 hover:bg-green-100 disabled:opacity-40"
                            >
                              <Check size={17} />
                            </button>

                            <button
                              onClick={cancelEditing}
                              disabled={savingId === item.id}
                              title="Cancel"
                              className="rounded-lg bg-gray-100 p-2 text-gray-600 hover:bg-gray-200"
                            >
                              <X size={17} />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              onClick={() => startEditing(item)}
                              disabled={savingId !== null || item.id === currentUser?.id}
                              title={item.id === currentUser?.id ? 'You cannot change your own role here' : 'Change role'}
                              className="rounded-lg bg-blue-50 p-2 text-blue-700 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <Pencil size={17} />
                            </button>

                            <button
                              onClick={() => toggleStatus(item)}
                              disabled={savingId !== null || item.id === currentUser?.id}
                              title={item.id === currentUser?.id ? 'You cannot change your own status here' : item.isActive ? 'Deactivate user' : 'Activate user'}
                              className={`rounded-lg p-2 disabled:cursor-not-allowed disabled:opacity-40 ${
                                item.isActive
                                  ? 'bg-red-50 text-red-700 hover:bg-red-100'
                                  : 'bg-green-50 text-green-700 hover:bg-green-100'
                              }`}
                            >
                              {item.isActive
                                ? <UserX size={17} />
                                : <UserCheck size={17} />
                              }
                            </button>
                          </>
                        )}

                      </div>
                    </td>

                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="border-t border-gray-200 bg-gray-50 px-5 py-3 text-xs text-gray-500">
          User access is controlled by Administrator permissions.
        </div>

      </div>
    </div>
  );
}

export default UsersPage;
