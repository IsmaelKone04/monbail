#!/usr/bin/env bash
# Jalon M8 — confiance & support : E2E contre la stack docker compose.
set -u
API=${API:-http://localhost:3001/api}
WEBHOOK_SECRET=${WEBHOOK_SECRET:-dev_payment_webhook_secret_16plus}
pass=0; fail=0
chk(){ if [ "$1" = "$2" ]; then echo "  OK  $3 ($1)"; pass=$((pass+1)); else echo "  FAIL $3 — attendu $2, obtenu $1"; fail=$((fail+1)); fi; }
has(){ case "$1" in *"$2"*) echo "  OK  $3"; pass=$((pass+1));; *) echo "  FAIL $3 — '$2' absent"; fail=$((fail+1));; esac; }
ge(){ if [ "${1:-0}" -ge "$2" ] 2>/dev/null; then echo "  OK  $3 ($1 ≥ $2)"; pass=$((pass+1)); else echo "  FAIL $3 — $1 < $2"; fail=$((fail+1)); fi; }
j(){ node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8"))'"$1" 2>/dev/null; }
psql(){ docker compose exec -T postgres psql -U monbail -d monbail -tAc "$1" 2>/dev/null | grep -Ev '^(INSERT|UPDATE|DELETE) ' | head -1 | tr -d '\r'; }
sign(){ node -e "const c=require('crypto');process.stdout.write(c.createHmac('sha256','$WEBHOOK_SECRET').update(process.argv[2]+'.'+process.argv[1]).digest('hex'))" "$1" "$2"; }
postwh(){ local body="$1" ts="$2" sig; sig=$(sign "$body" "$ts"); curl -s -o /dev/null -w '%{http_code}' -X POST "$API/webhooks/paiement/simulator" -H 'content-type: application/json' -H "x-webhook-signature: $sig" -H "x-webhook-timestamp: $ts" --data-binary "$body"; }
wait_state(){ local i=0 s; while [ $i -lt "${5:-20}" ]; do s=$(curl -s "$1" -H "authorization: Bearer $2" | j "$3"); [ "$s" = "$4" ] && { echo "$s"; return 0; }; sleep 1; i=$((i+1)); done; echo "$s"; return 1; }

docker compose exec -T redis redis-cli FLUSHDB >/dev/null 2>&1
RND=$RANDOM
BP="+22508${RND}1$(printf '%03d' $((RND%1000)))"; BP=${BP:0:14}
LP="+22508${RND}2$(printf '%03d' $((RND%1000)))"; LP=${LP:0:14}
PW=monbail123

echo "== préparation =="
ADMIN_TOK=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d '{"phone":"+2250700000000","password":"monbail123"}' | j '.tokens.accessToken')
has "${ADMIN_TOK:+ok}" ok "connexion admin"
ADMIN_ID=$(psql "SELECT id FROM \"User\" WHERE phone='+2250700000000';")

reg(){ curl -s -X POST "$API/auth/register" -H 'content-type: application/json' -d "{\"phone\":\"$1\",\"password\":\"$PW\",\"fullName\":\"$2\",\"role\":\"$3\",\"acceptCGU\":true}"; }
BID=$(reg "$BP" "Bailleur M8" "PROPRIETAIRE" | j '.user.id')
LID=$(reg "$LP" "Locataire M8" "LOCATAIRE"   | j '.user.id')
has "${BID:+ok}" ok "inscription bailleur"
has "${LID:+ok}" ok "inscription locataire"
psql "UPDATE \"User\" SET \"kycStatus\"='VERIFIE' WHERE id IN ('$BID','$LID');" >/dev/null
psql "INSERT INTO \"MobileMoneyAccount\" (id,\"userId\",operator,phone,\"accountName\",\"verifiedAt\",\"createdAt\") VALUES (gen_random_uuid(),'$BID','ORANGE','$BP','Bailleur M8',now(),now());" >/dev/null
LISTING=$(psql "INSERT INTO \"Listing\" (id,\"ownerId\",titre,description,\"transactionType\",\"propertyType\",category,commune,quartier,\"adresseDeclaree\",\"surfaceM2\",\"nombrePieces\",\"loyerMensuel\",\"avanceDemandee\",\"cautionDemandee\",\"compteurCie\",status,\"verificationLevel\",\"publishedAt\",\"createdAt\",\"updatedAt\") VALUES (gen_random_uuid(),'$BID','Studio M8','desc','LOCATION','STUDIO','HABITATION','COCODY','Angré','x',30,1,100000,200000,200000,'CIE-M8-$RND','PUBLIEE','NON_VERIFIE',now(),now(),now()) RETURNING id;")
BT=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"$BP\",\"password\":\"$PW\"}" | j '.tokens.accessToken')
LT=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"$LP\",\"password\":\"$PW\"}" | j '.tokens.accessToken')

