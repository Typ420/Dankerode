/* Dankerode Karten-Design (Build 6)
   Vollbild-Karte wie Snap Map / Google Maps, als Injektion ueber der App.
   Daten kommen per REST aus dem vorhandenen Supabase-Backend; die
   Zugangsdaten (URL + Publishable Key) werden aus dem App-Bundle gelesen,
   damit sie hier nicht doppelt stehen. */
(function () {
  'use strict';

  // Dankerode (Harzgerode, Harz) – per OpenStreetMap/Wikipedia verifiziert:
  // 51°35'29"N 11°8'18"E
  var CENTER = [51.5914, 11.1383];
  var START_ZOOM = 14;

  var CATEGORIES = {
    event:   { label: 'Event',        icon: '🎉' },
    post:    { label: 'Beitrag',      icon: '📌' },
    friend:  { label: 'Freund',       icon: '👤' },
    example: { label: 'Beispiel',     icon: '⭐' }
  };

  var map = null;
  var layerGroup = null;
  var meMarker = null;
  var allPins = [];
  var activeFilter = 'all';
  var dataLoaded = false;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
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

  var top = el('div', 'dk-map-top');
  var search = el('div', 'dk-map-search');
  search.appendChild(document.createTextNode('📍 Dankerode entdecken'));
  search.appendChild(el('small', '', 'Events, Beiträge und Menschen in deiner Nähe'));
  var closeBtn = el('button', 'dk-map-close', '✕');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', 'Karte schließen');
  top.appendChild(search);
  top.appendChild(closeBtn);

  var chips = el('div', 'dk-map-chips');
  [['all', 'Alles'], ['event', '🎉 Events'], ['post', '📌 Beiträge'], ['friend', '👤 Freunde']]
    .forEach(function (pair) {
      var c = el('button', 'dk-chip' + (pair[0] === 'all' ? ' dk-active' : ''), pair[1]);
      c.type = 'button';
      c.dataset.filter = pair[0];
      c.addEventListener('click', function () {
        activeFilter = pair[0];
        chips.querySelectorAll('.dk-chip').forEach(function (x) {
          x.classList.toggle('dk-active', x === c);
        });
        renderPins();
      });
      chips.appendChild(c);
    });

  var locateBtn = el('button', 'dk-map-locate', '◎');
  locateBtn.type = 'button';
  locateBtn.title = 'Mein Standort';
  locateBtn.setAttribute('aria-label', 'Mein Standort');

  var status = el('div', 'dk-map-status', 'Karte wird geladen …');

  var sheet = el('div', 'dk-sheet');
  sheet.appendChild(el('div', 'dk-sheet-handle'));
  var sheetCat = el('span', 'dk-sheet-cat', '');
  var sheetTitle = el('h2', '', '');
  var sheetMeta = el('p', '', '');
  var sheetText = el('p', '', '');
  var sheetOpen = el('button', 'dk-sheet-open', 'In der App öffnen');
  sheetOpen.type = 'button';
  sheet.appendChild(sheetCat);
  sheet.appendChild(sheetTitle);
  sheet.appendChild(sheetMeta);
  sheet.appendChild(sheetText);
  sheet.appendChild(sheetOpen);

  overlay.appendChild(mapDiv);
  overlay.appendChild(top);
  overlay.appendChild(chips);
  overlay.appendChild(locateBtn);
  overlay.appendChild(status);
  overlay.appendChild(sheet);
  document.body.appendChild(fab);
  document.body.appendChild(overlay);

  function setStatus(text) { status.textContent = text; }

  function showSheet(pin) {
    var cat = CATEGORIES[pin.kind] || CATEGORIES.post;
    sheetCat.textContent = cat.icon + ' ' + (pin.categoryLabel || cat.label) +
      (pin.example ? ' · Beispiel' : '');
    sheetTitle.textContent = pin.title || 'Ohne Titel';
    sheetMeta.textContent = pin.meta || '';
    sheetText.textContent = pin.text || '';
    sheet.classList.add('dk-open');
  }
  function hideSheet() { sheet.classList.remove('dk-open'); }
  sheetOpen.addEventListener('click', closeMap);

  /* ---------- Karte ---------- */
  function ensureMap() {
    if (map) return true;
    if (typeof L === 'undefined') {
      setStatus('Karte konnte nicht geladen werden. Bitte Internetverbindung prüfen.');
      return false;
    }
    map = L.map(mapDiv, { zoomControl: false }).setView(CENTER, START_ZOOM);
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-Mitwirkende'
    }).addTo(map);
    layerGroup = L.layerGroup().addTo(map);
    map.on('click', hideSheet);
    return true;
  }

  function pinIcon(pin) {
    var cat = CATEGORIES[pin.kind] || CATEGORIES.post;
    return L.divIcon({
      className: '',
      html: '<div class="dk-pin dk-pin-' + pin.kind + '"><span>' + cat.icon + '</span></div>',
      iconSize: [46, 46],
      iconAnchor: [23, 42]
    });
  }

  function renderPins() {
    if (!map || !layerGroup) return;
    layerGroup.clearLayers();
    var shown = 0;
    allPins.forEach(function (pin) {
      if (activeFilter !== 'all' && pin.kind !== activeFilter && !pin.example) return;
      if (activeFilter !== 'all' && pin.example) return;
      var m = L.marker([pin.lat, pin.lng], { icon: pinIcon(pin) }).addTo(layerGroup);
      m.on('click', function () {
        map.panTo([pin.lat, pin.lng]);
        showSheet(pin);
      });
      shown++;
    });
    if (meMarker) meMarker.addTo(layerGroup);
    if (shown === 0) setStatus('Hier ist noch nichts eingetragen. Erstelle ein Event oder einen Beitrag in der App.');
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
  closeBtn.addEventListener('click', closeMap);

  locateBtn.addEventListener('click', function () {
    if (!navigator.geolocation) {
      setStatus('Standort wird auf diesem Gerät nicht unterstützt.');
      return;
    }
    setStatus('Standort wird ermittelt …');
    navigator.geolocation.getCurrentPosition(function (pos) {
      var latlng = [pos.coords.latitude, pos.coords.longitude];
      if (meMarker) meMarker.remove();
      meMarker = L.marker(latlng, {
        icon: L.divIcon({ className: '', html: '<div class="dk-pin dk-pin-me"></div>', iconSize: [22, 22], iconAnchor: [11, 11] })
      });
      renderPins();
      map.setView(latlng, Math.max(map.getZoom(), 15));
      setStatus('Du bist hier. 📍');
    }, function () {
      setStatus('Standort nicht verfügbar. Bitte Standort-Berechtigung erlauben.');
    }, { enableHighAccuracy: true, timeout: 10000 });
  });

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
    var meta = [fmtDate(row.starts_at || row.start_at || row.created_at), row.location || row.place || row.address || '']
      .filter(Boolean).join(' · ');
    return {
      kind: kind,
      lat: lat,
      lng: lng,
      title: row.title || row.name || row.display_name || (kind === 'event' ? 'Event' : 'Beitrag'),
      categoryLabel: row.category || '',
      meta: meta,
      text: (row.description || row.body || row.text || '').slice(0, 220)
    };
  }

  function examplePins() {
    return [
      { kind: 'example', example: true, lat: CENTER[0] + 0.0016, lng: CENTER[1] + 0.0012,
        title: 'Dorffest am Schützenplatz', categoryLabel: 'Event', meta: 'Beispiel · Dankerode',
        text: 'So sieht ein Event-Pin aus. Echte Events erscheinen hier automatisch, sobald sie einen Standort haben.' },
      { kind: 'example', example: true, lat: CENTER[0] - 0.0013, lng: CENTER[1] + 0.0026,
        title: 'Suche & Biete: Brennholz', categoryLabel: 'Beitrag', meta: 'Beispiel · Dankerode',
        text: 'So sieht ein Beitrags-Pin aus.' },
      { kind: 'example', example: true, lat: CENTER[0] + 0.0004, lng: CENTER[1] - 0.0030,
        title: 'Nachbar in der Nähe', categoryLabel: 'Freund', meta: 'Beispiel · nur mit Freigabe',
        text: 'Freund-Standorte erscheinen nur, wenn sie freigegeben sind und du angemeldet bist.' }
    ];
  }

  function loadData() {
    dataLoaded = true;
    setStatus('Events und Beiträge werden geladen …');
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
        if (p) { p.title = r.display_name || r.name || 'Freund'; pins.push(p); }
      });
      if (pins.length === 0) {
        allPins = examplePins();
        setStatus('Noch keine Standorte im Backend – Beispiel-Pins zeigen das Design.');
      } else {
        allPins = pins;
        setStatus(pins.length + (pins.length === 1 ? ' Pin' : ' Pins') + ' in deiner Heimat. Tippe einen Pin an.');
      }
      renderPins();
    }).catch(function () {
      allPins = examplePins();
      setStatus('Backend nicht erreichbar – Beispiel-Pins zeigen das Design.');
      renderPins();
    });
  }
})();
