import React, { useState, useEffect } from 'react';
import { API } from '../services/api';
import { X, PackagePlus } from 'lucide-react';

export const AddProductModal = ({ isOpen, onClose, onProductSaved, editProduct = null }) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Groceries');
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('');
  const [barcode, setBarcode] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (editProduct) {
      setName(editProduct.name || '');
      setCategory(editProduct.category || 'Groceries');
      setPrice(editProduct.price || '');
      setStock(editProduct.stock || '');
      setBarcode(editProduct.barcode || '');
      setImageUrl(editProduct.imageUrl || editProduct.image_url || '');
    } else {
      setName('');
      setCategory('Groceries');
      setPrice('');
      setStock('');
      setBarcode(`890${Math.floor(100000000 + Math.random() * 900000000)}`);
      setImageUrl('');
    }
  }, [editProduct, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setIsSubmitting(true);

    const payload = {
      name,
      category,
      price: Number(price),
      stock: Number(stock),
      barcode,
      imageUrl
    };

    try {
      let res;
      if (editProduct) {
        res = await API.updateProduct(editProduct.id, payload);
      } else {
        res = await API.createProduct(payload);
      }

      if (res.success) {
        onProductSaved();
        onClose();
      } else {
        setErrorMsg(res.message || 'Failed to save product');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Error saving product');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="modal-overlay active">
      <div className="modal-card">
        <button className="modal-close" onClick={onClose}>
          <X size={20} />
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem' }}>
          <PackagePlus size={22} style={{ color: '#2563EB' }} />
          <h3 style={{ fontSize: '1.2rem', fontWeight: '700' }}>
            {editProduct ? 'Edit Inventory Item' : 'Add New Inventory Product'}
          </h3>
        </div>

        {errorMsg && (
          <div style={{ background: '#FEF2F2', border: '1px solid rgba(220,38,38,0.3)', color: '#DC2626', padding: '0.65rem 0.85rem', borderRadius: '8px', fontSize: '0.82rem', marginBottom: '1rem' }}>
            ⚠️ {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="form-group">
            <label>Product Name</label>
            <input
              type="text"
              required
              placeholder="e.g. Organic Almond Milk 1L"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
            <div className="form-group">
              <label>Category</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="Groceries">Groceries</option>
                <option value="Dairy & Bakery">Dairy & Bakery</option>
                <option value="Beverages">Beverages</option>
                <option value="Snacks & Sweets">Snacks & Sweets</option>
                <option value="Personal Care">Personal Care</option>
                <option value="Electronics">Electronics</option>
              </select>
            </div>

            <div className="form-group">
              <label>Barcode / SKU</label>
              <input
                type="text"
                required
                placeholder="890123456789"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
            <div className="form-group">
              <label>Price ($)</label>
              <input
                type="number"
                step="0.01"
                required
                placeholder="4.99"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label>Stock Quantity</label>
              <input
                type="number"
                required
                placeholder="50"
                value={stock}
                onChange={(e) => setStock(e.target.value)}
              />
            </div>
          </div>

          <div className="form-group">
            <label>Image URL (Optional)</label>
            <input
              type="url"
              placeholder="https://images.unsplash.com/photo-..."
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem' }}>
            <button
              type="submit"
              className="auth-submit-btn"
              disabled={isSubmitting}
              style={{ flex: 1 }}
            >
              {isSubmitting ? 'Saving...' : (editProduct ? 'Update Product' : 'Save Product')}
            </button>
            <button
              type="button"
              onClick={onClose}
              style={{ padding: '0.8rem 1.25rem', background: '#F1F5F9', color: '#0F172A', border: '1px solid #E2E8F0', borderRadius: '10px', fontWeight: '600', cursor: 'pointer' }}
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
