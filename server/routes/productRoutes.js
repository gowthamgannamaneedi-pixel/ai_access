const express = require('express');
const router = express.Router();
const {
  getProducts,
  getProductByBarcode,
  lookupPublicBarcode,
  createProduct,
  updateProduct,
  deleteProduct,
  getLowStock,
  getExpiryAlerts,
  getDeadStockAnalysis
} = require('../controllers/productController');

router.get('/', getProducts);
router.get('/low-stock', getLowStock);
router.get('/expiry-alerts', getExpiryAlerts);
router.get('/dead-stock', getDeadStockAnalysis);
router.get('/barcode/:barcode', getProductByBarcode);
router.get('/public-barcode/:barcode', lookupPublicBarcode);
router.post('/', createProduct);
router.put('/:id', updateProduct);
router.delete('/:id', deleteProduct);

module.exports = router;
