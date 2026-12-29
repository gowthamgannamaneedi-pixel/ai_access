import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import { authRoutes, authenticate } from './auth.js';
import { HttpError, errorHandler } from './http.js';
import { adminRoutes } from './routes/admin.js';
import { customerRoutes } from './routes/customers.js';
import { openBillRoutes } from './routes/open-bills.js';
import { productRoutes } from './routes/products.js';
import { reportRoutes } from './routes/reports.js';
import { saleRoutes } from './routes/sales.js';
import { shopRoutes } from './routes/shop.js';

export function createApp({ db, config, fetch }) {
  const app = express();
  const deps = { db, config, fetch };
  app.disable('x-powered-by');
  app.set('trust proxy', config.production ? 1 : false);
  // vercel.json carries the same rules for the files Vercel serves itself.
  app.use(helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"], imgSrc: ["'self'", 'https:', 'data:', 'blob:'], mediaSrc: ["'self'", 'blob:'],
        connectSrc: ["'self'", 'https://commons.wikimedia.org'],
        objectSrc: ["'none'"], baseUri: ["'none'"], frameAncestors: ["'none'"], formAction: ["'self'"],
      },
    },
    strictTransportSecurity: config.production,
  }));

  const api = express.Router();
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    // Another website's form cannot send JSON, so this also blocks forged requests.
    if (!['GET', 'HEAD'].includes(req.method) && !req.is('application/json')) throw new HttpError(415, 'INVALID', 'Send JSON.');
    next();
  });
  api.use(express.json({ limit: '300kb' }), cookieParser(), (req, _res, next) => {
    if (req.body === undefined || req.body === null || typeof req.body !== 'object') req.body = {};
    next();
  });
  api.get('/health', async (_req, res) => {
    await db.query('SELECT 1');
    res.json({ ok: true });
  });
  api.use('/auth', authRoutes(deps));
  api.use('/admin', adminRoutes(deps));
  api.use(authenticate(deps));
  api.use('/shop', shopRoutes(deps));
  api.use('/products', productRoutes(deps));
  api.use('/customers', customerRoutes(deps));
  api.use('/sales', saleRoutes(deps));
  api.use('/open-bills', openBillRoutes(deps));
  api.use('/', reportRoutes(deps));
  api.use((_req, _res, next) => next(new HttpError(404, 'NOT_FOUND', 'No such address.')));

  app.use('/api', api);
  if (config.clientDir) app.use(express.static(config.clientDir, { extensions: ['html'], setHeaders: (res) => res.set('Cache-Control', 'no-cache') }));
  app.use(errorHandler);
  return app;
}
