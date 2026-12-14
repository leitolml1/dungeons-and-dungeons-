# ⚔ Stellar Dungeon: Winner Takes All

> **Stellar Hacks: Full Orbit 2026** · 3D tactical dungeon crawler · 2–4 players · USDC / USDT0 stakes on Stellar · no game server.

Every match is a **descent through 1–5 dungeon floors**. Each floor is a procedurally generated, roguelike-style level of rooms and doors, with a new layout for every on-chain seed.
The maps come from a **seed fixed on-chain by the Soroban contract** when the match starts,
so every client builds the exact same dungeon. Heroes fight their way down:
* every floor is a random maze under a **fog of war**, with a **guardian boss** hiding in its deepest lair;
* from the second floor on, **champions** (mini-bosses) hold elite rooms;
* chests and drops hold **potions, relics, weapons and armour**.

Slaying a guardian opens the stairs, and the **Lich King** waits on the last floor.
The match ends when the Lich falls or the round limit runs out. Each player then posts their score plus the **SHA-256 hash of the full action log**,
and the `DungeonVault` contract sends **100 % of the pool** to the winner.

*(The in-game UI is available in Spanish and English.)*

## 🗓 Before / during Full Orbit

The submission window opened on **2026-12-14**. This project already existed, so only the work after the baseline commit counts as hackathon work.

**Before** (commit `8c229b5`, *pre-hackathon baseline*): the playable 3D game with bots and P2P, the first `DungeonVault` contract with one-signature entry and automatic payout, the Spanish/English interface, sound, unit tests and CI.

**During** (`git log 8c229b5..` lists every change):

* The floor generator ported to an integer-only Rust crate (`contracts/dungeon-engine`), the first half of an on-chain referee. Fixtures written by the TypeScript engine keep the two identical.
* A probe contract measuring what the engine costs on-chain (`contracts/engine-probe`).
* The Testnet tokens now renew their own lifetime, plus `npm run ttl:testnet` for the deployed contracts.

---

## 🧑‍⚖️ Judge quick start (≈3 minutes)

```bash
npm install
npm run dev          # → http://localhost:5173
```

