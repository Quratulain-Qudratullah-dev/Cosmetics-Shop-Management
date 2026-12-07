import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import app from '../src/app.js';
import { processSyncBatch } from '../src/controllers/syncController.js';

test('processSyncBatch rejects non-array operations with 400', async () => {
  let statusCode = null;
  let body = null;
  const req = { user: { _id: 'u1', role: 'employee' }, body: { operations: 'invalid' } };
  const res = {
    status(c) {
      statusCode = c;
      return this;
    },
    json(p) {
      body = p;
      return this;
    },
  };

  await processSyncBatch(req, res, (err) => {
    throw err;
  });

  assert.equal(statusCode, 400);
  assert.match(body.message, /array/i);
});

test('processSyncBatch isolates malformed items and blocks employee fixed expenses', async () => {
  let body = null;
  const req = {
    user: { _id: 'emp-1', role: 'employee' },
    body: {
      operations: [
        { offlineId: '', type: 'sale', createdAt: '2026-12-03T10:00:00Z' },
        {
          offlineId: 'off-exp-fixed',
          type: 'expense',
          createdAt: '2026-12-03T10:05:00Z',
          payload: { title: 'Rent', category: 'rent', amount: 10000, accountId: 'acc-1' },
        },
      ],
    },
  };
  const res = {
    status() {
      return this;
    },
    json(p) {
      body = p;
      return this;
    },
  };

  await processSyncBatch(req, res, (err) => {
    throw err;
  });

  assert.equal(body.syncedCount, 0);
  assert.equal(body.failedCount, 2);
  assert.equal(body.results[0].status, 'failed');
  assert.equal(body.results[1].status, 'failed');
  assert.match(body.results[1].error, /daily petty expenses/i);
});

test('POST /api/sync/batch enforces authentication', async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();

  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/sync/batch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ operations: [] }),
    });
    assert.equal(res.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
