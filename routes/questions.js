const express = require('express');
const authMiddleware = require('../middleware/auth');
const db = require('../config/db');

const router = express.Router();

// Get all questions (with filters and search)
router.get('/', async (req, res) => {
  try {
    const { tab = 'newest', q = '', tag = '', limit = 15, offset = 0 } = req.query;

    let queryParams = [];
    let whereClauses = [];

    // Tag filtering
    if (tag) {
      queryParams.push(tag);
      whereClauses.push(`$${queryParams.length} = ANY(q.tags)`);
    }

    // Text search
    if (q) {
      // Stack overflow search style: check if tag search like "[reactjs]"
      const tagMatches = q.match(/\[([^\]]+)\]/g);
      let textQuery = q;

      if (tagMatches) {
        tagMatches.forEach(match => {
          const tagName = match.slice(1, -1);
          queryParams.push(tagName);
          whereClauses.push(`$${queryParams.length} = ANY(q.tags)`);
          textQuery = textQuery.replace(match, '');
        });
      }

      textQuery = textQuery.trim();
      if (textQuery) {
        queryParams.push(`%${textQuery}%`);
        whereClauses.push(`(q.title ILIKE $${queryParams.length} OR q.content ILIKE $${queryParams.length})`);
      }
    }

    let orderClause = 'q.created_at DESC';
    if (tab === 'votes') {
      orderClause = 'q.votes_count DESC, q.created_at DESC';
    } else if (tab === 'unanswered') {
      // Where count of answers = 0
      whereClauses.push(`(SELECT COUNT(*) FROM answers a WHERE a.question_id = q.id) = 0`);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    queryParams.push(parseInt(limit));
    const limitIndex = queryParams.length;
    queryParams.push(parseInt(offset));
    const offsetIndex = queryParams.length;

    const questions = await db.manyOrNone(
      `SELECT q.*, 
              u.first_name, u.last_name, u.profile_picture_url, u.headline,
              (SELECT COUNT(*) FROM answers a WHERE a.question_id = q.id) as answers_count,
              EXISTS(SELECT 1 FROM answers a WHERE a.question_id = q.id AND a.is_accepted = true) as has_accepted_answer
       FROM questions q
       JOIN users u ON q.user_id = u.id
       ${whereSql}
       ORDER BY ${orderClause}
       LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
      queryParams
    );

    // Get total count for pagination
    const countParams = queryParams.slice(0, -2);
    const countSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
    const totalCount = await db.one(
      `SELECT COUNT(*) FROM questions q ${countSql}`,
      countParams
    );

    res.json({
      questions,
      totalCount: parseInt(totalCount.count)
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create question
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { title, content, tags } = req.body;

    if (!title || !content) {
      return res.status(400).json({ error: 'Title and content are required' });
    }

    // Process tags: array of strings, lowercase, trimmed
    let processedTags = [];
    if (tags) {
      processedTags = (Array.isArray(tags) ? tags : tags.split(','))
        .map(t => t.trim().toLowerCase())
        .filter(t => t.length > 0);
    }

    const question = await db.one(
      `INSERT INTO questions (user_id, title, content, tags)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [req.user.id, title, content, processedTags]
    );

    res.status(201).json(question);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get specific question details
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    // Optional auth header to see if current user has voted
    const authHeader = req.headers.authorization;
    let userId = null;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const jwt = require('jsonwebtoken');
        const token = authHeader.split(' ')[1];
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');
        userId = decoded.id;
      } catch (e) {
        // Ignore auth error for public details fetch
      }
    }

    // Increment views
    await db.none(`UPDATE questions SET views_count = views_count + 1 WHERE id = $1`, [id]);

    // Fetch question
    const question = await db.oneOrNone(
      `SELECT q.*, u.first_name, u.last_name, u.profile_picture_url, u.headline
       FROM questions q
       JOIN users u ON q.user_id = u.id
       WHERE q.id = $1`,
      [id]
    );

    if (!question) {
      return res.status(404).json({ error: 'Question not found' });
    }

    // Fetch user vote on question if authenticated
    let userQuestionVote = 0;
    if (userId) {
      const vote = await db.oneOrNone(
        `SELECT vote_value FROM question_votes WHERE user_id = $1 AND question_id = $2`,
        [userId, id]
      );
      if (vote) userQuestionVote = vote.vote_value;
    }

    // Fetch answers
    const answers = await db.manyOrNone(
      `SELECT a.*, u.first_name, u.last_name, u.profile_picture_url, u.headline,
              (SELECT vote_value FROM answer_votes av WHERE av.user_id = $2 AND av.answer_id = a.id) as user_vote
       FROM answers a
       JOIN users u ON a.user_id = u.id
       WHERE a.question_id = $1
       ORDER BY a.is_accepted DESC, a.votes_count DESC, a.created_at ASC`,
      [id, userId || -1]
    );

    res.json({
      question,
      userQuestionVote,
      answers: answers.map(a => ({
        ...a,
        user_vote: a.user_vote || 0
      }))
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Vote on question
router.post('/:id/vote', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { vote_value } = req.body; // 1 or -1

    if (![1, -1].includes(vote_value)) {
      return res.status(400).json({ error: 'Invalid vote value' });
    }

    const question = await db.oneOrNone('SELECT user_id FROM questions WHERE id = $1', [id]);
    if (!question) {
      return res.status(404).json({ error: 'Question not found' });
    }

    if (question.user_id === req.user.id) {
      return res.status(400).json({ error: 'You cannot vote on your own question' });
    }

    // Check existing vote
    const existingVote = await db.oneOrNone(
      `SELECT id, vote_value FROM question_votes WHERE user_id = $1 AND question_id = $2`,
      [req.user.id, id]
    );

    if (existingVote) {
      if (existingVote.vote_value === vote_value) {
        // Cancel vote
        await db.none(`DELETE FROM question_votes WHERE id = $1`, [existingVote.id]);
      } else {
        // Toggle vote
        await db.none(`UPDATE question_votes SET vote_value = $1 WHERE id = $2`, [vote_value, existingVote.id]);
      }
    } else {
      // New vote
      await db.none(
        `INSERT INTO question_votes (user_id, question_id, vote_value) VALUES ($1, $2, $3)`,
        [req.user.id, id, vote_value]
      );
    }

    // Update aggregated votes count
    const votesSum = await db.one(
      `SELECT COALESCE(SUM(vote_value), 0) as total FROM question_votes WHERE question_id = $1`,
      [id]
    );

    await db.none(`UPDATE questions SET votes_count = $1 WHERE id = $2`, [parseInt(votesSum.total), id]);

    res.json({ votes_count: parseInt(votesSum.total) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Submit answer to question
router.post('/:id/answers', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { content } = req.body;

    if (!content) {
      return res.status(400).json({ error: 'Answer content is required' });
    }

    const question = await db.oneOrNone('SELECT id FROM questions WHERE id = $1', [id]);
    if (!question) {
      return res.status(404).json({ error: 'Question not found' });
    }

    const answer = await db.one(
      `INSERT INTO answers (question_id, user_id, content)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [id, req.user.id, content]
    );

    // Fetch user details to append
    const userDetails = await db.one(
      `SELECT first_name, last_name, profile_picture_url, headline FROM users WHERE id = $1`,
      [req.user.id]
    );

    res.status(201).json({
      ...answer,
      first_name: userDetails.first_name,
      last_name: userDetails.last_name,
      profile_picture_url: userDetails.profile_picture_url,
      headline: userDetails.headline,
      user_vote: 0
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Vote on answer
router.post('/answers/:answerId/vote', authMiddleware, async (req, res) => {
  try {
    const { answerId } = req.params;
    const { vote_value } = req.body; // 1 or -1

    if (![1, -1].includes(vote_value)) {
      return res.status(400).json({ error: 'Invalid vote value' });
    }

    const answer = await db.oneOrNone('SELECT user_id, question_id FROM answers WHERE id = $1', [answerId]);
    if (!answer) {
      return res.status(404).json({ error: 'Answer not found' });
    }

    if (answer.user_id === req.user.id) {
      return res.status(400).json({ error: 'You cannot vote on your own answer' });
    }

    // Check existing vote
    const existingVote = await db.oneOrNone(
      `SELECT id, vote_value FROM answer_votes WHERE user_id = $1 AND answer_id = $2`,
      [req.user.id, answerId]
    );

    if (existingVote) {
      if (existingVote.vote_value === vote_value) {
        // Cancel vote
        await db.none(`DELETE FROM answer_votes WHERE id = $1`, [existingVote.id]);
      } else {
        // Toggle vote
        await db.none(`UPDATE answer_votes SET vote_value = $1 WHERE id = $2`, [vote_value, existingVote.id]);
      }
    } else {
      // New vote
      await db.none(
        `INSERT INTO answer_votes (user_id, answer_id, vote_value) VALUES ($1, $2, $3)`,
        [req.user.id, answerId, vote_value]
      );
    }

    // Update aggregated votes count
    const votesSum = await db.one(
      `SELECT COALESCE(SUM(vote_value), 0) as total FROM answer_votes WHERE answer_id = $1`,
      [answerId]
    );

    await db.none(`UPDATE answers SET votes_count = $1 WHERE id = $2`, [parseInt(votesSum.total), answerId]);

    res.json({ votes_count: parseInt(votesSum.total) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Accept answer (only question owner)
router.post('/answers/:answerId/accept', authMiddleware, async (req, res) => {
  try {
    const { answerId } = req.params;

    const answer = await db.oneOrNone(
      `SELECT a.*, q.user_id as question_owner_id
       FROM answers a
       JOIN questions q ON a.question_id = q.id
       WHERE a.id = $1`,
      [answerId]
    );

    if (!answer) {
      return res.status(404).json({ error: 'Answer not found' });
    }

    if (answer.question_owner_id !== req.user.id) {
      return res.status(403).json({ error: 'Only the question author can accept answers' });
    }

    const newAcceptStatus = !answer.is_accepted;

    if (newAcceptStatus) {
      // Set all other answers for this question to unaccepted
      await db.none(`UPDATE answers SET is_accepted = false WHERE question_id = $1`, [answer.question_id]);
    }

    // Toggle accept status
    await db.none(`UPDATE answers SET is_accepted = $1 WHERE id = $2`, [newAcceptStatus, answerId]);

    res.json({ is_accepted: newAcceptStatus });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
