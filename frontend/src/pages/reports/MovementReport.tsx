import { enumLabel, formatDateTime } from '../../utils/format';
import { MOVEMENT_STYLE, MOVEMENT_TYPES, type StockMovement } from '../inventory/types';
import { EmptyRow, ExportButton, Section, StatCard } from './ReportParts';
import { downloadCsv, TABLE, TD, TH, THEAD } from './reportUtils';

interface ProductRow {
  productId: number;
  name: string;
  sku: string;
  opening: number;
  byType: Record<string, number>;
  unitsIn: number;
  unitsOut: number;
  closing: number;
  count: number;
}

// Stock movement report built from the ledger for the period:
// per product, opening + in − out = closing. Because each movement stores
// its running balance, opening is the balance before the first movement in
// the period and closing the balance after the last one.
function MovementReport({ movements, truncated }: { movements: StockMovement[]; truncated: boolean }) {
  // Oldest first so opening/closing are read in order
  const ordered = [...movements].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() || a.id - b.id,
  );

  const totalsByType: Record<string, number> = {};
  const byProduct = new Map<number, ProductRow>();

  for (const m of ordered) {
    totalsByType[m.type] = (totalsByType[m.type] ?? 0) + m.quantity;

    let row = byProduct.get(m.productId);
    if (!row) {
      row = {
        productId: m.productId,
        name: m.product?.name ?? `Product #${m.productId}`,
        sku: m.product?.sku ?? '-',
        opening: m.balanceBefore,
        byType: {},
        unitsIn: 0,
        unitsOut: 0,
        closing: m.balanceBefore,
        count: 0,
      };
      byProduct.set(m.productId, row);
    }
    row.byType[m.type] = (row.byType[m.type] ?? 0) + m.quantity;
    if (m.quantity > 0) row.unitsIn += m.quantity;
    else row.unitsOut += -m.quantity;
    row.closing = m.balanceAfter;
    row.count += 1;
  }

  const rows = [...byProduct.values()].sort((a, b) => a.name.localeCompare(b.name));
  const unitsIn = rows.reduce((sum, r) => sum + r.unitsIn, 0);
  const unitsOut = rows.reduce((sum, r) => sum + r.unitsOut, 0);
  const consistent = rows.every((r) => r.opening + r.unitsIn - r.unitsOut === r.closing);
  const recent = [...ordered].reverse().slice(0, 25);

  return (
    <>
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Movements" value={movements.length} hint={truncated ? 'Showing the latest 5000' : `${rows.length} products affected`} />
        <StatCard label="Units In" value={`+${unitsIn}`} tone="text-green-700" hint="Opening, purchases, returns, + adjustments" />
        <StatCard label="Units Out" value={`−${unitsOut}`} tone="text-red-600" hint="Sales, damage, − adjustments" />
        <StatCard
          label="Ledger arithmetic"
          value={consistent ? 'Balanced' : 'Check needed'}
          tone={consistent ? 'text-green-700' : 'text-red-600'}
          hint="Opening + in − out = closing for every product"
        />
      </div>

      <div className="mb-6 flex flex-wrap gap-2 text-xs">
        {MOVEMENT_TYPES.filter((t) => totalsByType[t] !== undefined).map((type) => (
          <span key={type} className={`rounded-full px-3 py-1 font-medium ${MOVEMENT_STYLE[type]}`}>
            {enumLabel(type)}: {totalsByType[type] > 0 ? '+' : ''}
            {totalsByType[type]}
          </span>
        ))}
      </div>

      <Section
        title="Movement Summary by Product"
        description="Products with stock activity in the period."
        action={
          <ExportButton
            disabled={rows.length === 0}
            onClick={() =>
              downloadCsv(
                'stock-movement-summary',
                ['Product', 'SKU', 'Opening', ...MOVEMENT_TYPES.map(enumLabel), 'In', 'Out', 'Closing'],
                rows.map((r) => [r.name, r.sku, r.opening, ...MOVEMENT_TYPES.map((t) => r.byType[t] ?? 0), r.unitsIn, r.unitsOut, r.closing]),
              )
            }
          />
        }
      >
        <div className="overflow-x-auto">
          <table className={`${TABLE} min-w-[900px]`}>
            <thead className={THEAD}>
              <tr>
                <th className={TH}>Product</th>
                <th className={`${TH} text-right`}>Opening</th>
                <th className={`${TH} text-right`}>Purchased</th>
                <th className={`${TH} text-right`}>Sold</th>
                <th className={`${TH} text-right`}>Returned</th>
                <th className={`${TH} text-right`}>Adjusted</th>
                <th className={`${TH} text-right`}>Damaged</th>
                <th className={`${TH} text-right`}>Closing</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((r) => (
                <tr key={r.productId}>
                  <td className={TD}>
                    <p className="font-medium text-gray-800">{r.name}</p>
                    <p className="text-xs text-gray-500">{r.sku}</p>
                  </td>
                  <td className={`${TD} text-right`}>{r.opening + (r.byType.OPENING ?? 0)}</td>
                  <td className={`${TD} text-right text-green-700`}>{r.byType.PURCHASE ?? '—'}</td>
                  <td className={`${TD} text-right text-red-600`}>{r.byType.SALE ?? '—'}</td>
                  <td className={`${TD} text-right text-purple-700`}>{r.byType.RETURN ?? '—'}</td>
                  <td className={`${TD} text-right text-blue-700`}>{r.byType.ADJUSTMENT ?? '—'}</td>
                  <td className={`${TD} text-right text-orange-700`}>{r.byType.DAMAGE ?? '—'}</td>
                  <td className={`${TD} text-right font-semibold`}>{r.closing}</td>
                </tr>
              ))}
              {rows.length === 0 && <EmptyRow colSpan={8}>No stock movements in this period.</EmptyRow>}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-gray-500">
          Opening includes any opening-stock entry recorded in the period, so each row reads
          opening + purchased + sold + returned + adjusted + damaged = closing.
        </p>
      </Section>

      <Section title="Latest Movements">
        <div className="overflow-x-auto">
          <table className={`${TABLE} min-w-[800px]`}>
            <thead className={THEAD}>
              <tr>
                <th className={TH}>Date</th>
                <th className={TH}>Product</th>
                <th className={TH}>Type</th>
                <th className={`${TH} text-right`}>Change</th>
                <th className={`${TH} text-right`}>Balance</th>
                <th className={TH}>Reference</th>
                <th className={TH}>By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {recent.map((m) => (
                <tr key={m.id}>
                  <td className={`${TD} whitespace-nowrap text-gray-600`}>{formatDateTime(m.createdAt)}</td>
                  <td className={`${TD} font-medium`}>{m.product?.name}</td>
                  <td className={TD}>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${MOVEMENT_STYLE[m.type]}`}>{enumLabel(m.type)}</span>
                  </td>
                  <td className={`${TD} text-right font-semibold ${m.quantity > 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {m.quantity > 0 ? '+' : ''}
                    {m.quantity}
                  </td>
                  <td className={`${TD} text-right`}>{m.balanceAfter}</td>
                  <td className={`${TD} text-gray-600`}>{m.reference || '—'}</td>
                  <td className={`${TD} text-gray-600`}>{m.createdBy?.name ?? 'System'}</td>
                </tr>
              ))}
              {recent.length === 0 && <EmptyRow colSpan={7}>No stock movements in this period.</EmptyRow>}
            </tbody>
          </table>
        </div>
      </Section>
    </>
  );
}

export default MovementReport;
