#!/usr/bin/env bash
# Jalon M15 (Lot B) — location meublée courte durée : E2E contre la stack docker compose.
# Couvre : dépôt d'annonce courte durée, devis public, demande de réservation,
# anti-chevauchement, acceptation + séquestre sans caution, paiement (webhook simulé),
# confirmation d'arrivée, libération à l'hôte, et barème d'annulation.
set -u
API=${API:-http://localhost:3001/api}
pass=0; fail=0
chk(){ if [ "$1" = "$2" ]; then echo "  OK  $3 ($1)"; pass=$((pass+1)); else echo "  FAIL $3 — attendu $2, obtenu $1"; fail=$((fail+1)); fi; }
has(){ case "$1" in *"$2"*) echo "  OK  $3"; pass=$((pass+1));; *) echo "  FAIL $3 — '$2' absent dans '$1'"; fail=$((fail+1));; esac; }
j(){ node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8"))'"$1" 2>/dev/null; }
psql(){ docker compose exec -T postgres psql -U monbail -d monbail -tAc "$1" 2>/dev/null | grep -Ev '^(INSERT|UPDATE|DELETE) ' | head -1 | tr -d '\r'; }
redis(){ docker compose exec -T redis redis-cli "$@" 2>/dev/null | tr -d '\r'; }
flush_throttle(){ redis EVAL "for _,k in ipairs(redis.call('keys','throttle:*')) do redis.call('del',k) end; return 1" 0 >/dev/null; }
wait_state(){ local i=0 s; while [ $i -lt "${5:-20}" ]; do s=$(curl -s "$1" -H "authorization: Bearer $2" | j "$3"); [ "$s" = "$4" ] && { echo "$s"; return 0; }; sleep 1; i=$((i+1)); done; echo "$s"; return 1; }

RND=$RANDOM
HP="+22507${RND}1$(printf '%03d' $((RND%1000)))"; HP=${HP:0:14}
VP="+22507${RND}2$(printf '%03d' $((RND%1000)))"; VP=${VP:0:14}
PW=monbail123

echo "== préparation : comptes hôte + voyageur =="
ADMIN_TOK=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d '{"phone":"+2250700000000","password":"monbail123"}' | j '.tokens.accessToken')
has "${ADMIN_TOK:+ok}" "ok" "connexion admin"
reg(){ curl -s -X POST "$API/auth/register" -H 'content-type: application/json' -d "{\"phone\":\"$1\",\"password\":\"$PW\",\"fullName\":\"$2\",\"role\":\"$3\",\"acceptCGU\":true}"; }
HID=$(reg "$HP" "Hote E2E" "PROPRIETAIRE" | j '.user.id')
VID=$(reg "$VP" "Voyageur E2E" "LOCATAIRE" | j '.user.id')
has "${HID:+ok}" "ok" "inscription hôte"
has "${VID:+ok}" "ok" "inscription voyageur"
psql "UPDATE \"User\" SET \"kycStatus\"='VERIFIE' WHERE id IN ('$HID','$VID');" >/dev/null
psql "INSERT INTO \"MobileMoneyAccount\" (id,\"userId\",operator,phone,\"accountName\",\"verifiedAt\",\"createdAt\") VALUES (gen_random_uuid(),'$HID','WAVE','$HP','Hote E2E',now(),now());" >/dev/null

echo "== annonce meublée courte durée (SQL) =="
mklist(){
  psql "INSERT INTO \"Listing\" (id,\"ownerId\",titre,description,\"transactionType\",\"propertyType\",category,commune,quartier,\"adresseDeclaree\",\"surfaceM2\",\"nombrePieces\",meuble,\"compteurCie\",\"tarifJournee\",\"sejourMinNuits\",\"sejourMaxNuits\",\"capaciteVoyageurs\",\"heureArriveeDebut\",\"heureArriveeFin\",\"heureDepart\",\"animauxAutorises\",\"fumeurAutorise\",\"mineursAutorises\",\"fetesAutorisees\",\"politiqueAnnulation\",status,\"verificationLevel\",\"publishedAt\",\"createdAt\",\"updatedAt\") VALUES (gen_random_uuid(),'$HID','Studio courte durée E2E $1','Studio meuble climatise pour sejour de courte duree, teste par le parcours M15.','COURTE_DUREE','STUDIO','HABITATION','MARCORY','Zone 4','Rue des tests, residence E2E',28,1,true,'CIE-CD-$RND-$1',25000,1,30,2,'14:00','21:00','11:00',false,false,true,false,'MODEREE','PUBLIEE','NON_VERIFIE',now(),now(),now()) RETURNING id;"
}
LID_A=$(mklist a); LID_B=$(mklist b)
has "${LID_A:+ok}" "ok" "annonces courte durée publiées"

