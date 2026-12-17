# ⚔ Stellar Dungeon: Winner Takes All

> **Stellar Hacks: Full Orbit 2026** · 3D tactical dungeon crawler · 2–4 players · USDC / USDT0 stakes on Stellar · no game server.

## ▶ Play it now: **https://stellar-dungeon.vercel.app**

Testnet, desktop browser, nothing to install: **⚡ Wallet rápida** creates and funds a throw-away account.

Every match is a **descent through 1–5 dungeon floors**. Each floor is a procedurally generated, roguelike-style level of rooms and doors, with a new layout for every on-chain seed.
The maps come from a **seed fixed on-chain by the Soroban contract** when the match starts,
so every client builds the exact same dungeon. Heroes fight their way down:
* every floor is a random maze under a **fog of war**, with a **guardian boss** hiding in its deepest lair;
* from the second floor on, **champions** (mini-bosses) hold elite rooms;
* chests and drops hold **potions, relics, weapons and armour**.

Slaying a guardian opens the stairs, and the **Lich King** waits on the last floor.
The match ends when the Lich falls or the round limit runs out. Each player then signs the **whole scoreboard** plus the **SHA-256 hash of the full action log**,
and the `DungeonVault` contract sends **100 % of the pool** to the winner. If the signed results differ, a **referee contract replays the whole match on-chain** and pays whoever really won.

*(The in-game UI is available in Spanish and English.)*

## 🗓 Before / during Full Orbit

The submission window opened on **2026-12-14**. This project already existed, so only the work after the baseline commit counts as hackathon work.

**Before** (commit `8c229b5`, *pre-hackathon baseline*): the playable 3D game with bots and P2P, the first `DungeonVault` contract with one-signature entry and automatic payout, the Spanish/English interface, sound, unit tests and CI.

**During** (`git log 8c229b5..` lists every change):

* The whole deterministic engine (floors, rules, monsters and the action log) ported to an integer-only Rust crate (`contracts/dungeon-engine`), for an on-chain referee. Fixtures written by the TypeScript engine keep the two identical, action by action.
* The action log is now binary and `actions_hash` commits to it, so a contract can parse and replay it. The combat maths moved to whole numbers.
* A probe contract measuring what the engine costs on-chain (`contracts/engine-probe`).
* `DungeonVault` v2: a result only pays when every player signed the same scoreboard. Different claims mark the match `Disputed`.
* `DungeonReferee` and `DungeonVault` v3: every move travels signed, and a disputed match is replayed on-chain to pay the real winner.
* Open rooms list (hidden when the host left), invite links, a refund button for abandoned rooms and a hall of fame, all read straight from the contract.
* A public build at https://stellar-dungeon.vercel.app.
* A first-match coach in the HUD, and end-to-end tests that play the game in a real browser, including a staked match on Testnet.
* Class balance measured over thousands of bot matches (`npm run balance`) and retuned in both engines; the bot also stopped wasting the Bard's ability and thinks about a third faster.
* The Testnet tokens now renew their own lifetime, plus `npm run ttl:testnet` for the deployed contracts.
* Previews before every click: the damage a blow will deal, the hero's path, and the tiles the monsters can strike next phase (`core/forecast.ts`). Tests replay thousands of real blows and monster phases against them. Also a ×2 game speed.
* Weight to the hits: hit-stop, camera shake, a low-health heartbeat, slow motion on the Lich King's fall (`store/animClock.ts`). Rivalry call-outs for lead changes, the last rounds and a weakened Lich (`store/rivalry.ts`). All presentation only: the rules and the contracts did not change.
* A "How to play" guide in the menu: five slides, with looping clips recorded from the real game (`npm run clips` stages each moment with two bots and records the 3D canvas). It opens on the first visit and can be skipped. The in-match coach gained three cards: the monsters' phase and the danger frames, the stairs, and the Lich King.
* New 3D models for every hero, monster, the chest and the dungeon props, built by Python scripts in Blender (`art/`, see its README; `npm run models` rebuilds them). They carry the same joints as the old code-built models, so the animations and the per-joint baking work unchanged, and the heroes show each weapon and armour tier. A dev-only gallery (`/?gallery`) compares them in the game's lighting.
* The submission video as code (`video/`, see its README): Remotion scenes cut from 1080p takes of the real board and from screenshots of a real staked Testnet match, with an ElevenLabs voice-over and word-timed captions, in English and Spanish.

---

## 🧑‍⚖️ Judge quick start (≈3 minutes)

```bash
npm install
npm run dev          # → http://localhost:5173
```