echo
echo "== centre d'aide =="
AIDE=$(curl -s "$API/aide")
ge "$(printf '%s' "$AIDE" | j '.length')" 7 "au moins 7 articles publiés"
ART=$(curl -s "$API/aide/comment-fonctionne-le-sequestre")
has "$(printf '%s' "$ART" | j '.corps')" "séquestre" "l'article a un corps"
chk "$(curl -s -o /dev/null -w '%{http_code}' "$API/aide/slug-inexistant")" "404" "slug inconnu → 404"

echo
echo "== transparence (public) =="
TR=$(curl -s "$API/transparence")
has "$(printf '%s' "$TR" | node -pe 'Object.keys(JSON.parse(require("fs").readFileSync(0))).join(",")')" "montantSequestreCumule" "agrégats exposés"
chk "$(curl -s -o /dev/null -w '%{http_code}' "$API/transparence")" "200" "endpoint public"

echo
echo "== tableau de bord modération =="
chk "$(curl -s -o /dev/null -w '%{http_code}' "$API/admin/tableau-de-bord" -H "authorization: Bearer $ADMIN_TOK")" "200" "admin accède au tableau de bord"
chk "$(curl -s -o /dev/null -w '%{http_code}' "$API/admin/tableau-de-bord" -H "authorization: Bearer $LT")" "403" "un usager n'y accède pas"
DASH=$(curl -s "$API/admin/tableau-de-bord" -H "authorization: Bearer $ADMIN_TOK")
chk "$(printf '%s' "$DASH" | j '.grandLivreEquilibre')" "true" "grand livre équilibré au tableau de bord"

echo
echo "== monbail Score =="
# KYC déjà VERIFIE par SQL ; on repasse EN_COURS puis on valide via l'API pour
# déclencher le hook de score KYC_VERIFIE.
psql "UPDATE \"User\" SET \"kycStatus\"='EN_COURS', \"monbailScore\"=NULL WHERE id='$LID';" >/dev/null
DEC=$(curl -s -X POST "$API/kyc/decisions" -H "authorization: Bearer $ADMIN_TOK" -H 'content-type: application/json' -d "{\"userId\":\"$LID\",\"decision\":\"VERIFIE\"}")
sleep 1
SC1=$(curl -s "$API/compte/score" -H "authorization: Bearer $LT")
ge "$(printf '%s' "$SC1" | j '.score')" 60 "score ≥ 60 après KYC vérifié"
has "$(printf '%s' "$SC1" | node -pe 'JSON.parse(require("fs").readFileSync(0)).lignes.map(l=>l.reason).join(",")')" "KYC_VERIFIE" "le détail cite KYC_VERIFIE"
has "$(printf '%s' "$SC1" | j '.badges')" "IDENTITE_VERIFIEE" "badge identité vérifiée"
# ajustement admin
ADJ=$(curl -s -X POST "$API/admin/score/$LID/ajustement" -H "authorization: Bearer $ADMIN_TOK" -H 'content-type: application/json' -d '{"delta":-10,"note":"test e2e ajustement"}')
SC2=$(printf '%s' "$ADJ" | j '.score')
ge "$(( $(printf '%s' "$SC1" | j '.score') - SC2 ))" 8 "ajustement admin -10 pris en compte"

echo
echo "== correction C1 : l'admin ne peut pas transiger =="
chk "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/escrow" -H "authorization: Bearer $ADMIN_TOK" -H 'content-type: application/json' -d "{\"listingId\":\"$LISTING\"}")" "403" "admin ne peut pas ouvrir de séquestre"
chk "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/chat/conversations" -H "authorization: Bearer $ADMIN_TOK" -H 'content-type: application/json' -d "{\"listingId\":\"$LISTING\"}")" "403" "admin ne peut pas ouvrir de conversation"

