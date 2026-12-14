#![cfg(test)]
extern crate std;

use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    token::{StellarAssetClient, TokenClient},
    Address, BytesN, Env,
};

const FEE: i128 = 5_0000000; // 5 USDC (7 decimals)

struct Setup<'a> {
    env: Env,
    vault: DungeonVaultClient<'a>,
    token: TokenClient<'a>,
    token_id: Address,
    creator: Address,
    players: std::vec::Vec<Address>,
}

fn setup(n_players: usize) -> Setup<'static> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().with_mut(|l| {
        l.sequence_number = 1_000;
        l.timestamp = 1_765_400_000;
    });

    let admin = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(admin);
    let token_id = sac.address();
    let minter = StellarAssetClient::new(&env, &token_id);

    let vault_id = env.register(DungeonVault, ());
    let vault = DungeonVaultClient::new(&env, &vault_id);

    let creator = Address::generate(&env);
    let players: std::vec::Vec<Address> = (0..n_players)
        .map(|_| {
            let p = Address::generate(&env);
            minter.mint(&p, &(FEE * 10));
            p
        })
        .collect();

    let token = TokenClient::new(&env, &token_id);
    Setup {
        env,
        vault,
        token,
        token_id,
        creator,
        players,
    }
}

fn hash(env: &Env, b: u8) -> BytesN<32> {
    BytesN::from_array(env, &[b; 32])
}

#[test]
fn full_match_lifecycle_pays_entire_pool_to_winner() {
    let s = setup(2);
    let (p1, p2) = (&s.players[0], &s.players[1]);

    let id = s.vault.create_match(&s.creator, &s.token_id, &FEE, &2, &1);
    assert_eq!(id, 1);
    assert_eq!(s.vault.next_match_id(), 2);

    s.vault.join_match(p1, &id, &0);
    s.vault.join_match(p2, &id, &1);
    assert_eq!(s.token.balance(&s.vault.address), FEE * 2);
    assert_eq!(s.token.balance(p1), FEE * 9);

    let seed = s.vault.start_match(p1, &id);
    let info = s.vault.get_match(&id);
    assert_eq!(info.status, MatchStatus::InProgress);
    assert_eq!(info.seed, seed);
    assert_eq!(info.player_count, 2);
    assert_eq!(info.started_ledger, 1_000);

    s.vault.submit_result(p1, &id, &1_250, &hash(&s.env, 1));
    assert_eq!(s.vault.get_match(&id).status, MatchStatus::InProgress);
    s.vault.submit_result(p2, &id, &900, &hash(&s.env, 2));

    let info = s.vault.get_match(&id);
    assert_eq!(info.status, MatchStatus::Finished);
    assert_eq!(info.winner, Some(p1.clone()));

    let players = s.vault.get_players(&id);
    assert_eq!(players.get(0).unwrap().actions_hash, hash(&s.env, 1));
    assert_eq!(players.get(1).unwrap().submit_rank, 2);

    // Paid in the same call as the last result: nothing left to claim.
    assert_eq!(s.vault.try_claim_prize(&id), Err(Ok(Error::AlreadyClaimed)));
    assert_eq!(s.token.balance(p1), FEE * 11);
    assert_eq!(s.token.balance(p2), FEE * 9);
    assert_eq!(s.token.balance(&s.vault.address), 0);
    assert!(s.vault.get_match(&id).prize_claimed);
}

