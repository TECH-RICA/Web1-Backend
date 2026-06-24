const express = require('express');
const authMiddleware = require('../middleware/auth');
const db = require('../config/db');

const router = express.Router();

// Get or create conversation
router.post('/conversations', authMiddleware, async (req, res) => {
  try {
    const { participant_id } = req.body;

    let conversation = await db.oneOrNone(
      `SELECT c.id FROM conversations c 
       JOIN conversation_participants cp1 ON c.id = cp1.conversation_id 
       JOIN conversation_participants cp2 ON c.id = cp2.conversation_id 
       WHERE (cp1.user_id = $1 AND cp2.user_id = $2)`,
      [req.user.id, participant_id]
    );

    if (!conversation) {
      conversation = await db.one(
        `INSERT INTO conversations DEFAULT VALUES RETURNING id`
      );

      await db.none(
        `INSERT INTO conversation_participants (conversation_id, user_id) VALUES ($1, $2), ($1, $3)`,
        [conversation.id, req.user.id, participant_id]
      );
    }

    res.json(conversation);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get user conversations
router.get('/conversations', authMiddleware, async (req, res) => {
  try {
    const conversations = await db.manyOrNone(
      `SELECT c.id, c.updated_at,
              u.id as participant_id, u.first_name, u.last_name, u.profile_picture_url, u.headline,
              (SELECT m.content FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) as last_message,
              (SELECT m.created_at FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) as last_message_at
       FROM conversations c 
       JOIN conversation_participants cp1 ON c.id = cp1.conversation_id 
       JOIN conversation_participants cp2 ON c.id = cp2.conversation_id 
       JOIN users u ON cp2.user_id = u.id
       WHERE cp1.user_id = $1 AND cp2.user_id != $1
       ORDER BY COALESCE((SELECT m.created_at FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1), c.updated_at) DESC`,
      [req.user.id]
    );

    res.json(conversations);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Send message
router.post('/send', authMiddleware, async (req, res) => {
  try {
    const { conversation_id, content, attachment_url } = req.body;

    const message = await db.one(
      `INSERT INTO messages (conversation_id, sender_id, content, attachment_url) 
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [conversation_id, req.user.id, content, attachment_url]
    );

    // Update conversation updated_at
    await db.none(
      `UPDATE conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = $1`,
      [conversation_id]
    );

    res.status(201).json(message);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get messages
router.get('/:conversationId/messages', authMiddleware, async (req, res) => {
  try {
    const { conversationId } = req.params;
    const { limit = 50, offset = 0 } = req.query;

    const messages = await db.manyOrNone(
      `SELECT m.*, u.first_name, u.last_name, u.profile_picture_url 
       FROM messages m 
       JOIN users u ON m.sender_id = u.id 
       WHERE m.conversation_id = $1 
       ORDER BY m.created_at DESC 
       LIMIT $2 OFFSET $3`,
      [conversationId, limit, offset]
    );

    // Mark as read
    await db.none(
      `UPDATE messages SET is_read = true 
       WHERE conversation_id = $1 AND sender_id != $2`,
      [conversationId, req.user.id]
    );

    res.json(messages.reverse());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
