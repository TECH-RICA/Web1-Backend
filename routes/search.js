const express = require('express');
const db = require('../config/db');

const router = express.Router();

// Search users
router.get('/users/:query', async (req, res) => {
  try {
    const { query } = req.params;
    const { limit = 10, offset = 0 } = req.query;

    const users = await db.manyOrNone(
      `SELECT id, first_name, last_name, headline, profile_picture_url FROM users 
       WHERE first_name ILIKE $1 OR last_name ILIKE $1 OR email ILIKE $1
       LIMIT $2 OFFSET $3`,
      [`%${query}%`, limit, offset]
    );

    res.json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Search posts
router.get('/posts/:query', async (req, res) => {
  try {
    const { query } = req.params;
    const { limit = 10, offset = 0 } = req.query;

    const posts = await db.manyOrNone(
      `SELECT p.*, u.first_name, u.last_name, u.profile_picture_url FROM posts p 
       JOIN users u ON p.user_id = u.id
       WHERE p.content ILIKE $1 AND p.visibility = 'public'
       LIMIT $2 OFFSET $3`,
      [`%${query}%`, limit, offset]
    );

    res.json(posts);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Search jobs
router.get('/jobs/:query', async (req, res) => {
  try {
    const { query } = req.params;
    const { limit = 10, offset = 0 } = req.query;

    const jobs = await db.manyOrNone(
      `SELECT j.*, u.first_name, u.last_name FROM jobs j 
       JOIN users u ON j.posted_by_user_id = u.id
       WHERE j.title ILIKE $1 OR j.description ILIKE $1
       LIMIT $2 OFFSET $3`,
      [`%${query}%`, limit, offset]
    );

    res.json(jobs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Global search
router.get('/all/:query', async (req, res) => {
  try {
    const { query } = req.params;

    const [users, posts, jobs] = await Promise.all([
      db.manyOrNone(
        `SELECT 'user' as type, id, first_name || ' ' || last_name as name, headline, profile_picture_url FROM users 
         WHERE first_name ILIKE $1 OR last_name ILIKE $1 LIMIT 5`,
        [`%${query}%`]
      ),
      db.manyOrNone(
        `SELECT 'post' as type, id, content as name, user_id FROM posts 
         WHERE content ILIKE $1 AND visibility = 'public' LIMIT 5`,
        [`%${query}%`]
      ),
      db.manyOrNone(
        `SELECT 'job' as type, id, title as name FROM jobs 
         WHERE title ILIKE $1 LIMIT 5`,
        [`%${query}%`]
      )
    ]);

    res.json({ users, posts, jobs });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
