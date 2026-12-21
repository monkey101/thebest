const matchPriority = { exact: 3, likely: 2, possible: 1 };

function normalize(value) {
  return String(value ?? '').normalize('NFKC').toLowerCase()
    .replace(/['’‘ʼ]/gu, '')
    .replace(/[^\p{L}\p{M}\p{N}\p{S}]+/gu, ' ')
    .trim();
}

function metadataKey(artist, title) {
  const name = normalize(artist);
  const track = normalize(title);
  return name && track ? 'metadata:' + JSON.stringify([name, track]) : null;
}

function archiveDurationMs(row) {
  const duration = Number(row.duration);
  const time = String(row.time ?? '');
  if (/^(?:\d+:)?\d+:\d{2}$/.test(time)) {
    const seconds = time.split(':').reduce((total, part) => total * 60 + Number(part), 0);
    if (seconds > 0) {
      const milliseconds = seconds * 1000;
      if (Math.abs(duration - milliseconds) < 1000) return duration;
      if (Math.abs(duration * 1000 - milliseconds) < 1000) return duration * 1000;
      return milliseconds;
    }
  }
  if (!Number.isFinite(duration) || duration <= 0) return null;
  // The Spotify importer stores milliseconds and the historical iTunes exporter stores seconds.
  return row.spotifyTrackId || duration >= 10000 ? duration : duration * 1000;
}

function keysForTrack({ id, originalId, isrc, artist, name }) {
  const identifiers = [id, originalId].filter(Boolean).map(value => 'id:' + value);
  if (isrc) identifiers.push('isrc:' + isrc.toUpperCase());
  return [...identifiers, metadataKey(artist, name)].filter(Boolean);
}

async function checkDupes(entries, archive) {
  const tracks = entries.map(track => track ? { ...track, keys: keysForTrack(track) } : null);
  const candidates = new Map(tracks.flatMap(track => track?.keys ?? []).map(key => [key, []]));

  if (candidates.size) {
    for await (const row of archive) {
      const keys = keysForTrack({ id: row.spotifyTrackId, isrc: row.isrc, artist: row.artist, name: row.track });
      for (const key of keys) candidates.get(key)?.push(row);
    }
  }

  return tracks.map((track, index) => {
    const position = index + 1;
    if (!track) return { position, status: 'unchecked', matches: [] };
    const appearances = new Map();
    const rows = new Set(track.keys.flatMap(key => candidates.get(key)));
    for (const row of rows) {
      const exactId = row.spotifyTrackId && [track.id, track.originalId].includes(row.spotifyTrackId);
      const sameIsrc = row.isrc && track.isrc && row.isrc.toUpperCase() === track.isrc.toUpperCase();
      const durationMs = archiveDurationMs(row);
      const closeDuration = durationMs && track.durationMs && Math.abs(durationMs - track.durationMs) <= 3000;
      const conflictingIsrc = row.isrc && track.isrc && !sameIsrc;
      let confidence = 'possible';
      if (exactId || sameIsrc) confidence = 'exact';
      else if (closeDuration && !conflictingIsrc) confidence = 'likely';

      const { year, author, playlist, playlistFolder, album } = row;
      const key = JSON.stringify([String(year ?? ''), author, playlist, playlistFolder]);
      if ((matchPriority[appearances.get(key)?.confidence] ?? 0) < matchPriority[confidence]) {
        appearances.set(key, { year, author, playlist, playlistFolder, album, confidence });
      }
    }

    const matches = [...appearances.values()].sort((a, b) =>
      matchPriority[b.confidence] - matchPriority[a.confidence] ||
      String(b.year ?? '').localeCompare(String(a.year ?? '')) ||
      String(a.playlist ?? '').localeCompare(String(b.playlist ?? ''))
    );
    return {
      position,
      name: track.name,
      artists: track.artists,
      spotifyId: track.id,
      status: matches[0]?.confidence ?? 'none',
      matches
    };
  });
}

module.exports = { checkDupes };
