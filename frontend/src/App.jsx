import React, { useState, useEffect } from 'react';

const API_BASE = 'http://localhost:5000/api';
const CLIENT_ID = 'C001'; // Default to Amit Sharma

const App = () => {
  const [screen, setScreen] = useState('rebalance');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchData();
  }, [screen]);

  const fetchData = async () => {
    setLoading(true);
    try {
      let res;
      if (screen === 'rebalance') {
        res = await fetch(`${API_BASE}/rebalance/${CLIENT_ID}`);
      } else if (screen === 'holdings') {
        res = await fetch(`${API_BASE}/holdings/${CLIENT_ID}`);
      } else if (screen === 'history') {
        res = await fetch(`${API_BASE}/rebalance/history/${CLIENT_ID}`);
      } else if (screen === 'edit-plan') {
        res = await fetch(`${API_BASE}/model-funds`);
      }
      const json = await res.json();
      setData(json);
    } catch (err) {
      console.error(err);
    }
    setLoading(false);
  };

  const handleSave = async () => {
    try {
      const res = await fetch(`${API_BASE}/rebalance/save`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session: {
            client_id: CLIENT_ID,
            portfolio_value: data.totalValue,
            total_to_buy: data.totalToBuy,
            total_to_sell: data.totalToSell,
            net_cash_needed: data.netCashNeeded,
            status: 'PENDING'
          },
          items: data.items
        })
      });
      if (res.ok) alert('Recommendation saved successfully!');
    } catch (err) {
      alert('Failed to save');
    }
  };

  return (
    <div>
      <div className="nav">
        <div className={`nav-item ${screen === 'rebalance' ? 'active' : ''}`} onClick={() => setScreen('rebalance')}>Comparison</div>
        <div className={`nav-item ${screen === 'holdings' ? 'active' : ''}`} onClick={() => setScreen('holdings')}>My Holdings</div>
        <div className={`nav-item ${screen === 'history' ? 'active' : ''}`} onClick={() => setScreen('history')}>History</div>
        <div className={`nav-item ${screen === 'edit-plan' ? 'active' : ''}`} onClick={() => setScreen('edit-plan')}>Edit Plan</div>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '2rem' }}>Loading Wealth Builder 2025...</div>
      ) : (
        <main>
          {screen === 'rebalance' && <RebalanceScreen data={data} onSave={handleSave} />}
          {screen === 'holdings' && <HoldingsScreen data={data} />}
          {screen === 'history' && <HistoryScreen sessions={data} />}
          {screen === 'edit-plan' && <EditPlanScreen funds={data} onUpdate={fetchData} />}
        </main>
      )}
    </div>
  );
};

