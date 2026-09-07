#!/usr/bin/env bash
# Jalon M9 — monétisation : E2E contre la stack docker compose.
set -u
API=${API:-http://localhost:3001/api}
pass=0; fail=0
chk(){ if [ "$1" = "$2" ]; then echo "  OK  $3 ($1)"; pass=$((pass+1)); else echo "  FAIL $3 — attendu $2, obtenu $1"; fail=$((fail+1)); fi; }
has(){ case "$1" in *"$2"*) echo "  OK  $3"; pass=$((pass+1));; *) echo "  FAIL $3 — '$2' absent"; fail=$((fail+1));; esac; }
ge(){ if [ "${1:-0}" -ge "$2" ] 2>/dev/null; then echo "  OK  $3 ($1 ≥ $2)"; pass=$((pass+1)); else echo "  FAIL $3 — ${1:-?} < $2"; fail=$((fail+1)); fi; }
j(){ node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8"))'"$1" 2>/dev/null; }
psql(){ docker compose exec -T postgres psql -U monbail -d monbail -tAc "$1" 2>/dev/null | grep -Ev '^(INSERT|UPDATE|DELETE) ' | head -1 | tr -d '\r'; }
wait_val(){ local i=0 v; while [ $i -lt "${5:-20}" ]; do v=$(curl -s "$1" -H "authorization: Bearer $2" | j "$3"); [ "$v" = "$4" ] && { echo "$v"; return 0; }; sleep 1; i=$((i+1)); done; echo "$v"; return 1; }

docker compose exec -T redis redis-cli FLUSHDB >/dev/null 2>&1
RND=$RANDOM
BP="+22509${RND}1$(printf '%03d' $((RND%1000)))"; BP=${BP:0:14}
LP="+22509${RND}2$(printf '%03d' $((RND%1000)))"; LP=${LP:0:14}
PW=monbail123

echo "== préparation =="
ADMIN_TOK=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d '{"phone":"+2250700000000","password":"monbail123"}' | j '.tokens.accessToken')
has "${ADMIN_TOK:+ok}" ok "connexion admin"
reg(){ curl -s -X POST "$API/auth/register" -H 'content-type: application/json' -d "{\"phone\":\"$1\",\"password\":\"$PW\",\"fullName\":\"$2\",\"role\":\"$3\",\"acceptCGU\":true}"; }
BID=$(reg "$BP" "Bailleur M9" "PROPRIETAIRE" | j '.user.id')
LID=$(reg "$LP" "Locataire M9" "LOCATAIRE" | j '.user.id')
has "${BID:+ok}" ok "inscription bailleur"
psql "UPDATE \"User\" SET \"kycStatus\"='VERIFIE' WHERE id IN ('$BID','$LID');" >/dev/null
psql "INSERT INTO \"MobileMoneyAccount\" (id,\"userId\",operator,phone,\"accountName\",\"verifiedAt\",\"createdAt\") VALUES (gen_random_uuid(),'$BID','ORANGE','$BP','Bailleur M9',now(),now());" >/dev/null
LLOC=$(psql "INSERT INTO \"Listing\" (id,\"ownerId\",titre,description,\"transactionType\",\"propertyType\",category,commune,quartier,\"adresseDeclaree\",\"surfaceM2\",\"nombrePieces\",\"loyerMensuel\",\"avanceDemandee\",\"cautionDemandee\",\"compteurCie\",status,\"verificationLevel\",\"publishedAt\",\"createdAt\",\"updatedAt\") VALUES (gen_random_uuid(),'$BID','Studio M9 boost','desc','LOCATION','STUDIO','HABITATION','KOUMASSI','Remblais','x',30,1,100000,200000,200000,'CIE-M9L-$RND','PUBLIEE','NON_VERIFIE',now(),now(),now()) RETURNING id;")
LVEN=$(psql "INSERT INTO \"Listing\" (id,\"ownerId\",titre,description,\"transactionType\",\"propertyType\",category,commune,quartier,\"adresseDeclaree\",\"surfaceM2\",\"prixVente\",\"referenceFonciere\",status,\"verificationLevel\",\"publishedAt\",\"createdAt\",\"updatedAt\") VALUES (gen_random_uuid(),'$BID','Villa M9 pack','desc','VENTE','VILLA_BASSE','HABITATION','KOUMASSI','Remblais','y',200,60000000,'TF-M9-$RND','PUBLIEE','NON_VERIFIE',now(),now(),now()) RETURNING id;")
has "${LLOC:+ok}" ok "annonces publiées (location + vente)"
BT=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"$BP\",\"password\":\"$PW\"}" | j '.tokens.accessToken')
LT=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"$LP\",\"password\":\"$PW\"}" | j '.tokens.accessToken')

