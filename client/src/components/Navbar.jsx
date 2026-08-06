import React from 'react';
import { useAuth } from '../context/AuthContext';
import { usePOS } from '../context/POSContext';
import { ShoppingCart, Package, BarChart3, Bot, LogOut, Globe, Sparkles } from 'lucide-react';

export const Navbar = () => {
  const { user, logout, lang, changeLanguage, t } = useAuth();
  const { activeTab, setActiveTab } = usePOS();

  return (
    <header className="navbar">
      <div className="brand">
        <div className="brand-icon">
          <Sparkles size={20} />
        </div>
        <span>QuickBill POS</span>
      </div>

      <nav className="nav-links">
        <button
          className={`nav-btn ${activeTab === 'pos' ? 'active' : ''}`}
          onClick={() => setActiveTab('pos')}
        >
          <ShoppingCart size={16} />
          <span>{t('pos_terminal')}</span>
        </button>

        <button
          className={`nav-btn ${activeTab === 'inventory' ? 'active' : ''}`}
          onClick={() => setActiveTab('inventory')}
        >
          <Package size={16} />
          <span>{t('inventory')}</span>
        </button>

        <button
          className={`nav-btn ${activeTab === 'analytics' ? 'active' : ''}`}
          onClick={() => setActiveTab('analytics')}
        >
          <BarChart3 size={16} />
          <span>{t('analytics')}</span>
        </button>

        <button
          className={`nav-btn ${activeTab === 'ai' ? 'active' : ''}`}
          onClick={() => setActiveTab('ai')}
        >
          <Bot size={16} />
          <span>{t('ai_assistant')}</span>
        </button>
      </nav>

      <div className="user-profile">
        {/* Language Selector */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: '#F1F5F9', padding: '0.35rem 0.65rem', borderRadius: '8px', border: '1px solid #E2E8F0' }}>
          <Globe size={14} style={{ color: '#64748B' }} />
          <select
            value={lang}
            onChange={(e) => changeLanguage(e.target.value)}
            style={{ border: 'none', background: 'transparent', outline: 'none', fontSize: '0.82rem', fontWeight: '600', color: '#0F172A', cursor: 'pointer' }}
          >
            <option value="en">English (US)</option>
            <option value="es">Español</option>
            <option value="hi">हिंदी (Hindi)</option>
          </select>
        </div>

        {/* User Info */}
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontWeight: '700', fontSize: '0.88rem', color: '#0F172A' }}>
            {user?.name || user?.full_name || 'Senior Cashier'}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#64748B', textTransform: 'capitalize' }}>
            {user?.role || 'cashier'} • Online
          </div>
        </div>

        {/* Logout Button */}
        <button
          onClick={logout}
          title="Sign Out"
          style={{
            background: '#FEF2F2',
            color: '#DC2626',
            border: '1px solid rgba(220, 38, 38, 0.2)',
            padding: '0.5rem 0.75rem',
            borderRadius: '8px',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
            fontSize: '0.82rem',
            fontWeight: '600'
          }}
        >
          <LogOut size={14} />
          <span>{t('logout')}</span>
        </button>
      </div>
    </header>
  );
};
