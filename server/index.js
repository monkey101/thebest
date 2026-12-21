const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config({ path: '.env.local' });
require('dotenv').config();
const connectDB = require('../api/_db');

const app = express();
const PORT = process.env.PORT || 3000;
// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

// Use the same read-only handlers locally and on Vercel.
for (const name of ['authors', 'years', 'playlists', 'playlists-by-author', 'search', 'autocomplete', 'participants']) {
  app.get('/api/' + name, require('../api/' + name));
}
app.post('/api/check-dupes', require('../api/check-dupes'));

// Get all playlists for a specific year
app.get('/api/playlists/:year', async (req, res) => {
  try {
    const { year } = req.params;
    const Track = await connectDB();
    const tracks = await Track.find({ year: year }).sort({ playlist: 1, trackNumber: 1 });
    
    // Group tracks by playlist
    const playlistsMap = {};
    tracks.forEach(track => {
      if (!playlistsMap[track.playlist]) {
        playlistsMap[track.playlist] = {
          playlist: track.playlist,
          playlistFolder: track.playlistFolder,
          author: track.author,
          year: track.year,
          tracks: []
        };
      }
      playlistsMap[track.playlist].tracks.push(track);
    });
    
    const playlists = Object.values(playlistsMap);
    res.json(playlists);
  } catch (error) {
    console.error('Error fetching playlists:', error);
    res.status(500).json({ error: 'Failed to fetch playlists' });
  }
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Serve index.html for any unmatched routes (SPA support)
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

// Export Express app for Vercel serverless API
module.exports = app;
module.exports.default = app;

// If running locally, start the server
if (require.main === module) {
  app.listen(PORT, '127.0.0.1', () => {
    console.log(`Server running on http://127.0.0.1:${PORT}`);
  });
}
