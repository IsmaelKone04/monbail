#!/usr/bin/env bash
# Jalon M24 — location-vente (bail avec option d'achat) : E2E contre la stack docker compose.
set -u
API=${API:-http://localhost:3001/api}
WEBHOOK_SECRET=${WEBHOOK_SECRET:-dev_payment_webhook_secret_16plus}
pass=0; fail=0
chk(){ if [ "$1" = "$2" ]; then echo "  OK  $3 ($1)"; pass=$((pass+1)); else echo "  FAIL $3 — attendu $2, obtenu $1"; fail=$((fail+1)); fi; }
has(){ case "$1" in *"$2"*) echo "  OK  $3";  pass=$((pass+1));; *) echo "  FAIL $3 — '$2' absent";  fail=$((fail+1));; esac; }
j(){ node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8"))'"$1" 2>/dev/null; }
psql(){ docker compose exec -T postgres psql -U monbail -d monbail -tAc "$1" 2>/dev/null | grep -Ev '^(INSERT|UPDATE|DELETE) ' | head -1 | tr -d '\r'; }
sign(){ node -e "const c=require('crypto');const b=process.argv[1],t=process.argv[2];process.stdout.write(c.createHmac('sha256','$WEBHOOK_SECRET').update(t+'.'+b).digest('hex'))" "$1" "$2"; }
postwh(){ local body="$1" ts="$2"; local sig; sig=$(sign "$body" "$ts")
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
# Le simulateur de paiement confirme après PAYMENT_SIMULATOR_DELAY_MS (4 s par
# défaut) : on relit jusqu'à ce que nombreEcheancesPayees atteigne la valeur
# attendue plutôt que de miser sur un délai fixe.
wait_echeances(){ # url token expected maxtries
  local i=0; while [ $i -lt "${4:-15}" ]; do
    local s; s=$(curl -s "$1" -H "authorization: Bearer $2" | j '.nombreEcheancesPayees')
    [ "$s" = "$3" ] && { echo "$s"; return 0; }; sleep 1; i=$((i+1))
  done; echo "$s"; return 1
}

RND=$RANDOM
BP="+22507${RND}3$(printf '%03d' $((RND%1000)))"; BP=${BP:0:14}
LP="+22507${RND}4$(printf '%03d' $((RND%1000)))"; LP=${LP:0:14}
PW=monbail123

echo "== préparation : comptes + annonces location-vente =="
ADMIN_TOK=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d '{"phone":"+2250700000000","password":"monbail123"}' | j '.tokens.accessToken')
has "${ADMIN_TOK:+ok}" "ok" "connexion admin"

reg(){ curl -s -X POST "$API/auth/register" -H 'content-type: application/json' \
  -d "{\"phone\":\"$1\",\"password\":\"$PW\",\"fullName\":\"$2\",\"role\":\"$3\",\"acceptCGU\":true}"; }
BREG=$(reg "$BP" "Bailleur LV E2E" "PROPRIETAIRE"); BID=$(printf '%s' "$BREG" | j '.user.id')
LREG=$(reg "$LP" "Acheteur-locataire LV E2E" "LOCATAIRE"); LID=$(printf '%s' "$LREG" | j '.user.id')
has "${BID:+ok}" "ok" "inscription bailleur"
has "${LID:+ok}" "ok" "inscription acheteur-locataire"

psql "UPDATE \"User\" SET \"kycStatus\"='VERIFIE' WHERE id IN ('$BID','$LID');" >/dev/null
psql "INSERT INTO \"MobileMoneyAccount\" (id,\"userId\",operator,phone,\"accountName\",\"verifiedAt\",\"createdAt\") VALUES (gen_random_uuid(),'$BID','ORANGE','$BP','Bailleur LV E2E',now(),now());" >/dev/null

mklv(){ # suffixe -> imprime l'id d'une annonce LOCATION_VENTE publiée (loyer 150k, avance/caution 300k, prix convenu 30M, 30% credite, option 36 mois)
  psql "INSERT INTO \"Listing\" (id,\"ownerId\",titre,description,\"transactionType\",\"propertyType\",category,commune,quartier,\"adresseDeclaree\",\"surfaceM2\",\"nombrePieces\",\"loyerMensuel\",\"avanceDemandee\",\"cautionDemandee\",\"prixConvenu\",\"partAchatPourcentage\",\"dureeOptionMois\",\"referenceFonciere\",status,\"verificationLevel\",\"publishedAt\",\"createdAt\",\"updatedAt\") VALUES (gen_random_uuid(),'$BID','Maison LV E2E $1','Maison de test pour le parcours location-vente M24.','LOCATION_VENTE','MAISON','HABITATION','COCODY','Riviera','Lot 45 rue des tests',140,4,150000,300000,300000,30000000,30,36,'ACD-LV-E2E-$RND-$1','PUBLIEE','NON_VERIFIE',now(),now(),now()) RETURNING id;"
}
L_NOM=$(mklv nom); L_EXP=$(mklv exp); L_LIT=$(mklv lit); L_ANN=$(mklv ann)
LISTING_ID=$L_NOM
has "${LISTING_ID:+ok}" "ok" "annonces location-vente publiées (SQL)"

BT=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"$BP\",\"password\":\"$PW\"}" | j '.tokens.accessToken')
LT=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"$LP\",\"password\":\"$PW\"}" | j '.tokens.accessToken')

