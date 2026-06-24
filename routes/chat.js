const express = require('express');
const authMiddleware = require('../middleware/auth');
const db = require('../config/db');

const router = express.Router();

// Get all public chat rooms (explore view)
router.get('/rooms', authMiddleware, async (req, res) => {
  try {
    const rooms = await db.manyOrNone(
      `SELECT r.*, 
              u.first_name as owner_first_name, u.last_name as owner_last_name,
              (SELECT COUNT(DISTINCT sender_id) FROM chat_room_messages m WHERE m.room_id = r.id AND m.created_at >= CURRENT_TIMESTAMP - INTERVAL '2 hours') as active_users,
              (SELECT m.content FROM chat_room_messages m WHERE m.room_id = r.id ORDER BY m.created_at DESC LIMIT 1) as last_message,
              (SELECT m.created_at FROM chat_room_messages m WHERE m.room_id = r.id ORDER BY m.created_at DESC LIMIT 1) as last_message_at,
              (SELECT us.first_name FROM chat_room_messages m JOIN users us ON m.sender_id = us.id WHERE m.room_id = r.id ORDER BY m.created_at DESC LIMIT 1) as last_message_sender
       FROM chat_rooms r
       LEFT JOIN users u ON r.owner_id = u.id
       ORDER BY last_message_at DESC NULLS LAST, r.created_at DESC`
    );

    res.json(rooms);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create a new public chat room
router.post('/rooms', authMiddleware, async (req, res) => {
  try {
    const { name, description, tags } = req.body;

    if (!name) {
      return res.status(400).json({ error: 'Room name is required' });
    }

    let processedTags = [];
    if (tags) {
      processedTags = (Array.isArray(tags) ? tags : tags.split(','))
        .map(t => t.trim().toLowerCase())
        .filter(t => t.length > 0);
    }

    const room = await db.one(
      `INSERT INTO chat_rooms (name, description, tags, owner_id)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [name, description, processedTags, req.user.id]
    );

    res.status(201).json(room);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get chat room details (including active users lists)
router.get('/rooms/:roomId', authMiddleware, async (req, res) => {
  try {
    const { roomId } = req.params;

    const room = await db.oneOrNone(
      `SELECT r.*, u.first_name as owner_first_name, u.last_name as owner_last_name
       FROM chat_rooms r
       LEFT JOIN users u ON r.owner_id = u.id
       WHERE r.id = $1`,
      [roomId]
    );

    if (!room) {
      return res.status(404).json({ error: 'Chat room not found' });
    }

    // Get active users list in this room (sent message in last 2 hours)
    const activeUsersList = await db.manyOrNone(
      `SELECT DISTINCT u.id, u.first_name, u.last_name, u.profile_picture_url, u.headline
       FROM chat_room_messages m
       JOIN users u ON m.sender_id = u.id
       WHERE m.room_id = $1 AND m.created_at >= CURRENT_TIMESTAMP - INTERVAL '2 hours'
       LIMIT 30`,
      [roomId]
    );

    // Get starred messages in this room
    const starredMessages = await db.manyOrNone(
      `SELECT m.*, u.first_name, u.last_name, u.profile_picture_url,
              (SELECT COUNT(*) FROM chat_room_stars s WHERE s.message_id = m.id) as star_count
       FROM chat_room_messages m
       JOIN users u ON m.sender_id = u.id
       WHERE m.room_id = $1 AND EXISTS (SELECT 1 FROM chat_room_stars s WHERE s.message_id = m.id)
       ORDER BY star_count DESC, m.created_at DESC
       LIMIT 20`,
      [roomId]
    );

    res.json({
      room,
      activeUsers: activeUsersList,
      starredMessages
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get chat room messages
router.get('/rooms/:roomId/messages', authMiddleware, async (req, res) => {
  try {
    const { roomId } = req.params;
    const { limit = 50, offset = 0 } = req.query;

    const messages = await db.manyOrNone(
      `SELECT m.*, u.first_name, u.last_name, u.profile_picture_url,
              (SELECT COUNT(*) FROM chat_room_stars s WHERE s.message_id = m.id) as star_count,
              EXISTS(SELECT 1 FROM chat_room_stars s WHERE s.message_id = m.id AND s.user_id = $2) as is_starred
       FROM chat_room_messages m
       JOIN users u ON m.sender_id = u.id
       WHERE m.room_id = $1
       ORDER BY m.created_at DESC
       LIMIT $3 OFFSET $4`,
      [roomId, req.user.id, parseInt(limit), parseInt(offset)]
    );

    // Stack overflow displays chronologically, so reverse the fetched recent messages
    res.json(messages.reverse());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Post message in chat room
router.post('/rooms/:roomId/messages', authMiddleware, async (req, res) => {
  try {
    const { roomId } = req.params;
    const { content } = req.body;

    if (!content) {
      return res.status(400).json({ error: 'Message content is required' });
    }

    const room = await db.oneOrNone('SELECT id FROM chat_rooms WHERE id = $1', [roomId]);
    if (!room) {
      return res.status(404).json({ error: 'Chat room not found' });
    }

    const message = await db.one(
      `INSERT INTO chat_room_messages (room_id, sender_id, content)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [roomId, req.user.id, content]
    );

    // Update room's updated_at
    await db.none(`UPDATE chat_rooms SET updated_at = CURRENT_TIMESTAMP WHERE id = $1`, [roomId]);

    // Fetch sender info
    const sender = await db.one(
      `SELECT first_name, last_name, profile_picture_url FROM users WHERE id = $1`,
      [req.user.id]
    );

    res.status(201).json({
      ...message,
      first_name: sender.first_name,
      last_name: sender.last_name,
      profile_picture_url: sender.profile_picture_url,
      star_count: 0,
      is_starred: false
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Star/unstar a chat room message
router.post('/messages/:messageId/star', authMiddleware, async (req, res) => {
  try {
    const { messageId } = req.params;

    const message = await db.oneOrNone('SELECT id FROM chat_room_messages WHERE id = $1', [messageId]);
    if (!message) {
      return res.status(404).json({ error: 'Message not found' });
    }

    const existingStar = await db.oneOrNone(
      `SELECT id FROM chat_room_stars WHERE message_id = $1 AND user_id = $2`,
      [messageId, req.user.id]
    );

    let isStarred = false;
    if (existingStar) {
      await db.none(`DELETE FROM chat_room_stars WHERE id = $1`, [existingStar.id]);
    } else {
      await db.none(
        `INSERT INTO chat_room_stars (message_id, user_id) VALUES ($1, $2)`,
        [messageId, req.user.id]
      );
      isStarred = true;
    }

    const count = await db.one(
      `SELECT COUNT(*) FROM chat_room_stars WHERE message_id = $1`,
      [messageId]
    );

    res.json({
      star_count: parseInt(count.count),
      is_starred: isStarred
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
