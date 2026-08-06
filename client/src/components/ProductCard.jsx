import React from 'react';
import { usePOS } from '../context/POSContext';
import { Plus } from 'lucide-react';

export const ProductCard = ({ product }) => {
  const { addToCart } = usePOS();
  const isLowStock = product.stock <= 5;

  const defaultImg = 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=300&q=80';

  return (
    <div className="product-card" onClick={() => addToCart(product)}>
      <img
        src={product.imageUrl || product.image_url || defaultImg}
        alt={product.name}
        className="product-img"
        onError={(e) => { e.target.src = defaultImg; }}
      />
      <div className="product-title">{product.name}</div>
      <div className="product-sku">SKU: {product.barcode || product.id?.slice(0, 8) || 'N/A'}</div>

      <div className="product-footer">
        <div className="product-price">${Number(product.price).toFixed(2)}</div>
        <span className={`stock-tag ${isLowStock ? 'low' : ''}`}>
          {product.stock} in stock
        </span>
      </div>
    </div>
  );
};
