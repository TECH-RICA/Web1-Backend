const express = require('express');
const authMiddleware = require('../middleware/auth');
const db = require('../config/db');

const router = express.Router();

// Create article
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { title, content, featured_image_url, is_published } = req.body;

    const article = await db.one(
      `INSERT INTO articles (user_id, title, content, featured_image_url, is_published, published_at) 
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [req.user.id, title, content, featured_image_url, is_published || false, is_published ? new Date() : null]
    );

    res.status(201).json(article);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get all published articles
router.get('/', async (req, res) => {
  try {
    const { limit = 10, offset = 0 } = req.query;

    const articles = await db.manyOrNone(
      `SELECT a.*, u.first_name, u.last_name, u.profile_picture_url 
       FROM articles a 
       JOIN users u ON a.user_id = u.id 
       WHERE a.is_published = true AND a.is_deleted = false
       ORDER BY a.published_at DESC 
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );

    res.json(articles);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get article by ID
router.get('/:articleId', async (req, res) => {
  try {
    const { articleId } = req.params;

    const article = await db.oneOrNone(
      `SELECT a.*, u.first_name, u.last_name, u.profile_picture_url 
       FROM articles a 
       JOIN users u ON a.user_id = u.id 
       WHERE a.id = $1`,
      [articleId]
    );

    if (!article) return res.status(404).json({ error: 'Article not found' });

    // Increment views
    await db.none(
      `UPDATE articles SET views_count = views_count + 1 WHERE id = $1`,
      [articleId]
    );

    res.json(article);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update article
router.put('/:articleId', authMiddleware, async (req, res) => {
  try {
    const { articleId } = req.params;
    const { title, content, featured_image_url, is_published } = req.body;

    const article = await db.oneOrNone(
      `SELECT * FROM articles WHERE id = $1`,
      [articleId]
    );

    if (!article) return res.status(404).json({ error: 'Article not found' });
    if (article.user_id !== req.user.id) return res.status(403).json({ error: 'Unauthorized' });

    const updated = await db.one(
      `UPDATE articles SET title = $1, content = $2, featured_image_url = $3, is_published = $4, 
       published_at = CASE WHEN $4 = true THEN CURRENT_TIMESTAMP ELSE published_at END
       WHERE id = $5 RETURNING *`,
      [title, content, featured_image_url, is_published, articleId]
    );

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Add article comment
router.post('/:articleId/comments', authMiddleware, async (req, res) => {
  try {
    const { articleId } = req.params;
    const { content } = req.body;

    const comment = await db.one(
      `INSERT INTO article_comments (article_id, user_id, content) 
       VALUES ($1, $2, $3) RETURNING *`,
      [articleId, req.user.id, content]
    );

    await db.none(
      `UPDATE articles SET comments_count = comments_count + 1 WHERE id = $1`,
      [articleId]
    );

    res.status(201).json(comment);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get article comments
router.get('/:articleId/comments', async (req, res) => {
  try {
    const { articleId } = req.params;

    const comments = await db.manyOrNone(
      `SELECT ac.*, u.first_name, u.last_name, u.profile_picture_url 
       FROM article_comments ac 
       JOIN users u ON ac.user_id = u.id 
       WHERE ac.article_id = $1 AND ac.is_deleted = false
       ORDER BY ac.created_at ASC`,
      [articleId]
    );

    res.json(comments);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
