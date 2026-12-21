const assert = require('node:assert/strict');
const { test } = require('node:test');
const { checkDupes } = require('../lib/check-dupes');
const { fetchSpotifyPlaylist, playlistIdFromInput } = require('../lib/spotify-playlist');

const playlistId = '0FSAwGtsvN8V7VA9nqoWuN';
const trackId = '1a2b3c4d5e6f7g8h9i0jkl';
const input = {
  id: trackId,
  name: 'Don’t Stop!',
  artist: 'The Example',
  artists: 'The Example, Guest',
  durationMs: 182500,
  isrc: 'USAAA2300001'
};

test('accepts Spotify playlist URIs and share links, including localized links', () => {
  assert.equal(playlistIdFromInput(' spotify:playlist:' + playlistId + ' '), playlistId);
  assert.equal(playlistIdFromInput('spotify:user:example:playlist:' + playlistId), playlistId);
  assert.equal(playlistIdFromInput('https://open.spotify.com/intl-de/playlist/' + playlistId + '?si=example'), playlistId);
  assert.equal(playlistIdFromInput('https://open.spotify.com.evil.example/playlist/' + playlistId), null);
  assert.equal(playlistIdFromInput('https://open.spotify.com/track/' + playlistId), null);
  assert.equal(playlistIdFromInput({ playlist: playlistId }), null);
});

test('lists all matching playlists and selects the strongest evidence for each appearance', async () => {
  const legacy = { track: "Don't Stop", artist: ' THE EXAMPLE ', album: 'Original album' };
  const [result, repeat, unmatched, skipped] = await checkDupes(
    [input, input, { ...input, id: null, isrc: null, name: 'Another song' }, null],
    [
      { ...legacy, playlist: 'First list', year: 2005, author: 'A', duration: 183.2 },
      { ...legacy, playlist: 'First list', year: '2005', author: 'A', duration: 181 },
      { ...legacy, playlist: 'First list', year: '2006', author: 'B', duration: 183000 },
      { ...legacy, playlist: 'Time only', year: '2007', time: '3:02' },
      { ...legacy, playlist: 'Missing duration', year: '2008' },
      { ...legacy, playlist: 'Different length', duration: 220 },
      { ...legacy, playlist: 'ISRC disagreement', isrc: 'USBBB2300001', duration: 183 },
      { ...legacy, playlist: 'Retitled', track: 'Alternate name', spotifyTrackId: trackId },
      { ...legacy, playlist: 'Reissue', track: 'Reissue name', isrc: 'usaaa2300001' },
      { ...legacy, playlist: 'Live', track: "Don't Stop (Live)", duration: 182 },
      { ...legacy, playlist: 'Cover', artist: 'A Different Artist', duration: 182 }
    ]
  );

  assert.equal(result.position, 1);
  assert.equal(result.status, 'exact');
  assert.deepEqual(result.matches.map(match => [match.playlist, match.confidence]), [
    ['Reissue', 'exact'],
    ['Retitled', 'exact'],
    ['Time only', 'likely'],
    ['First list', 'likely'],
    ['First list', 'likely'],
    ['Missing duration', 'possible'],
    ['Different length', 'possible'],
    ['ISRC disagreement', 'possible']
  ]);
  assert.deepEqual(result.matches.filter(match => match.playlist === 'First list').map(match => match.author), ['B', 'A']);
  assert.deepEqual(repeat, { ...result, position: 2 });
  assert.equal(unmatched.status, 'none');
  assert.deepEqual(skipped, { position: 4, status: 'unchecked', matches: [] });
});

test('checks every Spotify page and preserves unsupported item positions', async t => {
  const root = 'https://api.spotify.com/v1/playlists/' + playlistId;
  const song = {
    type: 'track', id: trackId, name: input.name, artists: [{ name: input.artist }],
    duration_ms: input.durationMs, external_ids: { isrc: input.isrc }
  };
  const originalId = 'abcdefghijklmnopqrstuv';
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push(String(url));
    if (url === 'https://accounts.spotify.com/api/token') {
      assert.equal(options.body.get('grant_type'), 'client_credentials');
      return Response.json({ access_token: 'test-token', expires_in: 3600 });
    }
    assert.equal(options.headers.Authorization, 'Bearer test-token');
    if (url === root) return Response.json({ name: 'Sample playlist', items: { total: 4 } });
    if (url === root + '/items') {
      return Response.json({ total: 4, items: [{ item: song }, { item: { type: 'episode' } }], next: root + '/items?offset=2' });
    }
    assert.equal(String(url), root + '/items?offset=2');
    return Response.json({
      total: 4, items: [{ track: { ...song, linked_from: { id: originalId } } }, { item: null }], next: null
    });
  });
  const previous = { id: process.env.SPOTIFY_CLIENT_ID, secret: process.env.SPOTIFY_CLIENT_SECRET };
  process.env.SPOTIFY_CLIENT_ID = 'test-client-id';
  process.env.SPOTIFY_CLIENT_SECRET = 'test-client-secret';
  t.after(() => {
    if (previous.id === undefined) delete process.env.SPOTIFY_CLIENT_ID;
    else process.env.SPOTIFY_CLIENT_ID = previous.id;
    if (previous.secret === undefined) delete process.env.SPOTIFY_CLIENT_SECRET;
    else process.env.SPOTIFY_CLIENT_SECRET = previous.secret;
  });

  const playlist = await fetchSpotifyPlaylist(playlistId);
  assert.equal(playlist.name, 'Sample playlist');
  assert.deepEqual(calls, ['https://accounts.spotify.com/api/token', root, root + '/items', root + '/items?offset=2']);
  const results = await checkDupes(playlist.entries, [{ spotifyTrackId: originalId, playlist: 'Original track' }]);
  assert.deepEqual(results.map(track => track.status), ['none', 'unchecked', 'exact', 'unchecked']);
});
