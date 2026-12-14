//! # TestToken (tUSDC / tUSDT0)
//!
//! Minimal SEP-41 fungible token used on Testnet so judges and players can get
//! stake money instantly through a public `faucet`. Not for Mainnet: on Mainnet
//! the vault is pointed at the real USDC / USDT0 Stellar Asset Contracts.
#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error,
    token::TokenInterface, Address, Env, MuxedAddress, String,
};

/// 100 whole tokens per faucet call.
const FAUCET_WHOLE_TOKENS: i128 = 100;
/// A faucet call is allowed once every ~10 minutes per address.
const FAUCET_COOLDOWN_LEDGERS: u32 = 120;

const DAY_IN_LEDGERS: u32 = 17_280;
const TTL_THRESHOLD: u32 = 7 * DAY_IN_LEDGERS;
const TTL_EXTEND_TO: u32 = 30 * DAY_IN_LEDGERS;

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Admin,
    Name,
    Symbol,
    Decimals,
    Balance(Address),
    Allowance(Address, Address),
    LastFaucet(Address),
}

#[contracttype]
#[derive(Clone)]
struct AllowanceValue {
    amount: i128,
    expiration_ledger: u32,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum TokenError {
    NegativeAmount = 1,
    InsufficientBalance = 2,
    InsufficientAllowance = 3,
    FaucetCooldown = 4,
    InvalidExpiration = 5,
}

#[contractevent(topics = ["transfer"])]
pub struct Transfer {
    #[topic]
    pub from: Address,
    #[topic]
    pub to: Address,
    pub amount: i128,
}

#[contractevent(topics = ["mint"])]
pub struct Mint {
    #[topic]
    pub to: Address,
    pub amount: i128,
}

#[contractevent(topics = ["burn"])]
pub struct Burn {
    #[topic]
    pub from: Address,
    pub amount: i128,
}

#[contractevent(topics = ["approve"])]
pub struct Approve {
    #[topic]
    pub from: Address,
    #[topic]
    pub spender: Address,
    pub amount: i128,
    pub expiration_ledger: u32,
}

#[contract]
pub struct TestToken;

#[contractimpl]
impl TestToken {
    pub fn __constructor(env: Env, admin: Address, name: String, symbol: String, decimals: u32) {
        let s = env.storage().instance();
        s.set(&DataKey::Admin, &admin);
        s.set(&DataKey::Name, &name);
        s.set(&DataKey::Symbol, &symbol);
        s.set(&DataKey::Decimals, &decimals);
    }

    /// Admin mint (deploy scripts / bot funding).
    pub fn mint(env: Env, to: Address, amount: i128) {
        let admin: Address = env.storage().instance().get(&DataKey::Admin).unwrap();
        admin.require_auth();
        check_non_negative(&env, amount);
        add_balance(&env, &to, amount);
        Mint { to, amount }.publish(&env);
    }

    /// Public testnet faucet: 100 tokens to `to`, rate limited per address.
    pub fn faucet(env: Env, to: Address) -> i128 {
        to.require_auth();
        let now = env.ledger().sequence();
        let key = DataKey::LastFaucet(to.clone());
        if let Some(last) = env.storage().temporary().get::<_, u32>(&key) {
            if now < last.saturating_add(FAUCET_COOLDOWN_LEDGERS) {
                panic_with_error!(&env, TokenError::FaucetCooldown);
            }
        }
        env.storage().temporary().set(&key, &now);
        env.storage().temporary().extend_ttl(
            &key,
            FAUCET_COOLDOWN_LEDGERS,
            FAUCET_COOLDOWN_LEDGERS + 10,
        );

        let amount = FAUCET_WHOLE_TOKENS * 10i128.pow(Self::decimals(env.clone()));
        add_balance(&env, &to, amount);
        Mint { to, amount }.publish(&env);
        amount
    }

    pub fn admin(env: Env) -> Address {
        env.storage().instance().get(&DataKey::Admin).unwrap()
    }
}

#[contractimpl]
impl TokenInterface for TestToken {
    fn allowance(env: Env, from: Address, spender: Address) -> i128 {
        read_allowance(&env, &from, &spender).amount
    }

    fn approve(env: Env, from: Address, spender: Address, amount: i128, expiration_ledger: u32) {
        from.require_auth();
        check_non_negative(&env, amount);
        if amount > 0 && expiration_ledger < env.ledger().sequence() {
            panic_with_error!(&env, TokenError::InvalidExpiration);
        }
        keep_alive(&env);
        let key = DataKey::Allowance(from.clone(), spender.clone());
        env.storage().temporary().set(
            &key,
            &AllowanceValue {
                amount,
                expiration_ledger,
            },
        );
        if amount > 0 {
            let live_for = expiration_ledger - env.ledger().sequence();
            env.storage()
                .temporary()
                .extend_ttl(&key, live_for, live_for);
        }
        Approve {
            from,
            spender,
            amount,
            expiration_ledger,
        }
        .publish(&env);
    }

    fn balance(env: Env, id: Address) -> i128 {
        read_balance(&env, &id)
    }

    fn transfer(env: Env, from: Address, to: MuxedAddress, amount: i128) {
        from.require_auth();
        check_non_negative(&env, amount);
        let to = to.address();
        spend_balance(&env, &from, amount);
        add_balance(&env, &to, amount);
        Transfer { from, to, amount }.publish(&env);
    }

    fn transfer_from(env: Env, spender: Address, from: Address, to: Address, amount: i128) {
        spender.require_auth();
        check_non_negative(&env, amount);
        spend_allowance(&env, &from, &spender, amount);
        spend_balance(&env, &from, amount);
        add_balance(&env, &to, amount);
        Transfer { from, to, amount }.publish(&env);
    }

