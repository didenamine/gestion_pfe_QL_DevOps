import mongoose from 'mongoose';
import { MONGO_URI, DB_NAME } from '../config/index.js';

const RETRY_DELAY_MS = Number(process.env.DB_RETRY_DELAY_MS) || 2000;
const SERVER_SELECTION_TIMEOUT_MS = Number(process.env.DB_SERVER_SELECTION_TIMEOUT_MS) || 5000;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const isDbConnected = () => mongoose.connection.readyState === 1;

mongoose.connection.on('disconnected', () => console.warn('[DB] connexion perdue'));
mongoose.connection.on('reconnected', () => console.log('[DB] connexion rétablie'));

// Réessaie jusqu'à réussite : une base indisponible au démarrage ne laisse
// plus l'API définitivement sans base de données (mesure F-08).
export const connectDB = async () => {
    let attempt = 0;
    for (;;) {
        attempt += 1;
        try {
            const conn = await mongoose.connect(MONGO_URI, {
                serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS,
                dbName: DB_NAME,
            });
            console.log(`Connected to DB: ${conn.connection.host} (tentative ${attempt})`);
            return conn;
        } catch (err) {
            console.error(`DB connection error (tentative ${attempt}) : ${err.message}`);
            await wait(RETRY_DELAY_MS);
        }
    }
};
