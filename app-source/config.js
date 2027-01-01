// Dankerode App – Konfiguration
//
// Hier die Werte des eigenen, kostenlosen Supabase-Projekts eintragen:
//   Supabase-Dashboard -> Project Settings -> API
//   - Project URL            -> supabaseUrl
//   - Publishable/Anon Key   -> supabasePublishableKey (öffentlicher App-Key,
//                               kein Geheimnis; NIEMALS den Service-Role-Key hier eintragen)
//
// Solange die Felder leer sind, läuft die App im klar markierten Demo-Modus
// mit Beispiel-Pins und ohne echtes Backend.
window.DANKERODE_CONFIG = {
  supabaseUrl: "",
  supabasePublishableKey: "",

  // Karten-Start: Dankerode, Landkreis Harz
  center: [51.5914, 11.1383],
  zoom: 10,
  regionName: "Landkreis Harz"
};
