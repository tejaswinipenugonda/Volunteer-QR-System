require('dotenv').config();
const express = require('express');
const http = require('http');
const path = require('path');
const cors = require('cors');
const { Server } = require('socket.io');
const { initDatabase } = require('./db');

const app = express();
const server = http.createServer(app);
const io = new Server(server);
app.set('io', io);

app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, '..', 'frontend')));

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/families', require('./routes/families'));
app.use('/api/complaints', require('./routes/complaints'));

app.get('*', (req, res) => res.sendFile(path.join(__dirname, '..', 'frontend', 'index.html')));

const port = Number(process.env.PORT || 3000);
initDatabase()
  .then(() => server.listen(port, () => {
    console.log(`Volunteer QR System running at http://localhost:${port}`);
  }))
  .catch(err => {
    console.error('Database initialization failed:', err.message);
    console.error('Check MySQL is running and backend/.env credentials are correct.');
    process.exit(1);
  });