echo
echo "== support : ticket usager ↔ agent =="
TIC=$(curl -s -X POST "$API/support/tickets" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d '{"sujet":"Question sur ma caution","categorie":"PAIEMENT_SEQUESTRE","message":"Bonjour, quand ma caution est-elle restituee ?"}')
TID=$(printf '%s' "$TIC" | j '.id')
has "${TID:+ok}" ok "ticket créé"
has "$(printf '%s' "$TIC" | j '.reference')" "SUP-" "référence SUP- générée"
ge "$(psql "SELECT count(*) FROM \"Notification\" WHERE \"userId\"='$ADMIN_ID' AND template='SUPPORT_NOUVEAU_TICKET';")" 1 "admin notifié du nouveau ticket"
ge "$(curl -s "$API/support/tickets" -H "authorization: Bearer $LT" | j '.length')" 1 "le ticket apparaît dans mes tickets"
# admin répond + note interne + statut
curl -s -X POST "$API/admin/support/$TID" -H "authorization: Bearer $ADMIN_TOK" -H 'content-type: application/json' -d '{"message":"note pour l equipe","interne":true}' >/dev/null
UPD=$(curl -s -X POST "$API/admin/support/$TID" -H "authorization: Bearer $ADMIN_TOK" -H 'content-type: application/json' -d '{"message":"Bonjour, la caution est restituee apres etat des lieux de sortie.","status":"RESOLU"}')
chk "$(printf '%s' "$UPD" | j '.status')" "RESOLU" "statut passé à RESOLU"
# côté usager : voit la réponse mais PAS la note interne
UVIEW=$(curl -s "$API/support/tickets/$TID" -H "authorization: Bearer $LT")
has "$(printf '%s' "$UVIEW" | node -pe 'JSON.parse(require("fs").readFileSync(0)).messages.map(m=>m.corps).join("|")')" "etat des lieux de sortie" "l'usager voit la réponse de l'agent"
chk "$(printf '%s' "$UVIEW" | node -pe 'JSON.parse(require("fs").readFileSync(0)).messages.some(m=>m.interne)')" "false" "l'usager NE voit PAS la note interne"
# admin voit les deux
AVIEW=$(curl -s "$API/admin/support/$TID" -H "authorization: Bearer $ADMIN_TOK")
chk "$(printf '%s' "$AVIEW" | node -pe 'JSON.parse(require("fs").readFileSync(0)).messages.some(m=>m.interne)')" "true" "l'admin voit la note interne"
ge "$(psql "SELECT count(*) FROM \"Notification\" WHERE \"userId\"='$LID' AND template='SUPPORT_REPONSE';")" 1 "usager notifié de la réponse"

echo
echo "== médiation d'un litige =="
EID=$(curl -s -X POST "$API/escrow" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"listingId\":\"$LISTING\"}" | j '.id')
curl -s -X POST "$API/escrow/financer" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"escrowId\":\"$EID\",\"operator\":\"ORANGE\",\"payerPhone\":\"+2250788888888\"}" >/dev/null
ST=$(wait_state "$API/escrow/$EID" "$LT" ".state" "FONDS_SECURISES" 20)
chk "$ST" "FONDS_SECURISES" "séquestre financé"
curl -s -X POST "$API/escrow/litige" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"escrowId\":\"$EID\",\"motif\":\"Le logement ne correspond pas du tout a l annonce, photos trompeuses\"}" >/dev/null
MED=$(curl -s -X POST "$API/escrow/$EID/mediation" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d '{"message":"Les photos montraient une cuisine equipee, il n y a rien sur place."}')
chk "$(printf '%s' "$MED" | j '.status')" "INSTRUCTION" "1er message → litige en INSTRUCTION"
ge "$(printf '%s' "$MED" | j '.messages.length')" 1 "message de la partie enregistré"
# médiateur répond
MED2=$(curl -s -X POST "$API/admin/escrow/litiges/$EID/mediation" -H "authorization: Bearer $ADMIN_TOK" -H 'content-type: application/json' -d '{"message":"Merci, pouvez-vous envoyer des photos datees prises sur place ?"}')
chk "$(printf '%s' "$MED2" | node -pe 'const m=JSON.parse(require("fs").readFileSync(0)).messages;m[m.length-1].fromMediateur')" "true" "réponse marquée médiateur"
# médiation masque aussi les coordonnées
MED3=$(curl -s -X POST "$API/escrow/$EID/mediation" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d '{"message":"appelez-moi au 07 08 09 10 11 on en parle"}')
has "$(printf '%s' "$MED3" | node -pe 'const m=JSON.parse(require("fs").readFileSync(0)).messages;m[m.length-1].corps')" "[numéro masqué]" "coordonnées masquées dans la médiation"
# arbitrage → score
curl -s -X POST "$API/admin/escrow/arbitrer" -H "authorization: Bearer $ADMIN_TOK" -H 'content-type: application/json' -d "{\"escrowId\":\"$EID\",\"issue\":\"REMBOURSER_LOCATAIRE\",\"motivation\":\"Annonce non conforme, remboursement integral du locataire.\"}" >/dev/null
sleep 1
chk "$(psql "SELECT status FROM \"Dispute\" WHERE \"escrowId\"='$EID';")" "CLOS" "litige clos après arbitrage"
ge "$(psql "SELECT count(*) FROM \"ScoreEvent\" WHERE \"userId\"='$BID' AND reason='LITIGE_PERDU';")" 1 "le bailleur encaisse LITIGE_PERDU"
ge "$(psql "SELECT count(*) FROM \"ScoreEvent\" WHERE \"userId\"='$LID' AND reason='LITIGE_GAGNE';")" 1 "le locataire gagne LITIGE_GAGNE"
MEDF=$(curl -s "$API/escrow/$EID/mediation" -H "authorization: Bearer $LT")
has "$(printf '%s' "$MEDF" | j '.decision')" "REMBOURSER_LOCATAIRE" "le fil de médiation montre la décision"