echo
echo "== ouverture → financement → webhook → fonds sécurisés =="
ESC=$(curl -s -X POST "$API/sequestre-location-vente" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"listingId\":\"$LISTING_ID\"}")
EID=$(printf '%s' "$ESC" | j '.id')
chk "$(printf '%s' "$ESC" | j '.state')" "INITIEE" "séquestre ouvert en INITIEE"
chk "$(printf '%s' "$ESC" | j '.totalADeposer')" "602000" "total à déposer = avance+caution+frais (300k+300k+2k)"
chk "$(printf '%s' "$ESC" | j '.prixConvenu')" "30000000" "prix convenu recalculé serveur"

chk "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/sequestre-location-vente" -H "authorization: Bearer $BT" -H 'content-type: application/json' -d "{\"listingId\":\"$LISTING_ID\"}")" "403" "le bailleur ne peut pas ouvrir de séquestre sur son annonce"

FUND=$(curl -s -X POST "$API/sequestre-location-vente/financer" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"locationVenteEscrowId\":\"$EID\",\"operator\":\"ORANGE\",\"payerPhone\":\"+2250788888888\"}")
chk "$(printf '%s' "$FUND" | j '.state')" "PAIEMENT_EN_ATTENTE" "financement → PAIEMENT_EN_ATTENTE"

ST=$(wait_state "$API/sequestre-location-vente/$EID" "$LT" ".state" "FONDS_SECURISES" 15)
chk "$ST" "FONDS_SECURISES" "webhook simulateur signé → FONDS_SECURISES"
chk "$(psql "SELECT status FROM \"Listing\" WHERE id='$LISTING_ID';")" "RESERVEE" "annonce passée en RESERVEE"
chk "$(curl -s "$API/admin/escrow/integrite" -H "authorization: Bearer $ADMIN_TOK" | j '.equilibre')" "true" "grand livre équilibré après dépôt"

