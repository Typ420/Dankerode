/* Dankerode Snap-Map-Design (Build 8)
   Dunkle Vollbild-Karte im Stil der Snap Map: Avatar-Pins mit
   Namensschild, Heat-Glow, dunkle Pillen-Chips und Bottom-Navigation.
   Kein Forum-Gefuehl, die Karte ist die Hauptansicht.
   Daten kommen per REST aus dem vorhandenen Supabase-Backend; URL und
   Publishable Key werden aus dem App-Bundle gelesen. */
(function () {
  'use strict';

  // Dankerode (Harzgerode, Harz): 51°35'29"N 11°8'18"E
  var CENTER = [51.5914, 11.1383];
  var START_ZOOM = 10;

  var CATEGORIES = {
    event:   { label: 'Event',    icon: '🎉', color: '#22c55e' },
    post:    { label: 'Beitrag',  icon: '📌', color: '#2dd4bf' },
    friend:  { label: 'Freund',   icon: '🧑', color: '#facc15' },
    example: { label: 'Beispiel', icon: '⭐', color: '#a78bfa' },
    group:   { label: 'Gruppe',   icon: '👥', color: '#fb923c' },
    place:   { label: 'Ort',      icon: '📍', color: '#38bdf8' }
  };

  // Orte im Harz mit Heat-Glow (wie die leuchtenden Flecken der Snap Map)
  var HEAT_SPOTS = [
    { name: 'Halberstadt',  lat: 51.8953, lng: 11.0462, heat: 0.75 },
    { name: 'Quedlinburg',  lat: 51.7892, lng: 11.1470, heat: 0.85 },
    { name: 'Wernigerode',  lat: 51.8323, lng: 10.7852, heat: 0.9 },
    { name: 'Harzgerode',   lat: 51.6506, lng: 11.1419, heat: 0.55 },
    { name: 'Dankerode',    lat: 51.5914, lng: 11.1383, heat: 1.0 },
    { name: 'Nordhausen',   lat: 51.5042, lng: 10.7906, heat: 0.7 },
    { name: 'Goslar',       lat: 51.9059, lng: 10.4291, heat: 0.8 },
    { name: 'Braunschweig', lat: 52.2689, lng: 10.5268, heat: 1.0 },
    { name: 'Magdeburg',    lat: 52.1205, lng: 11.6276, heat: 0.95 }
  ];

  var map = null;
  var layerGroup = null;
  var heatGroup = null;
  var tileLayer = null;
  var darkTiles = true;
  var heatOn = true;
  var meMarker = null;
  var allPins = [];
  var activeView = 'memorys';
  var dataLoaded = false;
  var visited = {};
  var discoveredBase = 2.5; // Beispielwert wie im Screenshot
  var sparksOn = true;
  var ghostOn = false;
  try { ghostOn = localStorage.getItem('dk-ghost') === '1'; } catch (e) {}
  var PLACES = HEAT_SPOTS.concat([
    { name: 'Dankerode', lat: 51.5914, lng: 11.1383 },
    { name: 'Harzgerode', lat: 51.6506, lng: 11.1419 },
    { name: 'Alexisbad', lat: 51.6489, lng: 11.1189 },
    { name: 'Ballenstedt', lat: 51.7178, lng: 11.2403 },
    { name: 'Blankenburg', lat: 51.7889, lng: 10.9608 },
    { name: 'Clausthal-Zellerfeld', lat: 51.8095, lng: 10.3317 },
    { name: 'Thale', lat: 51.7478, lng: 11.0356 }
  ]);

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /* ---------- UI aufbauen ---------- */
  var fab = el('button', '', '🗺️ Karte');
  fab.id = 'dk-map-fab';
  fab.type = 'button';
  fab.setAttribute('aria-label', 'Karte öffnen');

  var overlay = el('div');
  overlay.id = 'dk-map-overlay';

  var mapDiv = el('div');
  mapDiv.id = 'dk-map';

  // Kopfzeile: Avatar links, grosser Titel, Profil-Kreis rechts
  var header = el('div', 'dk-head');
  var headAvatar = el('button', 'dk-head-avatar', '🧑');
  headAvatar.type = 'button';
  headAvatar.setAttribute('aria-label', 'Mein Profil');
  headAvatar.appendChild(el('span', 'dk-dot'));
  var title = el('div', 'dk-title', 'Landkreis Harz');
  var profileBtn = el('button', 'dk-profile', '✨');
  profileBtn.type = 'button';
  profileBtn.setAttribute('aria-label', 'Profil öffnen');
  var ghostBtn = el('button', 'dk-ghost', '👻');
  ghostBtn.type = 'button';
  ghostBtn.setAttribute('aria-label', 'Ghost-Modus umschalten');
  function renderGhost() {
    ghostBtn.classList.toggle('dk-ghost-on', ghostOn);
    ghostBtn.title = ghostOn ? 'Ghost-Modus an: Du bist unsichtbar' : 'Ghost-Modus aus';
  }
  ghostBtn.addEventListener('click', function () {
    ghostOn = !ghostOn;
    try { localStorage.setItem('dk-ghost', ghostOn ? '1' : '0'); } catch (e) {}
    renderGhost();
    setStatus(ghostOn ? '👻 Ghost-Modus an – du bist auf der Karte unsichtbar (nur lokal gespeichert).'
                      : 'Ghost-Modus aus – Freunde können deinen Standort sehen.');
  });
  renderGhost();
  header.appendChild(headAvatar);
  header.appendChild(title);
  header.appendChild(ghostBtn);
  header.appendChild(profileBtn);

  // Pillen-Chips wie Memorys / Meistbesucht / Fußspuren
  var chips = el('div', 'dk-chips');
  [['memorys', '🖼️ Memorys'], ['visited', '🏆 Meistbesucht'], ['trails', '👣 Fußspuren']]
    .forEach(function (pair) {
      var c = el('button', 'dk-chip' + (pair[0] === activeView ? ' dk-active' : ''), pair[1]);
      c.type = 'button';
      c.dataset.view = pair[0];
      c.addEventListener('click', function () {
        activeView = pair[0];
        chips.querySelectorAll('.dk-chip').forEach(function (x) {
          x.classList.toggle('dk-active', x === c);
        });
        applyView();
      });
      chips.appendChild(c);
    });

  // Suche als Pille wie bei Snap Map / Google Maps
  var searchWrap = el('div', 'dk-search-wrap');
  var searchInput = document.createElement('input');
  searchInput.className = 'dk-search';
  searchInput.type = 'search';
  searchInput.placeholder = '🔍 Orte, Events und Freunde suchen';
  searchInput.setAttribute('aria-label', 'Karte durchsuchen');
  var searchResults = el('div', 'dk-search-results');
  searchWrap.appendChild(searchInput);
  searchWrap.appendChild(searchResults);
  function flyToPin(pin, zoom) {
    if (!map) return;
    map.flyTo([pin.lat, pin.lng], zoom || Math.max(map.getZoom(), 13), { duration: 1.1 });
  }
  searchInput.addEventListener('input', function () {
    var q = searchInput.value.trim().toLowerCase();
    searchResults.innerHTML = '';
    if (!q) { searchResults.classList.remove('dk-open'); return; }
    var hits = [];
    PLACES.forEach(function (p) {
      if (p.name.toLowerCase().indexOf(q) !== -1) hits.push({ label: '📍 ' + p.name, pin: p, place: true });
    });
    allPins.forEach(function (p) {
      if ((p.title || '').toLowerCase().indexOf(q) !== -1) hits.push({ label: (p.emoji || '📌') + ' ' + p.title, pin: p });
    });
    hits.slice(0, 6).forEach(function (h) {
      var b = el('button', 'dk-search-hit', h.label);
      b.type = 'button';
      b.addEventListener('click', function () {
        searchResults.classList.remove('dk-open');
        searchInput.blur();
        flyToPin(h.pin, h.place ? 12 : 14);
        if (!h.place) showSheet(h.pin);
        else setStatus(h.pin.name + ' – tippe einen Pin in der Nähe an.');
      });
      searchResults.appendChild(b);
    });
    if (!hits.length) searchResults.appendChild(el('div', 'dk-search-hit dk-search-empty', 'Nichts gefunden im Harz.'));
    searchResults.classList.add('dk-open');
  });

  // Rechte runde schwarze Buttons
  var side = el('div', 'dk-side');
  function sideBtn(icon, label, fn) {
    var b = el('button', 'dk-side-btn', icon);
    b.type = 'button';
    b.title = label;
    b.setAttribute('aria-label', label);
    b.addEventListener('click', fn);
    side.appendChild(b);
    return b;
  }
  sideBtn('⚙️', 'Einstellungen', function () {
    showSheet({
      kind: 'place', title: 'Karten-Einstellungen', categoryLabel: 'Einstellungen',
      meta: 'Snap-Map-Design · Build 8',
      text: 'Ebenen-Button schaltet zwischen dunkler Karte und OpenStreetMap um und blendet den Heat-Glow ein oder aus. Standort zeigt deinen blauen Punkt.'
    });
  });
  sideBtn('🗂️', 'Ebenen', function () {
    heatOn = !heatOn;
    sparksOn = heatOn;
    darkTiles = !darkTiles;
    setTiles();
    renderHeat();
    setStatus(heatOn ? 'Dunkle Karte mit Heat-Glow und Funken.' : 'Helle OpenStreetMap-Karte ohne Effekte.');
  });
  sideBtn('+', 'Vergrößern', function () { if (map) map.zoomIn(); });
  sideBtn('−', 'Verkleinern', function () { if (map) map.zoomOut(); });
  sideBtn('🧭', 'Kompass: Norden und Dankerode', function () {
    if (map) map.flyTo(CENTER, START_ZOOM, { duration: 1.1 });
    setStatus('Norden oben – zurück nach Dankerode.');
  });
  var locateBtn = sideBtn('◎', 'Mein Standort', locate);
  locateBtn.classList.add('dk-side-accent');
  sideBtn('➤', 'Teilen', function () {
    var data = { title: 'Dankerode App', text: 'Entdecke den Landkreis Harz auf der Karte.', url: location.href };
    if (navigator.share) {
      navigator.share(data).catch(function () { /* abgebrochen */ });
    } else {
      setStatus('Teilen wird auf diesem Gerät nicht unterstützt.');
    }
  });

  var status = el('div', 'dk-status', 'Karte wird geladen …');

  // Lila Entdeckt-Pille
  var discovered = el('button', 'dk-discovered', '👣 2,5 % entdeckt');
  discovered.type = 'button';
  discovered.addEventListener('click', function () {
    setStatus('Tippe Pins an, um mehr vom Harz zu entdecken.');
  });

  // Avatar-Reihe unten
  var avatarRow = el('div', 'dk-avatar-row');

  // Dunkle Bottom-Navigation
  var nav = el('nav', 'dk-nav');
  nav.setAttribute('aria-label', 'Hauptnavigation');
  function navBtn(icon, label, active, badge, fn) {
    var b = el('button', 'dk-nav-btn' + (active ? ' dk-active' : ''));
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.appendChild(el('span', 'dk-nav-icon', icon));
    if (badge) b.appendChild(el('span', 'dk-badge', badge));
    b.addEventListener('click', fn);
    nav.appendChild(b);
    return b;
  }
  navBtn('📍', 'Standort', true, '', function () { locate(); });
  navBtn('💬', 'Chat', false, '9', closeMap);
  navBtn('📷', 'Kamera', false, '', openCameraSheet);
  navBtn('👥', 'Freunde', false, '•', openFriendsSheet);
  navBtn('▶️', 'Play', false, '•', closeMap);

  // Bottom-Sheet im dunklen Look
  var sheet = el('div', 'dk-sheet');
  sheet.appendChild(el('div', 'dk-sheet-handle'));
  var sheetCat = el('span', 'dk-sheet-cat', '');
  var sheetTitle = el('h2', '', '');
  var sheetMeta = el('p', 'dk-sheet-meta', '');
  var sheetText = el('p', 'dk-sheet-text', '');
  var sheetOpen = el('button', 'dk-sheet-open', 'In der App öffnen');
  sheetOpen.type = 'button';
  sheet.appendChild(sheetCat);
  sheet.appendChild(sheetTitle);
  sheet.appendChild(sheetMeta);
  sheet.appendChild(sheetText);
  sheet.appendChild(sheetOpen);
  sheetOpen.addEventListener('click', closeMap);

  // Freunde-Liste als Sheet
  var listSheet = el('div', 'dk-list-sheet');
  function openFriendsSheet() {
    listSheet.innerHTML = '';
    listSheet.appendChild(el('div', 'dk-sheet-handle'));
    listSheet.appendChild(el('h2', 'dk-list-title', '👥 Freunde im Harz'));
    var friends = allPins.filter(function (p) { return p.kind === 'friend' || p.kind === 'group'; });
    if (!friends.length) friends = allPins;
    friends.forEach(function (pin) {
      var row = el('button', 'dk-friend-row');
      row.type = 'button';
      row.appendChild(el('span', 'dk-friend-face', pin.emoji || '🧑'));
      var mid = el('span', 'dk-friend-mid');
      mid.appendChild(el('span', 'dk-friend-name', pin.shortName || pin.title));
      mid.appendChild(el('span', 'dk-friend-meta',
        (pin.timeLabel || 'gerade eben') + ' · Entfernung wird nach Standort-Freigabe gezeigt' +
        (pin.example ? ' · Beispiel' : '')));
      row.appendChild(mid);
      row.appendChild(el('span', 'dk-friend-go', '›'));
      row.addEventListener('click', function () {
        listSheet.classList.remove('dk-open');
        flyToPin(pin, 13);
        showSheet(pin);
      });
      listSheet.appendChild(row);
    });
    var closeList = el('button', 'dk-sheet-open', 'Schließen');
    closeList.type = 'button';
    closeList.addEventListener('click', function () { listSheet.classList.remove('dk-open'); });
    listSheet.appendChild(closeList);
    hideSheet();
    listSheet.classList.add('dk-open');
  }

  // Kamera-Sheet mit Foto-Vorschau, ohne Upload-Zwang
  var cameraSheet = el('div', 'dk-list-sheet');
  function openCameraSheet() {
    cameraSheet.innerHTML = '';
    cameraSheet.appendChild(el('div', 'dk-sheet-handle'));
    cameraSheet.appendChild(el('h2', 'dk-list-title', '📷 Memory aufnehmen'));
    cameraSheet.appendChild(el('p', 'dk-sheet-text',
      'Foto aufnehmen und als Memory an diesem Ort ablegen. Es wird nichts hochgeladen, solange du es nicht ausdrücklich teilst.'));
    var preview = document.createElement('img');
    preview.className = 'dk-camera-preview';
    preview.alt = 'Foto-Vorschau';
    preview.style.display = 'none';
    var fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*';
    fileInput.setAttribute('capture', 'environment');
    fileInput.style.display = 'none';
    fileInput.addEventListener('change', function () {
      var f = fileInput.files && fileInput.files[0];
      if (!f) return;
      preview.src = URL.createObjectURL(f);
      preview.style.display = 'block';
      setStatus('Foto bereit als Memory – Teilen kommt mit dem eigenen Backend.');
    });
    var shoot = el('button', 'dk-sheet-open', 'Foto aufnehmen');
    shoot.type = 'button';
    shoot.addEventListener('click', function () { fileInput.click(); });
    var closeCam = el('button', 'dk-sheet-open dk-sheet-secondary', 'Schließen');
    closeCam.type = 'button';
    closeCam.addEventListener('click', function () { cameraSheet.classList.remove('dk-open'); });
    cameraSheet.appendChild(preview);
    cameraSheet.appendChild(fileInput);
    cameraSheet.appendChild(shoot);
    cameraSheet.appendChild(closeCam);
    hideSheet();
    cameraSheet.classList.add('dk-open');
  }

  overlay.appendChild(mapDiv);
  overlay.appendChild(header);
  overlay.appendChild(chips);
  overlay.appendChild(side);
  overlay.appendChild(status);
  overlay.appendChild(discovered);
  overlay.appendChild(avatarRow);
  overlay.appendChild(nav);
  overlay.appendChild(sheet);
  overlay.appendChild(listSheet);
  overlay.appendChild(cameraSheet);
  overlay.appendChild(searchWrap);
  document.body.appendChild(fab);
  document.body.appendChild(overlay);

  headAvatar.addEventListener('click', closeMap);
  profileBtn.addEventListener('click', closeMap);

  function setStatus(text) { status.textContent = text; }

  function updateDiscovered() {
    var total = Math.max(allPins.length, 1);
    var seen = Object.keys(visited).length;
    var pct = Math.min(100, discoveredBase + (seen / total) * (100 - discoveredBase));
    discovered.textContent = '👣 ' + pct.toFixed(1).replace('.', ',') + ' % entdeckt';
  }

  function showSheet(pin) {
    var cat = CATEGORIES[pin.kind] || CATEGORIES.post;
    sheetCat.textContent = cat.icon + ' ' + (pin.categoryLabel || cat.label) +
      (pin.example ? ' · Beispiel' : '');
    sheetTitle.textContent = pin.title || 'Ohne Titel';
    sheetMeta.textContent = pin.meta || '';
    sheetText.textContent = pin.text || '';
    sheet.classList.add('dk-open');
    if (pin.id) { visited[pin.id] = true; updateDiscovered(); }
  }
  function hideSheet() {
    sheet.classList.remove('dk-open');
    listSheet.classList.remove('dk-open');
    cameraSheet.classList.remove('dk-open');
    searchResults.classList.remove('dk-open');
  }

  /* ---------- Karte ---------- */
  function setTiles() {
    if (!map) return;
    if (tileLayer) tileLayer.remove();
    if (darkTiles) {
      tileLayer = L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        maxZoom: 19,
        subdomains: 'abcd',
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-Mitwirkende &copy; <a href="https://carto.com/attributions">CARTO</a>'
      });
      tileLayer.on('tileerror', function () {
        if (darkTiles) { darkTiles = false; setTiles(); }
      });
    } else {
      tileLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-Mitwirkende'
      });
    }
    tileLayer.addTo(map);
    tileLayer.bringToBack();
  }

  function ensureMap() {
    if (map) return true;
    if (typeof L === 'undefined') {
      setStatus('Karte konnte nicht geladen werden. Bitte Internetverbindung prüfen.');
      return false;
    }
    map = L.map(mapDiv, { zoomControl: false, attributionControl: true })
      .setView(CENTER, START_ZOOM);
    setTiles();
    heatGroup = L.layerGroup().addTo(map);
    layerGroup = L.layerGroup().addTo(map);
    map.on('click', hideSheet);
    renderHeat();
    return true;
  }

  function renderHeat() {
    if (!map || !heatGroup) return;
    heatGroup.clearLayers();
    if (!heatOn) return;
    HEAT_SPOTS.forEach(function (spot) {
      var size = Math.round(90 + spot.heat * 130);
      var icon = L.divIcon({
        className: '',
        html: '<div class="dk-heat" style="width:' + size + 'px;height:' + size + 'px"></div>',
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2]
      });
      L.marker([spot.lat, spot.lng], { icon: icon, interactive: false }).addTo(heatGroup);
      if (sparksOn && spot.heat >= 0.85) {
        var sparkIcon = L.divIcon({
          className: '',
          html: '<div class="dk-sparks"><span></span><span></span><span></span><span></span><span></span><span></span></div>',
          iconSize: [90, 90], iconAnchor: [45, 45]
        });
        L.marker([spot.lat, spot.lng], { icon: sparkIcon, interactive: false }).addTo(heatGroup);
      }
    });
  }

  function avatarHtml(pin) {
    var cat = CATEGORIES[pin.kind] || CATEGORIES.post;
    var face = pin.emoji || cat.icon;
    var label = (pin.kind === 'friend' ? '😊 ' : pin.kind === 'event' ? '🎉 ' : '') +
      esc(pin.shortName || pin.title || cat.label) +
      (pin.timeLabel ? ' ' + esc(pin.timeLabel) : '');
    var delay = (String(pin.id || '').length % 5) * 0.35;
    var ring = pin.kind === 'friend' || pin.kind === 'group' ? ' dk-story-ring' : '';
    return '<div class="dk-avatar-pin">' +
      '<div class="dk-figure' + ring + '" style="animation-delay:' + delay + 's">' +
      '<div class="dk-figure-head" style="background:' + cat.color + '">' +
      '<span>' + esc(face) + '</span></div>' +
      '<div class="dk-figure-body" style="background:' + cat.color + '"></div>' +
      '<div class="dk-figure-shadow"></div></div>' +
      '<div class="dk-avatar-label">' + label + '</div></div>';
  }

  function groupHtml(pin) {
    var faces = pin.faces || ['🧑', '👩', '🧔', '👱'];
    var circles = faces.map(function (f, i) {
      return '<div class="dk-group-face" style="left:' + (i * 26) + 'px;z-index:' + (10 - i) + '">' +
        esc(f) + '</div>';
    }).join('');
    return '<div class="dk-group-pin"><div class="dk-group-circles">' + circles + '</div>' +
      '<div class="dk-avatar-label">' + esc(pin.shortName || pin.title || 'Gruppe') +
      (pin.timeLabel ? ' · ' + esc(pin.timeLabel) : '') + '</div></div>';
  }

  function pinIcon(pin) {
    if (pin.kind === 'group') {
      return L.divIcon({
        className: '', html: groupHtml(pin),
        iconSize: [170, 120], iconAnchor: [85, 114]
      });
    }
    return L.divIcon({
      className: '', html: avatarHtml(pin),
      iconSize: [150, 132], iconAnchor: [75, 126]
    });
  }

  function pinVisible(pin) {
    if (activeView === 'memorys') return pin.kind !== 'friend';
    if (activeView === 'trails') return pin.kind === 'friend' || pin.kind === 'group' || !!pin.example;
    return true; // Meistbesucht zeigt alles, sortiert nach Heat
  }

  function renderPins() {
    if (!map || !layerGroup) return;
    layerGroup.clearLayers();
    var pins = allPins.slice();
    if (activeView === 'visited') {
      pins.sort(function (a, b) { return (b.heat || 0) - (a.heat || 0); });
    }
    var shown = 0;
    pins.forEach(function (pin) {
      if (!pinVisible(pin)) return;
      var m = L.marker([pin.lat, pin.lng], { icon: pinIcon(pin) }).addTo(layerGroup);
      m.on('click', function () {
        flyToPin(pin, Math.max(map.getZoom(), 12));
        showSheet(pin);
      });
      shown++;
    });
    if (meMarker) meMarker.addTo(layerGroup);
    renderAvatarRow();
    updateDiscovered();
    if (shown === 0) {
      setStatus('Hier ist noch nichts eingetragen. Erstelle ein Event oder einen Beitrag in der App.');
    }
  }

  function renderAvatarRow() {
    avatarRow.innerHTML = '';
    var searchBtn = el('button', 'dk-row-avatar dk-row-search', '🔍');
    searchBtn.type = 'button';
    searchBtn.setAttribute('aria-label', 'Suchen');
    searchBtn.addEventListener('click', function () { searchInput.focus(); });
    avatarRow.appendChild(searchBtn);
    allPins.forEach(function (pin) {
      var cat = CATEGORIES[pin.kind] || CATEGORIES.post;
      var b = el('button', 'dk-row-avatar', pin.emoji || cat.icon);
      b.type = 'button';
      b.title = pin.title || cat.label;
      b.setAttribute('aria-label', pin.title || cat.label);
      if (pin.kind === 'friend' || pin.kind === 'group') {
        b.appendChild(el('span', 'dk-home-badge', '⌂'));
      }
      b.addEventListener('click', function () {
        if (!map) return;
        flyToPin(pin, 13);
        showSheet(pin);
      });
      avatarRow.appendChild(b);
    });
  }

  function applyView() {
    if (!map) return;
    renderPins();
    if (activeView === 'visited') {
      var hottest = HEAT_SPOTS.slice().sort(function (a, b) { return b.heat - a.heat; })[0];
      map.flyTo([hottest.lat, hottest.lng], 10, { duration: 1.2 });
      setStatus('Meistbesucht: ' + hottest.name + ' leuchtet am stärksten.');
    } else if (activeView === 'trails') {
      map.flyTo(CENTER, 11, { duration: 1.1 });
      setStatus('Fußspuren: Freunde und Gruppen in deiner Nähe.');
    } else {
      map.flyTo(CENTER, START_ZOOM, { duration: 1.1 });
      setStatus('Memorys: Events und Beiträge im Landkreis Harz.');
    }
  }

  function openMap() {
    overlay.classList.add('dk-open');
    fab.style.display = 'none';
    if (ensureMap()) {
      setTimeout(function () { map.invalidateSize(); }, 60);
      if (!dataLoaded) loadData();
      else renderPins();
    }
  }
  function closeMap() {
    overlay.classList.remove('dk-open');
    fab.style.display = '';
    hideSheet();
  }
  fab.addEventListener('click', openMap);
  // Karte ist die Hauptansicht: automatisch öffnen, kein Forum-Gefühl.
  setTimeout(function () {
    if (!overlay.classList.contains('dk-open')) openMap();
    if (ghostOn) setStatus('👻 Ghost-Modus an – du bist auf der Karte unsichtbar.');
  }, 900);

  function locate() {
    if (!ensureMap()) return;
    if (!navigator.geolocation) {
      setStatus('Standort wird auf diesem Gerät nicht unterstützt.');
      return;
    }
    setStatus('Standort wird ermittelt …');
    navigator.geolocation.getCurrentPosition(function (pos) {
      var latlng = [pos.coords.latitude, pos.coords.longitude];
      if (meMarker) meMarker.remove();
      meMarker = L.marker(latlng, {
        icon: L.divIcon({
          className: '',
          html: '<div class="dk-me"></div>',
          iconSize: [24, 24], iconAnchor: [12, 12]
        })
      });
      renderPins();
      map.flyTo(latlng, Math.max(map.getZoom(), 14), { duration: 1.2 });
      setStatus('Du bist hier. 📍');
    }, function () {
      setStatus('Standort nicht verfügbar. Bitte Standort-Berechtigung erlauben.');
    }, { enableHighAccuracy: true, timeout: 10000 });
  }

  /* ---------- Daten aus dem Backend ---------- */
  function backendConfig() {
    return fetch('./assets/index-bkQZiZN9.js')
      .then(function (r) { return r.text(); })
      .then(function (js) {
        var url = js.match(/VITE_SUPABASE_URL:`([^`]+)`/);
        var key = js.match(/VITE_SUPABASE_PUBLISHABLE_KEY:`([^`]+)`/);
        if (!url || !key) throw new Error('config');
        return { url: url[1], key: key[1] };
      });
  }

  function authToken() {
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf('auth-token') !== -1) {
          var v = JSON.parse(localStorage.getItem(k));
          if (v && v.access_token) return v.access_token;
          if (v && v.currentSession && v.currentSession.access_token) return v.currentSession.access_token;
        }
      }
    } catch (e) { /* nicht eingeloggt */ }
    return null;
  }

  function rest(cfg, table, token) {
    var headers = { apikey: cfg.key, Authorization: 'Bearer ' + (token || cfg.key) };
    return fetch(cfg.url + '/rest/v1/' + table + '?select=*&limit=100', { headers: headers })
      .then(function (r) { return r.ok ? r.json() : []; })
      .catch(function () { return []; });
  }

  function num(v) {
    var n = typeof v === 'string' ? parseFloat(v) : v;
    return (typeof n === 'number' && isFinite(n) && n !== 0) ? n : null;
  }

  function timeAgo(v) {
    if (!v) return '';
    var d = new Date(v);
    if (isNaN(d)) return '';
    var diff = Date.now() - d.getTime();
    if (diff < 0) {
      return d.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) + ' Uhr';
    }
    var mins = Math.floor(diff / 60000);
    if (mins < 60) return Math.max(mins, 1) + ' Min.';
    var hours = Math.floor(mins / 60);
    if (hours < 24) return hours + ' Std.';
    return Math.floor(hours / 24) + ' Tg.';
  }

  function fmtDate(v) {
    if (!v) return '';
    var d = new Date(v);
    if (isNaN(d)) return '';
    return d.toLocaleString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) + ' Uhr';
  }

  function toPin(row, kind) {
    var lat = num(row.latitude != null ? row.latitude : row.lat);
    var lng = num(row.longitude != null ? row.longitude : (row.lng != null ? row.lng : row.lon));
    if (lat === null || lng === null) return null;
    var when = row.starts_at || row.start_at || row.created_at || row.updated_at;
    var meta = [fmtDate(when), row.location || row.place || row.address || '']
      .filter(Boolean).join(' · ');
    var title = row.title || row.name || row.display_name ||
      (kind === 'event' ? 'Event' : kind === 'friend' ? 'Freund' : 'Beitrag');
    return {
      id: kind + '-' + (row.id || title + '-' + lat + '-' + lng),
      kind: kind,
      lat: lat,
      lng: lng,
      title: title,
      shortName: String(title).slice(0, 18),
      timeLabel: timeAgo(when),
      heat: 0.5,
      categoryLabel: row.category || '',
      meta: meta,
      text: (row.description || row.body || row.text || '').slice(0, 220)
    };
  }

  function examplePins() {
    return [
      { id: 'demo-lena', kind: 'friend', example: true, emoji: '👩',
        lat: 51.6506, lng: 11.1419, title: 'Lena (Beispiel)', shortName: 'Lena',
        timeLabel: '2 Std.', heat: 0.6, categoryLabel: 'Freund',
        meta: 'Beispiel · Harzgerode',
        text: 'So sieht ein Freund-Pin aus. Echte Standorte erscheinen nur mit Freigabe und Anmeldung.' },
      { id: 'demo-jonas', kind: 'friend', example: true, emoji: '🧔',
        lat: 51.7892, lng: 11.1470, title: 'Jonas (Beispiel)', shortName: 'Jonas',
        timeLabel: '5 Std.', heat: 0.7, categoryLabel: 'Freund',
        meta: 'Beispiel · Quedlinburg',
        text: 'Avatar-Pin mit Namensschild und Zeitangabe, wie auf der Snap Map.' },
      { id: 'demo-gruppe', kind: 'group', example: true,
        faces: ['🧑', '👩', '🧔', '👱'],
        lat: CENTER[0], lng: CENTER[1], title: 'Dorfrunde (Beispiel)', shortName: 'Dorfrunde',
        timeLabel: 'jetzt', heat: 1.0, categoryLabel: 'Gruppe',
        meta: 'Beispiel · Dankerode',
        text: 'Gruppen-Pin mit überlappenden Avatar-Kreisen am Dorfmittelpunkt.' },
      { id: 'demo-event', kind: 'event', example: true, emoji: '🎉',
        lat: 51.8323, lng: 10.7852, title: 'Stadtfest (Beispiel)', shortName: 'Stadtfest',
        timeLabel: 'Sa 18 Uhr', heat: 0.9, categoryLabel: 'Event',
        meta: 'Beispiel · Wernigerode',
        text: 'Echte Events erscheinen hier automatisch, sobald sie einen Standort haben.' },
      { id: 'demo-beitrag', kind: 'post', example: true, emoji: '📌',
        lat: 51.8953, lng: 11.0462, title: 'Suche & Biete (Beispiel)', shortName: 'Suche & Biete',
        timeLabel: '1 Tg.', heat: 0.5, categoryLabel: 'Beitrag',
        meta: 'Beispiel · Halberstadt',
        text: 'So sieht ein Beitrags-Pin als Memory auf der Karte aus.' }
    ];
  }

  function loadData() {
    dataLoaded = true;
    setStatus('Memorys werden geladen …');
    backendConfig().then(function (cfg) {
      var token = authToken();
      var jobs = [rest(cfg, 'events', token), rest(cfg, 'posts', token)];
      if (token) jobs.push(rest(cfg, 'friend_locations', token));
      return Promise.all(jobs);
    }).then(function (results) {
      var pins = [];
      (results[0] || []).forEach(function (r) { var p = toPin(r, 'event'); if (p) pins.push(p); });
      (results[1] || []).forEach(function (r) { var p = toPin(r, 'post'); if (p) pins.push(p); });
      (results[2] || []).forEach(function (r) {
        var p = toPin(r, 'friend');
        if (p) { p.emoji = '🧑'; pins.push(p); }
      });
      if (pins.length === 0) {
        allPins = examplePins();
        setStatus('Noch keine Standorte im Backend – Beispiel-Avatare zeigen das Snap-Map-Design.');
      } else {
        allPins = pins;
        setStatus(pins.length + (pins.length === 1 ? ' Pin' : ' Pins') + ' im Landkreis Harz. Tippe einen Avatar an.');
      }
      renderPins();
    }).catch(function () {
      allPins = examplePins();
      setStatus('Backend nicht erreichbar – Beispiel-Avatare zeigen das Snap-Map-Design.');
      renderPins();
    });
  }
})();
