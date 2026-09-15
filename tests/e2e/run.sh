#!/usr/bin/env bash
#
# Lance la suite E2E contre une stack monbail en cours d'exécution
# (`docker compose up -d` + un premier `pnpm --filter @monbail/api db:seed`).
#
# Usage :
#   tests/e2e/run.sh                       # toute la suite, dans l'ordre des jalons
#   tests/e2e/run.sh m6-sequestre m7-chat  # un sous-ensemble
#
# Entre chaque script, la base est ré-ensemencée (`db:seed`) pour éviter que les
# données créées par l'un ne faussent les agrégats d'un autre (baromètre…).
# Désactivable avec E2E_RESEED=0.
#
# Variables respectées par les scripts : API (http://localhost:3001/api),
# WS (http://localhost:3001), WEBHOOK_SECRET (dev_payment_webhook_secret_16plus).

set -u
cd "$(dirname "$0")/../.."

# Suites tenues à jour et vertes. `m5-security` en dernier : elle sature
# volontairement la limitation de débit et pose des verrous anti-bruteforce
# (par IP — or tout tourne sur la même IP en test), ce qui peut faire échouer
# les inscriptions des scripts suivants.
# Toutes les suites sont tenues à jour et vertes (m2/m3/m4a réalignées sur le
# schéma d'annonce courant au jalon M22).
GREEN=(m2 m3 m4a m6-sequestre m21-versements m24-location-vente m7-chat m8-confiance m9-monetisation m10-prix-suggere m11-services m13-mot-de-passe m14-localisation m15-courte-duree m16-formulaire-annonce m5-security)

RESEED=${E2E_RESEED:-1}
reseed() {
  [ "$RESEED" = "1" ] || return 0
  # Ensemencement dans le conteneur `api` : il a toujours le bon DATABASE_URL
  # et l'accès réseau à postgres, quel que soit l'environnement de l'hôte.
  # Repli sur le script pnpm de l'hôte si le conteneur n'est pas disponible.
  if ! docker compose exec -T api node_modules/.bin/tsx prisma/seed.ts >/dev/null 2>&1; then
    pnpm --filter @monbail/api db:seed >/dev/null 2>&1 || true
  fi
  # Purge les verrous de débit / bruteforce laissés par un script précédent.
  docker compose exec -T redis redis-cli flushall >/dev/null 2>&1 || true
}

if [ "${1:-}" = "--all" ]; then
  SUITE=("${GREEN[@]}")
elif [ "$#" -gt 0 ]; then
  SUITE=("$@")
else
  SUITE=("${GREEN[@]}")
fi

total_ok=0
total_ko=0
failed=()

for name in "${SUITE[@]}"; do
  script="tests/e2e/${name}.sh"
  if [ ! -f "$script" ]; then
    echo "!! script introuvable : $script"
    failed+=("$name"); total_ko=$((total_ko + 1)); continue
  fi
  reseed
  echo
  echo "########  $name  ########"
  if bash "$script"; then
    total_ok=$((total_ok + 1))
  else
    total_ko=$((total_ko + 1)); failed+=("$name")
  fi
done

echo
echo "================================================================"
echo "  Suites OK : $total_ok    Suites en échec : $total_ko"
if [ "$total_ko" -gt 0 ]; then
  echo "  Échecs : ${failed[*]}"
  exit 1
fi
echo "  Tout est vert."
