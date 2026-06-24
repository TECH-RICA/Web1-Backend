const express = require('express');
const multer = require('multer');
const cloudinary = require('cloudinary').v2;
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const authMiddleware = require('../middleware/auth');

const router = express.Router();

// Cloudinary configuration is automatically picked up from process.env.CLOUDINARY_URL

const storage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: async (req, file) => {
    let resource_type = 'auto';
    if (file.mimetype.startsWith('video/')) {
      resource_type = 'video';
    } else if (file.mimetype.startsWith('image/')) {
      resource_type = 'image';
    } else {
      resource_type = 'raw';
    }

    return {
      folder: 'techsphere_uploads',
      resource_type: resource_type,
      // Allow general formats, user requested no restrictions, but cloudinary needs 'raw' for non-media
    };
  },
});

const upload = multer({ storage: storage });

// POST /api/upload
router.post('/', authMiddleware, upload.array('media', 10), (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: 'No files uploaded' });
    }

    const urls = req.files.map(file => file.path);
    res.status(200).json({ urls });
  } catch (err) {
    console.error('Upload Error:', err);
    res.status(500).json({ error: 'File upload failed' });
  }
});

module.exports = router;
