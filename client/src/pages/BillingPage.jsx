import React from 'react';
import { usePOS } from '../context/POSContext';
import { useAuth } from '../context/AuthContext';
import { ProductCard } from '../components/ProductCard';
import { CartSidebar } from '../components/CartSidebar';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal';
import { Search, Camera } from 'lucide-react';

export const BillingPage = () => {
  const {
    products,
    categories,
    selectedCategory,
    setSelectedCategory,
    searchTerm,
    setSearchTerm,
    loadingProducts,
    setScannerOpen
  } = usePOS();

  const { t } = useAuth();

  return (
    <div className="pos-grid">
      {/* Product Catalog Section */}
      <div className="catalog-section">
        {/* Search & Scanner Toolbar */}
        <div className="catalog-toolbar">
          <div className="search-box">
            <Search className="search-icon" size={16} />
            <input
              type="text"
              placeholder={t('search_placeholder')}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <button className="scanner-btn" onClick={() => setScannerOpen(true)}>
            <Camera size={16} />
            <span>{t('scan_barcode')}</span>
          </button>
        </div>

        {/* Category Pills */}
        <div className="category-pills">
          {categories.map((cat, idx) => (
            <button
              key={idx}
              className={`cat-pill ${selectedCategory === cat ? 'active' : ''}`}
              onClick={() => setSelectedCategory(cat)}
            >
              {cat === 'All' ? t('all_categories') : cat}
            </button>
          ))}
        </div>

        {/* Product Cards Grid */}
        <div className="products-grid">
          {loadingProducts ? (
            <div style={{ gridColumn: '1 / -1', padding: '3rem', textAlign: 'center', color: '#64748B' }}>
              Loading product catalog...
            </div>
          ) : products.length === 0 ? (
            <div style={{ gridColumn: '1 / -1', padding: '3rem', textAlign: 'center', color: '#64748B' }}>
              No products found matching query.
            </div>
          ) : (
            products.map(p => (
              <ProductCard key={p.id} product={p} />
            ))
          )}
        </div>
      </div>

      {/* Cart & Billing Checkout Sidebar */}
      <CartSidebar />

      {/* Camera Barcode Scanner Modal */}
      <BarcodeScannerModal />
    </div>
  );
};
