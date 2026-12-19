
import { useCallback, useEffect, useState } from 'react';
import { Plus, RefreshCw, Search, Truck } from 'lucide-react';
import api from '../../services/api';
import { getErrorMessage } from '../../utils/errors';

interface Supplier {
  id: number;
  name: string;
  contactPerson?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
}

const emptyForm = {
  name: '',
  contactPerson: '',
  email: '',
  phone: '',
  address: '',
};

function SuppliersPage() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const fetchSuppliers = useCallback(async () => {
    try {
      const response = await api.get('/suppliers');
      const data = response.data;
      setSuppliers(
        Array.isArray(data) ? data : data.value ?? data.data ?? []
      );
      setError('');
    } catch (err) {
      console.error('Failed to fetch suppliers:', err);
      setError('Unable to load suppliers. Check the backend connection.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const load = async () => {
      await fetchSuppliers();
    };
    void load();
  }, [fetchSuppliers]);

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
    setShowForm(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!form.name.trim()) {
      alert('Supplier name is required.');
      return;
    }

    try {
      setSaving(true);

      const payload = {
        name: form.name.trim(),
        contactPerson: form.contactPerson.trim() || undefined,
        email: form.email.trim() || undefined,
        phone: form.phone.trim() || undefined,
        address: form.address.trim() || undefined,
      };

      if (editingId !== null) {
        await api.patch(`/suppliers/${editingId}`, payload);
      } else {
        await api.post('/suppliers', payload);
      }

      resetForm();
      await fetchSuppliers();
    } catch (err) {
      alert(
        getErrorMessage(err, 'Unable to save supplier. Please check the entered information.')
      );
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (supplier: Supplier) => {
    setEditingId(supplier.id);
    setForm({
      name: supplier.name || '',
      contactPerson: supplier.contactPerson || '',
      email: supplier.email || '',
      phone: supplier.phone || '',
      address: supplier.address || '',
    });
    setShowForm(true);
  };

  const handleDelete = async (supplier: Supplier) => {
    if (!window.confirm(`Deactivate supplier "${supplier.name}"?`)) return;

    try {
      await api.delete(`/suppliers/${supplier.id}`);
      await fetchSuppliers();
    } catch (err) {
      alert(getErrorMessage(err, 'Unable to deactivate supplier.'));
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchSuppliers();
    setRefreshing(false);
  };

  const filteredSuppliers = suppliers.filter((supplier) =>
    [
      supplier.name,
      supplier.contactPerson || '',
      supplier.email || '',
      supplier.phone || '',
    ].some((value) => value.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const updateField = (field: keyof typeof emptyForm, value: string) => {
    setForm((previous) => ({ ...previous, [field]: value }));
  };

  return (
    <div className="min-h-screen bg-slate-100 p-6 md:p-10">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-3xl font-bold text-slate-800">
              Supplier Management
            </h1>
            <p className="mt-2 text-slate-500">
              Manage your suppliers and their contact information.
            </p>
          </div>

          <div className="flex gap-3">
            <button
              onClick={handleRefresh}
              disabled={refreshing}
              className="flex items-center gap-2 rounded-lg border bg-white px-4 py-3 hover:bg-slate-50"
            >
              <RefreshCw size={17} className={refreshing ? 'animate-spin' : ''} />
              Refresh
            </button>

            <button
              onClick={() => {
                resetForm();
                setShowForm(true);
              }}
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-3 text-white hover:bg-blue-700"
            >
              <Plus size={18} />
              Add Supplier
            </button>
          </div>
        </div>

        <div className="mb-6 rounded-xl bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Active Suppliers</p>
          <h2 className="mt-2 text-3xl font-bold text-blue-600">
            {suppliers.length}
          </h2>
        </div>

        {showForm && (
          <form onSubmit={handleSubmit} className="mb-8 rounded-xl bg-white p-6 shadow-sm">
            <h2 className="mb-5 text-lg font-semibold">
              {editingId !== null ? 'Edit Supplier' : 'Create Supplier'}
            </h2>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {([
                ['name', 'Supplier Name *'],
                ['contactPerson', 'Contact Person'],
                ['email', 'Email'],
                ['phone', 'Phone'],
                ['address', 'Address'],
              ] as const).map(([field, label]) => (
                <div key={field}>
                  <label className="mb-2 block text-sm font-medium">{label}</label>
                  <input
                    type={field === 'email' ? 'email' : 'text'}
                    required={field === 'name'}
                    value={form[field]}
                    onChange={(e) => updateField(field, e.target.value)}
                    className="w-full rounded-lg border px-4 py-3 outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              ))}
            </div>

            <div className="mt-5 flex gap-3">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-600 px-5 py-3 text-white disabled:opacity-50"
              >
                {saving ? 'Saving...' : editingId !== null ? 'Update Supplier' : 'Save Supplier'}
              </button>
              <button type="button" onClick={resetForm} className="rounded-lg border px-5 py-3">
                Cancel
              </button>
            </div>
          </form>
        )}

        <div className="mb-6 flex items-center gap-3 rounded-xl bg-white px-4 py-3 shadow-sm">
          <Search size={20} className="text-slate-400" />
          <input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by name, contact, email or phone..."
            className="w-full outline-none"
          />
        </div>

        {loading ? (
          <p className="p-8 text-center">Loading suppliers...</p>
        ) : error ? (
          <div className="rounded-xl bg-white p-8 text-center text-red-600">
            {error}
            <button onClick={handleRefresh} className="ml-3 underline">Try again</button>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl bg-white shadow-sm">
            <div className="border-b p-5">
              <h2 className="font-semibold">Supplier List</h2>
              <p className="mt-1 text-sm text-slate-500">
                Showing {filteredSuppliers.length} suppliers
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-50 text-sm text-slate-600">
                  <tr>
                    <th className="p-4">Supplier</th>
                    <th className="p-4">Contact Person</th>
                    <th className="p-4">Email</th>
                    <th className="p-4">Phone</th>
                    <th className="p-4">Address</th>
                    <th className="p-4">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSuppliers.map((supplier) => (
                    <tr key={supplier.id} className="border-t hover:bg-slate-50">
                      <td className="p-4 font-medium">
                        <span className="flex items-center gap-2">
                          <Truck size={17} className="text-blue-600" />
                          {supplier.name}
                        </span>
                      </td>
                      <td className="p-4">{supplier.contactPerson || '—'}</td>
                      <td className="p-4">{supplier.email || '—'}</td>
                      <td className="p-4">{supplier.phone || '—'}</td>
                      <td className="p-4">{supplier.address || '—'}</td>
                      <td className="p-4">
                        <div className="flex gap-3">
                          <button onClick={() => handleEdit(supplier)} className="font-medium text-blue-600">
                            Edit
                          </button>
                          <button onClick={() => handleDelete(supplier)} className="font-medium text-red-600">
                            Deactivate
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {filteredSuppliers.length === 0 && (
              <p className="p-6 text-center text-slate-500">No suppliers found.</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default SuppliersPage;