#[test]
fn four_player_match_and_tie_goes_to_first_submitter() {
    let s = setup(4);
    let id = s.vault.create_match(&s.creator, &s.token_id, &FEE, &4, &1);
    for (i, p) in s.players.iter().enumerate() {
        s.vault.join_match(p, &id, &(i as u32));
    }
    s.vault.start_match(&s.creator, &id);

    // p3 posts 800 first, p1 posts 800 later -> p3 wins the tie.
    s.vault
        .submit_result(&s.players[2], &id, &800, &hash(&s.env, 3));
    s.vault
        .submit_result(&s.players[0], &id, &800, &hash(&s.env, 1));
    s.vault
        .submit_result(&s.players[1], &id, &100, &hash(&s.env, 2));
    s.vault
        .submit_result(&s.players[3], &id, &799, &hash(&s.env, 4));

    assert_eq!(s.vault.get_match(&id).winner, Some(s.players[2].clone()));
    assert_eq!(s.token.balance(&s.players[2]), FEE * 9 + FEE * 4);
}

#[test]
fn prize_cannot_be_claimed_twice() {
    let s = setup(2);
    let id = s.vault.create_match(&s.creator, &s.token_id, &FEE, &2, &1);
    s.vault.join_match(&s.players[0], &id, &0);
    s.vault.join_match(&s.players[1], &id, &2);
    s.vault.start_match(&s.creator, &id);
    s.vault
        .submit_result(&s.players[0], &id, &10, &hash(&s.env, 1));
    s.vault
        .submit_result(&s.players[1], &id, &20, &hash(&s.env, 2));
    assert_eq!(s.vault.try_claim_prize(&id), Err(Ok(Error::AlreadyClaimed)));
    assert_eq!(s.token.balance(&s.players[1]), FEE * 11);
    assert_eq!(s.token.balance(&s.vault.address), 0);
}

#[test]
fn claim_before_finish_fails() {
    let s = setup(2);
    let id = s.vault.create_match(&s.creator, &s.token_id, &FEE, &2, &1);
    s.vault.join_match(&s.players[0], &id, &0);
    s.vault.join_match(&s.players[1], &id, &1);
    assert_eq!(s.vault.try_claim_prize(&id), Err(Ok(Error::NotFinished)));
    s.vault.start_match(&s.creator, &id);
    s.vault
        .submit_result(&s.players[0], &id, &10, &hash(&s.env, 1));
    assert_eq!(s.vault.try_claim_prize(&id), Err(Ok(Error::NotFinished)));
}

#[test]
fn create_match_validates_input() {
    let s = setup(0);
    assert_eq!(
        s.vault
            .try_create_match(&s.creator, &s.token_id, &FEE, &1, &1),
        Err(Ok(Error::InvalidPlayerCount))
    );
    assert_eq!(
        s.vault
            .try_create_match(&s.creator, &s.token_id, &FEE, &5, &1),
        Err(Ok(Error::InvalidPlayerCount))
    );
    assert_eq!(
        s.vault
            .try_create_match(&s.creator, &s.token_id, &0, &2, &1),
        Err(Ok(Error::InvalidEntryFee))
    );
    assert_eq!(
        s.vault
            .try_create_match(&s.creator, &s.token_id, &FEE, &2, &0),
        Err(Ok(Error::InvalidFloors))
    );
    assert_eq!(
        s.vault
            .try_create_match(&s.creator, &s.token_id, &FEE, &2, &(MAX_FLOORS + 1)),
        Err(Ok(Error::InvalidFloors))
    );
}

#[test]
fn raid_depth_is_stored_on_chain() {
    let s = setup(0);
    for floors in MIN_FLOORS..=MAX_FLOORS {
        let id = s
            .vault
            .create_match(&s.creator, &s.token_id, &FEE, &2, &floors);
        assert_eq!(s.vault.get_match(&id).floors, floors);
    }
}

