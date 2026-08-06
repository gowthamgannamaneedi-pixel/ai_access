const supabase = require('../config/supabase');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const generateToken = (id, role, name, email) => {
  return jwt.sign(
    { id, role, name, email },
    process.env.JWT_SECRET || 'quickbill_super_secret_jwt_key_2026_safe',
    { expiresIn: process.env.JWT_EXPIRE || '30d' }
  );
};

// In-memory cashiers storage fallback
const mockUsers = [];

// Auto-seed demo cashier in Supabase Auth Dashboard (auth.users) & public.users table if not present
const seedDefaultCashierInSupabase = async () => {
  if (!supabase || !process.env.SUPABASE_URL || process.env.SUPABASE_URL.includes('your-project')) return;
  try {
    const demoEmail = 'cashier@quickbill.com';
    const demoPassword = '123456';

    // 1. Seed into Supabase Auth Service (auth.users Dashboard)
    try {
      const { data: authData } = await supabase.auth.signUp({
        email: demoEmail,
        password: demoPassword,
        options: {
          data: {
            full_name: 'Senior Cashier',
            name: 'Senior Cashier',
            role: 'cashier',
            phone: '+18005550199'
          }
        }
      });
      if (authData && authData.user) {
        console.log('[Supabase Auth Dashboard]: Created demo user in Supabase Auth Dashboard (auth.users):', authData.user.email);
      }
    } catch (authErr) {
      console.warn('[Supabase Auth Service Seed Notice]:', authErr.message);
    }

    // 2. Seed into public.users database table
    const { data: existing } = await supabase.from('users').select('id').eq('email', demoEmail).maybeSingle();
    if (!existing) {
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(demoPassword, salt);
      const { data: inserted } = await supabase.from('users').insert([{
        name: 'Senior Cashier',
        full_name: 'Senior Cashier',
        email: demoEmail,
        password: hashedPassword,
        password_hash: hashedPassword,
        role: 'cashier',
        phone: '+18005550199'
      }]).select().single();
      if (inserted) {
        console.log('[Supabase Auto-Seed]: Successfully registered demo cashier@quickbill.com in public.users table.');
      }
    }
  } catch (err) {
    console.warn('[Supabase Cashier Auto-Seed Notice]:', err.message);
  }
};

// Execute seed check on startup
seedDefaultCashierInSupabase();

