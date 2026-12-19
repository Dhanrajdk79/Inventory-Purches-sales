import { useCallback, useEffect, useState } from 'react';
import { Plus, RefreshCw, Search } from 'lucide-react';

import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { canManageInventory } from '../../utils/roles';
import { getErrorMessage } from '../../utils/errors';
import { formatCurrency, toList } from '../../utils/format';

import AddProductForm from '../inventory/AddProductForm';
import EditProductForm from '../inventory/EditProductForm';
import DeleteProductButton from '../inventory/DeleteProductButton';

interface Product {
  id: number;
  name: string;
  sku: string;
  variant: string | null;
  unit: string;
  location: string | null;
  description?: string | null;
  price: number;
  costPrice: number;
  quantity: number;
  minStock: number;
  categoryId: number;
  category?: { id: number; name: string };
}

function ProductsPage() {
  const { user } = useAuth();
  const canManage = canManageInventory(user);

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const fetchProducts = useCallback(async () => {
    try {
      const response = await api.get('/products');
      setProducts(toList<Product>(response.data));
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load products.'));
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

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchProducts();
    setRefreshing(false);
  };

  const term = searchTerm.trim().toLowerCase();
  const filteredProducts = products.filter(
    (product) =>
      !term ||
      product.name.toLowerCase().includes(term) ||
      product.sku.toLowerCase().includes(term) ||
      (product.variant ?? '').toLowerCase().includes(term) ||
      (product.category?.name ?? '').toLowerCase().includes(term),
  );

  return (
    <div className="min-h-screen bg-slate-100 p-4 sm:p-6 md:p-10">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-3xl font-bold text-slate-800">Product Management</h1>
            <p className="mt-2 text-slate-500">
              Product details, variants, units, locations, pricing and reorder levels.
            </p>
          </div>

          <div className="flex gap-3">
            <button
              onClick={handleRefresh}
              disabled={refreshing}
              className="flex items-center gap-2 rounded-lg border bg-white px-4 py-3 hover:bg-slate-50"
            >
              <RefreshCw className={refreshing ? 'animate-spin' : ''} size={17} />
              Refresh
            </button>

            {canManage && (
              <button
                onClick={() => {
                  setEditingProduct(null);
                  setShowAddForm(!showAddForm);
                }}
                className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-3 text-white hover:bg-blue-700"
              >
                <Plus size={18} />
                Add Product
              </button>
            )}
          </div>
        </div>

        {showAddForm && (
          <div className="mb-8">
            <AddProductForm
              onProductAdded={async () => {
                await fetchProducts();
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
              product={editingProduct}
              onProductUpdated={async () => {
                await fetchProducts();
                setEditingProduct(null);
              }}
              onCancel={() => setEditingProduct(null)}
            />
          </div>
        )}

        <div className="mb-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div className="rounded-xl bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Total Active Products</p>
            <h2 className="mt-2 text-3xl font-bold text-blue-600">{products.length}</h2>
          </div>
          <div className="rounded-xl bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Products Matching Search</p>
            <h2 className="mt-2 text-3xl font-bold text-purple-600">{filteredProducts.length}</h2>
          </div>
        </div>

        <div className="mb-6 flex items-center gap-3 rounded-xl bg-white px-4 py-3 shadow-sm">
          <Search className="text-slate-400" size={20} />
          <input
            type="text"
            placeholder="Search by name, SKU, variant or category..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full outline-none"
          />
        </div>

        {loading ? (
          <p className="p-8 text-center">Loading products...</p>
        ) : error ? (
          <div className="rounded-xl bg-white p-8 text-center text-red-600">
            {error}
            <button onClick={handleRefresh} className="ml-3 underline">
              Try again
            </button>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl bg-white shadow-sm">
            <div className="border-b p-5">
              <h2 className="font-semibold text-slate-800">Product List</h2>
              <p className="mt-1 text-sm text-slate-500">Showing {filteredProducts.length} products</p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="p-4">Product</th>
                    <th className="p-4">SKU</th>
                    <th className="p-4">Category</th>
                    <th className="p-4">Unit</th>
                    <th className="p-4">Location</th>
                    <th className="p-4 text-right">Selling Price</th>
                    <th className="p-4 text-right">Cost Price</th>
                    <th className="p-4 text-right">Reorder at</th>
                    {canManage && <th className="p-4">Actions</th>}
                  </tr>
                </thead>

                <tbody>
                  {filteredProducts.map((product) => (
                    <tr key={product.id} className="border-t hover:bg-slate-50">
                      <td className="p-4">
                        <p className="font-medium text-slate-800">{product.name}</p>
                        {product.variant && <p className="text-xs text-slate-500">{product.variant}</p>}
                      </td>
                      <td className="p-4 text-slate-600">{product.sku}</td>
                      <td className="p-4 text-slate-600">{product.category?.name || 'Uncategorized'}</td>
                      <td className="p-4 text-slate-600">{product.unit}</td>
                      <td className="p-4 text-slate-600">{product.location || '—'}</td>
                      <td className="p-4 text-right">{formatCurrency(product.price)}</td>
                      <td className="p-4 text-right">{formatCurrency(product.costPrice)}</td>
                      <td className="p-4 text-right">{product.minStock}</td>
                      {canManage && (
                        <td className="p-4">
                          <div className="flex items-center gap-3">
                            <button
                              onClick={() => {
                                setShowAddForm(false);
                                setEditingProduct(product);
                              }}
                              className="font-medium text-blue-600 hover:text-blue-800"
                            >
                              Edit
                            </button>
                            <DeleteProductButton
                              productId={product.id}
                              productName={product.name}
                              onProductDeleted={fetchProducts}
                            />
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {filteredProducts.length === 0 && (
              <p className="p-6 text-center text-slate-500">No products found.</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default ProductsPage;