echo
echo "== page tarifs (public) =="
TAR=$(curl -s "$API/tarifs")
has "$(printf '%s' "$TAR" | node -pe 'Object.keys(JSON.parse(require("fs").readFileSync(0))).join(",")')" "salePackPrice" "barème public exposé"
chk "$(printf '%s' "$TAR" | j '.boost.REMONTEE_7J.dureeJours')" "7" "durée du boost 7 jours"

echo
echo "== admin ajuste le barème =="
curl -s -X PATCH "$API/admin/tarifs" -H "authorization: Bearer $ADMIN_TOK" -H 'content-type: application/json' -d '{"boostRemontee7jPrice":2500}' >/dev/null
chk "$(curl -s "$API/tarifs" | j '.boost.REMONTEE_7J.montant')" "2500" "le nouveau prix est pris en compte"
# on remet à 2000 pour la suite
curl -s -X PATCH "$API/admin/tarifs" -H "authorization: Bearer $ADMIN_TOK" -H 'content-type: application/json' -d '{"boostRemontee7jPrice":2000}' >/dev/null

echo
echo "== correction C1 : l'admin ne peut pas acheter de boost =="
chk "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/listings/$LLOC/boost" -H "authorization: Bearer $ADMIN_TOK" -H 'content-type: application/json' -d '{"offer":"REMONTEE_7J","operator":"ORANGE","payerPhone":"+2250788888888"}')" "403" "boost refusé à l'admin"

