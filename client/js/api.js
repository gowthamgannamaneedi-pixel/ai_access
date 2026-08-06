// Centralized Fetch API Client for QuickBill POS Backend
const getApiBaseUrl = () => {
  if (typeof window === 'undefined') return '/api';
  if (window.VITE_API_URL || (import.meta && import.meta.env && import.meta.env.VITE_API_URL)) {
    const envUrl = (window.VITE_API_URL || import.meta.env.VITE_API_URL).replace(/\/$/, '');
    return envUrl.endsWith('/api') ? envUrl : `${envUrl}/api`;
  }
  const { hostname, port, protocol } = window.location;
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
        // If primary fetch fails and we are on localhost, retry target port 5000
        if (typeof window !== 'undefined' && !url.startsWith('http://localhost:5000') && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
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
        
        // If on local dev relative path, attempt fallback to port 5000
        if (typeof window !== 'undefined' && !url.startsWith('http://localhost:5000') && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
          try {
            const fallbackUrl = `http://localhost:5000/api${endpoint}`;
            const fallbackRes = await fetch(fallbackUrl, config);
            const fallbackText = await fallbackRes.text();
            const fallbackJson = JSON.parse(fallbackText);
            if (!fallbackRes.ok) {
              throw new Error(fallbackJson.message || `API Error (${fallbackRes.status})`);
            }
            return fallbackJson;
          } catch (retryErr) {
            // Proceed to error formatting below
          }
        }

        if (!res.ok) {
          throw new Error(`Server error ${res.status}. Please check backend server on http://localhost:5000`);
        }
        throw new Error('Server returned non-JSON response. Ensure Express server is running on http://localhost:5000');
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

  // Product endpoints
  getProducts: (search = '', category = 'All') => 
    API.request(`/products?search=${encodeURIComponent(search)}&category=${encodeURIComponent(category)}`),
  getProductByBarcode: (barcode) => API.request(`/products/barcode/${barcode}`),
  lookupPublicBarcode: (barcode) => API.request(`/products/public-barcode/${barcode}`),
  createProduct: (productData) => API.request('/products', 'POST', productData),
  updateProduct: (id, productData) => API.request(`/products/${id}`, 'PUT', productData),
  deleteProduct: (id) => API.request(`/products/${id}`, 'DELETE'),

  // Sales endpoints
  createSale: (saleData) => API.request('/sales', 'POST', saleData),
  getSales: () => API.request('/sales'),
  getDashboardStats: () => API.request('/sales/dashboard-stats'),

  // AI & Voice endpoints
  sendVoiceCommand: (transcript) => API.request('/ai/voice', 'POST', { transcript }),
  getAiInsights: () => API.request('/ai/insights', 'POST')
};

window.API = API;
