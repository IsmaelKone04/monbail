#!/usr/bin/env bash
# Jalon M13 (Lot A) — réinitialisation de mot de passe : E2E contre la stack docker compose.
# Prérequis : SMS_PROVIDER=console et MAIL_PROVIDER=console (défaut dev) — les messages
# émis sont relus depuis Redis (clés `messaging:last:*`), jamais exposés par une route.
set -u
API=${API:-http://localhost:3001/api}
pass=0; fail=0
chk(){ if [ "$1" = "$2" ]; then echo "  OK  $3 ($1)"; pass=$((pass+1)); else echo "  FAIL $3 — attendu $2, obtenu $1"; fail=$((fail+1)); fi; }
has(){ case "$1" in *"$2"*) echo "  OK  $3"; pass=$((pass+1));; *) echo "  FAIL $3 — '$2' absent"; fail=$((fail+1));; esac; }
j(){ node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8"))'"$1" 2>/dev/null; }
redis(){ docker compose exec -T redis redis-cli "$@" 2>/dev/null | tr -d '\r'; }
flush_throttle(){
  redis EVAL "for _,k in ipairs(redis.call('keys','throttle:*')) do redis.call('del',k) end; for _,k in ipairs(redis.call('keys','login:fail:*')) do redis.call('del',k) end; return 1" 0 >/dev/null
}
code_post(){ curl -s -o /dev/null -w '%{http_code}' -X POST "$API$1" -H 'content-type: application/json' -d "$2"; }

RND=$RANDOM
# Numéros ivoiriens valides : +225 puis 10 chiffres (préfixe 05 + 8 chiffres).
mkphone(){ printf '+22505%08d' $(( (RND * 10 + $1) % 100000000 )); }
PH=$(mkphone 1)
EMAIL="reset-${RND}@example.ci"
PW=monbail123

echo "== préparation : compte avec téléphone + e-mail =="
REG=$(curl -s -X POST "$API/auth/register" -H 'content-type: application/json' \
  -d "{\"phone\":\"$PH\",\"email\":\"$EMAIL\",\"password\":\"$PW\",\"fullName\":\"Reset E2E\",\"role\":\"LOCATAIRE\",\"acceptCGU\":true}")
ACCOUNT_ID=$(printf '%s' "$REG" | j '.user.id')
has "${ACCOUNT_ID:+ok}" "ok" "inscription du compte de test"

echo "== canal SMS : demande → OTP → réinitialisation =="
flush_throttle
redis DEL "messaging:last:sms:$PH" >/dev/null
chk "$(code_post /auth/mot-de-passe/oublie "{\"identifiant\":\"$PH\",\"canal\":\"SMS\"}")" "202" "demande SMS acceptée (202)"
SMS_BODY=$(redis GET "messaging:last:sms:$PH")
has "$SMS_BODY" "code de réinitialisation" "SMS déposé dans Redis"
OTP=$(printf '%s' "$SMS_BODY" | grep -oE '[0-9]{6}' | head -1)
has "${OTP:+ok}" "ok" "OTP à 6 chiffres extrait ($OTP)"

flush_throttle
chk "$(code_post /auth/mot-de-passe/otp "{\"identifiant\":\"$PH\",\"code\":\"000000\"}")" "400" "OTP faux → 400"
flush_throttle
RESET_TOKEN=$(curl -s -X POST "$API/auth/mot-de-passe/otp" -H 'content-type: application/json' \
  -d "{\"identifiant\":\"$PH\",\"code\":\"$OTP\"}" | j '.resetToken')
has "${RESET_TOKEN:+ok}" "ok" "OTP correct → jeton de réinitialisation délivré"

flush_throttle
chk "$(code_post /auth/mot-de-passe/reinitialiser "{\"resetToken\":\"$RESET_TOKEN\",\"password\":\"court\"}")" "400" "mot de passe faible → 400"
flush_throttle
chk "$(code_post /auth/mot-de-passe/reinitialiser "{\"resetToken\":\"$RESET_TOKEN\",\"password\":\"nouveau-mdp-1\"}")" "204" "réinitialisation SMS → 204"
flush_throttle
chk "$(code_post /auth/mot-de-passe/reinitialiser "{\"resetToken\":\"$RESET_TOKEN\",\"password\":\"encore-un-1\"}")" "400" "jeton déjà consommé → 400"

echo "== l'ancien mot de passe ne marche plus, le nouveau oui =="
flush_throttle
chk "$(code_post /auth/login "{\"phone\":\"$PH\",\"password\":\"$PW\"}")" "401" "ancien mot de passe rejeté"
flush_throttle
NEW_LOGIN=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"$PH\",\"password\":\"nouveau-mdp-1\"}")
has "$(printf '%s' "$NEW_LOGIN" | j '.tokens.accessToken')" "." "nouveau mot de passe accepté"

