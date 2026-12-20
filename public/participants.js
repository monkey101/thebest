const person = document.getElementById('person');
const profilePanel = document.getElementById('profile');
const palette = {
  'Rock/Pop':'#6852c6', 'R&B/Soul':'#d85187', Jazz:'#128278', 'Hip-hop/Rap':'#4264c5',
  Reggae:'#be790d', Electronic:'#459ecf', World:'#9a613d', 'Blues/Folk':'#9a50a4',
  Brazilian:'#57983a', Latin:'#dc6234', Country:'#58728e', Gospel:'#845235',
  Classical:'#3e4364', Soundtrack:'#a64855', 'Comedy/Spoken Word':'#71793c', Unmapped:'#a6abba'
};
let activeRequest;
person.addEventListener('change', () => switchToTab('participants', {person: person.value}));

async function showParticipant(requested) {
  activeRequest?.abort();
  activeRequest = new AbortController();
  const { signal } = activeRequest;
  profilePanel.textContent = 'Loading playlist history…';
  try {
    if (!person.options.length) {
      const response = await fetch('/api/authors', {signal});
      if (!response.ok) throw new Error();
      const names = await response.json();
      names.sort((a,b) => a.localeCompare(b));
      if (names.length) person.add(new Option('All participants',''));
      for (const name of names) person.add(new Option(name,name));
    }
    if (!person.options.length) {
      profilePanel.textContent = 'No participants yet.';
      return;
    }
    person.value = requested || '';
    if (!person.value) person.selectedIndex = 0;
    const url = new URL(location.href);
    if (person.value) url.searchParams.set('person',person.value);
    else url.searchParams.delete('person');
    history.replaceState({}, '', url);
    const api = '/api/participants' + (person.value ? '?' + new URLSearchParams({author:person.value}) : '');
    const response = await fetch(api,{signal});
    if (!response.ok) throw new Error();
    const data = await response.json();
    if (signal.aborted) return;
    drawParticipant(data);
    if (data.aiEnabled) {
      const label = document.getElementById('bioSource');
      label.textContent = 'Writing AI summary…';
      try {
        const result = await fetch(api + (data.author ? '&' : '?') + 'summary=ai',{signal});
        const { summary } = await result.json();
        if (signal.aborted) return;
        if (summary) {
          document.getElementById('bioHeadline').textContent = summary.title;
          document.getElementById('bio').textContent = summary.sentence;
          document.getElementById('bioEditorial').hidden = false;
        }
        label.textContent = summary ? 'AI summary' : 'Statistical summary · AI unavailable';
      } catch {
        label.textContent = 'Statistical summary · AI unavailable';
      }
    }
  } catch {
    if (signal.aborted) return;
    profilePanel.innerHTML = '<p>Could not load this profile. <button type="button">Try again</button></p>';
    profilePanel.querySelector('button').onclick = () => showParticipant(requested);
  }
}

function drawParticipant(data) {
  const {author, history: years, entries, playlists, artistCount} = data;
  const e = escapeHtml;
  const link = year => '?' + new URLSearchParams({
    tab: author || year ? 'playlists' : 'years',
    ...(author ? {author} : {}), ...(year ? {year} : {})
  });
  const metric = (n,label) => '<div><b>'+n+'</b>'+label+'</div>';
  const labels = years.map(y => y.year);
  const span = years.length === 1 ? labels[0] : labels[0]+' – '+labels.at(-1);
  profilePanel.innerHTML = `
    <div class="bio-card">
      <div class="bio-copy">
        <small>PLAYLIST HISTORY &nbsp; / &nbsp; ${e(span)}</small>
        <h3>${e(author || 'All participants')}</h3>
        <div id="bioEditorial" hidden>
          <h4 id="bioHeadline"></h4>
          <p id="bio"></p>
        </div>
        <details open><summary>Summary statistics</summary><p>${e(data.summary)}</p></details>
        <small id="bioSource">Statistical summary</small>
      </div>
      <div class="bio-stats">
        ${metric(years.length,'Years')}${metric(playlists,'Playlists')}
        ${metric(entries,'Tracks')}${author ? metric(artistCount,'Artist credits') : metric(data.facts.participants,'Participants')}
      </div>
    </div>
    <div class="people-head timeline-heading">
      <h3>Musical evolution</h3>
      <label>Genre <select id="focusGenre"><option value="">All genres</option></select></label>
    </div>
    <div class="person-grid">
      <div>
        <div class="profile-legend"></div>
        <div id="timeline"></div>
        <p class="person-note">Each bar represents one year’s selections. Choose a year to see the breakdown. Unmapped includes missing or nonstandard genres.</p>
      </div>
      <aside class="year-detail">
        <label>Breakdown <select id="focusYear"><option value="">All years</option></select></label>
        <div id="yearSummary"></div>
      </aside>
    </div>`;
  const focus = document.getElementById('focusGenre');
  const selected = document.getElementById('focusYear');
  const timeline = document.getElementById('timeline');
  const legend = profilePanel.querySelector('.profile-legend');
  const swatch = name => `<i style="background:${palette[name]}"></i>`;
  for (const {name} of data.genres) {
    focus.add(new Option(name,name));
    const btn = document.createElement('button');
    btn.innerHTML = swatch(name) + e(name);
    btn.onclick = () => {focus.value = focus.value === name ? '' : name; paint();};
    legend.append(btn);
  }
  for (const year of labels) selected.add(new Option(year,year));
  function paint() {
    const genre = focus.value;
    Array.from(legend.children).forEach((btn,i) => btn.setAttribute('aria-pressed',String(data.genres[i].name === genre)));
    timeline.innerHTML = years.map(y => {
      const counts = new Map(y.genres.map(g=>[g.name,g.count]));
      const parts = data.genres.filter(g=>!genre || genre===g.name).map(({name})=>{
        const count = counts.get(name) || 0;
        const percent = 100 * count / y.entries;
        return count ? `<span title="${e(name)} · ${count} tracks · ${percent.toFixed(1)}%" style="width:${percent}%;background:${palette[name]}"></span>` : '';
      }).join('');
      const value = genre ? (100*(counts.get(genre)||0)/y.entries).toFixed(1)+'%' : y.entries+' tracks';
      return `<button class="history-year" aria-pressed="${selected.value===y.year}"><b>${e(y.year)}</b><span class="mix-bar">${parts}</span><span>${value}</span></button>`;
    }).join('');
    Array.from(timeline.children).forEach((btn,i) => {
      btn.onclick = () => {
        selected.value = selected.value === labels[i] ? '' : labels[i];
        paint();
        timeline.children[i].focus({preventScroll:true});
      };
    });
    const detail = years.find(y=>y.year===selected.value) || data;
    const genres = detail.genres.map(g=>`<li><span>${swatch(g.name)}${e(g.name)}</span><b>${g.count} · ${g.share}%</b></li>`).join('');
    const artists = detail.artists.map(a=>`<li><a href="?${new URLSearchParams({tab:'search',q:a.name})}">${e(a.name)}</a><b>${a.count}</b></li>`).join('');
    document.getElementById('yearSummary').innerHTML = `
      <a class="open-list" href="${link(selected.value)}">${author || selected.value ? 'View playlists' : 'Browse years'} · ${detail.entries} tracks →</a>
      <h4>Genre mix</h4><ul>${genres}</ul>
      <h4>Most selected artists</h4><ul>${artists || '<li>No artist credits available</li>'}</ul>`;
  }
  selected.onchange = focus.onchange = paint;
  paint();
}