echo
echo "== nettoyage =="
if [ -n "${LISTING:-}" ] && [ -n "${BID:-}" ]; then
docker compose exec -T postgres psql -U monbail -d monbail >/dev/null 2>&1 <<SQL
DELETE FROM "DisputeMessage" WHERE "disputeId" IN (SELECT id FROM "Dispute" WHERE "escrowId" IN (SELECT id FROM "EscrowTransaction" WHERE "listingId"='$LISTING'));
DELETE FROM "Dispute" WHERE "escrowId" IN (SELECT id FROM "EscrowTransaction" WHERE "listingId"='$LISTING');
DELETE FROM "LedgerEntry" WHERE "escrowId" IN (SELECT id FROM "EscrowTransaction" WHERE "listingId"='$LISTING');
DELETE FROM "PaymentEvent" WHERE "paymentId" IN (SELECT id FROM "Payment" WHERE "escrowId" IN (SELECT id FROM "EscrowTransaction" WHERE "listingId"='$LISTING'));
DELETE FROM "Payment" WHERE "escrowId" IN (SELECT id FROM "EscrowTransaction" WHERE "listingId"='$LISTING');
DELETE FROM "EscrowEvent" WHERE "escrowId" IN (SELECT id FROM "EscrowTransaction" WHERE "listingId"='$LISTING');
DELETE FROM "EscrowTransaction" WHERE "listingId"='$LISTING';
DELETE FROM "SupportMessage" WHERE "ticketId" IN (SELECT id FROM "SupportTicket" WHERE "requesterId" IN ('$BID','$LID'));
DELETE FROM "SupportTicket" WHERE "requesterId" IN ('$BID','$LID');
DELETE FROM "ScoreEvent" WHERE "userId" IN ('$BID','$LID');
DELETE FROM analytics.fraud_signal WHERE pattern LIKE 'CHAT_FUITE%';
DELETE FROM "Notification" WHERE "userId" IN ('$BID','$LID','$ADMIN_ID') AND template LIKE 'SUPPORT%';
DELETE FROM "Notification" WHERE "userId" IN ('$BID','$LID');
DELETE FROM "KycDocument" WHERE "userId" IN ('$BID','$LID');
DELETE FROM "MobileMoneyAccount" WHERE "userId" IN ('$BID','$LID');
DELETE FROM "Listing" WHERE id='$LISTING';
DELETE FROM "AuditLog" WHERE "actorId" IN ('$BID','$LID');
DELETE FROM "RefreshToken" WHERE "userId" IN ('$BID','$LID');
DELETE FROM "User" WHERE id IN ('$BID','$LID');
SQL
echo "  nettoyage effectué"
fi

echo
echo "==================  $pass OK / $fail FAIL  =================="
[ "$fail" -eq 0 ]
