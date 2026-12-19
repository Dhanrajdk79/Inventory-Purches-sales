
import { useCallback, useEffect, useState } from 'react';
import {
  RefreshCw,
  ShoppingCart,
  FileText,
  Plus,
  CheckCircle,
  Eye,
  RotateCcw,
  Ban,
} from 'lucide-react';

import api from '../../services/api';
import CancelDialog from '../../components/ui/CancelDialog';
import { getErrorMessage } from '../../utils/errors';
import { toList } from '../../utils/format';
import CreateSaleForm from './CreateSaleForm';
import CreateSaleReturnForm from './CreateSaleReturnForm';
import SaleDetails from './SaleDetails';
import SalesReturnsHistory from './SalesReturnsHistory';
import SalesReturnDetails from './SalesReturnDetails';

interface Sale {
  id: number;
  invoiceNumber: string;
  saleDate: string;
  totalAmount: string;
  status: 'PENDING' | 'COMPLETED' | 'CANCELLED';
  createdBy?: { id: number; name: string } | null;
  customer: {
    id: number;
    name: string;
  };
  items: {
    id: number;
    quantity: number;
    sellingPrice: string;
    subtotal: string;
    product: {
      id: number;
      name: string;
      sku: string;
    };
  }[];
}

function SalesPage() {
  const [sales, setSales] = useState<Sale[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [completingSaleId, setCompletingSaleId] = useState<number | null>(null);

  const [selectedSaleId, setSelectedSaleId] = useState<number | null>(null);
  const [returningSaleId, setReturningSaleId] = useState<number | null>(null);
  const [selectedReturnId, setSelectedReturnId] = useState<number | null>(null);

  const [returnsRefreshKey, setReturnsRefreshKey] = useState(0);
  const [cancellingSale, setCancellingSale] = useState<Sale | null>(null);

  // Loading starts as true for the first load; refresh() shows it again.
  const fetchSales = useCallback(async () => {
    try {
      const response = await api.get('/sales');
      setSales(toList<Sale>(response.data));
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load sales. Please check the backend.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const load = async () => {
      await fetchSales();
    };
    void load();
  }, [fetchSales]);

  const handleCancelSale = async (reason: string) => {
    if (!cancellingSale) return;
    await api.patch(`/sales/${cancellingSale.id}/cancel`, { reason });
    setCancellingSale(null);
    await fetchSales();
  };

  const handleCompleteSale = async (sale: Sale) => {
    const confirmed = window.confirm(
      `Are you sure you want to complete invoice ${sale.invoiceNumber}?\n\nStock will be deducted automatically.`,
    );

    if (!confirmed) return;

    try {
      setCompletingSaleId(sale.id);
      setError('');

      await api.patch(`/sales/${sale.id}/complete`);

      alert(`Invoice ${sale.invoiceNumber} completed successfully!`);

      await fetchSales();
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to complete sale. Please try again.'));
    } finally {
      setCompletingSaleId(null);
    }
  };

  const handleReturnCreated = async () => {
    setReturningSaleId(null);

    await Promise.all([
      fetchSales(),
      Promise.resolve(setReturnsRefreshKey((previous) => previous + 1)),
    ]);

    alert('Sales return completed. Inventory stock has been updated.');
  };

  const handleSaleCreated = async () => {
    setShowCreateForm(false);
    await fetchSales();
  };

  const totalSales = sales.length;

  const totalSalesValue = sales.reduce(
    (total, sale) => total + Number(sale.totalAmount || 0),
    0,
  );

  const pendingSales = sales.filter(
    (sale) => sale.status === 'PENDING',
  ).length;

  const completedSales = sales.filter(
    (sale) => sale.status === 'COMPLETED',
  ).length;

  const getStatusStyle = (status: string) => {
    switch (status) {
      case 'COMPLETED':
        return 'bg-green-100 text-green-700';
      case 'PENDING':
        return 'bg-yellow-100 text-yellow-700';
      case 'CANCELLED':
        return 'bg-red-100 text-red-700';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="mx-auto max-w-7xl">

        {/* Page Header */}
        <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              Sales Management
            </h1>
            <p className="mt-1 text-sm text-gray-500">
              Manage customer sales, invoices and returns.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => {
                setLoading(true);
                void fetchSales();
                setReturnsRefreshKey((previous) => previous + 1);
              }}
              disabled={loading || completingSaleId !== null}
              className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-gray-700 hover:bg-gray-100 disabled:opacity-50"
            >
              <RefreshCw size={17} />
              Refresh
            </button>

            <button
              onClick={() => setShowCreateForm(!showCreateForm)}
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700"
            >
              <Plus size={18} />
              Create Sale
            </button>
          </div>
        </div>

        {/* Create Sale Form */}
        {showCreateForm && (
          <div className="mb-6">
            <CreateSaleForm
              onSaleCreated={handleSaleCreated}
              onCancel={() => setShowCreateForm(false)}
            />
          </div>
        )}

        {/* Create Sales Return Form */}
        {returningSaleId !== null && (
          <div className="mb-6">
            <CreateSaleReturnForm
              saleId={returningSaleId}
              onReturnCreated={handleReturnCreated}
              onCancel={() => setReturningSaleId(null)}
            />
          </div>
        )}

        {/* Sale Details */}
        {selectedSaleId !== null && (
          <div className="mb-6">
            <SaleDetails
              saleId={selectedSaleId}
              onClose={() => setSelectedSaleId(null)}
            />
          </div>
        )}

        {/* Return Details */}
        {selectedReturnId !== null && (
          <div className="mb-6">
            <SalesReturnDetails
              returnId={selectedReturnId}
              onClose={() => setSelectedReturnId(null)}
            />
          </div>
        )}

        {/* Error Message */}
        {error && (
          <div className="mb-4 rounded-lg bg-red-50 p-4 text-red-700">
            {error}
          </div>
        )}

        {/* Dashboard Cards */}
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">

          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm text-gray-500">Total Sales</p>
              <ShoppingCart className="text-blue-600" size={22} />
            </div>
            <h2 className="mt-3 text-2xl font-bold text-gray-900">
              {totalSales}
            </h2>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">Pending Sales</p>
            <h2 className="mt-3 text-2xl font-bold text-yellow-600">
              {pendingSales}
            </h2>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">Completed Sales</p>
            <h2 className="mt-3 text-2xl font-bold text-green-600">
              {completedSales}
            </h2>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm text-gray-500">Total Sales Value</p>
              <FileText className="text-purple-600" size={22} />
            </div>
            <h2 className="mt-3 text-2xl font-bold text-gray-900">
              ₹{totalSalesValue.toLocaleString('en-IN', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </h2>
          </div>

        </div>

        {/* Sales History */}
        <div className="mb-8 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">

          <div className="border-b border-gray-200 p-5">
            <h2 className="text-lg font-semibold text-gray-800">
              Sales History
            </h2>
          </div>

          {loading ? (
            <p className="p-6 text-center text-gray-500">
              Loading sales...
            </p>
          ) : sales.length === 0 ? (
            <p className="p-6 text-center text-gray-500">
              No sales found. Create your first sale.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-gray-600">
                  <tr>
                    <th className="px-5 py-3">Invoice Number</th>
                    <th className="px-5 py-3">Date</th>
                    <th className="px-5 py-3">Customer</th>
                    <th className="px-5 py-3">Items</th>
                    <th className="px-5 py-3">Total Amount</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Actions</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {sales.map((sale) => (
                    <tr key={sale.id} className="hover:bg-gray-50">
                      <td className="px-5 py-4">
                        <p className="font-medium text-gray-900">{sale.invoiceNumber}</p>
                        {sale.createdBy && (
                          <p className="text-xs text-gray-500">by {sale.createdBy.name}</p>
                        )}
                      </td>

                      <td className="px-5 py-4 text-gray-600">
                        {new Date(sale.saleDate).toLocaleDateString('en-IN')}
                      </td>

                      <td className="px-5 py-4 text-gray-700">
                        {sale.customer?.name || 'N/A'}
                      </td>

                      <td className="px-5 py-4 text-gray-600">
                        {sale.items?.length || 0}
                      </td>

                      <td className="px-5 py-4 font-medium text-gray-900">
                        ₹{Number(sale.totalAmount).toLocaleString('en-IN', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${getStatusStyle(
                            sale.status,
                          )}`}
                        >
                          {sale.status}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex flex-wrap items-center gap-2">

                          <button
                            onClick={() => {
                              setSelectedReturnId(null);
                              setSelectedSaleId(sale.id);
                            }}
                            className="flex items-center gap-1 rounded-lg bg-blue-50 px-3 py-2 text-xs font-medium text-blue-700 hover:bg-blue-100"
                          >
                            <Eye size={15} />
                            View
                          </button>

                          {sale.status === 'COMPLETED' && (
                            <button
                              onClick={() => {
                                setSelectedSaleId(null);
                                setReturningSaleId(sale.id);
                              }}
                              disabled={returningSaleId !== null}
                              className="flex items-center gap-1 rounded-lg bg-orange-50 px-3 py-2 text-xs font-medium text-orange-700 hover:bg-orange-100 disabled:opacity-50"
                            >
                              <RotateCcw size={15} />
                              Return
                            </button>
                          )}

                          {sale.status === 'PENDING' && (
                            <button
                              onClick={() => handleCompleteSale(sale)}
                              disabled={completingSaleId !== null}
                              className="flex items-center gap-2 rounded-lg bg-green-600 px-3 py-2 text-xs font-medium text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <CheckCircle size={15} />
                              {completingSaleId === sale.id
                                ? 'Completing...'
                                : 'Complete Sale'}
                            </button>
                          )}

                          {sale.status === 'PENDING' && (
                            <button
                              onClick={() => setCancellingSale(sale)}
                              disabled={completingSaleId !== null}
                              className="flex items-center gap-1 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
                            >
                              <Ban size={15} />
                              Cancel
                            </button>
                          )}

                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Sales Return History */}
        <SalesReturnsHistory
          refreshKey={returnsRefreshKey}
          onViewReturn={(returnId) => {
            setSelectedSaleId(null);
            setSelectedReturnId(returnId);
          }}
        />

      </div>

      {cancellingSale && (
        <CancelDialog
          title={`Cancel invoice ${cancellingSale.invoiceNumber}`}
          description="The sale is still pending, so no stock has left the warehouse. Its reserved stock becomes available again."
          onConfirm={handleCancelSale}
          onClose={() => setCancellingSale(null)}
        />
      )}
    </div>
  );
}

export default SalesPage;