echo "== toutes les sessions sont coupées après réinitialisation =="
flush_throttle
RT_OLD=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"$PH\",\"password\":\"nouveau-mdp-1\"}" | j '.tokens.refreshToken')
flush_throttle
redis DEL "messaging:last:sms:$PH" >/dev/null
code_post /auth/mot-de-passe/oublie "{\"identifiant\":\"$PH\",\"canal\":\"SMS\"}" >/dev/null
OTP2=$(redis GET "messaging:last:sms:$PH" | grep -oE '[0-9]{6}' | head -1)
flush_throttle
RTOK2=$(curl -s -X POST "$API/auth/mot-de-passe/otp" -H 'content-type: application/json' -d "{\"identifiant\":\"$PH\",\"code\":\"$OTP2\"}" | j '.resetToken')
flush_throttle
code_post /auth/mot-de-passe/reinitialiser "{\"resetToken\":\"$RTOK2\",\"password\":\"troisieme-mdp-1\"}" >/dev/null
flush_throttle
chk "$(code_post /auth/refresh "{\"refreshToken\":\"$RT_OLD\"}")" "401" "refresh token d'avant la réinitialisation → 401"

echo "== canal e-mail : lien direct =="
flush_throttle
redis DEL "messaging:last:mail:$EMAIL" >/dev/null
chk "$(code_post /auth/mot-de-passe/oublie "{\"identifiant\":\"$PH\",\"canal\":\"EMAIL\"}")" "202" "demande e-mail acceptée (202)"
MAIL_BODY=$(redis GET "messaging:last:mail:$EMAIL")
has "$MAIL_BODY" "mot-de-passe-oublie/reinitialiser" "e-mail déposé dans Redis avec le lien"
LINK_TOKEN=$(printf '%s' "$MAIL_BODY" | grep -oE 'token=[A-Za-z0-9_-]+' | head -1 | cut -d= -f2)
has "${LINK_TOKEN:+ok}" "ok" "jeton extrait du lien"
flush_throttle
chk "$(code_post /auth/mot-de-passe/reinitialiser "{\"resetToken\":\"$LINK_TOKEN\",\"password\":\"par-mail-mdp-1\"}")" "204" "réinitialisation via lien e-mail → 204"

echo "== anti-énumération : numéro inconnu =="
flush_throttle
INCONNU=$(mkphone 9)
chk "$(code_post /auth/mot-de-passe/oublie "{\"identifiant\":\"$INCONNU\",\"canal\":\"SMS\"}")" "202" "numéro inconnu → 202 (aucune fuite)"

echo "== plafond horaire de demandes par numéro =="
flush_throttle
PH3=$(mkphone 3)
curl -s -o /dev/null -X POST "$API/auth/register" -H 'content-type: application/json' \
  -d "{\"phone\":\"$PH3\",\"password\":\"$PW\",\"fullName\":\"Quota E2E\",\"role\":\"LOCATAIRE\",\"acceptCGU\":true}"
for i in 1 2 3 4 5; do
  flush_throttle
  code_post /auth/mot-de-passe/oublie "{\"identifiant\":\"$PH3\",\"canal\":\"SMS\"}" >/dev/null
done
flush_throttle
redis DEL "messaging:last:sms:$PH3" >/dev/null
chk "$(code_post /auth/mot-de-passe/oublie "{\"identifiant\":\"$PH3\",\"canal\":\"SMS\"}")" "202" "6e demande → 202 (silencieux)"
chk "$(redis EXISTS "messaging:last:sms:$PH3")" "0" "6e demande n'envoie plus de SMS"

flush_throttle
echo
echo "==================  $pass OK / $fail FAIL  =================="
[ "$fail" -eq 0 ]
