#!/usr/bin/env bash
# Jalon M5 — tests d'abus / durcissement, contre la stack docker compose.
set -u
API=${API:-http://localhost:3001/api}
pass=0; fail=0
chk(){ if [ "$1" = "$2" ]; then echo "  OK  $3 ($1)"; pass=$((pass+1)); else echo "  FAIL $3 — attendu $2, obtenu $1"; fail=$((fail+1)); fi; }
ge(){ if [ "$1" -ge "$2" ] 2>/dev/null; then echo "  OK  $3 ($1 >= $2)"; pass=$((pass+1)); else echo "  FAIL $3 — $1 < $2"; fail=$((fail+1)); fi; }
has(){ case "$1" in *"$2"*) echo "  OK  $3"; pass=$((pass+1));; *) echo "  FAIL $3 — '$2' absent"; fail=$((fail+1));; esac; }
hasnot(){ case "$1" in *"$2"*) echo "  FAIL $3 — '$2' présent"; fail=$((fail+1));; *) echo "  OK  $3"; pass=$((pass+1));; esac; }
j(){ node -pe 'JSON.parse(require("fs").readFileSync(0))'"$1" 2>/dev/null; }
flush_guards(){
  docker compose exec -T redis redis-cli EVAL \
    "for _,k in ipairs(redis.call('keys','throttle:*')) do redis.call('del',k) end; for _,k in ipairs(redis.call('keys','login:fail:*')) do redis.call('del',k) end; return 1" 0 \
    >/dev/null 2>&1
}

SEED_PHONE='+2250700000000'; SEED_PW='monbail123'

echo "== en-têtes de sécurité =="
H=$(curl -s -D - -o /dev/null "$API/health/live" | tr 'A-Z' 'a-z')
has "$H" "strict-transport-security" "HSTS présent"
has "$H" "referrer-policy" "Referrer-Policy présent"
hasnot "$H" "x-powered-by" "x-powered-by retiré"

echo "== documentation OpenAPI (SWAGGER_ENABLED=true en dev) =="
chk "$(curl -s -o /dev/null -w '%{http_code}' http://localhost:3001/api/docs)" "200" "/api/docs accessible en dev"

echo "== limite de taille du corps (défaut NestJS 100 ko) =="
BIG=$(node -e "process.stdout.write('{\"phone\":\"+2250700000000\",\"password\":\"'+'x'.repeat(300000)+'\"}')")
chk "$(printf '%s' "$BIG" | curl -s -o /dev/null -w '%{http_code}' -X POST "$API/auth/login" -H 'content-type: application/json' --data-binary @-)" "413" "corps > 100 ko rejeté (413)"

echo "== cookies de session httpOnly + CSRF =="
flush_guards
LOGIN_H=$(curl -s -D - -o /dev/null -X POST "$API/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"$SEED_PHONE\",\"password\":\"$SEED_PW\"}")
has "$LOGIN_H" "mb_rt=" "cookie mb_rt posé"
has "$(printf '%s' "$LOGIN_H" | tr 'A-Z' 'a-z')" "httponly" "mb_rt HttpOnly"
has "$(printf '%s' "$LOGIN_H" | tr 'A-Z' 'a-z')" "samesite=strict" "mb_rt SameSite=Strict"
has "$LOGIN_H" "mb_csrf=" "cookie mb_csrf posé"

CJ=$(mktemp)
curl -s -c "$CJ" -o /dev/null -X POST "$API/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"$SEED_PHONE\",\"password\":\"$SEED_PW\"}"
CSRF=$(awk '/mb_csrf/{print $7}' "$CJ")
echo "  (csrf=${CSRF:0:8}…)"
chk "$(curl -s -b "$CJ" -o /dev/null -w '%{http_code}' -X POST "$API/auth/refresh")" "403" "refresh via cookie sans en-tête CSRF → 403"
chk "$(curl -s -b "$CJ" -c "$CJ" -o /dev/null -w '%{http_code}' -X POST "$API/auth/refresh" -H "x-csrf-token: $CSRF")" "200" "refresh via cookie avec CSRF valide → 200"

