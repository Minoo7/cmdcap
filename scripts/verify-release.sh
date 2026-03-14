#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

required_paths=(
  "${ROOT_DIR}/bin"
  "${ROOT_DIR}/fish"
  "${ROOT_DIR}/README.md"
  "${ROOT_DIR}/LICENSE"
  "${ROOT_DIR}/CHANGELOG.md"
)

missing=0
for path in "${required_paths[@]}"; do
  if [[ ! -e "${path}" ]]; then
    printf 'Missing required path: %s\n' "${path}"
    missing=1
  fi
done

if [[ "${missing}" -ne 0 ]]; then
  exit 1
fi

printf 'Release inputs are present.\n'
printf 'To package and checksum locally, run:\n'
printf '  TAG=vX.Y.Z\n'
printf '  tar -czf "lastout-${TAG}.tar.gz" -C "%s" bin fish README.md LICENSE CHANGELOG.md\n' "${ROOT_DIR}"
printf '  shasum -a 256 "lastout-${TAG}.tar.gz" > checksums.txt\n'
