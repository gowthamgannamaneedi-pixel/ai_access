// Centralized Fetch API Client for QuickBill POS Backend
const getApiBaseUrl = () => {
  if (typeof window === 'undefined') return '/api';

  // 1. Explicit global window environment variable
  if (window.VITE_API_URL) {
    const envUrl = window.VITE_API_URL.trim().replace(/\/$/, '');
    return envUrl.endsWith('/api') ? envUrl : `${envUrl}/api`;
  }

  // 2. Production Domain detection (on Vercel or any non-localhost domain)
  const { hostname, port, protocol } = window.location;
  if (hostname !== 'localhost' && hostname !== '127.0.0.1' && protocol !== 'file:') {
    return 'https://ai-access-0y05.onrender.com/api';
  }

  // 3. Localhost static server fallback
  if (protocol === 'file:' || ((hostname === 'localhost' || hostname === '127.0.0.1') && port !== '5000' && port !== '')) {
    return 'http://localhost:5000/api';
  }

  return '/api';
};

const API_BASE_URL = getApiBaseUrl();

const API = {
  getToken: () => localStorage.getItem('qb_jwt_token'),

  setToken: (token) => localStorage.setItem('qb_jwt_token', token),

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

    let url = `${API_BASE_URL}${endpoint}`;

    try {
      let res;
      try {
        res = await fetch(url, config);
      } catch (fetchErr) {
        if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') && !url.startsWith('http://localhost:5000')) {
          url = `http://localhost:5000/api${endpoint}`;
          res = await fetch(url, config);
        } else {
          throw fetchErr;
        }
      }

      const text = await res.text();
      let json;
      try {
        json = JSON.parse(text);
      } catch (parseErr) {
        console.error(`[API Non-JSON Response ${res.status} from ${url}]:`, text.substring(0, 300));
        
        if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') && !url.startsWith('http://localhost:5000')) {
          try {
            const fallbackUrl = `http://localhost:5000/api${endpoint}`;
            const fallbackRes = await fetch(fallbackUrl, config);
            const fallbackText = await fallbackRes.text();
            const fallbackJson = JSON.parse(fallbackText);
            if (!fallbackRes.ok) {
              throw new Error(fallbackJson.message || `API Error (${fallbackRes.status})`);
            }
            return fallbackJson;
          } catch (retryErr) {}
        }

        if (!res.ok) {
          throw new Error(`API Error (${res.status}). Server returned an error response.`);
        }
        throw new Error('Server returned non-JSON response. Please verify backend service status.');
      }

      if (!res.ok) {
        throw new Error(json.message || `API Error (${res.status})`);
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

  // Product & Expiry endpoints
  getProducts: (search = '', category = 'All') => 
    API.request(`/products?search=${encodeURIComponent(search)}&category=${encodeURIComponent(category)}`),
  getProductByBarcode: (barcode) => API.request(`/products/barcode/${barcode}`),
  lookupPublicBarcode: (barcode) => API.request(`/products/public-barcode/${barcode}`),
  createProduct: (productData) => API.request('/products', 'POST', productData),
  updateProduct: (id, productData) => API.request(`/products/${id}`, 'PUT', productData),
  deleteProduct: (id) => API.request(`/products/${id}`, 'DELETE'),
  getExpiryAlerts: () => API.request('/products/expiry-alerts'),
  getDeadStock: () => API.request('/products/dead-stock'),

  // Sales & Analytics endpoints
  createSale: (saleData) => API.request('/sales', 'POST', saleData),
  getSales: () => API.request('/sales'),
  getDashboardStats: () => API.request('/sales/dashboard-stats'),
  getTopSelling: (period = 'all') => API.request(`/sales/top-selling?period=${period}`),
  getPnLReport: (period = 'monthly') => API.request(`/sales/pnl-report?period=${period}`),
  getSalesTrends: () => API.request('/sales/trends'),

  // Expense endpoints
  getExpenses: () => API.request('/expenses'),
  createExpense: (expenseData) => API.request('/expenses', 'POST', expenseData),

  // AI & Voice endpoints
  sendVoiceCommand: (transcript) => API.request('/ai/voice', 'POST', { transcript }),
  getAiInsights: () => API.request('/ai/insights', 'POST')
};

window.API = API;
