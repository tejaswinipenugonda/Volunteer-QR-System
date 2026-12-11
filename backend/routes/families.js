const express = require('express');
const QRCode = require('qrcode');
const { pool } = require('../db');
const { requireAuth } = require('../middleware');
const router = express.Router();

function normalizeQr(value) {
  return String(value || '').trim();
}

// Create a family record and generate its unique QR.
router.post('/', requireAuth, async (req, res) => {
  try {
    const { headName, phone, membersCount, notes, sourceQrValue } = req.body;
    if (!headName || !headName.trim()) {
      return res.status(400).json({ message: 'Family head name is required.' });
    }
    const familyCode = `FAM-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const qrValue = `FAMILY:${familyCode}`;
    const [result] = await pool.query(
      `INSERT INTO families
       (family_code, qr_value, head_name, phone, members_count, notes, source_qr_value, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        familyCode, qrValue, headName.trim(), phone || null,
        Math.max(1, Number(membersCount) || 1), notes || null,
        sourceQrValue || null, req.volunteer.id
      ]
    );
    const qrDataUrl = await QRCode.toDataURL(qrValue, { width: 500, margin: 2 });
    res.status(201).json({
      message: 'Family registered and unique QR generated.',
      family: {
        id: result.insertId, familyCode, qrValue,
        headName: headName.trim(), phone: phone || '',
        membersCount: Math.max(1, Number(membersCount) || 1), qrDataUrl
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Could not register family. Check if the database is running.' });
  }
});

// Lookup active family using the QR contents.
router.get('/by-qr/:qrValue', requireAuth, async (req, res) => {
  try {
    const qrValue = normalizeQr(decodeURIComponent(req.params.qrValue));
    const [rows] = await pool.query(
      `SELECT id, family_code, qr_value, head_name, phone, members_count
       FROM families WHERE qr_value = ? AND is_deleted = 0`,
      [qrValue]
    );
    if (!rows.length) return res.status(404).json({ message: 'No active family found for this QR.' });
    res.json({ family: rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Family lookup failed.' });
  }
});

// Soft delete so accidental deletion can be audited.
router.delete('/by-qr', requireAuth, async (req, res) => {
  try {
    const qrValue = normalizeQr(req.body.qrValue);
    if (!qrValue) return res.status(400).json({ message: 'QR value is required.' });
    const [result] = await pool.query(
      `UPDATE families SET is_deleted = 1, deleted_at = NOW()
       WHERE qr_value = ? AND is_deleted = 0`,
      [qrValue]
    );
    if (!result.affectedRows) return res.status(404).json({ message: 'Active family not found for this QR.' });
    res.json({ message: 'Family record deactivated successfully.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Delete operation failed.' });
  }
});

module.exports = router;
