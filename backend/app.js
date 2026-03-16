const express = require('express');
const { MongoClient } = require('mongodb');
const cors = require('cors');

const app = express();
const PORT = 5000;

const MONGO_URL = 'mongodb://localhost:27017';
const DB_NAME = 'valuefy_db';

app.use(cors());
app.use(express.json());

let db;

//    DATABASE CONNECTION

async function connectDb() {
    const client = new MongoClient(MONGO_URL);
    await client.connect();

    db = client.db(DB_NAME);
    console.log("✅ Connected to MongoDB");
}

//    SCREEN 2 — CURRENT HOLDINGS
//    Shows Amit's current investments

app.get('/api/holdings/:clientId', async (req, res) => {
    try {
        const clientId = req.params.clientId;

        const client = await db.collection('clients')
            .findOne({ client_id: clientId });

        const holdings = await db.collection('client_holdings')
            .find({ client_id: clientId })
            .toArray();

        res.json({
            client,
            holdings
        });

    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});


//    SCREEN 4 — GET MODEL PORTFOLIO
//    Shows advisor's recommended allocation

app.get('/api/model-funds', async (req, res) => {
    try {
        const funds = await db.collection('model_funds').find().toArray();
        res.json(funds);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});


//    SCREEN 4 — UPDATE MODEL PORTFOLIO
//    Allows editing of target percentages

app.put('/api/model-funds', async (req, res) => {
    try {

        const { funds } = req.body;

        for (const fund of funds) {
            await db.collection('model_funds').updateOne(
                { fund_id: fund.fund_id },
                { $set: { allocation_pct: fund.allocation_pct } }
            );
        }

        res.json({ message: "Model portfolio updated successfully" });

    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});


//    SCREEN 1 — PORTFOLIO REBALANCING
//    Calculates BUY / SELL recommendations

app.get('/api/rebalance/:clientId', async (req, res) => {

    try {

        const clientId = req.params.clientId;

        // 1️⃣ Fetch data
        const holdings = await db.collection('client_holdings')
            .find({ client_id: clientId })
            .toArray();

        const modelFunds = await db.collection('model_funds')
            .find()
            .toArray();

        // 2️⃣ Calculate total portfolio value
        const totalPortfolioValue = holdings.reduce(
            (sum, fund) => sum + fund.current_value,
            0
        );

        const rebalanceItems = [];

        let totalBuy = 0;
        let totalSell = 0;

        //    PROCESS FUNDS THAT ARE PART OF MODEL PORTFOLIO
        for (const modelFund of modelFunds) {

            const holding = holdings.find(
                h => h.fund_id === modelFund.fund_id
            );

            const currentValue = holding ? holding.current_value : 0;

            const currentPct = (currentValue / totalPortfolioValue) * 100;

            const targetPct = modelFund.allocation_pct;

            const targetValue = (targetPct / 100) * totalPortfolioValue;

            const difference = targetValue - currentValue;

            const action = difference > 0 ? "BUY" : "SELL";

            const amount = Math.abs(Math.round(difference));

            rebalanceItems.push({
                fund_id: modelFund.fund_id,
                fund_name: modelFund.fund_name,

                current_value: currentValue,
                current_pct: currentPct.toFixed(1),

                target_pct: targetPct,

                drift: (targetPct - currentPct).toFixed(1),

                action,
                amount,

                is_model_fund: true
            });

            if (difference > 0) {
                totalBuy += difference;
            } else {
                totalSell += Math.abs(difference);
            }
        }

        //    PROCESS FUNDS NOT IN ADVISOR PLAN
        //    (Example: Axis Bluechip)
        const fundsNotInPlan = holdings.filter(
            h => !modelFunds.some(m => m.fund_id === h.fund_id)
        );

        for (const fund of fundsNotInPlan) {

            rebalanceItems.push({

                fund_id: fund.fund_id,
                fund_name: fund.fund_name,

                current_value: fund.current_value,
                current_pct: ((fund.current_value / totalPortfolioValue) * 100).toFixed(1),

                target_pct: null,
                drift: null,

                action: "REVIEW",
                amount: fund.current_value,

                is_model_fund: false
            });
        }

        //    RESPONSE OBJECT
        res.json({

            clientId,

            totalPortfolioValue,

            items: rebalanceItems,

            totalToBuy: Math.round(totalBuy),

            totalToSell: Math.round(totalSell),

            netCashNeeded: Math.round(totalBuy - totalSell)
        });

    } catch (error) {

        res.status(500).json({ error: error.message });

    }
});


//    SAVE REBALANCE SESSION
app.post('/api/rebalance/save', async (req, res) => {

    try {

        const { session, items } = req.body;

        const result = await db.collection('rebalance_sessions')
            .insertOne({
                ...session,
                created_at: new Date()
            });

        const sessionId = result.insertedId;

        const itemsWithSessionId = items.map(item => ({
            ...item,
            session_id: sessionId
        }));

        await db.collection('rebalance_items')
            .insertMany(itemsWithSessionId);

        res.json({
            message: "Rebalance session saved",
            sessionId
        });

    } catch (error) {

        res.status(500).json({ error: error.message });

    }
});


//    SCREEN 3 — HISTORY OF REBALANCING
app.get('/api/rebalance/history/:clientId', async (req, res) => {

    try {

        const sessions = await db.collection('rebalance_sessions')
            .find({ client_id: req.params.clientId })
            .sort({ created_at: -1 })
            .toArray();

        res.json(sessions);

    } catch (error) {

        res.status(500).json({ error: error.message });

    }
});


//    START SERVER
connectDb().then(() => {

    app.listen(PORT, () => {
        console.log(`🚀 Server running on port ${PORT}`);
    });

});