echo "== chemin mobile : jeton dans le corps, pas de CSRF requis =="
flush_guards
RT=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"$SEED_PHONE\",\"password\":\"$SEED_PW\"}" | j '.tokens.refreshToken')
chk "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/auth/refresh" -H 'content-type: application/json' -d "{\"refreshToken\":\"$RT\"}")" "200" "refresh via corps sans CSRF → 200"

echo "== abus de /auth/login → 429 (throttler + verrou) =="
flush_guards
CODES=""
for i in $(seq 1 14); do
  CODES="$CODES $(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/auth/login" -H 'content-type: application/json' -d '{"phone":"+2250799999999","password":"mauvais"}')"
done
echo "  codes: $CODES"
has "$CODES" "429" "429 renvoyé sur tentatives répétées"

echo "== verrou anti-bruteforce par compte (5 échecs → 429 même avec le bon mdp) =="
flush_guards
TP='+2250788887777'
curl -s -o /dev/null -X POST "$API/auth/register" -H 'content-type: application/json' \
  -d "{\"phone\":\"$TP\",\"password\":\"monbail123\",\"fullName\":\"Cible Verrou\",\"role\":\"LOCATAIRE\",\"acceptCGU\":true}"
for i in $(seq 1 5); do
  curl -s -o /dev/null -X POST "$API/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"$TP\",\"password\":\"faux$i\"}"
done
chk "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"$TP\",\"password\":\"monbail123\"}")" "429" "6e tentative verrouillée malgré le bon mot de passe"
flush_guards
chk "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"$TP\",\"password\":\"monbail123\"}")" "200" "connexion OK après purge du verrou"

echo "== rotation du refresh : jeton révoqué rejoué → session coupée =="
flush_guards
RT1=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"$TP\",\"password\":\"monbail123\"}" | j '.tokens.refreshToken')
RT2=$(curl -s -X POST "$API/auth/refresh" -H 'content-type: application/json' -d "{\"refreshToken\":\"$RT1\"}" | j '.refreshToken')
chk "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/auth/refresh" -H 'content-type: application/json' -d "{\"refreshToken\":\"$RT1\"}")" "401" "ancien refresh rejoué → 401"
chk "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/auth/refresh" -H 'content-type: application/json' -d "{\"refreshToken\":\"$RT2\"}")" "401" "refresh suivant invalidé (vol détecté)"

echo "== contrôle d'accès : rôle & IDOR =="
flush_guards
# $TP est un compte LOCATAIRE créé plus haut.
TOK=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"$TP\",\"password\":\"monbail123\"}" | j '.tokens.accessToken')
chk "$(curl -s -o /dev/null -w '%{http_code}' "$API/admin/listings/pending" -H "authorization: Bearer $TOK")" "403" "locataire → route admin refusée"
chk "$(curl -s -o /dev/null -w '%{http_code}' "$API/admin/listings/pending")" "401" "route admin sans jeton → 401"
chk "$(curl -s -o /dev/null -w '%{http_code}' "$API/auth/me" -H "authorization: Bearer $TOK")" "200" "route protégée avec jeton valide → 200"
chk "$(curl -s -o /dev/null -w '%{http_code}' "$API/auth/me" -H "authorization: Bearer faux.jeton.invalide")" "401" "jeton d'accès falsifié → 401"

echo "== filtre d'exception : pas de fuite interne, requestId présent =="
ERR=$(curl -s "$API/listings/pas-un-uuid")
has "$ERR" "requestId" "requestId dans la réponse d'erreur"
hasnot "$ERR" "PrismaClient" "pas de détail Prisma"
hasnot "$ERR" "node_modules" "pas de trace de pile"

echo "== throttle : en-têtes de quota =="
QH=$(curl -s -D - -o /dev/null "$API/listings")
has "$(printf '%s' "$QH" | tr 'A-Z' 'a-z')" "ratelimit" "en-tête de limitation présent"

flush_guards
echo
echo "==================  $pass OK / $fail FAIL  =================="
[ "$fail" -eq 0 ]
