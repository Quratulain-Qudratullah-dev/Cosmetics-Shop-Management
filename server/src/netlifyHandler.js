import serverless from 'serverless-http';
import { connectDB } from './config/db.js';
import app from './app.js';

const serverlessHandler = serverless(app);
let dbPromise = null;

export const handler = async (event, context) => {
  context.callbackWaitsForEmptyEventLoop = false;

  if (!dbPromise) {
    dbPromise = connectDB().catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  await dbPromise;

  // Normalize Netlify function path prefix so Express /api/* routes always match
  const normalizedEvent = { ...event };
  if (normalizedEvent.path?.startsWith('/.netlify/functions/api')) {
    const rest = normalizedEvent.path.slice('/.netlify/functions/api'.length);
    normalizedEvent.path = `/api${rest.startsWith('/') ? rest : rest ? `/${rest}` : ''}`;
  }

  return serverlessHandler(normalizedEvent, context);
};
