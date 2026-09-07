#!/usr/bin/env bash
# Jalon M11 — place de marché de services : E2E contre la stack docker compose.
set -u
API=${API:-http://localhost:3001/api}
pass=0; fail=0
chk(){ if [ "$1" = "$2" ]; then echo "  OK  $3 ($1)"; pass=$((pass+1)); else echo "  FAIL $3 — attendu $2, obtenu $1"; fail=$((fail+1)); fi; }
has(){ case "$1" in *"$2"*) echo "  OK  $3"; pass=$((pass+1));; *) echo "  FAIL $3 — '$2' absent dans '$1'"; fail=$((fail+1));; esac; }
ge(){ if [ "${1:-0}" -ge "$2" ] 2>/dev/null; then echo "  OK  $3 ($1 ≥ $2)"; pass=$((pass+1)); else echo "  FAIL $3 — ${1:-?} < $2"; fail=$((fail+1)); fi; }
j(){ node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8"))'"$1" 2>/dev/null; }
psql(){ docker compose exec -T postgres psql -U monbail -d monbail -tAc "$1" 2>/dev/null | grep -Ev '^(INSERT|UPDATE|DELETE) ' | head -1 | tr -d '\r'; }
code(){ curl -s -o /dev/null -w '%{http_code}' "$@"; }

RND=$RANDOM
LP="+22507${RND}3$(printf '%03d' $((RND%1000)))"; LP=${LP:0:14}
PW=monbail123

echo "== préparation =="
ADMIN_TOK=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d '{"phone":"+2250700000000","password":"monbail123"}' | j '.tokens.accessToken')
has "${ADMIN_TOK:+ok}" ok "connexion admin"
LID=$(curl -s -X POST "$API/auth/register" -H 'content-type: application/json' -d "{\"phone\":\"$LP\",\"password\":\"$PW\",\"fullName\":\"Locataire M11\",\"role\":\"LOCATAIRE\",\"acceptCGU\":true}" | j '.user.id')
has "${LID:+ok}" ok "inscription locataire"
LT=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d "{\"phone\":\"$LP\",\"password\":\"$PW\"}" | j '.tokens.accessToken')

echo
echo "== contenu public =="
OFF=$(curl -s "$API/services/offres")
chk "$(printf '%s' "$OFF" | j '.length')" "2" "deux services proposés"
has "$OFF" "DEMENAGEMENT" "offre déménagement présente"
PRES=$(curl -s "$API/services/prestataires?type=MENAGE")
ge "$(printf '%s' "$PRES" | j '.length')" 1 "au moins un prestataire ménage référencé (seed)"
chk "$(printf '%s' "$PRES" | j '[0].type')" "MENAGE" "filtre par type respecté"

echo
echo "== estimation déterministe (publique) =="
E1=$(curl -s -X POST "$API/services/estimation" -H 'content-type: application/json' -d '{"type":"MENAGE","surfaceM2":60,"nombrePieces":3,"menageApprofondi":true}')
chk "$(printf '%s' "$E1" | j '.taille')" "MOYEN" "gabarit MOYEN pour 60 m² / 3 pièces"
chk "$(printf '%s' "$E1" | j '.montantEstime')" "50000" "ménage approfondi : 35 000 × 1,4 → arrondi 50 000"
E2=$(curl -s -X POST "$API/services/estimation" -H 'content-type: application/json' -d '{"type":"DEMENAGEMENT","surfaceM2":120,"nombrePieces":3,"distance":"GRAND_ABIDJAN","etagesSansAscenseur":2,"emballage":true}')
chk "$(printf '%s' "$E2" | j '.montantEstime')" "260000" "déménagement grand + hors commune + étages + emballage"

echo
echo "== dépôt d'une demande =="
chk "$(code -X POST "$API/services/demandes" -H "authorization: Bearer $ADMIN_TOK" -H 'content-type: application/json' -d '{"type":"MENAGE","surfaceM2":60,"nombrePieces":3,"commune":"COCODY"}')" "403" "un admin ne peut pas déposer de demande (NonAdminGuard)"
NEW=$(curl -s -X POST "$API/services/demandes" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d '{"type":"MENAGE","surfaceM2":60,"nombrePieces":3,"commune":"COCODY","quartier":"Angré","menageApprofondi":true,"notes":"3e étage sans ascenseur"}')
RID=$(printf '%s' "$NEW" | j '.id')
has "${RID:+ok}" ok "demande créée"
has "$(printf '%s' "$NEW" | j '.reference')" "SRV-" "référence SRV- attribuée"
chk "$(printf '%s' "$NEW" | j '.montantEstime')" "50000" "estimation figée au dépôt"
chk "$(printf '%s' "$NEW" | j '.status')" "NOUVELLE" "statut initial NOUVELLE"
chk "$(printf '%s' "$NEW" | j '.noteInterne')" "null" "note interne masquée côté usager"
ge "$(curl -s "$API/services/demandes" -H "authorization: Bearer $LT" | j '.length')" 1 "la demande apparaît dans ma liste"

