#!/bin/bash
# Wayline : petit serveur local pour Mac (rien à installer).
cd "$(dirname "$0")"
PORT=8790
URL="http://localhost:$PORT/"
echo ""
echo "  Wayline V2.2 : votre voyage multidestinations, sans conflit."
echo "  Adresse : $URL"
echo "  Laisse cette fenêtre ouverte. Ferme-la pour arrêter Wayline."
echo ""
if lsof -i ":$PORT" >/dev/null 2>&1; then open "$URL"; exit 0; fi
(sleep 1 && open "$URL") &
if command -v python3 >/dev/null 2>&1 && xcode-select -p >/dev/null 2>&1 || [ -x /opt/homebrew/bin/python3 ] || [ -x /usr/local/bin/python3 ]; then
  exec python3 - "$PORT" <<'PY'
import http.server, sys
H = http.server.SimpleHTTPRequestHandler
H.extensions_map.update({'.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json', '.gz': 'application/octet-stream'})
http.server.ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1])), H).serve_forever()
PY
elif command -v node >/dev/null 2>&1; then
  exec node serveur.mjs "$PORT"
else
  echo "  Impossible de démarrer le serveur local sur ce Mac."
  echo "  Utilise plutôt la version en ligne (voir INSTALLER_SUR_IPHONE_IPAD_MAC.txt)."
  read -r -p "  Appuie sur Entrée pour fermer."
fi
