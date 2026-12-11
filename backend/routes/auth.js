const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../db');
const router = express.Router();

router.post('/login', async (req, res) => {
  try {
    const { volunteerId, password } = req.body;
    if (!volunteerId || !password) {
      return res.status(400).json({ message: 'Volunteer ID and password are required.' });
    }
    const [rows] = await pool.query(
      'SELECT id, volunteer_id, name, password_hash FROM volunteers WHERE volunteer_id = ?',
      [volunteerId.trim()]
    );
    if (!rows.length || !(await bcrypt.compare(password, rows[0].password_hash))) {
      return res.status(401).json({ message: 'Invalid Volunteer ID or password.' });
    }
    const v = rows[0];
    const token = jwt.sign(
      { id: v.id, volunteerId: v.volunteer_id, name: v.name },
      process.env.JWT_SECRET || 'development_secret_change_me',
      { expiresIn: '12h' }
    );
    res.json({ token, volunteer: { id: v.id, volunteerId: v.volunteer_id, name: v.name } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Login failed.' });
  }
});

module.exports = router;
