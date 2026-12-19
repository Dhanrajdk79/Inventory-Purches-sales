import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarDays, RefreshCw } from 'lucide-react';

import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { canManageInventory } from '../../utils/roles';
import { getErrorMessage } from '../../utils/errors';
import { toList } from '../../utils/format';
import type { Purchase } from '../purchases/types';
import type { StockMovement } from '../inventory/types';
import LowStockAlerts from '../inventory/LowStockAlerts';

import SalesReport, { type ReportReturn, type ReportSale } from './SalesReport';
import PurchasesReport from './PurchasesReport';
import MovementReport from './MovementReport';
import ValuationReport from './ValuationReport';
import ReconciliationReport from './ReconciliationReport';
import { periodLabel, presetPeriod, type Period, type PeriodPreset } from './reportUtils';

type Tab = 'sales' | 'purchases' | 'movements' | 'low-stock' | 'valuation' | 'reconciliation';

const TABS: { id: Tab; label: string; managersOnly?: boolean; usesPeriod: boolean }[] = [
  { id: 'sales', label: 'Sales', usesPeriod: true },
  { id: 'purchases', label: 'Purchases', managersOnly: true, usesPeriod: true },
  { id: 'movements', label: 'Stock Movement', usesPeriod: true },
  { id: 'low-stock', label: 'Low Stock', usesPeriod: false },
  { id: 'valuation', label: 'Valuation', managersOnly: true, usesPeriod: false },
  { id: 'reconciliation', label: 'Reconciliation', managersOnly: true, usesPeriod: false },
];

const PRESETS: { value: PeriodPreset; label: string }[] = [
  { value: 'ALL', label: 'All time' },
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: 'CUSTOM', label: 'Custom' },
];

const MOVEMENT_LIMIT = 5000;

function ReportsPage() {
  const { user } = useAuth();
  const isManager = canManageInventory(user);
  const tabs = TABS.filter((tab) => !tab.managersOnly || isManager);

  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get('tab') as Tab | null;
  const tab: Tab = tabs.some((t) => t.id === requested) ? (requested as Tab) : 'sales';
  const activeTab = tabs.find((t) => t.id === tab) ?? tabs[0];

  const [preset, setPreset] = useState<PeriodPreset>('30');
  const [custom, setCustom] = useState<Period>({ from: '', to: '' });
  const period = presetPeriod(preset, custom);

  const [sales, setSales] = useState<ReportSale[]>([]);
  const [returns, setReturns] = useState<ReportReturn[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);

  const [loading, setLoading] = useState(true);
  const [movementsLoading, setMovementsLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  // Sales, returns and purchases: loaded once and filtered by date here.
  const fetchTransactions = useCallback(async (includePurchases: boolean) => {
    try {
      const [salesRes, returnsRes, purchasesRes] = await Promise.all([
        api.get('/sales'),
        api.get('/sales/returns'),
        includePurchases ? api.get('/purchases') : Promise.resolve({ data: [] }),
      ]);
      setSales(toList<ReportSale>(salesRes.data));
      setReturns(toList<ReportReturn>(returnsRes.data));
      setPurchases(toList<Purchase>(purchasesRes.data));
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load report data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  // Stock movements: filtered by the API for the selected period.
  const fetchMovements = useCallback(async (range: Period) => {
    try {
      const response = await api.get('/inventory/movements', {
        params: { from: range.from || undefined, to: range.to || undefined, limit: MOVEMENT_LIMIT },
      });
      setMovements(toList<StockMovement>(response.data));
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load stock movements.'));
    } finally {
      setMovementsLoading(false);
    }
  }, []);

  useEffect(() => {
    const load = async () => {
      await fetchTransactions(isManager);
    };
    void load();
  }, [fetchTransactions, isManager, refreshKey]);

  useEffect(() => {
    const load = async () => {
      await fetchMovements({ from: period.from, to: period.to });
    };
    void load();
  }, [fetchMovements, period.from, period.to, refreshKey]);

  const refresh = () => {
    setLoading(true);
    setMovementsLoading(true);
    setRefreshKey((key) => key + 1);
  };

  const changePreset = (value: PeriodPreset) => {
    if (value === preset) return;
    setMovementsLoading(true);
    setPreset(value);
  };

  const changeCustom = (next: Period) => {
    setMovementsLoading(true);
    setCustom(next);
  };

  const busy = loading || (tab === 'movements' && movementsLoading);

  return (
    <div className="min-h-screen p-4 sm:p-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Reports &amp; Analytics</h1>
          <p className="mt-1 text-sm text-gray-500">
            Sales, purchases, stock movement, low stock, valuation and ledger reconciliation.
          </p>
        </div>

        <button
          onClick={refresh}
          disabled={busy}
          className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium hover:bg-gray-50 disabled:opacity-50"
        >
          <RefreshCw size={16} className={busy ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {/* Tabs */}
      <div className="mb-5 overflow-x-auto">
        <div role="tablist" className="flex min-w-max gap-1 rounded-xl bg-gray-100 p-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={t.id === tab}
              onClick={() => setSearchParams({ tab: t.id }, { replace: true })}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                t.id === tab ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Period filter (only for reports over a period) */}
      {activeTab.usesPeriod && (
        <div className="mb-6 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <CalendarDays size={18} className="mr-1 text-blue-600" />
            {PRESETS.map((option) => (
              <button
                key={option.value}
                onClick={() => changePreset(option.value)}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                  preset === option.value
                    ? 'bg-blue-600 text-white'
                    : 'border border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
                }`}
              >
                {option.label}
              </button>
            ))}
            <span className="ml-auto text-xs text-gray-500">Period: {periodLabel(period)}</span>
          </div>

          {preset === 'CUSTOM' && (
            <div className="mt-4 flex flex-wrap items-end gap-4">
              <label className="text-sm">
                <span className="mb-1 block font-medium text-gray-600">Start date</span>
                <input
                  type="date"
                  value={custom.from}
                  max={custom.to || undefined}
                  onChange={(e) => changeCustom({ ...custom, from: e.target.value })}
                  className="rounded-lg border border-gray-300 px-3 py-2"
                />
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium text-gray-600">End date</span>
                <input
                  type="date"
                  value={custom.to}
                  min={custom.from || undefined}
                  onChange={(e) => changeCustom({ ...custom, to: e.target.value })}
                  className="rounded-lg border border-gray-300 px-3 py-2"
                />
              </label>
            </div>
          )}
        </div>
      )}

      {error && <div className="mb-5 rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</div>}

      {tab === 'sales' &&
        (loading ? <Loading /> : <SalesReport sales={sales} returns={returns} period={period} />)}

      {tab === 'purchases' && (loading ? <Loading /> : <PurchasesReport purchases={purchases} period={period} />)}

      {tab === 'movements' &&
        (movementsLoading ? (
          <Loading />
        ) : (
          <MovementReport movements={movements} truncated={movements.length >= MOVEMENT_LIMIT} />
        ))}

      {tab === 'low-stock' && <LowStockAlerts refreshKey={refreshKey} />}

      {tab === 'valuation' && <ValuationReport refreshKey={refreshKey} />}

      {tab === 'reconciliation' && <ReconciliationReport refreshKey={refreshKey} />}
    </div>
  );
}

function Loading() {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-10 text-center text-gray-500">
      Loading report data...
    </div>
  );
}

export default ReportsPage;
