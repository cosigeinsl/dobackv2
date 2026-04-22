import { UploadPostProcessor } from '../services/upload/UploadPostProcessor';
(async () => {
  const ids = (process.env.IDS || '').split(',').filter(Boolean);
  if (ids.length === 0) { console.log('CHUNK_EMPTY'); process.exit(0); }
  const r = await UploadPostProcessor.process(ids);
  console.log(`CHUNK_DONE sessions=${ids.length} events=${r.eventsGenerated} errors=${r.errors.length}`);
  process.exit(0);
})().catch(e => { console.error('CHUNK_ERR', e.message); process.exit(1); });
