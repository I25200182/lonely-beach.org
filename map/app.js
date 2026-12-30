/* Koh Rong map. Base map and businesses: OpenStreetMap via OpenFreeMap (free, no key).
   Hand-picked places and hide rules: places.json. Open /map/?add=1 to collect new places by GPS. */
(() => {
'use strict';
const $ = id => document.getElementById(id);
/* /map/?embed=1 is the small version inside the home page: no search, filters or saving; links open the whole page */
const EMBED = new URLSearchParams(location.search).has('embed');
if (EMBED){ document.body.classList.add('embed'); const b = document.createElement('base'); b.target = '_top'; document.head.appendChild(b); }
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const HOST = 'https://tiles.openfreemap.org';
const ISLAND = [103.17, 10.62, 103.34, 10.80];           // west, south, east, north
const SOUTH = 10.645;                                    // below this is Koh Rong Samloem, the next island
const CATS = {
  home:   ['🌴', 'Lonely Beach', '#b13d1a'],
  boats:  ['⛴', 'Boats', '#0b3c49'],
  beach:  ['🏖', 'Beaches', '#f7b733'],
  food:   ['🍽', 'Food & drink', '#c9572b'],
  stay:   ['🛏', 'Stay', '#6b5aa8'],
  do:     ['🤿', 'Things to do', '#1b7f8c'],
  health: ['➕', 'Health', '#ffffff'],
  moto:   ['🛵', 'Moto', '#2f7d4f'],
  shops:  ['🛒', 'Shops', '#8a6d3b'],
  money:  ['💵', 'Money', '#2f7d4f'],
  temple: ['🛕', 'Pagodas', '#d9942b'],
  village:['🏘', 'Villages', '#5a6b6f']
};
/* OpenMapTiles class or subclass -> our category */
const KIND = {};
const put = (cat, list) => list.split(' ').forEach(k => KIND[k] = cat);
put('food', 'restaurant fast_food cafe bar beer pub ice_cream bakery food_court biergarten');
put('stay', 'lodging campsite hotel hostel guest_house motel chalet camp_site bed_and_breakfast');
put('health', 'hospital pharmacy doctors clinic dentist');
put('boats', 'harbor ferry_terminal');
put('money', 'bank atm bureau_de_change');
put('temple', 'place_of_worship');
put('moto', 'motorcycle motorcycle_rental motorcycle_parking bicycle_rental fuel car_repair');
put('do', 'attraction viewpoint park swimming scuba_diving dive_centre massage museum picnic_site information waterfall');
put('shops', 'shop grocery clothing_store laundry supermarket convenience alcohol_shop');

let cfg, map, places = [], cat = '', me = null, tileUrl = null;

function say(t, ms){ const s = $('status'); s.textContent = t; s.hidden = !t; clearTimeout(say.t); if (ms) say.t = setTimeout(() => s.hidden = true, ms); }
function km(a, b){
  const r = x => x * Math.PI / 180, h = Math.sin(r(b.lat-a.lat)/2)**2 + Math.cos(r(a.lat))*Math.cos(r(b.lat))*Math.sin(r(b.lng-a.lng)/2)**2;
  return 12742 * Math.asin(Math.sqrt(h));
}
const far = d => d < 1 ? Math.round(d*100)*10 + ' m' : d.toFixed(1) + ' km';

/* ---------- tiles and fonts: network, with a saved copy on the phone ---------- */
const store = () => 'caches' in window ? caches.open('kr-tiles').catch(() => null) : Promise.resolve(null);
/* Tile addresses carry a weekly version number; drop it so saved tiles stay valid. */
const keyOf = url => url.replace(/\/planet\/[^/]+\/(\d+\/)/, '/planet/$1');
async function get(url, fresh, signal){
  const c = await store(), key = keyOf(url), hit = c && await c.match(key);
  if (hit && !fresh && Date.now() - (+hit.headers.get('x-saved') || 0) < 7*864e5) return hit.arrayBuffer();
  try {
    const r = await fetch(url, {signal});
    if (r.status === 204 || r.status === 404) return new ArrayBuffer(0);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const buf = await r.arrayBuffer();
    if (c) c.put(key, new Response(buf.slice(0), {headers: {'x-saved': String(Date.now())}})).catch(() => {});
    return buf;
  } catch (e) { if (hit) return hit.arrayBuffer(); throw e; }
}
async function loadTileUrl(){
  const j = JSON.parse(new TextDecoder().decode(await get(HOST + '/planet', navigator.onLine)));
  tileUrl = j.tiles[0];
}
const tileAt = (z, x, y) => tileUrl.replace('{z}', z).replace('{x}', x).replace('{y}', y);
function tilesFor(z){
  const n = 2**z, X = l => Math.floor((l+180)/360*n), Y = l => { const r = l*Math.PI/180; return Math.floor((1 - Math.asinh(Math.tan(r))/Math.PI)/2*n); };
  const out = [];
  for (let x = X(ISLAND[0]); x <= X(ISLAND[2]); x++) for (let y = Y(ISLAND[3]); y <= Y(ISLAND[1]); y++) out.push([z, x, y]);
  return out;
}
/* OpenFreeMap allows offline saving with at most 4 downloads at once. */
async function pool(jobs, fn, tick){
  let i = 0, done = 0, bad = 0;
  await Promise.all([0,1,2,3].map(async () => { while (i < jobs.length){ const j = jobs[i++]; try { await fn(j); } catch (e) { bad++; } if (tick) tick(++done, jobs.length); } }));
  return bad;
}

/* ---------- businesses, read from the island's own map tiles ---------- */
async function loadBusinesses(){
  const found = new Map();
  const bad = await pool(tilesFor(14), async ([z, x, y]) => {
    const buf = await get(tileAt(z, x, y)); if (!buf.byteLength) return;
    const layer = VT.parse(new Uint8Array(buf)).layers.poi; if (!layer) return;
    for (let i = 0; i < layer.length; i++){
      const f = layer.feature(i), p = f.properties, name = p.name_en || p['name:en'] || p['name:latin'] || p.name;
      const c = KIND[p.subclass] || KIND[p.class];
      if (!name || !c) continue;
      const [lng, lat] = f.toGeoJSON(x, y, z).geometry.coordinates;
      if (typeof lng !== 'number' || lat < SOUTH) continue;
      const id = 'osm' + name + '|' + lng.toFixed(5) + '|' + lat.toFixed(5);     // one id per real place
      found.set(id, {id, name, cat: c, lat, lng, kind: String(p.subclass || p.class).replace(/_/g, ' '), osm: true, gid: cfg.google[name.toLowerCase()]});
    }
  });
  const skip = cfg.sameAsHome.concat(cfg.closed, cfg.notBusinesses).map(x => x.toLowerCase());
  const own = places.filter(p => !p.osm), extra = [];
  for (const p of found.values()){
    if (skip.includes(p.name.toLowerCase())) continue;
    if (own.some(o => o.cat === p.cat && km(o, p) < .08)) continue;
    if (extra.some(o => o.cat === p.cat && o.name === p.name && km(o, p) < .05)) continue;   // same place seen in two tiles
    extra.push(p);
  }
  places = own.concat(extra);
  draw();
  return bad;
}

/* ---------- map ---------- */
const name = ['coalesce', ['get', 'name_en'], ['get', 'name:latin'], ['get', 'name']];
const road = (id, classes, color, w) => ({id, type:'line', source:'m', 'source-layer':'transportation', filter:['match', ['get','class'], classes, true, false],
  layout:{'line-cap':'round','line-join':'round'}, paint:{'line-color':color, 'line-width':['interpolate',['exponential',1.5],['zoom'],10,w*.35,14,w,18,w*5]}});
const label = (id, layer, filter, size, color, extra) => ({id, type:'symbol', source:'m', 'source-layer':layer, ...(filter ? {filter} : {}),
  layout:{'text-field':name, 'text-font':['Noto Sans Regular'], 'text-size':size, ...extra}, paint:{'text-color':color, 'text-halo-color':'#fffaf0', 'text-halo-width':1.4}});
const TRAIL = ['in', 'lonely beach', ['downcase', ['coalesce', ['get','name'], '']]];
const style = () => ({version:8, glyphs:'kr://' + HOST.slice(8) + '/fonts/{fontstack}/{range}.pbf',
  sources:{
    m:{type:'vector', tiles:['kr://tile/{z}/{x}/{y}'], minzoom:0, maxzoom:14, attribution:'<a href="https://openfreemap.org">OpenFreeMap</a> © <a href="https://openmaptiles.org">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'},
    p:{type:'geojson', data:{type:'FeatureCollection', features:[]}},
    s:{type:'geojson', data:{type:'FeatureCollection', features:[]}}
  },
  layers:[
    {id:'land', type:'background', paint:{'background-color':'#f3e8cf'}},
    // satellite pictures go in here, under roads and trails: see satellite()
    {id:'wood', type:'fill', source:'m', 'source-layer':'landcover', filter:['match',['get','class'],['wood','grass','farmland'],true,false], paint:{'fill-color':['match',['get','class'],'wood','#a9cf9c','#cfe0ae'], 'fill-antialias':false}},
    {id:'sand', type:'fill', source:'m', 'source-layer':'landcover', filter:['==',['get','class'],'sand'], paint:{'fill-color':'#fbdf93'}},
    {id:'water', type:'fill', source:'m', 'source-layer':'water', paint:{'fill-color':'#a9d8dc'}},
    {id:'stream', type:'line', source:'m', 'source-layer':'waterway', paint:{'line-color':'#7fc0c8', 'line-width':['interpolate',['linear'],['zoom'],12,.8,17,4]}},
    {id:'build', type:'fill', source:'m', 'source-layer':'building', minzoom:14, paint:{'fill-color':'#d8c6a4'}},
    {id:'ferry', type:'line', source:'m', 'source-layer':'transportation', filter:['==',['get','class'],'ferry'], paint:{'line-color':'#3f8f9b','line-width':1.3,'line-dasharray':[4,4]}},
    {id:'path', type:'line', source:'m', 'source-layer':'transportation', minzoom:12, filter:['match',['get','class'],['path','track'],true,false], paint:{'line-color':'#96703a','line-width':['interpolate',['linear'],['zoom'],12,.8,17,2.6],'line-dasharray':[2.5,1.6]}},
    road('case', ['motorway','trunk','primary','secondary','tertiary','minor','service'], '#b89f72', 4.6),
    road('road', ['motorway','trunk','primary','secondary','tertiary','minor','service'], '#ffffff', 3),
    {id:'trailcase', type:'line', source:'m', 'source-layer':'transportation_name', filter:TRAIL, layout:{'line-cap':'round','line-join':'round',visibility:'none'}, paint:{'line-color':'#15262b','line-opacity':.75,'line-width':['interpolate',['linear'],['zoom'],11,4,17,9]}},
    {id:'trail', type:'line', source:'m', 'source-layer':'transportation_name', filter:TRAIL, layout:{'line-cap':'round','line-join':'round'}, paint:{'line-color':'#b13d1a','line-width':['interpolate',['linear'],['zoom'],11,2,17,6]}},
    label('roadname', 'transportation_name', ['!', TRAIL], 12, '#6b5a3a', {'symbol-placement':'line'}),
    label('sea', 'water_name', null, 13, '#24707b', {'text-max-width':7}),
    {id:'places', type:'symbol', source:'p', filter:['!=',['get','cat'],'home'], layout:{
      'icon-image':['get','cat'], 'icon-size':['interpolate',['linear'],['zoom'],10,.36,14,.5,17,.66], 'symbol-sort-key':['get','rank'],
      'text-field':['step',['zoom'],['case',['<',['get','rank'],3],['get','name'],''],14.5,['get','name']], 'text-font':['Noto Sans Bold'], 'text-size':['interpolate',['linear'],['zoom'],10,11.5,16,13.5],
      'text-variable-anchor':['top','bottom','left','right'], 'text-radial-offset':1.35, 'text-justify':'auto', 'text-optional':true, 'text-max-width':8, 'icon-padding':1
    }, paint:{'text-color':'#15262b','text-halo-color':'#fffaf0','text-halo-width':1.7}},
    {id:'sel', type:'circle', source:'s', paint:{'circle-radius':['interpolate',['linear'],['zoom'],10,20,17,30],'circle-color':'#f7b733','circle-opacity':.55,'circle-stroke-color':'#b13d1a','circle-stroke-width':3}},
    {id:'selpin', type:'symbol', source:'s', layout:{'icon-image':['get','cat'],'icon-size':.66,'icon-allow-overlap':true,'icon-ignore-placement':true}},
    {id:'homepin', type:'symbol', source:'p', filter:['==',['get','cat'],'home'], layout:{'icon-image':'home','icon-size':['interpolate',['linear'],['zoom'],10,.62,17,.95],'icon-allow-overlap':true,
      'text-field':'Lonely Beach Restaurant','text-font':['Noto Sans Bold'],'text-size':13.5,'text-max-width':9,'text-optional':true,'text-variable-anchor':['top','left','right'],'text-radial-offset':['interpolate',['linear'],['zoom'],10,1.7,17,2.5]}, paint:{'text-color':'#8f2f12','text-halo-color':'#fffaf0','text-halo-width':1.7}}
  ]});

function icons(){
  for (const [k, [emoji, , color]] of Object.entries(CATS)){
    const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d');
    x.beginPath(); x.arc(48, 48, 42, 0, 7); x.fillStyle = color; x.fill(); x.lineWidth = 7; x.strokeStyle = k === 'health' ? '#c0282d' : '#fff'; x.stroke();
    if (k === 'health'){ x.fillStyle = '#c0282d'; x.fillRect(40, 24, 16, 48); x.fillRect(24, 40, 48, 16); }
    else { x.font = '46px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.fillText(emoji, 48, 52); }
    map.addImage(k, x.getImageData(0, 0, 96, 96), {pixelRatio: 1.5});
  }
}
const RANK = {home:0, village:1, boats:2, temple:2, beach:2, health:3, money:4, moto:5, do:5, food:6, stay:7, shops:8};
const shown = p => !cat || p.cat === cat || p.cat === 'home';
function draw(){
  const s = map && map.getSource('p'); if (!s) return;
  s.setData({type:'FeatureCollection', features: places.filter(shown).map(p => ({type:'Feature', geometry:{type:'Point', coordinates:[p.lng, p.lat]},
    properties:{id:p.id, name:p.name, cat:p.cat, rank:p.osm ? Math.max(3, RANK[p.cat]) : RANK[p.cat]}}))});
}

/* ---------- satellite ----------
   No key: Sentinel-2 cloudless 2016 (free, CC BY 4.0, about 10 m per dot).
   With satelliteKey in places.json: Esri World Imagery, sharp enough to see roofs and palms. */
let sat = false;
function satSource(){
  return cfg.satelliteKey ? {type:'raster', tileSize:256, maxzoom:18, tiles:['https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token=' + encodeURIComponent(cfg.satelliteKey)],
      attribution:'Powered by <a href="https://www.esri.com">Esri</a> | Esri, Vantor, Earthstar Geographics, and the GIS User Community'}
    : {type:'raster', tileSize:256, maxzoom:14, tiles:['https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'],
      attribution:'<a href="https://cloudless.eox.at">EOxCloudless</a> by <a href="https://eox.at">EOX IT Services GmbH</a> (Contains modified Copernicus Sentinel data 2016 &amp; 2017)'};
}
function satellite(on){
  if (!map || !map.getLayer('land')) return;
  if (on && !navigator.onLine) return say('Satellite pictures need a signal.', 4000);
  if (on && !map.getSource('sat')){
    map.addSource('sat', satSource());
    map.addLayer({id:'sat', type:'raster', source:'sat', paint: cfg.satelliteKey ? {} : {'raster-brightness-min':.12,'raster-contrast':.15,'raster-saturation':.2}}, 'wood');
  }
  sat = on;
  const vis = (id, v) => map.setLayoutProperty(id, 'visibility', v ? 'visible' : 'none');
  vis('sat', on); vis('trailcase', on);
  ['wood', 'sand', 'water', 'stream', 'build', 'case'].forEach(id => vis(id, !on));
  map.setPaintProperty('trail', 'line-color', on ? '#ffd23f' : '#b13d1a');
  map.setPaintProperty('path', 'line-color', on ? '#ffffff' : '#96703a');
  map.setPaintProperty('road', 'line-opacity', on ? .6 : 1);
  map.setPaintProperty('ferry', 'line-color', on ? '#cfeef2' : '#3f8f9b');
  $('sat').setAttribute('aria-pressed', on);
  document.body.classList.toggle('sat', on);
}
$('sat').onclick = () => satellite(!sat);

/* ---------- panels ---------- */
let back = null;                                         // the list to return to from a place
function open(html){ $('body').innerHTML = html; $('sheet').hidden = false; $('sheet').scrollTop = 0; $('foot').hidden = true; }
function shut(){ $('sheet').hidden = true; $('foot').hidden = false; }
function select(p){ const s = map && map.getSource('s'); if (s) s.setData({type:'FeatureCollection', features: p ? [{type:'Feature', geometry:{type:'Point', coordinates:[p.lng, p.lat]}, properties:{id:p.id, cat:p.cat}}] : []}); }
function setCat(c){ cat = c; document.querySelectorAll('#chips button').forEach(x => x.setAttribute('aria-pressed', x.dataset.c === c)); if (map && map.getLayer('places')) map.setLayoutProperty('places', 'icon-allow-overlap', !!c); draw(); }
function clear(){ back = null; select(null); setCat(''); $('q').value = ''; shut(); }
/* free part of the screen once the panel is open */
const room = () => { const r = $('sheet').getBoundingClientRect(), wide = innerWidth >= 760; return {top:EMBED ? 30 : 130, right:50, bottom: wide ? 90 : Math.max(90, innerHeight - r.top + 20), left: wide ? 430 : 40}; };
const gplace = p => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(p.name + ' Koh Rong') + '&query_place_id=' + p.gid;
const gdir = p => 'https://www.google.com/maps/dir/?api=1&destination=' + p.lat + ',' + p.lng;
function show(p){
  const c = CATS[p.cat], home = p.cat === 'home', d = me && km(me, p);
  open((back ? '<button class="backbtn" id="back">‹ Back to list</button>' : '') +
    `<h2>${esc(p.name)}</h2><p class="muted">${c[0]} ${esc(home ? 'Restaurant and bungalows since 2008' : p.kind || c[1].replace(/s$/, ''))}${d ? ' · ' + far(d) + ' away in a straight line' : ''}</p>` +
    (p.note ? `<p>${esc(p.note)}</p>` : '') + '<div class="acts">' +
    (home || p.route ? '<a class="act coral" href="/#photos">The way in, with photos</a>' : '') +
    (home ? '<a class="act" href="/#menu">Menu</a><a class="act" href="/#rooms">Stay</a>' : '') +
    (p.gid ? `<a class="act" href="${gplace(p)}" target="_blank" rel="noopener">Reviews and hours on Google</a>` : '') +
    `<a class="act" href="${gdir(p)}" target="_blank" rel="noopener">Directions</a></div>` +
    (p.osm && !p.gid ? '<p class="muted">We haven’t confirmed this one is still open. Ask locally before a long ride.</p>' : ''));
  if ($('back')) $('back').onclick = () => { const b = back; list(b.items, b.title, b.q); $('sheet').scrollTop = b.top; };
  select(p);
  if (map) map.easeTo({center:[p.lng, p.lat], zoom:Math.max(map.getZoom(), 15.5), padding:room(), duration:700});
}
function list(items, title, q){
  back = {items, title, q, top:0}; select(null);
  const from = me || (map ? map.getCenter() : cfg.home), all = items.map(p => ({p, d: km(from, p)})).sort((a, b) => a.d - b.d);
  open(`<h2>${esc(title)}</h2><p class="muted">${all.length} on the map</p>` + all.map(({p, d}) => `<button class="row" data-id="${esc(p.id)}"><i>${CATS[p.cat][0]}</i><span><b>${esc(p.name)}</b><small>${far(d)} from ${me ? 'you' : map ? 'map centre' : 'Lonely Beach'}</small></span></button>`).join('') +
    `<a class="row" href="https://www.google.com/maps/search/${encodeURIComponent((q || title) + ' Koh Rong Cambodia')}" target="_blank" rel="noopener"><i>🔎</i><span><b>Look on Google Maps too</b><small>Newer places may only be listed there</small></span></a>`);
}
/* show the whole set on the map when a filter is chosen */
function frame(items){
  if (!map || !items.length) return;
  const b = new maplibregl.LngLatBounds(); items.forEach(p => b.extend([p.lng, p.lat]));
  map.fitBounds(b, {padding:room(), maxZoom:15.5, duration:700});
}
$('body').addEventListener('click', e => { const r = e.target.closest('[data-id]'); if (!r) return; if (back) back.top = $('sheet').scrollTop; show(places.find(p => p.id === r.dataset.id)); });
$('close').onclick = clear;
$('q').addEventListener('input', () => {
  const q = $('q').value.trim().toLowerCase(); if (cat) setCat(''); if (q.length < 2) { back = null; select(null); return shut(); }
  list(places.filter(p => (p.name + ' ' + CATS[p.cat][1] + ' ' + (p.kind || '')).toLowerCase().includes(q)), 'Results', $('q').value.trim());
});
function chips(){
  $('chips').innerHTML = Object.entries(CATS).filter(([k]) => k !== 'home').map(([k, v]) => `<button data-c="${k}" aria-pressed="${k === cat}">${v[0]} ${esc(v[1])}</button>`).join('');
}
$('chips').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (cat === b.dataset.c) return clear();
  $('q').value = ''; setCat(b.dataset.c); b.scrollIntoView({inline:'center', block:'nearest', behavior:'smooth'});
  const items = places.filter(p => p.cat === cat); list(items, CATS[cat][1]); frame(items);
};
$('home').onclick = () => { back = null; show(places.find(p => p.cat === 'home')); };

/* ---------- save for offline ---------- */
$('save').onclick = async () => {
  if (!tileUrl) return say('Connect to the internet first, then try again.', 5000);
  $('save').disabled = true;
  const jobs = []; for (let z = 0; z <= 14; z++) tilesFor(z).forEach(t => jobs.push(tileAt(...t)));
  for (const f of ['Noto Sans Regular', 'Noto Sans Bold']) for (const r of ['0-255', '256-511', '8192-8447']) jobs.push(HOST + '/fonts/' + encodeURIComponent(f) + '/' + r + '.pbf');
  const bad = await pool(jobs, u => get(u), (n, t) => say('Saving the island map: ' + Math.round(n/t*100) + '%'));
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  $('save').disabled = false;
  if (bad) return say(bad + ' pieces did not download. Try again on a better signal.', 7000);
  say('');
  const ios = /iPhone|iPad/.test(navigator.userAgent), app = matchMedia('(display-mode: standalone)').matches;
  open('<h2>Saved</h2><p>The map now works on this phone without signal.</p>' + (app ? '' : install ? '<div class="acts"><button class="act coral" id="inst">Add to Home Screen</button></div>' :
    `<p>To keep it like an app: ${ios ? 'tap Share in Safari, then Add to Home Screen. Open it from there once while online, and tap Save again.' : 'open your browser menu and choose Add to Home screen or Install.'}</p>`));
  if ($('inst')) $('inst').onclick = () => { install.prompt(); shut(); };
};
let install = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); install = e; });