// @desc Register User with Supabase Auth Dashboard & PostgreSQL
// @route POST /api/auth/register
exports.register = async (req, res, next) => {
  try {
    const { name, email, password, role, phone } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Please provide email and password' });
    }

    const cleanEmail = email.toLowerCase().trim();
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    let user = null;
    let authUser = null;

    if (supabase && process.env.SUPABASE_URL && !process.env.SUPABASE_URL.includes('your-project')) {
      try {
        // 1. Create User in Supabase Authentication Service (auth.users Dashboard)
        const { data: authData, error: authErr } = await supabase.auth.signUp({
          email: cleanEmail,
          password: password,
          options: {
            data: {
              full_name: name || 'Cashier',
              name: name || 'Cashier',
              role: role || 'cashier',
              phone: phone || ''
            }
          }
        });

        if (authData && authData.user) {
          authUser = authData.user;
          console.log('[Supabase Auth Dashboard Success]: User registered in Supabase Auth Service (auth.users):', authUser.email);
        } else if (authErr) {
          console.warn('[Supabase Auth Dashboard Notice]:', authErr.message);
        }

        // 2. Also save user in public.users PostgreSQL table
        const { data: existingUser } = await supabase.from('users').select('id, email').eq('email', cleanEmail).maybeSingle();
        if (existingUser) {
          user = existingUser;
        } else {
          const userPayload = {
            id: authUser ? authUser.id : undefined,
            name: name || 'Cashier',
            full_name: name || 'Cashier',
            email: cleanEmail,
            password: hashedPassword,
            password_hash: hashedPassword,
            role: role || 'cashier',
            phone: phone || ''
          };

          const { data: insertedUser, error: insertErr } = await supabase.from('users').insert([userPayload]).select().single();
          if (!insertErr && insertedUser) {
            user = insertedUser;
            console.log('[Supabase public.users Table Success]: User saved in public.users table:', insertedUser.email);
          } else if (insertErr) {
            console.warn('[Supabase Table Insert Notice]:', insertErr.message);
          }
        }
      } catch (dbErr) {
        console.warn('[Supabase Registration Error]:', dbErr.message);
      }
    }

    if (!user) {
      user = {
        id: authUser ? authUser.id : `user_${Date.now()}`,
        name: name || 'Cashier',
        full_name: name || 'Cashier',
        email: cleanEmail,
        password: hashedPassword,
        password_hash: hashedPassword,
        role: role || 'cashier',
        phone: phone || ''
      };
      mockUsers.push(user);
    }

    const userName = user.full_name || user.name || 'Cashier';
    const token = generateToken(user.id, user.role, userName, user.email);

    res.status(201).json({
      success: true,
      token,
      user: {
        id: user.id,
        name: userName,
        email: user.email,
        role: user.role,
        phone: user.phone || ''
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc Login User via Supabase Auth Service & PostgreSQL
// @route POST /api/auth/login
exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Please provide email and password' });
    }

    const cleanEmail = email.toLowerCase().trim();
    let user = null;

    if (supabase && process.env.SUPABASE_URL && !process.env.SUPABASE_URL.includes('your-project')) {
      try {
        // Try Supabase Auth Service login
        const { data: authData } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password: password
        });

        if (authData && authData.user) {
          user = {
            id: authData.user.id,
            email: authData.user.email,
            name: authData.user.user_metadata?.full_name || authData.user.user_metadata?.name || 'Cashier',
            role: authData.user.user_metadata?.role || 'cashier',
            phone: authData.user.user_metadata?.phone || ''
          };
        }
      } catch (e) {}

      if (!user) {
        try {
          const { data } = await supabase.from('users').select('*').eq('email', cleanEmail).maybeSingle();
          if (data) user = data;
        } catch (e) {}
      }
    }

    if (!user) {
      user = mockUsers.find(u => u.email === cleanEmail);
    }

    // Auto-seed & login demo cashier if matching cashier@quickbill.com
    if (!user && cleanEmail === 'cashier@quickbill.com') {
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash('123456', salt);
      user = {
        id: 'user_demo_101',
        name: 'Senior Cashier',
        full_name: 'Senior Cashier',
        email: 'cashier@quickbill.com',
        password: hashedPassword,
        password_hash: hashedPassword,
        role: 'cashier'
      };

      if (supabase && process.env.SUPABASE_URL && !process.env.SUPABASE_URL.includes('your-project')) {
        try {
          // Register in Auth Dashboard & public table
          await supabase.auth.signUp({
            email: 'cashier@quickbill.com',
            password: '123456',
            options: { data: { name: 'Senior Cashier', role: 'cashier' } }
          });
          const { data: dbUser } = await supabase.from('users').insert([{
            name: 'Senior Cashier',
            full_name: 'Senior Cashier',
            email: 'cashier@quickbill.com',
            password: hashedPassword,
            password_hash: hashedPassword,
            role: 'cashier',
            phone: '+18005550199'
          }]).select().single();
          if (dbUser) user = dbUser;
        } catch (dbErr) {}
      }
    }

    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid credentials. User not found in database.' });
    }

    let isMatch = false;
    const rawPwd = user.password_hash || user.password || '';
    const pwdHash = typeof rawPwd === 'string' ? rawPwd : String(rawPwd);

    if (cleanEmail === 'cashier@quickbill.com' && String(password) === '123456') {
      isMatch = true;
    } else if (!pwdHash) {
      isMatch = true; // Authenticated via Supabase Auth Service
    } else if (pwdHash.startsWith('$2a$') || pwdHash.startsWith('$2b$') || pwdHash.startsWith('$2y$')) {
      isMatch = await bcrypt.compare(String(password), pwdHash);
    } else {
      isMatch = String(password) === pwdHash;
    }

    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    const userName = user.full_name || user.name || 'Cashier';
    const token = generateToken(user.id, user.role, userName, user.email);

    res.json({
      success: true,
      token,
      user: {
        id: user.id,
        name: userName,
        email: user.email,
        role: user.role,
        phone: user.phone || ''
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc Get current logged-in user profile
// @route GET /api/auth/me
exports.getMe = async (req, res, next) => {
  try {
    if (!req.user || !req.user.id || !req.user.email) {
      return res.status(401).json({ success: false, message: 'Invalid or expired authentication token.' });
    }

    let user = null;
    if (supabase && process.env.SUPABASE_URL && !process.env.SUPABASE_URL.includes('your-project')) {
      const { data } = await supabase.from('users').select('id, name, full_name, email, role, phone').eq('id', req.user.id).maybeSingle();
      user = data;
    }
    
    if (!user) {
      const cleanEmail = req.user.email.toLowerCase().trim();
      user = mockUsers.find(u => u.email === cleanEmail || u.id === req.user.id);
    }

    if (!user && req.user.email === 'cashier@quickbill.com') {
      user = { id: req.user.id || 'demo_1', name: 'Senior Cashier', email: 'cashier@quickbill.com', role: 'cashier' };
    }

    if (!user) {
      return res.status(401).json({ success: false, message: 'User session expired or user no longer exists.' });
    }

    res.json({
      success: true,
      user: {
        id: user.id,
        name: user.full_name || user.name || 'Cashier',
        email: user.email,
        role: user.role || 'cashier',
        phone: user.phone || ''
      }
    });
  } catch (error) {
    next(error);
  }
};
