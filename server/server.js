const express = require('express');
const path = require('path');
const cors = require('cors');
const morgan = require('morgan');
const helmet = require('helmet');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const supabase = require('./config/supabase.js');
const errorHandler = require('./middleware/errorHandler.js');

// Import routes
const authRoutes = require('./routes/authRoutes.js');
const productRoutes = require('./routes/productRoutes.js');
const saleRoutes = require('./routes/saleRoutes.js');
const aiRoutes = require('./routes/aiRoutes.js');

const app = express();

// Database Engine Log
console.log(`[Database] Supabase PostgreSQL Client Active.`);

// Core Security & Utilities Middleware
app.use(helmet({
  contentSecurityPolicy: false // Allow loading CDN scripts (Chart.js, Html5Qrcode, Google Fonts)
}));
app.use(cors({ origin: '*' }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan('dev'));

// Static Client Files
const clientPath = path.join(__dirname, '..', 'client');
app.use(express.static(clientPath));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/sales', saleRoutes);
app.use('/api/ai', aiRoutes);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'online',
    system: 'QuickBill POS Full-Stack Server',
    time: new Date().toISOString()
  });
});

// Single Page Application Fallback
app.get('*', (req, res) => {
  if (req.path.startsWith('/api')) {
    return res.status(404).json({ success: false, message: 'API Endpoint Not Found' });
  }
  res.sendFile(path.join(clientPath, 'index.html'));
});

// Global Error Handler
app.use(errorHandler);

const PORT = process.env.PORT || 5000;
const server = app.listen(PORT, () => {
  console.log(`====================================================`);
  console.log(`  ⚡ QuickBill POS Backend Server Running on Port ${PORT}`);
  console.log(`  🌐 Local Access: http://localhost:${PORT}`);
  console.log(`  🤖 AI Engine: Google Gemini API Active`);
  console.log(`====================================================`);
});

module.exports = app;