echo
echo "== qualification & planification (admin) =="
DEM=$(psql "SELECT id FROM \"ServiceProvider\" WHERE type='MENAGE' AND actif=true LIMIT 1;")
adm(){ curl -s -X POST "$API/admin/services/demandes/$RID" -H "authorization: Bearer $ADMIN_TOK" -H 'content-type: application/json' -d "$1"; }
chk "$(printf '%s' "$(adm '{"status":"EN_QUALIFICATION"}')" | j '.status')" "EN_QUALIFICATION" "passage en qualification"
chk "$(code -X POST "$API/admin/services/demandes/$RID" -H "authorization: Bearer $ADMIN_TOK" -H 'content-type: application/json' -d '{"status":"DEVIS_ENVOYE"}')" "400" "devis exigé avant l'envoi du devis"
R2=$(adm "{\"status\":\"DEVIS_ENVOYE\",\"montantDevis\":55000,\"prestataireId\":\"$DEM\",\"messagePrestataire\":\"Intervention possible mercredi.\"}")
chk "$(printf '%s' "$R2" | j '.montantDevis')" "55000" "devis ferme enregistré"
chk "$(printf '%s' "$R2" | j '.prestataireNom!==null')" "true" "prestataire affecté"
chk "$(code -X POST "$API/admin/services/demandes/$RID" -H "authorization: Bearer $ADMIN_TOK" -H 'content-type: application/json' -d '{"status":"PLANIFIEE"}')" "400" "date exigée avant planification"
chk "$(printf '%s' "$(adm '{"status":"PLANIFIEE","dateProgrammee":"2026-09-20"}')" | j '.status')" "PLANIFIEE" "intervention planifiée"
DET=$(curl -s "$API/services/demandes/$RID" -H "authorization: Bearer $LT")
has "$(printf '%s' "$DET" | j '.prestataireTelephone')" "+225" "téléphone du prestataire communiqué une fois planifié"
has "$(printf '%s' "$DET" | j '.messagePrestataire')" "mercredi" "message prestataire visible par l'usager"

echo
echo "== avis après réalisation =="
adm '{"status":"REALISEE"}' >/dev/null
chk "$(code -X POST "$API/services/demandes/$RID/annuler" -H "authorization: Bearer $LT")" "400" "impossible d'annuler une prestation réalisée"
AVIS=$(curl -s -X POST "$API/services/demandes/$RID/avis" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d '{"note":5,"commentaire":"Impeccable"}')
chk "$(printf '%s' "$AVIS" | j '.note')" "5" "note enregistrée"
chk "$(code -X POST "$API/services/demandes/$RID/avis" -H "authorization: Bearer $LT" -H 'content-type: application/json' -d '{"note":3}')" "400" "une seule note par prestation"
ge "$(psql "SELECT \"nbAvis\" FROM \"ServiceProvider\" WHERE id='$DEM';")" 1 "moyenne du prestataire recalculée"

echo
echo "== nettoyage =="
docker compose exec -T postgres psql -U monbail -d monbail >/dev/null 2>&1 <<SQL
DELETE FROM "ServiceRequest" WHERE "requesterId" = '$LID';
UPDATE "ServiceProvider" SET "noteMoyenne" = NULL, "nbAvis" = 0 WHERE id = '$DEM';
DELETE FROM "AuditLog" WHERE "actorId" IN ('$LID');
DELETE FROM "Notification" WHERE "userId" IN ('$LID');
DELETE FROM "RefreshToken" WHERE "userId" = '$LID';
DELETE FROM "ScoreEvent" WHERE "userId" = '$LID';
DELETE FROM "User" WHERE id = '$LID';
SQL
echo "  nettoyage effectué"

echo
echo "==================  $pass OK / $fail FAIL  =================="
[ "$fail" -eq 0 ]
