const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = 3000;
const SECRET_KEY = 'your-secret-key-for-testing';

// Middleware
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static('uploads'));

// Ensure uploads directory exists
if (!fs.existsSync('uploads')) {
  fs.mkdirSync('uploads');
}

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/');
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({ storage: storage });

// In-memory databases
let users = [];
let media = [];
let userIdCounter = 1;
let mediaIdCounter = 1;

// Helper function to generate JWT token
const generateToken = (user) => {
  return jwt.sign(
    { user_id: user.user_id, username: user.username },
    SECRET_KEY,
    { expiresIn: '7d' }
  );
};

// Middleware to verify token
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ message: 'Access token required' });
  }

  jwt.verify(token, SECRET_KEY, (err, user) => {
    if (err) {
      return res.status(403).json({ message: 'Invalid or expired token' });
    }
    req.user = user;
    next();
  });
};

// ============================================
// USER ENDPOINTS
// ============================================

// POST /api/users - Register new user
app.post('/api/users', async (req, res) => {
  try {
    const { username, email, password } = req.body;

    // Check if username exists
    if (users.find(u => u.username === username)) {
      return res.status(400).json({ message: 'Username already taken' });
    }

    // Check if email exists
    if (users.find(u => u.email === email)) {
      return res.status(400).json({ message: 'Email already registered' });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    const newUser = {
      user_id: userIdCounter++,
      username,
      email,
      password: hashedPassword,
      created_at: new Date().toISOString()
    };

    users.push(newUser);

    const { password: _, ...userWithoutPassword } = newUser;
    res.status(201).json({
      message: 'User created successfully',
      user: userWithoutPassword
    });
  } catch (error) {
    res.status(500).json({ message: 'Error creating user', error: error.message });
  }
});

// GET /api/users/username/:username - Check username availability
app.get('/api/users/username/:username', (req, res) => {
  const { username } = req.params;
  const exists = users.find(u => u.username === username);
  res.json({ available: !exists });
});

// GET /api/users/email/:email - Check email availability
app.get('/api/users/email/:email', (req, res) => {
  const { email } = req.params;
  const exists = users.find(u => u.email === email);
  res.json({ available: !exists });
});

// ============================================
// AUTH ENDPOINTS
// ============================================

// POST /api/auth/login - Login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    const user = users.find(u => u.username === username);
    if (!user) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const token = generateToken(user);
    const { password: _, ...userWithoutPassword } = user;

    res.json({
      message: 'Login successful',
      token,
      user: userWithoutPassword
    });
  } catch (error) {
    res.status(500).json({ message: 'Error logging in', error: error.message });
  }
});

// GET /api/auth/me - Get current user
app.get('/api/auth/me', authenticateToken, (req, res) => {
  const user = users.find(u => u.user_id === req.user.user_id);
  if (!user) {
    return res.status(404).json({ message: 'User not found' });
  }

  const { password: _, ...userWithoutPassword } = user;
  res.json(userWithoutPassword);
});

// ============================================
// MEDIA ENDPOINTS
// ============================================

// GET /api/media - Get all media
app.get('/api/media', (req, res) => {
  const mediaWithOwners = media.map(m => {
    const user = users.find(u => u.user_id === m.user_id);
    return {
      ...m,
      username: user ? user.username : 'Unknown'
    };
  });
  res.json(mediaWithOwners);
});

// GET /api/media/user/:id - Get media by user
app.get('/api/media/user/:id', authenticateToken, (req, res) => {
  const userId = parseInt(req.params.id);
  const userMedia = media.filter(m => m.user_id === userId);
  
  const mediaWithOwners = userMedia.map(m => {
    const user = users.find(u => u.user_id === m.user_id);
    return {
      ...m,
      username: user ? user.username : 'Unknown'
    };
  });
  
  res.json(mediaWithOwners);
});

// POST /api/media/upload - Upload file
app.post('/api/media/upload', authenticateToken, upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: 'No file uploaded' });
  }

  res.json({
    message: 'File uploaded successfully',
    data: {
      filename: req.file.filename,
      media_type: req.file.mimetype,
      filesize: req.file.size
    }
  });
});

// POST /api/media - Save media metadata
app.post('/api/media', authenticateToken, (req, res) => {
  try {
    const { filename, title, description } = req.body;

    // Get file info
    const filePath = path.join(__dirname, 'uploads', filename);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ message: 'File not found' });
    }

    const stats = fs.statSync(filePath);
    const ext = path.extname(filename).toLowerCase();
    
    let media_type = 'application/octet-stream';
    if (['.jpg', '.jpeg', '.png', '.gif', '.webp'].includes(ext)) {
      media_type = 'image/' + ext.substring(1);
    } else if (['.mp4', '.mov', '.avi', '.webm'].includes(ext)) {
      media_type = 'video/' + ext.substring(1);
    }

    const newMedia = {
      media_id: mediaIdCounter++,
      user_id: req.user.user_id,
      filename,
      filesize: stats.size,
      media_type,
      title,
      description: description || null,
      created_at: new Date().toISOString(),
      thumbnail: null
    };

    media.push(newMedia);

    res.status(201).json({
      message: 'Media created successfully',
      media_id: newMedia.media_id
    });
  } catch (error) {
    res.status(500).json({ message: 'Error creating media', error: error.message });
  }
});

// PUT /api/media/:id - Update media
app.put('/api/media/:id', authenticateToken, (req, res) => {
  try {
    const mediaId = parseInt(req.params.id);
    const { title, description } = req.body;

    const mediaIndex = media.findIndex(m => m.media_id === mediaId);
    if (mediaIndex === -1) {
      return res.status(404).json({ message: 'Media not found' });
    }

    // Check if user owns the media
    if (media[mediaIndex].user_id !== req.user.user_id) {
      return res.status(403).json({ message: 'Not authorized to modify this media' });
    }

    media[mediaIndex].title = title;
    media[mediaIndex].description = description;

    res.json({ message: 'Media updated successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Error updating media', error: error.message });
  }
});

// DELETE /api/media/:id - Delete media
app.delete('/api/media/:id', authenticateToken, (req, res) => {
  try {
    const mediaId = parseInt(req.params.id);

    const mediaIndex = media.findIndex(m => m.media_id === mediaId);
    if (mediaIndex === -1) {
      return res.status(404).json({ message: 'Media not found' });
    }

    // Check if user owns the media
    if (media[mediaIndex].user_id !== req.user.user_id) {
      return res.status(403).json({ message: 'Not authorized to delete this media' });
    }

    // Delete file from filesystem
    const filename = media[mediaIndex].filename;
    const filePath = path.join(__dirname, 'uploads', filename);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    // Remove from database
    media.splice(mediaIndex, 1);

    res.json({ message: 'Media deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Error deleting media', error: error.message });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Mock Media Server running on http://localhost:${PORT}`);
  console.log(`📁 Uploads directory: ${path.join(__dirname, 'uploads')}`);
  console.log(`\n📋 Available endpoints:`);
  console.log(`   POST   /api/users - Register user`);
  console.log(`   POST   /api/auth/login - Login`);
  console.log(`   GET    /api/auth/me - Get current user`);
  console.log(`   GET    /api/media - Get all media`);
  console.log(`   POST   /api/media/upload - Upload file`);
  console.log(`   POST   /api/media - Create media`);
  console.log(`   PUT    /api/media/:id - Update media`);
  console.log(`   DELETE /api/media/:id - Delete media`);
  console.log(`\n✅ Server ready for testing!`);
});