/* ---------- owner's place collector: /map/?add=1 ---------- */
if (new URLSearchParams(location.search).has('add')){
  let mine = []; try { mine = JSON.parse(localStorage.getItem('kr-mine')) || []; } catch (e) {}
  const keep = () => { try { localStorage.setItem('kr-mine', JSON.stringify(mine)); } catch (e) {} };
  $('add').hidden = $('cross').hidden = false;
  $('add').onclick = () => {
    const c = map.getCenter();
    open(`<h2>Add a place</h2><p class="muted">Saved at the cross in the middle of the map. Use the location button first if you are standing there.</p>
      <label>Name<input id="n"></label><label>Type<select id="k">${Object.entries(CATS).filter(([k]) => k !== 'home').map(([k, v]) => `<option value="${k}">${esc(v[1])}</option>`).join('')}</select></label>
      <label>Note (optional)<input id="o"></label><div class="acts"><button class="act coral" id="ok">Save place</button></div>
      ${mine.length ? `<label>Collected so far: ${mine.length}. Copy this and send it to Claude.<textarea readonly id="out">${esc(JSON.stringify(mine))}</textarea></label><div class="acts"><button class="act" id="copy">Copy list</button><button class="act" id="undo">Remove last</button></div>` : ''}`);
    $('ok').onclick = () => {
      const n = $('n').value.trim(); if (!n) return $('n').focus();
      const p = {id:'m' + Date.now(), name:n, cat:$('k').value, lat:+c.lat.toFixed(5), lng:+c.lng.toFixed(5)}; if ($('o').value.trim()) p.note = $('o').value.trim();
      mine.push(p); keep(); places.push(p); draw(); shut(); say('Saved ' + n, 3000);
    };
    if ($('copy')) $('copy').onclick = () => { $('out').select(); navigator.clipboard.writeText($('out').value).then(() => say('Copied', 2000), () => {}); };
    if ($('undo')) $('undo').onclick = () => { const x = mine.pop(); keep(); places = places.filter(p => p.id !== x.id); draw(); shut(); };
  };
  window.krMine = mine;
}

