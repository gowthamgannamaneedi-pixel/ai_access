import React, { useState } from 'react';
import { usePOS } from '../context/POSContext';
import { useAuth } from '../context/AuthContext';
import { Trash2, Plus, Minus, Printer, CheckCircle } from 'lucide-react';

export const CartSidebar = () => {
  const {
    cart,
    updateQuantity,
    removeFromCart,
    clearCart,
    subtotal,
    tax,
    discountPercent,
    setDiscountPercent,
    discountAmount,
    grandTotal,
    handleCheckout,
    receiptSale,
    setReceiptSale
  } = usePOS();

  const { t } = useAuth();
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('Cash');

  const onCheckout = async () => {
    setIsProcessing(true);
    try {
      await handleCheckout(paymentMethod);
    } catch (err) {
      alert('Checkout failed: ' + err.message);
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="cart-section">
      <div className="cart-header">
        <div className="cart-title">{t('cart_title')}</div>
        {cart.length > 0 && (
          <button className="cart-clear" onClick={clearCart}>
            Clear Cart
          </button>
        )}
      </div>

      <div className="cart-items">
        {cart.length === 0 ? (
          <div style={{ padding: '2.5rem 1rem', textAlign: 'center', color: '#94A3B8', fontSize: '0.88rem' }}>
            🛒 {t('empty_cart')}
          </div>
        ) : (
          cart.map(item => (
            <div key={item.id} className="cart-item">
              <div className="cart-item-details">
                <div className="cart-item-name">{item.name}</div>
                <div className="cart-item-price">
                  ${Number(item.price).toFixed(2)} × {item.qty} = <strong>${(Number(item.price) * item.qty).toFixed(2)}</strong>
                </div>
              </div>

              <div className="qty-controls">
                <button className="qty-btn" onClick={() => updateQuantity(item.id, -1)}>
                  <Minus size={12} />
                </button>
                <span className="qty-num">{item.qty}</span>
                <button className="qty-btn" onClick={() => updateQuantity(item.id, 1)}>
                  <Plus size={12} />
                </button>
                <button
                  onClick={() => removeFromCart(item.id)}
                  style={{ background: 'none', border: 'none', color: '#DC2626', marginLeft: '0.35rem', cursor: 'pointer' }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {cart.length > 0 && (
        <div className="cart-summary">
          <div className="summary-row">
            <span>{t('subtotal')}</span>
            <span>${subtotal.toFixed(2)}</span>
          </div>

          <div className="summary-row">
            <span>{t('tax')}</span>
            <span>${tax.toFixed(2)}</span>
          </div>

          <div className="summary-row" style={{ alignItems: 'center' }}>
            <span>Discount (%)</span>
            <input
              type="number"
              min="0"
              max="100"
              value={discountPercent}
              onChange={(e) => setDiscountPercent(Math.max(0, Math.min(100, Number(e.target.value))))}
              style={{ width: '60px', padding: '0.2rem 0.4rem', border: '1px solid #E2E8F0', borderRadius: '6px', textAlign: 'right', fontSize: '0.85rem' }}
            />
          </div>

          {discountAmount > 0 && (
            <div className="summary-row" style={{ color: '#16A34A' }}>
              <span>{t('discount')} ({discountPercent}%)</span>
              <span>-${discountAmount.toFixed(2)}</span>
            </div>
          )}

          <div className="summary-row" style={{ margin: '0.35rem 0' }}>
            <span>Payment Method</span>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              style={{ padding: '0.25rem 0.5rem', borderRadius: '6px', border: '1px solid #E2E8F0', fontSize: '0.82rem' }}
            >
              <option value="Cash">💵 Cash</option>
              <option value="Card">💳 Credit / Debit Card</option>
              <option value="UPI">📱 UPI / QR Code</option>
            </select>
          </div>

          <div className="summary-row grand-total">
            <span>{t('total')}</span>
            <span>${grandTotal.toFixed(2)}</span>
          </div>

          <button className="checkout-btn" onClick={onCheckout} disabled={isProcessing}>
            {isProcessing ? 'Processing Transaction...' : t('checkout')}
          </button>
        </div>
      )}

      {/* Thermal Invoice Print Modal */}
      {receiptSale && (
        <div className="modal-overlay active">
          <div className="modal-card" style={{ maxWidth: '380px' }}>
            <div style={{ textAlign: 'center', marginBottom: '1rem' }}>
              <CheckCircle size={44} style={{ color: '#16A34A', margin: '0 auto 0.5rem' }} />
              <h3 style={{ fontSize: '1.2rem', fontWeight: '700' }}>Transaction Successful!</h3>
              <p style={{ fontSize: '0.82rem', color: '#64748B' }}>Invoice: {receiptSale.invoiceNo || 'INV-SUCCESS'}</p>
            </div>

            {/* Receipt Printable Area */}
            <div id="printable-receipt" style={{ background: '#F8FAFC', border: '1px dashed #CBD5E1', padding: '1rem', borderRadius: '8px', fontSize: '0.82rem', fontFamily: 'monospace', marginBottom: '1.25rem' }}>
              <div style={{ textAlign: 'center', fontWeight: 'bold', fontSize: '1rem', marginBottom: '0.25rem' }}>QUICKBILL RETAIL POS</div>
              <div style={{ textAlign: 'center', color: '#64748B', marginBottom: '0.75rem' }}>Receipt #{receiptSale.invoiceNo}</div>

              <div style={{ borderTop: '1px dashed #CBD5E1', paddingTop: '0.5rem', marginBottom: '0.5rem' }}>
                {receiptSale.items?.map((it, idx) => (
                  <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
                    <span>{it.quantity}x {it.name}</span>
                    <span>${(it.subtotal || (it.price * it.quantity)).toFixed(2)}</span>
                  </div>
                ))}
              </div>

              <div style={{ borderTop: '1px dashed #CBD5E1', paddingTop: '0.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Subtotal:</span>
                  <span>${receiptSale.subtotal?.toFixed(2)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Tax (5%):</span>
                  <span>${receiptSale.tax?.toFixed(2)}</span>
                </div>
                {receiptSale.discount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#16A34A' }}>
                    <span>Discount:</span>
                    <span>-${receiptSale.discount?.toFixed(2)}</span>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', fontSize: '1rem', marginTop: '0.35rem', borderTop: '1px solid #000', paddingTop: '0.35rem' }}>
                  <span>TOTAL:</span>
                  <span>${receiptSale.total?.toFixed(2)}</span>
                </div>
                <div style={{ textAlign: 'center', marginTop: '0.75rem', fontSize: '0.75rem', color: '#64748B' }}>
                  Thank you for shopping with us!
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <button
                onClick={handlePrint}
                style={{ flex: 1, padding: '0.75rem', background: '#2563EB', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}
              >
                <Printer size={16} /> Print Receipt
              </button>
              <button
                onClick={() => setReceiptSale(null)}
                style={{ padding: '0.75rem 1rem', background: '#F1F5F9', color: '#0F172A', border: '1px solid #E2E8F0', borderRadius: '8px', fontWeight: '600', cursor: 'pointer' }}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
