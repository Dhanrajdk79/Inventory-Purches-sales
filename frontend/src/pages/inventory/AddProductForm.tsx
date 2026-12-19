
import { useEffect, useState } from 'react';
import api from '../../services/api';
import { getErrorMessage } from '../../utils/errors';
import { toList } from '../../utils/format';
import { COMMON_UNITS } from './types';


interface Category {
  id: number;
  name: string;
}

interface AddProductFormProps {
  onProductAdded: () => void;
  onCancel: () => void;
}

function AddProductForm({
  onProductAdded,
  onCancel,
}: AddProductFormProps) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const emptyForm = {
    name: '',
    sku: '',
    variant: '',
    unit: 'pcs',
    location: '',
    description: '',
    price: '',
    costPrice: '',
    quantity: '0',
    minStock: '5',
    categoryId: '',
  };
  const [formData, setFormData] = useState(emptyForm);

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

  // Handle form input changes
  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  // Submit product to backend
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    setError('');
    setSuccess('');

    if (!formData.categoryId) {
      setError('Please select a category.');
      return;
    }

    if (
      Number(formData.price) <= 0 ||
      Number(formData.costPrice) < 0 ||
      Number(formData.quantity) < 0 ||
      Number(formData.minStock) < 0
    ) {
      setError('Please enter valid prices and stock quantities.');
      return;
    }

    if (!/^[A-Za-z][A-Za-z ]{0,19}$/.test(formData.unit.trim())) {
      setError('Unit must be 1-20 letters, e.g. pcs, kg, box.');
      return;
    }

    const productData = {
      name: formData.name.trim(),
      sku: formData.sku.trim(),
      variant: formData.variant.trim() || undefined,
      unit: formData.unit.trim(),
      location: formData.location.trim() || undefined,
      description: formData.description.trim(),
      price: Number(formData.price),
      costPrice: Number(formData.costPrice),
      quantity: Number(formData.quantity),
      minStock: Number(formData.minStock),
      categoryId: Number(formData.categoryId),
    };

    try {
      setSubmitting(true);

      await api.post('/products', productData);

      setSuccess('Product added successfully!');

      setFormData(emptyForm);

      onProductAdded();
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to add product. Please try again.'));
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
          Add New Product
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

      {success && (
        <div className="bg-green-100 text-green-700 p-3 rounded-lg mb-4">
          {success}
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
              maxLength={100}
              placeholder="Enter product name"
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
              maxLength={50}
              placeholder="Example: SHIRT-RED-M"
              className="w-full border rounded-lg p-3"
            />
          </div>

          <div>
            <label htmlFor="add-variant" className="block text-sm font-medium mb-2">
              Variant
            </label>
            <input
              id="add-variant"
              type="text"
              name="variant"
              value={formData.variant}
              onChange={handleChange}
              maxLength={100}
              placeholder="Example: Red / M (leave empty if none)"
              className="w-full border rounded-lg p-3"
            />
            <p className="mt-1 text-xs text-slate-500">
              Each variant is its own SKU with its own stock.
            </p>
          </div>

          <div>
            <label htmlFor="add-unit" className="block text-sm font-medium mb-2">
              Unit *
            </label>
            <input
              id="add-unit"
              type="text"
              name="unit"
              list="unit-options"
              value={formData.unit}
              onChange={handleChange}
              required
              maxLength={20}
              placeholder="pcs, kg, box..."
              className="w-full border rounded-lg p-3"
            />
            <datalist id="unit-options">
              {COMMON_UNITS.map((unit) => (
                <option key={unit} value={unit} />
              ))}
            </datalist>
          </div>

          <div>
            <label htmlFor="add-location" className="block text-sm font-medium mb-2">
              Warehouse / Location
            </label>
            <input
              id="add-location"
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
              placeholder="549"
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
              placeholder="250"
              className="w-full border rounded-lg p-3"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">
              Opening Quantity
            </label>
            <input
              type="number"
              name="quantity"
              value={formData.quantity}
              onChange={handleChange}
              min="0"
              step="1"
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
            placeholder="Enter product description"
            className="w-full border rounded-lg p-3"
          />
        </div>

        <div className="flex gap-3">
          <button
            type="submit"
            disabled={submitting || categories.length === 0}
            className="bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {submitting ? 'Saving...' : 'Add Product'}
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

export default AddProductForm;