(Or skip both and use the [live site](https://stellar-dungeon.vercel.app).)

New to the game? The **¿Cómo se juega? / How to play** button in the menu shows the rules in five short clips.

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
   Before you click, the board shows what will happen:
   * resting on a monster shows the damage your blow will do and whether it kills;
   * resting on a tile draws the path and warns when monsters can reach you there, or when the walk crosses a trap;
   * **⚠** (or the D key) frames every tile the monsters can strike in their next phase;
   * **💥** turns camera shake and flashes on or off (it starts off when your system asks for reduced motion);
   * **×2** plays every animation, and the bots' turns, at double speed.

   Big hits freeze the board for a split second and shake the camera. The screen edges turn red, with a heartbeat, when your hero is low. The Lich King falls in slow motion.
   A banner calls out who takes the lead, the last rounds, and when the Lich is weak enough to finish.
4. At the end the app submits both signed scoreboards and the contract pays the winner in the same call.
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

> ⚠️ Read the trust model below before running real-money matches.

---

## 🌐 Testnet deployment

| Contract | ID |
| --- | --- |
| **DungeonVault** | [`CAYSSEQ2T7OSXCV2ORMOIA7VF5ZN3ISXPINS2SJT2OHWXEN6BGCXU5IL`](https://stellar.expert/explorer/testnet/contract/CAYSSEQ2T7OSXCV2ORMOIA7VF5ZN3ISXPINS2SJT2OHWXEN6BGCXU5IL) |
| **DungeonReferee** | [`CBIEKMXJNGHR44OL2AGIBOCKTDDJKOCEXZ2VH3RPGQTD4TETFD7Q7LZD`](https://stellar.expert/explorer/testnet/contract/CBIEKMXJNGHR44OL2AGIBOCKTDDJKOCEXZ2VH3RPGQTD4TETFD7Q7LZD) |
| tUSDC (SEP-41 test token + faucet) | [`CBGXN64OICCT7PCPFP6FKLV546NLA4OU6YC5TS6IQ5RYGPXLOYBD2QQ6`](https://stellar.expert/explorer/testnet/contract/CBGXN64OICCT7PCPFP6FKLV546NLA4OU6YC5TS6IQ5RYGPXLOYBD2QQ6) |
| tUSDT0 (SEP-41 test token + faucet) | [`CDXCCPRHGTVISGXO54CITN5IGOEY3RJHIQFCYSPEXYJB3Z4T6EBGANNV`](https://stellar.expert/explorer/testnet/contract/CDXCCPRHGTVISGXO54CITN5IGOEY3RJHIQFCYSPEXYJB3Z4T6EBGANNV) |

The vault accepts **any** SEP-41 / Stellar Asset Contract, so on Mainnet it is pointed at the real USDC or USDT0 SAC.
The test tokens only exist so anyone can get stake money instantly (`faucet`: 100 tokens, rate-limited per address).

### Example transactions

Both matches ran on 2026-12-14 from `npm run bot`, and in both **one player lied about the score**, so the referee replayed the match.

**2 players, 3 floors, 292 actions** (90 M instructions):

| Step | Transaction |
| --- | --- |
| `open_match` (room + first deposit) | [`4080e085…`](https://stellar.expert/explorer/testnet/tx/4080e085efc6b46ef8e833396e3db9c7970afb6a39fa1a5113fed508ac97f6ab) |
| `join_with_session` (last seat, match starts) | [`ff44a762…`](https://stellar.expert/explorer/testnet/tx/ff44a7623d58a0ea04e248e526f56e5251371b11db4f23fd213f69435cc256dc) |
| `submit_signed` `[10460, 4201]` by the honest player | [`73d7b78b…`](https://stellar.expert/explorer/testnet/tx/73d7b78b3e6f5b848605ce69c665d0ef21621ac71ec5e96537eab9e1468e36e9) |
| `submit_signed` `[10460, 11460]` by the liar → `Disputed` | [`c10e8460…`](https://stellar.expert/explorer/testnet/tx/c10e84601f90cad26e7eef1e972ba45f0c4bf162ad7d871de83448eca2e30874) |
| `resolve` → replayed, real winner paid 10 tUSDC | [`14d83e10…`](https://stellar.expert/explorer/testnet/tx/14d83e1059af0b2267de168d6ea5427552702b788870517f0a611510af9f0472) |

**4 players, 5 floors, 756 actions** (190 M of the 400 M instruction limit, 0.013 XLM): `resolve` [`972a5215…`](https://stellar.expert/explorer/testnet/tx/972a521568862c370c4f0eb8c11677459019fc7d3454cb866be4dc5b80f099b1).

**Played by hand, P2P between two browsers, 3 floors** (on the deployment before the class rebalance): both signed `[7668, 1270]` and the same log hash, so the vault paid the 2 tUSDC pot at once: last result and payout [`6580770e…`](https://stellar.expert/explorer/testnet/tx/6580770e6a5a6c28cdeebb8775a68165987d5c7d4e06632c34431864174128f4).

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
| Smart contract | `contracts/dungeon-vault` | Escrow, seed, depth, signed results, disputes, payout. 34 tests. |
| Referee | `contracts/dungeon-referee` | Replays an action log and returns the scores. No storage, no funds. |
| Test token | `contracts/test-token` | Minimal SEP-41 token with a public faucet. 3 tests. |
| Rust engine | `contracts/dungeon-engine` | Integer-only port of the whole engine, checked against the TypeScript one action by action. |
| Deterministic engine | `frontend/src/core` | **No React / Three imports.** Same seed + same actions ⇒ same match, bit-for-bit. |
| 3D scene | `frontend/src/components/3d` | 4 heroes, 6 monsters, 5 bosses, the chest and the props as `.glb` models made in Blender (`art/`), each with a procedural fallback; 5 floor themes, bloom, animation queues. Loaded as its own chunk (see *Performance*). |
| UI | `frontend/src/components/ui` | Lobby, class selector, HUD, combat log, victory & settlement. |
| Stellar integration | `frontend/src/stellar` | Wallets Kit + burner wallets, typed contract wrapper, PeerJS rooms. |
| State | `frontend/src/store` | Zustand: match lifecycle, action pipeline, bots, P2P relay, settlement. |

### Why it needs no game server

* **Seed on-chain.** `start_match` computes `seed = timestamp ⊕ rotl(sequence, 17)` (mixed with the match id). Nobody can pick the map.
* **Deterministic engine.** Map generation, damage variance and crits all come from Mulberry32 states stored in the game state; `applyAction` is a pure reducer.
* **Ordered action stream.** Only the player whose turn it is can act; actions travel over WebRTC (star topology, the room creator relays). Every client applies them in the same order.
* **Signed scoreboard.** At the end every player signs all the scores plus `actions_hash = SHA-256(binary action log)`. If they all match, the pool moves at once.
* **Sealed moves.** Every move travels with its player's signature over the log so far, and a move without a valid one is ignored.
* **On-chain referee.** When scoreboards differ, anyone can post the log and the seals to `resolve`. The referee replays the match with the same rules, compiled from Rust.

---

## 📜 DungeonVault contract

| Function | Auth | What it does |
| --- | --- | --- |
| `open_match(creator, token, entry_fee, max_players, floors, class_id, session) → u64` | creator | Opens a room (2–4 players, 1–5 floors) and takes the first seat, registering a session key. |
| `join_with_session(player, match_id, class_id, session) → u64` | player | Deposits and registers a session key. The last seat starts the match and returns the seed. |
| `create_match` · `join_match` · `start_match` · `start_signed` | creator / player | The same steps one at a time, or an early start. |
| `submit_signed(match_id, player, scores, actions_hash, signature)` | session key | The whole scoreboard, one score per seat; anyone may relay it. `submit_result` is the wallet-signed twin. |
| `resolve(match_id, log, seals)` | anyone | Replays the match and pays the real winner. Needs every player's seal over their own moves, and a player other than the last one to act must have posted that log's hash. |
| `claim_prize(match_id) → i128` | anyone | Pays `entry_fee × players` to the winner, exactly once. |
| `cancel_match(creator, match_id)` | creator | Refunds everybody while the room is still waiting. |
| `force_finish(match_id)` | anyone | After ~30 min per floor: pays a stalled match if at least half the seats posted the same scoreboard, otherwise (or if disputed) refunds everybody. |
| `get_match`, `get_players`, `next_match_id` | — | Read-only queries. |

Safety: checks-effects-interactions ordering, double-claim guard, typed `contracterror`s, TTL extension on every write,
ties resolved by submission order, `#[contractevent]` events for indexers.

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
| ⚔️ Espadachín | 120 | 20 | 8 | 3 | **Tajo Giratorio** — 1.2× ATK to every adjacent enemy, +5 DEF until next turn | +20 % boss points |
| 🔮 Mago | 75 | 24 | 3 | 2 | **Nova Arcana** — range-3 strike ignoring DEF (basic attack range 2) | +15 % kill points |
| 🗡️ Pícaro | 90 | 18 | 5 | 3 | **Paso Sombrío** — teleport ≤3 tiles through obstacles, loots adjacent chests for free | +15 % chest points |
| 🎻 Bardo | 95 | 19 | 6 | 3 | **Acorde de Fortuna** — stuns adjacent enemies, doubles XP & points on the next turn | +15 % total if never died |

### Class balance

Money rides on the pick, so it was measured: `npm run balance` plays every class in every seat on the same seeds, bots only, at 1, 3 and 5 floors. Win rates over 2,160 matches:

| Class | 2 players, before → now (fair: 50 %) | 4 players, before → now (fair: 25 %) |
| --- | :-: | :-: |
| ⚔️ Espadachín | 24 % → 50 % | 10 % → 23 % |
| 🔮 Mago | 60 % → 47 % | 33 % → 25 % |
| 🗡️ Pícaro | 67 % → 49 % | 43 % → 29 % |
| 🎻 Bardo | 49 % → 54 % | 14 % → 23 % |

Known limits: bots do not play like people; the Rogue is still ahead on 5 floors; and whoever moves first still wins more often (57 % of 2-player matches).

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
npm test                 # vitest (app + engine) + cargo test (contracts)
npm run balance          # win rate per class and seat over ~1,000 bot matches
npm run test:e2e         # plays practice matches in a browser (Edge locally, Chromium in CI)
                         # E2E_CHAIN=1 adds a staked match against the bot on Testnet
npm run build            # production bundle in frontend/dist (static: host it anywhere)
npm run build:contracts  # stellar contract build
npm run deploy:testnet   # deploy vault + tUSDC + tUSDT0, rewrites deployments.testnet.json
VAULT_ONLY=1 npm run deploy:testnet   # redeploy only the vault, keep the faucet tokens
npm run bot              # full on-chain bot match from the CLI
npm run bot -- 2 5 1 liar   # one bot inflates its score: the referee settles it
npm run ttl:testnet      # keep the deployed contracts from being archived
npm run engine:fixtures  # after changing the generator: refresh the Rust parity fixtures
npm run video:studio     # the submission video in Remotion (steps in video/README.md)
npm run models           # rebuild the .glb models in Blender (art/README.md); /?gallery shows them in dev
```

* **P2P on one machine:** open `http://localhost:5173/` and `http://localhost:5173/?wallet=2` — the second tab gets its own quick wallet.
* **3D models:** the `.glb` files in `frontend/public/models/` are built by the Blender scripts in `art/` (`npm run models`, see `art/README.md`); only the names listed in `frontend/src/components/3d/modelList.ts` are used, and anything else renders its procedural version. `npm run dev` + `/?gallery` shows them all in the game's lighting.
* **Config:** everything is read from `frontend/src/stellar/deployments.testnet.json`; `VITE_*` variables in `frontend/.env.local` override it (see `.env.example`).

```
contracts/dungeon-vault     Soroban escrow + match registry (lib.rs, test.rs)
contracts/test-token        SEP-41 test token with faucet
contracts/dungeon-referee   replays disputed matches on-chain
contracts/dungeon-engine    Rust port of the deterministic engine (+ parity fixtures)
contracts/engine-probe      measures what that engine costs on-chain
frontend/src/core           prng · dungeonGen · classes · combatEngine · botAI (+ core.test.ts)
frontend/src/components/3d  GameScene · DungeonScene · BoardTiles · themes · CharacterMesh · EnemyMesh · monsters · Loot · bake · ModelLoader · Effects · overlay
frontend/src/components/ui  LobbyModal · ClassSelector · HUD · Minimap · FloorTransition · VictoryModal
frontend/src/stellar        config · wallet · contractClient · p2pSync
frontend/src/store          useGameStore · settlement · seals · fxStore
scripts/                    deploy-testnet.sh · extend-ttl-testnet.sh · run-bot-match.ts · gen-engine-fixtures.ts
wasm/                       built contract artifacts
art/blender                 Python scripts that build the .glb models in Blender (kit, shapes, one file per model)
video/                      the submission video in Remotion (scenes, captions, ElevenLabs voice script)
```

## ⚠️ Trust model & roadmap

A pool only moves when **every player signed the same scoreboard**, or when **the match itself replays to it**.

* Lying about the score gets you nothing: the referee recomputes it.
* Nobody can invent another player's moves: each one needs their seal.
* Nobody can rewrite their own final turn either: a log is only accepted if somebody else posted it as their result.

Still open:

* If the player who acted last is honest and the other posts a different log hash in a two-player match, the referee cannot endorse either version and both entries are refunded.
* Two players colluding in a 3-4 player match could rewrite their own trailing turns and endorse each other.
* The room host can skip a turn early. It changes the game, not the proof.
* The referee trusts the dungeon seed, which is public once the match starts.

Later: ranked matchmaking and tournaments with sponsored pools.

## License

MIT
