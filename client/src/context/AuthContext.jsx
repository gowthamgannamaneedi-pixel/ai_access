import React, { createContext, useContext, useState, useEffect } from 'react';
import { API } from '../services/api';

const AuthContext = createContext();

const translations = {
  en: {
    app_title: "QuickBill POS",
    subtitle: "Enterprise Retail POS & Smart Inventory System",
    sign_in: "Sign In",
    register: "Register",
    email: "Cashier Email",
    password: "Password",
    full_name: "Full Name",
    role: "Role",
    phone: "Phone Number",
    secure_login: "🔒 Secure Login",
    demo_login: "⚡ Quick Demo Cashier Login",
    face_id_login: "👤 Face ID Login",
    otp_login: "📱 OTP Login",
    register_btn: "✨ Create Cashier Account",
    pos_terminal: "🛒 POS Terminal",
    inventory: "📦 Inventory",
    analytics: "📊 Analytics",
    ai_assistant: "🤖 AI Assistant",
    logout: "Logout",
    search_placeholder: "Search products by name or barcode...",
    scan_barcode: "📷 Scan Barcode",
    all_categories: "All Categories",
    cart_title: "Current Order Cart",
    subtotal: "Subtotal",
    tax: "GST / Tax (5%)",
    discount: "Discount",
    total: "Grand Total",
    checkout: "💳 Complete Checkout & Print Bill",
    empty_cart: "Cart is empty. Click items on left to add."
  },
  es: {
    app_title: "QuickBill POS",
    subtitle: "Sistema POS Comercial y Control de Inventarios",
    sign_in: "Iniciar Sesión",
    register: "Registrarse",
    email: "Correo del Cajero",
    password: "Contraseña",
    full_name: "Nombre Completo",
    role: "Rol",
    phone: "Teléfono",
    secure_login: "🔒 Iniciar Sesión Seguro",
    demo_login: "⚡ Acceso Demostración Rápida",
    face_id_login: "👤 Login por Face ID",
    otp_login: "📱 Login por OTP",
    register_btn: "✨ Crear Cuenta de Cajero",
    pos_terminal: "🛒 Terminal POS",
    inventory: "📦 Inventario",
    analytics: "📊 Analítica",
    ai_assistant: "🤖 Asistente IA",
    logout: "Cerrar Sesión",
    search_placeholder: "Buscar productos por nombre o código...",
    scan_barcode: "📷 Escanear Código",
    all_categories: "Todas las Categorías",
    cart_title: "Carrito de Compra Actual",
    subtotal: "Subtotal",
    tax: "Impuesto / IVA (5%)",
    discount: "Descuento",
    total: "Total General",
    checkout: "💳 Finalizar Compra e Imprimir",
    empty_cart: "El carrito está vacío. Haz clic en un producto."
  },
  hi: {
    app_title: "QuickBill POS",
    subtitle: "एंटरप्राइज रिटेल पीओएस और स्मार्ट इन्वेंटरी सिस्टम",
    sign_in: "साइन इन",
    register: "पंजीकरण",
    email: "कैशियर ईमेल",
    password: "पासवर्ड",
    full_name: "पूरा नाम",
    role: "भूमिका",
    phone: "फोन नंबर",
    secure_login: "🔒 सुरक्षित लॉगिन",
    demo_login: "⚡ त्वरित डेमो कैशियर लॉगिन",
    face_id_login: "👤 फेस आईडी लॉगिन",
    otp_login: "📱 ओटीपी लॉगिन",
    register_btn: "✨ कैशियर खाता बनाएं",
    pos_terminal: "🛒 पीओएस टर्मिनल",
    inventory: "📦 इन्वेंटरी",
    analytics: "📊 एनालिटिक्स",
    ai_assistant: "🤖 एआई सहायक",
    logout: "लॉगआउट",
    search_placeholder: "नाम या बारकोड से उत्पाद खोजें...",
    scan_barcode: "📷 बारकोड स्कैन करें",
    all_categories: "सभी श्रेणियां",
    cart_title: "वर्तमान ऑर्डर कार्ट",
    subtotal: "उप-योग",
    tax: "जीएसटी / टैक्स (5%)",
    discount: "छूट",
    total: "कुल योग",
    checkout: "💳 चेकआउट पूर्ण करें और बिल प्रिंट करें",
    empty_cart: "कार्ट खाली है। जोड़ने के लिए बाईं ओर क्लिक करें।"
  }
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [lang, setLang] = useState(localStorage.getItem('qb_lang') || 'en');

  useEffect(() => {
    const initAuth = async () => {
      const token = API.getToken();
      if (token) {
        try {
          const res = await API.getMe();
          if (res.success) {
            setUser(res.user);
          } else {
            API.removeToken();
          }
        } catch (e) {
          // If token verification fails, allow fallback demo cashier
          const cachedUser = localStorage.getItem('qb_user');
          if (cachedUser) {
            try { setUser(JSON.parse(cachedUser)); } catch (err) {}
          }
        }
      }
      setLoading(false);
    };
    initAuth();
  }, []);

  const login = async (email, password) => {
    const res = await API.login(email, password);
    if (res.success && res.token) {
      API.setToken(res.token);
      localStorage.setItem('qb_user', JSON.stringify(res.user));
      setUser(res.user);
    }
    return res;
  };

  const loginAsDemo = async () => {
    return login('cashier@quickbill.com', '123456');
  };

  const register = async (userData) => {
    const res = await API.register(userData);
    if (res.success && res.token) {
      API.setToken(res.token);
      localStorage.setItem('qb_user', JSON.stringify(res.user));
      setUser(res.user);
    }
    return res;
  };

  const logout = () => {
    API.removeToken();
    localStorage.removeItem('qb_user');
    setUser(null);
  };

  const changeLanguage = (newLang) => {
    setLang(newLang);
    localStorage.setItem('qb_lang', newLang);
  };

  const t = (key) => {
    const langObj = translations[lang] || translations.en;
    return langObj[key] || translations.en[key] || key;
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, loginAsDemo, register, logout, lang, changeLanguage, t }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
