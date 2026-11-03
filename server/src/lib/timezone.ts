// Dates (booking hours, "today", monthly reports, notification text) follow the gym's local time, not the host's.
// Vercel runs in UTC, so pin the process timezone before any request is handled. Node applies TZ changes at runtime.
process.env.TZ = process.env.GYM_TIMEZONE || 'Asia/Manila';

export {};
