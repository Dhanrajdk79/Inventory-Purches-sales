
import { useEffect, useState } from 'react';
import { X, FileText, User, Calendar, Package } from 'lucide-react';
import api from '../../services/api';
import { getErrorMessage } from '../../utils/errors';
import { formatDateTime } from '../../utils/format';

interface UserRef {
  id: number;
  name: string;
}

interface SaleItem {
  id: number;
  quantity: number;
  sellingPrice: string;
  subtotal: string;
  product: {
    id: number;
    name: string;
    sku: string;
  };
}

interface Sale {
  id: number;
  invoiceNumber: string;
  saleDate: string;
  totalAmount: string;
  status: 'PENDING' | 'COMPLETED' | 'CANCELLED';
  notes: string | null;
  createdBy?: UserRef | null;
  completedAt?: string | null;
  completedBy?: UserRef | null;
  cancelledAt?: string | null;
  cancelledBy?: UserRef | null;
  cancelReason?: string | null;
  customer: {
    id: number;
    name: string;
    email: string;
    phone: string;
    address: string;
  };
  items: SaleItem[];
}

interface SaleDetailsProps {
  saleId: number;
  onClose: () => void;
}

function SaleDetails({ saleId, onClose }: SaleDetailsProps) {
  const [sale, setSale] = useState<Sale | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchSaleDetails = async () => {
      try {
        const response = await api.get(`/sales/${saleId}`);
        const data = response.data?.value ?? response.data?.data ?? response.data;
        setSale(data);
        setError('');
      } catch (err) {
        setError(getErrorMessage(err, 'Unable to load sale details.'));
      } finally {
        setLoading(false);
      }
    };

    void fetchSaleDetails();
  }, [saleId]);

  const getStatusStyle = (status: string) => {
    switch (status) {
      case 'COMPLETED':
        return 'bg-green-100 text-green-700';
      case 'PENDING':
        return 'bg-yellow-100 text-yellow-700';
      case 'CANCELLED':
        return 'bg-red-100 text-red-700';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };

  return (
    <div className="mb-6 rounded-xl border border-gray-200 bg-white shadow-sm">

      {/* Header */}
      <div className="flex items-center justify-between border-b border-gray-200 p-5">
        <div className="flex items-center gap-3">
          <FileText className="text-blue-600" size={24} />
          <div>
            <h2 className="text-lg font-semibold text-gray-900">
              Sale Details
            </h2>
            <p className="text-sm text-gray-500">
              Invoice information and purchased items
            </p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
          aria-label="Close sale details"
        >
          <X size={20} />
        </button>
      </div>

      {/* Loading */}
      {loading && (
        <p className="p-8 text-center text-gray-500">
          Loading sale details...
        </p>
      )}

      {/* Error */}
      {!loading && error && (
        <p className="p-8 text-center text-red-600">
          {error}
        </p>
      )}

      {/* Sale Information */}
      {!loading && !error && sale && (
        <div className="space-y-6 p-5">

          {/* Invoice Summary */}
          <div className="flex flex-col justify-between gap-4 rounded-lg bg-gray-50 p-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm text-gray-500">Invoice Number</p>
              <h3 className="mt-1 text-lg font-bold text-gray-900">
                {sale.invoiceNumber}
              </h3>
            </div>

            <span
              className={`w-fit rounded-full px-3 py-1 text-xs font-semibold ${getStatusStyle(
                sale.status,
              )}`}
            >
              {sale.status}
            </span>
          </div>

          {sale.status === 'CANCELLED' && (
            <div className="rounded-lg bg-red-50 p-4 text-sm text-red-800">
              <p className="font-semibold">
                Cancelled {formatDateTime(sale.cancelledAt)}
                {sale.cancelledBy && ` by ${sale.cancelledBy.name}`}
              </p>
              {sale.cancelReason && <p className="mt-1">Reason: {sale.cancelReason}</p>}
            </div>
          )}

          {/* Customer and Date */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">

            <div className="rounded-lg border border-gray-200 p-4">
              <div className="mb-3 flex items-center gap-2">
                <User size={18} className="text-blue-600" />
                <h3 className="font-semibold text-gray-800">
                  Customer Information
                </h3>
              </div>

              <p className="font-medium text-gray-900">
                {sale.customer?.name || 'N/A'}
              </p>

              <p className="mt-1 text-sm text-gray-600">
                {sale.customer?.email || 'N/A'}
              </p>

              <p className="mt-1 text-sm text-gray-600">
                {sale.customer?.phone || 'N/A'}
              </p>

              <p className="mt-1 text-sm text-gray-600">
                {sale.customer?.address || 'N/A'}
              </p>
            </div>

            <div className="rounded-lg border border-gray-200 p-4">
              <div className="mb-3 flex items-center gap-2">
                <Calendar size={18} className="text-blue-600" />
                <h3 className="font-semibold text-gray-800">
                  Sale Information
                </h3>
              </div>

              <p className="text-sm text-gray-500">Sale Date</p>
              <p className="mt-1 font-medium text-gray-900">
                {new Date(sale.saleDate).toLocaleString('en-IN')}
              </p>

              <p className="mt-3 text-sm text-gray-500">Total Items</p>
              <p className="mt-1 font-medium text-gray-900">
                {sale.items?.length || 0}
              </p>

              <p className="mt-3 text-sm text-gray-500">Created by</p>
              <p className="mt-1 font-medium text-gray-900">
                {sale.createdBy?.name ?? '—'}
              </p>

              {sale.completedAt && (
                <>
                  <p className="mt-3 text-sm text-gray-500">Completed (stock dispatched)</p>
                  <p className="mt-1 font-medium text-gray-900">
                    {formatDateTime(sale.completedAt)}
                    {sale.completedBy && ` by ${sale.completedBy.name}`}
                  </p>
                </>
              )}
            </div>

          </div>

          {/* Products Table */}
          <div>
            <div className="mb-3 flex items-center gap-2">
              <Package size={18} className="text-blue-600" />
              <h3 className="font-semibold text-gray-800">
                Products Sold
              </h3>
            </div>

            <div className="overflow-x-auto rounded-lg border border-gray-200">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-gray-600">
                  <tr>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">SKU</th>
                    <th className="px-4 py-3">Quantity</th>
                    <th className="px-4 py-3">Selling Price</th>
                    <th className="px-4 py-3">Subtotal</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {sale.items?.map((item) => (
                    <tr key={item.id}>
                      <td className="px-4 py-3 font-medium text-gray-900">
                        {item.product?.name || 'N/A'}
                      </td>
                      <td className="px-4 py-3 text-gray-600">
                        {item.product?.sku || 'N/A'}
                      </td>
                      <td className="px-4 py-3 text-gray-600">
                        {item.quantity}
                      </td>
                      <td className="px-4 py-3 text-gray-600">
                        ₹{Number(item.sellingPrice).toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3 font-medium text-gray-900">
                        ₹{Number(item.subtotal).toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Notes and Total */}
          <div className="flex flex-col gap-4 sm:flex-row sm:justify-between">

            <div className="flex-1">
              <p className="text-sm font-medium text-gray-700">
                Notes
              </p>
              <p className="mt-1 text-sm text-gray-600">
                {sale.notes || 'No additional notes.'}
              </p>
            </div>

            <div className="w-full rounded-lg bg-gray-50 p-4 sm:max-w-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-gray-700">
                  Grand Total
                </span>
                <span className="text-xl font-bold text-blue-700">
                  ₹
                  {Number(sale.totalAmount).toLocaleString('en-IN', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>
              </div>
            </div>

          </div>

        </div>
      )}
    </div>
  );
}

export default SaleDetails;