/* ---------- start ---------- */
(async () => {
  chips();
  try {
    cfg = await (await fetch('places.json')).json();
    places = [{id:'home', cat:'home', note:'Quiet beach at the northern tip of the island. Day visitors are welcome for lunch.', ...cfg.home}, ...cfg.places, ...(window.krMine || [])];
    try { await loadTileUrl(); } catch (e) { say('No signal and no saved map yet. Connect once, then tap Save.'); }
    maplibregl.addProtocol('kr', async (req, abort) => {
      const m = req.url.match(/^kr:\/\/tile\/(\d+)\/(\d+)\/(\d+)$/);
      if (m && !tileUrl) await loadTileUrl();
      return {data: await get(m ? tileAt(m[1], m[2], m[3]) : req.url.replace('kr://', 'https://'), false, abort.signal)};
    });
    try { map = new maplibregl.Map({container:'map', style:style(), bounds:[[103.205,10.645],[103.32,10.785]], fitBoundsOptions:{padding:EMBED ? {top:80,bottom:40,left:10,right:10} : {top:110,bottom:90,left:10,right:10}},
      maxBounds:[[102.95,10.45],[103.6,10.95]], minZoom:9.5, maxZoom:19, pitchWithRotate:false, dragRotate:false, cooperativeGestures:EMBED, attributionControl:{compact:true}}); }
    catch (e) { map = null; }
    if (!map){
      $('map').innerHTML = '<p class="nomap">' + (EMBED ? 'This browser can’t draw the map. The steps below show the way, or open Google Maps.' : 'This browser can’t draw the map, but the buttons and search still list every place, with directions.') + '</p>';
      if (tileUrl) await loadBusinesses();
      return;
    }
    window.krMap = map;
    map.touchZoomRotate.disableRotation();
    const geo = new maplibregl.GeolocateControl({positionOptions:{enableHighAccuracy:true}, trackUserLocation:true, fitBoundsOptions:{maxZoom:16}});
    map.addControl(geo, 'bottom-right'); map.addControl(new maplibregl.ScaleControl(), 'bottom-left');
    geo.on('geolocate', p => { const first = !me; me = {lat:p.coords.latitude, lng:p.coords.longitude};
      if (first){ const d = km(me, cfg.home); say(d < .1 ? 'You’re at Lonely Beach! 🎉' : 'Lonely Beach is ' + far(d) + ' away in a straight line.', 7000); } });
    geo.on('outofmaxbounds', () => say('You’re not on Koh Rong yet. See you soon!', 5000));
    geo.on('error', () => say('Couldn’t get your location. Check that location is allowed for this page.', 6000));
    map.on('load', () => { icons(); draw(); if (tileUrl) loadBusinesses().catch(() => {}); });
    map.on('click', e => {
      const {x, y} = e.point, hits = map.queryRenderedFeatures([[x-20, y-20], [x+20, y+20]], {layers:['places', 'homepin', 'selpin']});
      const at = p => { const a = map.project([p.lng, p.lat]); return Math.hypot(a.x-x, a.y-y); };
      const under = [...new Set(hits.map(f => f.properties.id))].map(id => places.find(p => p.id === id)).filter(Boolean).sort((a, b) => at(a) - at(b));
      if (!under.length) return clear();
      const same = under.filter(p => at(p) - at(under[0]) < 9);          // pins too close to tell apart: ask
      if (same.length > 1) list(same, 'Which one?'); else { back = null; show(same[0]); }
    });
    for (const l of ['places', 'homepin']){ map.on('mouseenter', l, () => map.getCanvas().style.cursor = 'pointer'); map.on('mouseleave', l, () => map.getCanvas().style.cursor = ''); }
  } catch (e) { console.error(e); say('The map could not start on this browser. Try the directions on the Lonely Beach website.'); }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
})();
