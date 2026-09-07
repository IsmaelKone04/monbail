#!/usr/bin/env bash
# Jalon M7 — chat temps réel : E2E contre la stack docker compose.
set -u
API=${API:-http://localhost:3001/api}
WS=${WS:-http://localhost:3001}
pass=0; fail=0
chk(){ if [ "$1" = "$2" ]; then echo "  OK  $3 ($1)"; pass=$((pass+1)); else echo "  FAIL $3 — attendu $2, obtenu $1"; fail=$((fail+1)); fi; }
has(){ case "$1" in *"$2"*) echo "  OK  $3"; pass=$((pass+1));; *) echo "  FAIL $3 — '$2' absent dans '$1'"; fail=$((fail+1));; esac; }
hasnt(){ case "$1" in *"$2"*) echo "  FAIL $3 — '$2' présent"; fail=$((fail+1));; *) echo "  OK  $3"; pass=$((pass+1));; esac; }
j(){ node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8"))'"$1" 2>/dev/null; }
psql(){ docker compose exec -T postgres psql -U monbail -d monbail -tAc "$1" 2>/dev/null | grep -Ev '^(INSERT|UPDATE|DELETE) ' | head -1 | tr -d '\r'; }

RND=$RANDOM
BP="+22507${RND}1$(printf '%03d' $((RND%1000)))"; BP=${BP:0:14}
LP="+22507${RND}2$(printf '%03d' $((RND%1000)))"; LP=${LP:0:14}
TP="+22507${RND}3$(printf '%03d' $((RND%1000)))"; TP=${TP:0:14}
PW=monbail123

echo "== préparation : comptes + annonce =="
# Repart d'un état propre côté verrous anti-bruteforce / limitation de débit.
docker compose exec -T redis redis-cli --scan --pattern 'throttle:*' 2>/dev/null | xargs -r docker compose exec -T redis redis-cli del >/dev/null 2>&1
docker compose exec -T redis redis-cli --scan --pattern 'login:*' 2>/dev/null | xargs -r docker compose exec -T redis redis-cli del >/dev/null 2>&1
ADMIN_TOK=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d '{"phone":"+2250700000000","password":"monbail123"}' | j '.tokens.accessToken')
has "${ADMIN_TOK:+ok}" "ok" "connexion admin"
ADMIN_ID=$(psql "SELECT id FROM \"User\" WHERE phone='+2250700000000';")

reg(){ curl -s -X POST "$API/auth/register" -H 'content-type: application/json' \
  -d "{\"phone\":\"$1\",\"password\":\"$PW\",\"fullName\":\"$2\",\"role\":\"$3\",\"acceptCGU\":true}"; }
BID=$(reg "$BP" "Bailleur M7" "PROPRIETAIRE" | j '.user.id')
LID=$(reg "$LP" "Locataire M7" "LOCATAIRE"   | j '.user.id')
TID=$(reg "$TP" "Tiers M7" "LOCATAIRE"        | j '.user.id')
has "${BID:+ok}" "ok" "inscription bailleur"
has "${LID:+ok}" "ok" "inscription locataire"

psql "UPDATE \"User\" SET \"kycStatus\"='VERIFIE' WHERE id IN ('$BID','$LID','$TID');" >/dev/null

LISTING_ID=$(psql "INSERT INTO \"Listing\" (id,\"ownerId\",titre,description,\"transactionType\",\"propertyType\",category,commune,quartier,\"adresseDeclaree\",\"surfaceM2\",\"nombrePieces\",\"loyerMensuel\",\"avanceDemandee\",\"cautionDemandee\",\"compteurCie\",status,\"verificationLevel\",\"publishedAt\",\"createdAt\",\"updatedAt\") VALUES (gen_random_uuid(),'$BID','Studio M7 chat','Studio de test pour la messagerie.','LOCATION','STUDIO','HABITATION','COCODY','Angré','Lot 7 rue du chat',30,1,100000,200000,200000,'CIE-M7-$RND','PUBLIEE','NON_VERIFIE',now(),now(),now()) RETURNING id;")
has "${LISTING_ID:+ok}" "ok" "annonce publiée (SQL)"

BT=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"$BP\",\"password\":\"$PW\"}" | j '.tokens.accessToken')
LT=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"$LP\",\"password\":\"$PW\"}" | j '.tokens.accessToken')
TT=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"$TP\",\"password\":\"$PW\"}" | j '.tokens.accessToken')

