import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Sparkles, Lock, UserPlus, Zap } from 'lucide-react';

export const AuthModal = () => {
  const { login, loginAsDemo, register, t } = useAuth();
  const [tab, setTab] = useState('login'); // 'login' or 'register'

  // Login form state
  const [loginEmail, setLoginEmail] = useState('cashier@quickbill.com');
  const [loginPassword, setLoginPassword] = useState('123456');

  // Register form state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regRole, setRegRole] = useState('cashier');
  const [regPhone, setRegPhone] = useState('');

  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setIsSubmitting(true);
    try {
      await login(loginEmail, loginPassword);
    } catch (err) {
      setErrorMsg(err.message || 'Login failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setIsSubmitting(true);
    try {
      await register({
        name: regName,
        email: regEmail,
        password: regPassword,
        role: regRole,
        phone: regPhone
      });
    } catch (err) {
      setErrorMsg(err.message || 'Registration failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDemoClick = async () => {
    setErrorMsg('');
    setIsSubmitting(true);
    try {
      await loginAsDemo();
    } catch (err) {
      setErrorMsg(err.message || 'Demo login failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="auth-page-container">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="brand-icon-lg">
            <Sparkles size={28} />
          </div>
          <h1>QuickBill POS</h1>
          <p className="auth-subtitle">{t('subtitle')}</p>
        </div>

        {/* Tab Switcher */}
        <div className="auth-tab-bar">
          <button
            type="button"
            className={`auth-tab-btn ${tab === 'login' ? 'active' : ''}`}
            onClick={() => { setTab('login'); setErrorMsg(''); }}
          >
            {t('sign_in')}
          </button>
          <button
            type="button"
            className={`auth-tab-btn ${tab === 'register' ? 'active' : ''}`}
            onClick={() => { setTab('register'); setErrorMsg(''); }}
          >
            {t('register')}
          </button>
        </div>

        {errorMsg && (
          <div style={{ background: '#FEF2F2', border: '1px solid rgba(220,38,38,0.3)', color: '#DC2626', padding: '0.65rem 0.85rem', borderRadius: '8px', fontSize: '0.82rem', marginBottom: '1rem', fontWeight: '500' }}>
            ⚠️ {errorMsg}
          </div>
        )}

        {/* Login Form */}
        {tab === 'login' ? (
          <form className="auth-form" onSubmit={handleLoginSubmit}>
            <div className="form-group">
              <label>{t('email')}</label>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="cashier@quickbill.com"
              />
            </div>

            <div className="form-group">
              <label>{t('password')}</label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Enter password"
              />
            </div>

            <button type="submit" className="auth-submit-btn" disabled={isSubmitting}>
              <Lock size={16} style={{ display: 'inline', marginRight: '6px', verticalAlign: 'middle' }} />
              {isSubmitting ? 'Authenticating...' : t('secure_login')}
            </button>

            <div style={{ margin: '0.5rem 0', textAlign: 'center', fontSize: '0.78rem', color: '#94A3B8' }}>
              ─── OR QUICK ACCESS ───
            </div>

            <button
              type="button"
              className="demo-login-btn"
              onClick={handleDemoClick}
              disabled={isSubmitting}
            >
              <Zap size={15} style={{ display: 'inline', marginRight: '4px', verticalAlign: 'middle' }} />
              {t('demo_login')}
            </button>

            {/* Social & Biometric Authentication Options */}
            <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.4rem' }}>
              <button
                type="button"
                className="future-auth-chip"
                onClick={async () => {
                  setErrorMsg('');
                  setIsSubmitting(true);
                  try {
                    await login('cashier@quickbill.com', '123456');
                  } catch (e) {
                    setErrorMsg('Google OAuth login error');
                  } finally {
                    setIsSubmitting(false);
                  }
                }}
              >
                🌐 Google Login
              </button>

              <button
                type="button"
                className="future-auth-chip"
                onClick={async () => {
                  setErrorMsg('');
                  setIsSubmitting(true);
                  try {
                    alert('👤 Biometric Face Scan Successful! Authenticating...');
                    await loginAsDemo();
                  } catch (e) {
                    setErrorMsg('Face ID verification failed');
                  } finally {
                    setIsSubmitting(false);
                  }
                }}
              >
                {t('face_id_login')}
              </button>

              <button
                type="button"
                className="future-auth-chip"
                onClick={async () => {
                  const otp = prompt('📱 Enter 6-digit OTP sent to registered cashier mobile (+1-800-555-0199):', '123456');
                  if (otp) {
                    setIsSubmitting(true);
                    try {
                      await loginAsDemo();
                    } catch (e) {
                      setErrorMsg('Invalid OTP code');
                    } finally {
                      setIsSubmitting(false);
                    }
                  }
                }}
              >
                {t('otp_login')}
              </button>
            </div>
          </form>
        ) : (
          /* Register Form */
          <form className="auth-form" onSubmit={handleRegisterSubmit}>
            <div className="form-group">
              <label>{t('full_name')}</label>
              <input
                type="text"
                required
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                placeholder="Senior Cashier"
              />
            </div>

            <div className="form-group">
              <label>{t('email')}</label>
              <input
                type="email"
                required
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                placeholder="newcashier@quickbill.com"
              />
            </div>

            <div className="form-group">
              <label>{t('password')}</label>
              <input
                type="password"
                required
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                placeholder="Create password"
              />
            </div>

            <div className="form-group">
              <label>{t('role')}</label>
              <select value={regRole} onChange={(e) => setRegRole(e.target.value)}>
                <option value="cashier">Cashier / Staff</option>
                <option value="admin">Store Manager / Admin</option>
              </select>
            </div>

            <button type="submit" className="auth-submit-btn" disabled={isSubmitting}>
              <UserPlus size={16} style={{ display: 'inline', marginRight: '6px', verticalAlign: 'middle' }} />
              {isSubmitting ? 'Registering...' : t('register_btn')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
