const express = require('express');
const mysql = require('mysql2/promise');
const fs = require('fs');
const { EventEmitter } = require('events');

const app = express();
app.use(express.json());

// ─── База даних ───────────────────────────────────────────────────────────────

const db = mysql.createPool({
  host: 'localhost',
  user: 'root',
  password: '15072007Vlad',
  database: 'hotel_db',
});

// ─── EventEmitter (завдання E) ────────────────────────────────────────────────

const emitter = new EventEmitter();

// Підписник: отримує подію і пише у файл
emitter.on('requestDone', (data) => {
  fs.appendFileSync('log.json', JSON.stringify(data) + '\n');
});

// ─── Middleware B: час запиту + rate limiting ─────────────────────────────────

const requests = {}; // { ip: { count, resetAt } }

app.use((req, res, next) => {
  const ip = req.ip;
  const now = Date.now();

  // Rate limiting: 100 запитів за хвилину
  if (!requests[ip] || now > requests[ip].resetAt) {
    requests[ip] = { count: 0, resetAt: now + 60_000 };
  }
  requests[ip].count++;

  if (requests[ip].count > 100) {
    return res.status(429).json({ error: 'Too Many Requests' });
  }

  // Засікаємо час
  const start = process.hrtime();

  res.on('finish', () => {
    const [sec, ns] = process.hrtime(start);
    const ms = (sec * 1000 + ns / 1e6).toFixed(2);

    // Час тільки для успішних відповідей
    if (res.statusCode < 400) {
      emitter.emit('requestDone', { type: 'timing', path: req.path, ms, time: new Date().toISOString() });
    }
  });

  // Додаємо заголовок до відповіді
  const origJson = res.json.bind(res);
  res.json = (body) => {
    const [sec, ns] = process.hrtime(start);
    res.setHeader('X-Response-Time', `${(sec * 1000 + ns / 1e6).toFixed(2)}ms`);
    return origJson(body);
  };

  next();
});

// ─── Middleware C: статистика + obfuscation ───────────────────────────────────

const SENSITIVE = ['password', 'token', 'email'];

function obfuscate(obj) {
  if (!obj) return {};
  const result = {};
  for (const [key, val] of Object.entries(obj)) {
    result[key] = SENSITIVE.includes(key) ? '***' : val;
  }
  return result;
}

app.use((req, res, next) => {
  res.on('finish', () => {
    const stats = {
      type: 'stats',
      path: req.path,
      pathParams: obfuscate(req.params),
      query: obfuscate(req.query),
      userAgent: req.headers['user-agent'],
      status: res.statusCode,
      time: new Date().toISOString(),
    };
    emitter.emit('requestDone', stats);
  });
  next();
});

// ─── Routes: Rooms ───────────────────────────────────────────────────────────

// GET /rooms — всі номери
app.get('/rooms', async (req, res) => {
  const [rows] = await db.query('SELECT * FROM rooms');
  res.json(rows);
});

// GET /rooms/:id — один номер
app.get('/rooms/:id', async (req, res) => {
  const [rows] = await db.query('SELECT * FROM rooms WHERE id = ?', [req.params.id]);
  if (!rows.length) return res.status(404).json({ error: 'Not found' });
  res.json(rows[0]);
});

// POST /rooms — створити номер
app.post('/rooms', async (req, res) => {
  const { room_number, capacity, comfort, price } = req.body;
  if (!room_number || !capacity || !comfort || !price) {
    return res.status(400).json({ error: 'Потрібні поля: room_number, capacity, comfort, price' });
  }
  const [result] = await db.query(
    'INSERT INTO rooms (room_number, capacity, comfort, price) VALUES (?, ?, ?, ?)',
    [room_number, capacity, comfort, price]
  );
  const [rows] = await db.query('SELECT * FROM rooms WHERE id = ?', [result.insertId]);
  res.status(201).json(rows[0]);
});

// DELETE /rooms/:id — видалити номер
app.delete('/rooms/:id', async (req, res) => {
  const [rows] = await db.query('SELECT * FROM rooms WHERE id = ?', [req.params.id]);
  if (!rows.length) return res.status(404).json({ error: 'Not found' });
  await db.query('DELETE FROM rooms WHERE id = ?', [req.params.id]);
  res.json({ message: 'Видалено', room: rows[0] });
});

// ─── Запуск ───────────────────────────────────────────────────────────────────

app.listen(3000, () => console.log('Сервер на http://localhost:3000', 'http://localhost:3000/rooms'));

module.exports = { app, emitter, obfuscate, requests };
