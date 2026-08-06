import React, { useEffect, useState } from 'react';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { usePOS } from '../context/POSContext';
import { X, Camera, Barcode } from 'lucide-react';

export const BarcodeScannerModal = () => {
  const { scannerOpen, setScannerOpen, addBarcodeProductToCart } = usePOS();
  const [manualCode, setManualCode] = useState('');
  const [scanMessage, setScanMessage] = useState('');

  useEffect(() => {
    if (!scannerOpen) return;

    let scanner;
    try {
      scanner = new Html5QrcodeScanner(
        "reader",
        { fps: 10, qrbox: { width: 250, height: 150 } },
        /* verbose= */ false
      );

      scanner.render(async (decodedText) => {
        setScanMessage(`Scanned Code: ${decodedText}`);
        const res = await addBarcodeProductToCart(decodedText);
        if (res.success) {
          setScanMessage(`✅ Added ${res.product.name} to cart!`);
          setTimeout(() => {
            scanner.clear();
            setScannerOpen(false);
          }, 800);
        } else {
          setScanMessage(`⚠️ ${res.message || 'Product not found'}`);
        }
      }, (errorMessage) => {
        // quiet error logging
      });
    } catch (e) {
      console.warn('Scanner initialization error:', e.message);
    }

    return () => {
      if (scanner) {
        try { scanner.clear(); } catch (err) {}
      }
    };
  }, [scannerOpen]);

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    const res = await addBarcodeProductToCart(manualCode.trim());
    if (res.success) {
      setScanMessage(`✅ Added ${res.product.name} to cart!`);
      setManualCode('');
      setTimeout(() => setScannerOpen(false), 800);
    } else {
      setScanMessage(`⚠️ ${res.message || 'Product not found'}`);
    }
  };

  if (!scannerOpen) return null;

  return (
    <div className="modal-overlay active">
      <div className="modal-card">
        <button className="modal-close" onClick={() => setScannerOpen(false)}>
          <X size={20} />
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
          <Camera size={22} style={{ color: '#2563EB' }} />
          <h3 style={{ fontSize: '1.2rem', fontWeight: '700' }}>Live Barcode Scanner</h3>
        </div>

        {/* Camera Video Container */}
        <div id="reader" style={{ width: '100%', borderRadius: '10px', overflow: 'hidden', minHeight: '220px', background: '#0F172A' }}></div>

        {scanMessage && (
          <div style={{ margin: '0.85rem 0 0', padding: '0.6rem 0.85rem', background: '#EFF6FF', color: '#2563EB', borderRadius: '8px', fontSize: '0.88rem', fontWeight: '600', textAlign: 'center' }}>
            {scanMessage}
          </div>
        )}

        <div style={{ margin: '1.25rem 0 0.5rem', borderTop: '1px solid #E2E8F0', paddingTop: '1rem' }}>
          <form onSubmit={handleManualSubmit} style={{ display: 'flex', gap: '0.5rem' }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <Barcode size={16} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#64748B' }} />
              <input
                type="text"
                placeholder="Or enter barcode manually (e.g., 890123456789)"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                style={{ width: '100%', padding: '0.65rem 0.75rem 0.65rem 2.2rem', borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '0.88rem', outline: 'none' }}
              />
            </div>
            <button
              type="submit"
              style={{ padding: '0.65rem 1rem', background: '#16A34A', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: '600', cursor: 'pointer' }}
            >
              Lookup
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
