// Centralized Fetch API Client for QuickBill POS Backend
const API_BASE_URL = window.location.origin.includes('localhost')
  ? 'http://localhost:5000/api'
  : '/api';

const API = {
  getToken: () => localStorage.getItem('qb_jwt_token'),

  setToken: (token) => localStorage.getItem('qb_jwt_token', token) ? localStorage.setItem('qb_jwt_token', token) : localStorage.setItem('qb_jwt_token', token),

  removeToken: () => localStorage.removeItem('qb_jwt_token'),

  headers: () => {
    const headers = { 'Content-Type': 'application/json' };
    const token = API.getToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return headers;
  },

  async request(endpoint, method = 'GET', data = null) {
    const config = {
      method,
      headers: API.headers()
    };
    if (data) config.body = JSON.stringify(data);

    try {
      const res = await fetch(`${API_BASE_URL}${endpoint}`, config);
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || 'API Server Error');
      }
      return json;
    } catch (err) {
      console.warn(`[API Call ${method} ${endpoint} Warning]:`, err.message);
      throw err;
    }
  },

  // Auth endpoints
  login: (email, password) => API.request('/auth/login', 'POST', { email, password }),
  register: (userData) => API.request('/auth/register', 'POST', userData),
  getMe: () => API.request('/auth/me'),

  // Product endpoints
  getProducts: (search = '', category = 'All') => 
    API.request(`/products?search=${encodeURIComponent(search)}&category=${encodeURIComponent(category)}`),
  getProductByBarcode: (barcode) => API.request(`/products/barcode/${barcode}`),
  lookupPublicBarcode: (barcode) => API.request(`/products/public-barcode/${barcode}`),
  createProduct: (productData) => API.request('/products', 'POST', productData),
  updateProduct: (id, productData) => API.request(`/products/${id}`, 'PUT', productData),
  deleteProduct: (id) => API.request(`/products/${id}`, 'DELETE'),
  getLowStock: () => API.request('/products/low-stock'),

  // Sales endpoints
  createSale: (saleData) => API.request('/sales', 'POST', saleData),
  getSales: () => API.request('/sales'),
  getSaleById: (id) => API.request(`/sales/${id}`),
  getDashboardStats: () => API.request('/sales/dashboard-stats'),

  // AI & Voice endpoints
  getAiInsights: () => API.request('/ai/insights', 'POST'),
  sendVoiceCommand: (transcript) => API.request('/ai/voice', 'POST', { transcript })
};
