import { ingestionService } from '../services/IngestionService';
import { redisService } from '../services/redisService';
(async () => {
  await redisService.connect();
  for (let i=0; i<20 && !redisService.isConnected(); i++) { await new Promise(r=>setTimeout(r,500)); }
  console.log('Starting process all pending jobs');
  const proc = await ingestionService.processPendingJobs();
  console.log('PROC DONE:', JSON.stringify({jobsProcessed: proc.jobsProcessed, jobsCompleted: proc.jobsCompleted, jobsFailed: proc.jobsFailed}));
  process.exit(0);
})().catch(e => { console.error('ERR:', e.message); process.exit(1); });
