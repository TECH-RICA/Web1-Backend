const express = require('express');
const authMiddleware = require('../middleware/auth');
const db = require('../config/db');

const router = express.Router();

// Get notifications
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { limit = 20, offset = 0 } = req.query;

    const notifications = await db.manyOrNone(
      `SELECT n.*, u.first_name, u.last_name, u.profile_picture_url 
       FROM notifications n 
       LEFT JOIN users u ON n.from_user_id = u.id 
       WHERE n.user_id = $1 
       ORDER BY n.created_at DESC 
       LIMIT $2 OFFSET $3`,
      [req.user.id, limit, offset]
    );

    res.json(notifications);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Mark as read
router.put('/:notificationId/read', authMiddleware, async (req, res) => {
  try {
    const { notificationId } = req.params;

    await db.none(
      `UPDATE notifications SET is_read = true WHERE id = $1 AND user_id = $2`,
      [notificationId, req.user.id]
    );

    res.json({ message: 'Notification marked as read' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Mark all as read
router.put('/mark-all/read', authMiddleware, async (req, res) => {
  try {
    await db.none(
      `UPDATE notifications SET is_read = true WHERE user_id = $1`,
      [req.user.id]
    );

    res.json({ message: 'All notifications marked as read' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
