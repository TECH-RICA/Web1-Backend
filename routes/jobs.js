const express = require('express');
const authMiddleware = require('../middleware/auth');
const db = require('../config/db');

const router = express.Router();

// Create job listing
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { title, description, location, employment_type, experience_level, salary_min, salary_max, skills_required } = req.body;

    const job = await db.one(
      `INSERT INTO jobs (title, description, location, employment_type, experience_level, salary_min, salary_max, skills_required, posted_by_user_id) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [title, description, location, employment_type, experience_level, salary_min, salary_max, skills_required || [], req.user.id]
    );

    res.status(201).json(job);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get all jobs
router.get('/', async (req, res) => {
  try {
    const { limit = 10, offset = 0, location, experience_level } = req.query;

    let query = `SELECT j.*, u.first_name, u.last_name FROM jobs j JOIN users u ON j.posted_by_user_id = u.id WHERE j.is_active = true`;
    const params = [];

    if (location) {
      params.push(`%${location}%`);
      query += ` AND j.location ILIKE $${params.length}`;
    }

    if (experience_level) {
      params.push(experience_level);
      query += ` AND j.experience_level = $${params.length}`;
    }

    params.push(limit);
    query += ` ORDER BY j.created_at DESC LIMIT $${params.length}`;
    params.push(offset);
    query += ` OFFSET $${params.length}`;

    const jobs = await db.manyOrNone(query, params);

    res.json(jobs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get job by ID
router.get('/:jobId', async (req, res) => {
  try {
    const { jobId } = req.params;

    const job = await db.oneOrNone(
      `SELECT j.*, u.first_name, u.last_name FROM jobs j JOIN users u ON j.posted_by_user_id = u.id WHERE j.id = $1`,
      [jobId]
    );

    if (!job) return res.status(404).json({ error: 'Job not found' });

    res.json(job);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Apply for job
router.post('/:jobId/apply', authMiddleware, async (req, res) => {
  try {
    const { jobId } = req.params;
    const { resume_url, cover_letter } = req.body;

    const application = await db.one(
      `INSERT INTO job_applications (job_id, user_id, resume_url, cover_letter) 
       VALUES ($1, $2, $3, $4) 
       ON CONFLICT (job_id, user_id) DO UPDATE SET status = 'applied'
       RETURNING *`,
      [jobId, req.user.id, resume_url, cover_letter]
    );

    res.status(201).json(application);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get applications for job
router.get('/:jobId/applications', authMiddleware, async (req, res) => {
  try {
    const { jobId } = req.params;

    const job = await db.oneOrNone(`SELECT posted_by_user_id FROM jobs WHERE id = $1`, [jobId]);
    if (!job || job.posted_by_user_id !== req.user.id) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const applications = await db.manyOrNone(
      `SELECT ja.*, u.first_name, u.last_name, u.email FROM job_applications ja 
       JOIN users u ON ja.user_id = u.id WHERE ja.job_id = $1`,
      [jobId]
    );

    res.json(applications);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
