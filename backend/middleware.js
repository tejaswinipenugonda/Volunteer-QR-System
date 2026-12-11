const jwt = require('jsonwebtoken');

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'Please login again.' });

  try {
    req.volunteer = jwt.verify(token, process.env.JWT_SECRET || 'development_secret_change_me');
    next();
  } catch {
    return res.status(401).json({ message: 'Session expired. Please login again.' });
  }
}

module.exports = { requireAuth };
