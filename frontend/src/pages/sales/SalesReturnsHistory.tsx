
import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, RotateCcw, Eye } from 'lucide-react';
import api from '../../services/api';
import { getErrorMessage } from '../../utils/errors';

interface SaleReturn {
  id: number;
  returnNumber: string;
  returnDate: string;
  totalAmount: string;
  notes: string | null;
  sale: {
    id: number;
    invoiceNumber: string;
    customer: {
      name: string;
    };
  };
  items: {
    id: number;
    quantity: number;
    sellingPrice: string;
    subtotal: string;
    product: {
      name: string;
      sku: string;
    };
  }[];
}

interface Props {
  onViewReturn?: (returnId: number) => void;
  refreshKey?: number;
}

function SalesReturnsHistory({
  onViewReturn,
  refreshKey = 0,
}: Props) {
  const [returns, setReturns] = useState<SaleReturn[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchReturns = useCallback(async () => {
    try {
      const response = await api.get('/sales/returns');

      const data = response.data;

      const returnList = Array.isArray(data)
        ? data
        : data?.value ?? data?.data ?? [];

      setReturns(returnList);
      setError('');
    } catch (err) {
      console.error('Failed to fetch sales returns:', err);
      setError(
        getErrorMessage(err, 'Failed to load sales return history.'),
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const load = async () => {
      await fetchReturns();
    };
    void load();
  }, [fetchReturns, refreshKey]);

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString('en-IN');
  };

  const formatCurrency = (amount: string | number) => {
    return `₹${Number(amount).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const totalReturns = returns.reduce(
    (sum, item) => sum + Number(item.totalAmount),
    0,
  );

  return (
    <div className="space-y-5 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <RotateCcw className="text-orange-600" size={22} />
            <h2 className="text-lg font-semibold text-gray-800">
              Sales Return History
            </h2>
          </div>

          <p className="mt-1 text-sm text-gray-500">
            View all recorded customer returns.
          </p>
        </div>

        <button
          onClick={fetchReturns}
          disabled={loading}
          className="flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          <RefreshCw
            size={16}
            className={loading ? 'animate-spin' : ''}
          />
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-lg bg-orange-50 p-4">
          <p className="text-sm text-orange-700">Total Returns</p>
          <p className="mt-1 text-2xl font-bold text-orange-800">
            {returns.length}
          </p>
        </div>

        <div className="rounded-lg bg-blue-50 p-4">
          <p className="text-sm text-blue-700">Total Return Amount</p>
          <p className="mt-1 text-2xl font-bold text-blue-800">
            {formatCurrency(totalReturns)}
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <p className="py-8 text-center text-gray-500">
          Loading return history...
        </p>
      ) : returns.length === 0 ? (
        <div className="py-10 text-center">
          <RotateCcw
            size={36}
            className="mx-auto mb-3 text-gray-300"
          />
          <p className="font-medium text-gray-600">
            No sales returns found.
          </p>
          <p className="mt-1 text-sm text-gray-400">
            Customer returns will appear here.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] text-left text-sm">
            <thead className="bg-gray-50 text-gray-600">
              <tr>
                <th className="px-4 py-3">Return Number</th>
                <th className="px-4 py-3">Original Invoice</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Return Date</th>
                <th className="px-4 py-3">Products</th>
                <th className="px-4 py-3">Return Amount</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100">
              {returns.map((item) => (
                <tr key={item.id} className="hover:bg-gray-50">
                  <td className="px-4 py-4 font-medium text-gray-800">
                    {item.returnNumber}
                  </td>

                  <td className="px-4 py-4 text-gray-600">
                    {item.sale?.invoiceNumber ?? '-'}
                  </td>

                  <td className="px-4 py-4 text-gray-600">
                    {item.sale?.customer?.name ?? '-'}
                  </td>

                  <td className="px-4 py-4 text-gray-600">
                    {formatDate(item.returnDate)}
                  </td>

                  <td className="px-4 py-4 text-gray-600">
                    {item.items?.length ?? 0}
                  </td>

                  <td className="px-4 py-4 font-semibold text-orange-700">
                    {formatCurrency(item.totalAmount)}
                  </td>

                  <td className="px-4 py-4">
                    <button
                      onClick={() => onViewReturn?.(item.id)}
                      disabled={!onViewReturn}
                      className="flex items-center gap-1 rounded-lg bg-blue-50 px-3 py-2 text-xs font-medium text-blue-700 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Eye size={14} />
                      View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default SalesReturnsHistory;
