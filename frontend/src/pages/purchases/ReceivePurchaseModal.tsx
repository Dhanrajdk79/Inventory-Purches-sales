import { useState, type FormEvent } from 'react';
import { PackageCheck } from 'lucide-react';

import api from '../../services/api';
import Modal from '../../components/ui/Modal';
import { getErrorMessage } from '../../utils/errors';
import type { Purchase } from './types';

interface ReceivePurchaseModalProps {
  purchase: Purchase;
  onReceived: (updated: Purchase) => void;
  onClose: () => void;
}

// Goods received note: enter how many units of each line arrived.
// Defaults to everything outstanding; lower a number for a partial receipt.
function ReceivePurchaseModal({ purchase, onReceived, onClose }: ReceivePurchaseModalProps) {
  const openLines = purchase.items.filter(
    (item) => item.quantity - item.receivedQuantity > 0,
  );

  const [quantities, setQuantities] = useState<Record<number, string>>(() =>
    Object.fromEntries(
      openLines.map((item) => [item.id, String(item.quantity - item.receivedQuantity)]),
    ),
  );
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const lines = openLines.map((item) => {
    const outstanding = item.quantity - item.receivedQuantity;
    const raw = quantities[item.id] ?? '';
    const value = raw === '' ? 0 : Number(raw);
    const invalid = !Number.isInteger(value) || value < 0 || value > outstanding;
    return { item, outstanding, value, invalid };
  });

  const totalReceiving = lines.reduce((sum, line) => sum + (line.invalid ? 0 : line.value), 0);
  const hasInvalid = lines.some((line) => line.invalid);
  const isPartial = lines.some((line) => line.value < line.outstanding);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');

    if (hasInvalid) {
      setError('Each quantity must be a whole number between 0 and what is outstanding.');
      return;
    }
    if (totalReceiving === 0) {
      setError('Enter at least one quantity to receive.');
      return;
    }

    try {
      setSaving(true);
      const response = await api.patch<Purchase>(`/purchases/${purchase.id}/receive`, {
        items: lines
          .filter((line) => line.value > 0)
          .map((line) => ({ purchaseItemId: line.item.id, quantity: line.value })),
        notes: notes.trim() || undefined,
      });
      onReceived(response.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to receive goods. Please try again.'));
      setSaving(false);
    }
  };

  return (
    <Modal
      size="lg"
      title={`Receive goods — ${purchase.purchaseNumber}`}
      description={`From ${purchase.supplier?.name ?? 'supplier'}. Enter what actually arrived; anything left stays outstanding.`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="overflow-x-auto rounded-lg border border-gray-200">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="bg-gray-50 text-gray-600">
              <tr>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3 text-right">Ordered</th>
                <th className="px-4 py-3 text-right">Received</th>
                <th className="px-4 py-3 text-right">Outstanding</th>
                <th className="px-4 py-3">Receiving now</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {lines.map(({ item, outstanding, invalid }) => (
                <tr key={item.id}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-gray-900">{item.product.name}</p>
                    <p className="text-xs text-gray-500">{item.product.sku}</p>
                  </td>
                  <td className="px-4 py-3 text-right text-gray-700">{item.quantity}</td>
                  <td className="px-4 py-3 text-right text-gray-700">{item.receivedQuantity}</td>
                  <td className="px-4 py-3 text-right font-medium text-gray-900">{outstanding}</td>
                  <td className="px-4 py-3">
                    <label className="sr-only" htmlFor={`receive-${item.id}`}>
                      Units of {item.product.name} received now
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id={`receive-${item.id}`}
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={outstanding}
                        step={1}
                        value={quantities[item.id] ?? ''}
                        onChange={(event) =>
                          setQuantities((previous) => ({
                            ...previous,
                            [item.id]: event.target.value,
                          }))
                        }
                        aria-invalid={invalid}
                        className={`w-24 rounded-lg border px-3 py-2 outline-none focus:border-blue-500 ${
                          invalid ? 'border-red-400 bg-red-50' : 'border-gray-300'
                        }`}
                      />
                      <span className="text-xs text-gray-500">{item.product.unit ?? 'pcs'}</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div>
          <label htmlFor="receipt-notes" className="mb-1 block text-sm font-medium text-gray-700">
            Receipt notes (optional)
          </label>
          <input
            id="receipt-notes"
            type="text"
            maxLength={200}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="e.g. Delivery note DN-4512, 1 carton short"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-blue-500"
          />
        </div>

        {error && (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="flex flex-col gap-3 rounded-lg bg-gray-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-gray-600">
            Receiving <strong className="text-gray-900">{totalReceiving}</strong> unit(s)
            {isPartial && totalReceiving > 0 && (
              <span className="ml-1 text-blue-700">— partial receipt, the rest stays on order</span>
            )}
          </p>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-gray-300 px-4 py-2 text-gray-700 hover:bg-gray-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || hasInvalid || totalReceiving === 0}
              className="flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2 font-medium text-white hover:bg-green-700 disabled:opacity-50"
            >
              <PackageCheck size={17} />
              {saving ? 'Saving...' : 'Confirm receipt'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

export default ReceivePurchaseModal;
