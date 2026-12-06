import { neon, types } from '@neondatabase/serverless';

// Postgres DATE (oid 1082) has no time or zone. The default parser turns it into a
// JS Date at the server's midnight (UTC on Vercel), which the browser then renders
// as the previous day in America/Denver. Keep it as the raw 'YYYY-MM-DD' string.
// Registered globally because neon()'s `types` option is ignored for tagged-template queries.
const DATE_OID = 1082;
types.setTypeParser(DATE_OID, (value: string) => value);

export const sql = neon(process.env.DATABASE_URL!);
