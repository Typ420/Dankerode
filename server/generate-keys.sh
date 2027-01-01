#!/usr/bin/env bash
# Erzeugt alle Geheimnisse und schreibt sie in eine neue .env.
# Bestehende .env wird nicht ueberschrieben.
set -euo pipefail
cd "$(dirname "$0")"

if [ -f .env ]; then
  echo "Fehler: .env existiert schon. Erst sichern/umbenennen, dann erneut laufen lassen." >&2
  exit 1
fi
if [ ! -f .env.example ]; then
  echo "Fehler: .env.example nicht gefunden." >&2
  exit 1
fi
command -v python3 >/dev/null || { echo "Fehler: python3 wird gebraucht." >&2; exit 1; }

python3 - <<'PY'
import base64, hashlib, hmac, json, secrets, string, time

def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()

def jwt(secret: str, role: str) -> str:
    now = int(time.time())
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "role": role,
        "aud": "authenticated",
        "iss": "supabase",
        "iat": now,
        "exp": now + 10 * 365 * 24 * 3600,
    }
    signing_input = (
        b64url(json.dumps(header, separators=(",", ":")).encode())
        + "."
        + b64url(json.dumps(payload, separators=(",", ":")).encode())
    )
    signature = hmac.new(secret.encode(), signing_input.encode(), hashlib.sha256).digest()
    return signing_input + "." + b64url(signature)

alphabet = string.ascii_letters + string.digits
values = {
    "POSTGRES_PASSWORD": "".join(secrets.choice(alphabet) for _ in range(32)),
    "JWT_SECRET": secrets.token_urlsafe(48),
    "SECRET_KEY_BASE": secrets.token_urlsafe(64),
    "DASHBOARD_PASSWORD": "".join(secrets.choice(alphabet) for _ in range(24)),
}
values["ANON_KEY"] = jwt(values["JWT_SECRET"], "anon")
values["SERVICE_ROLE_KEY"] = jwt(values["JWT_SECRET"], "service_role")

out_lines = []
for line in open(".env.example", encoding="utf-8"):
    stripped = line.strip()
    replaced = False
    for key, value in values.items():
        if stripped.startswith(key + "="):
            out_lines.append(f"{key}={value}\n")
            replaced = True
            break
    if not replaced:
        out_lines.append(line)

with open(".env", "w", encoding="utf-8") as fh:
    fh.writelines(out_lines)
PY

chmod 600 .env
echo "Fertig: .env mit neuen Geheimnissen erstellt (Rechte 600)."
echo "Jetzt noch DOMAIN, API_EXTERNAL_URL, SITE_URL und SMTP_* in .env anpassen."
echo "ANON_KEY aus .env kommt spaeter in die App. SERVICE_ROLE_KEY bleibt geheim."
