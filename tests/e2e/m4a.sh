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

P=$(login '+2250101010101'); A=$(login '+2250700000000')
echo "tokens: P=${P:0:6}… A=${A:0:6}…"

sign_put(){
  T=$(curl -s -X POST "$API/uploads/sign" -H "authorization: Bearer $1" -H 'content-type: application/json' \
    -d '{"purpose":"LISTING_PHOTO","filename":"p.png","contentType":"image/png","sizeBytes":68}')
  URL=$(echo "$T" | j '.uploadUrl'); KEY=$(echo "$T" | j '.storageKey')
  curl -s -o /dev/null -X PUT "$URL" -H 'Content-Type: image/png' --data-binary @/tmp/px.png
  echo "$KEY"
}
photos(){ K1=$(sign_put "$P"); K2=$(sign_put "$P"); K3=$(sign_put "$P"); echo "[\"$K1\",\"$K2\",\"$K3\"]"; }

echo "== seed : annonces de vente / terrain / commerce visibles =="
ge "$(curl -s "$API/listings?transactionType=VENTE" | j '.total')" 2 "au moins 2 annonces à vendre"
ge "$(curl -s "$API/listings?categorie=TERRAIN" | j '.total')" 1 "au moins 1 terrain"
ge "$(curl -s "$API/listings?categorie=COMMERCE" | j '.total')" 1 "au moins 1 local commercial"
chk "$(curl -s "$API/listings?transactionType=VENTE" | j '.items.every(i=>i.loyerMensuel===null&&i.prixVente!==null)')" "true" "annonces vente : loyer null, prix renseigné"
chk "$(curl -s "$API/listings?transactionType=LOCATION" | j '.items.every(i=>i.prixVente===null)')" "true" "annonces location : prix de vente null"

echo "== filtre prixMax sur la vente =="
chk "$(curl -s "$API/listings?transactionType=VENTE&prixMax=30000000" | j '.items.every(i=>i.prixVente<=30000000)')" "true" "prixMax respecté"
ge "$(curl -s "$API/listings?transactionType=VENTE&prixMax=30000000" | j '.total')" 1 "le terrain à 25 M passe le filtre"
chk "$(curl -s "$API/listings?transactionType=VENTE&prixMax=1000000" | j '.total')" "0" "aucune vente sous 1 M"

echo "== création d'une vente de terrain =="
CREATE=$(curl -s -X POST "$API/listings" -H "authorization: Bearer $P" -H 'content-type: application/json' -d "{
  \"transactionType\":\"VENTE\",\"titre\":\"Terrain E2E 600 m2 a Songon\",
  \"description\":\"Parcelle de test pour le jalon M4, lotissement approuve, lettre attribution.\",
  \"type\":\"TERRAIN_NU\",\"commune\":\"SONGON\",\"quartier\":\"Dagbe\",
  \"adresseDeclaree\":\"Lotissement Dagbe extension ilot 4 lot 9\",
  \"geo\":{\"lat\":5.28,\"lng\":-4.25},\"surfaceM2\":600,\"prixVente\":18000000,
  \"referenceFonciere\":\"E2EM4LOT9DAGBE\",\"indivision\":false,\"zoneNonDesservie\":true,
  \"photos\":$(photos)}")
LID=$(echo "$CREATE" | j '.id')
chk "$(echo "$CREATE" | j '.transactionType')" "VENTE" "transaction = VENTE"
chk "$(echo "$CREATE" | j '.categorie')" "TERRAIN" "categorie = TERRAIN"
chk "$(echo "$CREATE" | j '.prixVente')" "18000000" "prix enregistre"
chk "$(echo "$CREATE" | j '.loyerMensuel')" "null" "pas de loyer"