#[test]
fn deeper_raids_get_a_longer_result_window() {
    let s = setup(2);
    let id = s.vault.create_match(&s.creator, &s.token_id, &FEE, &2, &3);
    s.vault.join_match(&s.players[0], &id, &0);
    s.vault.join_match(&s.players[1], &id, &1);
    s.vault.start_match(&s.creator, &id);
    s.vault
        .submit_result(&s.players[0], &id, &4_200, &hash(&s.env, 1));
    assert_eq!(
        result_window(&s.vault.get_match(&id)),
        RESULT_WINDOW_LEDGERS * 3
    );

    // A one-floor window is not enough for a 3-floor raid...
    s.env
        .ledger()
        .with_mut(|l| l.sequence_number += RESULT_WINDOW_LEDGERS * 2);
    assert_eq!(
        s.vault.try_force_finish(&id),
        Err(Ok(Error::WindowStillOpen))
    );
    // ...three are.
    s.env
        .ledger()
        .with_mut(|l| l.sequence_number += RESULT_WINDOW_LEDGERS);
    s.vault.force_finish(&id);
    assert_eq!(s.vault.get_match(&id).winner, Some(s.players[0].clone()));
}

#[test]
fn join_validations() {
    let s = setup(3);
    let id = s.vault.create_match(&s.creator, &s.token_id, &FEE, &2, &1);
    assert_eq!(
        s.vault.try_join_match(&s.players[0], &id, &4),
        Err(Ok(Error::InvalidClass))
    );
    assert_eq!(
        s.vault.try_join_match(&s.players[0], &99, &0),
        Err(Ok(Error::MatchNotFound))
    );
    s.vault.join_match(&s.players[0], &id, &0);
    assert_eq!(
        s.vault.try_join_match(&s.players[0], &id, &1),
        Err(Ok(Error::AlreadyJoined))
    );
    s.vault.join_match(&s.players[1], &id, &1);
    assert_eq!(
        s.vault.try_join_match(&s.players[2], &id, &2),
        Err(Ok(Error::MatchFull))
    );
    s.vault.start_match(&s.creator, &id);
    // Fee was only taken from the two seated players.
    assert_eq!(s.token.balance(&s.players[2]), FEE * 10);
}

#[test]
fn start_requires_two_players_and_a_member() {
    let s = setup(2);
    let id = s.vault.create_match(&s.creator, &s.token_id, &FEE, &3, &1);
    s.vault.join_match(&s.players[0], &id, &0);
    assert_eq!(
        s.vault.try_start_match(&s.creator, &id),
        Err(Ok(Error::NotEnoughPlayers))
    );
    s.vault.join_match(&s.players[1], &id, &1);
    let outsider = Address::generate(&s.env);
    assert_eq!(
        s.vault.try_start_match(&outsider, &id),
        Err(Ok(Error::Unauthorized))
    );
    s.vault.start_match(&s.players[1], &id);
    assert_eq!(
        s.vault.try_start_match(&s.creator, &id),
        Err(Ok(Error::NotWaiting))
    );
    assert_eq!(
        s.vault.try_join_match(&outsider, &id, &0),
        Err(Ok(Error::NotWaiting))
    );
}

#[test]
fn submit_validations() {
    let s = setup(2);
    let id = s.vault.create_match(&s.creator, &s.token_id, &FEE, &2, &1);
    s.vault.join_match(&s.players[0], &id, &0);
    s.vault.join_match(&s.players[1], &id, &1);
    assert_eq!(
        s.vault
            .try_submit_result(&s.players[0], &id, &1, &hash(&s.env, 1)),
        Err(Ok(Error::NotInProgress))
    );
    s.vault.start_match(&s.creator, &id);
    let outsider = Address::generate(&s.env);
    assert_eq!(
        s.vault
            .try_submit_result(&outsider, &id, &1, &hash(&s.env, 1)),
        Err(Ok(Error::NotAPlayer))
    );
    s.vault
        .submit_result(&s.players[0], &id, &1, &hash(&s.env, 1));
    assert_eq!(
        s.vault
            .try_submit_result(&s.players[0], &id, &2, &hash(&s.env, 1)),
        Err(Ok(Error::AlreadySubmitted))
    );
}

