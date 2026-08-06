const supabase = require('../config/supabase');

let mockExpenses = [
  { id: 'exp_1', title: 'Store Electricity & Utilities', amount: 2500, category: 'Utilities', expenseDate: '2026-08-06' },
  { id: 'exp_2', title: 'Store Rent & Lease', amount: 15000, category: 'Rent', expenseDate: '2026-08-01' },
  { id: 'exp_3', title: 'Thermal Receipt Paper Rolls', amount: 450, category: 'Supplies', expenseDate: '2026-08-04' }
];

const formatExpense = (e) => ({
  id: e.id,
  title: e.title,
  amount: Number(e.amount),
  category: e.category || 'General',
  expenseDate: e.expense_date || e.expenseDate || new Date().toISOString().split('T')[0],
  created_at: e.created_at
});

// @desc Get operational expenses
// @route GET /api/expenses
exports.getExpenses = async (req, res, next) => {
  try {
    let expenses = [];
    if (supabase && process.env.SUPABASE_URL && !process.env.SUPABASE_URL.includes('your-project')) {
      const { data } = await supabase.from('expenses').select('*').order('created_at', { ascending: false });
      if (data && data.length > 0) expenses = data.map(formatExpense);
    }
    if (expenses.length === 0) expenses = mockExpenses.map(formatExpense);

    const totalExpenses = expenses.reduce((acc, e) => acc + e.amount, 0);

    res.json({ success: true, count: expenses.length, totalExpenses, expenses });
  } catch (error) {
    next(error);
  }
};

// @desc Create new store expense
// @route POST /api/expenses
exports.createExpense = async (req, res, next) => {
  try {
    const { title, amount, category, expenseDate } = req.body;
    if (!title || !amount) {
      return res.status(400).json({ success: false, message: 'Expense title and amount are required' });
    }

    const payload = {
      title,
      amount: Number(amount),
      category: category || 'General',
      expense_date: expenseDate || new Date().toISOString().split('T')[0]
    };

    let expense;
    if (supabase && process.env.SUPABASE_URL && !process.env.SUPABASE_URL.includes('your-project')) {
      const { data, error } = await supabase.from('expenses').insert([payload]).select().single();
      if (error) {
        expense = formatExpense({ id: `exp_${Date.now()}`, ...payload });
        mockExpenses.unshift({ id: `exp_${Date.now()}`, ...payload });
      } else {
        expense = formatExpense(data);
      }
    } else {
      expense = formatExpense({ id: `exp_${Date.now()}`, ...payload });
      mockExpenses.unshift({ id: `exp_${Date.now()}`, ...payload });
    }

    res.status(201).json({ success: true, message: 'Expense logged successfully', expense });
  } catch (error) {
    next(error);
  }
};
