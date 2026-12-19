import { enumLabel, formatCurrency, formatDate } from '../../utils/format';
import { isOpen, isOverdue, PURCHASE_STATUS_STYLE, type Purchase } from '../purchases/types';
import { EmptyRow, ExportButton, Section, StatCard } from './ReportParts';
import { downloadCsv, inPeriod, money, TABLE, TD, TH, THEAD, type Period } from './reportUtils';

// Value of the goods actually received on a purchase order.
const receivedValue = (purchase: Purchase) =>
  purchase.items.reduce((sum, item) => sum + item.receivedQuantity * money(item.purchasePrice), 0);

const outstandingUnits = (purchase: Purchase) =>
  purchase.items.reduce((sum, item) => sum + (item.quantity - item.receivedQuantity), 0);

// Purchases report: what was ordered, what arrived, what is still due and
// from which supplier. Orders are dated by their purchase date.
function PurchasesReport({ purchases, period }: { purchases: Purchase[]; period: Period }) {
  const inRange = purchases.filter((p) => inPeriod(p.purchaseDate, period));
  const active = inRange.filter((p) => p.status !== 'CANCELLED');
  const open = inRange.filter(isOpen);
  const overdue = inRange.filter(isOverdue);

  const orderedValue = active.reduce((sum, p) => sum + money(p.totalAmount), 0);
  const received = inRange.reduce((sum, p) => sum + receivedValue(p), 0);
  const outstanding = open.reduce((sum, p) => sum + (money(p.totalAmount) - receivedValue(p)), 0);

  // Per-supplier totals
  const bySupplier = new Map<string, { supplier: string; orders: number; ordered: number; received: number; outstanding: number }>();
  for (const p of active) {
    const key = p.supplier?.name ?? 'Unknown supplier';
    const entry = bySupplier.get(key) ?? { supplier: key, orders: 0, ordered: 0, received: 0, outstanding: 0 };
    entry.orders += 1;
    entry.ordered += money(p.totalAmount);
    entry.received += receivedValue(p);
    if (isOpen(p)) entry.outstanding += money(p.totalAmount) - receivedValue(p);
    bySupplier.set(key, entry);
  }
  const supplierRows = [...bySupplier.values()].sort((a, b) => b.ordered - a.ordered);

  const statusCounts = inRange.reduce<Record<string, number>>((acc, p) => {
    acc[p.status] = (acc[p.status] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <>
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Ordered (excl. cancelled)" value={formatCurrency(orderedValue)} hint={`${active.length} purchase orders`} />
        <StatCard label="Goods Received" value={formatCurrency(received)} hint="Received quantity × purchase price" tone="text-green-700" />
        <StatCard label="Still Expected" value={formatCurrency(outstanding)} hint={`${open.length} open orders`} tone="text-indigo-700" />
        <StatCard label="Overdue Orders" value={overdue.length} hint="Open and past the expected date" tone={overdue.length ? 'text-red-600' : 'text-gray-800'} />
      </div>

      <div className="mb-6 flex flex-wrap gap-2 text-xs">
        {Object.entries(statusCounts).map(([status, count]) => (
          <span key={status} className={`rounded-full px-3 py-1 font-medium ${PURCHASE_STATUS_STYLE[status as Purchase['status']]}`}>
            {enumLabel(status)}: {count}
          </span>
        ))}
      </div>

      <Section
        title="Open Purchase Orders"
        description="Expected receipts that have not fully arrived yet."
        action={
          <ExportButton
            disabled={open.length === 0}
            onClick={() =>
              downloadCsv(
                'open-purchase-orders',
                ['PO number', 'Supplier', 'Order date', 'Expected', 'Status', 'Units outstanding', 'Value outstanding', 'Overdue'],
                open.map((p) => [
                  p.purchaseNumber,
                  p.supplier?.name,
                  formatDate(p.purchaseDate),
                  formatDate(p.expectedDate),
                  enumLabel(p.status),
                  outstandingUnits(p),
                  (money(p.totalAmount) - receivedValue(p)).toFixed(2),
                  isOverdue(p) ? 'Yes' : 'No',
                ]),
              )
            }
          />
        }
      >
        <div className="overflow-x-auto">
          <table className={`${TABLE} min-w-[800px]`}>
            <thead className={THEAD}>
              <tr>
                <th className={TH}>PO number</th>
                <th className={TH}>Supplier</th>
                <th className={TH}>Expected</th>
                <th className={TH}>Status</th>
                <th className={`${TH} text-right`}>Units due</th>
                <th className={`${TH} text-right`}>Value due</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {open.map((p) => (
                <tr key={p.id}>
                  <td className={`${TD} font-medium`}>{p.purchaseNumber}</td>
                  <td className={TD}>{p.supplier?.name}</td>
                  <td className={TD}>
                    {formatDate(p.expectedDate)}
                    {isOverdue(p) && <span className="ml-2 rounded bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">Overdue</span>}
                  </td>
                  <td className={TD}>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${PURCHASE_STATUS_STYLE[p.status]}`}>{enumLabel(p.status)}</span>
                  </td>
                  <td className={`${TD} text-right`}>{outstandingUnits(p)}</td>
                  <td className={`${TD} text-right font-semibold`}>{formatCurrency(money(p.totalAmount) - receivedValue(p))}</td>
                </tr>
              ))}
              {open.length === 0 && <EmptyRow colSpan={6}>No open purchase orders in this period.</EmptyRow>}
            </tbody>
          </table>
        </div>
      </Section>

      <Section
        title="Purchases by Supplier"
        action={
          <ExportButton
            disabled={supplierRows.length === 0}
            onClick={() =>
              downloadCsv(
                'purchases-by-supplier',
                ['Supplier', 'Orders', 'Ordered value', 'Received value', 'Outstanding value'],
                supplierRows.map((s) => [s.supplier, s.orders, s.ordered.toFixed(2), s.received.toFixed(2), s.outstanding.toFixed(2)]),
              )
            }
          />
        }
      >
        <div className="overflow-x-auto">
          <table className={`${TABLE} min-w-[650px]`}>
            <thead className={THEAD}>
              <tr>
                <th className={TH}>Supplier</th>
                <th className={`${TH} text-right`}>Orders</th>
                <th className={`${TH} text-right`}>Ordered</th>
                <th className={`${TH} text-right`}>Received</th>
                <th className={`${TH} text-right`}>Outstanding</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {supplierRows.map((s) => (
                <tr key={s.supplier}>
                  <td className={`${TD} font-medium`}>{s.supplier}</td>
                  <td className={`${TD} text-right`}>{s.orders}</td>
                  <td className={`${TD} text-right`}>{formatCurrency(s.ordered)}</td>
                  <td className={`${TD} text-right text-green-700`}>{formatCurrency(s.received)}</td>
                  <td className={`${TD} text-right text-indigo-700`}>{formatCurrency(s.outstanding)}</td>
                </tr>
              ))}
              {supplierRows.length === 0 && <EmptyRow colSpan={5}>No purchases in this period.</EmptyRow>}
            </tbody>
          </table>
        </div>
      </Section>
    </>
  );
}

export default PurchasesReport;
