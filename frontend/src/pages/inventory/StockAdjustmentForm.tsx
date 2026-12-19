import { useState } from 'react';
import api from '../../services/api';
import { getErrorMessage } from '../../utils/errors';

interface StockAdjustmentFormProps {
  productId: number;
  productName: string;
  unit?: string;
  currentQuantity: number;
  reservedQuantity?: number;
  onAdjustmentCompleted: () => void;
  onCancel: () => void;
}

type Mode = 'INCREASE' | 'DECREASE' | 'DAMAGE';

const MODES: { value: Mode; label: string; help: string }[] = [
  { value: 'INCREASE', label: 'Increase stock (+)', help: 'Stock count found more units, goods found, etc.' },
  { value: 'DECREASE', label: 'Decrease stock (−)', help: 'Stock count found fewer units, correction of an error.' },
  { value: 'DAMAGE', label: 'Write off damaged / expired (−)', help: 'Recorded as a DAMAGE movement for loss reporting.' },
];

// Records an ADJUSTMENT or DAMAGE movement in the stock ledger.
function StockAdjustmentForm({
  productId,
  productName,
  unit = 'units',
  currentQuantity,
  reservedQuantity = 0,
  onAdjustmentCompleted,
  onCancel,
}: StockAdjustmentFormProps) {
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [mode, setMode] = useState<Mode>('INCREASE');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const entered = Number(quantity);
  const validEntry = quantity !== '' && Number.isInteger(entered) && entered > 0;
  const change = validEntry ? (mode === 'INCREASE' ? entered : -entered) : 0;
  const after = currentQuantity + change;

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');

    if (!validEntry) {
      setError('Please enter a positive whole number.');
      return;
    }
    if (!reason.trim()) {
      setError('Please give a reason for this adjustment.');
      return;
    }
    if (after < 0) {
      setError(`Only ${currentQuantity} ${unit} on hand — stock cannot go below zero.`);
      return;
    }

    try {
      setSubmitting(true);
      await api.post('/inventory/adjustments', {
        productId,
        quantity: change,
        reason: reason.trim(),
        type: mode === 'DAMAGE' ? 'DAMAGE' : 'ADJUSTMENT',
      });
      onAdjustmentCompleted();
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to adjust stock. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-xl bg-white p-6 shadow-sm">
      <div className="mb-6 flex items-center justify-between">
        <h2 className="text-xl font-bold text-slate-800">Stock Adjustment</h2>
        <button type="button" onClick={onCancel} className="text-slate-500 hover:text-slate-800">
          Cancel
        </button>
      </div>

      <div className="mb-6 grid grid-cols-1 gap-4 rounded-lg bg-slate-50 p-4 sm:grid-cols-3">
        <div>
          <p className="text-sm text-slate-500">Product</p>
          <p className="font-semibold text-slate-800">{productName}</p>
        </div>
        <div>
          <p className="text-sm text-slate-500">On hand</p>
          <p className="text-2xl font-bold text-blue-600">
            {currentQuantity} <span className="text-sm font-normal">{unit}</span>
          </p>
        </div>
        <div>
          <p className="text-sm text-slate-500">Reserved by pending sales</p>
          <p className="text-2xl font-bold text-amber-600">{reservedQuantity}</p>
        </div>
      </div>

      {error && <div className="mb-4 rounded-lg bg-red-100 p-3 text-red-700">{error}</div>}

      <form onSubmit={handleSubmit} className="space-y-5">
        <fieldset>
          <legend className="mb-2 block text-sm font-medium">Adjustment type *</legend>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
            {MODES.map((option) => (
              <label
                key={option.value}
                className={`cursor-pointer rounded-lg border p-3 text-sm ${
                  mode === option.value ? 'border-blue-600 bg-blue-50' : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="mode"
                  value={option.value}
                  checked={mode === option.value}
                  onChange={() => setMode(option.value)}
                  className="mr-2"
                />
                <span className="font-medium">{option.label}</span>
                <span className="mt-1 block text-xs text-slate-500">{option.help}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div>
          <label htmlFor="adjust-quantity" className="mb-2 block text-sm font-medium">
            Quantity ({unit}) *
          </label>
          <input
            id="adjust-quantity"
            type="number"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            min="1"
            step="1"
            required
            placeholder="Enter quantity"
            className="w-full rounded-lg border p-3"
          />
        </div>

        <div>
          <label htmlFor="adjust-reason" className="mb-2 block text-sm font-medium">
            Reason *
          </label>
          <textarea
            id="adjust-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            required
            maxLength={200}
            placeholder={mode === 'DAMAGE' ? 'Example: 2 units broken in transit' : 'Example: Monthly stock count'}
            className="w-full rounded-lg border p-3"
          />
        </div>

        <div className={`rounded-lg p-4 ${after < 0 ? 'bg-red-50' : 'bg-blue-50'}`}>
          <p className="text-sm text-slate-600">Stock after adjustment</p>
          <p className={`text-xl font-bold ${after < 0 ? 'text-red-700' : 'text-blue-700'}`}>
            {after} {unit}
          </p>
          {after >= 0 && after < reservedQuantity && (
            <p className="mt-1 text-xs text-amber-700">
              This leaves less than the {reservedQuantity} reserved by pending sales; some of them
              will not be completable until stock arrives.
            </p>
          )}
        </div>

        <div className="flex gap-3">
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-blue-600 px-6 py-3 text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {submitting ? 'Saving...' : 'Record Adjustment'}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg bg-slate-200 px-6 py-3 text-slate-700 hover:bg-slate-300"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}

export default StockAdjustmentForm;
