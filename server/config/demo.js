/**
 * Built-in demo accounts. Emails live in one place so registration can reserve
 * them and the demo services can find the right account reliably.
 */
export const DEMO_EMAIL = 'demo@lifepilot.ai';
export const SUPERADMIN_DEMO_EMAIL = 'superadmin@lifepilot.ai';

export const RESERVED_DEMO_EMAILS = new Set([DEMO_EMAIL, SUPERADMIN_DEMO_EMAIL]);
