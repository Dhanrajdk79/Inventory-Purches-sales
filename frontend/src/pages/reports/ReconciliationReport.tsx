import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';

import api from '../../services/api';
import { getErrorMessage } from '../../utils/errors';
import { formatDateTime } from '../../utils/format';
import { EmptyRow, ExportButton, Section } from './ReportParts';
import { downloadCsv, TABLE, TD, TH, THEAD } from './reportUtils';

interface Reconciliation {
  checkedAt: string;
  productsChecked: number;
  mismatched: number;
  reconciled: boolean;
  products: {
    id: number;
    name: string;
    sku: string;
    isActive: boolean;
    onHand: number;
    ledgerTotal: number;
    lastBalance: number;
    movementCount: number;
    difference: number;
    reconciled: boolean;
  }[];
}

// Proves the reports agree with the ledger: for every product the stock on
// hand must equal the sum of all its movements and the running balance of
// its latest movement.
function ReconciliationReport({ refreshKey }: { refreshKey: number }) {
  const [data, setData] = useState<Reconciliation | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [onlyMismatched, setOnlyMismatched] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await api.get<Reconciliation>('/inventory/reconciliation');
      setData(response.data);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to run the reconciliation.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const load = async () => {
      await load();
    };
    void load();
  }, [load, refreshKey]);

  if (loading) return <p className="p-8 text-center text-gray-500">Checking stock against the ledger...</p>;
  if (error || !data) return <div className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</div>;

  const rows = onlyMismatched ? data.products.filter((p) => !p.reconciled) : data.products;

  return (
    <>
      <div
        className={`mb-6 flex items-start gap-3 rounded-xl p-5 ${
          data.reconciled ? 'bg-emerald-50 text-emerald-900' : 'bg-red-50 text-red-900'
        }`}
      >
        {data.reconciled ? <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0" /> : <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0" />}
        <div>
          <p className="text-lg font-semibold">
            {data.reconciled
              ? `All ${data.productsChecked} products reconcile with the stock ledger.`
              : `${data.mismatched} of ${data.productsChecked} products do not match the ledger.`}
          </p>
          <p className="mt-1 text-sm">
            For each product: stock on hand = sum of all ledger movements = running balance of the latest
            movement. Checked {formatDateTime(data.checkedAt)}.
          </p>
        </div>
      </div>

      <Section
        title="Reconciliation by Product"
        action={
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm text-gray-600">
              <input type="checkbox" checked={onlyMismatched} onChange={(e) => setOnlyMismatched(e.target.checked)} />
              Only mismatches
            </label>
            <ExportButton
              onClick={() =>
                downloadCsv(
                  'stock-reconciliation',
                  ['Product', 'SKU', 'Active', 'On hand', 'Ledger total', 'Last balance', 'Movements', 'Difference', 'Reconciled'],
                  data.products.map((p) => [p.name, p.sku, p.isActive ? 'Yes' : 'No', p.onHand, p.ledgerTotal, p.lastBalance, p.movementCount, p.difference, p.reconciled ? 'Yes' : 'No']),
                )
              }
            />
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className={`${TABLE} min-w-[800px]`}>
            <thead className={THEAD}>
              <tr>
                <th className={TH}>Product</th>
                <th className={`${TH} text-right`}>On hand</th>
                <th className={`${TH} text-right`}>Sum of movements</th>
                <th className={`${TH} text-right`}>Last balance</th>
                <th className={`${TH} text-right`}>Movements</th>
                <th className={TH}>Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((p) => (
                <tr key={p.id} className={p.reconciled ? '' : 'bg-red-50'}>
                  <td className={TD}>
                    <p className="font-medium text-gray-800">
                      {p.name}
                      {!p.isActive && <span className="ml-2 rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-500">Inactive</span>}
                    </p>
                    <p className="text-xs text-gray-500">{p.sku}</p>
                  </td>
                  <td className={`${TD} text-right font-semibold`}>{p.onHand}</td>
                  <td className={`${TD} text-right`}>{p.ledgerTotal}</td>
                  <td className={`${TD} text-right`}>{p.lastBalance}</td>
                  <td className={`${TD} text-right text-gray-500`}>{p.movementCount}</td>
                  <td className={TD}>
                    {p.reconciled ? (
                      <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-700">Matches</span>
                    ) : (
                      <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-medium text-red-700">
                        Off by {p.difference > 0 ? '+' : ''}
                        {p.difference}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && <EmptyRow colSpan={6}>Nothing to show.</EmptyRow>}
            </tbody>
          </table>
        </div>
      </Section>
    </>
  );
}

export default ReconciliationReport;
