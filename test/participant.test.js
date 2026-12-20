const test = require('node:test');
const assert = require('node:assert/strict');
const {profile,narrative} = require('../lib/participant');
const row = (year, genre, artist='Artist') => ({year,genre,artist,playlist:'One'});

test('one appearance, missing metadata and repeated tracks', () => {
  const p = profile('New',[row('2027','Jazz'),row('2027','Jazz',' ARTIST '),row('2027',null,'')]);
  assert.equal(p.facts.earlier,null);
  assert.equal(p.artistCount,1);
  assert.equal(p.playlists,1);
  assert.equal(p.entries,3);
  assert.equal(p.genres[0].share,66.7);
  assert.equal(p.genres[1].name,'Unmapped');
  assert.doesNotMatch(p.summary,/rose|fell/);
});

test('counts appearances across gaps and rolls forward on new data', () => {
  const rows = ['2007','2014','2017','2018','2019','2022','2023','2024'].map(y=>row(y,'Jazz'));
  const p = profile('A',rows.reverse());
  assert.deepEqual(p.facts.recent.years,['2019','2022','2023','2024']);
  const next = profile('A',[...rows,row('2027','Reggae')]);
  assert.deepEqual(next.facts.recent.years,['2022','2023','2024','2027']);
  assert.equal(next.artists[0].years,9);
});

test('AI is optional, shares concurrent calls, refreshes after edits and handles failures', async t => {
  const facts = profile('PrivateName',[row('2025','Jazz')]).facts;
  assert.equal(await narrative(facts,''),null);
  const mock=t.mock.method(global,'fetch',async (url,options)=>{
    assert.equal(JSON.parse(options.body).store,false);
    assert.ok(!options.body.includes('PrivateName'));
    return {ok:true,json:async()=>({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({title:'Jazz leads',sentence:'Jazz leads the picks.'})}]}]})};
  });
  const call = () => narrative(facts,'test');
  assert.deepEqual(await Promise.all([call(),call()]),Array(2).fill({title:'Jazz leads',sentence:'Jazz leads the picks.'}));
  assert.equal(mock.mock.callCount(),1);
  mock.mock.mockImplementation(async()=>({ok:false}));
  const updated=profile('PrivateName',[row('2025','Reggae')]).facts;
  assert.equal(await narrative(updated,'test'),null);
  assert.equal(mock.mock.callCount(),2);
});

test('all participants counts playlist owners, pools entries, and separates summary caches', () => {
  const songs = [
    {...row('2023','Jazz'),author:'A'},
    {...row('2023','Jazz'),author:'B'},
    {...row('2023','Reggae'),author:'B'}
  ];
  const p = profile(undefined,songs);
  assert.equal(p.facts.participants,2);
  assert.equal(p.playlists,2);
  assert.equal(p.history[0].genres[0].share,66.7);
  assert.equal(p.facts.scope,'the entire collection');
  assert.match(p.summary,/2 participants/);
  assert.notDeepEqual(profile('A',songs.slice(0,1)).facts,profile(undefined,songs.slice(0,1)).facts);
});

test('rejects generated statistics and keeps the calculated summary', async t => {
  const p = profile(undefined,[row('2024','Jazz','Trio')]);
  t.mock.method(global,'fetch',async () => ({ok:true,json:async()=>({
    status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({title:'Jazz leads',sentence:'Jazz was 50%.'})}]}]
  })}));
  assert.equal(await narrative(p.facts,'test'),null);
  assert.match(p.summary,/1 of 1/);
});
