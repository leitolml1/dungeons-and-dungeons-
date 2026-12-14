#!/usr/bin/env bash
# Deploys DungeonReferee, DungeonVault + two faucet tokens (tUSDC, tUSDT0) to Stellar Testnet and
# writes their ids to frontend/src/stellar/deployments.testnet.json.
#
# Usage:  bash scripts/deploy-testnet.sh            (identity "dungeon-deployer")
#         SOURCE=my-key bash scripts/deploy-testnet.sh
#         VAULT_ONLY=1 bash scripts/deploy-testnet.sh   (new referee + vault, keep the faucet tokens)
set -euo pipefail

cd "$(dirname "$0")/.."
NETWORK="testnet"
SOURCE="${SOURCE:-dungeon-deployer}"
VAULT_ONLY="${VAULT_ONLY:-0}"
OUT_DIR="wasm"
DEPLOYMENTS="frontend/src/stellar/deployments.testnet.json"

echo "==> Identity: $SOURCE"
if ! stellar keys address "$SOURCE" >/dev/null 2>&1; then
  stellar keys generate "$SOURCE" --network "$NETWORK" --fund
else
  stellar keys fund "$SOURCE" --network "$NETWORK" >/dev/null 2>&1 || true
fi
ADMIN="$(stellar keys address "$SOURCE")"
echo "    $ADMIN"

echo "==> Building contracts"
stellar contract build --out-dir "$OUT_DIR"

deploy_token () {
  local alias="$1" name="$2" symbol="$3"
  stellar contract deploy \
    --wasm "$OUT_DIR/test_token.wasm" \
    --source "$SOURCE" --network "$NETWORK" --alias "$alias" \
    -- --admin "$ADMIN" --name "$name" --symbol "$symbol" --decimals 7
}

echo "==> Deploying DungeonReferee"
REFEREE_ID="$(stellar contract deploy --wasm "$OUT_DIR/dungeon_referee.wasm" \
  --source "$SOURCE" --network "$NETWORK" --alias dungeon-referee)"
echo "    $REFEREE_ID"

echo "==> Deploying DungeonVault"
VAULT_ID="$(stellar contract deploy --wasm "$OUT_DIR/dungeon_vault.wasm" \
  --source "$SOURCE" --network "$NETWORK" --alias dungeon-vault -- --referee "$REFEREE_ID")"
echo "    $VAULT_ID"

if [ "$VAULT_ONLY" = "1" ] && [ -f "$DEPLOYMENTS" ]; then
  echo "==> Keeping the faucet tokens from $DEPLOYMENTS"
  TUSDC_ID="$(node -p "require('./$DEPLOYMENTS').tokens.tUSDC")"
  TUSDT0_ID="$(node -p "require('./$DEPLOYMENTS').tokens.tUSDT0")"
  echo "    tUSDC  $TUSDC_ID"
  echo "    tUSDT0 $TUSDT0_ID"
else
  echo "==> Deploying tUSDC"
  TUSDC_ID="$(deploy_token tusdc 'Test USD Coin' tUSDC)"
  echo "    $TUSDC_ID"

  echo "==> Deploying tUSDT0"
  TUSDT0_ID="$(deploy_token tusdt0 'Test USDT0' tUSDT0)"
  echo "    $TUSDT0_ID"
fi

cat > "$DEPLOYMENTS" <<JSON
{
  "network": "testnet",
  "rpcUrl": "https://soroban-testnet.stellar.org",
  "networkPassphrase": "Test SDF Network ; September 2015",
  "deployer": "$ADMIN",
  "deployedAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "vault": "$VAULT_ID",
  "referee": "$REFEREE_ID",
  "tokens": {
    "tUSDC": "$TUSDC_ID",
    "tUSDT0": "$TUSDT0_ID"
  }
}
JSON
echo "==> Wrote $DEPLOYMENTS"
