const express = require('express');
const router = express.Router();
const {
  createSale,
  getSales,
  getSaleById,
  getDashboardStats,
  getTopSellingProducts,
  getPnLReport,
  getSalesTrends
} = require('../controllers/saleController');

router.post('/', createSale);
router.get('/', getSales);
router.get('/dashboard-stats', getDashboardStats);
router.get('/top-selling', getTopSellingProducts);
router.get('/pnl-report', getPnLReport);
router.get('/trends', getSalesTrends);
router.get('/:identifier', getSaleById);

module.exports = router;
