#!/usr/bin/env bash
# Jalon M21 — versements sortants : échec d'un virement Mobile Money puis
# régularisation admin. Le simulateur fait échouer tout versement dont le numéro
# bénéficiaire se termine par 9999 (pendant du suffixe 0000 côté encaissement).
set -u
API=${API:-http://localhost:3001/api}
pass=0; fail=0
chk(){ if [ "$1" = "$2" ]; then echo "  OK  $3 ($1)"; pass=$((pass+1)); else echo "  FAIL $3 — attendu $2, obtenu $1"; fail=$((fail+1)); fi; }
has(){ case "$1" in *"$2"*) echo "  OK  $3";  pass=$((pass+1));; *) echo "  FAIL $3 — '$2' absent";  fail=$((fail+1));; esac; }
j(){ node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8"))'"$1" 2>/dev/null; }
psql(){ docker compose exec -T postgres psql -U monbail -d monbail -tAc "$1" 2>/dev/null | grep -Ev '^(INSERT|UPDATE|DELETE) ' | head -1 | tr -d '\r'; }
wait_val(){ # sqlquery expected maxtries
  local i=0; local s; while [ $i -lt "${3:-20}" ]; do
    s=$(psql "$1"); [ "$s" = "$2" ] && { echo "$s"; return 0; }; sleep 1; i=$((i+1))
  done; echo "$s"; return 1
}

RND=$RANDOM
BP="+22507$(printf '%04d' $((RND%10000)))9999"        # bénéficiaire → échec simulateur (…9999)
GP="+22507$(printf '%04d' $((RND%10000)))2001"        # numéro corrigé (OK)
LP="+22507$(printf '%04d' $((RND%10000)))3001"        # locataire
PW=monbail123

echo "== préparation =="
ADMIN_TOK=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d '{"phone":"+2250700000000","password":"monbail123"}' | j '.tokens.accessToken')
has "${ADMIN_TOK:+ok}" "ok" "connexion admin"

reg(){ curl -s -X POST "$API/auth/register" -H 'content-type: application/json' \
  -d "{\"phone\":\"$1\",\"password\":\"$PW\",\"fullName\":\"$2\",\"role\":\"$3\",\"acceptCGU\":true}"; }
BID=$(reg "$BP" "Bailleur M21" "PROPRIETAIRE" | j '.user.id')
LID=$(reg "$LP" "Locataire M21" "LOCATAIRE" | j '.user.id')
has "${BID:+ok}" "ok" "inscription bailleur"
has "${LID:+ok}" "ok" "inscription locataire"

psql "UPDATE \"User\" SET \"kycStatus\"='VERIFIE' WHERE id IN ('$BID','$LID');" >/dev/null
# compte Mobile Money du bailleur avec un numéro qui fera échouer le versement
psql "INSERT INTO \"MobileMoneyAccount\" (id,\"userId\",operator,phone,\"accountName\",\"verifiedAt\",\"createdAt\") VALUES (gen_random_uuid(),'$BID','ORANGE','$BP','Bailleur M21',now(),now());" >/dev/null

LISTING_ID=$(psql "INSERT INTO \"Listing\" (id,\"ownerId\",titre,description,\"transactionType\",\"propertyType\",category,commune,quartier,\"adresseDeclaree\",\"surfaceM2\",\"nombrePieces\",\"loyerMensuel\",\"avanceDemandee\",\"cautionDemandee\",\"compteurCie\",status,\"verificationLevel\",\"publishedAt\",\"createdAt\",\"updatedAt\") VALUES (gen_random_uuid(),'$BID','Studio M21','Studio de test pour le parcours versement sortant M21.','LOCATION','STUDIO','HABITATION','COCODY','Angré','Lot 21 rue des tests',30,1,100000,200000,200000,'CIE-M21-$RND','PUBLIEE','NON_VERIFIE',now(),now(),now()) RETURNING id;")
has "${LISTING_ID:+ok}" "ok" "annonce publiée"