flush_throttle
HT=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"$HP\",\"password\":\"$PW\"}" | j '.tokens.accessToken')
VT=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"$VP\",\"password\":\"$PW\"}" | j '.tokens.accessToken')
flush_throttle
has "${HT:+ok}" "ok" "jeton hôte"
has "${VT:+ok}" "ok" "jeton voyageur"

# Dates : arrivée dans 40 jours (pour tester le barème « > 5 jours » plus loin).
A1=$(node -e 'const d=new Date(Date.now()+40*864e5);process.stdout.write(d.toISOString().slice(0,10))')
D1=$(node -e 'const d=new Date(Date.now()+43*864e5);process.stdout.write(d.toISOString().slice(0,10))')

echo
echo "== devis public d'un séjour de 3 nuits =="
DEVIS=$(curl -s -X POST "$API/reservations/devis" -H 'content-type: application/json' -d "{\"listingId\":\"$LID_A\",\"dateArrivee\":\"$A1\",\"dateDepart\":\"$D1\"}")
chk "$(printf '%s' "$DEVIS" | j '.nbNuits')" "3" "3 nuits"
chk "$(printf '%s' "$DEVIS" | j '.montantSejour')" "75000" "montant du séjour = 25 000 × 3"
chk "$(printf '%s' "$DEVIS" | j '.fraisService')" "1500" "frais de service courte durée = 1 500"
chk "$(printf '%s' "$DEVIS" | j '.totalADeposer')" "76500" "total à déposer = séjour + frais (pas de caution)"
chk "$(printf '%s' "$DEVIS" | j '.disponible')" "true" "dates disponibles"

echo
echo "== demande de réservation → acceptation → séquestre sans caution =="
RES=$(curl -s -X POST "$API/reservations" -H "authorization: Bearer $VT" -H 'content-type: application/json' -d "{\"listingId\":\"$LID_A\",\"dateArrivee\":\"$A1\",\"dateDepart\":\"$D1\",\"nbVoyageurs\":2}")
RID=$(printf '%s' "$RES" | j '.id')
chk "$(printf '%s' "$RES" | j '.status')" "DEMANDE" "réservation créée en DEMANDE"

# le voyageur ne peut pas payer avant acceptation
chk "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/reservations/financer" -H "authorization: Bearer $VT" -H 'content-type: application/json' -d "{\"reservationId\":\"$RID\",\"operator\":\"WAVE\",\"payerPhone\":\"$VP\"}")" "409" "paiement refusé tant que la demande n'est pas acceptée"

ACC=$(curl -s -X POST "$API/reservations/decision" -H "authorization: Bearer $HT" -H 'content-type: application/json' -d "{\"reservationId\":\"$RID\",\"decision\":\"ACCEPTER\"}")
chk "$(printf '%s' "$ACC" | j '.status')" "ACCEPTEE" "hôte accepte → ACCEPTEE"
chk "$(printf '%s' "$ACC" | j '.sequestre.state')" "INITIEE" "séquestre courte durée créé en INITIEE"
chk "$(printf '%s' "$ACC" | j '.sequestre.totalADeposer')" "76500" "séquestre : total = séjour + frais, aucune caution"

echo
echo "== anti-chevauchement : dates déjà bloquées par l'acceptation =="
OVL=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/reservations" -H "authorization: Bearer $VT" -H 'content-type: application/json' -d "{\"listingId\":\"$LID_A\",\"dateArrivee\":\"$A1\",\"dateDepart\":\"$D1\",\"nbVoyageurs\":1}")
chk "$OVL" "409" "réservation chevauchante refusée (409)"
DISPO=$(curl -s "$API/reservations/annonces/$LID_A/disponibilite")
chk "$(printf '%s' "$DISPO" | j '.blocks.length')" "1" "un créneau bloqué au calendrier"
chk "$(printf '%s' "$DISPO" | j '.blocks[0].origine')" "RESERVATION" "créneau d'origine RESERVATION"

