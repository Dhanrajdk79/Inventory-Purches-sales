
import { useCallback, useEffect, useState } from 'react';
import { Plus, RefreshCw, Tags } from 'lucide-react';
import api from '../../services/api';
import { getErrorMessage } from '../../utils/errors';

interface Category {
  id: number;
  name: string;
  description?: string | null;
}

function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const fetchCategories = useCallback(async () => {
    try {
      const response = await api.get('/categories');
      const data = response.data;

      setCategories(
        Array.isArray(data) ? data : data.value ?? data.data ?? []
      );
      setError('');
    } catch (err) {
      console.error('Failed to fetch categories:', err);
      setError('Unable to load categories. Check the backend connection.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const load = async () => {
      await fetchCategories();
    };
    void load();
  }, [fetchCategories]);

  const resetForm = () => {
    setShowForm(false);
    setEditingId(null);
    setName('');
    setDescription('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name.trim()) {
      alert('Category name is required.');
      return;
    }

    try {
      setSaving(true);

      const payload = {
        name: name.trim(),
        description: description.trim() || undefined,
      };

      if (editingId !== null) {
        await api.patch(`/categories/${editingId}`, payload);
      } else {
        await api.post('/categories', payload);
      }

      resetForm();
      await fetchCategories();
    } catch (err) {
      console.error('Category save failed:', err);
      alert(
        getErrorMessage(err, 'Unable to save category. Please try again.')
      );
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (category: Category) => {
    setEditingId(category.id);
    setName(category.name);
    setDescription(category.description || '');
    setShowForm(true);
  };

  const handleDelete = async (category: Category) => {
    if (!window.confirm(`Deactivate category "${category.name}"?`)) {
      return;
    }

    try {
      await api.delete(`/categories/${category.id}`);
      await fetchCategories();
    } catch (err) {
      alert(
        getErrorMessage(err, 'Unable to deactivate category.')
      );
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchCategories();
    setRefreshing(false);
  };

  return (
    <div className="min-h-screen bg-slate-100 p-6 md:p-10">
      <div className="mx-auto max-w-7xl">

        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-3xl font-bold text-slate-800">
              Category Management
            </h1>
            <p className="mt-2 text-slate-500">
              Organize products into categories.
            </p>
          </div>

          <div className="flex gap-3">
            <button
              onClick={handleRefresh}
              disabled={refreshing}
              className="flex items-center gap-2 rounded-lg border bg-white px-4 py-3 hover:bg-slate-50"
            >
              <RefreshCw
                size={17}
                className={refreshing ? 'animate-spin' : ''}
              />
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
              Add Category
            </button>
          </div>
        </div>

        <div className="mb-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div className="rounded-xl bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Active Categories</p>
            <h2 className="mt-2 text-3xl font-bold text-blue-600">
              {categories.length}
            </h2>
          </div>

          <div className="rounded-xl bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Category Records</p>
            <h2 className="mt-2 text-3xl font-bold text-purple-600">
              {categories.length}
            </h2>
          </div>
        </div>

        {showForm && (
          <form
            onSubmit={handleSubmit}
            className="mb-8 rounded-xl bg-white p-6 shadow-sm"
          >
            <h2 className="mb-5 text-lg font-semibold text-slate-800">
              {editingId !== null ? 'Edit Category' : 'Create Category'}
            </h2>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm font-medium">
                  Category Name *
                </label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  maxLength={100}
                  placeholder="Enter category name"
                  className="w-full rounded-lg border px-4 py-3 outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Description
                </label>
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Enter description"
                  className="w-full rounded-lg border px-4 py-3 outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="mt-5 flex gap-3">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-600 px-5 py-3 text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saving ? 'Saving...' : editingId !== null ? 'Update Category' : 'Save Category'}
              </button>

              <button
                type="button"
                onClick={resetForm}
                className="rounded-lg border px-5 py-3 hover:bg-slate-50"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <p className="p-8 text-center">Loading categories...</p>
        ) : error ? (
          <div className="rounded-xl bg-white p-8 text-center text-red-600">
            {error}
            <button onClick={handleRefresh} className="ml-3 underline">
              Try again
            </button>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl bg-white shadow-sm">
            <div className="border-b p-5">
              <h2 className="font-semibold text-slate-800">
                Category List
              </h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-50 text-sm text-slate-600">
                  <tr>
                    <th className="p-4">ID</th>
                    <th className="p-4">Category Name</th>
                    <th className="p-4">Description</th>
                    <th className="p-4">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {categories.map((category) => (
                    <tr key={category.id} className="border-t hover:bg-slate-50">
                      <td className="p-4 text-slate-500">{category.id}</td>
                      <td className="p-4 font-medium">
                        <span className="flex items-center gap-2">
                          <Tags size={17} className="text-blue-600" />
                          {category.name}
                        </span>
                      </td>
                      <td className="p-4 text-slate-600">
                        {category.description || '—'}
                      </td>
                      <td className="p-4">
                        <div className="flex gap-3">
                          <button
                            onClick={() => handleEdit(category)}
                            className="font-medium text-blue-600 hover:text-blue-800"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleDelete(category)}
                            className="font-medium text-red-600 hover:text-red-800"
                          >
                            Deactivate
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {categories.length === 0 && (
              <p className="p-6 text-center text-slate-500">
                No categories found.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default CategoriesPage;
