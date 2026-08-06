const express = require('express');
const router = express.Router();
const {
  getProducts,
  getProductByBarcode,
  lookupPublicBarcode,
  createProduct,
  updateProduct,
  deleteProduct,
  getLowStock
} = require('../controllers/productController');

router.get('/', getProducts);
router.get('/low-stock', getLowStock);
router.get('/barcode/:barcode', getProductByBarcode);
router.get('/public-barcode/:barcode', lookupPublicBarcode);
router.post('/', createProduct);
router.put('/:id', updateProduct);
router.delete('/:id', deleteProduct);

module.exports = router;
