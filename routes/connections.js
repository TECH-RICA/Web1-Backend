const express = require('express');
const authMiddleware = require('../middleware/auth');
const db = require('../config/db');

const router = express.Router();

// Send connection request
router.post('/request', authMiddleware, async (req, res) => {
  try {
    const { connected_user_id } = req.body;

    if (req.user.id === connected_user_id) {
      return res.status(400).json({ error: 'Cannot connect with yourself' });
    }

    const connection = await db.one(
      `INSERT INTO connections (user_id, connected_user_id, status) 
       VALUES ($1, $2, 'pending') 
       ON CONFLICT (user_id, connected_user_id) DO UPDATE SET status = 'pending'
       RETURNING *`,
      [req.user.id, connected_user_id]
    );

    // Create notification
    await db.none(
      `INSERT INTO notifications (user_id, from_user_id, type, title, description) 
       VALUES ($1, $2, 'connection_request', 'New Connection Request', $3)`,
      [connected_user_id, req.user.id, `${req.user.first_name} sent you a connection request`]
    );

    res.status(201).json(connection);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Accept connection request
router.post('/:connectionId/accept', authMiddleware, async (req, res) => {
  try {
    const { connectionId } = req.params;

    const connection = await db.oneOrNone(
      `SELECT * FROM connections WHERE id = $1`,
      [connectionId]
    );

    if (!connection) return res.status(404).json({ error: 'Connection not found' });
    if (connection.connected_user_id !== req.user.id) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    await db.none(
      `UPDATE connections SET status = 'accepted', accepted_at = CURRENT_TIMESTAMP WHERE id = $1`,
      [connectionId]
    );

    // Update connection counts
    await db.none(
      `UPDATE profiles SET connections_count = connections_count + 1 WHERE user_id = $1 OR user_id = $2`,
      [connection.user_id, connection.connected_user_id]
    );

    res.json({ message: 'Connection accepted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get user connections
router.get('/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const { limit = 20, offset = 0 } = req.query;

    const connections = await db.manyOrNone(
      `SELECT u.*, c.status, c.accepted_at FROM connections c 
       JOIN users u ON (c.user_id = u.id OR c.connected_user_id = u.id)
       WHERE (c.user_id = $1 OR c.connected_user_id = $1) AND c.status = 'accepted'
       AND u.id != $1
       LIMIT $2 OFFSET $3`,
      [userId, limit, offset]
    );

    res.json(connections);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get pending requests
router.get('/user/pending', authMiddleware, async (req, res) => {
  try {
    const requests = await db.manyOrNone(
      `SELECT c.*, u.first_name, u.last_name, u.profile_picture_url, u.headline 
       FROM connections c 
       JOIN users u ON c.user_id = u.id 
       WHERE c.connected_user_id = $1 AND c.status = 'pending'`,
      [req.user.id]
    );

    res.json(requests);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Reject connection request
router.post('/:connectionId/reject', authMiddleware, async (req, res) => {
  try {
    const { connectionId } = req.params;

    const connection = await db.oneOrNone(
      `SELECT * FROM connections WHERE id = $1`,
      [connectionId]
    );

    if (!connection) return res.status(404).json({ error: 'Connection not found' });
    if (connection.connected_user_id !== req.user.id) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    await db.none(
      `UPDATE connections SET status = 'rejected' WHERE id = $1`,
      [connectionId]
    );

    res.json({ message: 'Connection rejected' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
