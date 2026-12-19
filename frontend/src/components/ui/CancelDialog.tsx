import { useState, type FormEvent } from 'react';
import Modal from './Modal';
import { getErrorMessage } from '../../utils/errors';

interface CancelDialogProps {
  title: string;
  description: string;
  // Sends the reason to the API; throw to show the error in the dialog.
  onConfirm: (reason: string) => Promise<void>;
  onClose: () => void;
}

// Asks for a cancellation reason (required by the API) before cancelling.
function CancelDialog({ title, description, onConfirm, onClose }: CancelDialogProps) {
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!reason.trim()) {
      setError('Please give a reason.');
      return;
    }
    try {
      setSaving(true);
      setError('');
      await onConfirm(reason.trim());
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to cancel. Please try again.'));
      setSaving(false);
    }
  };

  return (
    <Modal title={title} description={description} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="cancel-reason" className="mb-1 block text-sm font-medium text-gray-700">
            Reason <span className="text-red-500">*</span>
          </label>
          <textarea
            id="cancel-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={200}
            rows={3}
            required
            placeholder="e.g. Supplier cannot deliver"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-blue-500"
          />
        </div>

        {error && (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-gray-300 px-4 py-2 text-gray-700 hover:bg-gray-100"
          >
            Keep it
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-red-600 px-4 py-2 font-medium text-white hover:bg-red-700 disabled:opacity-50"
          >
            {saving ? 'Cancelling...' : 'Cancel it'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default CancelDialog;