BT=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"$BP\",\"password\":\"$PW\"}" | j '.tokens.accessToken')
LT=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"$LP\",\"password\":\"$PW\"}" | j '.tokens.accessToken')

echo
echo "== dépôt sécurisé puis confirmation conforme → libération au bailleur =="
EID=$(curl -s -X POST "$API/escrow" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"listingId\":\"$LISTING_ID\"}" | j '.id')
curl -s -o /dev/null -X POST "$API/escrow/financer" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"escrowId\":\"$EID\",\"operator\":\"ORANGE\",\"payerPhone\":\"+2250788888888\"}"
chk "$(wait_val "SELECT state FROM \"EscrowTransaction\" WHERE id='$EID';" "FONDS_SECURISES" 20)" "FONDS_SECURISES" "webhook simulateur → FONDS_SECURISES"
curl -s -o /dev/null -X POST "$API/escrow/confirmer-entree" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"escrowId\":\"$EID\",\"conforme\":true}"
chk "$(psql "SELECT state FROM \"EscrowTransaction\" WHERE id='$EID';")" "AVANCE_LIBEREE" "entrée conforme → AVANCE_LIBEREE"

echo
echo "== le versement au bailleur échoue (numéro …9999) =="
PID=$(psql "SELECT id FROM \"Payment\" WHERE \"escrowId\"='$EID' AND purpose='LIBERATION_BAILLEUR';")
has "${PID:+ok}" "ok" "un Payment de libération a été créé"
chk "$(wait_val "SELECT status FROM \"Payment\" WHERE id='$PID';" "ECHOUE" 20)" "ECHOUE" "versement en échec (webhook payment.failed)"
chk "$(psql "SELECT COALESCE(SUM(\"amountXof\"),0) FROM \"LedgerEntry\" WHERE \"escrowId\"='$EID' AND account='BAILLEUR' AND direction='DEBIT';")" "190000" "le grand livre est inchangé (avance nette toujours due)"
chk "$(curl -s "$API/admin/escrow/integrite" -H "authorization: Bearer $ADMIN_TOK" | j '.equilibre')" "true" "grand livre équilibré malgré l'échec du versement"

VS=$(curl -s "$API/admin/escrow/versements" -H "authorization: Bearer $ADMIN_TOK")
has "$VS" "$PID" "le versement apparaît dans la file de régularisation"
has "$VS" "ECHOUE" "…avec le statut ECHOUE"

echo
echo "== contrôle d'accès de la file des versements =="
chk "$(curl -s -o /dev/null -w '%{http_code}' "$API/admin/escrow/versements" -H "authorization: Bearer $BT")" "403" "file des versements refusée à un non-admin"

echo
echo "== régularisation admin : numéro corrigé → relance → versement confirmé =="
RC=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/admin/escrow/versements/$PID/relancer" -H "authorization: Bearer $ADMIN_TOK" -H 'content-type: application/json' -d "{\"payerPhone\":\"$GP\"}")
chk "$RC" "201" "relance acceptée"
chk "$(psql "SELECT \"payerPhone\" FROM \"Payment\" WHERE id='$PID';")" "$GP" "numéro bénéficiaire mis à jour"
chk "$(wait_val "SELECT status FROM \"Payment\" WHERE id='$PID';" "CONFIRME" 20)" "CONFIRME" "versement relancé → CONFIRME"
chk "$(curl -s "$API/admin/escrow/integrite" -H "authorization: Bearer $ADMIN_TOK" | j '.equilibre')" "true" "grand livre équilibré après régularisation"