echo "== refus : vente sans reference fonciere =="
R=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/listings" -H "authorization: Bearer $P" -H 'content-type: application/json' -d "{
  \"transactionType\":\"VENTE\",\"titre\":\"Vente E2E sans ref fonciere ok\",
  \"description\":\"Description suffisante pour passer la validation de longueur minimale.\",
  \"type\":\"MAISON\",\"commune\":\"COCODY\",\"quartier\":\"Angre\",\"adresseDeclaree\":\"Rue test 12\",
  \"geo\":{\"lat\":5.4,\"lng\":-3.98},\"surfaceM2\":150,\"nombrePieces\":5,\"prixVente\":50000000,
  \"indivision\":false,\"zoneNonDesservie\":true,\"photos\":$(photos)}")
chk "$R" "400" "vente sans reference fonciere refusee"

echo "== refus : meuble sur une vente =="
R=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/listings" -H "authorization: Bearer $P" -H 'content-type: application/json' -d "{
  \"transactionType\":\"VENTE\",\"titre\":\"Vente E2E maison meublee test\",
  \"description\":\"Description suffisante pour passer la validation de longueur minimale ici.\",
  \"type\":\"MAISON\",\"commune\":\"COCODY\",\"quartier\":\"Angre\",\"adresseDeclaree\":\"Rue test 12\",
  \"geo\":{\"lat\":5.4,\"lng\":-3.98},\"surfaceM2\":150,\"nombrePieces\":5,\"prixVente\":50000000,
  \"meuble\":true,\"referenceFonciere\":\"E2EM4MEUBLE\",\"indivision\":false,\"photos\":$(photos)}")
chk "$R" "400" "meuble refuse sur une vente"

echo "== bail commercial : avance > 2 mois acceptee =="
CREATE=$(curl -s -X POST "$API/listings" -H "authorization: Bearer $P" -H 'content-type: application/json' -d "{
  \"transactionType\":\"LOCATION\",\"titre\":\"Magasin E2E Treichville bail commercial\",
  \"description\":\"Local commercial de test, rideau metallique, arriere-boutique, sur rue passante.\",
  \"type\":\"MAGASIN\",\"commune\":\"TREICHVILLE\",\"quartier\":\"Zone 3\",
  \"adresseDeclaree\":\"Rue 12 immeuble 8 rez-de-chaussee\",
  \"geo\":{\"lat\":5.29,\"lng\":-4.0},\"surfaceM2\":40,
  \"loyerMensuel\":250000,\"avanceDemandee\":1500000,\"cautionDemandee\":750000,
  \"referenceFonciere\":\"E2EM4BAILTREICH\",\"indivision\":false,\"photos\":$(photos)}")
chk "$(echo "$CREATE" | j '.transactionType')" "LOCATION" "magasin en location cree"
chk "$(echo "$CREATE" | j '.categorie')" "COMMERCE" "categorie = COMMERCE"
CID=$(echo "$CREATE" | j '.id')

echo "== refus : avance > 2 mois sur un logement (loi 2019-576) =="
R=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/listings" -H "authorization: Bearer $P" -H 'content-type: application/json' -d "{
  \"transactionType\":\"LOCATION\",\"titre\":\"Studio E2E avance illegale test\",
  \"description\":\"Description suffisante pour passer la validation de longueur minimale du texte.\",
  \"type\":\"STUDIO\",\"commune\":\"COCODY\",\"quartier\":\"Angre\",\"adresseDeclaree\":\"Rue test 99\",
  \"geo\":{\"lat\":5.4,\"lng\":-3.98},\"surfaceM2\":20,\"nombrePieces\":1,
  \"loyerMensuel\":100000,\"avanceDemandee\":400000,\"cautionDemandee\":100000,
  \"compteurCie\":\"E2EM4CIEILLEGAL\",\"indivision\":false,\"photos\":$(photos)}")
chk "$R" "400" "avance de 4 mois refusee sur un logement"

