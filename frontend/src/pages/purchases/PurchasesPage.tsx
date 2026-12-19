import { useCallback, useEffect, useState } from 'react';
import {
  RefreshCw,
  ShoppingCart,
  Plus,
  PackageCheck,
  Ban,
  Eye,
  AlertTriangle,
} from 'lucide-react';

import api from '../../services/api';
import CreatePurchaseForm from './CreatePurchaseForm';
import PurchaseDetails from './PurchaseDetails';
import ReceivePurchaseModal from './ReceivePurchaseModal';
import CancelDialog from '../../components/ui/CancelDialog';
import { getErrorMessage } from '../../utils/errors';
import { enumLabel, formatCurrency, formatDate, toList } from '../../utils/format';
import {
  isOpen,
  isOverdue,
  receivedTotals,
  PURCHASE_STATUS_STYLE,
  type Purchase,
  type PurchaseStatus,
} from './types';

type Filter = 'ALL' | PurchaseStatus;

const FILTERS: Filter[] = ['ALL', 'PENDING', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'];

function PurchasesPage() {
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [filter, setFilter] = useState<Filter>('ALL');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [selectedPurchaseId, setSelectedPurchaseId] = useState<number | null>(null);
  const [receiving, setReceiving] = useState<Purchase | null>(null);
  const [cancelling, setCancelling] = useState<Purchase | null>(null);

  // Fetch all purchases (loading starts as true for the first load)
  const fetchPurchases = useCallback(async () => {
    try {
      const response = await api.get('/purchases');
      setPurchases(toList<Purchase>(response.data));
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load purchases. Please check the backend.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const load = async () => {
      await fetchPurchases();
    };
    void load();
  }, [fetchPurchases]);

  const refresh = () => {
    setLoading(true);
    void fetchPurchases();
  };

  // Summary figures
  const openPurchases = purchases.filter(isOpen);
  const overdueCount = purchases.filter(isOverdue).length;
  const unitsOnOrder = openPurchases.reduce((sum, purchase) => {
    const { ordered, received } = receivedTotals(purchase);
    return sum + (ordered - received);
  }, 0);
  const totalPurchaseValue = purchases
    .filter((purchase) => purchase.status !== 'CANCELLED')
    .reduce((total, purchase) => total + Number(purchase.totalAmount || 0), 0);

  const visible =
    filter === 'ALL' ? purchases : purchases.filter((purchase) => purchase.status === filter);

  const handlePurchaseCreated = async () => {
    setShowCreateForm(false);
    setNotice('Purchase order created. Receive it when the goods arrive.');
    await fetchPurchases();
  };

  const handleReceived = async (updated: Purchase) => {
    setReceiving(null);
    setNotice(
      updated.status === 'RECEIVED'
        ? `${updated.purchaseNumber} fully received. Stock has been updated.`
        : `${updated.purchaseNumber} partially received. The rest stays on order.`,
    );
    await fetchPurchases();
  };

  const handleCancel = async (reason: string) => {
    if (!cancelling) return;
    await api.patch(`/purchases/${cancelling.id}/cancel`, { reason });
    setNotice(`${cancelling.purchaseNumber} cancelled.`);
    setCancelling(null);
    await fetchPurchases();
  };

  // Show purchase details
  if (selectedPurchaseId !== null) {
    return (
      <div className="min-h-screen bg-gray-50 p-4 sm:p-6">
        <div className="mx-auto max-w-7xl">
          <PurchaseDetails
            purchaseId={selectedPurchaseId}
            onBack={() => {
              setSelectedPurchaseId(null);
              void fetchPurchases();
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-4 sm:p-6">
      <div className="mx-auto max-w-7xl">
        {/* Page Header */}
        <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Purchase Management</h1>
            <p className="mt-1 text-sm text-gray-500">
              Raise purchase orders, receive goods (fully or in parts) and track what is still on order.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={refresh}
              disabled={loading}
              className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-gray-700 hover:bg-gray-100 disabled:opacity-50"
            >
              <RefreshCw size={17} className={loading ? 'animate-spin' : ''} />
              Refresh
            </button>

            <button
              onClick={() => setShowCreateForm(!showCreateForm)}
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700"
            >
              <Plus size={18} />
              Create Purchase
            </button>
          </div>
        </div>

        {showCreateForm && (
          <CreatePurchaseForm
            onPurchaseCreated={handlePurchaseCreated}
            onCancel={() => setShowCreateForm(false)}
          />
        )}

        {notice && (
          <div
            role="status"
            className="mb-4 flex items-start justify-between gap-4 rounded-lg bg-green-50 p-4 text-green-800"
          >
            <span>{notice}</span>
            <button onClick={() => setNotice('')} className="text-sm font-medium hover:underline">
              Dismiss
            </button>
          </div>
        )}

        {error && (
          <div role="alert" className="mb-4 rounded-lg bg-red-50 p-4 text-red-700">
            {error}
          </div>
        )}

        {/* Summary Cards */}
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm text-gray-500">Total Purchases</p>
              <ShoppingCart className="text-blue-600" size={22} />
            </div>
            <h2 className="mt-3 text-2xl font-bold text-gray-900">{purchases.length}</h2>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">Open Orders</p>
            <h2 className="mt-3 text-2xl font-bold text-yellow-600">{openPurchases.length}</h2>
            <p className="mt-1 text-xs text-gray-500">{unitsOnOrder} unit(s) still to arrive</p>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">Overdue Deliveries</p>
            <h2
              className={`mt-3 text-2xl font-bold ${overdueCount > 0 ? 'text-red-600' : 'text-green-600'}`}
            >
              {overdueCount}
            </h2>
            <p className="mt-1 text-xs text-gray-500">Open orders past their expected date</p>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">Total Purchase Value</p>
            <h2 className="mt-3 text-2xl font-bold text-gray-900">
              {formatCurrency(totalPurchaseValue)}
            </h2>
            <p className="mt-1 text-xs text-gray-500">Excluding cancelled orders</p>
          </div>
        </div>

        {/* Purchase History */}
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-gray-200 p-5 lg:flex-row lg:items-center lg:justify-between">
            <h2 className="text-lg font-semibold text-gray-800">Purchase Orders</h2>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by status">
              {FILTERS.map((value) => (
                <button
                  key={value}
                  onClick={() => setFilter(value)}
                  aria-pressed={filter === value}
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    filter === value
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {value === 'ALL' ? 'All' : enumLabel(value)}
                </button>
              ))}
            </div>
          </div>

          {loading && purchases.length === 0 ? (
            <p className="p-6 text-center text-gray-500">Loading purchases...</p>
          ) : visible.length === 0 ? (
            <p className="p-6 text-center text-gray-500">
              {purchases.length === 0
                ? 'No purchases yet. Create your first purchase order.'
                : 'No purchases with this status.'}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-gray-50 text-gray-600">
                  <tr>
                    <th className="px-5 py-3">Purchase Number</th>
                    <th className="px-5 py-3">Ordered</th>
                    <th className="px-5 py-3">Expected</th>
                    <th className="px-5 py-3">Supplier</th>
                    <th className="px-5 py-3">Received</th>
                    <th className="px-5 py-3">Total Amount</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Actions</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {visible.map((purchase) => {
                    const { ordered, received } = receivedTotals(purchase);
                    const overdue = isOverdue(purchase);
                    return (
                      <tr key={purchase.id} className="hover:bg-gray-50">
                        <td className="px-5 py-4">
                          <p className="font-medium text-gray-900">{purchase.purchaseNumber}</p>
                          {purchase.createdBy && (
                            <p className="text-xs text-gray-500">by {purchase.createdBy.name}</p>
                          )}
                        </td>
                        <td className="px-5 py-4 text-gray-600">{formatDate(purchase.purchaseDate)}</td>
                        <td className="px-5 py-4">
                          <span className={overdue ? 'font-medium text-red-600' : 'text-gray-600'}>
                            {formatDate(purchase.expectedDate)}
                          </span>
                          {overdue && (
                            <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">
                              <AlertTriangle size={12} /> Overdue
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-4 text-gray-700">{purchase.supplier?.name || 'N/A'}</td>
                        <td className="px-5 py-4">
                          <div className="w-28">
                            <p className="text-xs text-gray-600">
                              {received} / {ordered} units
                            </p>
                            <div
                              className="mt-1 h-1.5 rounded-full bg-gray-100"
                              role="progressbar"
                              aria-valuemin={0}
                              aria-valuemax={ordered}
                              aria-valuenow={received}
                              aria-label="Units received"
                            >
                              <div
                                className="h-1.5 rounded-full bg-green-500"
                                style={{ width: `${ordered ? (received / ordered) * 100 : 0}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4 font-medium text-gray-900">
                          {formatCurrency(purchase.totalAmount)}
                        </td>
                        <td className="px-5 py-4">
                          <span
                            className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${PURCHASE_STATUS_STYLE[purchase.status]}`}
                          >
                            {enumLabel(purchase.status)}
                          </span>
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              onClick={() => setSelectedPurchaseId(purchase.id)}
                              className="flex items-center gap-1 rounded-lg bg-blue-50 px-3 py-2 text-xs font-medium text-blue-700 hover:bg-blue-100"
                            >
                              <Eye size={14} /> View
                            </button>

                            {isOpen(purchase) && (
                              <>
                                <button
                                  onClick={() => setReceiving(purchase)}
                                  className="flex items-center gap-1 rounded-lg bg-green-600 px-3 py-2 text-xs font-medium text-white hover:bg-green-700"
                                >
                                  <PackageCheck size={14} /> Receive
                                </button>
                                <button
                                  onClick={() => setCancelling(purchase)}
                                  className="flex items-center gap-1 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-100"
                                >
                                  <Ban size={14} />
                                  {purchase.status === 'PARTIALLY_RECEIVED' ? 'Close' : 'Cancel'}
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {receiving && (
        <ReceivePurchaseModal
          purchase={receiving}
          onReceived={handleReceived}
          onClose={() => setReceiving(null)}
        />
      )}

      {cancelling && (
        <CancelDialog
          title={
            cancelling.status === 'PARTIALLY_RECEIVED'
              ? `Close ${cancelling.purchaseNumber}`
              : `Cancel ${cancelling.purchaseNumber}`
          }
          description={
            cancelling.status === 'PARTIALLY_RECEIVED'
              ? 'Goods already received stay in stock; the outstanding quantity will no longer be expected.'
              : 'No stock has been received on this order, so stock levels do not change.'
          }
          onConfirm={handleCancel}
          onClose={() => setCancelling(null)}
        />
      )}
    </div>
  );
}

export default PurchasesPage;
