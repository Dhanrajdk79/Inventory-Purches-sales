import { formatCurrency, productLabel } from '../../utils/format';
import { EmptyRow, ExportButton, Section, StatCard } from './ReportParts';
import { downloadCsv, inPeriod, money, TABLE, TD, TH, THEAD, type Period } from './reportUtils';

export interface ReportSale {
  id: number;
  invoiceNumber: string;
  saleDate: string;
  completedAt?: string | null;
  totalAmount: string;
  status: 'PENDING' | 'COMPLETED' | 'CANCELLED';
  customer?: { name: string } | null;
  items?: {
    productId: number;
    quantity: number;
    subtotal: string;
    product?: { name: string; sku: string; variant?: string | null; costPrice?: string } | null;
  }[];
}

export interface ReportReturn {
  id: number;
  returnNumber: string;
  returnDate: string;
  saleId: number;
  totalAmount: string;
  items?: { productId: number; quantity: number; subtotal: string }[];
}

interface ProductSummary {
  productId: number;
  name: string;
  sku: string;
  sold: number;
  returned: number;
  gross: number;
  refunded: number;
}

// Sales report: revenue after returns, daily totals and best sellers.
// Sales are dated by their sale date, returns by their return date.
function SalesReport({ sales, returns, period }: { sales: ReportSale[]; returns: ReportReturn[]; period: Period }) {
  const inRange = sales.filter((sale) => inPeriod(sale.saleDate, period));
  const completed = inRange.filter((sale) => sale.status === 'COMPLETED');
  const pending = inRange.filter((sale) => sale.status === 'PENDING');
  const cancelled = inRange.filter((sale) => sale.status === 'CANCELLED');
  const returnsInRange = returns.filter((item) => inPeriod(item.returnDate, period));

  const grossRevenue = completed.reduce((sum, sale) => sum + money(sale.totalAmount), 0);
  const refunds = returnsInRange.reduce((sum, item) => sum + money(item.totalAmount), 0);
  const netRevenue = grossRevenue - refunds;
  const pendingValue = pending.reduce((sum, sale) => sum + money(sale.totalAmount), 0);

  // Daily totals of completed sales
  const daily = new Map<string, { count: number; revenue: number }>();
  for (const sale of completed) {
    const day = new Date(sale.saleDate).toLocaleDateString('en-CA');
    const entry = daily.get(day) ?? { count: 0, revenue: 0 };
    entry.count += 1;
    entry.revenue += money(sale.totalAmount);
    daily.set(day, entry);
  }
  const dailyRows = [...daily.entries()].sort(([a], [b]) => b.localeCompare(a));

  // Per-product totals; returns are matched by product within the period
  const byProduct = new Map<number, ProductSummary>();
  for (const sale of completed) {
    for (const item of sale.items ?? []) {
      const entry = byProduct.get(item.productId) ?? {
        productId: item.productId,
        name: item.product ? productLabel(item.product) : 'Unknown product',
        sku: item.product?.sku ?? '-',
        sold: 0,
        returned: 0,
        gross: 0,
        refunded: 0,
      };
      entry.sold += item.quantity;
      entry.gross += money(item.subtotal);
      byProduct.set(item.productId, entry);
    }
  }
  for (const saleReturn of returnsInRange) {
    for (const item of saleReturn.items ?? []) {
      const entry = byProduct.get(item.productId);
      if (entry) {
        entry.returned += item.quantity;
        entry.refunded += money(item.subtotal);
      }
    }
  }
  const products = [...byProduct.values()]
    .map((p) => ({ ...p, net: p.sold - p.returned, netRevenue: p.gross - p.refunded }))
    .sort((a, b) => b.netRevenue - a.netRevenue);

  return (
    <>
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Net Revenue" value={formatCurrency(netRevenue)} hint="Completed sales − returns" tone="text-green-700" />
        <StatCard label="Completed Sales" value={completed.length} hint={formatCurrency(grossRevenue) + ' gross'} />
        <StatCard label="Pending Sales" value={pending.length} hint={`${formatCurrency(pendingValue)} — stock reserved`} tone="text-amber-600" />
        <StatCard label="Returns" value={formatCurrency(refunds)} hint={`${returnsInRange.length} returns · ${cancelled.length} sales cancelled`} tone="text-orange-600" />
      </div>

      <Section
        title="Sales by Product"
        description="Completed sales in the period, less returns."
        action={
          <ExportButton
            disabled={products.length === 0}
            onClick={() =>
              downloadCsv(
                'sales-by-product',
                ['Product', 'SKU', 'Sold', 'Returned', 'Net sold', 'Gross revenue', 'Refunded', 'Net revenue'],
                products.map((p) => [p.name, p.sku, p.sold, p.returned, p.net, p.gross.toFixed(2), p.refunded.toFixed(2), p.netRevenue.toFixed(2)]),
              )
            }
          />
        }
      >
        <div className="overflow-x-auto">
          <table className={`${TABLE} min-w-[750px]`}>
            <thead className={THEAD}>
              <tr>
                <th className={TH}>Product</th>
                <th className={TH}>SKU</th>
                <th className={`${TH} text-right`}>Sold</th>
                <th className={`${TH} text-right`}>Returned</th>
                <th className={`${TH} text-right`}>Net sold</th>
                <th className={`${TH} text-right`}>Net revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {products.map((p) => (
                <tr key={p.productId}>
                  <td className={`${TD} font-medium text-gray-800`}>{p.name}</td>
                  <td className={`${TD} text-gray-500`}>{p.sku}</td>
                  <td className={`${TD} text-right`}>{p.sold}</td>
                  <td className={`${TD} text-right text-red-600`}>{p.returned || '—'}</td>
                  <td className={`${TD} text-right font-semibold text-green-700`}>{p.net}</td>
                  <td className={`${TD} text-right font-semibold`}>{formatCurrency(p.netRevenue)}</td>
                </tr>
              ))}
              {products.length === 0 && <EmptyRow colSpan={6}>No completed sales in this period.</EmptyRow>}
            </tbody>
          </table>
        </div>
      </Section>

      <Section
        title="Daily Sales"
        action={
          <ExportButton
            disabled={dailyRows.length === 0}
            onClick={() =>
              downloadCsv('daily-sales', ['Date', 'Completed sales', 'Revenue'], dailyRows.map(([day, d]) => [day, d.count, d.revenue.toFixed(2)]))
            }
          />
        }
      >
        <div className="overflow-x-auto">
          <table className={`${TABLE} min-w-[500px]`}>
            <thead className={THEAD}>
              <tr>
                <th className={TH}>Date</th>
                <th className={`${TH} text-right`}>Completed sales</th>
                <th className={`${TH} text-right`}>Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {dailyRows.map(([day, d]) => (
                <tr key={day}>
                  <td className={TD}>{day}</td>
                  <td className={`${TD} text-right`}>{d.count}</td>
                  <td className={`${TD} text-right font-semibold text-green-700`}>{formatCurrency(d.revenue)}</td>
                </tr>
              ))}
              {dailyRows.length === 0 && <EmptyRow colSpan={3}>No completed sales in this period.</EmptyRow>}
            </tbody>
          </table>
        </div>
      </Section>
    </>
  );
}

export default SalesReport;