echo
echo "== bénéficiaire sans compte Mobile Money : versement gelé mais visible =="
NBP="+2250788$(printf '%04d' $((RND%10000)))22"   # aucun MobileMoneyAccount
NLP="+2250789$(printf '%04d' $((RND%10000)))33"
NBID=$(reg "$NBP" "Bailleur sans MM M21" "PROPRIETAIRE" | j '.user.id')
NLID2=$(reg "$NLP" "Locataire 2 M21" "LOCATAIRE" | j '.user.id')
has "${NBID:+ok}" "ok" "inscription bailleur sans compte Mobile Money"
psql "UPDATE \"User\" SET \"kycStatus\"='VERIFIE' WHERE id IN ('$NBID','$NLID2');" >/dev/null
NLISTING=$(psql "INSERT INTO \"Listing\" (id,\"ownerId\",titre,description,\"transactionType\",\"propertyType\",category,commune,quartier,\"adresseDeclaree\",\"surfaceM2\",\"nombrePieces\",\"loyerMensuel\",\"avanceDemandee\",\"cautionDemandee\",\"compteurCie\",status,\"verificationLevel\",\"publishedAt\",\"createdAt\",\"updatedAt\") VALUES (gen_random_uuid(),'$NBID','Studio M21 bis','Studio de test versement sans compte Mobile Money.','LOCATION','STUDIO','HABITATION','COCODY','Angré','Lot 22 rue des tests',30,1,100000,200000,200000,'CIE-M21B-$RND','PUBLIEE','NON_VERIFIE',now(),now(),now()) RETURNING id;")
NBT=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"$NBP\",\"password\":\"$PW\"}" | j '.tokens.accessToken')
NLT=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"$NLP\",\"password\":\"$PW\"}" | j '.tokens.accessToken')
NEID=$(curl -s -X POST "$API/escrow" -H "authorization: Bearer $NLT" -H 'content-type: application/json' -d "{\"listingId\":\"$NLISTING\"}" | j '.id')
curl -s -o /dev/null -X POST "$API/escrow/financer" -H "authorization: Bearer $NLT" -H 'content-type: application/json' -d "{\"escrowId\":\"$NEID\",\"operator\":\"ORANGE\",\"payerPhone\":\"+2250788888888\"}"
chk "$(wait_val "SELECT state FROM \"EscrowTransaction\" WHERE id='$NEID';" "FONDS_SECURISES" 20)" "FONDS_SECURISES" "dépôt sécurisé"
curl -s -o /dev/null -X POST "$API/escrow/confirmer-entree" -H "authorization: Bearer $NLT" -H 'content-type: application/json' -d "{\"escrowId\":\"$NEID\",\"conforme\":true}"
chk "$(psql "SELECT state FROM \"EscrowTransaction\" WHERE id='$NEID';")" "AVANCE_LIBEREE" "entrée conforme → AVANCE_LIBEREE"
NPID=$(psql "SELECT id FROM \"Payment\" WHERE \"escrowId\"='$NEID' AND purpose='LIBERATION_BAILLEUR';")
has "${NPID:+ok}" "ok" "un Payment de libération est créé même sans compte Mobile Money"
chk "$(psql "SELECT status FROM \"Payment\" WHERE id='$NPID';")" "ECHOUE" "versement gelé ECHOUE d'emblée"
has "$(psql "SELECT \"failureReason\" FROM \"Payment\" WHERE id='$NPID';")" "Mobile Money" "motif explicite renseigné"
has "$(curl -s "$API/admin/escrow/versements" -H "authorization: Bearer $ADMIN_TOK")" "$NPID" "le versement apparaît dans la file de régularisation"
RN1=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/admin/escrow/versements/$NPID/relancer" -H "authorization: Bearer $ADMIN_TOK" -H 'content-type: application/json' -d '{}')
chk "$RN1" "400" "relance refusée sans opérateur ni numéro"
RN2=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/admin/escrow/versements/$NPID/relancer" -H "authorization: Bearer $ADMIN_TOK" -H 'content-type: application/json' -d "{\"operator\":\"ORANGE\",\"payerPhone\":\"$GP\"}")
chk "$RN2" "201" "relance acceptée avec opérateur + numéro"
chk "$(wait_val "SELECT status FROM \"Payment\" WHERE id='$NPID';" "CONFIRME" 20)" "CONFIRME" "versement régularisé → CONFIRME"
chk "$(curl -s "$API/admin/escrow/integrite" -H "authorization: Bearer $ADMIN_TOK" | j '.equilibre')" "true" "grand livre équilibré après régularisation"

