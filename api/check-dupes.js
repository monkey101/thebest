const connectDB = require('./_db');
const { checkDupes } = require('../lib/check-dupes');
const { playlistIdFromInput, fetchSpotifyPlaylist, SpotifyError } = require('../lib/spotify-playlist');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).end();
  }

  const id = playlistIdFromInput(req.body?.playlist);
  if (!id) return res.status(400).json({ error: 'Enter a Spotify playlist URI or share link.' });

  try {
    const { entries, ...playlist } = await fetchSpotifyPlaylist(id);
    let archive = [];
    if (entries.some(Boolean)) {
      const Track = await connectDB();
      archive = Track.find({}, 'track artist album duration time spotifyTrackId isrc year author playlist playlistFolder -_id')
        .maxTimeMS(10000).lean().cursor();
    }
    const tracks = await checkDupes(entries, archive);
    return res.json({ playlist, tracks });
  } catch (error) {
    if (error instanceof SpotifyError) {
      if (error.retryAfter) res.setHeader('Retry-After', error.retryAfter);
      return res.status(error.status).json({ error: error.message });
    }
    if (error.name === 'TimeoutError') {
      return res.status(504).json({ error: 'Spotify took too long to respond. Try again shortly.' });
    }
    console.error('Playlist duplicate check failed', error.name);
    return res.status(500).json({ error: 'Unable to check this playlist right now.' });
  }
};
