
const request = require('supertest');

// Мок БД — має бути ДО require('./index')
const mockQuery = jest.fn();
jest.mock('mysql2/promise', () => ({
  createPool: () => ({ query: mockQuery }),
}));

const { app, emitter, obfuscate, requests } = require('./index');

beforeEach(() => mockQuery.mockReset());

afterAll(() => new Promise(res => setTimeout(res, 500)));

// ─── GET /rooms ───────────────────────────────────────────────────────────────

test('GET /rooms повертає всі номери', async () => {
  mockQuery.mockResolvedValue([[{ id: 1, room_number: '101' }]]);
  const res = await request(app).get('/rooms');
  expect(res.status).toBe(200);
  expect(res.body).toHaveLength(1);
});

test('GET /rooms повертає заголовок X-Response-Time', async () => {
  mockQuery.mockResolvedValue([[]]);
  const res = await request(app).get('/rooms');
  expect(res.headers['x-response-time']).toMatch(/ms$/);
});

// ─── GET /rooms/:id ───────────────────────────────────────────────────────────

test('GET /rooms/1 повертає один номер', async () => {
  mockQuery.mockResolvedValue([[{ id: 1, room_number: '101' }]]);
  const res = await request(app).get('/rooms/1');
  expect(res.status).toBe(200);
  expect(res.body.room_number).toBe('101');
});

test('GET /rooms/999 повертає 404', async () => {
  mockQuery.mockResolvedValue([[]]);
  const res = await request(app).get('/rooms/999');
  expect(res.status).toBe(404);
});

// ─── POST /rooms ──────────────────────────────────────────────────────────────

test('POST /rooms створює номер', async () => {
  mockQuery
      .mockResolvedValueOnce([{ insertId: 5 }])
      .mockResolvedValueOnce([[{ id: 5, room_number: '501' }]]);
  const res = await request(app).post('/rooms').send({
    room_number: '501', capacity: 2, comfort: 'люкс', price: 5000,
  });
  expect(res.status).toBe(201);
  expect(res.body.room_number).toBe('501');
});

test('POST /rooms повертає 400 якщо немає полів', async () => {
  const res = await request(app).post('/rooms').send({ room_number: '501' });
  expect(res.status).toBe(400);
});

// ─── DELETE /rooms/:id ────────────────────────────────────────────────────────

test('DELETE /rooms/1 видаляє номер', async () => {
  mockQuery
      .mockResolvedValueOnce([[{ id: 1 }]])
      .mockResolvedValueOnce([{}]);
  const res = await request(app).delete('/rooms/1');
  expect(res.status).toBe(200);
  expect(res.body.message).toBe('Видалено');
});

test('DELETE /rooms/999 повертає 404', async () => {
  mockQuery.mockResolvedValue([[]]);
  const res = await request(app).delete('/rooms/999');
  expect(res.status).toBe(404);
});

// ─── Middleware B: Rate limiting ──────────────────────────────────────────────

test('повертає 429 при перевищенні ліміту', async () => {
  const ip = '::ffff:127.0.0.1';
  requests[ip] = { count: 101, resetAt: Date.now() + 60_000 };
  mockQuery.mockResolvedValue([[]]);
  const res = await request(app).get('/rooms');
  expect(res.status).toBe(429);
  delete requests[ip];
});

// ─── Middleware C: obfuscation ────────────────────────────────────────────────

test('obfuscate ховає password', () => {
  expect(obfuscate({ password: '1234', name: 'test' })).toEqual({ password: '***', name: 'test' });
});

test('obfuscate ховає token і email', () => {
  expect(obfuscate({ token: 'abc', email: 'x@x.com' })).toEqual({ token: '***', email: '***' });
});

test('obfuscate не чіпає звичайні поля', () => {
  expect(obfuscate({ capacity: 2, comfort: 'люкс' })).toEqual({ capacity: 2, comfort: 'люкс' });
});

// ─── EventEmitter (E) ─────────────────────────────────────────────────────────

test('emitter генерує подію requestDone', (done) => {
  emitter.once('requestDone', (data) => {
    expect(data.type).toBeDefined();
    done();
  });
  emitter.emit('requestDone', { type: 'test' });
});
