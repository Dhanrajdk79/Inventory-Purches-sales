import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, PackageCheck, RefreshCw } from 'lucide-react';

import api from '../../services/api';
import { getErrorMessage } from '../../utils/errors';
import { productLabel, toList } from '../../utils/format';

interface LowStockProduct {
  id: number;
  name: string;
  sku: string;
  variant: string | null;
  unit: string;
  location: string | null;
  quantity: number;
  minStock: number;
  incoming: number;
  suggestedReorder: number;
  category: { name: string };
}

interface LowStockAlertsProps {
  refreshKey?: number;
}

// Products at or below their reorder level, with what is already on order
// and a suggested reorder quantity.
function LowStockAlerts({ refreshKey = 0 }: LowStockAlertsProps) {
  const [products, setProducts] = useState<LowStockProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchLowStockProducts = useCallback(async () => {
    try {
      const response = await api.get('/inventory/low-stock');
      setProducts(toList<LowStockProduct>(response.data));
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load low stock alerts.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const load = async () => {
      await fetchLowStockProducts();
    };
    void load();
  }, [fetchLowStockProducts, refreshKey]);

  return (
    <div className="mt-8 overflow-hidden rounded-xl bg-white shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 p-5">
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-orange-100 p-2">
            <AlertTriangle className="h-5 w-5 text-orange-600" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-800">Low Stock Alerts</h2>
            <p className="text-sm text-slate-500">
              At or below the reorder level. Suggested order = 2 × reorder level − on hand − incoming.
            </p>
          </div>
        </div>

        <button
          onClick={() => {
            setLoading(true);
            void fetchLowStockProducts();
          }}
          disabled={loading}
          className="flex items-center gap-2 text-blue-600 hover:text-blue-800 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {loading ? (
        <p className="p-6 text-center text-slate-500">Loading low stock alerts...</p>
      ) : error ? (
        <p className="p-6 text-center text-red-600">{error}</p>
      ) : products.length === 0 ? (
        <div className="p-8 text-center">
          <PackageCheck className="mx-auto mb-3 h-10 w-10 text-green-600" />
          <p className="font-medium text-slate-700">All products are sufficiently stocked.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px] text-left text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="p-4">Product</th>
                <th className="p-4">SKU</th>
                <th className="p-4">Location</th>
                <th className="p-4 text-right">On Hand</th>
                <th className="p-4 text-right">Reorder at</th>
                <th className="p-4 text-right">Incoming</th>
                <th className="p-4 text-right">Suggested order</th>
                <th className="p-4">Status</th>
              </tr>
            </thead>
            <tbody>
              {products.map((product) => (
                <tr key={product.id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="p-4">
                    <p className="font-medium text-slate-800">{productLabel(product)}</p>
                    <p className="text-xs text-slate-500">{product.category?.name}</p>
                  </td>
                  <td className="p-4 text-slate-600">{product.sku}</td>
                  <td className="p-4 text-slate-600">{product.location || '—'}</td>
                  <td className="p-4 text-right font-semibold text-red-600">
                    {product.quantity} <span className="text-xs font-normal text-slate-500">{product.unit}</span>
                  </td>
                  <td className="p-4 text-right text-slate-600">{product.minStock}</td>
                  <td className="p-4 text-right text-indigo-700">{product.incoming || '—'}</td>
                  <td className="p-4 text-right font-semibold text-slate-800">
                    {product.suggestedReorder > 0 ? product.suggestedReorder : 'Covered'}
                  </td>
                  <td className="p-4">
                    {product.quantity === 0 ? (
                      <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-medium text-red-700">Out of Stock</span>
                    ) : (
                      <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-medium text-orange-700">Low Stock</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="border-t border-slate-100 p-4 text-sm text-slate-500">
        Total alerts: <strong>{products.length}</strong>
      </div>
    </div>
  );
}

export default LowStockAlerts;
