import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle } from 'lucide-react';

import api from '../../services/api';
import Modal from '../../components/ui/Modal';
import { getErrorMessage } from '../../utils/errors';
import { enumLabel, formatDateTime, productLabel } from '../../utils/format';
import { MOVEMENT_STYLE, type StockMovement } from './types';

interface LedgerResponse {
  product: { id: number; name: string; sku: string; variant: string | null; unit: string; location: string | null; quantity: number };
  from: string | null;
  to: string | null;
  openingBalance: number;
  totals: Record<string, number>;
  netChange: number;
  closingBalance: number;
  balanced: boolean;
  movements: StockMovement[];
}

interface ProductLedgerProps {
  product: { id: number; name: string; variant?: string | null; sku: string };
  onClose: () => void;
}

const signed = (value: number) => (value > 0 ? `+${value}` : String(value));

// Stock card of one product: opening balance, every movement with its
// running balance and the user who made it, then the closing balance.
function ProductLedger({ product, onClose }: ProductLedgerProps) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [ledger, setLedger] = useState<LedgerResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchLedger = useCallback(
    async (range: { from: string; to: string }) => {
      try {
        const response = await api.get<LedgerResponse>('/inventory/ledger', {
          params: {
            productId: product.id,
            from: range.from || undefined,
            to: range.to || undefined,
          },
        });
        setLedger(response.data);
        setError('');
      } catch (err) {
        setError(getErrorMessage(err, 'Unable to load the ledger.'));
      } finally {
        setLoading(false);
      }
    },
    [product.id],
  );

  useEffect(() => {
    const load = async () => {
      await fetchLedger({ from: '', to: '' });
    };
    void load();
  }, [fetchLedger]);

  const applyRange = (event: React.FormEvent) => {
    event.preventDefault();
    if (from && to && from > to) {
      setError('"From" must be on or before "To".');
      return;
    }
    setLoading(true);
    void fetchLedger({ from, to });
  };

  const unit = ledger?.product.unit ?? '';

  return (
    <Modal
      title={`Stock Ledger — ${productLabel(product)}`}
      description={`SKU ${product.sku}. Every stock change, in order, with the running balance.`}
      onClose={onClose}
      size="xl"
    >
      <form onSubmit={applyRange} className="mb-5 flex flex-wrap items-end gap-3">
        <label className="text-sm">
          <span className="mb-1 block text-slate-600">From</span>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="rounded-lg border px-3 py-2" />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-slate-600">To</span>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="rounded-lg border px-3 py-2" />
        </label>
        <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
          Apply
        </button>
        {(from || to) && (
          <button
            type="button"
            onClick={() => {
              setFrom('');
              setTo('');
              setLoading(true);
              void fetchLedger({ from: '', to: '' });
            }}
            className="rounded-lg border px-4 py-2 text-sm hover:bg-slate-50"
          >
            All time
          </button>
        )}
      </form>

      {error && <div className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      {loading ? (
        <p className="py-8 text-center text-slate-500">Loading ledger...</p>
      ) : ledger ? (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Figure label="Opening balance" value={`${ledger.openingBalance} ${unit}`} />
            <Figure label="Net change" value={`${signed(ledger.netChange)} ${unit}`} />
            <Figure label="Closing balance" value={`${ledger.closingBalance} ${unit}`} />
            <div className={`rounded-lg p-3 ${ledger.balanced ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`}>
              <p className="text-xs">Integrity check</p>
              <p className="mt-1 flex items-center gap-1 font-semibold">
                {ledger.balanced ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
                {ledger.balanced ? 'Balanced' : 'Mismatch'}
              </p>
            </div>
          </div>

          {Object.keys(ledger.totals).length > 0 && (
            <div className="mb-5 flex flex-wrap gap-2 text-xs">
              {Object.entries(ledger.totals).map(([type, total]) => (
                <span key={type} className={`rounded-full px-3 py-1 font-medium ${MOVEMENT_STYLE[type] ?? 'bg-slate-100'}`}>
                  {enumLabel(type)}: {signed(total)}
                </span>
              ))}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2">Date &amp; time</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Reference</th>
                  <th className="px-3 py-2 text-right">In / Out</th>
                  <th className="px-3 py-2 text-right">Balance</th>
                  <th className="px-3 py-2">By</th>
                  <th className="px-3 py-2">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr className="bg-slate-50/60 text-slate-600">
                  <td className="px-3 py-2" colSpan={4}>
                    Opening balance{ledger.from ? ` on ${ledger.from}` : ''}
                  </td>
                  <td className="px-3 py-2 text-right font-semibold">{ledger.openingBalance}</td>
                  <td colSpan={2} />
                </tr>
                {ledger.movements.map((movement) => (
                  <tr key={movement.id}>
                    <td className="whitespace-nowrap px-3 py-2 text-slate-600">{formatDateTime(movement.createdAt)}</td>
                    <td className="px-3 py-2">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${MOVEMENT_STYLE[movement.type] ?? ''}`}>
                        {enumLabel(movement.type)}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-slate-600">{movement.reference || '—'}</td>
                    <td className={`px-3 py-2 text-right font-semibold ${movement.quantity > 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                      {signed(movement.quantity)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      <span className="text-slate-400">{movement.balanceBefore} → </span>
                      <span className="font-semibold">{movement.balanceAfter}</span>
                    </td>
                    <td className="px-3 py-2 text-slate-600">{movement.createdBy?.name ?? 'System'}</td>
                    <td className="max-w-[220px] px-3 py-2 text-slate-500">{movement.notes || '—'}</td>
                  </tr>
                ))}
                <tr className="bg-slate-50/60 font-semibold text-slate-800">
                  <td className="px-3 py-2" colSpan={4}>
                    Closing balance{ledger.to ? ` on ${ledger.to}` : ''}
                  </td>
                  <td className="px-3 py-2 text-right">{ledger.closingBalance}</td>
                  <td colSpan={2} />
                </tr>
              </tbody>
            </table>
          </div>

          {ledger.movements.length === 0 && (
            <p className="py-4 text-center text-sm text-slate-500">No movements in this period.</p>
          )}

          <p className="mt-4 text-xs text-slate-500">
            Ledger entries cannot be edited or deleted. Mistakes are corrected with a new adjustment,
            so the full history is always kept.
          </p>
        </>
      ) : null}
    </Modal>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-slate-50 p-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 font-semibold text-slate-800">{value}</p>
    </div>
  );
}

export default ProductLedger;
