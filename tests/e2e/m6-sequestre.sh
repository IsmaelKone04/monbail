#!/usr/bin/env bash
# Jalon M6 — séquestre + simulateur Mobile Money : E2E contre la stack docker compose.
set -u
API=${API:-http://localhost:3001/api}
WEBHOOK_SECRET=${WEBHOOK_SECRET:-dev_payment_webhook_secret_16plus}
pass=0; fail=0
chk(){ if [ "$1" = "$2" ]; then echo "  OK  $3 ($1)"; pass=$((pass+1)); else echo "  FAIL $3 — attendu $2, obtenu $1"; fail=$((fail+1)); fi; }
has(){ case "$1" in *"$2"*) echo "  OK  $3";  pass=$((pass+1));; *) echo "  FAIL $3 — '$2' absent";  fail=$((fail+1));; esac; }
j(){ node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8"))'"$1" 2>/dev/null; }
psql(){ docker compose exec -T postgres psql -U monbail -d monbail -tAc "$1" 2>/dev/null | grep -Ev '^(INSERT|UPDATE|DELETE) ' | head -1 | tr -d '\r'; }
sign(){ node -e "const c=require('crypto');const b=process.argv[1],t=process.argv[2];process.stdout.write(c.createHmac('sha256','$WEBHOOK_SECRET').update(t+'.'+b).digest('hex'))" "$1" "$2"; }
postwh(){ # body timestamp -> prints HTTP code ; body left in /tmp/wh_body
  local body="$1" ts="$2"; local sig; sig=$(sign "$body" "$ts")
  curl -s -o /tmp/wh_body -w '%{http_code}' -X POST "$API/webhooks/paiement/simulator" \
    -H 'content-type: application/json' -H "x-webhook-signature: $sig" -H "x-webhook-timestamp: $ts" \
    --data-binary "$body"
}
wait_state(){ # url token jqpath expected maxtries
  local i=0; while [ $i -lt "${5:-15}" ]; do
    local s; s=$(curl -s "$1" -H "authorization: Bearer $2" | j "$3")
    [ "$s" = "$4" ] && { echo "$s"; return 0; }; sleep 1; i=$((i+1))
  done; echo "$s"; return 1
}

RND=$RANDOM
BP="+22507${RND}1$(printf '%03d' $((RND%1000)))"; BP=${BP:0:14}
LP="+22507${RND}2$(printf '%03d' $((RND%1000)))"; LP=${LP:0:14}
PW=monbail123

echo "== préparation : comptes + annonce =="
ADMIN_TOK=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d '{"phone":"+2250700000000","password":"monbail123"}' | j '.tokens.accessToken')
has "${ADMIN_TOK:+ok}" "ok" "connexion admin"

reg(){ curl -s -X POST "$API/auth/register" -H 'content-type: application/json' \
  -d "{\"phone\":\"$1\",\"password\":\"$PW\",\"fullName\":\"$2\",\"role\":\"$3\",\"acceptCGU\":true}"; }
BREG=$(reg "$BP" "Bailleur E2E" "PROPRIETAIRE"); BID=$(printf '%s' "$BREG" | j '.user.id')
LREG=$(reg "$LP" "Locataire E2E" "LOCATAIRE");  LID=$(printf '%s' "$LREG" | j '.user.id')
has "${BID:+ok}" "ok" "inscription bailleur"
has "${LID:+ok}" "ok" "inscription locataire"

psql "UPDATE \"User\" SET \"kycStatus\"='VERIFIE' WHERE id IN ('$BID','$LID');" >/dev/null
psql "INSERT INTO \"MobileMoneyAccount\" (id,\"userId\",operator,phone,\"accountName\",\"verifiedAt\",\"createdAt\") VALUES (gen_random_uuid(),'$BID','ORANGE','$BP','Bailleur E2E',now(),now());" >/dev/null

