
import { useEffect, useState } from 'react';
import api from '../../services/api';
import { getErrorMessage } from '../../utils/errors';
import { toList } from '../../utils/format';
import { COMMON_UNITS } from './types';

interface Category {
  id: number;
  name: string;
}

interface Product {
  id: number;
  name: string;
  sku: string;
  unit?: string | null;
  location?: string | null;
  variant?: string | null;
  description?: string | null;
  price: number;
  costPrice: number;
  minStock: number;
  categoryId: number;
}

interface EditProductFormProps {
  product: Product;
  onProductUpdated: () => void;
  onCancel: () => void;
}

function EditProductForm({
  product,
  onProductUpdated,
  onCancel,
}: EditProductFormProps) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [formData, setFormData] = useState({
    name: product.name,
    sku: product.sku,
    unit: product.unit || 'pcs',
    location: product.location || '',
    variant: product.variant || '',
    description: product.description || '',
    price: String(product.price),
    costPrice: String(product.costPrice),
    minStock: String(product.minStock),
    categoryId: String(product.categoryId),
  });

  // Fetch active categories
  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const response = await api.get('/categories');
        setCategories(toList<Category>(response.data));
      } catch (err) {
        setError(getErrorMessage(err, 'Unable to load categories.'));
      } finally {
        setLoadingCategories(false);
      }
    };

    void fetchCategories();
  }, []);

  // Handle input changes
  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  // Update product
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    setError('');

    if (!formData.categoryId) {
      setError('Please select a category.');
      return;
    }

    if (
      Number(formData.price) <= 0 ||
      Number(formData.costPrice) < 0 ||
      Number(formData.minStock) < 0
    ) {
      setError('Please enter valid price and minimum stock values.');
      return;
    }

    if (!/^[A-Za-z][A-Za-z ]{0,19}$/.test(formData.unit.trim())) {
      setError('Unit must be 1-20 letters, e.g. pcs, kg, box.');
      return;
    }

    const updatedData = {
      name: formData.name.trim(),
      sku: formData.sku.trim(),
      unit: formData.unit.trim(),
      location: formData.location.trim(),
      variant: formData.variant.trim(),
      description: formData.description.trim(),
      price: Number(formData.price),
      costPrice: Number(formData.costPrice),
      minStock: Number(formData.minStock),
      categoryId: Number(formData.categoryId),
    };

    try {
      setSubmitting(true);

      await api.patch(`/products/${product.id}`, updatedData);

      onProductUpdated();
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to update product. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingCategories) {
    return <p className="p-6">Loading categories...</p>;
  }

  return (
    <div className="bg-white rounded-xl shadow-sm p-6">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-xl font-bold text-slate-800">
          Edit Product
        </h2>

        <button
          type="button"
          onClick={onCancel}
          className="text-slate-500 hover:text-slate-800"
        >
          Cancel
        </button>
      </div>

      {error && (
        <div className="bg-red-100 text-red-700 p-3 rounded-lg mb-4">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">

          <div>
            <label className="block text-sm font-medium mb-2">
              Product Name *
            </label>
            <input
              type="text"
              name="name"
              value={formData.name}
              onChange={handleChange}
              required
              className="w-full border rounded-lg p-3"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">
              SKU *
            </label>
            <input
              type="text"
              name="sku"
              value={formData.sku}
              onChange={handleChange}
              required
              className="w-full border rounded-lg p-3"
            />
          </div>

          <div>
            <label htmlFor="edit-variant" className="block text-sm font-medium mb-2">
              Variant
            </label>
            <input
              id="edit-variant"
              type="text"
              name="variant"
              value={formData.variant}
              onChange={handleChange}
              maxLength={100}
              placeholder="Example: Red / M"
              className="w-full border rounded-lg p-3"
            />
          </div>

          <div>
            <label htmlFor="edit-unit" className="block text-sm font-medium mb-2">
              Unit *
            </label>
            <input
              id="edit-unit"
              type="text"
              name="unit"
              list="edit-unit-options"
              value={formData.unit}
              onChange={handleChange}
              required
              maxLength={20}
              className="w-full border rounded-lg p-3"
            />
            <datalist id="edit-unit-options">
              {COMMON_UNITS.map((unit) => (
                <option key={unit} value={unit} />
              ))}
            </datalist>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="edit-location" className="block text-sm font-medium mb-2">
              Warehouse / Location
            </label>
            <input
              id="edit-location"
              type="text"
              name="location"
              value={formData.location}
              onChange={handleChange}
              maxLength={100}
              placeholder="Example: Main Warehouse - Rack A2"
              className="w-full border rounded-lg p-3"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">
              Selling Price (₹) *
            </label>
            <input
              type="number"
              name="price"
              value={formData.price}
              onChange={handleChange}
              required
              min="0.01"
              step="0.01"
              className="w-full border rounded-lg p-3"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">
              Cost Price (₹) *
            </label>
            <input
              type="number"
              name="costPrice"
              value={formData.costPrice}
              onChange={handleChange}
              required
              min="0"
              step="0.01"
              className="w-full border rounded-lg p-3"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">
              Reorder Level (minimum stock)
            </label>
            <input
              type="number"
              name="minStock"
              value={formData.minStock}
              onChange={handleChange}
              required
              min="0"
              step="1"
              className="w-full border rounded-lg p-3"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">
              Category *
            </label>
            <select
              name="categoryId"
              value={formData.categoryId}
              onChange={handleChange}
              required
              className="w-full border rounded-lg p-3 bg-white"
            >
              <option value="">Select category</option>

              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>

        </div>

        <div>
          <label className="block text-sm font-medium mb-2">
            Description
          </label>
          <textarea
            name="description"
            value={formData.description}
            onChange={handleChange}
            rows={3}
            className="w-full border rounded-lg p-3"
          />
        </div>

        <div className="flex gap-3">
          <button
            type="submit"
            disabled={submitting || categories.length === 0}
            className="bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {submitting ? 'Updating...' : 'Update Product'}
          </button>

          <button
            type="button"
            onClick={onCancel}
            className="bg-slate-200 text-slate-700 px-6 py-3 rounded-lg hover:bg-slate-300"
          >
            Cancel
          </button>
        </div>

      </form>
    </div>
  );
}

export default EditProductForm;
