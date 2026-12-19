import { useCallback, useEffect, useState } from 'react';
import { BookOpen, History, RefreshCw } from 'lucide-react';

import api from '../../services/api';
import { getErrorMessage } from '../../utils/errors';
import { enumLabel, formatDateTime, productLabel, toList } from '../../utils/format';
import { MOVEMENT_STYLE, MOVEMENT_TYPES, type StockMovement } from './types';

interface Filters {
  productId: string;
  type: string;
  from: string;
  to: string;
}

const NO_FILTERS: Filters = { productId: '', type: '', from: '', to: '' };

interface StockMovementHistoryProps {
  refreshKey: number;
  products: { id: number; name: string; sku: string; variant?: string | null }[];
  onOpenLedger?: (productId: number) => void;
}

// Every stock change across all products, newest first. Each row shows
// the balance before and after, and who made the change.
function StockMovementHistory({ refreshKey, products, onOpenLedger }: StockMovementHistoryProps) {
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchMovements = useCallback(async (active: Filters) => {
    try {
      const response = await api.get('/inventory/movements', {
        params: {
          productId: active.productId || undefined,
          type: active.type || undefined,
          from: active.from || undefined,
          to: active.to || undefined,
          limit: 300,
        },
      });
      setMovements(toList<StockMovement>(response.data));
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load stock movement history.'));
    } finally {
      setLoading(false);
    }
  }, []);

  // Reload when the page asks for it (after an adjustment etc.) or the
  // filters change.
  useEffect(() => {
    const load = async () => {
      await fetchMovements(filters);
    };
    void load();
  }, [fetchMovements, filters, refreshKey]);

  const updateFilter = (name: keyof Filters, value: string) => {
    setLoading(true);
    setFilters((previous) => ({ ...previous, [name]: value }));
  };

  const hasFilters = Object.values(filters).some(Boolean);

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-blue-100 p-3">
            <History className="h-6 w-6 text-blue-600" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-gray-800">Stock Movement History</h2>
            <p className="mt-1 text-sm text-gray-500">
              The stock ledger: opening stock, purchases, sales, returns, adjustments and damage.
            </p>
          </div>
        </div>

        <button
          onClick={() => {
            setLoading(true);
            void fetchMovements(filters);
          }}
          disabled={loading}
          className="flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <select
          value={filters.productId}
          onChange={(e) => updateFilter('productId', e.target.value)}
          aria-label="Product"
          className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm lg:col-span-2"
        >
          <option value="">All products</option>
          {products.map((product) => (
            <option key={product.id} value={product.id}>
              {productLabel(product)} — {product.sku}
            </option>
          ))}
        </select>

        <select
          value={filters.type}
          onChange={(e) => updateFilter('type', e.target.value)}
          aria-label="Movement type"
          className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All types</option>
          {MOVEMENT_TYPES.map((type) => (
            <option key={type} value={type}>
              {enumLabel(type)}
            </option>
          ))}
        </select>

        <input
          type="date"
          value={filters.from}
          onChange={(e) => updateFilter('from', e.target.value)}
          aria-label="From date"
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
        />
        <input
          type="date"
          value={filters.to}
          onChange={(e) => updateFilter('to', e.target.value)}
          aria-label="To date"
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
        />
      </div>

      {hasFilters && (
        <button
          onClick={() => {
            setLoading(true);
            setFilters(NO_FILTERS);
          }}
          className="mb-4 text-sm font-medium text-blue-600 hover:underline"
        >
          Clear filters
        </button>
      )}

      {loading ? (
        <p className="py-8 text-center text-gray-500">Loading stock movements...</p>
      ) : error ? (
        <div className="rounded-lg bg-red-50 p-4 text-sm text-red-600">{error}</div>
      ) : movements.length === 0 ? (
        <p className="py-8 text-center text-gray-500">No stock movements found.</p>
      ) : (
        <>
          <p className="mb-3 text-sm text-gray-500">
            {movements.length} record{movements.length === 1 ? '' : 's'}
            {movements.length >= 300 && ' (latest 300 — narrow the filters to see older ones)'}
          </p>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] text-left text-sm">
              <thead className="border-b bg-gray-50 text-gray-600">
                <tr>
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 text-right">Change</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">By</th>
                  <th className="px-4 py-3">Notes</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {movements.map((movement) => (
                  <tr key={movement.id} className="hover:bg-gray-50">
                    <td className="whitespace-nowrap px-4 py-3 text-gray-600">
                      {formatDateTime(movement.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-gray-800">{movement.product?.name ?? 'Unknown product'}</p>
                      <p className="text-xs text-gray-500">{movement.product?.sku}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${MOVEMENT_STYLE[movement.type] ?? 'bg-gray-100 text-gray-700'}`}>
                        {enumLabel(movement.type)}
                      </span>
                    </td>
                    <td className={`px-4 py-3 text-right font-bold ${movement.quantity > 0 ? 'text-green-600' : 'text-red-600'}`}>
                      {movement.quantity > 0 ? '+' : ''}
                      {movement.quantity}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <span className="text-gray-400">{movement.balanceBefore} → </span>
                      <span className="font-semibold text-gray-800">{movement.balanceAfter}</span>
                    </td>
                    <td className="px-4 py-3 text-gray-600">{movement.reference || '—'}</td>
                    <td className="px-4 py-3 text-gray-600">{movement.createdBy?.name ?? 'System'}</td>
                    <td className="max-w-xs px-4 py-3 text-gray-500">
                      <div className="flex items-start justify-between gap-2">
                        <span>{movement.notes || '—'}</span>
                        {onOpenLedger && (
                          <button
                            onClick={() => onOpenLedger(movement.productId)}
                            title="Open this product's ledger"
                            aria-label="Open this product's ledger"
                            className="shrink-0 text-slate-400 hover:text-slate-700"
                          >
                            <BookOpen className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

export default StockMovementHistory;