echo
echo "== nettoyage =="
for uid in "${NLID2:-}" "${NBID:-}"; do
  [ -n "$uid" ] || continue
  docker compose exec -T postgres psql -U monbail -d monbail >/dev/null 2>&1 <<SQL
DELETE FROM "LedgerEntry" WHERE "escrowId" IN (SELECT id FROM "EscrowTransaction" WHERE "locataireId"='$uid' OR "proprietaireId"='$uid');
DELETE FROM "PaymentEvent" WHERE "paymentId" IN (SELECT id FROM "Payment" WHERE "escrowId" IN (SELECT id FROM "EscrowTransaction" WHERE "locataireId"='$uid' OR "proprietaireId"='$uid'));
DELETE FROM "Payment" WHERE "escrowId" IN (SELECT id FROM "EscrowTransaction" WHERE "locataireId"='$uid' OR "proprietaireId"='$uid');
DELETE FROM "GuaranteeFundEntry" WHERE "escrowId" IN (SELECT id FROM "EscrowTransaction" WHERE "locataireId"='$uid' OR "proprietaireId"='$uid');
DELETE FROM "Deposit" WHERE "escrowId" IN (SELECT id FROM "EscrowTransaction" WHERE "locataireId"='$uid' OR "proprietaireId"='$uid');
DELETE FROM "EscrowEvent" WHERE "escrowId" IN (SELECT id FROM "EscrowTransaction" WHERE "locataireId"='$uid' OR "proprietaireId"='$uid');
DELETE FROM "EscrowTransaction" WHERE "locataireId"='$uid' OR "proprietaireId"='$uid';
DELETE FROM "Listing" WHERE "ownerId"='$uid';
DELETE FROM "AuditLog" WHERE "actorId"='$uid';
DELETE FROM "RefreshToken" WHERE "userId"='$uid';
DELETE FROM "Notification" WHERE "userId"='$uid';
DELETE FROM "User" WHERE id='$uid';
SQL
done
if [ -n "${LID:-}" ] && [ -n "${BID:-}" ]; then
docker compose exec -T postgres psql -U monbail -d monbail >/dev/null 2>&1 <<SQL
DELETE FROM "LedgerEntry" WHERE "escrowId" IN (SELECT id FROM "EscrowTransaction" WHERE "locataireId"='$LID');
DELETE FROM "PaymentEvent" WHERE "paymentId" IN (SELECT id FROM "Payment" WHERE "escrowId" IN (SELECT id FROM "EscrowTransaction" WHERE "locataireId"='$LID'));
DELETE FROM "Payment" WHERE "escrowId" IN (SELECT id FROM "EscrowTransaction" WHERE "locataireId"='$LID');
DELETE FROM "GuaranteeFundEntry" WHERE "escrowId" IN (SELECT id FROM "EscrowTransaction" WHERE "locataireId"='$LID');
DELETE FROM "Deposit" WHERE "escrowId" IN (SELECT id FROM "EscrowTransaction" WHERE "locataireId"='$LID');
DELETE FROM "EscrowEvent" WHERE "escrowId" IN (SELECT id FROM "EscrowTransaction" WHERE "locataireId"='$LID');
DELETE FROM "EscrowTransaction" WHERE "locataireId"='$LID';
DELETE FROM "Listing" WHERE "ownerId"='$BID';
DELETE FROM "MobileMoneyAccount" WHERE "userId"='$BID';
DELETE FROM "AuditLog" WHERE "actorId" IN ('$BID','$LID');
DELETE FROM "RefreshToken" WHERE "userId" IN ('$BID','$LID');
DELETE FROM "Notification" WHERE "userId" IN ('$BID','$LID');
DELETE FROM "User" WHERE id IN ('$BID','$LID');
SQL
fi
docker compose exec -T redis redis-cli --eval /dev/stdin <<'LUA' >/dev/null 2>&1
for _,k in ipairs(redis.call('keys','idem:*')) do redis.call('del',k) end
return 1
LUA
echo "  nettoyage effectué"

echo
echo "==================  $pass OK / $fail FAIL  =================="
[ "$fail" -eq 0 ]
