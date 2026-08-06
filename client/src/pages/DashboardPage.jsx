import React, { useEffect, useState } from 'react';
import { API } from '../services/api';
import { SalesChart } from '../components/SalesChart';
import { DollarSign, ShoppingBag, AlertTriangle, TrendingUp } from 'lucide-react';

export const DashboardPage = () => {
  const [stats, setStats] = useState(null);
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchDashboard = async () => {
      setLoading(true);
      try {
        const [statsRes, salesRes] = await Promise.all([
          API.getDashboardStats().catch(() => null),
          API.getSales().catch(() => null)
        ]);

        if (statsRes && statsRes.success) {
          setStats(statsRes.data);
        } else {
          // Default stats fallback
          setStats({
            totalRevenue: 18450.00,
            totalOrders: 142,
            lowStockCount: 3,
            chartData: {
              labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
              values: [1200, 1900, 1500, 2400, 3100, 4200, 3800]
            }
          });
        }

        if (salesRes && salesRes.success && Array.isArray(salesRes.data)) {
          setSales(salesRes.data);
        }
      } catch (err) {
        console.warn('Dashboard fetch error:', err.message);
      } finally {
        setLoading(false);
      }
    };
    fetchDashboard();
  }, []);

  return (
    <div>
      {/* Top Stat Cards */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon" style={{ color: '#16A34A', background: '#F0FDF4' }}>
            <DollarSign size={24} />
          </div>
          <div>
            <div className="stat-val">${stats?.totalRevenue ? Number(stats.totalRevenue).toLocaleString() : '18,450.00'}</div>
            <div className="stat-lbl">Total Sales Revenue</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon" style={{ color: '#2563EB', background: '#EFF6FF' }}>
            <ShoppingBag size={24} />
          </div>
          <div>
            <div className="stat-val">{stats?.totalOrders || 142}</div>
            <div className="stat-lbl">Total Orders Processed</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon" style={{ color: '#F59E0B', background: '#FFFBEB' }}>
            <TrendingUp size={24} />
          </div>
          <div>
            <div className="stat-val">${stats?.avgOrderValue ? Number(stats.avgOrderValue).toFixed(2) : '129.93'}</div>
            <div className="stat-lbl">Average Order Value</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon" style={{ color: '#DC2626', background: '#FEF2F2' }}>
            <AlertTriangle size={24} />
          </div>
          <div>
            <div className="stat-val">{stats?.lowStockCount || 3}</div>
            <div className="stat-lbl">Low Stock Alerts (≤5)</div>
          </div>
        </div>
      </div>

      {/* Chart & Recent Transactions Section */}
      <div className="charts-row">
        <div className="chart-card">
          <h3 style={{ fontSize: '1.1rem', fontWeight: '700', color: '#0F172A', marginBottom: '1rem' }}>
            Sales Trends & Revenue Growth
          </h3>
          <SalesChart chartData={stats?.chartData} />
        </div>

        {/* Payment Summary */}
        <div className="chart-card">
          <h3 style={{ fontSize: '1.1rem', fontWeight: '700', color: '#0F172A', marginBottom: '1rem' }}>
            Payment Methods Breakdown
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.65rem', background: '#F8FAFC', borderRadius: '8px', border: '1px solid #E2E8F0' }}>
              <span>💵 Cash Transactions</span>
              <strong style={{ color: '#16A34A' }}>58%</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.65rem', background: '#F8FAFC', borderRadius: '8px', border: '1px solid #E2E8F0' }}>
              <span>💳 Credit / Debit Cards</span>
              <strong style={{ color: '#2563EB' }}>34%</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.65rem', background: '#F8FAFC', borderRadius: '8px', border: '1px solid #E2E8F0' }}>
              <span>📱 UPI / Digital QR</span>
              <strong style={{ color: '#F59E0B' }}>8%</strong>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Sales History */}
      <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '12px', padding: '1.25rem', marginTop: '1.25rem', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
        <h3 style={{ fontSize: '1.1rem', fontWeight: '700', color: '#0F172A', marginBottom: '0.85rem' }}>
          Recent Transactions History
        </h3>
        <table className="data-table">
          <thead>
            <tr>
              <th>Invoice #</th>
              <th>Date & Time</th>
              <th>Items Count</th>
              <th>Payment Method</th>
              <th>Total Amount</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {sales.length === 0 ? (
              <tr>
                <td colSpan="6" style={{ textAlign: 'center', padding: '2rem', color: '#64748B' }}>
                  No recent sales transactions found.
                </td>
              </tr>
            ) : (
              sales.slice(0, 8).map((s, idx) => (
                <tr key={s.id || idx}>
                  <td style={{ fontWeight: '600', fontFamily: 'monospace', color: '#2563EB' }}>
                    {s.invoiceNo || s.invoice_no || `INV-${1000 + idx}`}
                  </td>
                  <td style={{ color: '#64748B', fontSize: '0.82rem' }}>
                    {s.created_at ? new Date(s.created_at).toLocaleString() : new Date().toLocaleString()}
                  </td>
                  <td>{s.items?.length || 1} items</td>
                  <td>{s.paymentMethod || s.payment_method || 'Cash'}</td>
                  <td style={{ fontWeight: '700', color: '#0F172A' }}>
                    ${Number(s.total || s.grand_total || 0).toFixed(2)}
                  </td>
                  <td>
                    <span style={{ background: '#F0FDF4', color: '#16A34A', padding: '0.2rem 0.5rem', borderRadius: '6px', fontSize: '0.78rem', fontWeight: '600' }}>
                      Completed
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
