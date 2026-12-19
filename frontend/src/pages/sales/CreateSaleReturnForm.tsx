
import { useCallback, useEffect, useState } from 'react';
import { X, RotateCcw, Package, RefreshCw } from 'lucide-react';
import api from '../../services/api';
import { getErrorMessage } from '../../utils/errors';

interface SaleItem {
  id: number;
  quantity: number;
  sellingPrice: string;
  subtotal: string;
  product: {
    id: number;
    name: string;
    sku: string;
  };
}

interface Sale {
  id: number;
  invoiceNumber: string;
  status: string;
  customer: {
    name: string;
  };
  items: SaleItem[];
}

interface ReturnRecord {
  saleId: number;
  items: {
    saleItemId: number;
    quantity: number;
  }[];
}

interface CreateSaleReturnFormProps {
  saleId: number;
  onReturnCreated: () => void;
  onCancel: () => void;
}

function CreateSaleReturnForm({
  saleId,
  onReturnCreated,
  onCancel,
}: CreateSaleReturnFormProps) {
  const [sale, setSale] = useState<Sale | null>(null);
  const [returnQuantities, setReturnQuantities] = useState<
    Record<number, number>
  >({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notes, setNotes] = useState('');

  const fetchSaleAndReturns = useCallback(async () => {
    try {
      const [saleResponse, returnsResponse] = await Promise.all([
        api.get(`/sales/${saleId}`),
        api.get('/sales/returns'),
      ]);

      const saleData = saleResponse.data?.value ?? saleResponse.data?.data ?? saleResponse.data;

      const returnData = returnsResponse.data;
      const returnList = Array.isArray(returnData)
        ? returnData
        : Array.isArray(returnData.value)
          ? returnData.value
          : Array.isArray(returnData.data)
            ? returnData.data
            : [];

      if (saleData.status !== 'COMPLETED') {
        setError('Only completed sales can be returned.');
        return;
      }

      const previousReturns = returnList.filter(
        (record: ReturnRecord) => record.saleId === saleId,
      );

      const quantities: Record<number, number> = {};

      saleData.items.forEach((item: SaleItem) => {
        const alreadyReturned = previousReturns.reduce(
          (total: number, record: ReturnRecord) => {
            const returnedItem = record.items?.find(
              (returnItem) => returnItem.saleItemId === item.id,
            );

            return total + (returnedItem?.quantity || 0);
          },
          0,
        );

        const remaining = item.quantity - alreadyReturned;

        if (remaining > 0) {
          quantities[item.id] = 0;
        }
      });

      setSale(saleData);
      setReturnQuantities(quantities);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load sale details.'));
    } finally {
      setLoading(false);
    }
  }, [saleId]);

  useEffect(() => {
    const load = async () => {
      await fetchSaleAndReturns();
    };
    void load();
  }, [fetchSaleAndReturns]);

  const getAlreadyReturned = (saleItemId: number) => {
    if (!sale) return 0;

    // Remaining quantities are enforced again by the backend.
    return sale.items.find((item) => item.id === saleItemId)?.quantity || 0;
  };

  const handleQuantityChange = (saleItemId: number, value: string) => {
    const quantity = Number(value);

    setReturnQuantities((previous) => ({
      ...previous,
      [saleItemId]: quantity >= 0 ? quantity : 0,
    }));
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!sale) return;

    const items = sale.items
      .filter((item) => (returnQuantities[item.id] || 0) > 0)
      .map((item) => ({
        saleItemId: item.id,
        quantity: returnQuantities[item.id],
      }));

    if (items.length === 0) {
      setError('Please select at least one product quantity to return.');
      return;
    }

    const returnNumber = `RET-${new Date()
      .toISOString()
      .slice(0, 10)
      .replace(/-/g, '')}-${Date.now().toString().slice(-6)}`;

    try {
      setSubmitting(true);
      setError('');

      await api.post('/sales/returns', {
        returnNumber,
        saleId: sale.id,
        notes,
        items,
      });

      alert(`Sales return ${returnNumber} created successfully!`);

      onReturnCreated();
    } catch (err) {
      console.error('Failed to create sales return:', err);

      const message =
        getErrorMessage(err, 'Unable to create sales return. Please try again.');

      setError(Array.isArray(message) ? message.join(', ') : message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="mb-6 rounded-xl border border-gray-200 bg-white p-8 text-center">
        <RefreshCw className="mx-auto mb-3 animate-spin text-blue-600" size={24} />
        <p className="text-gray-500">Loading sale details...</p>
      </div>
    );
  }

  if (!sale || error && !sale) {
    return (
      <div className="mb-6 rounded-xl border border-red-200 bg-white p-6">
        <p className="mb-4 text-red-600">{error || 'Sale not found.'}</p>
        <button
          onClick={onCancel}
          className="rounded-lg border border-gray-300 px-4 py-2 text-gray-700 hover:bg-gray-50"
        >
          Close
        </button>
      </div>
    );
  }

  return (
    <div className="mb-6 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-gray-200 p-5">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">
            Create Sales Return
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Invoice: {sale.invoiceNumber} | Customer: {sale.customer?.name}
          </p>
        </div>

        <button
          onClick={onCancel}
          className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
          aria-label="Close return form"
        >
          <X size={20} />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5 p-5">
        {error && (
          <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div>
          <h3 className="mb-3 flex items-center gap-2 font-semibold text-gray-800">
            <Package size={18} />
            Select products to return
          </h3>

          <div className="overflow-x-auto rounded-lg border border-gray-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Sold Qty</th>
                  <th className="px-4 py-3">Price</th>
                  <th className="px-4 py-3">Return Qty</th>
                  <th className="px-4 py-3">Return Amount</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {sale.items.map((item) => {
                  const quantity = returnQuantities[item.id] || 0;

                  return (
                    <tr key={item.id}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-gray-900">
                          {item.product.name}
                        </p>
                        <p className="text-xs text-gray-500">
                          {item.product.sku}
                        </p>
                      </td>

                      <td className="px-4 py-3">{item.quantity}</td>

                      <td className="px-4 py-3">
                        ₹{Number(item.sellingPrice).toFixed(2)}
                      </td>

                      <td className="px-4 py-3">
                        {quantity > 0 ? (
                          <input
                            type="number"
                            min="0"
                            max={getAlreadyReturned(item.id)}
                            step="1"
                            value={quantity}
                            onChange={(event) =>
                              handleQuantityChange(item.id, event.target.value)
                            }
                            className="w-20 rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-blue-500"
                          />
                        ) : (
                          <input
                            type="number"
                            min="0"
                            max={getAlreadyReturned(item.id)}
                            step="1"
                            value={quantity}
                            onChange={(event) =>
                              handleQuantityChange(item.id, event.target.value)
                            }
                            className="w-20 rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-blue-500"
                          />
                        )}
                      </td>

                      <td className="px-4 py-3 font-medium text-gray-900">
                        ₹{(quantity * Number(item.sellingPrice)).toFixed(2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-gray-700">
            Return Notes
          </label>

          <textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            rows={3}
            maxLength={500}
            placeholder="Enter reason for product return..."
            className="w-full rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-blue-500"
          />
        </div>

        <div className="rounded-lg bg-blue-50 p-4">
          <p className="text-sm text-blue-700">Total Return Amount</p>
          <p className="mt-1 text-2xl font-bold text-blue-800">
            ₹
            {sale.items
              .reduce(
                (total, item) =>
                  total +
                  (returnQuantities[item.id] || 0) *
                    Number(item.sellingPrice),
                0,
              )
              .toFixed(2)}
          </p>
        </div>

        <div className="flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="rounded-lg border border-gray-300 px-4 py-2 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={submitting}
            className="flex items-center gap-2 rounded-lg bg-orange-600 px-5 py-2 font-medium text-white hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RotateCcw size={17} />
            {submitting ? 'Processing Return...' : 'Create Return'}
          </button>
        </div>
      </form>
    </div>
  );
}

export default CreateSaleReturnForm;
