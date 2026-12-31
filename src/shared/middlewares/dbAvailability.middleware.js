import { isDbConnected } from '../db/db_config.js';
import { APP_VERSION } from '../config/index.js';

const UNAVAILABLE = {
  success: false,
  error: 'Service temporairement indisponible, veuillez réessayer.',
};

const DB_ERROR_NAMES = new Set([
  'MongooseServerSelectionError',
  'MongoServerSelectionError',
  'MongoNetworkError',
  'MongoNetworkTimeoutError',
  'MongoNotConnectedError',
]);

const sendUnavailable = (res) => {
  res.set('Retry-After', '5');
  return res.status(503).json(UNAVAILABLE);
};

// Refuse immédiatement (503) les requêtes de l'API tant que la base est
// indisponible, au lieu de les laisser bloquées jusqu'à 30 s (mesure F-06).
export const requireDb = (req, res, next) => {
  if (!isDbConnected()) {
    return sendUnavailable(res);
  }
  return next();
};

// Transforme une erreur d'accès à la base en 503, sans exposer de détail
// interne (adresses, ports) au client.
export const dbErrorMiddleware = (err, req, res, next) => {
  const message = err?.message ?? '';
  if (DB_ERROR_NAMES.has(err?.name) || message.includes('buffering timed out')) {
    return sendUnavailable(res);
  }
  return next(err);
};

// Point de santé : 200 si la base répond, 503 sinon.
export const healthHandler = (req, res) => {
  const up = isDbConnected();
  res.status(up ? 200 : 503).json({
    status: up ? 'ok' : 'degraded',
    db: up ? 'up' : 'down',
    uptime: Math.round(process.uptime()),
    version: APP_VERSION,
  });
};
