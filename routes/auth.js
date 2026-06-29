const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const db = require('../config/db');

const router = express.Router();

// Initialize password_resets table if it doesn't exist
db.none(`
  CREATE TABLE IF NOT EXISTS password_resets (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) NOT NULL,
    token VARCHAR(255) NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )
`).catch(err => {
  console.error('Error creating password_resets table:', err);
});

// In-memory store for failed login attempts
const failedAttempts = new Map();
const LOCKOUT_LIMIT = 5;
const LOCKOUT_TIME = 60 * 1000; // 60 seconds

function getLockoutStatus(email) {
  const record = failedAttempts.get(email);
  if (!record) return { locked: false, remaining: 0 };
  
  const now = Date.now();
  if (record.lockoutUntil && now < record.lockoutUntil) {
    return { locked: true, remaining: Math.ceil((record.lockoutUntil - now) / 1000) };
  }
  
  // If lockout expired, reset attempts
  if (record.lockoutUntil && now >= record.lockoutUntil) {
    failedAttempts.delete(email);
  }
  
  return { locked: false, remaining: 0 };
}

function handleFailedAttempt(email) {
  const record = failedAttempts.get(email) || { count: 0, lockoutUntil: null };
  record.count += 1;
  if (record.count >= LOCKOUT_LIMIT) {
    record.lockoutUntil = Date.now() + LOCKOUT_TIME;
  }
  failedAttempts.set(email, record);
  return record;
}

