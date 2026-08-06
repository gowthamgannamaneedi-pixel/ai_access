const express = require('express');
const router = express.Router();
const {
  createSale,
  getSales,
  getSaleById,
  getDashboardStats
} = require('../controllers/saleController');

router.post('/', createSale);
router.get('/', getSales);
router.get('/dashboard-stats', getDashboardStats);
router.get('/:identifier', getSaleById);

module.exports = router;