mklist(){ # suffixe -> imprime l'id d'une annonce de LOCATION publiée
  psql "INSERT INTO \"Listing\" (id,\"ownerId\",titre,description,\"transactionType\",\"propertyType\",category,commune,quartier,\"adresseDeclaree\",\"surfaceM2\",\"nombrePieces\",\"loyerMensuel\",\"avanceDemandee\",\"cautionDemandee\",\"compteurCie\",status,\"verificationLevel\",\"publishedAt\",\"createdAt\",\"updatedAt\") VALUES (gen_random_uuid(),'$BID','Studio E2E $1','Studio de test pour le parcours séquestre M6.','LOCATION','STUDIO','HABITATION','COCODY','Angré','Lot 42 rue des tests',30,1,100000,200000,200000,'CIE-E2E-$RND-$1','PUBLIEE','NON_VERIFIE',now(),now(),now()) RETURNING id;"
}
L_NOM=$(mklist nom); L_SEC=$(mklist sec); L_REMB=$(mklist remb); L_LIT=$(mklist lit)
LISTING_ID=$L_NOM
has "${LISTING_ID:+ok}" "ok" "annonces publiées (SQL)"

BT=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"$BP\",\"password\":\"$PW\"}" | j '.tokens.accessToken')
LT=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"$LP\",\"password\":\"$PW\"}" | j '.tokens.accessToken')

echo
echo "== parcours nominal : ouverture → financement → webhook → fonds sécurisés =="
ESC=$(curl -s -X POST "$API/escrow" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"listingId\":\"$LISTING_ID\"}")
EID=$(printf '%s' "$ESC" | j '.id')
chk "$(printf '%s' "$ESC" | j '.state')" "INITIEE" "séquestre ouvert en INITIEE"
chk "$(printf '%s' "$ESC" | j '.totalADeposer')" "402000" "total à déposer recalculé serveur (200k+200k+2k)"

# le bailleur ne peut pas réserver sa propre annonce
chk "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/escrow" -H "authorization: Bearer $BT" -H 'content-type: application/json' -d "{\"listingId\":\"$LISTING_ID\"}")" "403" "le bailleur ne peut pas ouvrir de séquestre sur son annonce"

FUND=$(curl -s -X POST "$API/escrow/financer" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"escrowId\":\"$EID\",\"operator\":\"ORANGE\",\"payerPhone\":\"+2250788888888\"}")
chk "$(printf '%s' "$FUND" | j '.state')" "PAIEMENT_EN_ATTENTE" "financement → PAIEMENT_EN_ATTENTE"

ST=$(wait_state "$API/escrow/$EID" "$LT" ".state" "FONDS_SECURISES" 15)
chk "$ST" "FONDS_SECURISES" "webhook simulateur signé → FONDS_SECURISES"
chk "$(psql "SELECT status FROM \"Listing\" WHERE id='$LISTING_ID';")" "RESERVEE" "annonce passée en RESERVEE"

INT=$(curl -s "$API/admin/escrow/integrite" -H "authorization: Bearer $ADMIN_TOK")
chk "$(printf '%s' "$INT" | j '.equilibre')" "true" "grand livre équilibré après dépôt"
chk "$(psql "SELECT count(*) FROM \"LedgerEntry\" WHERE \"escrowId\"='$EID';")" "2" "2 écritures au grand livre (PSP↔SEQUESTRE)"

