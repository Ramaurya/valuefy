const sqlite3 = require('sqlite3').verbose();
const { MongoClient } = require('mongodb');
const path = require('path');

const sqliteDbPath = path.join(__dirname, '..', 'model_portfolio.db');
const mongoUrl = 'mongodb://localhost:27017';
const dbName = 'valuefy_db';

async function migrate() {
    const db = new sqlite3.Database(sqliteDbPath);
    const client = new MongoClient(mongoUrl);

    try {
        await client.connect();
        console.log('Connected to MongoDB');
        const mongoDb = client.db(dbName);

        const tables = ['clients', 'model_funds', 'client_holdings'];

        for (const table of tables) {
            const rows = await new Promise((resolve, reject) => {
                db.all(`SELECT * FROM ${table}`, [], (err, rows) => {
                    if (err) reject(err);
                    else resolve(rows);
                });
            });

            if (rows.length > 0) {
                await mongoDb.collection(table).deleteMany({}); // Clear existing
                await mongoDb.collection(table).insertMany(rows);
                console.log(`Migrated ${rows.length} rows from table ${table}`);
            } else {
                console.log(`Table ${table} is empty`);
            }
        }

        // Initialize empty collections
        await mongoDb.createCollection('rebalance_sessions').catch(() => {});
        await mongoDb.createCollection('rebalance_items').catch(() => {});
        console.log('Migration complete');

    } catch (err) {
        console.error('Migration failed:', err);
    } finally {
        db.close();
        await client.close();
    }
}

migrate();
