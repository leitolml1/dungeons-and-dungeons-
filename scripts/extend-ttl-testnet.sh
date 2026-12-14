#!/usr/bin/env bash
# Keeps the Testnet deployment alive: Soroban archives a contract instance (and
# its wasm) once its TTL runs out, which would break the demo for judges.
# Extending is permissionless, so any funded Testnet identity can run this.
#
# Usage:  bash scripts/extend-ttl-testnet.sh            (90 days, "dungeon-deployer")
#         DAYS=30 SOURCE=my-key bash scripts/extend-ttl-testnet.sh
set -euo pipefail

cd "$(dirname "$0")/.."
NETWORK="testnet"
SOURCE="${SOURCE:-dungeon-deployer}"
DAYS="${DAYS:-90}"
LEDGERS=$((DAYS * 17280))
DEPLOYMENTS="frontend/src/stellar/deployments.testnet.json"

extend () {
  local label="$1"
  shift
  echo "==> $label"
  stellar contract extend "$@" \
    --ledgers-to-extend "$LEDGERS" \
    --source-account "$SOURCE" --network "$NETWORK"
}

id_of () {
  node -p "require('./$DEPLOYMENTS').$1"
}

extend "DungeonVault instance" --id "$(id_of vault)"
extend "DungeonReferee instance" --id "$(id_of referee)"
extend "tUSDC instance" --id "$(id_of tokens.tUSDC)"
extend "tUSDT0 instance" --id "$(id_of tokens.tUSDT0)"
extend "DungeonVault code" --wasm wasm/dungeon_vault.wasm
extend "DungeonReferee code" --wasm wasm/dungeon_referee.wasm
extend "TestToken code" --wasm wasm/test_token.wasm