echo
echo "== confirmation d'entrée → avance libérée + ventilation =="
CONF=$(curl -s -X POST "$API/escrow/confirmer-entree" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"escrowId\":\"$EID\",\"conforme\":true}")
chk "$(printf '%s' "$CONF" | j '.state')" "AVANCE_LIBEREE" "entrée conforme → AVANCE_LIBEREE"
chk "$(curl -s "$API/admin/escrow/integrite" -H "authorization: Bearer $ADMIN_TOK" | j '.equilibre')" "true" "grand livre toujours équilibré après ventilation"
# net bailleur = 200000 - 5% = 190000 ; commission nette = 10000 - 15% = 8500 ; fonds garantie = 1500 ; frais = 2000
chk "$(psql "SELECT COALESCE(SUM(\"amountXof\"),0) FROM \"LedgerEntry\" WHERE \"escrowId\"='$EID' AND account='BAILLEUR' AND direction='DEBIT';")" "190000" "avance nette bailleur = 190 000"
chk "$(psql "SELECT COALESCE(SUM(\"amountXof\"),0) FROM \"LedgerEntry\" WHERE \"escrowId\"='$EID' AND account='FONDS_GARANTIE' AND direction='DEBIT';")" "1500" "dotation fonds de garantie = 1 500"
chk "$(psql "SELECT COALESCE(SUM(\"amountXof\"),0) FROM \"LedgerEntry\" WHERE \"escrowId\"='$EID' AND account='SEQUESTRE' AND direction='DEBIT';")" "402000" "séquestre : total débité = total déposé"

# versement bailleur confirmé par le simulateur
PAYOUT=""
for i in $(seq 1 15); do
  PAYOUT=$(psql "SELECT status FROM \"Payment\" WHERE \"escrowId\"='$EID' AND purpose='LIBERATION_BAILLEUR';")
  [ "$PAYOUT" = "CONFIRME" ] && break; sleep 1
done
chk "$PAYOUT" "CONFIRME" "versement au bailleur confirmé (webhook)"

echo
echo "== règlement automatique : fin de rétractation → bail actif =="
psql "UPDATE \"EscrowTransaction\" SET \"retractationDeadline\"=now()-interval '1 hour' WHERE id='$EID';" >/dev/null
curl -s -o /dev/null -X POST "$API/admin/escrow/relancer-settlement" -H "authorization: Bearer $ADMIN_TOK"
chk "$(curl -s "$API/escrow/$EID" -H "authorization: Bearer $LT" | j '.state')" "BAIL_ACTIF" "settlement → BAIL_ACTIF"
chk "$(psql "SELECT status FROM \"Listing\" WHERE id='$LISTING_ID';")" "LOUEE" "annonce passée en LOUEE"
chk "$(psql "SELECT count(*) FROM analytics.transaction_outcome WHERE \"loyerConclu\"=100000;")" "1" "analytics.transaction_outcome alimenté"

echo
echo "== sécurité des webhooks (2e séquestre) =="
ESC2=$(curl -s -X POST "$API/escrow" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"listingId\":\"$L_SEC\"}")
EID2=$(printf '%s' "$ESC2" | j '.id')
# On place le séquestre en attente de paiement avec un Payment "manuel" (provider
# != simulator, donc jamais balayé) : les tests de webhook ci-dessous sont ainsi
# déterministes.
PREF="manual-$EID2"
psql "UPDATE \"EscrowTransaction\" SET state='PAIEMENT_EN_ATTENTE' WHERE id='$EID2';" >/dev/null
psql "INSERT INTO \"Payment\" (id,\"escrowId\",purpose,provider,\"providerRef\",\"idempotencyKey\",operator,\"payerPhone\",amount,currency,status,\"initiatedAt\") VALUES (gen_random_uuid(),'$EID2','DEPOT_SEQUESTRE','manual-e2e','$PREF','escrow-fund:$EID2','ORANGE','+2250788888888',402000,'XOF','EN_ATTENTE',now());" >/dev/null
TS=$(node -e 'process.stdout.write(String(Math.floor(Date.now()/1000)))')

# a) signature invalide
chk "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/webhooks/paiement/simulator" -H 'content-type: application/json' -H 'x-webhook-signature: deadbeef' -H "x-webhook-timestamp: $TS" -d "{\"eventId\":\"e_bad\",\"providerRef\":\"$PREF\",\"event\":\"payment.succeeded\",\"amount\":402000,\"currency\":\"XOF\",\"occurredAt\":\"x\"}")" "401" "signature invalide → 401"

# b) horodatage périmé (rejeu)
OLD=$(node -e 'process.stdout.write(String(Math.floor(Date.now()/1000)-100000))')
BODY_OLD="{\"eventId\":\"e_old\",\"providerRef\":\"$PREF\",\"event\":\"payment.succeeded\",\"amount\":402000,\"currency\":\"XOF\",\"occurredAt\":\"x\"}"
R=$(postwh "$BODY_OLD" "$OLD"); chk "$R" "401" "horodatage périmé → 401 (anti-rejeu)"

