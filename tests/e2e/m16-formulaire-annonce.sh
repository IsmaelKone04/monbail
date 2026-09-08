#!/usr/bin/env bash
# Jalon M16 (Lot D) — formulaire de dépôt adaptatif : E2E contre la stack docker compose.
# Le formulaire web est piloté par `plandeSaisieAnnonce` (domaine, testé en unitaire) ;
# ici on éprouve `POST /listings` de bout en bout pour chaque archétype de bien
# (aucune suite verte ne créait d'annonce via l'API jusqu'ici) + `PATCH` courte durée.
set -u
API=${API:-http://localhost:3001/api}
pass=0; fail=0
chk(){ if [ "$1" = "$2" ]; then echo "  OK  $3 ($1)"; pass=$((pass+1)); else echo "  FAIL $3 — attendu $2, obtenu $1"; fail=$((fail+1)); fi; }
has(){ case "$1" in *"$2"*) echo "  OK  $3"; pass=$((pass+1));; *) echo "  FAIL $3 — '$2' absent dans '$1'"; fail=$((fail+1));; esac; }
j(){ node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8"))'"$1" 2>/dev/null; }
psql(){ docker compose exec -T postgres psql -U monbail -d monbail -tAc "$1" 2>/dev/null | grep -Ev '^(INSERT|UPDATE|DELETE) ' | head -1 | tr -d '\r'; }
redis(){ docker compose exec -T redis redis-cli "$@" 2>/dev/null | tr -d '\r'; }
flush_throttle(){ redis EVAL "for _,k in ipairs(redis.call('keys','throttle:*')) do redis.call('del',k) end; return 1" 0 >/dev/null; }

# Un PNG 1×1 minimal pour les uploads signés.
printf '\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15\xc4\x89\x00\x00\x00\nIDATx\x9cc\x00\x01\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82' > /tmp/m16px.png

RND=$RANDOM
PP="+22507${RND}1$(printf '%03d' $((RND%1000)))"; PP=${PP:0:14}
PW=monbail123

echo "== préparation : bailleur KYC vérifié =="
PID=$(curl -s -X POST "$API/auth/register" -H 'content-type: application/json' \
  -d "{\"phone\":\"$PP\",\"password\":\"$PW\",\"fullName\":\"Bailleur M16\",\"role\":\"PROPRIETAIRE\",\"acceptCGU\":true}" | j '.user.id')
has "${PID:+ok}" "ok" "inscription bailleur"
psql "UPDATE \"User\" SET \"kycStatus\"='VERIFIE' WHERE id='$PID';" >/dev/null
flush_throttle
TOK=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"$PP\",\"password\":\"$PW\"}" | j '.tokens.accessToken')
has "${TOK:+ok}" "ok" "jeton d'accès"

sign_put(){ # -> imprime une storageKey LISTING_PHOTO utilisable
  local t; t=$(curl -s -X POST "$API/uploads/sign" -H "authorization: Bearer $TOK" -H 'content-type: application/json' \
    -d '{"purpose":"LISTING_PHOTO","filename":"p.png","contentType":"image/png","sizeBytes":95}')
  local url key
  url=$(printf '%s' "$t" | j '.uploadUrl'); key=$(printf '%s' "$t" | j '.storageKey')
  curl -s -o /dev/null -X PUT "$url" -H 'Content-Type: image/png' --data-binary @/tmp/m16px.png
  printf '%s' "$key"
}
photos_json(){ printf '["%s","%s","%s"]' "$(sign_put)" "$(sign_put)" "$(sign_put)"; }

creer(){ curl -s -X POST "$API/listings" -H "authorization: Bearer $TOK" -H 'content-type: application/json' -d "$1"; }
code_creer(){ curl -s -o /dev/null -w '%{http_code}' -X POST "$API/listings" -H "authorization: Bearer $TOK" -H 'content-type: application/json' -d "$1"; }

DESC='"description":"Bien de test pour le parcours du formulaire de depot adaptatif M16, description assez longue."'
ADR='"quartier":"Angre","adresseDeclaree":"Ilot 12 lot 8 rue des tests","geo":{"lat":5.36,"lng":-4.02}'

