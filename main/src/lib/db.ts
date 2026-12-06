import { neon, types } from '@neondatabase/serverless';

// Postgres DATE (oid 1082) has no time or zone. The default parser turns it into a
// JS Date at the server's midnight (UTC on Vercel), which the browser then renders
// as the previous day in America/Denver. Keep it as the raw 'YYYY-MM-DD' string.
const DATE_OID = 1082;

const appTypes = {
    ...types,
    getTypeParser: ((oid: number, format?: 'text' | 'binary') =>
        oid === DATE_OID ? (value: string) => value : types.getTypeParser(oid, format as 'text')) as typeof types.getTypeParser
};

export const sql = neon(process.env.DATABASE_URL!, { types: appTypes });