# c) montant incohérent → mise en revue, pas d'avancement
BODY_BAD="{\"eventId\":\"e_tamper_$RND\",\"providerRef\":\"$PREF\",\"event\":\"payment.succeeded\",\"amount\":999999,\"currency\":\"XOF\",\"occurredAt\":\"x\"}"
R=$(postwh "$BODY_BAD" "$TS"); has "$(cat /tmp/wh_body)" "en_revue" "montant altéré → statut en_revue"
chk "$(curl -s "$API/escrow/$EID2" -H "authorization: Bearer $LT" | j '.state')" "PAIEMENT_EN_ATTENTE" "séquestre non avancé sur montant altéré"

# d) webhook légitime
BODY_OK="{\"eventId\":\"e_ok_$RND\",\"providerRef\":\"$PREF\",\"event\":\"payment.succeeded\",\"amount\":402000,\"currency\":\"XOF\",\"occurredAt\":\"x\"}"
R=$(postwh "$BODY_OK" "$TS"); has "$(cat /tmp/wh_body)" "applique" "webhook signé valide → applique"
chk "$(curl -s "$API/escrow/$EID2" -H "authorization: Bearer $LT" | j '.state')" "FONDS_SECURISES" "webhook valide → FONDS_SECURISES"

# e) rejeu exact du même événement → sans effet
R=$(postwh "$BODY_OK" "$TS"); has "$(cat /tmp/wh_body)" "ignore_doublon" "rejeu du même eventId → ignore_doublon"
chk "$(psql "SELECT count(*) FROM \"LedgerEntry\" WHERE \"escrowId\"='$EID2' AND \"idempotencyKey\"='escrow-secure:$EID2';")" "2" "pas de double écriture au grand livre après rejeu"
chk "$(curl -s "$API/admin/escrow/integrite" -H "authorization: Bearer $ADMIN_TOK" | j '.equilibre')" "true" "grand livre équilibré après tentatives de rejeu"

# f) route webhook publique (aucun JWT requis)
chk "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/webhooks/paiement/simulator" -H 'content-type: application/json' -d '{}')" "401" "webhook sans signature → 401 (la signature est la seule auth de la route publique)"

