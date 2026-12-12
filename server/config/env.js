const crypto = require('crypto');

// Public connection settings: the publishable key is made to be visible. Never put a secret here.
process.env.SUPABASE_URL = process.env.SUPABASE_URL || 'https://dhsqzvnstxgojhvcqrtz.supabase.co';
process.env.SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'sb_publishable_k4vYV6CgtleF70nYuzfmKw_IvAed86O';

// This value was once published with the code, so anyone could sign a login token with it.
const PUBLISHED_SECRET = 'quickbill_super_secret_jwt_key_2026_safe';

let jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || jwtSecret === PUBLISHED_SECRET) {
  jwtSecret = crypto.randomBytes(48).toString('hex');
  console.warn('[Auth] Set a private JWT_SECRET. Until then everyone is signed out when the server restarts.');
}

module.exports = { jwtSecret };
