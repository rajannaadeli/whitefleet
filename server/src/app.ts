import 'dotenv/config';
import cors from 'cors';
import express, { type Request, type Response } from 'express';
import { env } from './config/env';
import { authController } from './modules/auth/auth.controller';
import { contentLibrariesController } from './modules/content-libraries/content-libraries.controller';
import { documentsController } from './modules/documents/documents.controller';
import { platformRouter } from './modules/platform/platform.router';
import { resourceCenterController } from './modules/resource-center/resource-center.controller';
import { operationsPostsRouter } from './modules/operations-posts/operations-posts.router';
import { wfCloudController } from './modules/wf-cloud/wf-cloud.controller';
import { complianceAutomationController } from './modules/compliance-automation/compliance-automation.controller';
import { calendarController } from './modules/calendar/calendar.controller';
import { socialRouter } from './modules/social/social.router';
import { financeRouter } from './modules/finance/finance.router';
import { walletController } from './modules/wallet/wallet.controller';

export const app = express();

app.use(
  cors(
    env.CORS_ALLOWED_ORIGINS.length > 0
      ? { origin: env.CORS_ALLOWED_ORIGINS, credentials: true }
      : undefined,
  ),
);
app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ extended: true, limit: '20mb' }));

app.get('/', (_req: Request, res: Response) => {
  res.status(200).json({
    service: 'whitefleet-backend',
    docs: 'API routes are under /api — try GET /api/health',
    health: '/api/health',
  });
});

app.get('/api/health', (_req: Request, res: Response) => {
  res.status(200).json({ success: true });
});

app.use('/api/auth', authController);
app.use('/api/auth', operationsPostsRouter);
app.use('/api/documents', documentsController);
app.use('/api/content-libraries', contentLibrariesController);
app.use('/api/resource-center', resourceCenterController);
app.use('/api/wf-cloud', wfCloudController);
app.use('/api/compliance-automation', complianceAutomationController);
app.use('/api/platform', platformRouter);
app.use('/api/calendar', calendarController);
app.use('/api/social', socialRouter);
app.use('/api/finance', financeRouter);
app.use('/api/wallet', walletController);
