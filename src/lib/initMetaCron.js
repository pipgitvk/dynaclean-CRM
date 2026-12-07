/**
 * Initialize Meta Lead Cron Service
 * This file should be imported in your application startup (e.g., layout.js or server entry point)
 * to automatically start the cron job when the server starts.
 */

import { startMetaLeadCron } from './cron/metaLeadCron';
import { shouldScheduleAppCrons } from './cron/appCronRuntime';

if (typeof window === 'undefined' && shouldScheduleAppCrons()) {
  try {
    console.log('🚀 Initializing Meta Lead Cron Service (MySQL)...');
    startMetaLeadCron();
  } catch (error) {
    console.error('❌ Failed to initialize Meta Lead Cron Service:', error);
  }
}

export { startMetaLeadCron };