#[test]
fn seed_is_deterministic_per_ledger_and_unique_per_match() {
    let s = setup(4);
    let a = s.vault.create_match(&s.creator, &s.token_id, &FEE, &2, &1);
    let b = s.vault.create_match(&s.creator, &s.token_id, &FEE, &2, &1);
    s.vault.join_match(&s.players[0], &a, &0);
    s.vault.join_match(&s.players[1], &a, &0);
    s.vault.join_match(&s.players[2], &b, &0);
    s.vault.join_match(&s.players[3], &b, &0);
    let seed_a = s.vault.start_match(&s.creator, &a);
    let seed_b = s.vault.start_match(&s.creator, &b);
    assert_ne!(seed_a, seed_b);

    let expected_base = 1_765_400_000u64 ^ (1_000u64).rotate_left(17);
    assert_eq!(
        seed_a,
        expected_base ^ 1u64.wrapping_mul(0x9E37_79B9_7F4A_7C15)
    );
}

#[test]
fn cancel_refunds_everyone() {
    let s = setup(2);
    let id = s.vault.create_match(&s.creator, &s.token_id, &FEE, &4, &1);
    s.vault.join_match(&s.players[0], &id, &0);
    s.vault.join_match(&s.players[1], &id, &1);
    assert_eq!(
        s.vault.try_cancel_match(&s.players[0], &id),
        Err(Ok(Error::Unauthorized))
    );
    s.vault.cancel_match(&s.creator, &id);
    assert_eq!(s.vault.get_match(&id).status, MatchStatus::Cancelled);
    assert_eq!(s.token.balance(&s.players[0]), FEE * 10);
    assert_eq!(s.token.balance(&s.players[1]), FEE * 10);
    assert_eq!(s.token.balance(&s.vault.address), 0);
}

#[test]
fn force_finish_settles_stalled_match() {
    let s = setup(2);
    let id = s.vault.create_match(&s.creator, &s.token_id, &FEE, &2, &1);
    s.vault.join_match(&s.players[0], &id, &0);
    s.vault.join_match(&s.players[1], &id, &1);
    s.vault.start_match(&s.creator, &id);
    s.vault
        .submit_result(&s.players[1], &id, &300, &hash(&s.env, 2));

    assert_eq!(
        s.vault.try_force_finish(&id),
        Err(Ok(Error::WindowStillOpen))
    );
    s.env
        .ledger()
        .with_mut(|l| l.sequence_number += RESULT_WINDOW_LEDGERS);
    s.vault.force_finish(&id);

    assert_eq!(s.vault.get_match(&id).winner, Some(s.players[1].clone()));
    assert_eq!(s.token.balance(&s.players[1]), FEE * 11);
}

#[test]
fn force_finish_without_submissions_refunds() {
    let s = setup(2);
    let id = s.vault.create_match(&s.creator, &s.token_id, &FEE, &2, &1);
    s.vault.join_match(&s.players[0], &id, &0);
    s.vault.join_match(&s.players[1], &id, &1);
    s.vault.start_match(&s.creator, &id);
    s.env
        .ledger()
        .with_mut(|l| l.sequence_number += RESULT_WINDOW_LEDGERS + 1);
    s.vault.force_finish(&id);
    assert_eq!(s.vault.get_match(&id).status, MatchStatus::Cancelled);
    assert_eq!(s.token.balance(&s.players[0]), FEE * 10);
    assert_eq!(s.vault.try_claim_prize(&id), Err(Ok(Error::NotFinished)));
}

#[test]
fn join_requires_player_auth() {
    let s = setup(1);
    let id = s.vault.create_match(&s.creator, &s.token_id, &FEE, &2, &1);
    s.vault.join_match(&s.players[0], &id, &3);
    let auths = s.env.auths();
    assert!(auths.iter().any(|(addr, _)| addr == &s.players[0]));
}

// ---------------------------------------------------------------------------
// One-signature flow: open_match / join_with_session / session-signed calls
// ---------------------------------------------------------------------------

