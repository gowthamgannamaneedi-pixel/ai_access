import React, { useState } from 'react';
import { usePOS } from '../context/POSContext';
import { API } from '../services/api';
import { AddProductModal } from '../components/AddProductModal';
import { PackagePlus, Edit2, Trash2, Search, Barcode } from 'lucide-react';

export const InventoryPage = () => {
  const { products, fetchProducts, searchTerm, setSearchTerm } = usePOS();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);

  const handleEdit = (product) => {
    setEditingProduct(product);
    setModalOpen(true);
  };

  const handleAddNew = () => {
    setEditingProduct(null);
    setModalOpen(true);
  };

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Are you sure you want to delete '${name}' from inventory?`)) return;
    try {
      const res = await API.deleteProduct(id);
      if (res.success) {
        fetchProducts();
      } else {
        alert(res.message || 'Failed to delete product');
      }
    } catch (err) {
      alert('Delete error: ' + err.message);
    }
  };

  return (
    <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '12px', padding: '1.5rem', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
      {/* Header Toolbar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h2 style={{ fontSize: '1.3rem', fontWeight: '700', color: '#0F172A' }}>Inventory & Stock Catalog</h2>
          <p style={{ fontSize: '0.82rem', color: '#64748B' }}>Manage prices, barcode SKUs, categories and inventory stock levels</p>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
          <div style={{ position: 'relative', width: '260px' }}>
            <Search size={16} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#64748B' }} />
            <input
              type="text"
              placeholder="Search inventory..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{ width: '100%', padding: '0.6rem 0.75rem 0.6rem 2.2rem', borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '0.88rem', outline: 'none' }}
            />
          </div>

          <button
            onClick={handleAddNew}
            style={{ padding: '0.65rem 1.1rem', background: '#2563EB', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: '700', fontSize: '0.88rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
          >
            <PackagePlus size={16} /> Add Product
          </button>
        </div>
      </div>

      {/* Inventory Table */}
      <div style={{ overflowX: 'auto' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Item Name</th>
              <th>Category</th>
              <th>Barcode / SKU</th>
              <th>Price ($)</th>
              <th>Stock Level</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {products.length === 0 ? (
              <tr>
                <td colSpan="6" style={{ textAlign: 'center', padding: '2.5rem', color: '#64748B' }}>
                  No inventory products found. Click "Add Product" to create one.
                </td>
              </tr>
            ) : (
              products.map(p => (
                <tr key={p.id}>
                  <td style={{ fontWeight: '600', color: '#0F172A', display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                    <img
                      src={p.imageUrl || p.image_url || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=100&q=80'}
                      alt={p.name}
                      style={{ width: '36px', height: '36px', borderRadius: '6px', objectFit: 'cover', background: '#F1F5F9' }}
                    />
                    {p.name}
                  </td>
                  <td>
                    <span style={{ background: '#EFF6FF', color: '#2563EB', padding: '0.25rem 0.6rem', borderRadius: '12px', fontSize: '0.78rem', fontWeight: '600' }}>
                      {p.category || 'General'}
                    </span>
                  </td>
                  <td>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontFamily: 'monospace', fontSize: '0.85rem', color: '#475569' }}>
                      <Barcode size={14} /> {p.barcode || 'N/A'}
                    </span>
                  </td>
                  <td style={{ fontWeight: '700', color: '#0F172A' }}>
                    ${Number(p.price).toFixed(2)}
                  </td>
                  <td>
                    <span className={`stock-tag ${p.stock <= 5 ? 'low' : ''}`}>
                      {p.stock} units
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button
                        onClick={() => handleEdit(p)}
                        style={{ padding: '0.35rem 0.6rem', background: '#F1F5F9', color: '#2563EB', border: '1px solid #E2E8F0', borderRadius: '6px', cursor: 'pointer' }}
                        title="Edit Item"
                      >
                        <Edit2 size={14} />
                      </button>
                      <button
                        onClick={() => handleDelete(p.id, p.name)}
                        style={{ padding: '0.35rem 0.6rem', background: '#FEF2F2', color: '#DC2626', border: '1px solid rgba(220,38,38,0.2)', borderRadius: '6px', cursor: 'pointer' }}
                        title="Delete Item"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Add / Edit Modal */}
      <AddProductModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onProductSaved={fetchProducts}
        editProduct={editingProduct}
      />
    </div>
  );
};
