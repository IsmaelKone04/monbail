#!/usr/bin/env bash
set -u
API=${API:-http://localhost:3001/api}
PNG_B64='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
printf '%s' "$PNG_B64" | base64 -d > /tmp/px.png
pass=0; fail=0
chk(){ if [ "$1" = "$2" ]; then echo "  OK  $3 ($1)"; pass=$((pass+1)); else echo "  FAIL $3 — attendu $2, obtenu $1"; fail=$((fail+1)); fi; }

login(){ curl -s -X POST "$API/auth/login" -H 'content-type: application/json' \
  -d "{\"phone\":\"$1\",\"password\":\"monbail123\"}" | node -pe 'JSON.parse(require("fs").readFileSync(0)).tokens.accessToken'; }

P=$(login '+2250101010101'); L=$(login '+2250202020202'); A=$(login '+2250700000000')
echo "tokens: P=${P:0:8}… L=${L:0:8}… A=${A:0:8}…"

echo "== recherche publique =="
TOTAL=$(curl -s "$API/listings" | node -pe 'JSON.parse(require("fs").readFileSync(0)).total')
chk "$TOTAL" "8" "8 annonces publiées au seed"

FIRST=$(curl -s "$API/listings" | node -pe 'JSON.parse(require("fs").readFileSync(0)).items[0].id')
chk "$(curl -s -o /dev/null -w '%{http_code}' "$API/listings/$FIRST")" "200" "détail public"

echo "== zone non desservie visible + rattachements masqués =="
curl -s "$API/listings?commune=PORT_BOUET" | node -pe 'const d=JSON.parse(require("fs").readFileSync(0));d.items.some(i=>i.zoneNonDesservie)' | grep -q true && echo "  OK  annonce zone non desservie listée" && pass=$((pass+1)) || { echo "  FAIL zone non desservie absente"; fail=$((fail+1)); }

sign_put(){ # $1 token -> echoes storageKey
  T=$(curl -s -X POST "$API/uploads/sign" -H "authorization: Bearer $1" -H 'content-type: application/json' \
    -d '{"purpose":"LISTING_PHOTO","filename":"p.png","contentType":"image/png","sizeBytes":68}')
  URL=$(echo "$T" | node -pe 'JSON.parse(require("fs").readFileSync(0)).uploadUrl')
  KEY=$(echo "$T" | node -pe 'JSON.parse(require("fs").readFileSync(0)).storageKey')
  curl -s -o /dev/null -X PUT "$URL" -H 'Content-Type: image/png' --data-binary @/tmp/px.png
  echo "$KEY"
}

echo "== upload 3 photos =="
K1=$(sign_put "$P"); K2=$(sign_put "$P"); K3=$(sign_put "$P")
echo "  keys: $K1 | $K2 | $K3"

mkpayload(){ cat <<EOF
{"titre":"$1","description":"Bien de test pour la vérification end-to-end du jalon M2.",
"transactionType":"LOCATION","type":"DEUX_PIECES","commune":"COCODY","quartier":"Riviera","adresseDeclaree":"Îlot 9 lot 4 rue test",
"geo":{"lat":$2,"lng":$3},"surfaceM2":45,"nombrePieces":2,"meuble":false,
"loyerMensuel":100000,"avanceDemandee":$4,"cautionDemandee":200000,"indivision":false,
"zoneNonDesservie":$5,$6"photos":["$K1","$K2","$K3"]}
EOF
}

echo "== création annonce (avance illégale => 400) =="
C=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/listings" -H "authorization: Bearer $P" -H 'content-type: application/json' \
  -d "$(mkpayload 'Test illegal' 5.35 -3.99 300000 false '"compteurCie":"E2ECIE001",')")
chk "$C" "400" "avance > 2 mois refusée"

echo "== création annonce valide (compteur CIE) =="
RESP=$(curl -s -X POST "$API/listings" -H "authorization: Bearer $P" -H 'content-type: application/json' \
  -d "$(mkpayload 'Deux pieces Riviera test E2E' 5.35 -3.99 200000 false '"compteurCie":"E2ECIE001",')")
NEW=$(echo "$RESP" | node -pe 'JSON.parse(require("fs").readFileSync(0)).id' 2>/dev/null)
ST=$(echo "$RESP" | node -pe 'JSON.parse(require("fs").readFileSync(0)).status' 2>/dev/null)
chk "$ST" "EN_MODERATION" "annonce créée en modération"

echo "== doublon de compteur => 409 =="
K4=$(sign_put "$P"); K5=$(sign_put "$P"); K6=$(sign_put "$P")
C=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/listings" -H "authorization: Bearer $P" -H 'content-type: application/json' \
  -d "{\"transactionType\":\"LOCATION\",\"titre\":\"Doublon compteur test\",\"description\":\"Description suffisamment longue pour passer la validation.\",\"type\":\"DEUX_PIECES\",\"commune\":\"COCODY\",\"quartier\":\"Riviera\",\"adresseDeclaree\":\"autre adresse test\",\"geo\":{\"lat\":5.40,\"lng\":-3.95},\"surfaceM2\":45,\"nombrePieces\":2,\"meuble\":false,\"loyerMensuel\":100000,\"avanceDemandee\":200000,\"cautionDemandee\":200000,\"indivision\":false,\"zoneNonDesservie\":false,\"compteurCie\":\"E2ECIE001\",\"photos\":[\"$K4\",\"$K5\",\"$K6\"]}")
chk "$C" "409" "compteur déjà utilisé refusé"

echo "== zone non desservie : doublon géo proche du seed Port-Bouët => 409 =="
K7=$(sign_put "$P"); K8=$(sign_put "$P"); K9=$(sign_put "$P")
C=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/listings" -H "authorization: Bearer $P" -H 'content-type: application/json' \
  -d "{\"transactionType\":\"LOCATION\",\"titre\":\"Villa proche du seed Port-Bouet\",\"description\":\"Description suffisamment longue pour la validation du schema.\",\"type\":\"VILLA_BASSE\",\"commune\":\"PORT_BOUET\",\"quartier\":\"Gonzagueville\",\"adresseDeclaree\":\"tout proche lot voisin\",\"geo\":{\"lat\":5.256,\"lng\":-3.9},\"surfaceM2\":80,\"nombrePieces\":4,\"meuble\":false,\"loyerMensuel\":90000,\"avanceDemandee\":180000,\"cautionDemandee\":90000,\"indivision\":false,\"zoneNonDesservie\":true,\"photos\":[\"$K7\",\"$K8\",\"$K9\"]}")
chk "$C" "409" "doublon géographique zone non desservie refusé"

echo "== zone non desservie : loin => 201 =="
K10=$(sign_put "$P"); K11=$(sign_put "$P"); K12=$(sign_put "$P")
C=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/listings" -H "authorization: Bearer $P" -H 'content-type: application/json' \
  -d "{\"transactionType\":\"LOCATION\",\"titre\":\"Villa zone non desservie eloignee\",\"description\":\"Description suffisamment longue pour la validation du schema zod.\",\"type\":\"VILLA_BASSE\",\"commune\":\"SONGON\",\"quartier\":\"Songon Kassemblé\",\"adresseDeclaree\":\"nouveau lotissement lot 300\",\"geo\":{\"lat\":5.31,\"lng\":-4.25},\"surfaceM2\":80,\"nombrePieces\":4,\"meuble\":false,\"loyerMensuel\":90000,\"avanceDemandee\":180000,\"cautionDemandee\":90000,\"indivision\":false,\"zoneNonDesservie\":true,\"photos\":[\"$K10\",\"$K11\",\"$K12\"]}")
chk "$C" "201" "annonce zone non desservie éloignée acceptée"

echo "== worker filigrane (attente 6s) =="
sleep 6
PROC=$(curl -s "$API/admin/listings/$NEW" -H "authorization: Bearer $A" | node -pe 'const d=JSON.parse(require("fs").readFileSync(0));d.photos.filter(p=>p.pretPourAffichage).length')
chk "$PROC" "3" "3 photos filigranées par le worker"

echo "== modération : publication =="
ST=$(curl -s -X POST "$API/admin/listings/$NEW/moderation" -H "authorization: Bearer $A" -H 'content-type: application/json' \
  -d '{"decision":"PUBLIER"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).status')
chk "$ST" "PUBLIEE" "annonce publiée par l'admin"
chk "$(curl -s -o /dev/null -w '%{http_code}' "$API/listings/$NEW")" "200" "annonce visible publiquement après publication"

echo "== signalement par le locataire =="
chk "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/listings/$NEW/signalements" -H "authorization: Bearer $L" -H 'content-type: application/json' -d '{"motif":"PRIX_ABUSIF","details":"Test de signalement communautaire end-to-end."}')" "201" "signalement enregistré"

echo "== retrait par le propriétaire =="
ST=$(curl -s -X POST "$API/listings/$NEW/retirer" -H "authorization: Bearer $P" | node -pe 'JSON.parse(require("fs").readFileSync(0)).status')
chk "$ST" "LIBEREE" "annonce retirée"
chk "$(curl -s -o /dev/null -w '%{http_code}' "$API/listings/$NEW")" "404" "annonce retirée plus visible"

echo ""
echo "RÉSULTAT : $pass OK / $fail FAIL"
[ "$fail" -eq 0 ]
