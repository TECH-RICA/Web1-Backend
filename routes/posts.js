const express = require('express');
const authMiddleware = require('../middleware/auth');
const db = require('../config/db');

const router = express.Router();

// Create post
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { content, image_urls, video_url, visibility } = req.body;

    const post = await db.one(
      `INSERT INTO posts (user_id, content, image_urls, video_url, visibility) 
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [req.user.id, content, image_urls || [], video_url, visibility || 'public']
    );

    res.status(201).json(post);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get feed
router.get('/feed', authMiddleware, async (req, res) => {
  try {
    const { limit = 10, offset = 0 } = req.query;

    const posts = await db.manyOrNone(
      `SELECT p.*, u.first_name, u.last_name, u.profile_picture_url, u.headline 
       FROM posts p 
       JOIN users u ON p.user_id = u.id 
       WHERE p.visibility = 'public' OR p.user_id = $1
       ORDER BY p.created_at DESC 
       LIMIT $2 OFFSET $3`,
      [req.user.id, limit, offset]
    );

    res.json(posts);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get all posts
router.get('/', async (req, res) => {
  try {
    const { limit = 10, offset = 0 } = req.query;

    const posts = await db.manyOrNone(
      `SELECT p.*, u.first_name, u.last_name, u.profile_picture_url, u.headline 
       FROM posts p 
       JOIN users u ON p.user_id = u.id 
       WHERE p.visibility = 'public'
       ORDER BY p.created_at DESC 
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );

    res.json(posts);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get trending topics
router.get('/trending/topics', async (req, res) => {
  try {
    const topics = await db.manyOrNone(
      `SELECT * FROM trending_topics ORDER BY discussion_count DESC LIMIT 5`
    );
    res.json(topics);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get post by ID
router.get('/:postId', async (req, res) => {
  try {
    const { postId } = req.params;

    const post = await db.oneOrNone(
      `SELECT p.*, u.first_name, u.last_name, u.profile_picture_url, u.headline 
       FROM posts p 
       JOIN users u ON p.user_id = u.id 
       WHERE p.id = $1`,
      [postId]
    );

    if (!post) return res.status(404).json({ error: 'Post not found' });

    res.json(post);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Like post
router.post('/:postId/like', authMiddleware, async (req, res) => {
  try {
    const { postId } = req.params;

    const like = await db.oneOrNone(
      `INSERT INTO post_likes (post_id, user_id) VALUES ($1, $2) 
       ON CONFLICT (post_id, user_id) DO NOTHING RETURNING *`,
      [postId, req.user.id]
    );

    if (like) {
      await db.none(
        `UPDATE posts SET likes_count = likes_count + 1 WHERE id = $1`,
        [postId]
      );
    }

    res.json({ message: 'Post liked' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Unlike post
router.delete('/:postId/like', authMiddleware, async (req, res) => {
  try {
    const { postId } = req.params;

    const result = await db.result(
      `DELETE FROM post_likes WHERE post_id = $1 AND user_id = $2`,
      [postId, req.user.id]
    );

    if (result.rowCount > 0) {
      await db.none(
        `UPDATE posts SET likes_count = GREATEST(likes_count - 1, 0) WHERE id = $1`,
        [postId]
      );
    }

    res.json({ message: 'Post unliked' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Add comment
router.post('/:postId/comments', authMiddleware, async (req, res) => {
  try {
    const { postId } = req.params;
    const { content } = req.body;

    const comment = await db.one(
      `INSERT INTO comments (post_id, user_id, content) 
       VALUES ($1, $2, $3) RETURNING *`,
      [postId, req.user.id, content]
    );

    await db.none(
      `UPDATE posts SET comments_count = comments_count + 1 WHERE id = $1`,
      [postId]
    );

    res.status(201).json(comment);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get comments
router.get('/:postId/comments', async (req, res) => {
  try {
    const { postId } = req.params;

    const comments = await db.manyOrNone(
      `SELECT c.*, u.first_name, u.last_name, u.profile_picture_url 
       FROM comments c 
       JOIN users u ON c.user_id = u.id 
       WHERE c.post_id = $1 AND c.is_deleted = false
       ORDER BY c.created_at ASC`,
      [postId]
    );

    res.json(comments);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete post
router.delete('/:postId', authMiddleware, async (req, res) => {
  try {
    const { postId } = req.params;

    const post = await db.oneOrNone(
      `SELECT * FROM posts WHERE id = $1`,
      [postId]
    );

    if (!post) return res.status(404).json({ error: 'Post not found' });
    if (post.user_id !== req.user.id) return res.status(403).json({ error: 'Unauthorized' });

    await db.none(
      `UPDATE posts SET is_deleted = true WHERE id = $1`,
      [postId]
    );

    res.json({ message: 'Post deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
