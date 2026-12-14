#!/usr/bin/env bash
# Deploys DungeonReferee and DungeonVault to Stellar MAINNET (costs a few real XLM) and writes
# frontend/src/stellar/deployments.mainnet.json. Stakes use real Circle USDC
# (its Stellar Asset Contract) and, optionally, USDT0 (USDT0_CONTRACT_ID=C...).
#
# Usage:  SOURCE=my-mainnet-key bash scripts/deploy-mainnet.sh
#   - SOURCE must be a `stellar keys` identity that already holds XLM on Mainnet
#     (create/import it with `stellar keys add my-mainnet-key --secret-key`).
set -euo pipefail

cd "$(dirname "$0")/.."
: "${SOURCE:?Set SOURCE=<stellar keys identity with XLM on Mainnet>}"
RPC_URL="${RPC_URL:-https://mainnet.sorobanrpc.com}"
PASSPHRASE="Public Global Stellar Network ; September 2015"
USDC_ISSUER="GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN" # Circle (home domain circle.com)
OUT_DIR="wasm"
DEPLOYMENTS="frontend/src/stellar/deployments.mainnet.json"
NET=(--rpc-url "$RPC_URL" --network-passphrase "$PASSPHRASE")

ADMIN="$(stellar keys address "$SOURCE")"
echo "==> Mainnet deployer: $ADMIN"
echo "    RPC: $RPC_URL"
read -r -p "Esto gasta XLM REAL de $ADMIN. Escribe DESPLEGAR para continuar: " ok
[ "$ok" = "DESPLEGAR" ] || { echo "Cancelado."; exit 1; }

echo "==> Building contracts"
stellar contract build --out-dir "$OUT_DIR"

echo "==> Deploying DungeonReferee"
REFEREE_ID="$(stellar contract deploy --wasm "$OUT_DIR/dungeon_referee.wasm" --source "$SOURCE" "${NET[@]}")"
echo "    $REFEREE_ID"

echo "==> Deploying DungeonVault"
VAULT_ID="$(stellar contract deploy --wasm "$OUT_DIR/dungeon_vault.wasm" --source "$SOURCE" "${NET[@]}" -- --referee "$REFEREE_ID")"
echo "    $VAULT_ID"

USDC_ID="$(stellar contract id asset --asset "USDC:$USDC_ISSUER" "${NET[@]}")"
USDT0_ID="${USDT0_CONTRACT_ID:-}"
echo "    USDC SAC: $USDC_ID"
[ -n "$USDT0_ID" ] && echo "    USDT0:    $USDT0_ID"

cat > "$DEPLOYMENTS" <<JSON
{
  "network": "mainnet",
  "rpcUrl": "$RPC_URL",
  "networkPassphrase": "$PASSPHRASE",
  "deployer": "$ADMIN",
  "deployedAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "vault": "$VAULT_ID",
  "referee": "$REFEREE_ID",
  "tokens": {
    "tUSDC": "$USDC_ID",
    "tUSDT0": "$USDT0_ID"
  }
}
JSON
echo "==> Wrote $DEPLOYMENTS — restart \`npm run dev\` and pick Mainnet in the menu."