echo
echo "== archétype 1 : location d'un logement =="
R1=$(creer "{\"transactionType\":\"LOCATION\",\"titre\":\"Studio en location M16\",$DESC,\"type\":\"STUDIO\",\"commune\":\"COCODY\",$ADR,\"surfaceM2\":28,\"nombrePieces\":1,\"meuble\":true,\"loyerMensuel\":120000,\"avanceDemandee\":240000,\"cautionDemandee\":240000,\"indivision\":false,\"zoneNonDesservie\":false,\"compteurCie\":\"CIE-M16-$RND-A\",\"photos\":$(photos_json)}")
chk "$(printf '%s' "$R1" | j '.transactionType')" "LOCATION" "location logement acceptée"
chk "$(printf '%s' "$R1" | j '.status')" "EN_MODERATION" "annonce en modération"

echo
echo "== archétype 2 : meublé courte durée =="
R2=$(creer "{\"transactionType\":\"COURTE_DUREE\",\"titre\":\"Studio courte duree M16\",$DESC,\"type\":\"STUDIO\",\"commune\":\"MARCORY\",$ADR,\"surfaceM2\":30,\"nombrePieces\":1,\"meuble\":true,\"indivision\":false,\"zoneNonDesservie\":false,\"compteurCie\":\"CIE-M16-$RND-B\",\"courteDuree\":{\"tarifJournee\":25000,\"capaciteVoyageurs\":2,\"politiqueAnnulation\":\"MODEREE\"},\"photos\":$(photos_json)}")
CD_ID=$(printf '%s' "$R2" | j '.id')
chk "$(printf '%s' "$R2" | j '.transactionType')" "COURTE_DUREE" "courte durée acceptée"
chk "$(printf '%s' "$R2" | j '.courteDuree.tarifJournee')" "25000" "tarif à la nuitée enregistré"
chk "$(printf '%s' "$R2" | j '.courteDuree.politiqueAnnulation')" "MODEREE" "politique d'annulation enregistrée"
chk "$(printf '%s' "$R2" | j '.loyerMensuel')" "null" "pas de loyer mensuel sur une courte durée"

echo
echo "== archétype 3 : vente d'un logement =="
R3=$(creer "{\"transactionType\":\"VENTE\",\"titre\":\"Maison a vendre M16\",$DESC,\"type\":\"MAISON\",\"commune\":\"BINGERVILLE\",$ADR,\"surfaceM2\":140,\"nombrePieces\":5,\"indivision\":false,\"zoneNonDesservie\":false,\"prixVente\":45000000,\"referenceFonciere\":\"ACD-M16-$RND-C\",\"photos\":$(photos_json)}")
chk "$(printf '%s' "$R3" | j '.transactionType')" "VENTE" "vente logement acceptée"
chk "$(printf '%s' "$R3" | j '.prixVente')" "45000000" "prix de vente enregistré"

echo
echo "== archétype 4 : vente d'un terrain =="
R4=$(creer "{\"transactionType\":\"VENTE\",\"titre\":\"Terrain nu a vendre M16\",$DESC,\"type\":\"TERRAIN_NU\",\"commune\":\"SONGON\",$ADR,\"surfaceM2\":500,\"indivision\":false,\"zoneNonDesservie\":false,\"prixVente\":25000000,\"referenceFonciere\":\"LOT-M16-$RND-D\",\"photos\":$(photos_json)}")
chk "$(printf '%s' "$R4" | j '.transactionType')" "VENTE" "vente terrain acceptée (sans pièces)"
chk "$(printf '%s' "$R4" | j '.categorie')" "TERRAIN" "catégorie TERRAIN déduite du type"

echo
echo "== archétype 5 : bail commercial (avance libre, hors plafond 2019-576) =="
R5=$(creer "{\"transactionType\":\"LOCATION\",\"titre\":\"Magasin en location M16\",$DESC,\"type\":\"MAGASIN\",\"commune\":\"ADJAME\",$ADR,\"surfaceM2\":40,\"indivision\":false,\"zoneNonDesservie\":false,\"loyerMensuel\":200000,\"avanceDemandee\":1200000,\"cautionDemandee\":600000,\"referenceFonciere\":\"BAIL-M16-$RND-E\",\"photos\":$(photos_json)}")
chk "$(printf '%s' "$R5" | j '.transactionType')" "LOCATION" "bail commercial accepté avec avance de 6 mois"