echo
echo "== remboursement (bien non conforme) =="
ESC3=$(curl -s -X POST "$API/escrow" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"listingId\":\"$L_REMB\"}")
EID3=$(printf '%s' "$ESC3" | j '.id')
curl -s -o /dev/null -X POST "$API/escrow/financer" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"escrowId\":\"$EID3\",\"operator\":\"ORANGE\",\"payerPhone\":\"+2250788888888\"}"
wait_state "$API/escrow/$EID3" "$LT" ".state" "FONDS_SECURISES" 15 >/dev/null
curl -s -o /dev/null -X POST "$API/escrow/confirmer-entree" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"escrowId\":\"$EID3\",\"conforme\":false,\"commentaire\":\"logement insalubre\"}"
chk "$(curl -s "$API/escrow/$EID3" -H "authorization: Bearer $LT" | j '.state')" "REMBOURSEMENT_LOCATAIRE" "non conforme → REMBOURSEMENT_LOCATAIRE"
ST3=$(wait_state "$API/escrow/$EID3" "$LT" ".state" "CLOTUREE" 15)
chk "$ST3" "CLOTUREE" "remboursement confirmé → CLOTUREE"
chk "$(psql "SELECT COALESCE(SUM(\"amountXof\"),0) FROM \"LedgerEntry\" WHERE \"escrowId\"='$EID3' AND account='LOCATAIRE' AND direction='DEBIT';")" "402000" "remboursement intégral au locataire (402 000)"
chk "$(curl -s "$API/admin/escrow/integrite" -H "authorization: Bearer $ADMIN_TOK" | j '.equilibre')" "true" "grand livre équilibré après remboursement"

echo
echo "== séquestre de VENTE (flux distinct) =="
SALE_ID=$(psql "INSERT INTO \"Listing\" (id,\"ownerId\",titre,description,\"transactionType\",\"propertyType\",category,commune,quartier,\"adresseDeclaree\",\"surfaceM2\",\"prixVente\",\"referenceFonciere\",status,\"verificationLevel\",\"publishedAt\",\"createdAt\",\"updatedAt\") VALUES (gen_random_uuid(),'$BID','Terrain E2E vente','Terrain de test pour le parcours séquestre de vente.','VENTE','TERRAIN_NU','TERRAIN','BINGERVILLE','Cité','Ilot 7 lot 3',400,50000000,'TF-E2E-$RND','PUBLIEE','NON_VERIFIE',now(),now(),now()) RETURNING id;")
V=$(curl -s -X POST "$API/sequestre-vente" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"listingId\":\"$SALE_ID\"}")
VID=$(printf '%s' "$V" | j '.id')
chk "$(printf '%s' "$V" | j '.arrhes')" "5000000" "arrhes = 10% du prix"
chk "$(printf '%s' "$V" | j '.totalADeposer')" "5050000" "total acheteur = arrhes + frais de dossier"
curl -s -o /dev/null -X POST "$API/sequestre-vente/arrhes" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"saleEscrowId\":\"$VID\",\"operator\":\"WAVE\",\"payerPhone\":\"+2250799999999\"}"
chk "$(wait_state "$API/sequestre-vente/$VID" "$LT" ".state" "ARRHES_SECURISEES" 15)" "ARRHES_SECURISEES" "arrhes sécurisées (webhook)"
curl -s -o /dev/null -X POST "$API/sequestre-vente/compromis" -H "authorization: Bearer $BT" -H 'content-type: application/json' -d "{\"saleEscrowId\":\"$VID\"}"
chk "$(curl -s "$API/sequestre-vente/$VID" -H "authorization: Bearer $BT" | j '.state')" "COMPROMIS_SIGNE" "vendeur enregistre le compromis"
curl -s -o /dev/null -X POST "$API/admin/escrow/ventes/acte-notarie" -H "authorization: Bearer $ADMIN_TOK" -H 'content-type: application/json' -d "{\"saleEscrowId\":\"$VID\",\"notaireNom\":\"Me Konan\"}"
chk "$(curl -s "$API/sequestre-vente/$VID" -H "authorization: Bearer $BT" | j '.state')" "FONDS_LIBERES" "acte notarié constaté → FONDS_LIBERES"
chk "$(wait_state "$API/sequestre-vente/$VID" "$BT" ".state" "CLOTUREE" 15)" "CLOTUREE" "versement vendeur confirmé → CLOTUREE"
chk "$(curl -s "$API/admin/escrow/integrite" -H "authorization: Bearer $ADMIN_TOK" | j '.equilibre')" "true" "grand livre équilibré (vente)"

echo
echo "== litige + arbitrage admin =="
ESC4=$(curl -s -X POST "$API/escrow" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"listingId\":\"$L_LIT\"}")
EID4=$(printf '%s' "$ESC4" | j '.id')
curl -s -o /dev/null -X POST "$API/escrow/financer" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"escrowId\":\"$EID4\",\"operator\":\"ORANGE\",\"payerPhone\":\"+2250788888888\"}"
wait_state "$API/escrow/$EID4" "$LT" ".state" "FONDS_SECURISES" 15 >/dev/null
curl -s -o /dev/null -X POST "$API/escrow/litige" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"escrowId\":\"$EID4\",\"motif\":\"le bailleur refuse de remettre les clés\"}"
chk "$(curl -s "$API/escrow/$EID4" -H "authorization: Bearer $LT" | j '.state')" "LITIGE" "ouverture de litige → LITIGE"
curl -s -o /dev/null -X POST "$API/admin/escrow/arbitrer" -H "authorization: Bearer $ADMIN_TOK" -H 'content-type: application/json' -d "{\"escrowId\":\"$EID4\",\"issue\":\"PARTAGE\",\"partBailleur\":0.5,\"motivation\":\"responsabilite partagee entre les parties\"}"
chk "$(psql "SELECT state FROM \"EscrowTransaction\" WHERE id='$EID4';")" "CLOTUREE" "arbitrage PARTAGE → CLOTUREE"
chk "$(psql "SELECT COALESCE(SUM(\"amountXof\"),0) FROM \"LedgerEntry\" WHERE \"escrowId\"='$EID4' AND account='BAILLEUR' AND direction='DEBIT';")" "201000" "arbitrage : moitié (201 000) au bailleur"
chk "$(psql "SELECT status FROM \"Dispute\" WHERE \"escrowId\"='$EID4';")" "CLOS" "litige clos"
chk "$(curl -s "$API/admin/escrow/integrite" -H "authorization: Bearer $ADMIN_TOK" | j '.equilibre')" "true" "grand livre équilibré après arbitrage"