echo
echo "== paiement du séjour → webhook simulé → fonds sécurisés =="
FUND=$(curl -s -X POST "$API/reservations/financer" -H "authorization: Bearer $VT" -H 'content-type: application/json' -d "{\"reservationId\":\"$RID\",\"operator\":\"WAVE\",\"payerPhone\":\"$VP\"}")
chk "$(printf '%s' "$FUND" | j '.state')" "PAIEMENT_EN_ATTENTE" "financement → PAIEMENT_EN_ATTENTE"
SEID=$(psql "SELECT id FROM \"ReservationEscrow\" WHERE \"reservationId\"='$RID';")
ST=$(wait_state "$API/reservations/$RID" "$VT" ".status" "CONFIRMEE" 20)
chk "$ST" "CONFIRMEE" "webhook simulateur → réservation CONFIRMEE"
chk "$(curl -s "$API/reservations/$RID" -H "authorization: Bearer $VT" | j '.sequestre.state')" "FONDS_SECURISES" "séquestre → FONDS_SECURISES"
chk "$(curl -s "$API/admin/escrow/integrite" -H "authorization: Bearer $ADMIN_TOK" | j '.equilibre')" "true" "grand livre équilibré après dépôt"
chk "$(psql "SELECT count(*) FROM \"LedgerEntry\" WHERE \"reservationEscrowId\"='$SEID';")" "2" "2 écritures (PSP↔SEQUESTRE)"

echo
echo "== confirmation d'arrivée → libération à l'hôte (arrivée + 24 h) =="
psql "UPDATE \"Reservation\" SET \"dateArrivee\"=(now()-interval '1 day')::date WHERE id='$RID';" >/dev/null
ARR=$(curl -s -X POST "$API/reservations/confirmer-arrivee" -H "authorization: Bearer $VT" -H 'content-type: application/json' -d "{\"reservationId\":\"$RID\"}")
chk "$(printf '%s' "$ARR" | j '.status')" "EN_COURS" "arrivée confirmée → EN_COURS"
chk "$(printf '%s' "$ARR" | j '.sequestre.state')" "SEJOUR_EN_COURS" "séquestre → SEJOUR_EN_COURS"

psql "UPDATE \"ReservationEscrow\" SET \"liberationPrevueLe\"=now()-interval '1 hour' WHERE id='$SEID';" >/dev/null
curl -s -o /dev/null -X POST "$API/admin/reservations/relancer-liberation" -H "authorization: Bearer $ADMIN_TOK"
chk "$(curl -s "$API/reservations/$RID" -H "authorization: Bearer $VT" | j '.status')" "TERMINEE" "libération → réservation TERMINEE"
chk "$(psql "SELECT state FROM \"ReservationEscrow\" WHERE id='$SEID';")" "CLOTUREE" "séquestre → CLOTUREE"
chk "$(curl -s "$API/admin/escrow/integrite" -H "authorization: Bearer $ADMIN_TOK" | j '.equilibre')" "true" "grand livre toujours équilibré après libération"
# net hôte = 75 000 − 8% = 69 000
chk "$(psql "SELECT COALESCE(SUM(\"amountXof\"),0) FROM \"LedgerEntry\" WHERE \"reservationEscrowId\"='$SEID' AND account='HOTE' AND direction='DEBIT';")" "69000" "net hôte = séjour − commission 8%"
has "$(psql "SELECT count(*) FROM \"Payment\" WHERE \"reservationEscrowId\"='$SEID' AND purpose='LIBERATION_HOTE';")" "1" "versement à l'hôte initié"
DISPO2=$(curl -s "$API/reservations/annonces/$LID_A/disponibilite")
chk "$(printf '%s' "$DISPO2" | j '.blocks.length')" "0" "calendrier libéré après le séjour"