// Register
router.post('/register', [
  body('email').isEmail(),
  body('password').isLength({ min: 6 }),
  body('first_name').notEmpty(),
  body('last_name').notEmpty()
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  try {
    const { email, password, first_name, last_name, headline } = req.body;
    
    const existingUser = await db.oneOrNone('SELECT id FROM users WHERE email = $1', [email]);
    if (existingUser) {
      return res.status(400).json({ error: 'Email is already registered' });
    }
    
    const hashedPassword = await bcrypt.hash(password, 10);
    
    const user = await db.one(
      `INSERT INTO users (email, password_hash, first_name, last_name, headline) 
       VALUES ($1, $2, $3, $4, $5) RETURNING id, email, first_name, last_name`,
      [email, hashedPassword, first_name, last_name, headline || '']
    );

    // Create profile
    await db.none(
      `INSERT INTO profiles (user_id) VALUES ($1)`,
      [user.id]
    );

    const token = jwt.sign({ id: user.id, email: user.email }, process.env.JWT_SECRET || 'your-secret-key', { expiresIn: '7d' });
    
    res.status(201).json({ message: 'User registered successfully', user, token });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Login
router.post('/login', [
  body('email').isEmail(),
  body('password').notEmpty()
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  try {
    const { email, password } = req.body;
    
    // Check lockout status
    const lockout = getLockoutStatus(email);
    if (lockout.locked) {
      return res.status(429).json({ 
        error: `Too many failed login attempts. The login area is blocked. Please try again in ${lockout.remaining} seconds.`,
        lockoutRemaining: lockout.remaining
      });
    }
    
    const user = await db.oneOrNone(
      `SELECT * FROM users WHERE email = $1`,
      [email]
    );

    if (!user) {
      const record = handleFailedAttempt(email);
      const remaining = Math.max(0, LOCKOUT_LIMIT - record.count);
      return res.status(401).json({ 
        error: remaining === 0 
          ? 'Too many failed login attempts. The login area is blocked for 60 seconds.' 
          : 'Invalid email or password',
        attemptsRemaining: remaining,
        lockoutRemaining: remaining === 0 ? 60 : 0
      });
    }

    const passwordMatch = await bcrypt.compare(password, user.password_hash);
    if (!passwordMatch) {
      const record = handleFailedAttempt(email);
      const remaining = Math.max(0, LOCKOUT_LIMIT - record.count);
      return res.status(401).json({ 
        error: remaining === 0 
          ? 'Too many failed login attempts. The login area is blocked for 60 seconds.' 
          : 'Invalid email or password',
        attemptsRemaining: remaining,
        lockoutRemaining: remaining === 0 ? 60 : 0
      });
    }

    // Reset failed attempts on success
    failedAttempts.delete(email);

    const token = jwt.sign({ id: user.id, email: user.email }, process.env.JWT_SECRET || 'your-secret-key', { expiresIn: '7d' });
    
    res.json({ 
      message: 'Login successful', 
      user: {
        id: user.id,
        email: user.email,
        first_name: user.first_name,
        last_name: user.last_name
      },
      token 
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Forgot Password
router.post('/forgot-password', [
  body('email').isEmail()
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  try {
    const { email } = req.body;
    
    const user = await db.oneOrNone('SELECT id, first_name FROM users WHERE email = $1', [email]);
    
    if (user) {
      const crypto = require('crypto');
      const token = crypto.randomBytes(32).toString('hex');
      const expiresAt = new Date(Date.now() + 3600000); // 1 hour
      
      // Delete existing tokens
      await db.none('DELETE FROM password_resets WHERE email = $1', [email]);
      
      // Insert token
      await db.none(
        'INSERT INTO password_resets (email, token, expires_at) VALUES ($1, $2, $3)',
        [email, token, expiresAt]
      );
      
      const origin = req.headers.origin || 'http://localhost:5173';
      const resetLink = `${origin}/reset-password?token=${token}`;
      
      const brevoApiKey = process.env.BREVO_API_KEY;
      const senderEmail = process.env.BREVO_SENDER_EMAIL || 'no-reply@techsphere.com';
      const senderName = process.env.BREVO_SENDER_NAME || 'Florante Community';
      
      console.log(`[Password Reset] Generated token for ${email}: ${token}`);
      console.log(`[Password Reset] Link: ${resetLink}`);
      
      if (brevoApiKey && brevoApiKey !== 'your_brevo_api_key_here') {
        const axios = require('axios');
        try {
          await axios.post('https://api.brevo.com/v3/smtp/email', {
            sender: { name: senderName, email: senderEmail },
            to: [{ email: email }],
            subject: 'Reset Your Password - Florante Community',
            htmlContent: `
              <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px;">
                <h2 style="color: #4f46e5; text-align: center;">Florante Community</h2>
                <p>Hello ${user.first_name},</p>
                <p>We received a request to reset your password. Click the button below to choose a new password:</p>
                <div style="text-align: center; margin: 30px 0;">
                  <a href="${resetLink}" style="background-color: #4f46e5; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; font-weight: bold; display: inline-block;">Reset Password</a>
                </div>
                <p>This link is valid for <strong>1 hour</strong>. If you did not request a password reset, you can safely ignore this email.</p>
                <hr style="border: 0; border-top: 1px solid #e0e0e0; margin: 20px 0;" />
                <p style="font-size: 12px; color: #666; text-align: center;">Florante Community &copy; 2026</p>
              </div>
            `
          }, {
            headers: {
              'api-key': brevoApiKey,
              'Content-Type': 'application/json'
            }
          });
          console.log(`[Password Reset] Email sent via Brevo to ${email}`);
        } catch (emailErr) {
          console.error('[Password Reset] Failed to send email via Brevo:', emailErr.response ? emailErr.response.data : emailErr.message);
        }
      } else {
        console.log(`[Password Reset] Brevo API Key not configured. Reset link printed above.`);
      }
    }
    
    res.json({ message: 'If that email is registered, we have sent a password reset link.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Reset Password
router.post('/reset-password', [
  body('token').notEmpty(),
  body('password').isLength({ min: 6 })
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  try {
    const { token, password } = req.body;
    
    const resetRecord = await db.oneOrNone(
      'SELECT * FROM password_resets WHERE token = $1 AND expires_at > NOW()',
      [token]
    );
    
    if (!resetRecord) {
      return res.status(400).json({ error: 'Invalid or expired reset token.' });
    }
    
    const hashedPassword = await bcrypt.hash(password, 10);
    
    await db.none(
      'UPDATE users SET password_hash = $1, updated_at = NOW() WHERE email = $2',
      [hashedPassword, resetRecord.email]
    );
    
    await db.none('DELETE FROM password_resets WHERE email = $1', [resetRecord.email]);
    
    res.json({ message: 'Password has been reset successfully.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