const RebalanceScreen = ({ data, onSave }) => (
  <div className="card">
    <h2>Investment Comparison — Wealth Builder 2025</h2>
    <table>
      <thead>
        <tr>
          <th>Fund</th>
          <th>Plan %</th>
          <th>Today %</th>
          <th>Drift</th>
          <th>Action</th>
          <th>Amount</th>
        </tr>
      </thead>
      <tbody>
        {data.items.map(item => (
          <tr key={item.fund_id}>
            <td>{item.fund_name}</td>
            <td>{item.target_pct ? `${item.target_pct}%` : '—'}</td>
            <td>{item.current_pct}%</td>
            <td>{item.drift ? `${item.drift > 0 ? '+' : ''}${item.drift}%` : '—'}</td>
            <td>
              <span className={`action-${item.action.toLowerCase()}`}>{item.action}</span>
            </td>
            <td>
              <span className={item.action === 'BUY' ? 'action-buy' : item.action === 'SELL' ? 'action-sell' : ''}>
                ₹{item.amount.toLocaleString()}
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>

    <div className="summary-grid">
      <div className="summary-item">
        <div className="summary-label">Total to BUY</div>
        <div className="summary-value" style={{ color: 'var(--success)' }}>₹{data.totalToBuy.toLocaleString()}</div>
      </div>
      <div className="summary-item">
        <div className="summary-label">Total to SELL</div>
        <div className="summary-value" style={{ color: 'var(--danger)' }}>₹{data.totalToSell.toLocaleString()}</div>
      </div>
      <div className="summary-item">
        <div className="summary-label">Fresh Money Needed</div>
        <div className="summary-value">₹{data.netCashNeeded.toLocaleString()}</div>
        <div className="summary-label" style={{ marginTop: '0.5rem', fontSize: '0.75rem' }}>(Total to BUY minus Total to SELL)</div>
      </div>
    </div>

    <button className="btn" style={{ marginTop: '2rem' }} onClick={onSave}>Save Recommendation</button>
  </div>
);

const HoldingsScreen = ({ data }) => {
  if (!data || !data.holdings) return <div>No holdings data found.</div>;
  return (
    <div className="card">
      <h2>Current Holdings — Amit Sharma</h2>
      <table>
        <thead>
          <tr>
            <th>Fund Name</th>
            <th>Current Value</th>
          </tr>
        </thead>
        <tbody>
          {data.holdings.map((h, i) => (
            <tr key={h.holding_id || i}>
              <td>{h.fund_name}</td>
              <td>₹{h.current_value.toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td style={{ fontWeight: 700 }}>Total Portfolio Value</td>
            <td style={{ fontWeight: 700 }}>₹{data.holdings.reduce((s, h) => s + (h.current_value || 0), 0).toLocaleString()}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
};

const HistoryScreen = ({ sessions }) => {
  if (!sessions || !Array.isArray(sessions)) return <div>No history found.</div>;
  return (
    <div className="card">
      <h2>Past Recommendations</h2>
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Portfolio Value</th>
            <th>Total Buy</th>
            <th>Total Sell</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {sessions.map((s, i) => (
            <tr key={s._id || i}>
              <td>{new Date(s.created_at).toLocaleDateString()}</td>
              <td>₹{(s.portfolio_value || 0).toLocaleString()}</td>
              <td>₹{(s.total_to_buy || 0).toLocaleString()}</td>
              <td>₹{(s.total_to_sell || 0).toLocaleString()}</td>
              <td>{s.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const EditPlanScreen = ({ funds, onUpdate }) => {
  const [localFunds, setLocalFunds] = useState(funds || []);
  
  if (!funds) return <div>Loading account plan...</div>;

  const total = localFunds.reduce((s, f) => s + (parseFloat(f.allocation_pct) || 0), 0);

  const handleUpdate = async () => {
    if (Math.round(total) !== 100) {
      alert('Total allocation must be exactly 100%');
      return;
    }
    await fetch(`${API_BASE}/model-funds`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ funds: localFunds })
    });
    alert('Plan updated!');
    onUpdate();
  };

  return (
    <div className="card">
      <h2>Edit Recommended Plan — Wealth Builder 2025</h2>
      {localFunds.map((f, i) => (
        <div key={f.fund_id || i} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem', alignItems: 'center' }}>
          <span>{f.fund_name}</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <input 
              type="number" 
              value={f.allocation_pct} 
              onChange={e => {
                const updated = [...localFunds];
                updated[i].allocation_pct = e.target.value;
                setLocalFunds(updated);
              }}
              style={{ background: 'rgba(0,0,0,0.2)', border: '1px solid var(--border)', color: 'white', padding: '0.5rem', borderRadius: '0.25rem', width: '80px' }}
            />
            <span>%</span>
          </div>
        </div>
      ))}
      <div style={{ borderTop: '1px solid var(--border)', paddingTop: '1rem', marginTop: '1rem', display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
        <span>Total Allocation</span>
        <span style={{ color: Math.round(total) === 100 ? 'var(--success)' : 'var(--danger)' }}>{total.toFixed(1)}%</span>
      </div>
      <button className="btn" style={{ marginTop: '1.5rem', width: '100%' }} onClick={handleUpdate}>Recalculate & Save</button>
    </div>
  );
};

export default App;
