import React from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { POSProvider, usePOS } from './context/POSContext';
import { Navbar } from './components/Navbar';
import { AuthModal } from './components/AuthModal';
import { BillingPage } from './pages/BillingPage';
import { InventoryPage } from './pages/InventoryPage';
import { DashboardPage } from './pages/DashboardPage';
import { AiAssistant } from './components/AiAssistant';
import './index.css';

const MainContent = () => {
  const { user, loading } = useAuth();
  const { activeTab } = usePOS();

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#F8FAFC', color: '#64748B' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>⚡</div>
          <div style={{ fontWeight: '600' }}>Initializing QuickBill POS...</div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthModal />;
  }

  return (
    <div>
      <Navbar />
      <main className="container">
        {activeTab === 'pos' && <BillingPage />}
        {activeTab === 'inventory' && <InventoryPage />}
        {activeTab === 'analytics' && <DashboardPage />}
        {activeTab === 'ai' && <AiAssistant />}
      </main>
    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <POSProvider>
        <MainContent />
      </POSProvider>
    </AuthProvider>
  );
}
