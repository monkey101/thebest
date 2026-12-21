# The Best AI - Music Playlist Database

A database-driven website to store and browse music playlists organized by year, with MongoDB full-text search functionality.

## Features

- **View playlists by year** - Browse all playlists created in a specific year
- **View playlists by author** - Browse all playlists filtered by author
- **View available years** - See which years have playlists
- **Full-text search** - Search for tracks using MongoDB's full-text search
- **Expandable track lists** - Playlists display the first 10 tracks with a clickable link to show/hide remaining tracks
- **Interactive track details** - Click on artist or album names to search for related tracks
- **Spotify integration** - Direct links to search for tracks on Spotify
- **Check Dupes** - Check a public Spotify playlist against the archive and see where each matching track appeared
- **Charts** - Charts, driven by MongoDB Atlas Charts, provide visualizations of data over time
- **Database-driven** - All data stored in MongoDB, read-only web interface
- **Vercel deployment** - Easily deploy to Vercel with serverless functions

## Project Structure

```
thebestai/
├── api/
│   ├── _db.js                 # MongoDB connection and schema helper
│   ├── years.js               # GET /api/years
│   ├── playlists.js           # GET /api/playlists?year=YYYY
│   ├── playlists-by-author.js # GET /api/playlists-by-author?author=NAME
│   ├── search.js              # GET /api/search?q=QUERY
│   └── health.js              # GET /api/health
├── public/
│   ├── index.html        # Main page
│   ├── style.css         # Styling
│   └── script.js         # Frontend logic
├── server/
│   └── index.js          # Express server (legacy, for reference)
├── package.json          # Dependencies
├── vercel.json           # Vercel configuration
├── .env.example          # Environment variables template
└── README.md             # This file
```

## Database Schema

The MongoDB `best` collection stores individual track documents with the following structure:

```json
{
  "_id": ObjectId,
  "year": "string",
  "playlistFolder": "string",
  "playlist": "string",
  "track": "string",
  "album": "string",
  "artist": "string",
  "albumArtist": "string",
  "duration": "number",
  "time": "string",
  "genre": "string",
  "trackNumber": "number",
  "author": "string"
}
```

**Example Document:**
```json
{
  "_id": "5c425c23d79687af85bc63c7",
  "year": "2007",
  "playlistFolder": "2007 - 50 Best Right Now",
  "playlist": "Alex's 50",
  "track": "Easy Listen' Blues",
  "album": "The Trio",
  "artist": "Oscar Peterson",
  "albumArtist": "",
  "duration": 466.8659973,
  "time": "7:46",
  "genre": "Jazz",
  "trackNumber": 3,
  "author": "Alex"
}
```

## Setup

### Local Development

1. Clone the repository
2. Copy `.env.example` to `.env` and configure MongoDB URI:
   ```bash
   cp .env.example .env
   ```
3. Install dependencies:
   ```bash
   npm install
   ```
4. Install Vercel CLI (if not already installed):
   ```bash
   npm install -g vercel
   ```
5. Start the development server with Vercel:
   ```bash
   vercel dev
   ```
   This runs the app with Vercel's serverless environment, recognizing the `api/` routes.
6. Open `http://localhost:3000` in your browser

**Note:** Use `vercel dev` for local testing, not `npm start`. The app uses Vercel serverless API routes (`api/` directory) for backend functionality.

### MongoDB Atlas Full-Text Search Setup

Ensure your MongoDB collection has a text index on the searchable fields. The text index definition can be found [here](indexDefinition.json)


## Deployment to Vercel

### Prerequisites
- Vercel account (https://vercel.com)
- GitHub repository with this code
- MongoDB Atlas URI (or other MongoDB instance with network access)

### Deployment Steps

1. **Push to GitHub**
   ```bash
   git init
   git add .
   git commit -m "Initial commit"
   git remote add origin <your-repo-url>
   git push -u origin main
   ```

2. **Import to Vercel**
   - Go to https://vercel.com/new
   - Select "Import Git Repository"
   - Choose your repository
   - Click "Import"

3. **Configure Environment Variables**
   - In Vercel project settings, go to "Environment Variables"
   - Add `MONGODB_URI` with your MongoDB connection string
   - Add `PORT` (optional, defaults to 3000)
   - Redeploy after adding variables

4. **Enable Serverless Functions**
   - Vercel automatically converts your Express app to serverless functions
   - The `vercel.json` configuration handles routing

5. **Test Deployment**
   - Visit your Vercel deployment URL
   - Test all functionality (years, playlists, search)

## API Endpoints

- `GET /api/years` - Get all years with playlists
- `GET /api/playlists?year=YYYY` - Get all playlists for a specific year
- `GET /api/playlists-by-author?author=NAME` - Get all playlists by a specific author
- `GET /api/search?q=query` - Search tracks using MongoDB full-text search
- `POST /api/check-dupes` with `{"playlist":"spotify:playlist:<id>"}` - Compare playlist tracks with the archive
- `GET /api/health` - Health check endpoint

## User Interface Features

### Check Dupes

Set `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET` in the root `.env.local` for local development or in the Vercel environment for deployment. The checker uses Spotify app credentials to read public playlists that the app can access.

Open **Check Dupes** and paste a Spotify playlist URI or share link. Exact matches use a Spotify track ID or an ISRC when one is stored. Older rows can match by normalized title and primary artist, with a duration within three seconds shown as a likely match. Candidates with missing or different durations are shown as possible matches. Each result lists where the track appeared, including the playlist, author, and year.

### Playlist Display
- Each playlist shows the first 10 tracks by default
- If a playlist has more than 10 tracks, a clickable "+ X more tracks (click to show)" link appears
- Clicking the link expands to show all remaining tracks
- Clicking "Show less" collapses the expanded tracks back

### Interactive Elements
- **Artist names** - Clickable links that trigger a search for that artist
- **Album names** - Clickable links that trigger a search for that album
- **Spotify links** - Each track has a direct link to search for it on Spotify
- **URL parameters** - Year and author views support shareable URLs (e.g., `?year=2007`, `?author=Alex`)

## Important Notes

- The web interface is **read-only** - data can only be modified via direct database access
- Full-text search requires a text index on the MongoDB collection
- MongoDB Atlas free tier supports text search
- Ensure your MongoDB instance has network access enabled for Vercel's IP addresses

## Participants

Run `npm start` with MONGODB_URI configured, then visit
`http://127.0.0.1:3000/?tab=participants` (or your configured PORT).
The default All participants profile pools every MongoDB entry. Selecting a
name limits the profile to that author. Both views count repeated tracks
and keep missing or nonstandard genre labels in the denominator.
The recent period uses the most recent half of appearances, rounded up
and capped at four. Everyone with one year gets a snapshot.

Optional AI summaries use a server-side OPENAI_API_KEY in .env.local.
Restart after changing environment variables. The server sends the profile scope and genre shares by period to the OpenAI
Responses API with storage disabled. The model writes a headline and short
summary. The profile includes the calculated statistics separately.
GPT-4.1 mini runs on profile demand. The in-memory cache is shared by requests
in the same server process and lost on a cold start. A statistical summary
is always available without API access. Test with `node --test test/participant.test.js`.