echo "== moderation : publication d'une vente alimente market_sample =="
SE0=$(docker compose exec -T postgres psql -U monbail -d monbail -tAc "SELECT count(*) FROM \"public\".\"MarketSample\" WHERE \"transactionType\"='VENTE';" | tr -d '[:space:]')
ST=$(curl -s -X POST "$API/admin/listings/$LID/moderation" -H "authorization: Bearer $A" -H 'content-type: application/json' -d '{"decision":"PUBLIER"}' | j '.status')
chk "$ST" "PUBLIEE" "terrain E2E publie"
SE1=$(docker compose exec -T postgres psql -U monbail -d monbail -tAc "SELECT count(*) FROM \"public\".\"MarketSample\" WHERE \"transactionType\"='VENTE';" | tr -d '[:space:]')
ge "$SE1" "$((SE0+1))" "un echantillon de vente ajoute"
chk "$(docker compose exec -T postgres psql -U monbail -d monbail -tAc "SELECT \"montant\" FROM \"public\".\"MarketSample\" WHERE \"listingId\"='$LID';" | tr -d '[:space:]')" "18000000" "montant de l'echantillon = prix de vente"

echo "== recherche sauvegardee de vente (seed) alimente une alerte =="
curl -s -X POST "$API/admin/listings/$CID/moderation" -H "authorization: Bearer $A" -H 'content-type: application/json' -d '{"decision":"PUBLIER"}' >/dev/null
RUN=$(curl -s -X POST "$API/recherche/alertes/executer" -H "authorization: Bearer $A")
echo "  balayage: $RUN"
ge "$(echo "$RUN" | j '.recherches')" 1 "des recherches sauvegardees existent"

echo "== analytics : transactionType capte =="
ge "$(docker compose exec -T postgres psql -U monbail -d monbail -tAc "SELECT count(*) FROM analytics.search_event WHERE \"transactionType\"='VENTE';" | tr -d '[:space:]')" 1 "search_event VENTE enregistre"

echo "== baromètre : consultation location =="
B=$(curl -s "$API/barometre?transactionType=LOCATION")
ge "$(echo "$B" | j '.communes.length')" 3 "au moins 3 communes dans le barometre location"
ge "$(echo "$B" | j '.lignes.length')" 4 "au moins 4 cellules detaillees"
chk "$(echo "$B" | j '.transactionType')" "LOCATION" "transaction = LOCATION"
chk "$(echo "$B" | j '.lignes.every(l=>l.echantillon>=l.echantillon&&l.prixM2Median>0&&l.montantMin<=l.montantMedian&&l.montantMedian<=l.montantMax)')" "true" "coherence min<=median<=max"
ge "$(echo "$B" | j '.seuilEchantillon')" 1 "seuil expose"

echo "== baromètre : consultation vente + filtre commune =="
BV=$(curl -s "$API/barometre?transactionType=VENTE")
ge "$(echo "$BV" | j '.lignes.length')" 2 "au moins 2 cellules vente"
chk "$(curl -s "$API/barometre?transactionType=VENTE&commune=BINGERVILLE" | node -e 'const d=JSON.parse(require("fs").readFileSync(0));process.stdout.write(String(d.lignes.length>0 && d.lignes.every(l=>l.commune==="BINGERVILLE")))')" "true" "filtre commune respecte"
chk "$(curl -s "$API/barometre?transactionType=LOCATION&categorie=COMMERCE" | node -e 'const d=JSON.parse(require("fs").readFileSync(0));process.stdout.write(String(d.lignes.length>0 && d.lignes.every(l=>l.categorie==="COMMERCE")))')" "true" "filtre categorie respecte"

echo "== baromètre : recalcul admin =="
RC=$(curl -s -X POST "$API/barometre/recalculer" -H "authorization: Bearer $A")
ge "$(echo "$RC" | j '.cellules')" 4 "recalcul renvoie le nombre de cellules"
chk "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/barometre/recalculer")" "401" "recalcul refuse sans token admin"

echo "== market_sample : la publication d'une location alimente le barometre =="
ge "$(docker compose exec -T postgres psql -U monbail -d monbail -tAc "SELECT count(*) FROM \"public\".\"MarketSample\";" | tr -d '[:space:]')" 90 "echantillons de marche presents"

echo ""
echo "RÉSULTAT : $pass OK / $fail FAIL"
[ "$fail" -eq 0 ]
