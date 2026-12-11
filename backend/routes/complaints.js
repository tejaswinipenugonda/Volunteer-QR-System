const express = require('express');
const { pool } = require('../db');
const { requireAuth } = require('../middleware');
const router = express.Router();

router.post('/', requireAuth, async (req, res) => {
  try {
    const { qrValue, complaintType, description } = req.body;
    if (!qrValue) return res.status(400).json({ message: 'Scan a family QR first.' });

    const [families] = await pool.query(
      'SELECT id, family_code, head_name FROM families WHERE qr_value = ? AND is_deleted = 0',
      [String(qrValue).trim()]
    );
    if (!families.length) return res.status(404).json({ message: 'Active family not found for this QR.' });

    const family = families[0];
    const [open] = await pool.query(
      "SELECT id FROM complaints WHERE family_id = ? AND status = 'OPEN'",
      [family.id]
    );
    if (open.length) return res.status(409).json({ message: 'An open complaint already exists for this family.' });

    const [result] = await pool.query(
      `INSERT INTO complaints (family_id, complaint_type, description, created_by)
       VALUES (?, ?, ?, ?)`,
      [family.id, complaintType || 'Missing family member', description || null, req.volunteer.id]
    );

    const payload = {
      complaintId: result.insertId,
      familyCode: family.family_code,
      headName: family.head_name,
      complaintType: complaintType || 'Missing family member',
      message: `Missing family/child reported for ${family.family_code}. Volunteers, please assist.`
    };
    req.app.get('io').emit('new_complaint', payload);
    res.status(201).json({ message: 'Complaint sent to all volunteers.', complaint: payload });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Could not submit complaint.' });
  }
});

router.post('/accept', requireAuth, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { qrValue } = req.body;
    if (!qrValue) return res.status(400).json({ message: 'Scan a family QR first.' });

    await conn.beginTransaction();
    const [rows] = await conn.query(
      `SELECT c.id AS complaint_id, f.family_code, f.head_name
       FROM complaints c
       JOIN families f ON f.id = c.family_id
       WHERE f.qr_value = ? AND f.is_deleted = 0 AND c.status = 'OPEN'
       ORDER BY c.created_at DESC LIMIT 1 FOR UPDATE`,
      [String(qrValue).trim()]
    );
    if (!rows.length) {
      await conn.rollback();
      return res.status(404).json({ message: 'No open complaint matches this family QR.' });
    }

    const item = rows[0];
    await conn.query(
      `UPDATE complaints SET status = 'ACCEPTED', accepted_by = ?, accepted_at = NOW()
       WHERE id = ? AND status = 'OPEN'`,
      [req.volunteer.id, item.complaint_id]
    );
    await conn.commit();

    const payload = {
      complaintId: item.complaint_id,
      familyCode: item.family_code,
      headName: item.head_name,
      message: `QR matched! Please take the person/family ${item.family_code} to the HELP DESK.`
    };
    req.app.get('io').emit('complaint_accepted', payload);
    res.json({ message: 'Complaint matched and accepted. All volunteers notified.', result: payload });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ message: 'Could not accept complaint.' });
  } finally {
    conn.release();
  }
});

router.get('/recent', requireAuth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT c.id, c.complaint_type, c.description, c.status, c.created_at,
              f.family_code, f.head_name
       FROM complaints c JOIN families f ON f.id = c.family_id
       ORDER BY c.created_at DESC LIMIT 30`
    );
    res.json({ complaints: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Could not load complaints.' });
  }
});

module.exports = router;
