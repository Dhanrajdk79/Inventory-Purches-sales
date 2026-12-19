import { useCallback, useEffect, useState } from 'react';
import { BookOpen, Info, RefreshCw } from 'lucide-react';

import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { canManageInventory } from '../../utils/roles';
import { getErrorMessage } from '../../utils/errors';
import { formatCurrency, productLabel, toList } from '../../utils/format';

import AddProductForm from './AddProductForm';
import EditProductForm from './EditProductForm';
import DeleteProductButton from './DeleteProductButton';
import StockAdjustmentForm from './StockAdjustmentForm';
import StockMovementHistory from './StockMovementHistory';
import LowStockAlerts from './LowStockAlerts';
import ProductLedger from './ProductLedger';
import { stockStatus, type InventoryItem } from './types';

type StockFilter = 'ALL' | 'OK' | 'LOW' | 'OUT';

const STATUS_BADGE = {
  OUT: { label: 'Out of Stock', style: 'bg-red-100 text-red-700' },
  LOW: { label: 'Low Stock', style: 'bg-orange-100 text-orange-700' },
  OK: { label: 'In Stock', style: 'bg-green-100 text-green-700' },
};

function InventoryPage() {
  const { user } = useAuth();
  const canManage = canManageInventory(user);

  const [products, setProducts] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showAddForm, setShowAddForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState<InventoryItem | null>(null);
  const [adjustingProduct, setAdjustingProduct] = useState<InventoryItem | null>(null);
  const [ledgerProduct, setLedgerProduct] = useState<InventoryItem | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [stockFilter, setStockFilter] = useState<StockFilter>('ALL');
  const [locationFilter, setLocationFilter] = useState('ALL');

  const [refreshKey, setRefreshKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const fetchProducts = useCallback(async () => {
    try {
      const response = await api.get('/inventory');
      setProducts(toList<InventoryItem>(response.data));
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load inventory.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const load = async () => {
      await fetchProducts();
    };
    void load();
  }, [fetchProducts]);

  // Reload stock and everything below it (alerts, movement history)
  const reloadAll = async () => {
    await fetchProducts();
    setRefreshKey((previous) => previous + 1);
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await reloadAll();
    } finally {
      setRefreshing(false);
    }
  };

  const closeForms = () => {
    setShowAddForm(false);
    setEditingProduct(null);
    setAdjustingProduct(null);
  };

  const locations = [
    ...new Set(products.map((p) => p.location).filter((l): l is string => !!l)),
  ].sort((a, b) => a.localeCompare(b));

  const term = searchTerm.trim().toLowerCase();
  const filteredProducts = products.filter((product) => {
    const matchesSearch =
      !term ||
      product.name.toLowerCase().includes(term) ||
      product.sku.toLowerCase().includes(term) ||
      (product.variant ?? '').toLowerCase().includes(term);

    const matchesStock =
      stockFilter === 'ALL' || stockStatus(product) === stockFilter;

    const matchesLocation =
      locationFilter === 'ALL' ||
      (locationFilter === 'NONE' ? !product.location : product.location === locationFilter);

    return matchesSearch && matchesStock && matchesLocation;
  });

  if (loading) {
    return <div className="p-8 text-center">Loading inventory...</div>;
  }

  if (error && products.length === 0) {
    return (
      <div className="p-8 text-center text-red-600">
        {error}
        <button onClick={handleRefresh} className="ml-3 font-semibold underline">
          Try again
        </button>
      </div>
    );
  }

  const lowStockCount = products.filter((p) => stockStatus(p) !== 'OK').length;
  const totalOnHand = products.reduce((total, p) => total + p.onHand, 0);
  const totalReserved = products.reduce((total, p) => total + p.reserved, 0);
  const totalIncoming = products.reduce((total, p) => total + p.incoming, 0);
  const inventoryValue = products.reduce(
    (total, p) => total + (Number(p.costPrice) || 0) * p.onHand,
    0,
  );

  return (
    <div className="min-h-screen bg-slate-100 p-4 sm:p-6 md:p-10">
      <div className="mx-auto max-w-7xl">
        {/* Heading */}
        <div className="mb-8 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-3xl font-bold text-slate-800">Inventory Management</h1>
            <p className="mt-2 text-slate-500">
              Stock on hand, reservations, incoming orders and the stock ledger.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={handleRefresh}
              disabled={refreshing}
              className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-3 text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
              {refreshing ? 'Refreshing...' : 'Refresh'}
            </button>

            {canManage && (
              <button
                onClick={() => {
                  const open = !showAddForm;
                  closeForms();
                  setShowAddForm(open);
                }}
                className="rounded-lg bg-blue-600 px-5 py-3 text-white hover:bg-blue-700"
              >
                {showAddForm ? 'Close Form' : '+ Add Product'}
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="mb-6 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>
        )}

        {showAddForm && (
          <div className="mb-8">
            <AddProductForm
              onProductAdded={async () => {
                await reloadAll();
                setShowAddForm(false);
              }}
              onCancel={() => setShowAddForm(false)}
            />
          </div>
        )}

        {editingProduct && (
          <div className="mb-8">
            <EditProductForm
              key={editingProduct.id}
              product={{ ...editingProduct, categoryId: editingProduct.category.id, price: Number(editingProduct.price), costPrice: Number(editingProduct.costPrice) }}
              onProductUpdated={async () => {
                await fetchProducts();
                setEditingProduct(null);
              }}
              onCancel={() => setEditingProduct(null)}
            />
          </div>
        )}

        {adjustingProduct && (
          <div className="mb-8">
            <StockAdjustmentForm
              key={adjustingProduct.id}
              productId={adjustingProduct.id}
              productName={productLabel(adjustingProduct)}
              unit={adjustingProduct.unit}
              currentQuantity={adjustingProduct.onHand}
              reservedQuantity={adjustingProduct.reserved}
              onAdjustmentCompleted={async () => {
                await reloadAll();
                setAdjustingProduct(null);
              }}
              onCancel={() => setAdjustingProduct(null)}
            />
          </div>
        )}

        {/* Summary */}
        <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-5">
          <SummaryCard label="Active Products" value={products.length} />
          <SummaryCard label="Low / Out of Stock" value={lowStockCount} tone="text-orange-600" />
          <SummaryCard label="Units on Hand" value={totalOnHand} tone="text-blue-600" hint={`${totalReserved} reserved`} />
          <SummaryCard label="Units Incoming" value={totalIncoming} tone="text-indigo-600" hint="On open purchase orders" />
          <SummaryCard
            label="Stock Value (cost)"
            value={formatCurrency(inventoryValue)}
            tone="text-emerald-600"
            small
          />
        </div>

        <div className="mb-4 flex items-start gap-2 rounded-lg bg-blue-50 p-3 text-sm text-blue-800">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            <strong>On hand</strong> is physically in stock. <strong>Reserved</strong> is on pending
            sales. <strong>Available</strong> = on hand − reserved, which is what can still be sold.{' '}
            <strong>Incoming</strong> is ordered from suppliers but not yet received.
          </p>
        </div>

        {/* Filters */}
        <div className="mb-6 flex flex-col gap-3 md:flex-row">
          <input
            type="text"
            placeholder="Search by name, SKU or variant..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="flex-1 rounded-lg border border-slate-300 px-4 py-3 outline-none focus:ring-2 focus:ring-blue-500"
          />

          <select
            value={stockFilter}
            onChange={(e) => setStockFilter(e.target.value as StockFilter)}
            aria-label="Stock status"
            className="rounded-lg border border-slate-300 bg-white px-4 py-3 outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="ALL">All stock levels</option>
            <option value="OK">In stock</option>
            <option value="LOW">Low stock</option>
            <option value="OUT">Out of stock</option>
          </select>

          <select
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            aria-label="Location"
            className="rounded-lg border border-slate-300 bg-white px-4 py-3 outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="ALL">All locations</option>
            {locations.map((location) => (
              <option key={location} value={location}>
                {location}
              </option>
            ))}
            <option value="NONE">No location set</option>
          </select>
        </div>

        {/* Inventory table */}
        <div className="overflow-hidden rounded-xl bg-white shadow-sm">
          <div className="border-b border-slate-200 p-5">
            <h2 className="text-lg font-semibold text-slate-800">Product Inventory</h2>
            <p className="mt-1 text-sm text-slate-500">
              Showing {filteredProducts.length} of {products.length} products
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] text-left text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="p-4">Product</th>
                  <th className="p-4">SKU</th>
                  <th className="p-4">Location</th>
                  <th className="p-4 text-right">On Hand</th>
                  <th className="p-4 text-right">Reserved</th>
                  <th className="p-4 text-right">Available</th>
                  <th className="p-4 text-right">Incoming</th>
                  <th className="p-4 text-right">Reorder at</th>
                  <th className="p-4">Status</th>
                  <th className="p-4">Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredProducts.map((product) => {
                  const badge = STATUS_BADGE[stockStatus(product)];
                  return (
                    <tr key={product.id} className="border-t border-slate-100 hover:bg-slate-50">
                      <td className="p-4">
                        <p className="font-medium text-slate-800">{product.name}</p>
                        <p className="text-xs text-slate-500">
                          {[product.variant, product.category?.name].filter(Boolean).join(' · ')}
                        </p>
                      </td>
                      <td className="p-4 text-slate-600">{product.sku}</td>
                      <td className="p-4 text-slate-600">{product.location || '—'}</td>
                      <td className="p-4 text-right font-semibold text-slate-800">
                        {product.onHand} <span className="text-xs font-normal text-slate-500">{product.unit}</span>
                      </td>
                      <td className="p-4 text-right text-amber-700">{product.reserved || '—'}</td>
                      <td className={`p-4 text-right font-semibold ${product.available > 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                        {product.available}
                      </td>
                      <td className="p-4 text-right text-indigo-700">{product.incoming || '—'}</td>
                      <td className="p-4 text-right text-slate-600">{product.minStock}</td>
                      <td className="p-4">
                        <span className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium ${badge.style}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="p-4">
                        <div className="flex items-center gap-3 whitespace-nowrap">
                          <button
                            onClick={() => setLedgerProduct(product)}
                            className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-slate-900"
                            title="Open the stock ledger of this product"
                          >
                            <BookOpen className="h-4 w-4" /> Ledger
                          </button>

                          {canManage && (
                            <>
                              <button
                                onClick={() => {
                                  closeForms();
                                  setEditingProduct(product);
                                }}
                                className="font-medium text-blue-600 hover:text-blue-800"
                              >
                                Edit
                              </button>
                              <button
                                onClick={() => {
                                  closeForms();
                                  setAdjustingProduct(product);
                                }}
                                className="font-medium text-emerald-600 hover:text-emerald-800"
                              >
                                Adjust
                              </button>
                              <DeleteProductButton
                                productId={product.id}
                                productName={product.name}
                                onProductDeleted={async () => {
                                  closeForms();
                                  await reloadAll();
                                }}
                              />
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

          {filteredProducts.length === 0 && (
            <p className="p-6 text-center text-slate-500">No matching products found.</p>
          )}
        </div>

        <LowStockAlerts refreshKey={refreshKey} />

        <div className="mt-10">
          <StockMovementHistory
            refreshKey={refreshKey}
            products={products}
            onOpenLedger={(productId) => {
              const product = products.find((p) => p.id === productId);
              if (product) setLedgerProduct(product);
            }}
          />
        </div>
      </div>

      {ledgerProduct && (
        <ProductLedger
          product={ledgerProduct}
          onClose={() => setLedgerProduct(null)}
        />
      )}
    </div>
  );
}

function SummaryCard({
  label,
  value,
  tone = 'text-slate-800',
  hint,
  small,
}: {
  label: string;
  value: string | number;
  tone?: string;
  hint?: string;
  small?: boolean;
}) {
  return (
    <div className="rounded-xl bg-white p-5 shadow-sm">
      <p className="text-sm text-slate-500">{label}</p>
      <p className={`mt-2 font-bold ${small ? 'text-xl' : 'text-3xl'} ${tone}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

export default InventoryPage;
