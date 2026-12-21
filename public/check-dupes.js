{
  const form = document.getElementById('dupesForm');
  const input = document.getElementById('dupesPlaylist');
  const button = document.getElementById('dupesSubmit');
  const status = document.getElementById('dupesStatus');
  const results = document.getElementById('dupesResults');
  const tracksList = document.getElementById('dupesTracks');

  const labels = {
    exact: 'Already in TheBest',
    likely: 'Likely match',
    possible: 'Possible match',
    none: 'No match found',
    unchecked: 'Couldn’t check'
  };

  function renderTrack(track) {
    const row = document.createElement('li');
    const heading = document.createElement('div');
    heading.className = 'dupes-heading';
    const title = document.createElement(track.spotifyId ? 'a' : 'strong');
    title.textContent = [track.name, track.artists].filter(Boolean).join(' · ') || 'Unavailable or unsupported item';
    if (track.spotifyId) {
      title.href = 'https://open.spotify.com/track/' + encodeURIComponent(track.spotifyId);
      title.target = '_blank';
      title.rel = 'noopener noreferrer';
    }

    const badge = document.createElement('span');
    badge.className = 'dupes-badge dupes-' + track.status;
    badge.textContent = labels[track.status];
    heading.append(title, badge);
    row.appendChild(heading);

    if (track.matches.length) {
      const appearances = document.createElement('ul');
      for (const match of track.matches) {
        const appearance = document.createElement('li');
        const playlist = document.createElement('strong');
        playlist.textContent = match.playlist || 'Unnamed playlist';
        const details = [match.year, match.author, match.playlistFolder, match.album, labels[match.confidence]].filter(Boolean);
        appearance.append(playlist, ' · ' + details.join(' · '));
        appearances.appendChild(appearance);
      }
      row.appendChild(appearances);
    }
    return row;
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    const playlist = input.value.trim();
    results.hidden = true;
    tracksList.replaceChildren();
    status.classList.remove('error');
    button.disabled = true;
    status.textContent = 'Checking playlist…';

    try {
      const response = await fetch('/api/check-dupes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playlist })
      });
      const data = await response.json();
      if (!response.ok) {
        status.classList.add('error');
        status.textContent = data.error || 'Unable to check this playlist right now.';
        return;
      }

      document.getElementById('dupesName').textContent = data.playlist.name;
      document.getElementById('dupesSpotifyLink').href = data.playlist.url;
      const counts = { exact: 0, likely: 0, possible: 0, none: 0, unchecked: 0 };
      for (const track of data.tracks) counts[track.status]++;
      const summary = Object.entries(counts).filter(([, count]) => count).map(([key, count]) => {
        const label = count > 1 && ['likely', 'possible'].includes(key) ? labels[key] + 'es' : labels[key];
        return count + ' ' + label.toLowerCase().replace('thebest', 'TheBest');
      });
      tracksList.replaceChildren(...data.tracks.map(renderTrack));
      results.hidden = false;
      status.textContent = summary.join(' · ') || 'This playlist is empty.';
    } catch {
      status.classList.add('error');
      status.textContent = 'Unable to check this playlist right now.';
    } finally {
      button.disabled = false;
    }
  });
}
