// Dankerode App – Neustart (Build 10)
// Echter, lesbarer Quellcode statt Patchen einer kompilierten App.
// Karte als Hauptansicht im Snap-Map-Stil, kein Forum-Gefühl.
//
// Backend: eigenes kostenloses Supabase-Projekt (siehe config.js).
// Ohne konfiguriertes Backend läuft die App im Demo-Modus mit
// klar markierten Beispiel-Pins. Keine Zugangsdaten im Code.
(function () {
  "use strict";

  var cfg = window.DANKERODE_CONFIG || {};
  var backendReady = Boolean(cfg.supabaseUrl && cfg.supabasePublishableKey);
  var center = cfg.center || [51.5914, 11.1383];

  // ---------- Demo-Daten (generisch, keine echten Personen) ----------
  var PLACES = [
    { name: "Dankerode", lat: 51.5914, lng: 11.1383, heat: 1.0 },
    { name: "Harzgerode", lat: 51.6500, lng: 11.1390, heat: 0.7 },
    { name: "Quedlinburg", lat: 51.7892, lng: 11.1475, heat: 0.85 },
    { name: "Wernigerode", lat: 51.8333, lng: 10.7833, heat: 0.9 },
    { name: "Halberstadt", lat: 51.8960, lng: 11.0500, heat: 0.75 },
    { name: "Goslar", lat: 51.9060, lng: 10.4290, heat: 0.8 },
    { name: "Nordhausen", lat: 51.5040, lng: 10.7910, heat: 0.65 },
    { name: "Braunschweig", lat: 52.2689, lng: 10.5268, heat: 0.95 },
    { name: "Magdeburg", lat: 52.1205, lng: 11.6276, heat: 0.9 }
  ];

  var demoPins = [
    { id: "demo-1", kind: "friend", emoji: "🧑", name: "Beispiel: Alex", time: "vor 12 Min.", lat: 51.5928, lng: 11.1360, ring: "#ffd23f", body: "#ffd23f", text: "Beispiel-Pin (Demo). Echte Freunde erscheinen hier, sobald das eigene Supabase-Backend verbunden ist." },
    { id: "demo-2", kind: "event", emoji: "🎉", name: "Beispiel: Dorffest", time: "Sa 18:00", lat: 51.5901, lng: 11.1412, ring: "#35d07f", body: "#35d07f", text: "Beispiel-Event (Demo) in Dankerode. Echte Events kommen später aus der Datenbank." },
    { id: "demo-3", kind: "post", emoji: "📌", name: "Beispiel: Beitrag", time: "vor 1 Std.", lat: 51.5945, lng: 11.1440, ring: "#2f9bff", body: "#2f9bff", text: "Beispiel-Beitrag (Demo) mit Standort." },
    { id: "demo-4", kind: "friend", emoji: "👩", name: "Beispiel: Mia", time: "vor 32 Min.", lat: 51.6500, lng: 11.1390, ring: "#ff7ac6", body: "#ff7ac6", text: "Beispiel-Pin (Demo) in Harzgerode." },
    { id: "demo-5", kind: "group", emoji: "👥", name: "Beispiel: Dorfrunde", time: "4 Leute", lat: 51.5880, lng: 11.1320, ring: "#7b3ff2", body: "#7b3ff2", text: "Beispiel-Gruppe (Demo). Gruppenchat kommt mit dem Backend." }
  ];

  var pins = demoPins.slice();
  var markers = {};        // pinId -> Leaflet-Marker
  var heatLayers = [];
  var sparkLayers = [];
  var effectsOn = true;
  var darkTiles = true;
  var discovered = 2.5;
  var visited = {};
  var ghost = localStorage.getItem("dankerode-ghost") === "1";

  // ---------- Karte ----------
  var map = L.map("map", { zoomControl: false, attributionControl: true })
    .setView(center, cfg.zoom || 10);

  var carto = L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
    attribution: "&copy; OpenStreetMap-Mitwirkende &copy; CARTO",
    subdomains: "abcd", maxZoom: 19
  });
  var osm = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap-Mitwirkende", maxZoom: 19
  });
  carto.addTo(map);

  // Fallback: wenn die dunklen Kacheln nicht laden, helle OSM-Karte nehmen.
  var tileErrors = 0;
  carto.on("tileerror", function () {
    tileErrors += 1;
    if (tileErrors >= 6 && darkTiles) {
      darkTiles = false;
      map.removeLayer(carto);
      osm.addTo(map);
    }
  });

  function heatColor(h) {
    if (h >= 0.9) return "#ff3b30";
    if (h >= 0.8) return "#ff9500";
    if (h >= 0.7) return "#ffd23f";
    return "#35d07f";
  }

  function drawHeat() {
    heatLayers.forEach(function (l) { map.removeLayer(l); });
    sparkLayers.forEach(function (l) { map.removeLayer(l); });
    heatLayers = []; sparkLayers = [];
    if (!effectsOn) return;
    PLACES.forEach(function (p) {
      var size = Math.round(90 + p.heat * 130);
      var icon = L.divIcon({
        className: "",
        html: '<div class="heat-glow" style="width:' + size + "px;height:" + size + "px;background:radial-gradient(circle," +
          heatColor(p.heat) + "cc 0%," + heatColor(p.heat) + "55 45%,transparent 70%)\"></div>",
        iconSize: [size, size], iconAnchor: [size / 2, size / 2]
      });
      heatLayers.push(L.marker([p.lat, p.lng], { icon: icon, interactive: false }).addTo(map));
      if (p.heat >= 0.85) {
        var spark = L.divIcon({
          className: "",
          html: '<div class="spark">✨</div>',
          iconSize: [20, 20], iconAnchor: [10, 26]
        });
        sparkLayers.push(L.marker([p.lat, p.lng], { icon: spark, interactive: false }).addTo(map));
      }
    });
  }

  function pinIcon(pin) {
    var heads = pin.kind === "group"
      ? '<span class="pin-head">🧑</span><span class="pin-head">👩</span><span class="pin-head">🧔</span>'
      : '<div class="pin-head">' + pin.emoji + "</div>";
    return L.divIcon({
      className: "",
      html: '<div class="pin-figure' + (pin.kind === "group" ? " group-pin" : "") +
        '" style="--ring:' + (pin.ring || "#2f9bff") + ";--body:" + (pin.body || "#2f9bff") + '">' +
        heads + '<div class="pin-body"></div>' +
        '<span class="pin-label">' + escapeHtml(pin.name) +
        "<small>" + escapeHtml(pin.time || "") + "</small></span></div>",
      iconSize: [120, 118], iconAnchor: [60, 92]
    });
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function drawPins() {
    Object.keys(markers).forEach(function (id) { map.removeLayer(markers[id]); });
    markers = {};
    pins.forEach(function (pin) {
      var m = L.marker([pin.lat, pin.lng], { icon: pinIcon(pin) }).addTo(map);
      m.on("click", function () { openPin(pin); });
      markers[pin.id] = m;
    });
    drawAvatarRow();
  }

  function drawAvatarRow() {
    var row = document.getElementById("avatarRow");
    row.innerHTML = "";
    pins.forEach(function (pin) {
      var b = document.createElement("button");
      b.className = "row-avatar";
      b.innerHTML = '<span class="face" style="--ring:' + (pin.ring || "#2f9bff") + '">' + pin.emoji +
        '</span><span class="name">' + escapeHtml(pin.name.replace(/^Beispiel:\s*/, "")) + "</span>";
      b.addEventListener("click", function () { flyToPin(pin); });
      row.appendChild(b);
    });
  }

  function flyToPin(pin) {
    map.flyTo([pin.lat, pin.lng], Math.max(map.getZoom(), 14), { duration: 1.1 });
    openPin(pin);
  }

  // ---------- Bottom-Sheet ----------
  var sheet = document.getElementById("sheet");
  var sheetContent = document.getElementById("sheetContent");
  function showSheet(html) { sheetContent.innerHTML = html; sheet.hidden = false; }
  function hideSheet() { sheet.hidden = true; }
  document.getElementById("sheetClose").addEventListener("click", hideSheet);

  function openPin(pin) {
    if (!visited[pin.id]) {
      visited[pin.id] = true;
      discovered = Math.min(100, discovered + 0.4);
      document.getElementById("discoveredValue").textContent =
        discovered.toFixed(1).replace(".", ",");
    }
    var kindLabel = { friend: "👤 Freund", event: "🎉 Event", post: "📌 Beitrag", group: "👥 Gruppe" }[pin.kind] || "📍 Ort";
    showSheet(
      "<h2>" + pin.emoji + " " + escapeHtml(pin.name) + "</h2>" +
      '<div class="meta">' + kindLabel + " · " + escapeHtml(pin.time || "") +
      (backendReady ? "" : " · Demo") + "</div>" +
      "<p>" + escapeHtml(pin.text || "") + "</p>" +
      '<button class="sheet-action" id="sheetAction">In der App öffnen</button>'
    );
    document.getElementById("sheetAction").addEventListener("click", function () {
      if (!backendReady) {
        showSheet("<h2>Demo-Modus</h2><p>Das ist ein Beispiel-Pin. Sobald das eigene kostenlose Supabase-Projekt in <b>config.js</b> eingetragen ist, kommen hier echte Freunde, Events und Beiträge.</p>");
      } else {
        hideSheet();
      }
    });
  }

  function friendsSheet() {
    var friends = pins.filter(function (p) { return p.kind === "friend" || p.kind === "group"; });
    var html = "<h2>👥 Freunde</h2>" + '<div class="meta">' +
      (backendReady ? "Tippen fliegt zum Pin" : "Demo – Beispiel-Freunde, tippen fliegt zum Pin") + "</div>";
    friends.forEach(function (pin) {
      html += '<button class="friend-row" data-pin="' + pin.id + '">' +
        '<span class="face" style="--ring:' + (pin.ring || "#2f9bff") + '">' + pin.emoji + "</span>" +
        '<span class="who"><b>' + escapeHtml(pin.name) + "</b><small>" +
        escapeHtml(pin.time || "") + " · Entfernung folgt mit Standort</small></span><span>›</span></button>";
    });
    showSheet(html);
    sheetContent.querySelectorAll(".friend-row").forEach(function (row) {
      row.addEventListener("click", function () {
        var pin = pins.filter(function (p) { return p.id === row.dataset.pin; })[0];
        if (pin) flyToPin(pin);
      });
    });
  }

  function cameraSheet() {
    showSheet(
      "<h2>📷 Kamera</h2>" +
      '<div class="meta">Foto aufnehmen und ansehen – hochgeladen wird nichts ohne dein Backend.</div>' +
      '<label class="sheet-action">Foto aufnehmen' +
      '<input id="cameraInput" type="file" accept="image/*" capture="environment" hidden></label>' +
      '<img id="cameraPreview" alt="Foto-Vorschau">'
    );
    var input = document.getElementById("cameraInput");
    input.addEventListener("change", function () {
      var file = input.files && input.files[0];
      if (!file) return;
      var img = document.getElementById("cameraPreview");
      img.src = URL.createObjectURL(file);
      img.style.display = "block";
    });
  }

  // ---------- Chips ----------
  document.querySelectorAll(".chip").forEach(function (chip) {
    chip.addEventListener("click", function () {
      document.querySelectorAll(".chip").forEach(function (c) { c.classList.remove("active"); });
      chip.classList.add("active");
      var view = chip.dataset.view;
      if (view === "visited") {
        var hottest = PLACES.slice().sort(function (a, b) { return b.heat - a.heat; })[0];
        map.flyTo([hottest.lat, hottest.lng], 12, { duration: 1.2 });
        showSheet("<h2>🏆 Meistbesucht</h2><p>Heißester Ort gerade: <b>" + escapeHtml(hottest.name) +
          "</b>. Die Heat-Glows zeigen, wo im Landkreis Harz am meisten los ist.</p>");
      } else if (view === "footprints") {
        friendsSheet();
      } else {
        hideSheet();
        map.flyTo(center, cfg.zoom || 10, { duration: 1.0 });
      }
    });
  });

  // ---------- Suche ----------
  var searchInput = document.getElementById("searchInput");
  var searchResults = document.getElementById("searchResults");
  searchInput.addEventListener("input", function () {
    var q = searchInput.value.trim().toLowerCase();
    searchResults.innerHTML = "";
    if (!q) { searchResults.hidden = true; return; }
    var hits = [];
    PLACES.forEach(function (p) {
      if (p.name.toLowerCase().indexOf(q) !== -1) hits.push({ label: "📍 " + p.name, lat: p.lat, lng: p.lng, pin: null });
    });
    pins.forEach(function (pin) {
      if (pin.name.toLowerCase().indexOf(q) !== -1) hits.push({ label: pin.emoji + " " + pin.name, lat: pin.lat, lng: pin.lng, pin: pin });
    });
    hits.slice(0, 8).forEach(function (hit) {
      var li = document.createElement("li");
      li.textContent = hit.label;
      li.addEventListener("click", function () {
        searchResults.hidden = true;
        searchInput.blur();
        if (hit.pin) flyToPin(hit.pin);
        else map.flyTo([hit.lat, hit.lng], 13, { duration: 1.1 });
      });
      searchResults.appendChild(li);
    });
    searchResults.hidden = hits.length === 0;
  });

  // ---------- Seiten-Buttons ----------
  var ghostBtn = document.getElementById("ghostBtn");
  var ghostStatus = document.getElementById("ghostStatus");
  function renderGhost() {
    ghostBtn.classList.toggle("off", !ghost);
    ghostStatus.hidden = !ghost;
  }
  ghostBtn.addEventListener("click", function () {
    ghost = !ghost;
    localStorage.setItem("dankerode-ghost", ghost ? "1" : "0");
    renderGhost();
  });
  renderGhost();

  document.getElementById("layersBtn").addEventListener("click", function () {
    effectsOn = !effectsOn;
    drawHeat();
    showSheet("<h2>🗂️ Karten-Effekte</h2><p>Heat-Glow und Funken sind jetzt <b>" +
      (effectsOn ? "an" : "aus") + "</b>.</p>");
  });

  var ownMarker = null;
  document.getElementById("locateBtn").addEventListener("click", function () {
    if (!navigator.geolocation) {
      showSheet("<h2>◎ Standort</h2><p>Dieses Gerät gibt keinen Standort her.</p>");
      return;
    }
    navigator.geolocation.getCurrentPosition(function (pos) {
      var latlng = [pos.coords.latitude, pos.coords.longitude];
      if (ownMarker) map.removeLayer(ownMarker);
      ownMarker = L.marker(latlng, {
        icon: L.divIcon({ className: "", html: '<div class="own-dot"></div>', iconSize: [20, 20], iconAnchor: [10, 10] })
      }).addTo(map);
      map.flyTo(latlng, 15, { duration: 1.1 });
    }, function (err) {
      showSheet("<h2>◎ Standort</h2><p>Standort konnte nicht ermittelt werden. [Fehler: " +
        escapeHtml(err.message || err.code) + "]</p>");
    }, { enableHighAccuracy: true, timeout: 10000 });
  });

  document.getElementById("compassBtn").addEventListener("click", function () {
    map.flyTo(center, cfg.zoom || 10, { duration: 1.0 });
  });
  document.getElementById("zoomInBtn").addEventListener("click", function () { map.zoomIn(); });
  document.getElementById("zoomOutBtn").addEventListener("click", function () { map.zoomOut(); });

  // ---------- Bottom-Navigation ----------
  document.querySelectorAll(".nav-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      document.querySelectorAll(".nav-btn").forEach(function (b) { b.classList.remove("active"); });
      btn.classList.add("active");
      var nav = btn.dataset.nav;
      if (nav === "map") { hideSheet(); map.flyTo(center, cfg.zoom || 10, { duration: 1.0 }); }
      else if (nav === "friends") friendsSheet();
      else if (nav === "camera") cameraSheet();
      else if (nav === "chat") {
        showSheet("<h2>💬 Chat</h2><p>" + (backendReady
          ? "Chat kommt mit den Gruppen aus deinem Backend."
          : "Chat ist im Demo-Modus noch leer. Mit dem eigenen Supabase-Backend kommen hier echte Nachrichten.") + "</p>");
      } else if (nav === "events") {
        var events = pins.filter(function (p) { return p.kind === "event"; });
        if (events.length) flyToPin(events[0]);
        else showSheet("<h2>🎉 Events</h2><p>Noch keine Events mit Standort.</p>");
      }
    });
  });

  // ---------- Auth (Supabase, echte Fehlermeldung) ----------
  var authDialog = document.getElementById("authDialog");
  var authMode = "signup"; // oder "login"
  var authError = document.getElementById("authError");
  var authInfo = document.getElementById("authInfo");

  function openAuth() {
    authError.hidden = true; authInfo.hidden = true;
    authDialog.hidden = false;
  }
  document.getElementById("profileBtn").addEventListener("click", openAuth);
  document.getElementById("avatarBtn").addEventListener("click", openAuth);
  document.getElementById("authClose").addEventListener("click", function () { authDialog.hidden = true; });
  document.getElementById("authToggle").addEventListener("click", function () {
    authMode = authMode === "signup" ? "login" : "signup";
    document.getElementById("authSubmit").textContent = authMode === "signup" ? "Konto erstellen" : "Anmelden";
    this.textContent = authMode === "signup" ? "Schon ein Konto? Anmelden" : "Neu hier? Konto erstellen";
    authError.hidden = true; authInfo.hidden = true;
  });

  function showAuthError(err) {
    var msg = (err && (err.msg || err.message || err.error_description || err.error)) || "Unbekannter Fehler";
    var code = err && (err.code || err.status);
    authError.textContent = "Die Anfrage konnte nicht abgeschlossen werden. [Fehler: " + msg + (code ? " (" + code + ")" : "") + "]";
    authError.hidden = false;
  }

  document.getElementById("authForm").addEventListener("submit", function (ev) {
    ev.preventDefault();
    authError.hidden = true; authInfo.hidden = true;
    var email = document.getElementById("authEmail").value.trim().toLowerCase();
    var password = document.getElementById("authPassword").value;
    var name = document.getElementById("authName").value.trim();

    if (!backendReady) {
      authInfo.textContent = "Demo-Modus: Noch kein eigenes Supabase-Backend verbunden (config.js). Registrierung und Anmeldung werden echt, sobald Project URL und Publishable Key eingetragen sind.";
      authInfo.hidden = false;
      return;
    }

    var submit = document.getElementById("authSubmit");
    submit.disabled = true;
    var url = cfg.supabaseUrl.replace(/\/$/, "") +
      (authMode === "signup" ? "/auth/v1/signup" : "/auth/v1/token?grant_type=password");
    var body = authMode === "signup"
      ? { email: email, password: password, data: { display_name: name } }
      : { email: email, password: password };

    fetch(url, {
      method: "POST",
      headers: {
        "apikey": cfg.supabasePublishableKey,
        "Authorization": "Bearer " + cfg.supabasePublishableKey,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body)
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) throw data;
        return data;
      });
    }).then(function (data) {
      if (authMode === "signup" && !data.access_token) {
        authInfo.textContent = "Konto angelegt. Bitte Bestätigungsmail öffnen und danach anmelden.";
        authInfo.hidden = false;
      } else {
        if (data.access_token) localStorage.setItem("dankerode-access-token", data.access_token);
        authInfo.textContent = "Angemeldet. Willkommen in der Dankerode App!";
        authInfo.hidden = false;
        setTimeout(function () { authDialog.hidden = true; loadBackendPins(); }, 700);
      }
    }).catch(showAuthError).then(function () { submit.disabled = false; });
  });

  // ---------- Backend-Daten (Supabase REST) ----------
  function restGet(table) {
    var token = localStorage.getItem("dankerode-access-token");
    return fetch(cfg.supabaseUrl.replace(/\/$/, "") + "/rest/v1/" + table + "?select=*&limit=100", {
      headers: {
        "apikey": cfg.supabasePublishableKey,
        "Authorization": "Bearer " + (token || cfg.supabasePublishableKey)
      }
    }).then(function (res) {
      if (!res.ok) throw new Error(table + " HTTP " + res.status);
      return res.json();
    });
  }

  function rowToPin(row, kind, emoji, ring) {
    var lat = row.latitude != null ? row.latitude : row.lat;
    var lng = row.longitude != null ? row.longitude : row.lng;
    if (lat == null || lng == null) return null;
    return {
      id: kind + "-" + (row.id || Math.random()),
      kind: kind, emoji: emoji, ring: ring, body: ring,
      name: row.title || row.display_name || row.name || (kind === "event" ? "Event" : "Beitrag"),
      time: row.starts_at ? new Date(row.starts_at).toLocaleString("de-DE") :
            (row.created_at ? new Date(row.created_at).toLocaleDateString("de-DE") : ""),
      lat: Number(lat), lng: Number(lng),
      text: row.description || row.body || row.content || ""
    };
  }

  function loadBackendPins() {
    if (!backendReady) return;
    Promise.allSettled([restGet("events"), restGet("posts")]).then(function (results) {
      var loaded = [];
      var kinds = [["event", "🎉", "#35d07f"], ["post", "📌", "#2f9bff"]];
      results.forEach(function (r, i) {
        if (r.status !== "fulfilled" || !Array.isArray(r.value)) return;
        r.value.forEach(function (row) {
          var pin = rowToPin(row, kinds[i][0], kinds[i][1], kinds[i][2]);
          if (pin) loaded.push(pin);
        });
      });
      if (loaded.length) { pins = loaded; drawPins(); }
      // Ohne Standort-Daten bleiben die Demo-Pins sichtbar, damit die
      // Karte nie leer wirkt; das Demo-Badge erklärt den Stand.
    });
  }

  // ---------- Start ----------
  document.getElementById("regionTitle").textContent = cfg.regionName || "Landkreis Harz";
  document.getElementById("demoBadge").hidden = backendReady;
  drawHeat();
  drawPins();
  loadBackendPins();
})();