echo
echo "== ouverture de conversation =="
CONV=$(curl -s -X POST "$API/chat/conversations" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"listingId\":\"$LISTING_ID\",\"message\":\"Bonjour, le studio est-il toujours disponible ?\"}")
CID=$(printf '%s' "$CONV" | j '.id')
has "${CID:+ok}" "ok" "locataire ouvre la conversation"
chk "$(printf '%s' "$CONV" | j '.messages.length')" "1" "le premier message est enregistré"
chk "$(printf '%s' "$CONV" | j '.listingTitre')" "Studio M7 chat" "titre de l'annonce joint"

# ré-ouverture idempotente
CID2=$(curl -s -X POST "$API/chat/conversations" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"listingId\":\"$LISTING_ID\"}" | j '.id')
chk "$CID2" "$CID" "ré-ouverture = même conversation (unique par annonce+locataire)"

chk "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/chat/conversations" -H "authorization: Bearer $BT" -H 'content-type: application/json' -d "{\"listingId\":\"$LISTING_ID\"}")" "403" "le bailleur ne peut pas ouvrir de conversation sur sa propre annonce"

echo
echo "== masquage anti-fuite =="
MSG=$(curl -s -X POST "$API/chat/conversations/$CID/messages" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"body\":\"Appelle-moi vite au 07 08 09 10 11 stp\"}")
has "$(printf '%s' "$MSG" | j '.body')" "07 08 09 10 11" "l'expéditeur revoit son numéro en clair"
chk "$(printf '%s' "$MSG" | j '.masque')" "false" "pas de marqueur 'masqué' pour l'expéditeur"

BVIEW=$(curl -s "$API/chat/conversations/$CID" -H "authorization: Bearer $BT")
LAST=$(printf '%s' "$BVIEW" | node -pe 'const m=JSON.parse(require("fs").readFileSync(0,"utf8")).messages;JSON.stringify(m[m.length-1])')
has "$(printf '%s' "$LAST" | j '.body')" "[numéro masqué]" "le destinataire reçoit le numéro masqué"
chk "$(printf '%s' "$LAST" | j '.masque')" "true" "marqueur 'masqué' côté destinataire"

MID=$(printf '%s' "$LAST" | j '.id')
chk "$(psql "SELECT \"body\" LIKE '%07 08 09 10 11%' FROM \"Message\" WHERE id='$MID';")" "t" "corps original conservé en base (preuve/modération)"
chk "$(psql "SELECT suspect FROM \"Message\" WHERE id='$MID';")" "t" "message marqué suspect"
chk "$(psql "SELECT (severite>=3) FROM \"Message\" WHERE id='$MID';")" "t" "gravité >= seuil"

echo
echo "== adresse e-mail masquée =="
curl -s -X POST "$API/chat/conversations/$CID/messages" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d "{\"body\":\"sinon mon mail c est jean.kone@gmail.com\"}" >/dev/null
EVIEW=$(curl -s "$API/chat/conversations/$CID" -H "authorization: Bearer $BT" | node -pe 'const m=JSON.parse(require("fs").readFileSync(0,"utf8")).messages;m[m.length-1].body')
has "$EVIEW" "[adresse masquée]" "l'e-mail est masqué pour le destinataire"

echo
echo "== signalement anti-fraude =="
FS=$(psql "SELECT count(*) FROM analytics.fraud_signal WHERE pattern LIKE 'CHAT_FUITE_COORDONNEES%';")
chk "$([ "${FS:-0}" -ge 1 ] && echo ok)" "ok" "au moins un signalement anti-fraude chat écrit"
AN=$(psql "SELECT count(*) FROM \"Notification\" WHERE \"userId\"='$ADMIN_ID' AND template='CHAT_ALERTE_FRAUDE';")
chk "$([ "${AN:-0}" -ge 1 ] && echo ok)" "ok" "l'admin est notifié (CHAT_ALERTE_FRAUDE)"

