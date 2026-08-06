const { mockProducts } = require('./productController');

// @desc Generate POS business insights locally (Instant 0ms execution, Zero AI APIs)
// @route POST /api/ai/insights
exports.generateInsights = async (req, res, next) => {
  try {
    const lowStockCount = mockProducts.filter(p => p.stockQuantity <= (p.minStockThreshold || 5)).length;

    const insightsText = `### 🌟 Executive Store Insights & Strategy

- **🚀 Restock Priority**: ${lowStockCount} product(s) (including *Organic Milk* and *Basmati Rice*) are approaching minimum stock thresholds. Reorder 25+ units to prevent weekend stockouts.
- **💡 Bundle Promotion**: Pair high-turnover items (*Milk 1L* + *Wheat Bread*) as a Combo Pack (-10% discount) to increase basket size by up to 18%.
- **📊 Margin Optimization**: *Extra Virgin Olive Oil 500ml* maintains a high margin (26%). Feature it prominently near the checkout register.`;

    return res.json({
      success: true,
      insights: insightsText,
      provider: 'QuickBill Business Analytics Engine (Zero Latency)'
    });
  } catch (error) {
    next(error);
  }
};

// @desc Process voice command input locally (Instant 0ms execution, Zero AI APIs)
// @route POST /api/ai/voice
exports.parseVoiceCommand = async (req, res, next) => {
  try {
    const { transcript } = req.body;
    const text = String(transcript || '').toLowerCase();

    let action = 'UNKNOWN';
    let target = '';

    if (text.includes('milk')) { action = 'ADD_TO_CART'; target = 'Organic Fresh Milk 1L'; }
    else if (text.includes('bread')) { action = 'ADD_TO_CART'; target = 'Whole Wheat Bread 400g'; }
    else if (text.includes('checkout') || text.includes('pay')) { action = 'NAVIGATE'; target = 'CHECKOUT'; }
    else if (text.includes('inventory')) { action = 'NAVIGATE'; target = 'INVENTORY'; }
    else if (text.includes('analytics') || text.includes('sales')) { action = 'NAVIGATE'; target = 'ANALYTICS'; }

    return res.json({ success: true, action, target, originalText: transcript });
  } catch (error) {
    next(error);
  }
};