    fn burn(env: Env, from: Address, amount: i128) {
        from.require_auth();
        check_non_negative(&env, amount);
        spend_balance(&env, &from, amount);
        Burn { from, amount }.publish(&env);
    }

    fn burn_from(env: Env, spender: Address, from: Address, amount: i128) {
        spender.require_auth();
        check_non_negative(&env, amount);
        spend_allowance(&env, &from, &spender, amount);
        spend_balance(&env, &from, amount);
        Burn { from, amount }.publish(&env);
    }

    fn decimals(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&DataKey::Decimals)
            .unwrap_or(7)
    }

    fn name(env: Env) -> String {
        env.storage().instance().get(&DataKey::Name).unwrap()
    }

    fn symbol(env: Env) -> String {
        env.storage().instance().get(&DataKey::Symbol).unwrap()
    }
}

fn check_non_negative(env: &Env, amount: i128) {
    if amount < 0 {
        panic_with_error!(env, TokenError::NegativeAmount);
    }
}

fn read_balance(env: &Env, id: &Address) -> i128 {
    let key = DataKey::Balance(id.clone());
    match env.storage().persistent().get::<_, i128>(&key) {
        Some(b) => {
            env.storage()
                .persistent()
                .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
            b
        }
        None => 0,
    }
}

/// Renews the instance and its wasm on every state change, so a token that is
/// in use never gets archived.
fn keep_alive(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
}

fn write_balance(env: &Env, id: &Address, amount: i128) {
    keep_alive(env);
    let key = DataKey::Balance(id.clone());
    env.storage().persistent().set(&key, &amount);
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
}

fn add_balance(env: &Env, id: &Address, amount: i128) {
    let b = read_balance(env, id);
    write_balance(env, id, b.checked_add(amount).expect("overflow"));
}

fn spend_balance(env: &Env, id: &Address, amount: i128) {
    let b = read_balance(env, id);
    if b < amount {
        panic_with_error!(env, TokenError::InsufficientBalance);
    }
    write_balance(env, id, b - amount);
}

fn read_allowance(env: &Env, from: &Address, spender: &Address) -> AllowanceValue {
    let key = DataKey::Allowance(from.clone(), spender.clone());
    match env.storage().temporary().get::<_, AllowanceValue>(&key) {
        Some(a) if a.expiration_ledger >= env.ledger().sequence() => a,
        Some(a) => AllowanceValue {
            amount: 0,
            expiration_ledger: a.expiration_ledger,
        },
        None => AllowanceValue {
            amount: 0,
            expiration_ledger: 0,
        },
    }
}

fn spend_allowance(env: &Env, from: &Address, spender: &Address, amount: i128) {
    let a = read_allowance(env, from, spender);
    if a.amount < amount {
        panic_with_error!(env, TokenError::InsufficientAllowance);
    }
    if amount > 0 {
        let key = DataKey::Allowance(from.clone(), spender.clone());
        env.storage().temporary().set(
            &key,
            &AllowanceValue {
                amount: a.amount - amount,
                expiration_ledger: a.expiration_ledger,
            },
        );
    }
}

#[cfg(test)]
mod test {
    extern crate std;
    use super::*;
    use soroban_sdk::testutils::{storage::Instance as _, Address as _, Ledger};

    fn deploy(env: &Env) -> (Address, TestTokenClient<'_>) {
        let admin = Address::generate(env);
        let id = env.register(
            TestToken,
            (
                admin.clone(),
                String::from_str(env, "Test USD Coin"),
                String::from_str(env, "tUSDC"),
                7u32,
            ),
        );
        (admin, TestTokenClient::new(env, &id))
    }

    #[test]
    fn faucet_transfer_and_cooldown() {
        let env = Env::default();
        env.mock_all_auths();
        let (_admin, t) = deploy(&env);
        let a = Address::generate(&env);
        let b = Address::generate(&env);

        assert_eq!(t.faucet(&a), 100_0000000);
        assert_eq!(t.balance(&a), 100_0000000);
        assert!(t.try_faucet(&a).is_err());

        env.ledger()
            .with_mut(|l| l.sequence_number += FAUCET_COOLDOWN_LEDGERS);
        t.faucet(&a);
        assert_eq!(t.balance(&a), 200_0000000);

        t.transfer(&a, &b, &5_0000000);
        assert_eq!(t.balance(&b), 5_0000000);
        assert_eq!(t.symbol(), String::from_str(&env, "tUSDC"));
        assert_eq!(t.decimals(), 7);
    }

    #[test]
    fn activity_keeps_the_contract_alive() {
        let env = Env::default();
        env.mock_all_auths();
        let (_admin, t) = deploy(&env);
        let a = Address::generate(&env);
        let instance_ttl = || env.as_contract(&t.address, || env.storage().instance().get_ttl());
        assert!(instance_ttl() < TTL_THRESHOLD);

        t.faucet(&a);

        assert_eq!(instance_ttl(), TTL_EXTEND_TO);
    }

    #[test]
    fn allowance_flow() {
        let env = Env::default();
        env.mock_all_auths();
        let (_admin, t) = deploy(&env);
        let a = Address::generate(&env);
        let s = Address::generate(&env);
        t.mint(&a, &1000);
        t.approve(&a, &s, &600, &(env.ledger().sequence() + 100));
        t.transfer_from(&s, &a, &s, &400);
        assert_eq!(t.allowance(&a, &s), 200);
        assert!(t.try_transfer_from(&s, &a, &s, &300).is_err());
        t.burn(&a, &100);
        assert_eq!(t.balance(&a), 500);
    }
}
