import { useCallback, useEffect, useState } from 'react';

import api from '../../services/api';
import { getErrorMessage } from '../../utils/errors';
import { formatCurrency, formatDateTime, productLabel } from '../../utils/format';
import { EmptyRow, ExportButton, Section, StatCard } from './ReportParts';
import { downloadCsv, TABLE, TD, TH, THEAD } from './reportUtils';

interface Valuation {
  generatedAt: string;
  method: string;
  totals: { products: number; units: number; costValue: number; retailValue: number; potentialMargin: number };
  byCategory: { category: string; quantity: number; costValue: number; retailValue: number }[];
  products: {
    id: number;
    name: string;
    sku: string;
    variant: string | null;
    unit: string;
    category: { name: string };
    quantity: number;
    costPrice: number;
    price: number;
    costValue: number;
    retailValue: number;
    potentialMargin: number;
  }[];
}

// Current stock valuation (always "now", not affected by the period filter).
function ValuationReport({ refreshKey }: { refreshKey: number }) {
  const [data, setData] = useState<Valuation | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const response = await api.get<Valuation>('/inventory/valuation');
      setData(response.data);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load the valuation.'));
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

  if (loading) return <p className="p-8 text-center text-gray-500">Calculating valuation...</p>;
  if (error || !data) return <div className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</div>;

  const products = [...data.products].sort((a, b) => b.costValue - a.costValue);

  return (
    <>
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Stock Value at Cost" value={formatCurrency(data.totals.costValue)} tone="text-emerald-700" hint={data.method} />
        <StatCard label="Stock Value at Selling Price" value={formatCurrency(data.totals.retailValue)} />
        <StatCard label="Potential Margin" value={formatCurrency(data.totals.potentialMargin)} tone="text-blue-700" hint="Selling value − cost value" />
        <StatCard label="Units on Hand" value={data.totals.units} hint={`${data.totals.products} active products`} />
      </div>

      <Section title="Valuation by Category">
        <div className="overflow-x-auto">
          <table className={`${TABLE} min-w-[600px]`}>
            <thead className={THEAD}>
              <tr>
                <th className={TH}>Category</th>
                <th className={`${TH} text-right`}>Units</th>
                <th className={`${TH} text-right`}>Cost value</th>
                <th className={`${TH} text-right`}>Selling value</th>
                <th className={`${TH} text-right`}>Share of cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {data.byCategory.map((c) => (
                <tr key={c.category}>
                  <td className={`${TD} font-medium`}>{c.category}</td>
                  <td className={`${TD} text-right`}>{c.quantity}</td>
                  <td className={`${TD} text-right`}>{formatCurrency(c.costValue)}</td>
                  <td className={`${TD} text-right`}>{formatCurrency(c.retailValue)}</td>
                  <td className={`${TD} text-right text-gray-500`}>
                    {data.totals.costValue ? ((c.costValue / data.totals.costValue) * 100).toFixed(1) : '0.0'}%
                  </td>
                </tr>
              ))}
              {data.byCategory.length === 0 && <EmptyRow colSpan={5}>No products.</EmptyRow>}
            </tbody>
          </table>
        </div>
      </Section>

      <Section
        title="Valuation by Product"
        description={`Generated ${formatDateTime(data.generatedAt)}.`}
        action={
          <ExportButton
            disabled={products.length === 0}
            onClick={() =>
              downloadCsv(
                'stock-valuation',
                ['Product', 'SKU', 'Category', 'Unit', 'On hand', 'Cost price', 'Selling price', 'Cost value', 'Selling value', 'Potential margin'],
                products.map((p) => [productLabel(p), p.sku, p.category.name, p.unit, p.quantity, p.costPrice.toFixed(2), p.price.toFixed(2), p.costValue.toFixed(2), p.retailValue.toFixed(2), p.potentialMargin.toFixed(2)]),
              )
            }
          />
        }
      >
        <div className="overflow-x-auto">
          <table className={`${TABLE} min-w-[850px]`}>
            <thead className={THEAD}>
              <tr>
                <th className={TH}>Product</th>
                <th className={TH}>Category</th>
                <th className={`${TH} text-right`}>On hand</th>
                <th className={`${TH} text-right`}>Cost price</th>
                <th className={`${TH} text-right`}>Cost value</th>
                <th className={`${TH} text-right`}>Selling value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {products.map((p) => (
                <tr key={p.id}>
                  <td className={TD}>
                    <p className="font-medium text-gray-800">{productLabel(p)}</p>
                    <p className="text-xs text-gray-500">{p.sku}</p>
                  </td>
                  <td className={TD}>{p.category.name}</td>
                  <td className={`${TD} text-right`}>
                    {p.quantity} <span className="text-xs text-gray-500">{p.unit}</span>
                  </td>
                  <td className={`${TD} text-right`}>{formatCurrency(p.costPrice)}</td>
                  <td className={`${TD} text-right font-semibold`}>{formatCurrency(p.costValue)}</td>
                  <td className={`${TD} text-right`}>{formatCurrency(p.retailValue)}</td>
                </tr>
              ))}
              {products.length === 0 && <EmptyRow colSpan={6}>No products.</EmptyRow>}
            </tbody>
          </table>
        </div>
      </Section>
    </>
  );
}

export default ValuationReport;
