const SPOTIFY_API = 'https://api.spotify.com';
const SPOTIFY_ID = /^[a-zA-Z0-9]{22}$/;
let cachedToken;

class SpotifyError extends Error {
  constructor(status, message, retryAfter) {
    super(message);
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

function playlistIdFromInput(input) {
  if (typeof input !== 'string') return null;
  const value = input.trim();
  const uri = value.match(/^spotify:(?:user:[^:]+:)?playlist:([a-zA-Z0-9]{22})$/);
  if (uri) return uri[1];

  if (!URL.canParse(value)) return null;
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.host !== 'open.spotify.com' || url.username || url.password) return null;
  return url.pathname.match(/^\/(?:intl-[a-zA-Z-]+\/)?playlist\/([a-zA-Z0-9]{22})\/?$/)?.[1] ?? null;
}

async function getAccessToken(signal) {
  if (cachedToken?.expiresAt > Date.now()) return cachedToken.value;
  const { SPOTIFY_CLIENT_ID: id, SPOTIFY_CLIENT_SECRET: secret } = process.env;
  if (!id || !secret) {
    throw new SpotifyError(503, 'Check Dupes needs Spotify credentials on the server.');
  }

  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + Buffer.from(id + ':' + secret).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: new URLSearchParams({ grant_type: 'client_credentials' }),
    signal
  });
  checkResponse(response, 'token');
  const { access_token: value, expires_in: expiresIn } = await response.json();
  if (!value) throw new SpotifyError(502, 'Spotify did not return an access token.');
  cachedToken = { value, expiresAt: Date.now() + (expiresIn - 60) * 1000 };
  return value;
}

function checkResponse(response, resource) {
  if (response.ok) return;
  if (response.status === 429) {
    throw new SpotifyError(429, 'Spotify is rate limiting requests. Try again shortly.', response.headers.get('Retry-After'));
  }
  if (resource === 'playlist' && [403, 404].includes(response.status)) {
    throw new SpotifyError(response.status, 'Spotify could not open this playlist. Check the link and make sure the playlist is public.');
  }
  throw new SpotifyError(502, resource === 'token' ? 'Spotify authorization failed.' : 'Spotify could not load the playlist. Try again shortly.');
}

function readTrack(entry) {
  const track = entry?.item ?? entry?.track;
  if (!track || track.type !== 'track' || entry.is_local || track.is_local || !track.name || !track.artists?.[0]?.name) {
    return null;
  }
  return {
    name: track.name,
    artist: track.artists[0].name,
    artists: track.artists.map(artist => artist.name).join(', '),
    id: SPOTIFY_ID.test(track.id) ? track.id : null,
    originalId: track.linked_from?.id,
    isrc: track.external_ids?.isrc,
    durationMs: track.duration_ms
  };
}

async function fetchSpotifyPlaylist(id) {
  if (!SPOTIFY_ID.test(id)) throw new SpotifyError(400, 'Enter a Spotify playlist URI or share link.');
  const signal = AbortSignal.timeout(20000);
  const token = await getAccessToken(signal);
  const path = '/v1/playlists/' + id;

  async function get(url) {
    const response = await fetch(url, { headers: { Authorization: 'Bearer ' + token }, signal, redirect: 'error' });
    if (response.status === 401 && cachedToken?.value === token) cachedToken = undefined;
    checkResponse(response, 'playlist');
    return response.json();
  }

  const playlist = await get(SPOTIFY_API + path);
  let page = playlist.items ?? playlist.tracks;
  if (!Array.isArray(page?.items)) page = await get(SPOTIFY_API + path + '/items');
  const expectedTotal = page.total;
  const entries = [];
  const visited = new Set();
  while (true) {
    if (!Array.isArray(page.items)) throw new SpotifyError(502, 'Spotify returned an incomplete playlist.');
    for (const entry of page.items) entries.push(readTrack(entry));
    if (!page.next) break;

    const next = new URL(page.next);
    if (next.origin !== SPOTIFY_API || ![path + '/items', path + '/tracks'].includes(next.pathname) || visited.has(next.href)) {
      throw new SpotifyError(502, 'Spotify returned an invalid playlist page.');
    }
    visited.add(next.href);
    page = await get(next);
  }

  if (Number.isInteger(expectedTotal) && entries.length !== expectedTotal) {
    throw new SpotifyError(502, 'Spotify returned an incomplete playlist. Try again shortly.');
  }
  return { name: playlist.name, url: 'https://open.spotify.com/playlist/' + id, entries };
}

module.exports = { playlistIdFromInput, fetchSpotifyPlaylist, SpotifyError };
