#!/usr/bin/env bash
set -u
API=${API:-http://localhost:3001/api}
PNG_B64='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
printf '%s' "$PNG_B64" | base64 -d > /tmp/px.png
pass=0; fail=0
chk(){ if [ "$1" = "$2" ]; then echo "  OK  $3 ($1)"; pass=$((pass+1)); else echo "  FAIL $3 — attendu $2, obtenu $1"; fail=$((fail+1)); fi; }
ge(){ if [ "$1" -ge "$2" ] 2>/dev/null; then echo "  OK  $3 ($1 >= $2)"; pass=$((pass+1)); else echo "  FAIL $3 — $1 < $2"; fail=$((fail+1)); fi; }
j(){ node -pe 'JSON.parse(require("fs").readFileSync(0))'"$1" 2>/dev/null; }

login(){ curl -s -X POST "$API/auth/login" -H 'content-type: application/json' \
  -d "{\"phone\":\"$1\",\"password\":\"monbail123\"}" | node -pe 'JSON.parse(require("fs").readFileSync(0)).tokens.accessToken'; }

P=$(login '+2250101010101'); L=$(login '+2250202020202'); A=$(login '+2250700000000')
echo "tokens: P=${P:0:6}… L=${L:0:6}… A=${A:0:6}…"

echo "== assistant budget 120000 =="
R=$(curl -s "$API/recherche/assistant-budget?budget=120000")
ge "$(echo "$R" | j '.totalExactes')" 2 "au moins 2 correspondances exactes (<=120000)"
chk "$(echo "$R" | j '.fourchette.max')" "132000" "borne haute = +10 %"

echo "== assistant budget 80000 =="
R=$(curl -s "$API/recherche/assistant-budget?budget=80000")
ge "$(echo "$R" | j '.totalExactes')" 1 "2 pièces Yopougon (75000) dans le budget"
chk "$(echo "$R" | j '.exactes.some(x=>x.loyerMensuel>80000)')" "false" "aucune exacte au-dessus du budget"

echo "== assistant budget invalide (trop bas) => 400 =="
chk "$(curl -s -o /dev/null -w '%{http_code}' "$API/recherche/assistant-budget?budget=5000")" "400" "budget < 15000 refusé"

echo "== soutenabilite revenu 180000 =="
R=$(curl -s "$API/recherche/soutenabilite?revenuMensuel=180000")
chk "$(echo "$R" | j '.loyerSoutenableSeul')" "60000" "règle du tiers : 60000"
chk "$(echo "$R" | j '.budgetParTaille[1]')" "120000" "budget à deux : 120000"
chk "$(echo "$R" | j '.colocationSuggeree')" "true" "colocation suggérée (médiane > budget solo)"
chk "$(curl -s -o /dev/null -w '%{http_code}' "$API/recherche/soutenabilite?revenuMensuel=0")" "400" "revenu nul refusé"

echo "== recherches sauvegardées (locataire) =="
NEW=$(curl -s -X POST "$API/recherche/sauvegardees" -H "authorization: Bearer $L" -H 'content-type: application/json' \
  -d '{"label":"E2E Cocody 2 pièces","criteres":{"commune":"COCODY","type":"DEUX_PIECES"},"alertesActives":true}')
SID=$(echo "$NEW" | j '.id')
chk "$(echo "$NEW" | j '.alertesActives')" "true" "recherche créée avec alertes"
ge "$(curl -s "$API/recherche/sauvegardees" -H "authorization: Bearer $L" | j '.length')" 1 "au moins 1 recherche listée"
chk "$(curl -s -X PATCH "$API/recherche/sauvegardees/$SID" -H "authorization: Bearer $L" -H 'content-type: application/json' -d '{"alertesActives":false}' | j '.alertesActives')" "false" "bascule des alertes"
curl -s -X PATCH "$API/recherche/sauvegardees/$SID" -H "authorization: Bearer $L" -H 'content-type: application/json' -d '{"alertesActives":true}' >/dev/null
chk "$(curl -s -o /dev/null -w '%{http_code}' "$API/recherche/sauvegardees/$SID/resultats" -H "authorization: Bearer $L")" "200" "résultats frais accessibles"

echo "== autre utilisateur ne voit pas la recherche =="
chk "$(curl -s -o /dev/null -w '%{http_code}' -X DELETE "$API/recherche/sauvegardees/$SID" -H "authorization: Bearer $P")" "404" "suppression par un tiers refusée"

echo "== alerte : nouvelle annonce Cocody 2 pièces déclenche une notification =="
sign_put(){
  T=$(curl -s -X POST "$API/uploads/sign" -H "authorization: Bearer $1" -H 'content-type: application/json' \
    -d '{"purpose":"LISTING_PHOTO","filename":"p.png","contentType":"image/png","sizeBytes":68}')
  URL=$(echo "$T" | j '.uploadUrl'); KEY=$(echo "$T" | j '.storageKey')
  curl -s -o /dev/null -X PUT "$URL" -H 'Content-Type: image/png' --data-binary @/tmp/px.png
  echo "$KEY"
}
K1=$(sign_put "$P"); K2=$(sign_put "$P"); K3=$(sign_put "$P")
CREATE=$(curl -s -X POST "$API/listings" -H "authorization: Bearer $P" -H 'content-type: application/json' -d "{
  \"transactionType\":\"LOCATION\",
  \"titre\":\"Alerte E2E deux pieces Cocody\",\"description\":\"Annonce de test pour l'alerte de recherche sauvegardee du jalon M3.\",
  \"type\":\"DEUX_PIECES\",\"commune\":\"COCODY\",\"quartier\":\"Riviera Palmeraie\",\"adresseDeclaree\":\"Ilot 12 lot 5 rue test alerte\",
  \"geo\":{\"lat\":5.36,\"lng\":-3.98},\"surfaceM2\":48,\"nombrePieces\":2,\"meuble\":false,
  \"loyerMensuel\":110000,\"avanceDemandee\":220000,\"cautionDemandee\":220000,\"indivision\":false,
  \"zoneNonDesservie\":false,\"compteurCie\":\"E2EM3CIE001\",\"photos\":[\"$K1\",\"$K2\",\"$K3\"]}")
LID=$(echo "$CREATE" | j '.id')
chk "$(echo "$CREATE" | j '.status')" "EN_MODERATION" "annonce d'alerte créée"
ST=$(curl -s -X POST "$API/admin/listings/$LID/moderation" -H "authorization: Bearer $A" -H 'content-type: application/json' -d '{"decision":"PUBLIER"}' | j '.status')
chk "$ST" "PUBLIEE" "annonce d'alerte publiée"

BEFORE=$(curl -s "$API/notifications" -H "authorization: Bearer $L" | j '.nonLues')
RUN=$(curl -s -X POST "$API/recherche/alertes/executer" -H "authorization: Bearer $A")
echo "  balayage: $RUN"
ge "$(echo "$RUN" | j '.notifications')" 1 "au moins une notification d'alerte émise"
HASALERT=$(curl -s "$API/notifications" -H "authorization: Bearer $L" | node -e 'const d=JSON.parse(require("fs").readFileSync(0));process.stdout.write(String(d.items.some(n=>n.template==="RECHERCHE_ALERTE")))')
chk "$HASALERT" "true" "notification RECHERCHE_ALERTE présente"
ge "$(curl -s "$API/notifications" -H "authorization: Bearer $L" | j '.nonLues')" "$((BEFORE+1))" "compteur de non lues incrémenté"

echo "== idempotence de l'alerte (2e passage n'ajoute rien) =="
RUN2=$(curl -s -X POST "$API/recherche/alertes/executer" -H "authorization: Bearer $A")
chk "$(echo "$RUN2" | j '.nouveauxResultats')" "0" "aucun nouveau résultat au 2e passage"

echo "== notifications : tout marquer lu =="
ge "$(curl -s -X POST "$API/notifications/tout-lu" -H "authorization: Bearer $L" | j '.misAJour')" 1 "au moins une notification marquée lue"
chk "$(curl -s "$API/notifications" -H "authorization: Bearer $L" | j '.nonLues')" "0" "plus aucune non lue"

echo "== search_event alimenté =="
curl -s "$API/listings?commune=COCODY" >/dev/null
curl -s "$API/recherche/assistant-budget?budget=100000" >/dev/null
SE=$(docker compose exec -T postgres psql -U monbail -d monbail -tAc 'SELECT count(*) FROM analytics.search_event;' 2>/dev/null | tr -d '[:space:]')
ge "${SE:-0}" 2 "des événements de recherche sont enregistrés"

echo ""
echo "RÉSULTAT : $pass OK / $fail FAIL"
[ "$fail" -eq 0 ]
