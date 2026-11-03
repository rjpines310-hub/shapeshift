import './lib/timezone'; // must stay first
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import authRoutes from './routes/auth';
import publicRoutes from './routes/public';
import memberRoutes from './routes/member';
import notificationRoutes from './routes/notifications';
import adminRoutes from './routes/admin';
import { publicShopRouter } from './routes/shop';
import { publicGalleryRouter } from './routes/gallery';
import { errorHandler } from './lib/http';
import { runMembershipMaintenance } from './lib/domain';
import { UPLOAD_DIR } from './lib/upload';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// On Vercel every request arrives through its proxy; trust one hop so req.ip (and rate limiting) sees the real client.
app.set('trust proxy', process.env.VERCEL ? 1 : 'loopback');
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  credentials: true
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
// Only used when files are stored on local disk (development); on Vercel they live in Vercel Blob.
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Gym API is running' });
});

// Vercel Cron calls this daily (see vercel.json) and sends CRON_SECRET as a bearer token.
app.get('/api/cron/maintenance', async (req, res, next) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) {
    res.status(401).json({ message: 'Unauthorized' });
    return;
  }
  try {
    await runMembershipMaintenance();
    res.json({ status: 'ok' });
  } catch (e) {
    next(e);
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/public', publicShopRouter);
app.use('/api/public', publicGalleryRouter);
app.use('/api/member', memberRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', (req, res) => {
  res.status(404).json({ message: 'Endpoint not found' });
});
app.use(errorHandler);

const maintain = () => runMembershipMaintenance().catch((e) => console.error('membership maintenance failed', e));

if (require.main === module) {
  app.listen(PORT, () => {
    console.log('Server running on port ' + PORT);
    maintain();
    setInterval(maintain, 60 * 60 * 1000);
  });
}

export default app;
