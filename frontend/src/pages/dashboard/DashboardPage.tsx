import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Boxes,
  Clock,
  IndianRupee,
  Package,
  RefreshCw,
  Truck,
} from 'lucide-react';

import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { canManageInventory, canSell } from '../../utils/roles';
import { getErrorMessage } from '../../utils/errors';
import { enumLabel, formatCurrency, formatDate, formatDateTime, productLabel, toList } from '../../utils/format';
import { MOVEMENT_STYLE, stockStatus, type InventoryItem, type StockMovement } from '../inventory/types';
import { isOpen, isOverdue, type Purchase } from '../purchases/types';

interface PendingSale {
  id: number;
  invoiceNumber: string;
  saleDate: string;
  totalAmount: string;
  status: string;
  customer?: { name: string } | null;
}

interface DashboardData {
  inventory: InventoryItem[];
  movements: StockMovement[];
  purchases: Purchase[];
  sales: PendingSale[];
}

function DashboardPage() {
  const { user } = useAuth();
  const isManager = canManageInventory(user);
  const isSeller = canSell(user);

  const [data, setData] = useState<DashboardData>({ inventory: [], movements: [], purchases: [], sales: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchDashboard = useCallback(async (withPurchases: boolean, withSales: boolean) => {
    try {
      const [inventory, movements, purchases, sales] = await Promise.all([
        api.get('/inventory'),
        api.get('/inventory/movements', { params: { limit: 8 } }),
        withPurchases ? api.get('/purchases') : Promise.resolve({ data: [] }),
        withSales ? api.get('/sales') : Promise.resolve({ data: [] }),
      ]);
      setData({
        inventory: toList<InventoryItem>(inventory.data),
        movements: toList<StockMovement>(movements.data),
        purchases: toList<Purchase>(purchases.data),
        sales: toList<PendingSale>(sales.data),
      });
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load dashboard data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const load = async () => {
      await fetchDashboard(isManager, isSeller);
    };
    void load();
  }, [fetchDashboard, isManager, isSeller]);

  const { inventory, movements, purchases, sales } = data;
  const lowStock = inventory.filter((p) => stockStatus(p) !== 'OK').sort((a, b) => a.onHand - b.onHand);
  const outOfStock = inventory.filter((p) => stockStatus(p) === 'OUT').length;
  const unitsAvailable = inventory.reduce((sum, p) => sum + p.available, 0);
  const unitsReserved = inventory.reduce((sum, p) => sum + p.reserved, 0);
  const stockValue = inventory.reduce((sum, p) => sum + p.onHand * (Number(p.costPrice) || 0), 0);
  const openPurchases = purchases.filter(isOpen);
  const overdue = openPurchases.filter(isOverdue);
  const pendingSales = sales.filter((s) => s.status === 'PENDING');

  const cards = [
    { title: 'Active Products', value: inventory.length, hint: `${outOfStock} out of stock`, icon: Package, tone: 'text-blue-600 bg-blue-50' },
    { title: 'Low / Out of Stock', value: lowStock.length, hint: 'At or below reorder level', icon: AlertTriangle, tone: 'text-orange-600 bg-orange-50' },
    { title: 'Units Available', value: unitsAvailable, hint: `${unitsReserved} reserved by pending sales`, icon: Boxes, tone: 'text-purple-600 bg-purple-50' },
    { title: 'Stock Value (cost)', value: formatCurrency(stockValue), hint: 'On hand × cost price', icon: IndianRupee, tone: 'text-green-600 bg-green-50' },
  ];

  return (
    <div className="min-h-screen bg-gray-50 p-4 sm:p-6">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
            <p className="mt-1 text-sm text-gray-500">
              Welcome{user ? `, ${user.name}` : ''}. Here is what needs attention today.
            </p>
          </div>

          <button
            onClick={() => {
              setLoading(true);
              void fetchDashboard(isManager, isSeller);
            }}
            disabled={loading}
            className="flex items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-gray-700 hover:bg-gray-100 disabled:opacity-50"
          >
            <RefreshCw size={17} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>

        {error && <div className="mb-5 rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</div>}

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.title} className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-gray-500">{card.title}</p>
                  <div className={`rounded-lg p-2 ${card.tone}`}>
                    <Icon size={20} />
                  </div>
                </div>
                <p className="mt-3 text-2xl font-bold text-gray-900">{loading ? '…' : card.value}</p>
                <p className="mt-1 text-xs text-gray-500">{card.hint}</p>
              </div>
            );
          })}
        </div>

        <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Low stock */}
          <Panel title="Low Stock" icon={<AlertTriangle size={18} className="text-orange-600" />} link={{ to: '/reports?tab=low-stock', label: 'Low stock report' }}>
            {lowStock.length === 0 ? (
              <Empty>{loading ? 'Loading…' : 'All products are above their reorder level.'}</Empty>
            ) : (
              <ul className="divide-y divide-gray-100">
                {lowStock.slice(0, 6).map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-gray-800">{productLabel(p)}</p>
                      <p className="text-xs text-gray-500">
                        {p.sku} · reorder at {p.minStock}
                        {p.incoming > 0 && ` · ${p.incoming} incoming`}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${p.onHand === 0 ? 'bg-red-100 text-red-700' : 'bg-orange-100 text-orange-700'}`}>
                      {p.onHand} {p.unit}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          {/* Expected receipts (managers) or pending sales (sales staff) */}
          {isManager ? (
            <Panel title="Expected Receipts" icon={<Truck size={18} className="text-indigo-600" />} link={{ to: '/purchases', label: 'All purchases' }}>
              {openPurchases.length === 0 ? (
                <Empty>{loading ? 'Loading…' : 'No open purchase orders.'}</Empty>
              ) : (
                <>
                  {overdue.length > 0 && (
                    <p className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                      {overdue.length} purchase order{overdue.length === 1 ? ' is' : 's are'} overdue.
                    </p>
                  )}
                  <ul className="divide-y divide-gray-100">
                    {openPurchases.slice(0, 6).map((p) => (
                      <li key={p.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                        <div className="min-w-0">
                          <p className="font-medium text-gray-800">{p.purchaseNumber}</p>
                          <p className="truncate text-xs text-gray-500">
                            {p.supplier?.name} · {enumLabel(p.status)}
                          </p>
                        </div>
                        <span className={`shrink-0 text-xs font-medium ${isOverdue(p) ? 'text-red-600' : 'text-gray-500'}`}>
                          {p.expectedDate ? `Due ${formatDate(p.expectedDate)}` : 'No date'}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </Panel>
          ) : (
            <Panel title="Pending Sales" icon={<Clock size={18} className="text-amber-600" />} link={{ to: '/sales', label: 'All sales' }}>
              {pendingSales.length === 0 ? (
                <Empty>{loading ? 'Loading…' : 'No pending sales.'}</Empty>
              ) : (
                <ul className="divide-y divide-gray-100">
                  {pendingSales.slice(0, 6).map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <div className="min-w-0">
                        <p className="font-medium text-gray-800">{s.invoiceNumber}</p>
                        <p className="truncate text-xs text-gray-500">
                          {s.customer?.name} · {formatDate(s.saleDate)}
                        </p>
                      </div>
                      <span className="shrink-0 font-semibold">{formatCurrency(s.totalAmount)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          )}
        </div>

        {/* Recent movements */}
        <Panel title="Recent Stock Movements" icon={<Boxes size={18} className="text-blue-600" />} link={{ to: '/inventory', label: 'Inventory' }}>
          {movements.length === 0 ? (
            <Empty>{loading ? 'Loading…' : 'No stock movements yet.'}</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="text-xs uppercase text-gray-500">
                  <tr>
                    <th className="py-2 pr-3">When</th>
                    <th className="py-2 pr-3">Product</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3 text-right">Change</th>
                    <th className="py-2 pr-3 text-right">Balance</th>
                    <th className="py-2">By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {movements.map((m) => (
                    <tr key={m.id}>
                      <td className="whitespace-nowrap py-2 pr-3 text-gray-600">{formatDateTime(m.createdAt)}</td>
                      <td className="py-2 pr-3 font-medium text-gray-800">{m.product?.name}</td>
                      <td className="py-2 pr-3">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${MOVEMENT_STYLE[m.type]}`}>{enumLabel(m.type)}</span>
                      </td>
                      <td className={`py-2 pr-3 text-right font-semibold ${m.quantity > 0 ? 'text-green-600' : 'text-red-600'}`}>
                        {m.quantity > 0 ? '+' : ''}
                        {m.quantity}
                      </td>
                      <td className="py-2 pr-3 text-right">{m.balanceAfter}</td>
                      <td className="py-2 text-gray-600">{m.createdBy?.name ?? 'System'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}

function Panel({
  title,
  icon,
  link,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  link: { to: string; label: string };
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold text-gray-800">
          {icon}
          {title}
        </h2>
        <Link to={link.to} className="text-sm font-medium text-blue-600 hover:underline">
          {link.label} →
        </Link>
      </div>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-6 text-center text-sm text-gray-500">{children}</p>;
}

export default DashboardPage;