1. Pick **🤖 vs AI Bot** → **⚡ Wallet rápida de Testnet** (a burner Testnet account funded by Friendbot — no extension needed)
   or **🔐 Conectar wallet** (Varial/Freighter, xBull, Albedo… via Stellar Wallets Kit; MetaMask's Stellar connector is Mainnet-only).
2. Choose a hero, a stake (1 / 5 / 10) and the depth (1–5 floors), then press **⚔ Apostar**. The app then does five things:
   requests test tokens from the faucet, creates the room, deposits your entry,
   seats the bot (its own on-chain account), and starts the match on-chain.
3. Play by clicking the highlighted tiles:
   * **cyan** to move;
   * **red** to attack;
   * **yellow** to open chests;
   * **amber** to grab an item;
   * **purple** to take the stairs;
   * ✦ for your class ability.

   Click a potion in your belt to use it (1 AP).
4. At the end the app submits both results, the contract picks the winner and `claim_prize` pays the pool.
   Every transaction links to **stellar.expert**. Press **🔁 Verificar replay** to re-simulate the match from seed + log.

No wallet at all? **🎯 Práctica** runs the same engine fully offline.

Want to see the whole on-chain flow from the terminal?

```bash
npm run bot              # two AI bots play a 3-floor raid on Testnet and print every tx hash
npm run bot -- 4 10 5    # four bots, 10 tUSDC entry, all 5 floors
```

### Funding a wallet on Testnet

| What | Where |
| --- | --- |
| Testnet XLM (fees) | Friendbot `https://friendbot.stellar.org/?addr=<YOUR_G_ADDRESS>` · or [Stellar Lab → Fund account](https://lab.stellar.org/account/fund) (Testnet selected) · or the *Fund with Friendbot* button in Varial/Freighter (network set to Testnet). The app also calls Friendbot automatically. |
| tUSDC / tUSDT0 (stakes) | the **🚰 Faucet +100** button in the menu (calls the token contract's `faucet`); the app also tops you up before a match. |

## 🔀 Testnet ↔ Mainnet

The menu has a **🧪 Testnet / 💵 Mainnet** switch (remembered per browser; switching reloads the app).

| | Testnet | Mainnet |
| --- | --- | --- |
| Stake token | tUSDC / tUSDT0 (our SEP-41 test tokens with faucet) | **Circle USDC** SAC `CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75` (+ USDT0 when `USDT0_CONTRACT_ID` is set) |
| Wallets | Varial/Freighter, xBull, Albedo, Lobstr… + quick burner wallet | same + MetaMask; no burner wallet |
| Modes | vs AI Bot, P2P, practice | P2P, practice (bots would need real money) |
| RPC | `soroban-testnet.stellar.org` | `mainnet.sorobanrpc.com` (override with `VITE_MAINNET_RPC_URL`) |

Mainnet stays disabled until the vault is deployed there — it costs a few real XLM, so it is a manual step:

```bash
stellar keys add my-mainnet-key --secret-key     # an account that holds XLM on Mainnet
SOURCE=my-mainnet-key npm run deploy:mainnet      # writes frontend/src/stellar/deployments.mainnet.json
```

> ⚠️ Read the trust model below before running real-money matches: scores are self-reported in this hackathon version.

---

## 🌐 Testnet deployment

| Contract | ID |
| --- | --- |
| **DungeonVault** | [`CC3SHZWIHF3K4I7BNBAAA4E3MO4JL3WJME2IONCDGTSSXJFSLIAXNMRL`](https://stellar.expert/explorer/testnet/contract/CC3SHZWIHF3K4I7BNBAAA4E3MO4JL3WJME2IONCDGTSSXJFSLIAXNMRL) |
| tUSDC (SEP-41 test token + faucet) | [`CDVKVGHE26AKEBP4OTZWDH46LUN6AZBXC4XKKRCUHFF46GUFCGHOP4U6`](https://stellar.expert/explorer/testnet/contract/CDVKVGHE26AKEBP4OTZWDH46LUN6AZBXC4XKKRCUHFF46GUFCGHOP4U6) |
| tUSDT0 (SEP-41 test token + faucet) | [`CCFZL36J253BM56SNC6Y2IY3QQYIXANKEUPDUVF4AG5FND4O2X2W2ZCD`](https://stellar.expert/explorer/testnet/contract/CCFZL36J253BM56SNC6Y2IY3QQYIXANKEUPDUVF4AG5FND4O2X2W2ZCD) |

The vault accepts **any** SEP-41 / Stellar Asset Contract, so on Mainnet it is pointed at the real USDC or USDT0 SAC.
The test tokens only exist so anyone can get stake money instantly (`faucet`: 100 tokens, rate-limited per address).

### Example transactions

Match **#1** on the current vault was played by `npm run bot`: 2 bots, 5 tUSDC each, **3 floors**.
The Lich King fell in round 58 of 70, and the final score was 6326 to 5912.

| Step | Transaction |
| --- | --- |
| `create_match` (floors = 3) | [`407409ca…`](https://stellar.expert/explorer/testnet/tx/407409ca7f676bb32042e7ffa962cfe48f53d05c64ad9ffe3aa214f6e94b20f1) |
| `join_match` (Espadachín) | [`522bcde9…`](https://stellar.expert/explorer/testnet/tx/522bcde983684e784e17f39fd3e513ac1c9ed404af6dba46550ba8624b931c13) |
| `join_match` (Mago) | [`c5d10169…`](https://stellar.expert/explorer/testnet/tx/c5d10169014a77e8044271af32666700fcf586c7432154ac242a48032fc93981) |
| `start_match` (seed `11400714039957673689`) | [`f2dd2c78…`](https://stellar.expert/explorer/testnet/tx/f2dd2c7847c07afd5febab575f71b46f8dc1ca6fff45b94ef07d89c54b8da846) |
| `submit_result` 6326 | [`9fea273b…`](https://stellar.expert/explorer/testnet/tx/9fea273bcc00a85f55cf52f070ac5124c2463b360a4ae1e77fc0373d44273f45) |
| `submit_result` 5912 | [`d5b83c01…`](https://stellar.expert/explorer/testnet/tx/d5b83c01ab7f8bc916b4e82b7899757ff3239ce560a1a63d9072f25d7705192e) |
| `claim_prize` 10 tUSDC → winner | [`8e700b8d…`](https://stellar.expert/explorer/testnet/tx/8e700b8d35805ff203f578859c097f24f11cfee4dc551bce908469347fd336e3) |

Earlier matches ran on the first, single-floor vault `CAKQS4…C2YG`:

| Match | How it was played | Transactions |
| --- | --- | --- |
| #1 | `npm run bot` | `claim_prize` [`e79c4345…`](https://stellar.expert/explorer/testnet/tx/e79c4345a2e85d1883ddf422cfd084ce9017a7470416068f146787bccafcb249) |
| #2 | browser, human vs AI bot | `claim_prize` [`3105a580…`](https://stellar.expert/explorer/testnet/tx/3105a5807296f78554fe3da26c0345b1e0093cbbaa58d71d9827a9fdab377722) |
| #3 | browser, P2P | `start_match` [`cc1726ff…`](https://stellar.expert/explorer/testnet/tx/cc1726ff9d081a5d31b904511ed18f1f456094fc4408e042d964322fbeb4efb7) · `claim_prize` [`fc667b12…`](https://stellar.expert/explorer/testnet/tx/fc667b120210a60dd4eda366e9fc7da96a61861e517a6a4f252b46f80d3a0c19) |
| #4 | `npm run bot`, rooms and doors | `start_match` [`eea9c865…`](https://stellar.expert/explorer/testnet/tx/eea9c8650c0a830889d222b5c285262f1aa11f5e2a9637671ab4b97499bc2efb) · `claim_prize` [`5ed82160…`](https://stellar.expert/explorer/testnet/tx/5ed82160accd774fc8149fca9efefef6bdaa45ded7de9552ac547a04d221e715) |

> Those four replay only with the `core/` version they were played on: matches #1–#3 used the open 12×12 board, and #4 used the one-floor rooms-and-doors generator.

<!-- Paste more Contract IDs / tx hashes here after redeploying with `npm run deploy:testnet`. -->

---

## 🏗 Architecture

```mermaid
flowchart LR
  subgraph Browser["Each player's browser"]
    UI["React 19 UI<br/>HUD · Lobby · Victory"] --> Store["Zustand store"]
    Scene["React Three Fiber<br/>diorama scene"] --> Store
    Store --> Engine["core/ (pure TS)<br/>prng · dungeonGen · combatEngine · botAI"]
    Store --> Stellar["stellar/<br/>wallet · contractClient · p2pSync"]
  end
  Stellar -- "Stellar Wallets Kit<br/>(Varial/Freighter, MetaMask…)" --> Wallet[(Wallet)]
  Stellar -- "Soroban RPC" --> Vault["DungeonVault<br/>(Soroban / Rust)"]
  Vault -- "SEP-41 transfer" --> Token["USDC / USDT0<br/>(tUSDC / tUSDT0 on Testnet)"]
  Stellar <-- "WebRTC (PeerJS)<br/>ordered action stream" --> Peers["Other players"]
```

| Layer | Path | Notes |
| --- | --- | --- |
| Smart contract | `contracts/dungeon-vault` | Escrow, seed, depth, results, payout. 15 unit tests. |
| Test token | `contracts/test-token` | Minimal SEP-41 token with a public faucet. 2 unit tests. |
| Deterministic engine | `frontend/src/core` | **No React / Three imports.** Same seed + same actions ⇒ same match, bit-for-bit. |
| 3D scene | `frontend/src/components/3d` | Procedural low-poly heroes, 6 monster and 5 boss models, 5 floor themes, optional `.glb` override, bloom, animation queues. Loaded as its own chunk (see *Performance*). |
| UI | `frontend/src/components/ui` | Lobby, class selector, HUD, combat log, victory & settlement. |
| Stellar integration | `frontend/src/stellar` | Wallets Kit + burner wallets, typed contract wrapper, PeerJS rooms. |
| State | `frontend/src/store` | Zustand: match lifecycle, action pipeline, bots, P2P relay, settlement. |

### Why it needs no game server

* **Seed on-chain.** `start_match` computes `seed = timestamp ⊕ rotl(sequence, 17)` (mixed with the match id). Nobody can pick the map.
* **Deterministic engine.** Map generation, damage variance and crits all come from Mulberry32 states stored in the game state; `applyAction` is a pure reducer.
* **Ordered action stream.** Only the player whose turn it is can act; actions travel over WebRTC (star topology, the room creator relays). Every client applies them in the same order.
* **Replay commitment.** At the end every player posts `actions_hash = SHA-256(seed | canonical action log)`. Matching hashes prove all clients saw the same match; anybody can re-run `replay(seed, players, log)` to audit a score (the **Verificar replay** button does exactly that).

---

## 📜 DungeonVault contract

| Function | Auth | What it does |
| --- | --- | --- |
| `create_match(creator, token, entry_fee, max_players, floors) → u64` | creator | Opens a room (2–4 players, fee > 0, 1–5 floors). |
| `join_match(player, match_id, class_id)` | player | Transfers `entry_fee` into the vault (SEP-41 `transfer`). |
| `start_match(caller, match_id) → u64` | creator or seated player | Needs ≥ 2 players. Fixes the seed, emits `match_started`. |
| `submit_result(player, match_id, score, actions_hash)` | player | Records score + hash. The last submission decides the winner. |
| `claim_prize(match_id) → i128` | anyone | Pays `entry_fee × players` to the winner, exactly once. |
| `cancel_match(creator, match_id)` | creator | Refunds everybody while the room is still waiting. |
| `force_finish(match_id)` | anyone | After 360 ledgers per floor (~30 min per floor): settles among submitted scores, or refunds if none. |
| `get_match`, `get_players`, `next_match_id` | — | Read-only queries. |

Safety: checks-effects-interactions ordering, double-claim guard, typed `contracterror`s, TTL extension on every write,
ties resolved by submission order (whoever posted the score first wins), `#[contractevent]` events for indexers.

---

## 🎮 Game rules

* **Stakes**: whoever creates the match picks the entry stake (**1, 5 or 10 USD** in USDC or USDT0). It is written into the contract by `create_match`; every player who joins sees that stake (creator, amount, seats, pot) before paying it with `join_match`. Winner takes the whole pot.

* **Depth**: the creator also picks how deep the raid goes, from **1 to 5 floors**.
  `create_match` stores it on-chain and it is part of the replay input.
  The round limit grows with depth: `32 + 30 × (floors − 1)`, which gives 32, 62, 92, 122 or 152 rounds.
* **Floors**: each floor is grown on a 7×7 grid of 3×3 rooms joined by doors (29×29 tiles), in the style of classic roguelikes such as *The Binding of Isaac*.
  It is generated algorithmically from the on-chain seed and the floor number, with no AI and no server, so every client builds the same floor:
  1. The **start room** sits on a random cell. Rooms grow out of it breadth-first: each neighbour is added on a coin flip, and only if it would touch a single existing room.
     That rule gives branching, tree-like floors full of corridors and dead ends, with a different shape on every seed.
  2. The **guardian's lair** (a 2×2 arena behind a single door) is attached to the dead end **farthest from the start**. Nobody knows where it is until someone finds it.
  3. Other dead ends become **treasure rooms**, each with a relic on a pedestal and a chest.
     One room may swell into a big 2×2 hall, some neighbours fuse into long halls, and a few extra doors create loops.
  4. From the second floor on, the lair's antechamber (and on deeper floors the big hall) is an **elite room** (★ on the map) guarded by a **champion**.
     Champions have 2.6× HP and drop better gear.
  5. Monsters, chests and spike traps are scattered over the other rooms. Rooms farther from the start hold more of them.
  6. Every hero starts in the **same room**, so the race is fair however the floor turns out.
* **Fog of war**: only rooms a hero has entered are visible. Everything else is covered by drifting mist that clears room by room as the party explores.
  The minimap outlines rooms seen through an open door, and shows a ☠ once the lair is in sight.

| Floor | Theme | Guardian | Guardian skill |
| --- | --- | --- | --- |
| 1 | Criptas Olvidadas | Caballero Osario | Every 2 rounds, hits every hero next to it |
| 2 | Catacumbas Musgosas | Reina Araña | Every 3 rounds, hatches 2 spiderlings |
| 3 | Forja Infernal | Gólem de Magma | Every 3 rounds, burns every hero within 2 tiles |
| 4 | Abismo Helado | Wyrm de Escarcha | Every 3 rounds, freezes heroes within 3 tiles (−1 AP) |
| last | Trono del Liche | **Rey Liche** | Every 3 rounds, slams heroes within 2 tiles; raises skeletons once wounded |

The last floor is always the Lich King's throne.
A 1-floor match is a straight Lich fight, and a 3-floor raid goes crypts → catacombs → throne.
Monsters get tougher with depth: +35 % HP and +25 % ATK per floor.
Guardians scale with their own floor, and the Lich with the whole raid.

* **Descending**: killing a guardian opens the **stairs** in the middle of its lair.
  The first hero to step on them earns a bonus and takes the whole party down.
  Everyone heals 25 % and starts the next floor together in its start room.
* **Items**: walking onto an item picks it up.
  Chests hold gear of the floor's tier, and champions and guardians drop one tier higher.
  Monsters drop a potion 22 % of the time.
  Anything you can't use (full belt, a duplicate relic, weaker gear) is salvaged into points.

| Kind | Items |
| --- | --- |
| **Belt** (3 slots, 1 AP to use) | 🧪 Poción de Vida: heals 40 % · 🔥 Elixir de Furia: +40 % ATK for 3 turns · 🛡️ Elixir de Piedra: +8 DEF for 3 turns · 💣 Bomba Arcana: hits every enemy within 2 tiles, ignoring DEF · ⚡ Poción de Prisa: +2 AP |
| **Relics** (passive, one of each) | 👢 Botas Aladas: +1 Mov · 🦷 Colmillo Vampírico: heals 20 % of damage dealt · 🍀 Trébol: crit chance from 12 % to 25 % · 🌵 Coraza de Espinas: reflects 30 % of melee damage · 💰 Corona del Avaro: +15 % points · 🦅 Pluma de Fénix: revives once · ❤️ Corazón de Titán: +25 max HP · ⏳ Reloj de Arena: −1 ability cooldown |
| **Gear** (Acero · Rúnico · Estelar) | Weapons: +4 / +8 / +13 ATK. Armour: +2 / +4 / +7 DEF and +10 / +20 / +35 HP. Equipped automatically when it is better, and visible on the hero model. |
| **Treasure** | 💎 Gema Estelar: points |

* **Turn**: 2 AP. Each of these costs 1 AP: move up to *Mov* tiles, attack, open an adjacent chest, or use a belt item.
  The class ability costs 2 AP and has a 3-turn cooldown.
* **Match end**: when the **Lich King** dies on the last floor, or when the round limit runs out.

| Class | HP | ATK | DEF | Mov | Ability | Passive |
| --- | :-: | :-: | :-: | :-: | --- | --- |
| ⚔️ Espadachín | 120 | 18 | 8 | 2 | **Tajo Giratorio** — 1.2× ATK to every adjacent enemy, +5 DEF until next turn | +20 % boss points |
| 🔮 Mago | 75 | 26 | 3 | 2 | **Nova Arcana** — range-3 strike ignoring DEF (basic attack range 2) | +15 % kill points |
| 🗡️ Pícaro | 90 | 21 | 5 | 3 | **Paso Sombrío** — teleport ≤3 tiles through obstacles, loots adjacent chests for free | +25 % chest points |
| 🎻 Bardo | 95 | 16 | 6 | 3 | **Acorde de Fortuna** — stuns adjacent enemies, doubles XP & points on the next turn | +15 % total if never died |

| Event | Points |
| --- | --- |
| Monster defeated | +100 × depth (+50 XP) |
| Champion (mini-boss) defeated | +260 × depth (+150 XP) |
| Guardian defeated (opens the stairs) | +350, plus 100 per floor below the first |
| First hero down the stairs | +200 × depth |
| Chest | +120 × depth, plus the item |
| 💎 Gem | +100 × depth |
| Salvaged item | +30 to +120 × depth |
| Level up | +150. Each level gives +12 HP, +3 ATK and +1 DEF; each level needs more XP than the last, up to level 10 |
| Lich King defeated | +500, plus 120 per floor above the throne; the match ends |
| Death (respawn in the start room with 50 % HP) | −200 |

*depth* is the floor multiplier: ×1 on floor 1, ×1.25 on floor 2, and so on up to ×2 on floor 5.

## ⚡ Performance

Measured in Chrome at 1024×768 with every room of a floor revealed and shadows on (median of 60 frames):

| | Before | Now |
| --- | --- | --- |
| Draw calls per frame | 500 | 175 |
| Render time per frame | 10.5 ms | 1.9 ms |
| Point lights | 9 | 1 |

How:
* **Baked models.** Each hero or monster is built from dozens of primitives.
  The parts that move together are merged into one mesh per joint, with colour, roughness and glow stored per vertex.
  A model draws in a handful of calls instead of dozens.
* **Instancing.** All terrain, doors, traps, torches and props are instanced, with one draw call per prop type.
  Hidden rooms are left out of the instance count, not drawn as transparent.
* **Cheaper lighting and shadows.** There is one point light per floor (theme-coloured), and tiny parts cast no shadow.
  The shadow map is refreshed every other frame.
* **Adaptive resolution and code splitting.** The pixel ratio drops to 1× when the frame rate dips.
  The 3D engine is a separate chunk (336 kB gzip), prefetched while you pick a hero, so the lobby loads in 264 kB gzip instead of 600 kB.

---

## 🛠 Development

Requirements: Node 20+, Rust + `wasm32v1-none` target, `stellar` CLI (v25+).

```bash
npm install
npm run dev              # frontend on :5173 (uses the deployed Testnet contracts)
npm test                 # vitest (engine) + cargo test (contracts)
npm run build            # production bundle in frontend/dist
npm run build:contracts  # stellar contract build
npm run deploy:testnet   # deploy vault + tUSDC + tUSDT0, rewrites deployments.testnet.json
VAULT_ONLY=1 npm run deploy:testnet   # redeploy only the vault, keep the faucet tokens
npm run bot              # full on-chain bot match from the CLI
```

* **P2P on one machine:** open `http://localhost:5173/` and `http://localhost:5173/?wallet=2` — the second tab gets its own quick wallet.
* **Optional 3D models:** drop KayKit / Quaternius `.glb` files in `frontend/public/models/` (see the README there). Procedural meshes are used otherwise.
* **Config:** everything is read from `frontend/src/stellar/deployments.testnet.json`; `VITE_*` variables in `frontend/.env.local` override it (see `.env.example`).

```
contracts/dungeon-vault     Soroban escrow + match registry (lib.rs, test.rs)
contracts/test-token        SEP-41 test token with faucet
frontend/src/core           prng · dungeonGen · classes · combatEngine · botAI (+ core.test.ts)
frontend/src/components/3d  GameScene · DungeonScene · BoardTiles · themes · CharacterMesh · EnemyMesh · monsters · Loot · bake · Effects · overlay
frontend/src/components/ui  LobbyModal · ClassSelector · HUD · Minimap · FloorTransition · VictoryModal
frontend/src/stellar        config · wallet · contractClient · p2pSync
frontend/src/store          useGameStore · fxStore
scripts/                    deploy-testnet.sh · run-bot-match.ts
wasm/                       built contract artifacts
```

## ⚠️ Trust model & roadmap

Scores are self-reported but **committed** together with the replay hash, so cheating is detectable by anyone holding the log.
Next steps: an on-chain dispute window where a mismatching `actions_hash` freezes the payout, posting the compressed action log
(or a ZK proof of the replay) on-chain, ELO-ranked matchmaking and seasonal tournaments with sponsored pools.

## License

MIT