echo
echo "== accusés de lecture =="
UNREAD_B=$(curl -s "$API/chat/conversations" -H "authorization: Bearer $BT" | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8")).find(c=>c.id==="'"$CID"'").nonLus')
chk "$([ "${UNREAD_B:-0}" -ge 1 ] && echo ok)" "ok" "le bailleur a des messages non lus"
RD=$(curl -s -X POST "$API/chat/conversations/$CID/lu" -H "authorization: Bearer $BT")
chk "$([ "$(printf '%s' "$RD" | j '.misAJour')" -ge 1 ] && echo ok)" "ok" "POST /lu marque les messages comme lus"
UNREAD_B2=$(curl -s "$API/chat/conversations" -H "authorization: Bearer $BT" | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8")).find(c=>c.id==="'"$CID"'").nonLus')
chk "$UNREAD_B2" "0" "plus de messages non lus après lecture"

echo
echo "== pagination de l'historique =="
for i in 1 2 3 4 5; do
  curl -s -X POST "$API/chat/conversations/$CID/messages" -H "authorization: Bearer $BT" -H 'content-type: application/json' -d "{\"body\":\"message de pagination numero $i\"}" >/dev/null
done
P1=$(curl -s "$API/chat/conversations/$CID?limit=3" -H "authorization: Bearer $LT")
chk "$(printf '%s' "$P1" | j '.messages.length')" "3" "page limitée à 3 messages"
chk "$(printf '%s' "$P1" | j '.aPlusAncien')" "true" "indicateur 'plus ancien disponible'"
OLDEST=$(printf '%s' "$P1" | j '.messages[0].id')
P2=$(curl -s "$API/chat/conversations/$CID?limit=3&before=$OLDEST" -H "authorization: Bearer $LT")
chk "$([ "$(printf '%s' "$P2" | j '.messages.length')" -ge 1 ] && echo ok)" "ok" "le curseur 'before' renvoie des messages plus anciens"

echo
echo "== contrôle d'accès =="
chk "$(curl -s -o /dev/null -w '%{http_code}' "$API/chat/conversations/$CID" -H "authorization: Bearer $TT")" "403" "un tiers ne voit pas la conversation"
chk "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/chat/conversations/$CID/messages" -H "authorization: Bearer $TT" -H 'content-type: application/json' -d '{"body":"coucou"}')" "403" "un tiers ne peut pas y écrire"
chk "$(curl -s -o /dev/null -w '%{http_code}' "$API/chat/conversations/$CID")" "401" "accès non authentifié refusé"
chk "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/chat/conversations/$CID/messages" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d '{"body":""}')" "400" "corps vide rejeté"

echo
echo "== WebSocket temps réel =="
WS_RESULT=$(cd apps/web && node -e '
const { io } = require("socket.io-client");
const [ws, cid, btok, ltok, api] = process.argv.slice(1);
const bad = io(ws + "/chat", { path: "/socket.io", transports: ["websocket"], auth: { token: "invalide" }, reconnection: false });
let badRejected = false;
bad.on("disconnect", () => { badRejected = true; });
bad.on("connect_error", () => { badRejected = true; });

const sock = io(ws + "/chat", { path: "/socket.io", transports: ["websocket"], auth: { token: btok }, reconnection: false });
let got = null;
sock.on("connect", () => {
  sock.emit("conversation:join", { conversationId: cid }, () => {
    fetch(api + "/chat/conversations/" + cid + "/messages", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer " + ltok },
      body: JSON.stringify({ body: "message temps reel au 06 06 06 06 06" }),
    });
  });
});
sock.on("message:new", (m) => { if (!got) got = m; });
setTimeout(() => {
  console.log(JSON.stringify({
    connected: sock.connected,
    badRejected,
    received: !!got,
    masked: got && got.body.includes("[numéro masqué]"),
  }));
  process.exit(0);
}, 4000);
' "$WS" "$CID" "$BT" "$LT" "$API")
chk "$(printf '%s' "$WS_RESULT" | j '.connected')" "true" "socket authentifié connecté (namespace /chat)"
chk "$(printf '%s' "$WS_RESULT" | j '.badRejected')" "true" "socket au jeton invalide rejeté"
chk "$(printf '%s' "$WS_RESULT" | j '.received')" "true" "message:new reçu en temps réel"
chk "$(printf '%s' "$WS_RESULT" | j '.masked')" "true" "le message temps réel est masqué pour le destinataire"

echo
echo "== nettoyage =="
if [ -n "${CID:-}" ] && [ -n "${BID:-}" ]; then
docker compose exec -T postgres psql -U monbail -d monbail >/dev/null 2>&1 <<SQL
DELETE FROM "Message" WHERE "conversationId" IN (SELECT id FROM "Conversation" WHERE "listingId"='$LISTING_ID');
DELETE FROM "Conversation" WHERE "listingId"='$LISTING_ID';
DELETE FROM analytics.fraud_signal WHERE pattern LIKE 'CHAT_FUITE_COORDONNEES%';
DELETE FROM "Notification" WHERE template IN ('CHAT_ALERTE_FRAUDE','CHAT_NOUVEAU_MESSAGE');
DELETE FROM "Listing" WHERE id='$LISTING_ID';
DELETE FROM "AuditLog" WHERE "actorId" IN ('$BID','$LID','$TID');
DELETE FROM "RefreshToken" WHERE "userId" IN ('$BID','$LID','$TID');
DELETE FROM "User" WHERE id IN ('$BID','$LID','$TID');
SQL
echo "  nettoyage effectué"
fi

echo
echo "==================  $pass OK / $fail FAIL  =================="
[ "$fail" -eq 0 ]
