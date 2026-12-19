
import { useEffect, useState } from 'react';
import { Plus, Trash2, Save, X } from 'lucide-react';
import api from '../../services/api';
import { getErrorMessage } from '../../utils/errors';
import { newDocumentNumber, productLabel, toList, todayInput } from '../../utils/format';

interface Supplier {
  id: number;
  name: string;
}

interface Product {
  id: number;
  name: string;
  sku: string;
  variant?: string | null;
  unit?: string;
  costPrice: string | number;
}

interface PurchaseItem {
  productId: string;
  quantity: number;
  purchasePrice: number;
}

interface CreatePurchaseFormProps {
  onPurchaseCreated: () => void;
  onCancel: () => void;
}

function CreatePurchaseForm({
  onPurchaseCreated,
  onCancel,
}: CreatePurchaseFormProps) {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [purchaseNumber, setPurchaseNumber] = useState(() => newDocumentNumber('PO'));
  const [expectedDate, setExpectedDate] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<PurchaseItem[]>([
    { productId: '', quantity: 1, purchasePrice: 0 },
  ]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchFormData = async () => {
      try {
        const [supplierResponse, productResponse] = await Promise.all([
          api.get('/suppliers'),
          api.get('/products'),
        ]);

        const supplierData = supplierResponse.data;
        const productData = productResponse.data;

        setSuppliers(toList<Supplier>(supplierData));
        setProducts(toList<Product>(productData));
      } catch (err) {
        console.error('Failed to load purchase form data:', err);
        setError('Unable to load suppliers or products. Check the backend.');
      }
    };

    fetchFormData();
  }, []);

  const handleProductChange = (index: number, productId: string) => {
    const selectedProduct = products.find(
      (product) => product.id === Number(productId)
    );

    setItems((previousItems) =>
      previousItems.map((item, i) =>
        i === index
          ? {
              ...item,
              productId,
              purchasePrice: selectedProduct
                ? Number(selectedProduct.costPrice)
                : 0,
            }
          : item
      )
    );
  };

  const updateItem = (
    index: number,
    field: 'quantity' | 'purchasePrice',
    value: number
  ) => {
    setItems((previousItems) =>
      previousItems.map((item, i) =>
        i === index ? { ...item, [field]: value } : item
      )
    );
  };

  const addItem = () => {
    setItems((previousItems) => [
      ...previousItems,
      { productId: '', quantity: 1, purchasePrice: 0 },
    ]);
  };

  const removeItem = (index: number) => {
    setItems((previousItems) =>
      previousItems.filter((_, i) => i !== index)
    );
  };

  const totalAmount = items.reduce(
    (total, item) =>
      total + item.quantity * item.purchasePrice,
    0
  );

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');

    if (!purchaseNumber.trim()) {
      setError('Please enter a purchase number.');
      return;
    }

    if (!supplierId) {
      setError('Please select a supplier.');
      return;
    }

    if (expectedDate && expectedDate < todayInput()) {
      setError('The expected delivery date cannot be in the past.');
      return;
    }

    const productIds = items.map((item) => item.productId);
    if (new Set(productIds).size !== productIds.length) {
      setError('Each product can appear only once. Increase the quantity instead.');
      return;
    }

    if (
      items.length === 0 ||
      items.some(
        (item) =>
          !item.productId ||
          !Number.isInteger(item.quantity) ||
          item.quantity <= 0 ||
          !Number.isFinite(item.purchasePrice) ||
          item.purchasePrice < 0
      )
    ) {
      setError('Please select products and enter valid quantities and prices.');
      return;
    }

    try {
      setLoading(true);

      await api.post('/purchases', {
        purchaseNumber: purchaseNumber.trim(),
        supplierId: Number(supplierId),
        notes: notes.trim() || undefined,
        expectedDate: expectedDate || undefined,
        items: items.map((item) => ({
          productId: Number(item.productId),
          quantity: item.quantity,
          purchasePrice: item.purchasePrice,
        })),
      });

      onPurchaseCreated();
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to create purchase. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mb-6 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-800">
            Create New Purchase
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Enter supplier and purchased product details.
          </p>
        </div>

        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
        >
          <X size={20} />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Purchase Number
            </label>
            <input
              type="text"
              value={purchaseNumber}
              onChange={(e) => setPurchaseNumber(e.target.value)}
              required
              className="w-full rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Supplier
            </label>
            <select
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              required
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 outline-none focus:border-blue-500"
            >
              <option value="">Select supplier</option>
              {suppliers.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>
                  {supplier.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="expected-date" className="mb-1 block text-sm font-medium text-gray-700">
              Expected Delivery (optional)
            </label>
            <input
              id="expected-date"
              type="date"
              min={todayInput()}
              value={expectedDate}
              onChange={(e) => setExpectedDate(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-semibold text-gray-800">
              Purchase Items
            </h3>

            <button
              type="button"
              onClick={addItem}
              className="flex items-center gap-1 rounded-lg bg-blue-50 px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-100"
            >
              <Plus size={16} />
              Add Item
            </button>
          </div>

          <div className="space-y-3">
            {items.map((item, index) => (
              <div
                key={index}
                className="grid gap-3 rounded-lg border border-gray-200 p-4 md:grid-cols-12"
              >
                <div className="md:col-span-5">
                  <label className="mb-1 block text-sm text-gray-600">
                    Product
                  </label>
                  <select
                    value={item.productId}
                    onChange={(e) =>
                      handleProductChange(index, e.target.value)
                    }
                    required
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2"
                  >
                    <option value="">Select product</option>
                    {products.map((product) => (
                      <option key={product.id} value={product.id}>
                        {productLabel(product)} ({product.sku})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className="mb-1 block text-sm text-gray-600">
                    Quantity
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={item.quantity}
                    onChange={(e) =>
                      updateItem(index, 'quantity', Number(e.target.value))
                    }
                    required
                    className="w-full rounded-lg border border-gray-300 px-3 py-2"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="mb-1 block text-sm text-gray-600">
                    Purchase Price (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={item.purchasePrice}
                    onChange={(e) =>
                      updateItem(
                        index,
                        'purchasePrice',
                        Number(e.target.value)
                      )
                    }
                    required
                    className="w-full rounded-lg border border-gray-300 px-3 py-2"
                  />
                </div>

                <div className="flex items-end justify-between md:col-span-2">
                  <div>
                    <p className="text-xs text-gray-500">Subtotal</p>
                    <p className="font-semibold text-gray-800">
                      ₹
                      {(
                        item.quantity * item.purchasePrice
                      ).toFixed(2)}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => removeItem(index)}
                    disabled={items.length === 1}
                    className="rounded-lg p-2 text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-30"
                    title="Remove item"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">
            Notes (Optional)
          </label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            placeholder="Enter purchase notes..."
            className="w-full rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-blue-500"
          />
        </div>

        <div className="flex flex-col gap-3 rounded-lg bg-gray-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-gray-500">Total Purchase Amount</p>
            <p className="text-2xl font-bold text-gray-900">
              ₹{totalAmount.toFixed(2)}
            </p>
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-gray-300 px-4 py-2 text-gray-700 hover:bg-gray-100"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={loading || suppliers.length === 0 || products.length === 0}
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2 font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save size={17} />
              {loading ? 'Creating...' : 'Create Purchase'}
            </button>
          </div>
        </div>

        {error && (
          <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}
      </form>
    </div>
  );
}

export default CreatePurchaseForm;
