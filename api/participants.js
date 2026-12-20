const connectDB = require('./_db');
const { profile, narrative } = require('../lib/participant');

module.exports = async (req, res) => {
  const { author, summary } = req.query;
  if (req.method !== 'GET') return res.status(405).end();
  if (author !== undefined && (typeof author !== 'string' || !author.trim())) return res.status(400).json({error: 'Select a participant'});
  res.setHeader('Cache-Control', 'no-store');
  try {
    const Track = await connectDB();
    const rows = await Track.find(author ? { author } : {}, 'year author artist genre playlist playlistFolder -_id')
      .sort({ year: 1, playlist: 1, trackNumber: 1, _id: 1 }).lean();
    if (!rows.length) return res.status(404).json({error:'Participant not found'});
    const data = profile(author, rows);
    if (summary === 'ai') return res.json({ summary: await narrative(data.facts) });
    return res.json({ ...data, aiEnabled: Boolean(process.env.OPENAI_API_KEY) });
  } catch (error) {
    console.error('Participant profile unavailable', error.name);
    res.status(500).json({error:'Unable to load participant'});
  }
};
