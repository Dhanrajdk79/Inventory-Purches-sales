
import { useState } from 'react';
import api from '../../services/api';
import { getErrorMessage } from '../../utils/errors';

interface DeleteProductButtonProps {
  productId: number;
  productName: string;
  onProductDeleted: () => void;
}

function DeleteProductButton({
  productId,
  productName,
  onProductDeleted,
}: DeleteProductButtonProps) {
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  const handleDelete = async () => {
    try {
      setDeleting(true);
      setError('');

      await api.delete(`/products/${productId}`);

      setShowConfirmation(false);
      onProductDeleted();
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to delete product. Please try again.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      {!showConfirmation ? (
        <button
          type="button"
          onClick={() => setShowConfirmation(true)}
          className="text-red-600 hover:text-red-800 font-medium ml-3"
        >
          Delete
        </button>
      ) : (
        <div className="min-w-48 space-y-2">
          <p className="text-sm text-red-700">
            Delete {productName}?
          </p>

          {error && (
            <p className="text-xs text-red-600">{error}</p>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className="bg-red-600 text-white px-3 py-1 rounded text-sm hover:bg-red-700 disabled:opacity-50"
            >
              {deleting ? 'Deleting...' : 'Confirm'}
            </button>

            <button
              type="button"
              onClick={() => {
                setShowConfirmation(false);
                setError('');
              }}
              disabled={deleting}
              className="bg-slate-200 text-slate-700 px-3 py-1 rounded text-sm hover:bg-slate-300"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default DeleteProductButton;