echo
echo "== achat d'un boost =="
BUY=$(curl -s -X POST "$API/listings/$LLOC/boost" -H "authorization: Bearer $BT" -H 'content-type: application/json' -d '{"offer":"REMONTEE_7J","operator":"ORANGE","payerPhone":"+2250788888888"}')
chk "$(printf '%s' "$BUY" | j '.montant')" "2000" "montant du boost = 2000"
ST=$(wait_val "$API/compte/boosts" "$BT" "[0].status" "ACTIF" 20)
chk "$ST" "ACTIF" "boost actif après webhook du simulateur"
chk "$(psql "SELECT (\"boostedUntil\" > now()) FROM \"Listing\" WHERE id='$LLOC';")" "t" "l'annonce a une mise en avant en cours"
ge "$(psql "SELECT COALESCE(SUM(\"amountXof\"),0) FROM \"LedgerEntry\" WHERE account='COMMISSION_MONBAIL' AND direction='DEBIT' AND reference LIKE 'boost %';")" 2000 "grand livre : 2000 encaissés en commission"
INT=$(curl -s "$API/admin/tableau-de-bord" -H "authorization: Bearer $ADMIN_TOK")
chk "$(printf '%s' "$INT" | j '.grandLivreEquilibre')" "true" "grand livre équilibré après le boost"

echo
echo "== la recherche remonte l'annonce boostée =="
SRCH=$(curl -s "$API/listings?commune=KOUMASSI&transactionType=LOCATION")
chk "$(printf '%s' "$SRCH" | node -pe 'const it=JSON.parse(require("fs").readFileSync(0)).items;it[0]&&it[0].id')" "$LLOC" "l'annonce boostée est en tête"
chk "$(printf '%s' "$SRCH" | node -pe 'const it=JSON.parse(require("fs").readFileSync(0)).items;it[0]&&it[0].enAvant')" "true" "drapeau enAvant sur l'annonce"

echo
echo "== reçu du boost =="
REC=$(curl -s "$API/compte/recus" -H "authorization: Bearer $BT")
has "$(printf '%s' "$REC" | node -pe 'JSON.parse(require("fs").readFileSync(0)).map(r=>r.type).join(",")')" "BOOST_ANNONCE" "un reçu BOOST_ANNONCE est émis"
RID=$(printf '%s' "$REC" | j '[0].id')
DET=$(curl -s "$API/compte/recus/$RID" -H "authorization: Bearer $BT")
chk "$(printf '%s' "$DET" | j '.montantTTC')" "2000" "reçu : montant TTC"
chk "$(printf '%s' "$DET" | j '.montantHT')" "2000" "reçu : HT = TTC (TVA 0)"
has "$(printf '%s' "$DET" | j '.numero')" "REC-" "reçu : numéro séquentiel"
chk "$(curl -s -o /dev/null -w '%{http_code}' "$API/compte/recus/$RID" -H "authorization: Bearer $LT")" "403" "un tiers ne voit pas le reçu"

echo
echo "== pack vente sécurisée =="
PBUY=$(curl -s -X POST "$API/listings/$LVEN/pack-vente" -H "authorization: Bearer $BT" -H 'content-type: application/json' -d '{"operator":"ORANGE","payerPhone":"+2250788888888"}')
chk "$(printf '%s' "$PBUY" | j '.montant')" "75000" "montant du pack = 75 000"
PST=$(wait_val "$API/listings/$LVEN/pack-vente" "$BT" ".status" "ACTIF" 20)
chk "$PST" "ACTIF" "pack actif après paiement"
chk "$(psql "SELECT (\"boostedUntil\" > now()) FROM \"Listing\" WHERE id='$LVEN';")" "t" "mise en avant incluse dans le pack"
has "$(curl -s "$API/compte/recus" -H "authorization: Bearer $BT" | node -pe 'JSON.parse(require("fs").readFileSync(0)).map(r=>r.type).join(",")')" "PACK_VENTE_SECURISEE" "reçu du pack émis"
PID=$(psql "SELECT id FROM \"SalePackOrder\" WHERE \"listingId\"='$LVEN';")
UPD=$(curl -s -X POST "$API/admin/pack-vente/$PID/taches" -H "authorization: Bearer $ADMIN_TOK" -H 'content-type: application/json' -d '{"verifFonciereStatus":"FAIT","photosProStatus":"FAIT"}')
chk "$(printf '%s' "$UPD" | j '.status')" "TERMINE" "pack terminé quand les deux tâches sont faites"
chk "$(psql "SELECT \"verificationLevel\" FROM \"Listing\" WHERE id='$LVEN';")" "DOCUMENTS_VERIFIES" "l'annonce passe en DOCUMENTS_VERIFIES"
ge "$(psql "SELECT count(*) FROM \"ScoreEvent\" WHERE \"userId\"='$BID' AND reason='ANNONCE_VERIFIEE_SUR_PLACE';")" 1 "le score du bailleur récompense la vérification"

