
import { useEffect, useState } from 'react';
import { X, RotateCcw, User, Calendar, Package, FileText } from 'lucide-react';
import api from '../../services/api';
import { getErrorMessage } from '../../utils/errors';

interface ReturnItem {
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

interface SaleReturn {
  id: number;
  returnNumber: string;
  returnDate: string;
  totalAmount: string;
  notes: string | null;
  sale: {
    invoiceNumber: string;
    customer: {
      name: string;
      phone?: string;
      email?: string;
    };
  };
  items: ReturnItem[];
}

interface Props {
  returnId: number;
  onClose: () => void;
}

function SalesReturnDetails({ returnId, onClose }: Props) {
  const [returnData, setReturnData] = useState<SaleReturn | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchReturnDetails = async () => {
      try {
        setLoading(true);
        setError('');

        const response = await api.get(`/sales/returns/${returnId}`);

        const data = response.data?.value ?? response.data?.data ?? response.data;

        setReturnData(data);
      } catch (err) {
        console.error('Failed to fetch return details:', err);
        setError(
          getErrorMessage(err, 'Failed to load sales return details.'),
        );
      } finally {
        setLoading(false);
      }
    };

    fetchReturnDetails();
  }, [returnId]);

  const formatCurrency = (amount: string | number) => {
    return `₹${Number(amount).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleString('en-IN');
  };

  if (loading) {
    return (
      <div className="rounded-xl border bg-white p-8 text-center text-gray-500">
        Loading return details...
      </div>
    );
  }

  if (error || !returnData) {
    return (
      <div className="rounded-xl border bg-white p-6">
        <p className="mb-4 text-sm text-red-600">
          {error || 'Return record not found.'}
        </p>
        <button
          onClick={onClose}
          className="rounded-lg bg-gray-100 px-4 py-2 text-sm text-gray-700 hover:bg-gray-200"
        >
          Close
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <RotateCcw className="text-orange-600" size={24} />
            <h2 className="text-xl font-bold text-gray-800">
              Sales Return Details
            </h2>
          </div>
          <p className="mt-1 text-sm text-gray-500">
            Return Number: {returnData.returnNumber}
          </p>
        </div>

        <button
          onClick={onClose}
          className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-800"
          title="Close"
        >
          <X size={20} />
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-lg bg-orange-50 p-4">
          <p className="text-sm text-orange-700">Return Number</p>
          <p className="mt-1 font-semibold text-orange-900">
            {returnData.returnNumber}
          </p>
        </div>

        <div className="rounded-lg bg-blue-50 p-4">
          <p className="text-sm text-blue-700">Original Invoice</p>
          <p className="mt-1 font-semibold text-blue-900">
            {returnData.sale?.invoiceNumber ?? '-'}
          </p>
        </div>

        <div className="rounded-lg bg-green-50 p-4">
          <p className="text-sm text-green-700">Return Amount</p>
          <p className="mt-1 text-xl font-bold text-green-900">
            {formatCurrency(returnData.totalAmount)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div className="rounded-lg border border-gray-200 p-4">
          <div className="mb-3 flex items-center gap-2 font-semibold text-gray-800">
            <User size={18} className="text-gray-500" />
            Customer Details
          </div>

          <p className="text-sm text-gray-600">
            Name: {returnData.sale?.customer?.name ?? '-'}
          </p>

          {returnData.sale?.customer?.phone && (
            <p className="mt-2 text-sm text-gray-600">
              Phone: {returnData.sale.customer.phone}
            </p>
          )}

          {returnData.sale?.customer?.email && (
            <p className="mt-2 text-sm text-gray-600">
              Email: {returnData.sale.customer.email}
            </p>
          )}
        </div>

        <div className="rounded-lg border border-gray-200 p-4">
          <div className="mb-3 flex items-center gap-2 font-semibold text-gray-800">
            <Calendar size={18} className="text-gray-500" />
            Return Information
          </div>

          <p className="text-sm text-gray-600">
            Date: {formatDate(returnData.returnDate)}
          </p>

          <p className="mt-2 text-sm text-gray-600">
            Original Invoice: {returnData.sale?.invoiceNumber ?? '-'}
          </p>
        </div>
      </div>

      <div>
        <div className="mb-3 flex items-center gap-2">
          <Package size={19} className="text-gray-600" />
          <h3 className="font-semibold text-gray-800">
            Returned Products
          </h3>
        </div>

        <div className="overflow-x-auto rounded-lg border border-gray-200">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead className="bg-gray-50 text-gray-600">
              <tr>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3">Quantity</th>
                <th className="px-4 py-3">Unit Price</th>
                <th className="px-4 py-3">Subtotal</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100">
              {returnData.items?.map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-3 font-medium text-gray-800">
                    {item.product?.name ?? '-'}
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {item.product?.sku ?? '-'}
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {item.quantity}
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {formatCurrency(item.sellingPrice)}
                  </td>
                  <td className="px-4 py-3 font-medium text-gray-800">
                    {formatCurrency(item.subtotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {returnData.notes && (
        <div className="rounded-lg border border-gray-200 p-4">
          <div className="mb-2 flex items-center gap-2 font-semibold text-gray-800">
            <FileText size={18} className="text-gray-500" />
            Return Notes
          </div>
          <p className="text-sm text-gray-600">{returnData.notes}</p>
        </div>
      )}

      <div className="flex justify-end border-t border-gray-200 pt-4">
        <div className="text-right">
          <p className="text-sm text-gray-500">Total Return Amount</p>
          <p className="text-2xl font-bold text-orange-700">
            {formatCurrency(returnData.totalAmount)}
          </p>
        </div>
      </div>
    </div>
  );
}

export default SalesReturnDetails;
