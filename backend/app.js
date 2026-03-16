const express = require('express');
const { MongoClient, ObjectId } = require('mongodb');
const cors = require('cors');

const app = express();
const port = 5000;
const mongoUrl = 'mongodb://localhost:27017';
const dbName = 'valuefy_db';

app.use(cors());
app.use(express.json());

let db;

async function connectDb() {
    const client = new MongoClient(mongoUrl);
    await client.connect();
    db = client.db(dbName);
    console.log('Connected to MongoDB');
}

// Screen 2: Current Holdings
app.get('/api/holdings/:clientId', async (req, res) => {
    try {
        const holdings = await db.collection('client_holdings').find({ client_id: req.params.clientId }).toArray();
        const client = await db.collection('clients').findOne({ client_id: req.params.clientId });
        res.json({ client, holdings });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Screen 4: Model Funds
app.get('/api/model-funds', async (req, res) => {
    try {
        const funds = await db.collection('model_funds').find().toArray();
        res.json(funds);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.put('/api/model-funds', async (req, res) => {
    try {
        const { funds } = req.body;
        for (const fund of funds) {
            await db.collection('model_funds').updateOne(
                { fund_id: fund.fund_id },
                { $set: { allocation_pct: fund.allocation_pct } }
            );
        }
        res.json({ message: 'Model funds updated' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Screen 1: Rebalancing Logic
app.get('/api/rebalance/:clientId', async (req, res) => {
    try {
        const clientId = req.params.clientId;
        const holdings = await db.collection('client_holdings').find({ client_id: clientId }).toArray();
        const modelFunds = await db.collection('model_funds').find().toArray();
        
        const totalValue = holdings.reduce((sum, h) => sum + h.current_value, 0);
        
        const rebalanceItems = [];
        let totalToBuy = 0;
        let totalToSell = 0;

        // Process Model Funds
        for (const model of modelFunds) {
            const holding = holdings.find(h => h.fund_id === model.fund_id);
            const currentValue = holding ? holding.current_value : 0;
            const currentPct = (currentValue / totalValue) * 100;
            const targetPct = model.allocation_pct;
            const targetValue = (targetPct / 100) * totalValue;
            const diff = targetValue - currentValue;
            
            rebalanceItems.push({
                fund_id: model.fund_id,
                fund_name: model.fund_name,
                current_value: currentValue,
                current_pct: currentPct.toFixed(1),
                target_pct: targetPct,
                drift: (targetPct - currentPct).toFixed(1),
                action: diff > 0 ? 'BUY' : 'SELL',
                amount: Math.abs(Math.round(diff)),
                is_model_fund: 1
            });

            if (diff > 0) totalToBuy += diff;
            else totalToSell += Math.abs(diff);
        }

        // Process holdings NOT in plan
        const unplanned = holdings.filter(h => !modelFunds.some(m => m.fund_id === h.fund_id));
        for (const h of unplanned) {
            rebalanceItems.push({
                fund_id: h.fund_id,
                fund_name: h.fund_name,
                current_value: h.current_value,
                current_pct: ((h.current_value / totalValue) * 100).toFixed(1),
                target_pct: null,
                drift: null,
                action: 'REVIEW',
                amount: h.current_value,
                is_model_fund: 0
            });
            // According to logic, Axis Bluechip is REVIEW and its value isn't added to Sell total directly in the footnote sum
        }

        res.json({
            clientId,
            totalValue,
            items: rebalanceItems,
            totalToBuy: Math.round(totalToBuy),
            totalToSell: Math.round(totalToSell),
            netCashNeeded: Math.round(totalToBuy - totalToSell)
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Save Session
app.post('/api/rebalance/save', async (req, res) => {
    try {
        const { session, items } = req.body;
        const result = await db.collection('rebalance_sessions').insertOne({
            ...session,
            created_at: new Date()
        });
        const sessionId = result.insertedId;
        const itemsWithSession = items.map(item => ({ ...item, session_id: sessionId }));
        await db.collection('rebalance_items').insertMany(itemsWithSession);
        res.json({ message: 'Session saved', sessionId });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// History
app.get('/api/rebalance/history/:clientId', async (req, res) => {
    try {
        const sessions = await db.collection('rebalance_sessions').find({ client_id: req.params.clientId }).sort({ created_at: -1 }).toArray();
        res.json(sessions);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

connectDb().then(() => {
    app.listen(port, () => console.log(`Backend running on port ${port}`));
});