echo
echo "== reçu de commission de séquestre =="
# WEBHOOK helper pour financer le séquestre
WEBHOOK_SECRET=${WEBHOOK_SECRET:-dev_payment_webhook_secret_16plus}
EID=$(curl -s -X POST "$API/escrow" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"listingId\":\"$LLOC\"}" | j '.id')
curl -s -X POST "$API/escrow/financer" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"escrowId\":\"$EID\",\"operator\":\"ORANGE\",\"payerPhone\":\"+2250777777777\"}" >/dev/null
FS=$(wait_val "$API/escrow/$EID" "$LT" ".state" "FONDS_SECURISES" 20)
chk "$FS" "FONDS_SECURISES" "séquestre financé"
curl -s -X POST "$API/escrow/confirmer-entree" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"escrowId\":\"$EID\",\"conforme\":true}" >/dev/null
sleep 1
has "$(curl -s "$API/compte/recus" -H "authorization: Bearer $BT" | node -pe 'JSON.parse(require("fs").readFileSync(0)).map(r=>r.type).join(",")')" "COMMISSION_SEQUESTRE_LOCATION" "reçu de commission émis au bailleur"

echo
echo "== expiration d'un boost (drapeau enAvant) =="
psql "UPDATE \"Listing\" SET \"boostedUntil\" = now() - interval '1 hour' WHERE id='$LLOC';" >/dev/null
chk "$(curl -s "$API/listings/$LLOC" | j '.enAvant')" "false" "annonce non mise en avant une fois le boost échu"

echo
echo "== nettoyage =="
if [ -n "${LLOC:-}" ] && [ -n "${BID:-}" ]; then
docker compose exec -T postgres psql -U monbail -d monbail >/dev/null 2>&1 <<SQL
DELETE FROM "Receipt" WHERE "userId" IN ('$BID','$LID');
DELETE FROM "ListingBoost" WHERE "ownerId"='$BID';
DELETE FROM "SalePackOrder" WHERE "ownerId"='$BID';
DELETE FROM "LedgerEntry" WHERE reference LIKE 'boost %' OR reference LIKE 'pack%' OR "escrowId" IN (SELECT id FROM "EscrowTransaction" WHERE "listingId" IN ('$LLOC','$LVEN'));
DELETE FROM "PaymentEvent" WHERE "paymentId" IN (SELECT id FROM "Payment" WHERE purpose IN ('BOOST_ANNONCE','PACK_VENTE_SECURISEE') OR "escrowId" IN (SELECT id FROM "EscrowTransaction" WHERE "listingId" IN ('$LLOC','$LVEN')));
DELETE FROM "GuaranteeFundEntry" WHERE "escrowId" IN (SELECT id FROM "EscrowTransaction" WHERE "listingId" IN ('$LLOC','$LVEN'));
DELETE FROM "Deposit" WHERE "escrowId" IN (SELECT id FROM "EscrowTransaction" WHERE "listingId" IN ('$LLOC','$LVEN'));
DELETE FROM "EscrowEvent" WHERE "escrowId" IN (SELECT id FROM "EscrowTransaction" WHERE "listingId" IN ('$LLOC','$LVEN'));
DELETE FROM analytics.transaction_outcome WHERE true;
DELETE FROM "Payment" WHERE purpose IN ('BOOST_ANNONCE','PACK_VENTE_SECURISEE') OR "escrowId" IN (SELECT id FROM "EscrowTransaction" WHERE "listingId" IN ('$LLOC','$LVEN'));
DELETE FROM "EscrowTransaction" WHERE "listingId" IN ('$LLOC','$LVEN');
DELETE FROM "ScoreEvent" WHERE "userId" IN ('$BID','$LID');
DELETE FROM "Notification" WHERE "userId" IN ('$BID','$LID');
DELETE FROM "MobileMoneyAccount" WHERE "userId"='$BID';
DELETE FROM "Listing" WHERE id IN ('$LLOC','$LVEN');
DELETE FROM "AuditLog" WHERE "actorId" IN ('$BID','$LID');
DELETE FROM "RefreshToken" WHERE "userId" IN ('$BID','$LID');
DELETE FROM "User" WHERE id IN ('$BID','$LID');
SQL
echo "  nettoyage effectué"
fi

echo
echo "==================  $pass OK / $fail FAIL  =================="
[ "$fail" -eq 0 ]