use ed25519_dalek::{Signer, SigningKey};
use soroban_sdk::{xdr::ToXdr, Bytes};

fn session_key(b: u8) -> SigningKey {
    SigningKey::from_bytes(&[b; 32])
}

fn session_pub(env: &Env, k: &SigningKey) -> BytesN<32> {
    BytesN::from_array(env, &k.verifying_key().to_bytes())
}

fn sign(env: &Env, k: &SigningKey, msg: &Bytes) -> BytesN<64> {
    let mut buf = std::vec![0u8; msg.len() as usize];
    msg.copy_into_slice(&mut buf);
    BytesN::from_array(env, &k.sign(&buf).to_bytes())
}

fn result_sig(
    s: &Setup,
    k: &SigningKey,
    id: u64,
    player: &Address,
    score: u32,
    h: &BytesN<32>,
) -> BytesN<64> {
    let msg = (
        symbol_short!("result"),
        s.vault.address.clone(),
        id,
        player.clone(),
        score,
        h.clone(),
    )
        .to_xdr(&s.env);
    sign(&s.env, k, &msg)
}

#[test]
fn one_signature_match_starts_when_full_and_pays_the_winner_automatically() {
    let s = setup(3);
    let (host, p2, p3) = (&s.players[0], &s.players[1], &s.players[2]);
    let keys = [session_key(1), session_key(2), session_key(3)];

    // Room + host deposit in one call.
    let id = s.vault.open_match(
        host,
        &s.token_id,
        &FEE,
        &3,
        &2,
        &0,
        &session_pub(&s.env, &keys[0]),
    );
    let info = s.vault.get_match(&id);
    assert_eq!(info.player_count, 1);
    assert_eq!(info.floors, 2);
    assert_eq!(s.token.balance(host), FEE * 9);

    assert_eq!(
        s.vault
            .join_with_session(p2, &id, &1, &session_pub(&s.env, &keys[1])),
        0
    );
    assert_eq!(s.vault.get_match(&id).status, MatchStatus::Waiting);
    // The last seat starts the raid and returns the seed.
    let seed = s
        .vault
        .join_with_session(p3, &id, &2, &session_pub(&s.env, &keys[2]));
    let info = s.vault.get_match(&id);
    assert_eq!(info.status, MatchStatus::InProgress);
    assert_eq!(info.seed, seed);
    assert_ne!(seed, 0);

    // Results signed by session keys, relayed by anybody: no player auth needed.
    for (i, (p, score)) in [(host, 700u32), (p2, 1_500), (p3, 300)]
        .into_iter()
        .enumerate()
    {
        let h = hash(&s.env, i as u8 + 1);
        let sig = result_sig(&s, &keys[i], id, p, score, &h);
        s.vault.submit_signed(&id, p, &score, &h, &sig);
    }

    let info = s.vault.get_match(&id);
    assert_eq!(info.status, MatchStatus::Finished);
    assert_eq!(info.winner, Some(p2.clone()));
    assert!(info.prize_claimed);
    assert_eq!(s.token.balance(p2), FEE * 9 + FEE * 3);
    assert_eq!(s.token.balance(&s.vault.address), 0);
}

#[test]
fn submit_signed_needs_no_auth_from_the_player() {
    let s = setup(2);
    let k0 = session_key(9);
    let k1 = session_key(10);
    let id = s.vault.open_match(
        &s.players[0],
        &s.token_id,
        &FEE,
        &2,
        &1,
        &0,
        &session_pub(&s.env, &k0),
    );
    s.vault
        .join_with_session(&s.players[1], &id, &1, &session_pub(&s.env, &k1));

    let h = hash(&s.env, 4);
    let sig = result_sig(&s, &k0, id, &s.players[0], 42, &h);
    s.env.set_auths(&[]); // a relayer with no authorisations at all
    s.vault.submit_signed(&id, &s.players[0], &42, &h, &sig);
    assert!(s.vault.get_players(&id).get(0).unwrap().has_submitted);
}

