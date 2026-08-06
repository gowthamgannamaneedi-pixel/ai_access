const express = require('express');
const path = require('path');
const cors = require('cors');
const morgan = require('morgan');
const helmet = require('helmet');

// Load environment variables
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
require('dotenv').config({ path: path.join(__dirname, '.env') });

const supabase = require('./config/supabase.js');
const errorHandler = require('./middleware/errorHandler.js');

// Import routes
const authRoutes = require('./routes/authRoutes.js');
const productRoutes = require('./routes/productRoutes.js');
const saleRoutes = require('./routes/saleRoutes.js');
const aiRoutes = require('./routes/aiRoutes.js');

const app = express();

// Security & Middleware
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: '*' }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Dual Route Registrations (Supports Vercel serverless /api and direct endpoints)
const expenseRoutes = require('./routes/expenseRoutes');

app.use('/api/auth', authRoutes);
app.use('/auth', authRoutes);

app.use('/api/products', productRoutes);
app.use('/products', productRoutes);

app.use('/api/sales', saleRoutes);
app.use('/sales', saleRoutes);

app.use('/api/expenses', expenseRoutes);
app.use('/expenses', expenseRoutes);

app.use('/api/ai', aiRoutes);
app.use('/ai', aiRoutes);

// Health Check Endpoint
app.get(['/api/health', '/health'], (req, res) => {
  res.json({
    status: 'online',
    system: 'QuickBill POS Serverless API',
    time: new Date().toISOString()
  });
});

// Static Files Serving for Local Dev / Standalone
const publicPath = path.join(__dirname, '..', 'public');
const clientDistPath = path.join(__dirname, '..', 'client', 'dist');
const clientPath = path.join(__dirname, '..', 'client');

if (require('fs').existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));
}
app.use(express.static(clientPath));
app.use(express.static(publicPath));

// API 404 Handler - ALWAYS return JSON instead of HTML for API paths
app.use((req, res, next) => {
  const url = req.originalUrl || req.url;
  const isApiRoute = url.startsWith('/api') || 
                     url.startsWith('/auth') || 
                     url.startsWith('/products') || 
                     url.startsWith('/sales') || 
                     url.startsWith('/ai');
  if (isApiRoute) {
    return res.status(404).json({ success: false, message: `API Route ${url} not found` });
  }
  next();
});

// Single Page Application Fallback
app.get('*', (req, res) => {
  const distIndexPath = path.join(clientDistPath, 'index.html');
  if (require('fs').existsSync(distIndexPath)) {
    return res.sendFile(distIndexPath);
  }
  const clientIndexPath = path.join(clientPath, 'index.html');
  if (require('fs').existsSync(clientIndexPath)) {
    return res.sendFile(clientIndexPath);
  }
  res.sendFile(path.join(publicPath, 'index.html'));
});

// Global Error Handler
app.use(errorHandler);

// Standalone Server Listener for local dev
if (require.main === module) {
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => {
    console.log(`====================================================`);
    console.log(`  ⚡ QuickBill POS Server Running on Port ${PORT}`);
    console.log(`  🌐 Local: http://localhost:${PORT}`);
    console.log(`====================================================`);
  });
}

module.exports = app;
