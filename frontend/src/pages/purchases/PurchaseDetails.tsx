import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Package,
  CalendarDays,
  Truck,
  UserRound,
  PackageCheck,
  Ban,
  AlertTriangle,
} from 'lucide-react';

import api from '../../services/api';
import ReceivePurchaseModal from './ReceivePurchaseModal';
import CancelDialog from '../../components/ui/CancelDialog';
import { getErrorMessage } from '../../utils/errors';
import { enumLabel, formatCurrency, formatDate, formatDateTime } from '../../utils/format';
import {
  isOpen,
  isOverdue,
  receivedTotals,
  PURCHASE_STATUS_STYLE,
  type Purchase,
} from './types';

interface PurchaseDetailsProps {
  purchaseId: number;
  onBack: () => void;
}

function PurchaseDetails({ purchaseId, onBack }: PurchaseDetailsProps) {
  const [purchase, setPurchase] = useState<Purchase | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [receiving, setReceiving] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const fetchPurchase = useCallback(async () => {
    try {
      const response = await api.get<Purchase>(`/purchases/${purchaseId}`);
      setPurchase(response.data);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load purchase details.'));
    } finally {
      setLoading(false);
    }
  }, [purchaseId]);

  useEffect(() => {
    const load = async () => {
      await fetchPurchase();
    };
    void load();
  }, [fetchPurchase]);

  if (loading) {
    return <div className="p-8 text-center text-gray-500">Loading purchase details...</div>;
  }

  if (error || !purchase) {
    return (
      <div className="rounded-xl bg-white p-8 text-center shadow-sm">
        <p className="mb-4 text-red-600">{error || 'Purchase not found.'}</p>
        <button
          onClick={onBack}
          className="rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700"
        >
          Back to Purchases
        </button>
      </div>
    );
  }

  const { ordered, received } = receivedTotals(purchase);
  const overdue = isOverdue(purchase);

  return (
    <div className="space-y-6">
      <button
        onClick={onBack}
        className="flex items-center gap-2 text-sm font-medium text-blue-600 hover:text-blue-800"
      >
        <ArrowLeft size={18} />
        Back to Purchases
      </button>

      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Purchase Details</h1>
            <p className="mt-1 text-gray-500">{purchase.purchaseNumber}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`w-fit rounded-full px-4 py-2 text-sm font-semibold ${PURCHASE_STATUS_STYLE[purchase.status]}`}
            >
              {enumLabel(purchase.status)}
            </span>
            {isOpen(purchase) && (
              <>
                <button
                  onClick={() => setReceiving(true)}
                  className="flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700"
                >
                  <PackageCheck size={16} /> Receive goods
                </button>
                <button
                  onClick={() => setCancelling(true)}
                  className="flex items-center gap-2 rounded-lg bg-red-50 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-100"
                >
                  <Ban size={16} />
                  {purchase.status === 'PARTIALLY_RECEIVED' ? 'Close order' : 'Cancel order'}
                </button>
              </>
            )}
          </div>
        </div>

        <div className="mt-6 grid gap-5 border-t border-gray-100 pt-6 sm:grid-cols-2 lg:grid-cols-3">
          <div className="flex items-start gap-3">
            <Truck className="mt-1 text-blue-600" size={20} />
            <div>
              <p className="text-xs text-gray-500">Supplier</p>
              <p className="font-semibold text-gray-900">{purchase.supplier?.name || 'N/A'}</p>
              {purchase.supplier?.contactPerson && (
                <p className="text-sm text-gray-500">{purchase.supplier.contactPerson}</p>
              )}
              {purchase.supplier?.phone && (
                <p className="text-sm text-gray-500">{purchase.supplier.phone}</p>
              )}
              {purchase.supplier?.email && (
                <p className="text-sm text-gray-500">{purchase.supplier.email}</p>
              )}
            </div>
          </div>

          <div className="flex items-start gap-3">
            <CalendarDays className="mt-1 text-blue-600" size={20} />
            <div className="space-y-2">
              <div>
                <p className="text-xs text-gray-500">Ordered</p>
                <p className="font-semibold text-gray-900">{formatDateTime(purchase.purchaseDate)}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Expected delivery</p>
                <p className={`font-semibold ${overdue ? 'text-red-600' : 'text-gray-900'}`}>
                  {formatDate(purchase.expectedDate)}
                  {overdue && (
                    <span className="ml-2 inline-flex items-center gap-1 text-xs font-medium">
                      <AlertTriangle size={12} /> Overdue
                    </span>
                  )}
                </p>
              </div>
              {purchase.receivedAt && (
                <div>
                  <p className="text-xs text-gray-500">Last goods receipt</p>
                  <p className="font-semibold text-gray-900">{formatDateTime(purchase.receivedAt)}</p>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-start gap-3">
            <UserRound className="mt-1 text-blue-600" size={20} />
            <div className="space-y-2">
              <div>
                <p className="text-xs text-gray-500">Created by</p>
                <p className="font-semibold text-gray-900">{purchase.createdBy?.name ?? '—'}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Received so far</p>
                <p className="font-semibold text-gray-900">
                  {received} of {ordered} units
                </p>
              </div>
            </div>
          </div>
        </div>

        {purchase.status === 'CANCELLED' && (
          <div className="mt-6 rounded-lg bg-red-50 p-4 text-sm text-red-800">
            <p className="font-semibold">
              Cancelled {formatDateTime(purchase.cancelledAt)}
              {purchase.cancelledBy && ` by ${purchase.cancelledBy.name}`}
            </p>
            {purchase.cancelReason && <p className="mt-1">Reason: {purchase.cancelReason}</p>}
          </div>
        )}

        {purchase.notes && (
          <div className="mt-6 rounded-lg bg-gray-50 p-4">
            <p className="text-xs font-semibold text-gray-500">NOTES</p>
            <p className="mt-1 text-sm text-gray-700">{purchase.notes}</p>
          </div>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex items-center gap-2 border-b border-gray-200 p-5">
          <Package className="text-blue-600" size={20} />
          <h2 className="text-lg font-semibold text-gray-800">Purchased Products</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-gray-50 text-gray-600">
              <tr>
                <th className="px-5 py-3">Product</th>
                <th className="px-5 py-3">SKU</th>
                <th className="px-5 py-3 text-right">Ordered</th>
                <th className="px-5 py-3 text-right">Received</th>
                <th className="px-5 py-3 text-right">Outstanding</th>
                <th className="px-5 py-3 text-right">Unit Price</th>
                <th className="px-5 py-3 text-right">Subtotal</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100">
              {purchase.items.map((item) => {
                const outstanding = item.quantity - item.receivedQuantity;
                return (
                  <tr key={item.id}>
                    <td className="px-5 py-4 font-medium text-gray-900">{item.product?.name || 'N/A'}</td>
                    <td className="px-5 py-4 text-gray-600">{item.product?.sku || 'N/A'}</td>
                    <td className="px-5 py-4 text-right text-gray-700">
                      {item.quantity} {item.product?.unit ?? ''}
                    </td>
                    <td className="px-5 py-4 text-right text-gray-700">{item.receivedQuantity}</td>
                    <td
                      className={`px-5 py-4 text-right font-medium ${
                        outstanding > 0 && purchase.status !== 'CANCELLED'
                          ? 'text-yellow-700'
                          : 'text-gray-500'
                      }`}
                    >
                      {purchase.status === 'CANCELLED' && outstanding > 0 ? `${outstanding} (closed)` : outstanding}
                    </td>
                    <td className="px-5 py-4 text-right text-gray-700">{formatCurrency(item.purchasePrice)}</td>
                    <td className="px-5 py-4 text-right font-medium text-gray-900">
                      {formatCurrency(item.subtotal)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end border-t border-gray-200 bg-gray-50 p-5">
          <div className="text-right">
            <p className="text-sm text-gray-500">Total Purchase Amount</p>
            <p className="mt-1 text-2xl font-bold text-gray-900">{formatCurrency(purchase.totalAmount)}</p>
          </div>
        </div>
      </div>

      {receiving && (
        <ReceivePurchaseModal
          purchase={purchase}
          onReceived={(updated) => {
            setReceiving(false);
            setPurchase(updated);
          }}
          onClose={() => setReceiving(false)}
        />
      )}

      {cancelling && (
        <CancelDialog
          title={purchase.status === 'PARTIALLY_RECEIVED' ? 'Close this order' : 'Cancel this order'}
          description={
            purchase.status === 'PARTIALLY_RECEIVED'
              ? 'Goods already received stay in stock; the outstanding quantity will no longer be expected.'
              : 'No stock has been received on this order, so stock levels do not change.'
          }
          onConfirm={async (reason) => {
            const response = await api.patch<Purchase>(`/purchases/${purchase.id}/cancel`, { reason });
            setPurchase(response.data);
            setCancelling(false);
          }}
          onClose={() => setCancelling(false)}
        />
      )}
    </div>
  );
}

export default PurchaseDetails;