#[test]
#[should_panic]
fn a_forged_score_is_rejected() {
    let s = setup(2);
    let k0 = session_key(1);
    let id = s.vault.open_match(
        &s.players[0],
        &s.token_id,
        &FEE,
        &2,
        &1,
        &0,
        &session_pub(&s.env, &k0),
    );
    s.vault.join_with_session(
        &s.players[1],
        &id,
        &1,
        &session_pub(&s.env, &session_key(2)),
    );
    let h = hash(&s.env, 1);
    // Signed for 10 points, submitted as 9999.
    let sig = result_sig(&s, &k0, id, &s.players[0], 10, &h);
    s.vault.submit_signed(&id, &s.players[0], &9_999, &h, &sig);
}

#[test]
#[should_panic]
fn another_players_key_cannot_sign_for_you() {
    let s = setup(2);
    let k0 = session_key(1);
    let k1 = session_key(2);
    let id = s.vault.open_match(
        &s.players[0],
        &s.token_id,
        &FEE,
        &2,
        &1,
        &0,
        &session_pub(&s.env, &k0),
    );
    s.vault
        .join_with_session(&s.players[1], &id, &1, &session_pub(&s.env, &k1));
    let h = hash(&s.env, 1);
    let sig = result_sig(&s, &k1, id, &s.players[0], 10, &h);
    s.vault.submit_signed(&id, &s.players[0], &10, &h, &sig);
}

#[test]
fn players_without_a_session_key_must_use_their_wallet() {
    let s = setup(2);
    let id = s.vault.create_match(&s.creator, &s.token_id, &FEE, &2, &1);
    s.vault.join_match(&s.players[0], &id, &0);
    s.vault.join_match(&s.players[1], &id, &1);
    s.vault.start_match(&s.creator, &id);
    let h = hash(&s.env, 1);
    let sig = BytesN::from_array(&s.env, &[0u8; 64]);
    assert_eq!(
        s.vault.try_submit_signed(&id, &s.players[0], &1, &h, &sig),
        Err(Ok(Error::NoSessionKey))
    );
}

#[test]
fn host_can_start_early_with_the_session_key() {
    let s = setup(2);
    let k0 = session_key(5);
    let id = s.vault.open_match(
        &s.players[0],
        &s.token_id,
        &FEE,
        &4,
        &1,
        &0,
        &session_pub(&s.env, &k0),
    );
    let msg = (
        symbol_short!("start"),
        s.vault.address.clone(),
        id,
        s.players[0].clone(),
    )
        .to_xdr(&s.env);
    // Alone in the room: not enough players yet.
    assert_eq!(
        s.vault
            .try_start_signed(&id, &s.players[0], &sign(&s.env, &k0, &msg)),
        Err(Ok(Error::NotEnoughPlayers))
    );
    s.vault.join_with_session(
        &s.players[1],
        &id,
        &3,
        &session_pub(&s.env, &session_key(6)),
    );
    let seed = s
        .vault
        .start_signed(&id, &s.players[0], &sign(&s.env, &k0, &msg));
    assert_eq!(s.vault.get_match(&id).seed, seed);
    assert_eq!(s.vault.get_match(&id).status, MatchStatus::InProgress);
}

#[test]
fn open_match_validates_like_create_and_join() {
    let s = setup(1);
    let k = session_pub(&s.env, &session_key(1));
    assert_eq!(
        s.vault
            .try_open_match(&s.players[0], &s.token_id, &FEE, &2, &1, &4, &k),
        Err(Ok(Error::InvalidClass))
    );
    assert_eq!(
        s.vault
            .try_open_match(&s.players[0], &s.token_id, &FEE, &1, &1, &0, &k),
        Err(Ok(Error::InvalidPlayerCount))
    );
    assert_eq!(s.token.balance(&s.players[0]), FEE * 10);
}
