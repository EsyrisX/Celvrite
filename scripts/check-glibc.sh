#!/bin/sh
# E3 (0.1.1) : version de glibc exigée par les paquets Linux de Celvrite.
#
#   sh scripts/check-glibc.sh <glibc max> <paquet ou dossier>...
#   sh scripts/check-glibc.sh 2.35 Celvrite_0.1.1_amd64.deb Celvrite_0.1.1_amd64.AppImage
#
# Chaque paquet (.deb, .rpm, .AppImage) est extrait dans un dossier temporaire ; pour
# chaque fichier ELF qu'il contient (programme celvrite, et bibliothèques embarquées par
# l'AppImage), on lit les versions GLIBC_x.y demandées (`readelf -V`). Les références
# marquées WEAK sont ignorées : le chargeur ne les exige pas (la bibliothèque standard
# de Rust en utilise pour des fonctions récentes facultatives, comme pidfd_spawnp).
# La plus haute version restante est la glibc minimale du paquet. Échec si elle
# dépasse <glibc max>. Résultat ajouté au résumé du job GitHub s'il existe.
#
# Outils : readelf (binutils), file, dpkg-deb (.deb), bsdtar (.rpm, libarchive-tools).
set -eu

if [ "$#" -lt 2 ]; then
  echo "usage : sh scripts/check-glibc.sh <glibc max> <paquet ou dossier>..." >&2
  exit 2
fi
max="$1"
shift

# Plus haute version GLIBC_ exigée (hors WEAK) par les ELF d'un dossier ; vide si aucune.
glibc_of_dir() {
  find "$1" -type f | while IFS= read -r f; do
    file -b "$f" | grep -q '^ELF' || continue
    readelf -V --wide "$f" 2>/dev/null |
      awk '/Name: GLIBC_/ && !/Flags: WEAK/ {
        for (i = 1; i <= NF; i++) if ($i ~ /^GLIBC_[0-9.]+$/) print substr($i, 7)
      }'
  done | sort -uV | tail -n 1
}

# Vrai si la version $1 est au plus $2.
version_le() {
  [ "$(printf '%s\n%s\n' "$1" "$2" | sort -V | tail -n 1)" = "$2" ]
}

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
status=0
overall=""

for pkg in "$@"; do
  dir="$work/$(basename "$pkg")"
  mkdir -p "$dir"
  case "$pkg" in
    *.deb) dpkg-deb -x "$pkg" "$dir" ;;
    *.rpm) bsdtar -xf "$pkg" -C "$dir" ;;
    *.AppImage)
      cp "$pkg" "$dir/app.AppImage"
      chmod +x "$dir/app.AppImage"
      (cd "$dir" && ./app.AppImage --appimage-extract > /dev/null)
      rm "$dir/app.AppImage"
      ;;
    *)
      if [ -d "$pkg" ]; then
        dir="$pkg"
      else
        mkdir -p "$dir/f" && cp "$pkg" "$dir/f/"
      fi
      ;;
  esac
  found="$(glibc_of_dir "$dir")"
  if [ -z "$found" ]; then
    echo "::error::$(basename "$pkg") : aucune référence à glibc trouvée"
    status=1
    continue
  fi
  echo "$(basename "$pkg") : glibc $found au minimum"
  if ! version_le "$found" "$max"; then
    echo "::error::$(basename "$pkg") exige glibc $found, plus que $max"
    status=1
  fi
  if [ -z "$overall" ] || ! version_le "$found" "$overall"; then overall="$found"; fi
done

echo "glibc minimale des paquets : $overall (limite : $max)"
if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
  echo "Paquets Linux : glibc $overall au minimum (limite $max)." >> "$GITHUB_STEP_SUMMARY"
fi
exit "$status"
