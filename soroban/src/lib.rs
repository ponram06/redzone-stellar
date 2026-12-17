#![no_std]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, token, xdr::ToXdr, Address, Bytes, BytesN,
    Env,
};

// Native Stellar Asset Contract derived from the TESTNET passphrase.
// No caller-selected token contracts or upgrade authority.
const XLM: &str = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
const MAX_WINDOW: u32 = 100_000;

#[contracterror]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    InvalidAmount = 1,
    InvalidExpiry = 2,
    InvalidParties = 3,
    Duplicate = 4,
    Missing = 5,
    Closed = 6,
    Expired = 7,
    TooEarly = 8,
    EmptyProof = 9,
}

#[contracttype]
#[derive(Clone)]
pub enum State {
    Funded,
    Paid(BytesN<32>),
    Refunded,
}

#[contracttype]
#[derive(Clone)]
pub struct Bounty {
    pub player: Address,
    pub referee: Address,
    pub pq_key: BytesN<2592>,
    pub amount: i128,
    pub expiry: u32,
    pub state: State,
}

type Key = (Address, u32);

fn open(env: &Env, key: &Key) -> Result<Bounty, Error> {
    let b: Bounty = env.storage().persistent().get(key).ok_or(Error::Missing)?;
    if !matches!(b.state, State::Funded) {
        return Err(Error::Closed);
    }
    Ok(b)
}

fn send(env: &Env, from: &Address, to: &Address, amount: i128) {
    token::Client::new(env, &Address::from_str(env, XLM)).transfer(from, to, &amount);
}

#[contract]
pub struct Escrow;

#[contractimpl]
impl Escrow {
    pub fn fund(
        env: Env,
        sponsor: Address,
        id: u32,
        player: Address,
        referee: Address,
        pq_key: BytesN<2592>,
        amount: i128,
        expiry: u32,
    ) -> Result<(), Error> {
        if amount <= 0 || amount > i64::MAX as i128 {
            return Err(Error::InvalidAmount);
        }
        let now = env.ledger().sequence();
        if expiry <= now || expiry - now > MAX_WINDOW {
            return Err(Error::InvalidExpiry);
        }
        let vault = env.current_contract_address();
        if sponsor == player
            || sponsor == referee
            || player == referee
            || sponsor == vault
            || player == vault
            || referee == vault
        {
            return Err(Error::InvalidParties);
        }
        let key = (sponsor.clone(), id);
        let store = env.storage().persistent();
        if store.has(&key) {
            return Err(Error::Duplicate);
        }
        sponsor.require_auth();
        store.set(
            &key,
            &Bounty {
                player,
                referee,
                pq_key,
                amount,
                expiry,
                state: State::Funded,
            },
        );
        store.extend_ttl(&key, MAX_WINDOW, MAX_WINDOW + 20_000);
        // Any transfer failure rolls back the record as part of the invocation.
        send(&env, &sponsor, &vault, amount);
        Ok(())
    }

    pub fn pay(
        env: Env,
        sponsor: Address,
        id: u32,
        proof: BytesN<32>,
        signature: BytesN<4627>,
    ) -> Result<(), Error> {
        let key = (sponsor, id);
        let mut b = open(&env, &key)?;
        if env.ledger().sequence() >= b.expiry {
            return Err(Error::Expired);
        }
        if proof == BytesN::from_array(&env, &[0; 32]) {
            return Err(Error::EmptyProof);
        }
        b.referee.require_auth();
        // The immutable key is selected by the sponsor. Bind the verdict to this
        // network, contract and unique bounty, even if replay digests coincide.
        let message = (
            env.ledger().network_id(),
            env.current_contract_address(),
            key.0.clone(),
            id,
            b.player.clone(),
            b.referee.clone(),
            b.amount,
            b.expiry,
            proof.clone(),
        )
            .to_xdr(&env);
        env.crypto().ml_dsa_87_verify(
            &b.pq_key,
            &message,
            &signature,
            &Bytes::from_slice(&env, b"RedZone/pay/v2"),
        );
        b.state = State::Paid(proof);
        env.storage().persistent().set(&key, &b);
        send(&env, &env.current_contract_address(), &b.player, b.amount);
        Ok(())
    }

    // Anyone can trigger recovery, but the destination is always the sponsor.
    pub fn refund(env: Env, sponsor: Address, id: u32) -> Result<(), Error> {
        let key = (sponsor.clone(), id);
        let mut b = open(&env, &key)?;
        if env.ledger().sequence() < b.expiry {
            return Err(Error::TooEarly);
        }
        b.state = State::Refunded;
        env.storage().persistent().set(&key, &b);
        send(&env, &env.current_contract_address(), &sponsor, b.amount);
        Ok(())
    }

    pub fn get(env: Env, sponsor: Address, id: u32) -> Option<Bounty> {
        env.storage().persistent().get(&(sponsor, id))
    }
}
