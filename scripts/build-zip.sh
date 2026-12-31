#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PLUGIN_DIR="stg-toolkit"
DIST_DIR="${REPO_ROOT}/dist"
OUT_ZIP="${DIST_DIR}/stg-toolkit.zip"

if [ ! -d "${REPO_ROOT}/${PLUGIN_DIR}" ]; then
	echo "Error: ${REPO_ROOT}/${PLUGIN_DIR} directory not found." >&2
	exit 1
fi

mkdir -p "${DIST_DIR}"
rm -f "${OUT_ZIP}"

(
	cd "${REPO_ROOT}"
	zip -r "${OUT_ZIP}" "${PLUGIN_DIR}" \
		-x "${PLUGIN_DIR}/.DS_Store" \
		-x "${PLUGIN_DIR}/*/.DS_Store" \
		-x "*.DS_Store" \
		-x "*.log" \
		-x "*.bak" \
		-x "*.tmp" \
		-x "*.swp" \
		-x "*/.git/*" \
		-x "*/.gitignore" \
		-x "*/tests/*" \
		-x "*/docs/*" \
		-x "*/node_modules/*" \
		-x "*/composer.json" \
		-x "*/composer.lock" \
		-x "*/package.json" \
		-x "*/package-lock.json" \
		-x "*/phpcs.xml*" \
		-x "*/phpunit.xml*"
)

echo "Built ${OUT_ZIP}"
