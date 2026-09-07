#!/usr/bin/env bash
# Jalon M10 — prix suggéré (baromètre v2) : E2E contre la stack docker compose.
set -u
API=${API:-http://localhost:3001/api}
pass=0; fail=0
chk(){ if [ "$1" = "$2" ]; then echo "  OK  $3 ($1)"; pass=$((pass+1)); else echo "  FAIL $3 — attendu $2, obtenu $1"; fail=$((fail+1)); fi; }
has(){ case "$1" in *"$2"*) echo "  OK  $3"; pass=$((pass+1));; *) echo "  FAIL $3 — '$2' absent dans '$1'"; fail=$((fail+1));; esac; }
ge(){ if [ "${1:-0}" -ge "$2" ] 2>/dev/null; then echo "  OK  $3 ($1 ≥ $2)"; pass=$((pass+1)); else echo "  FAIL $3 — ${1:-?} < $2"; fail=$((fail+1)); fi; }
lt(){ if [ "${1:-0}" -lt "$2" ] 2>/dev/null; then echo "  OK  $3 ($1 < $2)"; pass=$((pass+1)); else echo "  FAIL $3 — ${1:-?} ≥ $2"; fail=$((fail+1)); fi; }
j(){ node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8"))'"$1" 2>/dev/null; }
psql(){ docker compose exec -T postgres psql -U monbail -d monbail -tAc "$1" 2>/dev/null | grep -Ev '^(INSERT|UPDATE|DELETE) ' | head -1 | tr -d '\r'; }

PNG_B64='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
printf '%s' "$PNG_B64" | base64 -d > /tmp/m10px.png

RND=$RANDOM
BP="+22507${RND}1$(printf '%03d' $((RND%1000)))"; BP=${BP:0:14}
LP="+22507${RND}2$(printf '%03d' $((RND%1000)))"; LP=${LP:0:14}
PW=monbail123
CM=ANYAMA           # commune non couverte par le seed
QT="M10Quartier$RND"

echo "== préparation =="
ADMIN_TOK=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d '{"phone":"+2250700000000","password":"monbail123"}' | j '.tokens.accessToken')
has "${ADMIN_TOK:+ok}" ok "connexion admin"
reg(){ curl -s -X POST "$API/auth/register" -H 'content-type: application/json' -d "{\"phone\":\"$1\",\"password\":\"$PW\",\"fullName\":\"$2\",\"role\":\"$3\",\"acceptCGU\":true}"; }
BID=$(reg "$BP" "Bailleur M10" "PROPRIETAIRE" | j '.user.id')
LID=$(reg "$LP" "Locataire M10" "LOCATAIRE" | j '.user.id')
has "${BID:+ok}" ok "inscription bailleur + locataire"
psql "UPDATE \"User\" SET \"kycStatus\"='VERIFIE' WHERE id IN ('$BID','$LID');" >/dev/null
BT=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"$BP\",\"password\":\"$PW\"}" | j '.tokens.accessToken')
LT=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"$LP\",\"password\":\"$PW\"}" | j '.tokens.accessToken')

echo
echo "== points de marché synthétiques ($CM / HABITATION / STUDIO) =="
# 6 échantillons "commune" à 5000/m² + 5 échantillons "quartier" à 8000/m²
for i in 1 2 3 4 5 6; do
  psql "INSERT INTO \"MarketSample\" (id,\"transactionType\",commune,\"propertyType\",category,\"surfaceM2\",montant,\"prixM2\",source,\"sampledAt\") VALUES (gen_random_uuid(),'LOCATION','$CM','STUDIO','HABITATION',40,200000,5000,'BAIL_CONCLU',now());" >/dev/null
done
for i in 1 2 3 4 5; do
  psql "INSERT INTO \"MarketSample\" (id,\"transactionType\",commune,quartier,\"propertyType\",category,\"surfaceM2\",montant,\"prixM2\",source,\"sampledAt\") VALUES (gen_random_uuid(),'LOCATION','$CM','$QT','STUDIO','HABITATION',40,320000,8000,'BAIL_CONCLU',now());" >/dev/null
done
CNT=$(psql "SELECT count(*) FROM \"MarketSample\" WHERE commune='$CM' AND \"propertyType\"='STUDIO';")
chk "$CNT" "11" "11 échantillons insérés"
chk "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/barometre/recalculer" -H "authorization: Bearer $ADMIN_TOK")" "200" "recalcul de l'agrégat"
ge "$(psql "SELECT echantillon FROM \"BarometreAgregat\" WHERE commune='$CM' AND \"propertyType\"='STUDIO' AND \"transactionType\"='LOCATION';")" 11 "cellule d'agrégat créée"

echo
echo "== accès à l'endpoint =="
chk "$(curl -s -o /dev/null -w '%{http_code}' "$API/barometre/prix-suggere?transactionType=LOCATION&type=STUDIO&commune=$CM&surfaceM2=40" -H "authorization: Bearer $LT")" "403" "un locataire n'a pas accès au prix suggéré"
chk "$(curl -s -o /dev/null -w '%{http_code}' "$API/barometre/prix-suggere?transactionType=LOCATION&type=STUDIO&commune=$CM&surfaceM2=40" -H "authorization: Bearer $BT")" "200" "le bailleur y a accès"

