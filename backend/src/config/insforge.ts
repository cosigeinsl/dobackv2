// InsForge configuration
import { createClient } from '@insforge/sdk';

const INSFORGE_URL = process.env.NEXT_PUBLIC_INSFORGE_URL || 'https://ifaw7dz5.us-east.insforge.app';
const INSFORGE_KEY = process.env.NEXT_PUBLIC_INSFORGE_ANON_KEY || 'your-anon-key';

export const insforge = createClient(INSFORGE_URL, INSFORGE_KEY);

// For server-side operations (with admin key)
const ADMIN_KEY = process.env.INSFORGE_API_KEY || '';
export const insforgeAdmin = ADMIN_KEY 
  ? createClient(INSFORGE_URL, ADMIN_KEY)
  : null;