flush_throttle
echo
echo "== barème d'annulation (politique MODÉRÉE, > 5 jours → 100%) =="
A2=$(node -e 'const d=new Date(Date.now()+40*864e5);process.stdout.write(d.toISOString().slice(0,10))')
D2=$(node -e 'const d=new Date(Date.now()+42*864e5);process.stdout.write(d.toISOString().slice(0,10))')
R2=$(curl -s -X POST "$API/reservations" -H "authorization: Bearer $VT" -H 'content-type: application/json' -d "{\"listingId\":\"$LID_B\",\"dateArrivee\":\"$A2\",\"dateDepart\":\"$D2\",\"nbVoyageurs\":1}")
RID2=$(printf '%s' "$R2" | j '.id')
curl -s -o /dev/null -X POST "$API/reservations/decision" -H "authorization: Bearer $HT" -H 'content-type: application/json' -d "{\"reservationId\":\"$RID2\",\"decision\":\"ACCEPTER\"}"
curl -s -o /dev/null -X POST "$API/reservations/financer" -H "authorization: Bearer $VT" -H 'content-type: application/json' -d "{\"reservationId\":\"$RID2\",\"operator\":\"WAVE\",\"payerPhone\":\"$VP\"}"
SEID2=$(psql "SELECT id FROM \"ReservationEscrow\" WHERE \"reservationId\"='$RID2';")
wait_state "$API/reservations/$RID2" "$VT" ".status" "CONFIRMEE" 20 >/dev/null
APERCU=$(curl -s "$API/reservations/$RID2" -H "authorization: Bearer $VT")
chk "$(printf '%s' "$APERCU" | j '.apercuAnnulation.remboursePct')" "100" "aperçu : 100% remboursé (> 5 jours)"
CANCEL=$(curl -s -X POST "$API/reservations/annuler" -H "authorization: Bearer $VT" -H 'content-type: application/json' -d "{\"reservationId\":\"$RID2\",\"motif\":\"changement de programme\"}")
chk "$(printf '%s' "$CANCEL" | j '.status')" "ANNULEE_VOYAGEUR" "annulation voyageur enregistrée"
chk "$(psql "SELECT state FROM \"ReservationEscrow\" WHERE id='$SEID2';")" "CLOTUREE" "séquestre annulé → CLOTUREE"
chk "$(curl -s "$API/admin/escrow/integrite" -H "authorization: Bearer $ADMIN_TOK" | j '.equilibre')" "true" "grand livre équilibré après remboursement"
# séjour = 50 000 remboursé intégralement ; frais de service 1 500 conservés par monbail
chk "$(psql "SELECT COALESCE(SUM(\"amountXof\"),0) FROM \"LedgerEntry\" WHERE \"reservationEscrowId\"='$SEID2' AND account='VOYAGEUR' AND direction='DEBIT';")" "50000" "voyageur remboursé du séjour (hors frais de service)"

echo
echo "== une annonce classique n'accepte pas de réservation courte durée =="
LID_LOC=$(psql "INSERT INTO \"Listing\" (id,\"ownerId\",titre,description,\"transactionType\",\"propertyType\",category,commune,quartier,\"adresseDeclaree\",\"surfaceM2\",\"nombrePieces\",\"loyerMensuel\",\"avanceDemandee\",\"cautionDemandee\",\"compteurCie\",status,\"verificationLevel\",\"publishedAt\",\"createdAt\",\"updatedAt\") VALUES (gen_random_uuid(),'$HID','Location classique E2E','Bail classique, hors perimetre courte duree.','LOCATION','STUDIO','HABITATION','COCODY','Angre','Lot 1',30,1,120000,240000,240000,'CIE-LOC-$RND','PUBLIEE','NON_VERIFIE',now(),now(),now()) RETURNING id;")
chk "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/reservations" -H "authorization: Bearer $VT" -H 'content-type: application/json' -d "{\"listingId\":\"$LID_LOC\",\"dateArrivee\":\"$A2\",\"dateDepart\":\"$D2\",\"nbVoyageurs\":1}")" "404" "réservation sur une location classique → 404"

echo
echo "==================  $pass OK / $fail FAIL  =================="
[ "$fail" -eq 0 ]
