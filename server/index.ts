import 'dotenv/config';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { ensurePgInitialized, pgQuery } from './db/postgres';
import { authRouter } from './routes/authRoutes';
import { dashboardRouter } from './routes/dashboardRoutes';
import { customerRouter } from './routes/customerRoutes';
import { fixedChitRouter } from './routes/fixedChitRoutes';
import { bidChitRouter } from './routes/bidChitRoutes';
import { paymentRouter } from './routes/paymentRoutes';
import { reportRouter } from './routes/reportRoutes';
import { adminRouter } from './routes/adminRoutes';
import { kycRouter } from './routes/kycRoutes';
import { requireAuth } from './security/auth';

export const app = express();
app.set('trust proxy', 1);
// Older databases can still contain the previous due status and reminder titles.
app.set('json replacer', (key: string, value: unknown) => {
  if (value == null && (key === 'mobile' || key === 'customer_mobile')) return '';
  if (value === 'OVERDUE' && /status$/i.test(key)) return 'UNPAID';
  if (key === 'type' && value === 'OVERDUE_ALERT') return 'DUE_REMINDER';
  if (key === 'title' && typeof value === 'string') {
    return value.replace(/^Overdue Fixed Chit Due/, 'Unpaid Fixed Chit Due');
  }
  return value;
});

app.use(
  cors({
    origin: true,
    credentials: true,
  }),
);
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

app.get('/api/health', async (_req, res) => {
  try {
    await ensurePgInitialized();
    res.json({ status: 'ok', service: 'chitflow-pro-api', database: 'postgresql' });
  } catch (err) {
    res.status(503).json({
      status: 'error',
      service: 'chitflow-pro-api',
      database: 'postgresql',
      error: err instanceof Error ? err.message : 'Database unavailable',
    });
  }
});

// Lazy async PostgreSQL readiness check compatible with Vite, Node, and Vercel serverless
app.use('/api', async (_req, _res, next) => {
  try {
    await ensurePgInitialized();
    next();
  } catch (err) {
    next(err);
  }
});

app.use('/api/auth', authRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/customers', customerRouter);
app.use('/api/fixed-chit', fixedChitRouter);
app.use('/api/bid-chit', bidChitRouter);
app.use('/api/payments', paymentRouter);
app.use('/api/reports', reportRouter);
app.use('/api/admin', adminRouter);
app.use('/api/kyc', kycRouter);

// Global search across customers, fixed groups, bid groups, and receipts
app.get('/api/search', requireAuth, async (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  if (!q || q.length < 2) {
    res.json({ customers: [], groups: [], receipts: [] });
    return;
  }
  const pat = `%${q}%`;

  const [customers, fixedGroups, bidGroups, receipts] = await Promise.all([
    pgQuery(
      `SELECT id, customer_code, full_name, mobile, status
       FROM customers
       WHERE LOWER(full_name) LIKE $1 OR LOWER(customer_code) LIKE $1 OR LOWER(mobile) LIKE $1
       LIMIT 6`,
      [pat],
    ),
    pgQuery(
      `SELECT id, group_code, group_name, series_code, 'FIXED' as category
       FROM fixed_groups
       WHERE LOWER(group_name) LIKE $1 OR LOWER(group_code) LIKE $1
       LIMIT 4`,
      [pat],
    ),
    pgQuery(
      `SELECT id, group_code, group_name, 'BID' as category
       FROM bid_group
       WHERE LOWER(group_name) LIKE $1 OR LOWER(group_code) LIKE $1
       LIMIT 4`,
      [pat],
    ),
    pgQuery(
      `SELECT r.id, r.customer_id, r.receipt_number, r.amount_paise, r.issued_date, c.full_name as customer_name
       FROM receipts r
       JOIN customers c ON c.id = r.customer_id
       WHERE LOWER(r.receipt_number) LIKE $1 OR LOWER(c.full_name) LIKE $1
       LIMIT 5`,
      [pat],
    ),
  ]);

  res.json({
    customers,
    groups: [...fixedGroups, ...bidGroups],
    receipts,
  });
});

// Serve built frontend in non-serverless production
const distPath = path.resolve(process.cwd(), 'dist');
if (!process.env.VERCEL && fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled API Error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

export default app;