echo
echo "== rejets attendus =="
chk "$(code_creer "{\"transactionType\":\"VENTE\",\"titre\":\"Terrain sans reference M16\",$DESC,\"type\":\"TERRAIN_NU\",\"commune\":\"SONGON\",$ADR,\"surfaceM2\":500,\"indivision\":false,\"zoneNonDesservie\":false,\"prixVente\":25000000,\"photos\":$(photos_json)}")" "400" "vente terrain sans référence foncière → 400"
chk "$(code_creer "{\"transactionType\":\"LOCATION\",\"titre\":\"Studio avance illegale M16\",$DESC,\"type\":\"STUDIO\",\"commune\":\"COCODY\",$ADR,\"surfaceM2\":28,\"nombrePieces\":1,\"meuble\":false,\"loyerMensuel\":120000,\"avanceDemandee\":600000,\"cautionDemandee\":120000,\"indivision\":false,\"zoneNonDesservie\":false,\"compteurCie\":\"CIE-M16-$RND-X\",\"photos\":$(photos_json)}")" "400" "avance > 2 mois sur un bail d'habitation → 400"
chk "$(code_creer "{\"transactionType\":\"COURTE_DUREE\",\"titre\":\"Terrain a la nuitee M16\",$DESC,\"type\":\"TERRAIN_NU\",\"commune\":\"SONGON\",$ADR,\"surfaceM2\":500,\"indivision\":false,\"zoneNonDesservie\":false,\"compteurCie\":\"CIE-M16-$RND-Y\",\"courteDuree\":{\"tarifJournee\":25000,\"capaciteVoyageurs\":2},\"photos\":$(photos_json)}")" "400" "courte durée sur un terrain → 400"
chk "$(code_creer "{\"transactionType\":\"COURTE_DUREE\",\"titre\":\"Courte duree avec loyer M16\",$DESC,\"type\":\"STUDIO\",\"commune\":\"COCODY\",$ADR,\"surfaceM2\":28,\"nombrePieces\":1,\"meuble\":true,\"loyerMensuel\":120000,\"indivision\":false,\"zoneNonDesservie\":false,\"compteurCie\":\"CIE-M16-$RND-Z\",\"courteDuree\":{\"tarifJournee\":25000,\"capaciteVoyageurs\":2},\"photos\":$(photos_json)}")" "400" "courte durée avec loyer mensuel → 400"

echo
echo "== modification des conditions courte durée (PATCH) =="
PATCH=$(curl -s -X PATCH "$API/listings/$CD_ID" -H "authorization: Bearer $TOK" -H 'content-type: application/json' \
  -d '{"courteDuree":{"tarifJournee":30000,"tarifDemiJournee":18000,"capaciteVoyageurs":3,"politiqueAnnulation":"STRICTE","sejourProlongeSeuilNuits":7,"sejourProlongeRemisePct":15}}')
chk "$(printf '%s' "$PATCH" | j '.courteDuree.tarifJournee')" "30000" "tarif à la nuitée modifié"
chk "$(printf '%s' "$PATCH" | j '.courteDuree.capaciteVoyageurs')" "3" "capacité modifiée"
chk "$(printf '%s' "$PATCH" | j '.courteDuree.politiqueAnnulation')" "STRICTE" "politique d'annulation modifiée"
chk "$(printf '%s' "$PATCH" | j '.courteDuree.sejourProlongeRemisePct')" "15" "remise séjour prolongé ajoutée"

# une annonce de location classique refuse le bloc courte durée
LOC_ID=$(printf '%s' "$R1" | j '.id')
chk "$(curl -s -o /dev/null -w '%{http_code}' -X PATCH "$API/listings/$LOC_ID" -H "authorization: Bearer $TOK" -H 'content-type: application/json' -d '{"courteDuree":{"tarifJournee":30000,"capaciteVoyageurs":2}}')" "400" "bloc courte durée refusé sur une location classique → 400"

echo
echo "==================  $pass OK / $fail FAIL  =================="
[ "$fail" -eq 0 ]
