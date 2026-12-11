const mysql = require('mysql2/promise');
require('dotenv').config();

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'volunteer_qr_db',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

async function initDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS volunteers (
      id INT AUTO_INCREMENT PRIMARY KEY,
      volunteer_id VARCHAR(50) NOT NULL UNIQUE,
      name VARCHAR(120) NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS families (
      id INT AUTO_INCREMENT PRIMARY KEY,
      family_code VARCHAR(60) NOT NULL UNIQUE,
      qr_value VARCHAR(120) NOT NULL UNIQUE,
      head_name VARCHAR(120) NOT NULL,
      phone VARCHAR(30),
      members_count INT NOT NULL DEFAULT 1,
      notes TEXT,
      source_qr_value VARCHAR(120),
      created_by INT,
      is_deleted TINYINT(1) NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      deleted_at TIMESTAMP NULL,
      CONSTRAINT fk_family_volunteer FOREIGN KEY (created_by) REFERENCES volunteers(id)
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS complaints (
      id INT AUTO_INCREMENT PRIMARY KEY,
      family_id INT NOT NULL,
      complaint_type VARCHAR(80) NOT NULL DEFAULT 'Missing family member',
      description TEXT,
      status ENUM('OPEN','ACCEPTED','RESOLVED') NOT NULL DEFAULT 'OPEN',
      created_by INT,
      accepted_by INT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      accepted_at TIMESTAMP NULL,
      CONSTRAINT fk_complaint_family FOREIGN KEY (family_id) REFERENCES families(id),
      CONSTRAINT fk_complaint_creator FOREIGN KEY (created_by) REFERENCES volunteers(id),
      CONSTRAINT fk_complaint_acceptor FOREIGN KEY (accepted_by) REFERENCES volunteers(id)
    )
  `);

  const [rows] = await pool.query(
    'SELECT id FROM volunteers WHERE volunteer_id = ?',
    [process.env.VOLUNTEER_ID || 'VOL001']
  );
  if (rows.length === 0) {
    const bcrypt = require('bcryptjs');
    const password = process.env.VOLUNTEER_PASSWORD || 'Volunteer@123';
    const hash = await bcrypt.hash(password, 10);
    await pool.query(
      'INSERT INTO volunteers (volunteer_id, name, password_hash) VALUES (?, ?, ?)',
      [
        process.env.VOLUNTEER_ID || 'VOL001',
        process.env.VOLUNTEER_NAME || 'Demo Volunteer',
        hash
      ]
    );
    console.log('Demo volunteer created. Change its password before deployment.');
  }
}

module.exports = { pool, initDatabase };
