import React, { createContext, useContext, useState, useEffect } from 'react';
import { API } from '../services/api';

const POSContext = createContext();

export const POSProvider = ({ children }) => {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState(['All']);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [cart, setCart] = useState([]);
  const [discountPercent, setDiscountPercent] = useState(0);
  const [activeTab, setActiveTab] = useState('pos'); // 'pos', 'inventory', 'analytics', 'ai'
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [receiptSale, setReceiptSale] = useState(null);

  const fetchProducts = async (search = '', category = 'All') => {
    setLoadingProducts(true);
    try {
      const res = await API.getProducts(search, category);
      if (res.success && Array.isArray(res.data)) {
        setProducts(res.data);
        
        // Extract unique categories
        const cats = ['All', ...new Set(res.data.map(p => p.category).filter(Boolean))];
        setCategories(cats);
      }
    } catch (err) {
      console.warn('Failed to fetch products:', err.message);
    } finally {
      setLoadingProducts(false);
    }
  };

  useEffect(() => {
    fetchProducts(searchTerm, selectedCategory);
  }, [searchTerm, selectedCategory]);

  const addToCart = (product) => {
    setCart(prev => {
      const existing = prev.find(item => item.id === product.id);
      if (existing) {
        return prev.map(item =>
          item.id === product.id ? { ...item, qty: item.qty + 1 } : item
        );
      }
      return [...prev, { ...product, qty: 1 }];
    });
  };

  const updateQuantity = (productId, delta) => {
    setCart(prev => {
      return prev.map(item => {
        if (item.id === productId) {
          const newQty = item.qty + delta;
          return newQty > 0 ? { ...item, qty: newQty } : null;
        }
        return item;
      }).filter(Boolean);
    });
  };

  const removeFromCart = (productId) => {
    setCart(prev => prev.filter(item => item.id !== productId));
  };

  const clearCart = () => {
    setCart([]);
    setDiscountPercent(0);
  };

  const addBarcodeProductToCart = async (barcode) => {
    try {
      const res = await API.getProductByBarcode(barcode);
      if (res.success && res.data) {
        addToCart(res.data);
        return { success: true, product: res.data };
      }
    } catch (err) {
      // Lookup public barcode fallback
      try {
        const pubRes = await API.lookupPublicBarcode(barcode);
        if (pubRes.success && pubRes.data) {
          addToCart(pubRes.data);
          return { success: true, product: pubRes.data };
        }
      } catch (pubErr) {}
    }
    return { success: false, message: 'Product not found for barcode' };
  };

  // Calculations
  const subtotal = cart.reduce((acc, item) => acc + (Number(item.price) * item.qty), 0);
  const tax = subtotal * 0.05; // 5% GST
  const discountAmount = subtotal * (discountPercent / 100);
  const grandTotal = Math.max(0, subtotal + tax - discountAmount);

  const handleCheckout = async (paymentMethod = 'Cash') => {
    if (cart.length === 0) return { success: false, message: 'Cart is empty' };

    const items = cart.map(item => ({
      productId: item.id,
      name: item.name,
      price: Number(item.price),
      quantity: item.qty,
      subtotal: Number(item.price) * item.qty
    }));

    const salePayload = {
      items,
      subtotal,
      tax,
      discount: discountAmount,
      total: grandTotal,
      paymentMethod,
      paymentStatus: 'Completed'
    };

    try {
      const res = await API.createSale(salePayload);
      if (res.success) {
        const saleRecord = res.data || salePayload;
        setReceiptSale(saleRecord);
        clearCart();
        return { success: true, sale: saleRecord };
      }
    } catch (err) {
      // Fallback offline receipt creation
      const fallbackRecord = {
        invoiceNo: `INV-${Date.now().toString().slice(-6)}`,
        items,
        subtotal,
        tax,
        discount: discountAmount,
        total: grandTotal,
        paymentMethod,
        created_at: new Date().toISOString()
      };
      setReceiptSale(fallbackRecord);
      clearCart();
      return { success: true, sale: fallbackRecord };
    }
  };

  return (
    <POSContext.Provider value={{
      products,
      categories,
      selectedCategory,
      setSelectedCategory,
      searchTerm,
      setSearchTerm,
      cart,
      addToCart,
      updateQuantity,
      removeFromCart,
      clearCart,
      discountPercent,
      setDiscountPercent,
      subtotal,
      tax,
      discountAmount,
      grandTotal,
      activeTab,
      setActiveTab,
      loadingProducts,
      fetchProducts,
      scannerOpen,
      setScannerOpen,
      addBarcodeProductToCart,
      handleCheckout,
      receiptSale,
      setReceiptSale
    }}>
      {children}
    </POSContext.Provider>
  );
};

export const usePOS = () => useContext(POSContext);