echo
echo "== contrôle d'accès =="
chk "$(curl -s -o /dev/null -w '%{http_code}' "$API/admin/escrow/integrite" -H "authorization: Bearer $LT")" "403" "route admin séquestre refusée à un locataire"
chk "$(curl -s -o /dev/null -w '%{http_code}' "$API/escrow/$EID4" -H "authorization: Bearer $BT")" "200" "le bailleur voit son séquestre"
OTHER=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d '{"phone":"+2250101010101","password":"monbail123"}' | j '.tokens.accessToken')
chk "$(curl -s -o /dev/null -w '%{http_code}' "$API/escrow/$EID4" -H "authorization: Bearer $OTHER")" "403" "un tiers ne voit pas le séquestre"

echo
echo "== nettoyage =="
if [ -n "${LID:-}" ] && [ -n "${BID:-}" ]; then
docker compose exec -T postgres psql -U monbail -d monbail >/dev/null 2>&1 <<SQL
DELETE FROM "LedgerEntry" WHERE "escrowId" IN (SELECT id FROM "EscrowTransaction" WHERE "locataireId"='$LID') OR "saleEscrowId" IN (SELECT id FROM "SaleEscrowTransaction" WHERE "acheteurId"='$LID');
DELETE FROM "PaymentEvent" WHERE "paymentId" IN (SELECT id FROM "Payment" WHERE "escrowId" IN (SELECT id FROM "EscrowTransaction" WHERE "locataireId"='$LID') OR "saleEscrowId" IN (SELECT id FROM "SaleEscrowTransaction" WHERE "acheteurId"='$LID'));
DELETE FROM "Payment" WHERE "escrowId" IN (SELECT id FROM "EscrowTransaction" WHERE "locataireId"='$LID') OR "saleEscrowId" IN (SELECT id FROM "SaleEscrowTransaction" WHERE "acheteurId"='$LID');
DELETE FROM analytics.transaction_outcome WHERE "loyerConclu"=100000;
DELETE FROM "GuaranteeFundEntry" WHERE "escrowId" IN (SELECT id FROM "EscrowTransaction" WHERE "locataireId"='$LID');
DELETE FROM "Dispute" WHERE "escrowId" IN (SELECT id FROM "EscrowTransaction" WHERE "locataireId"='$LID');
DELETE FROM "Deposit" WHERE "escrowId" IN (SELECT id FROM "EscrowTransaction" WHERE "locataireId"='$LID');
DELETE FROM "EscrowEvent" WHERE "escrowId" IN (SELECT id FROM "EscrowTransaction" WHERE "locataireId"='$LID');
DELETE FROM "SaleEscrowEvent" WHERE "saleEscrowId" IN (SELECT id FROM "SaleEscrowTransaction" WHERE "acheteurId"='$LID');
DELETE FROM "EscrowTransaction" WHERE "locataireId"='$LID';
DELETE FROM "SaleEscrowTransaction" WHERE "acheteurId"='$LID';
DELETE FROM "Listing" WHERE "ownerId"='$BID';
DELETE FROM "MobileMoneyAccount" WHERE "userId"='$BID';
DELETE FROM "AuditLog" WHERE "actorId" IN ('$BID','$LID');
DELETE FROM "RefreshToken" WHERE "userId" IN ('$BID','$LID');
DELETE FROM "Notification" WHERE "userId" IN ('$BID','$LID');
DELETE FROM "User" WHERE id IN ('$BID','$LID');
SQL
fi
OLD_CLEANUP_DISABLED=1
if [ -n "$OLD_CLEANUP_DISABLED" ]; then :; else
psql "DELETE FROM \"LedgerEntry\" WHERE \"escrowId\" IN (SELECT id FROM \"EscrowTransaction\" WHERE \"locataireId\"='$LID');" >/dev/null
psql "DELETE FROM \"LedgerEntry\" WHERE \"saleEscrowId\" IN (SELECT id FROM \"SaleEscrowTransaction\" WHERE \"acheteurId\"='$LID');" >/dev/null
psql "DELETE FROM \"PaymentEvent\" WHERE \"paymentId\" IN (SELECT id FROM \"Payment\" WHERE \"escrowId\" IN (SELECT id FROM \"EscrowTransaction\" WHERE \"locataireId\"='$LID') OR \"saleEscrowId\" IN (SELECT id FROM \"SaleEscrowTransaction\" WHERE \"acheteurId\"='$LID'));" >/dev/null
psql "DELETE FROM \"Payment\" WHERE \"escrowId\" IN (SELECT id FROM \"EscrowTransaction\" WHERE \"locataireId\"='$LID') OR \"saleEscrowId\" IN (SELECT id FROM \"SaleEscrowTransaction\" WHERE \"acheteurId\"='$LID');" >/dev/null
psql "DELETE FROM analytics.transaction_outcome WHERE \"loyerConclu\"=100000;" >/dev/null
psql "DELETE FROM \"GuaranteeFundEntry\" WHERE \"escrowId\" IN (SELECT id FROM \"EscrowTransaction\" WHERE \"locataireId\"='$LID');" >/dev/null
psql "DELETE FROM \"Dispute\" WHERE \"escrowId\" IN (SELECT id FROM \"EscrowTransaction\" WHERE \"locataireId\"='$LID');" >/dev/null
psql "DELETE FROM \"Deposit\" WHERE \"escrowId\" IN (SELECT id FROM \"EscrowTransaction\" WHERE \"locataireId\"='$LID');" >/dev/null
psql "DELETE FROM \"EscrowEvent\" WHERE \"escrowId\" IN (SELECT id FROM \"EscrowTransaction\" WHERE \"locataireId\"='$LID');" >/dev/null
psql "DELETE FROM \"SaleEscrowEvent\" WHERE \"saleEscrowId\" IN (SELECT id FROM \"SaleEscrowTransaction\" WHERE \"acheteurId\"='$LID');" >/dev/null
psql "DELETE FROM \"EscrowTransaction\" WHERE \"locataireId\"='$LID';" >/dev/null
psql "DELETE FROM \"SaleEscrowTransaction\" WHERE \"acheteurId\"='$LID';" >/dev/null
psql "DELETE FROM \"Listing\" WHERE id IN ('$LISTING_ID','$SALE_ID');" >/dev/null
psql "DELETE FROM \"MobileMoneyAccount\" WHERE \"userId\"='$BID';" >/dev/null
psql "DELETE FROM \"AuditLog\" WHERE \"actorId\" IN ('$BID','$LID');" >/dev/null
psql "DELETE FROM \"RefreshToken\" WHERE \"userId\" IN ('$BID','$LID');" >/dev/null
psql "DELETE FROM \"Notification\" WHERE \"userId\" IN ('$BID','$LID');" >/dev/null
psql "DELETE FROM \"User\" WHERE id IN ('$BID','$LID');" >/dev/null
fi
docker compose exec -T redis redis-cli --eval /dev/stdin <<'LUA' >/dev/null 2>&1
for _,k in ipairs(redis.call('keys','idem:*')) do redis.call('del',k) end
for _,k in ipairs(redis.call('keys','throttle:*')) do redis.call('del',k) end
return 1
LUA
echo "  nettoyage effectué"

echo
echo "==================  $pass OK / $fail FAIL  =================="
[ "$fail" -eq 0 ]
