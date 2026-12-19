
import { useEffect, useState } from 'react';
import { Plus, Trash2, ShoppingCart } from 'lucide-react';
import api from '../../services/api';
import { getErrorMessage } from '../../utils/errors';
import { newDocumentNumber, productLabel, toList } from '../../utils/format';

interface Customer {
  id: number;
  name: string;
}

// From GET /inventory: `quantity` here is what can still be sold
// (on hand minus units reserved by other pending sales).
interface Product {
  id: number;
  name: string;
  sku: string;
  variant?: string | null;
  unit?: string;
  price: number | string;
  quantity: number;
  onHand: number;
}

interface InventoryRow {
  id: number;
  name: string;
  sku: string;
  variant: string | null;
  unit: string;
  price: string;
  onHand: number;
  available: number;
}

interface SaleItem {
  productId: number;
  quantity: number;
  sellingPrice: number;
}

interface CreateSaleFormProps {
  onSaleCreated: () => void;
  onCancel: () => void;
}

function CreateSaleForm({
  onSaleCreated,
  onCancel,
}: CreateSaleFormProps) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  const [invoiceNumber, setInvoiceNumber] = useState(() => newDocumentNumber('INV'));
  const [customerId, setCustomerId] = useState('');
  const [notes, setNotes] = useState('');

  const [items, setItems] = useState<SaleItem[]>([
    {
      productId: 0,
      quantity: 1,
      sellingPrice: 0,
    },
  ]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Load customers and sellable stock
  useEffect(() => {
    const fetchFormData = async () => {
      try {
        const [customerResponse, inventoryResponse] = await Promise.all([
          api.get('/customers'),
          api.get('/inventory'),
        ]);

        setCustomers(toList<Customer>(customerResponse.data));
        setProducts(
          toList<InventoryRow>(inventoryResponse.data).map((row) => ({
            id: row.id,
            name: row.name,
            sku: row.sku,
            variant: row.variant,
            unit: row.unit,
            price: row.price,
            quantity: Math.max(row.available, 0),
            onHand: row.onHand,
          })),
        );
      } catch (err) {
        setError(getErrorMessage(err, 'Unable to load customers or products.'));
      } finally {
        setLoading(false);
      }
    };

    void fetchFormData();
  }, []);

  // Update an item
  const updateItem = (
    index: number,
    field: keyof SaleItem,
    value: number,
  ) => {
    setItems((previousItems) =>
      previousItems.map((item, itemIndex) =>
        itemIndex === index
          ? { ...item, [field]: value }
          : item,
      ),
    );
  };

  // Select product and use its selling price
  const handleProductChange = (
    index: number,
    productId: number,
  ) => {
    const selectedProduct = products.find(
      (product) => product.id === productId,
    );

    setItems((previousItems) =>
      previousItems.map((item, itemIndex) =>
        itemIndex === index
          ? {
              ...item,
              productId,
              sellingPrice: selectedProduct
                ? Number(selectedProduct.price)
                : 0,
            }
          : item,
      ),
    );
  };

  // Add another product
  const addItem = () => {
    setItems((previousItems) => [
      ...previousItems,
      {
        productId: 0,
        quantity: 1,
        sellingPrice: 0,
      },
    ]);
  };

  // Remove product row
  const removeItem = (index: number) => {
    setItems((previousItems) =>
      previousItems.filter((_, itemIndex) => itemIndex !== index),
    );
  };

  // Calculate total
  const totalAmount = items.reduce(
    (total, item) =>
      total + item.quantity * item.sellingPrice,
    0,
  );

  // Submit sale
  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');

    if (!invoiceNumber.trim()) {
      setError('Invoice number is required.');
      return;
    }

    if (!customerId) {
      setError('Please select a customer.');
      return;
    }

    if (items.length === 0) {
      setError('Please add at least one product.');
      return;
    }

    for (const item of items) {
      if (!item.productId) {
        setError('Please select a product for every row.');
        return;
      }

      if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
        setError('Quantity must be a positive whole number.');
        return;
      }

      if (
        !Number.isFinite(item.sellingPrice) ||
        item.sellingPrice <= 0
      ) {
        setError('Selling price must be greater than zero.');
        return;
      }

      const selectedProduct = products.find(
        (product) => product.id === item.productId,
      );

      if (!selectedProduct) {
        setError('Selected product was not found.');
        return;
      }

      if (item.quantity > selectedProduct.quantity) {
        setError(
          `${productLabel(selectedProduct)} has only ${selectedProduct.quantity} ${selectedProduct.unit ?? 'units'} available (stock not already reserved by pending sales).`,
        );
        return;
      }
    }

    const selectedProductIds = items.map((item) => item.productId);

    if (new Set(selectedProductIds).size !== selectedProductIds.length) {
      setError('Please select each product only once.');
      return;
    }

    try {
      setSaving(true);

      await api.post('/sales', {
        invoiceNumber: invoiceNumber.trim(),
        customerId: Number(customerId),
        notes: notes.trim() || undefined,
        items: items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          sellingPrice: item.sellingPrice,
        })),
      });

      alert('Sale created successfully. It is now pending.');

      onSaleCreated();
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to create sale. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="mb-6 rounded-xl border border-gray-200 bg-white p-6">
        <p className="text-center text-gray-500">
          Loading customers and products...
        </p>
      </div>
    );
  }

  return (
    <div className="mb-6 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
      <div className="mb-6 flex items-center gap-3">
        <div className="rounded-lg bg-blue-100 p-3">
          <ShoppingCart className="text-blue-600" size={22} />
        </div>

        <div>
          <h2 className="text-xl font-bold text-gray-900">
            Create New Sale
          </h2>
          <p className="text-sm text-gray-500">
            Add customer and products to create a sale.
          </p>
        </div>
      </div>

      {error && (
        <div className="mb-5 rounded-lg bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit}>
        {/* Basic Details */}
        <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-2">

          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Invoice Number
            </label>

            <input
              type="text"
              value={invoiceNumber}
              onChange={(event) => setInvoiceNumber(event.target.value)}
              maxLength={50}
              required
              className="w-full rounded-lg border border-gray-300 px-4 py-2 outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Customer
            </label>

            <select
              value={customerId}
              onChange={(event) => setCustomerId(event.target.value)}
              required
              className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2 outline-none focus:border-blue-500"
            >
              <option value="">Select Customer</option>

              {customers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.name}
                </option>
              ))}
            </select>
          </div>

        </div>

        {/* Product Items */}
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-gray-800">
            Sale Products
          </h3>

          <button
            type="button"
            onClick={addItem}
            className="flex items-center gap-2 rounded-lg bg-blue-50 px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-100"
          >
            <Plus size={16} />
            Add Product
          </button>
        </div>

        <div className="space-y-4">
          {items.map((item, index) => {
            const selectedProduct = products.find(
              (product) => product.id === item.productId,
            );

            return (
              <div
                key={index}
                className="grid grid-cols-1 items-end gap-4 rounded-lg border border-gray-200 p-4 md:grid-cols-12"
              >
                <div className="md:col-span-5">
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    Product
                  </label>

                  <select
                    value={item.productId}
                    onChange={(event) =>
                      handleProductChange(index, Number(event.target.value))
                    }
                    required
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2"
                  >
                    <option value={0}>Select Product</option>

                    {products.map((product) => (
                      <option
                        key={product.id}
                        value={product.id}
                        disabled={
                          product.quantity <= 0 ||
                          items.some(
                            (otherItem, otherIndex) =>
                              otherIndex !== index &&
                              otherItem.productId === product.id,
                          )
                        }
                      >
                        {productLabel(product)} ({product.sku}) - Available: {product.quantity} {product.unit ?? ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    Quantity
                  </label>

                  <input
                    type="number"
                    min="1"
                    max={selectedProduct?.quantity}
                    value={item.quantity}
                    onChange={(event) =>
                      updateItem(index, 'quantity', Number(event.target.value))
                    }
                    required
                    className="w-full rounded-lg border border-gray-300 px-3 py-2"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    Selling Price (₹)
                  </label>

                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={item.sellingPrice}
                    onChange={(event) =>
                      updateItem(
                        index,
                        'sellingPrice',
                        Number(event.target.value),
                      )
                    }
                    required
                    className="w-full rounded-lg border border-gray-300 px-3 py-2"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    Subtotal
                  </label>

                  <p className="rounded-lg bg-gray-50 px-3 py-2 font-semibold text-gray-800">
                    ₹
                    {(item.quantity * item.sellingPrice).toLocaleString('en-IN', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </p>
                </div>

                <div className="flex justify-end md:col-span-1">
                  <button
                    type="button"
                    onClick={() => removeItem(index)}
                    disabled={items.length === 1}
                    title="Remove product"
                    className="rounded-lg bg-red-50 p-2 text-red-600 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Notes */}
        <div className="mt-6">
          <label className="mb-2 block text-sm font-medium text-gray-700">
            Notes (Optional)
          </label>

          <textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            maxLength={500}
            rows={3}
            placeholder="Enter any additional sale notes..."
            className="w-full rounded-lg border border-gray-300 px-4 py-2 outline-none focus:border-blue-500"
          />
        </div>

        {/* Total */}
        <div className="mt-6 flex justify-end">
          <div className="rounded-lg bg-blue-50 px-6 py-4 text-right">
            <p className="text-sm text-gray-600">
              Total Sale Amount
            </p>

            <p className="mt-1 text-2xl font-bold text-blue-700">
              ₹
              {totalAmount.toLocaleString('en-IN', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </p>
          </div>
        </div>

        {/* Form Actions */}
        <div className="mt-6 flex justify-end gap-3 border-t border-gray-200 pt-5">
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="rounded-lg border border-gray-300 px-5 py-2 font-medium text-gray-700 hover:bg-gray-50"
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={saving || customers.length === 0 || products.length === 0}
            className="rounded-lg bg-blue-600 px-5 py-2 font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? 'Creating Sale...' : 'Create Sale'}
          </button>
        </div>
      </form>
    </div>
  );
}

export default CreateSaleForm;