echo
echo "== suggestion (commune, type) =="
S=$(curl -s "$API/barometre/prix-suggere?transactionType=LOCATION&type=STUDIO&commune=$CM&surfaceM2=40" -H "authorization: Bearer $BT")
chk "$(printf '%s' "$S" | j '.disponible')" "true" "suggestion disponible"
chk "$(printf '%s' "$S" | j '.suggestion.base')" "COMMUNE_TYPE" "base = COMMUNE_TYPE"
chk "$(printf '%s' "$S" | j '.suggestion.montantSuggere')" "200000" "montant = médiane 5000/m² × 40"
lt "$(printf '%s' "$S" | j '.suggestion.fourchetteBasse')" 200000 "fourchette basse sous le point médian"
ge "$(printf '%s' "$S" | j '.suggestion.fourchetteHaute')" 200000 "fourchette haute au-dessus du point médian"

echo
echo "== affinage au quartier exact =="
SQ=$(curl -s "$API/barometre/prix-suggere?transactionType=LOCATION&type=STUDIO&commune=$CM&surfaceM2=40&quartier=$QT" -H "authorization: Bearer $BT")
chk "$(printf '%s' "$SQ" | j '.suggestion.base')" "QUARTIER_TYPE" "base = QUARTIER_TYPE quand l'échantillon du quartier suffit"
chk "$(printf '%s' "$SQ" | j '.suggestion.montantSuggere')" "325000" "montant quartier = médiane 8000/m² × 40, arrondi commercial"

echo
echo "== repli sur la catégorie puis indisponible =="
SC=$(curl -s "$API/barometre/prix-suggere?transactionType=LOCATION&type=TROIS_PIECES&commune=$CM&surfaceM2=90" -H "authorization: Bearer $BT")
chk "$(printf '%s' "$SC" | j '.suggestion.base')" "COMMUNE_CATEGORIE" "type non couvert → repli sur la catégorie de la commune"
SN=$(curl -s "$API/barometre/prix-suggere?transactionType=LOCATION&type=ENTREPOT&commune=PLATEAU&surfaceM2=100" -H "authorization: Bearer $BT")
chk "$(printf '%s' "$SN" | j '.disponible')" "false" "aucune donnée pour la commune → indisponible"
has "$(printf '%s' "$SN" | j '.motif')" "assez" "motif explicite (pas une erreur)"

echo
echo "== capture du prix suggéré au dépôt d'annonce =="
sign_put(){ T=$(curl -s -X POST "$API/uploads/sign" -H "authorization: Bearer $1" -H 'content-type: application/json' -d '{"purpose":"LISTING_PHOTO","filename":"p.png","contentType":"image/png","sizeBytes":68}')
  URL=$(printf '%s' "$T" | j '.uploadUrl'); KEY=$(printf '%s' "$T" | j '.storageKey')
  curl -s -o /dev/null -X PUT "$URL" -H 'Content-Type: image/png' --data-binary @/tmp/m10px.png; echo "$KEY"; }
K1=$(sign_put "$BT"); K2=$(sign_put "$BT"); K3=$(sign_put "$BT")
NEW=$(curl -s -X POST "$API/listings" -H "authorization: Bearer $BT" -H 'content-type: application/json' -d "{
  \"transactionType\":\"LOCATION\",\"titre\":\"Studio M10 test de suggestion\",
  \"description\":\"Description suffisamment longue pour passer la validation du schéma.\",
  \"type\":\"STUDIO\",\"commune\":\"$CM\",\"quartier\":\"Zone centrale\",\"adresseDeclaree\":\"lot 12 rue des tests\",
  \"geo\":{\"lat\":5.49,\"lng\":-4.05},\"surfaceM2\":40,\"nombrePieces\":1,\"meuble\":false,
  \"loyerMensuel\":300000,\"avanceDemandee\":0,\"cautionDemandee\":0,\"indivision\":false,
  \"zoneNonDesservie\":true,\"photos\":[\"$K1\",\"$K2\",\"$K3\"]}")
LST=$(printf '%s' "$NEW" | j '.id')
has "${LST:+ok}" ok "annonce créée"
MINE=$(curl -s "$API/listings/mine/$LST" -H "authorization: Bearer $BT")
chk "$(printf '%s' "$MINE" | j '.prixSuggere')" "200000" "prix suggéré figé à la création"
chk "$(printf '%s' "$MINE" | j '.prixSuggereEcart')" "50" "écart : loyer demandé 300000 = +50 % vs estimation"

echo
echo "== nettoyage =="
docker compose exec -T postgres psql -U monbail -d monbail >/dev/null 2>&1 <<SQL
DELETE FROM "ListingPhoto" WHERE "listingId" = '$LST';
DELETE FROM "ListingLifecycleEvent" WHERE "listingId" = '$LST';
DELETE FROM "AuditLog" WHERE "actorId" IN ('$BID','$LID');
DELETE FROM "Listing" WHERE id = '$LST';
DELETE FROM "MarketSample" WHERE commune = '$CM' AND "propertyType" = 'STUDIO';
DELETE FROM "BarometreAgregat" WHERE commune = '$CM';
DELETE FROM "Notification" WHERE "userId" IN ('$BID','$LID');
DELETE FROM "RefreshToken" WHERE "userId" IN ('$BID','$LID');
DELETE FROM "ScoreEvent" WHERE "userId" IN ('$BID','$LID');
DELETE FROM "User" WHERE id IN ('$BID','$LID');
SQL
curl -s -o /dev/null -X POST "$API/barometre/recalculer" -H "authorization: Bearer $ADMIN_TOK"
echo "  nettoyage effectué + agrégat régénéré"

echo
echo "==================  $pass OK / $fail FAIL  =================="
[ "$fail" -eq 0 ]