echo
echo "== confirmation d'entrée → avance intégrale libérée (pas de commission à l'entrée) =="
CONF=$(curl -s -X POST "$API/sequestre-location-vente/confirmer-entree" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"locationVenteEscrowId\":\"$EID\",\"conforme\":true}")
chk "$(printf '%s' "$CONF" | j '.state')" "BAIL_ACTIF" "entrée conforme → BAIL_ACTIF"
chk "$(psql "SELECT status FROM \"Listing\" WHERE id='$LISTING_ID';")" "LOUEE" "annonce passée en LOUEE"
chk "$(psql "SELECT COALESCE(SUM(\"amountXof\"),0) FROM \"LedgerEntry\" WHERE \"locationVenteEscrowId\"='$EID' AND account='BAILLEUR' AND direction='DEBIT';")" "300000" "avance intégrale au bailleur = 300 000 (pas de commission)"
chk "$(psql "SELECT COALESCE(SUM(\"amountXof\"),0) FROM \"LedgerEntry\" WHERE \"locationVenteEscrowId\"='$EID' AND account='COMMISSION_MONBAIL' AND direction='DEBIT';")" "2000" "frais de service à monbail = 2 000"
chk "$(psql "SELECT montant FROM \"Deposit\" WHERE \"locationVenteEscrowId\"='$EID';")" "300000" "caution détenue (Deposit) = 300 000"
chk "$(curl -s "$API/admin/escrow/integrite" -H "authorization: Bearer $ADMIN_TOK" | j '.equilibre')" "true" "grand livre équilibré après entrée"

echo
echo "== échéances mensuelles : crédit-achat accumulé + net bailleur =="
pay_echeance(){ curl -s -X POST "$API/sequestre-location-vente/echeance" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"locationVenteEscrowId\":\"$EID\",\"operator\":\"ORANGE\",\"payerPhone\":\"+2250788888888\"}"; }
pay_echeance >/dev/null
chk "$(wait_echeances "$API/sequestre-location-vente/$EID" "$LT" "1" 15)" "1" "1ère échéance confirmée"
DET=$(curl -s "$API/sequestre-location-vente/$EID" -H "authorization: Bearer $LT")
chk "$(printf '%s' "$DET" | j '.montantCreditAchatAccumule')" "45000" "crédit-achat après 1 échéance = 45 000 (30% de 150 000)"

pay_echeance >/dev/null
chk "$(wait_echeances "$API/sequestre-location-vente/$EID" "$LT" "2" 15)" "2" "2ème échéance confirmée"
DET2=$(curl -s "$API/sequestre-location-vente/$EID" -H "authorization: Bearer $LT")
chk "$(printf '%s' "$DET2" | j '.montantCreditAchatAccumule')" "90000" "crédit-achat après 2 échéances = 90 000"
chk "$(psql "SELECT COALESCE(SUM(\"amountXof\"),0) FROM \"LedgerEntry\" WHERE \"locationVenteEscrowId\"='$EID' AND account='BAILLEUR' AND direction='DEBIT';")" "495000" "bailleur cumulé = avance 300k + 2×97.5k net"
chk "$(psql "SELECT COALESCE(SUM(\"amountXof\"),0) FROM \"LedgerEntry\" WHERE \"locationVenteEscrowId\"='$EID' AND account='COMMISSION_MONBAIL' AND direction='DEBIT';")" "17000" "commission cumulée = frais 2k + 2×7.5k"
chk "$(curl -s "$API/admin/escrow/integrite" -H "authorization: Bearer $ADMIN_TOK" | j '.equilibre')" "true" "grand livre équilibré après échéances"

echo
echo "== option levée → acte notarié (admin) → clôture, crédit-achat libéré au vendeur =="
LEV=$(curl -s -X POST "$API/sequestre-location-vente/option/lever" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"locationVenteEscrowId\":\"$EID\"}")
chk "$(printf '%s' "$LEV" | j '.state')" "OPTION_LEVEE" "option levée par l’acheteur-locataire"
ACTE=$(curl -s -X POST "$API/admin/escrow/location-vente/acte-notarie" -H "authorization: Bearer $ADMIN_TOK" -H 'content-type: application/json' -d "{\"locationVenteEscrowId\":\"$EID\",\"notaireNom\":\"Me Konan\"}")
chk "$(printf '%s' "$ACTE" | j '.state')" "CLOTUREE" "acte notarié constaté → CLOTUREE"
chk "$(psql "SELECT COALESCE(SUM(\"amountXof\"),0) FROM \"LedgerEntry\" WHERE \"locationVenteEscrowId\"='$EID' AND account='VENDEUR' AND direction='DEBIT';")" "90000" "crédit-achat (90 000) libéré au vendeur"
chk "$(wait_state "$API/sequestre-location-vente/$EID" "$BT" ".state" "CLOTUREE" 15)" "CLOTUREE" "versement vendeur confirmé (webhook)"
chk "$(curl -s "$API/admin/escrow/integrite" -H "authorization: Bearer $ADMIN_TOK" | j '.equilibre')" "true" "grand livre équilibré après acte notarié"

echo
echo "== option non levée à temps → crédit-achat acquis au bailleur (forfait) =="
ESC2=$(curl -s -X POST "$API/sequestre-location-vente" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"listingId\":\"$L_EXP\"}")
EID2=$(printf '%s' "$ESC2" | j '.id')
curl -s -o /dev/null -X POST "$API/sequestre-location-vente/financer" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"locationVenteEscrowId\":\"$EID2\",\"operator\":\"ORANGE\",\"payerPhone\":\"+2250788888888\"}"
wait_state "$API/sequestre-location-vente/$EID2" "$LT" ".state" "FONDS_SECURISES" 15 >/dev/null
curl -s -o /dev/null -X POST "$API/sequestre-location-vente/confirmer-entree" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"locationVenteEscrowId\":\"$EID2\",\"conforme\":true}"
curl -s -o /dev/null -X POST "$API/sequestre-location-vente/echeance" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"locationVenteEscrowId\":\"$EID2\",\"operator\":\"ORANGE\",\"payerPhone\":\"+2250788888888\"}"
wait_echeances "$API/sequestre-location-vente/$EID2" "$LT" "1" 15 >/dev/null
chk "$(curl -s "$API/sequestre-location-vente/$EID2" -H "authorization: Bearer $LT" | j '.montantCreditAchatAccumule')" "45000" "crédit-achat accumulé avant expiration = 45 000"

# force le délai d'option dans le passé
psql "UPDATE \"LocationVenteTransaction\" SET \"dateLimiteOption\"=now()-interval '1 day' WHERE id='$EID2';" >/dev/null
chk "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/sequestre-location-vente/option/lever" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"locationVenteEscrowId\":\"$EID2\"}")" "409" "option ne peut plus être levée après le délai"
EXP=$(curl -s -X POST "$API/sequestre-location-vente/option/expiree" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"locationVenteEscrowId\":\"$EID2\"}")
chk "$(printf '%s' "$EXP" | j '.state')" "CLOTUREE" "constat option expirée → CLOTUREE (auto-transition depuis OPTION_EXPIREE)"
chk "$(psql "SELECT COALESCE(SUM(\"amountXof\"),0) FROM \"LedgerEntry\" WHERE \"locationVenteEscrowId\"='$EID2' AND account='BAILLEUR' AND direction='DEBIT';")" "442500" "bailleur cumulé = avance 300k + net échéance 97.5k + forfait crédit-achat 45k"
chk "$(psql "SELECT status FROM \"Listing\" WHERE id='$L_EXP';")" "PUBLIEE" "annonce republiée après option non levée"
chk "$(curl -s "$API/admin/escrow/integrite" -H "authorization: Bearer $ADMIN_TOK" | j '.equilibre')" "true" "grand livre équilibré après expiration de l’option"

echo
echo "== litige + arbitrage admin (remboursement acheteur-locataire) =="
ESC3=$(curl -s -X POST "$API/sequestre-location-vente" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"listingId\":\"$L_LIT\"}")
EID3=$(printf '%s' "$ESC3" | j '.id')
curl -s -o /dev/null -X POST "$API/sequestre-location-vente/financer" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"locationVenteEscrowId\":\"$EID3\",\"operator\":\"ORANGE\",\"payerPhone\":\"+2250788888888\"}"
wait_state "$API/sequestre-location-vente/$EID3" "$LT" ".state" "FONDS_SECURISES" 15 >/dev/null
curl -s -o /dev/null -X POST "$API/sequestre-location-vente/confirmer-entree" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"locationVenteEscrowId\":\"$EID3\",\"conforme\":true}"
curl -s -o /dev/null -X POST "$API/sequestre-location-vente/litige" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"locationVenteEscrowId\":\"$EID3\",\"motif\":\"le bailleur ne respecte pas les termes convenus\"}"
chk "$(curl -s "$API/sequestre-location-vente/$EID3" -H "authorization: Bearer $LT" | j '.state')" "LITIGE" "ouverture de litige → LITIGE"
MED=$(curl -s "$API/sequestre-location-vente/$EID3/mediation" -H "authorization: Bearer $LT")
has "$(printf '%s' "$MED" | j '.status')" "OUVERT" "fil de médiation accessible côté partie"
curl -s -o /dev/null -X POST "$API/admin/escrow/location-vente/arbitrer" -H "authorization: Bearer $ADMIN_TOK" -H 'content-type: application/json' -d "{\"locationVenteEscrowId\":\"$EID3\",\"issue\":\"REMBOURSER_LOCATAIRE\",\"motivation\":\"le bailleur n’a pas respecté les conditions convenues\"}"
chk "$(psql "SELECT state FROM \"LocationVenteTransaction\" WHERE id='$EID3';")" "REMBOURSEMENT_LOCATAIRE" "arbitrage → REMBOURSEMENT_LOCATAIRE"
chk "$(psql "SELECT COALESCE(SUM(\"amountXof\"),0) FROM \"LedgerEntry\" WHERE \"locationVenteEscrowId\"='$EID3' AND account='LOCATAIRE' AND direction='DEBIT';")" "300000" "acheteur-locataire remboursé de la caution encore détenue (300 000)"
chk "$(psql "SELECT status FROM \"Dispute\" WHERE \"locationVenteEscrowId\"='$EID3';")" "CLOS" "litige clos"
chk "$(curl -s "$API/admin/escrow/integrite" -H "authorization: Bearer $ADMIN_TOK" | j '.equilibre')" "true" "grand livre équilibré après arbitrage"

echo
echo "== annulation en cours de bail (crédit-achat déjà accumulé acquis au bailleur) =="
ESC4=$(curl -s -X POST "$API/sequestre-location-vente" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"listingId\":\"$L_ANN\"}")
EID4=$(printf '%s' "$ESC4" | j '.id')
curl -s -o /dev/null -X POST "$API/sequestre-location-vente/financer" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"locationVenteEscrowId\":\"$EID4\",\"operator\":\"ORANGE\",\"payerPhone\":\"+2250788888888\"}"
wait_state "$API/sequestre-location-vente/$EID4" "$LT" ".state" "FONDS_SECURISES" 15 >/dev/null
curl -s -o /dev/null -X POST "$API/sequestre-location-vente/confirmer-entree" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"locationVenteEscrowId\":\"$EID4\",\"conforme\":true}"
curl -s -o /dev/null -X POST "$API/sequestre-location-vente/echeance" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"locationVenteEscrowId\":\"$EID4\",\"operator\":\"ORANGE\",\"payerPhone\":\"+2250788888888\"}"
wait_echeances "$API/sequestre-location-vente/$EID4" "$LT" "1" 15 >/dev/null
curl -s -o /dev/null -X POST "$API/sequestre-location-vente/annuler" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"locationVenteEscrowId\":\"$EID4\",\"motif\":\"changement de situation personnelle imprevu\"}"
chk "$(psql "SELECT state FROM \"LocationVenteTransaction\" WHERE id='$EID4';")" "REMBOURSEMENT_LOCATAIRE" "annulation en BAIL_ACTIF → REMBOURSEMENT_LOCATAIRE"
chk "$(psql "SELECT COALESCE(SUM(\"amountXof\"),0) FROM \"LedgerEntry\" WHERE \"locationVenteEscrowId\"='$EID4' AND account='LOCATAIRE' AND direction='DEBIT';")" "300000" "seule la caution (300 000) est remboursée à l’annulation"
chk "$(psql "SELECT COALESCE(SUM(\"amountXof\"),0) FROM \"LedgerEntry\" WHERE \"locationVenteEscrowId\"='$EID4' AND account='BAILLEUR' AND direction='DEBIT';")" "442500" "bailleur cumulé = avance 300k + net échéance 97.5k + crédit-achat forfaité 45k"

echo
echo "== contrôle d'accès =="
chk "$(curl -s -o /dev/null -w '%{http_code}' "$API/admin/escrow/location-vente" -H "authorization: Bearer $LT")" "403" "route admin refusée à l’acheteur-locataire"
chk "$(curl -s -o /dev/null -w '%{http_code}' "$API/sequestre-location-vente/$EID" -H "authorization: Bearer $BT")" "200" "le bailleur voit son séquestre"
OTHER=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d '{"phone":"+2250101010101","password":"monbail123"}' | j '.tokens.accessToken')
chk "$(curl -s -o /dev/null -w '%{http_code}' "$API/sequestre-location-vente/$EID" -H "authorization: Bearer $OTHER")" "403" "un tiers ne voit pas le séquestre"

echo
echo "== nettoyage =="
if [ -n "${LID:-}" ] && [ -n "${BID:-}" ]; then
docker compose exec -T postgres psql -U monbail -d monbail >/dev/null 2>&1 <<SQL
DELETE FROM "LedgerEntry" WHERE "locationVenteEscrowId" IN (SELECT id FROM "LocationVenteTransaction" WHERE "acheteurLocataireId"='$LID');
DELETE FROM "PaymentEvent" WHERE "paymentId" IN (SELECT id FROM "Payment" WHERE "locationVenteEscrowId" IN (SELECT id FROM "LocationVenteTransaction" WHERE "acheteurLocataireId"='$LID'));
DELETE FROM "Payment" WHERE "locationVenteEscrowId" IN (SELECT id FROM "LocationVenteTransaction" WHERE "acheteurLocataireId"='$LID');
DELETE FROM "DisputeMessage" WHERE "disputeId" IN (SELECT id FROM "Dispute" WHERE "locationVenteEscrowId" IN (SELECT id FROM "LocationVenteTransaction" WHERE "acheteurLocataireId"='$LID'));
DELETE FROM "Dispute" WHERE "locationVenteEscrowId" IN (SELECT id FROM "LocationVenteTransaction" WHERE "acheteurLocataireId"='$LID');
DELETE FROM "Deposit" WHERE "locationVenteEscrowId" IN (SELECT id FROM "LocationVenteTransaction" WHERE "acheteurLocataireId"='$LID');
DELETE FROM "GuaranteeFundEntry" WHERE "locationVenteEscrowId" IN (SELECT id FROM "LocationVenteTransaction" WHERE "acheteurLocataireId"='$LID');
DELETE FROM "LocationVenteEvent" WHERE "transactionId" IN (SELECT id FROM "LocationVenteTransaction" WHERE "acheteurLocataireId"='$LID');
DELETE FROM "LocationVenteTransaction" WHERE "acheteurLocataireId"='$LID';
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
for _,k in ipairs(redis.call('keys','throttle:*')) do redis.call('del',k) end
return 1
LUA
echo "  nettoyage effectué"

echo
echo "==================  $pass OK / $fail FAIL  =================="
[ "$fail" -eq 0 ]
