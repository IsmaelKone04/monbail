#!/usr/bin/env bash
# Jalon M14 (Lot C) — localisation par carte / lien Google Maps : E2E contre docker compose.
# Couvre `POST /geo/resoudre` : lecture directe des coordonnées, rejet, authentification.
# La résolution des liens raccourcis (`maps.app.goo.gl`) touche le réseau réel — non testée
# ici ; elle l'est en unitaire (`apps/api/src/geo/geo.service.test.ts`, fetch mocké).
set -u
API=${API:-http://localhost:3001/api}
pass=0; fail=0
chk(){ if [ "$1" = "$2" ]; then echo "  OK  $3 ($1)"; pass=$((pass+1)); else echo "  FAIL $3 — attendu $2, obtenu $1"; fail=$((fail+1)); fi; }
has(){ case "$1" in *"$2"*) echo "  OK  $3"; pass=$((pass+1));; *) echo "  FAIL $3 — '$2' absent dans '$1'"; fail=$((fail+1));; esac; }
j(){ node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8"))'"$1" 2>/dev/null; }
redis(){ docker compose exec -T redis redis-cli "$@" 2>/dev/null | tr -d '\r'; }
flush_throttle(){ redis EVAL "for _,k in ipairs(redis.call('keys','throttle:*')) do redis.call('del',k) end; return 1" 0 >/dev/null; }
resoudre(){ curl -s -X POST "$API/geo/resoudre" -H "authorization: Bearer $TOK" -H 'content-type: application/json' -d "$1"; }
code_resoudre(){ curl -s -o /dev/null -w '%{http_code}' -X POST "$API/geo/resoudre" -H "authorization: Bearer $TOK" -H 'content-type: application/json' -d "$1"; }

RND=$RANDOM
mkphone(){ printf '+22505%08d' $(( (RND * 10 + $1) % 100000000 )); }
PH=$(mkphone 1)
PW=monbail123

echo "== préparation : compte de test =="
curl -s -o /dev/null -X POST "$API/auth/register" -H 'content-type: application/json' \
  -d "{\"phone\":\"$PH\",\"password\":\"$PW\",\"fullName\":\"Geo E2E\",\"role\":\"PROPRIETAIRE\",\"acceptCGU\":true}"
flush_throttle
TOK=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"$PH\",\"password\":\"$PW\"}" | j '.tokens.accessToken')
has "${TOK:+ok}" "ok" "jeton d'accès obtenu"

echo "== authentification requise =="
flush_throttle
chk "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/geo/resoudre" -H 'content-type: application/json' -d '{"url":"5.33,-4.02"}')" "401" "sans jeton → 401"

echo "== lecture directe des coordonnées d'un lien Google Maps =="
flush_throttle
R1=$(resoudre '{"url":"https://www.google.com/maps/place/Plateau/@5.4,-4.1,15z/data=!3d5.3242!4d-4.0197"}')
chk "$(printf '%s' "$R1" | j '.source')" "COORDONNEES" "source = COORDONNEES"
chk "$(printf '%s' "$R1" | j '.geo.lat')" "5.3242" "latitude extraite du repère !3d/!4d"
chk "$(printf '%s' "$R1" | j '.geo.lng')" "-4.0197" "longitude extraite"
chk "$(printf '%s' "$R1" | j '.dansLePays')" "true" "position reconnue en Côte d'Ivoire"

echo "== coordonnées brutes collées =="
flush_throttle
chk "$(code_resoudre '{"url":"5.3364, -4.0267"}')" "200" "« lat, lng » collé → 200"
flush_throttle
chk "$(printf '%s' "$(resoudre '{"url":"48.8566, 2.3522"}')" | j '.dansLePays')" "false" "position hors du pays → dansLePays=false"

echo "== saisies non exploitables =="
flush_throttle
chk "$(code_resoudre '{"url":"coucou"}')" "422" "texte quelconque → 422"
flush_throttle
chk "$(code_resoudre '{"url":"https://exemple.ci/pas-une-carte"}')" "422" "URL sans coordonnées → 422"
flush_throttle
chk "$(code_resoudre '{"url":""}')" "400" "corps vide → 400 (validation)"

flush_throttle
echo
echo "==================  $pass OK / $fail FAIL  =================="
[ "$fail" -eq 0 ]
