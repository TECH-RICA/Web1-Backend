const express = require('express');
const authMiddleware = require('../middleware/auth');
const db = require('../config/db');

const router = express.Router();

// Get active members
router.get('/active-members', async (req, res) => {
  try {
    const members = await db.manyOrNone(
      `SELECT u.id, u.first_name, u.last_name, u.profile_picture_url, p.skills, p.current_position
       FROM users u
       JOIN profiles p ON u.id = p.user_id
       ORDER BY p.connections_count DESC
       LIMIT 5`
    );
    res.json(members);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get user profile
router.get('/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    
    const user = await db.oneOrNone(
      `SELECT u.*, p.* FROM users u 
       LEFT JOIN profiles p ON u.id = p.user_id 
       WHERE u.id = $1`,
      [userId]
    );

    if (!user) return res.status(404).json({ error: 'User not found' });

    res.json(user);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get user with experience and education
router.get('/:userId/full-profile', async (req, res) => {
  try {
    const { userId } = req.params;
    
    const user = await db.oneOrNone(
      `SELECT u.*, p.* FROM users u 
       LEFT JOIN profiles p ON u.id = p.user_id 
       WHERE u.id = $1`,
      [userId]
    );

    if (!user) return res.status(404).json({ error: 'User not found' });

    const experience = await db.manyOrNone(
      `SELECT * FROM work_experiences WHERE user_id = $1 ORDER BY start_date DESC`,
      [userId]
    );

    const education = await db.manyOrNone(
      `SELECT * FROM education WHERE user_id = $1 ORDER BY start_date DESC`,
      [userId]
    );

    res.json({ ...user, experience, education });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update profile
router.put('/:userId', authMiddleware, async (req, res) => {
  try {
    if (req.user.id != req.params.userId) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const { headline, bio, location, website_url, current_company, current_position, industry, about } = req.body;

    await db.none(
      `UPDATE users SET headline = $1, bio = $2, location = $3, website_url = $4 
       WHERE id = $5`,
      [headline, bio, location, website_url, req.params.userId]
    );

    await db.none(
      `UPDATE profiles SET current_company = $1, current_position = $2, industry = $3, about = $4 
       WHERE user_id = $5`,
      [current_company, current_position, industry, about, req.params.userId]
    );

    res.json({ message: 'Profile updated successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Add work experience
router.post('/:userId/experience', authMiddleware, async (req, res) => {
  try {
    if (req.user.id != req.params.userId) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const { company_name, position_title, employment_type, start_date, end_date, is_current, description, location } = req.body;

    const experience = await db.one(
      `INSERT INTO work_experiences (user_id, company_name, position_title, employment_type, start_date, end_date, is_current, description, location) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [req.params.userId, company_name, position_title, employment_type, start_date, end_date, is_current || false, description, location]
    );

    res.status(201).json(experience);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Add education
router.post('/:userId/education', authMiddleware, async (req, res) => {
  try {
    if (req.user.id != req.params.userId) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const { school_name, degree, field_of_study, start_date, end_date, grade, activities_societies, description } = req.body;

    const edu = await db.one(
      `INSERT INTO education (user_id, school_name, degree, field_of_study, start_date, end_date, grade, activities_societies, description) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [req.params.userId, school_name, degree, field_of_study, start_date, end_date, grade, activities_societies, description]
    );

    res.status(201).json(edu);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Search users
router.get('/search/:query', async (req, res) => {
  try {
    const { query } = req.params;
    
    const users = await db.manyOrNone(
      `SELECT id, first_name, last_name, headline, profile_picture_url FROM users 
       WHERE first_name ILIKE $1 OR last_name ILIKE $1 OR email ILIKE $1
       LIMIT 10`,
      [`%${query}%`]
    );

    res.json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
