//! Locks World outcome tokens as a giveaway prize.
//!
//! create: the creator moves `amount_each * max_claims` tokens into a vault owned by the giveaway.
//! claim:  a wallet takes `amount_each` once, before `claim_end`, if the gate (when set) co-signs.
//! close:  after `claim_end` (or once every claim is taken) the creator takes back what is left.
//!
//! The vault is a Token-2022 account whose owner is the giveaway address. World's market account
//! is permanent delegate on outcome mints, so at settlement it can burn the vault's tokens and pay
//! CASH to the vault's CASH account if one exists. `close` sweeps both.
//!
//! Size matters here: a program's rent is paid per byte. Three habits keep this one small. Bytes
//! are read and written through `le` and `put`, which cannot panic. System and token instructions
//! are built by hand, not through the library's serde builders. Calls into other programs pass the
//! caller's whole account list instead of cloning accounts one by one.

use solana_program::{
    account_info::{next_account_info, AccountInfo},
    clock::Clock,
    entrypoint,
    entrypoint::ProgramResult,
    instruction::{AccountMeta, Instruction},
    program::{invoke, invoke_signed},
    program_error::ProgramError,
    pubkey,
    pubkey::Pubkey,
    rent::Rent,
    system_program,
    sysvar::Sysvar,
};

pub const TOKEN_2022: Pubkey = pubkey!("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb");
pub const ATA_PROGRAM: Pubkey = pubkey!("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
pub const CASH_MINT: Pubkey = pubkey!("CASHx9KJUStyftLFWGvEVf59SGeG9sh5FfcnZMVPCASH");

const GIVEAWAY_SEED: &[u8] = b"giveaway";
const CLAIM_SEED: &[u8] = b"claim";
const TAG: u8 = 1;
pub const GIVEAWAY_LEN: usize = 130;
/// A receipt is the giveaway's address followed by the claimant's.
pub const RECEIPT_LEN: usize = 64;

#[repr(u32)]
pub enum Error {
    BadAccount = 1,
    BadAmount,
    ClaimsClosed,
    AllClaimed,
    AlreadyClaimed,
    GateMustSign,
    TooEarlyToClose,
}
fn err(e: Error) -> ProgramError {
    ProgramError::Custom(e as u32)
}

/// Reads `N` bytes at `at`. Out of range gives zeros; callers check lengths first.
fn le<const N: usize>(d: &[u8], at: usize) -> [u8; N] {
    let mut b = [0u8; N];
    if let Some(s) = d.get(at..at + N) {
        b.copy_from_slice(s);
    }
    b
}

/// Writes `bytes` at `at`. Out of range writes nothing.
fn put(d: &mut [u8], at: usize, bytes: &[u8]) {
    if let Some(s) = d.get_mut(at..at + bytes.len()) {
        s.copy_from_slice(bytes);
    }
}

// The default panic handler formats its message, which pulls Rust's text formatting into the
// binary. This one logs a fixed line.
#[cfg(all(feature = "custom-panic", target_os = "solana"))]
#[no_mangle]
fn custom_panic(_: &core::panic::PanicInfo<'_>) {
    solana_program::log::sol_log("giveaway: panic");
}

pub struct Giveaway {
    pub bump: u8,
    pub creator: Pubkey,
    pub mint: Pubkey,
    pub gate: Pubkey, // all zeros: anyone may claim
    pub id: u64,
    pub amount_each: u64,
    pub max_claims: u32,
    pub claimed: u32,
    pub claim_end: i64,
}

impl Giveaway {
    fn load(acc: &AccountInfo, program_id: &Pubkey) -> Result<Self, ProgramError> {
        if acc.owner != program_id {
            return Err(err(Error::BadAccount));
        }
        let d = acc.try_borrow_data()?;
        if d.len() != GIVEAWAY_LEN || d.first() != Some(&TAG) {
            return Err(err(Error::BadAccount));
        }
        Ok(Self {
            bump: le::<1>(&d, 1)[0],
            creator: Pubkey::new_from_array(le(&d, 2)),
            mint: Pubkey::new_from_array(le(&d, 34)),
            gate: Pubkey::new_from_array(le(&d, 66)),
            id: u64::from_le_bytes(le(&d, 98)),
            amount_each: u64::from_le_bytes(le(&d, 106)),
            max_claims: u32::from_le_bytes(le(&d, 114)),
            claimed: u32::from_le_bytes(le(&d, 118)),
            claim_end: i64::from_le_bytes(le(&d, 122)),
        })
    }

    fn store(&self, acc: &AccountInfo) -> ProgramResult {
        let mut d = acc.try_borrow_mut_data()?;
        put(&mut d, 0, &[TAG, self.bump]);
        put(&mut d, 2, self.creator.as_ref());
        put(&mut d, 34, self.mint.as_ref());
        put(&mut d, 66, self.gate.as_ref());
        put(&mut d, 98, &self.id.to_le_bytes());
        put(&mut d, 106, &self.amount_each.to_le_bytes());
        put(&mut d, 114, &self.max_claims.to_le_bytes());
        put(&mut d, 118, &self.claimed.to_le_bytes());
        put(&mut d, 122, &self.claim_end.to_le_bytes());
        Ok(())
    }
}

entrypoint!(process);

pub fn process(program_id: &Pubkey, accounts: &[AccountInfo], data: &[u8]) -> ProgramResult {
    match data.split_first() {
        Some((0, rest)) => create(program_id, accounts, rest),
        Some((1, _)) => claim(program_id, accounts),
        Some((2, _)) => close(program_id, accounts),
        _ => Err(ProgramError::InvalidInstructionData),
    }
}

/// A derived address and its bump. Fails instead of panicking if none exists.
fn derive(seeds: &[&[u8]], program_id: &Pubkey) -> Result<(Pubkey, u8), ProgramError> {
    Pubkey::try_find_program_address(seeds, program_id).ok_or(err(Error::BadAccount))
}

/// Token account layout shared by SPL Token and Token-2022: mint 0..32, owner 32..64, amount 64..72.
fn token_account(acc: &AccountInfo, mint: &Pubkey, owner: &Pubkey) -> Result<u64, ProgramError> {
    if acc.owner != &TOKEN_2022 {
        return Err(err(Error::BadAccount));
    }
    let d = acc.try_borrow_data()?;
    if d.len() < 165 || d.get(0..32) != Some(mint.as_ref()) || d.get(32..64) != Some(owner.as_ref()) {
        return Err(err(Error::BadAccount));
    }
    Ok(u64::from_le_bytes(le(&d, 64)))
}

fn decimals(mint: &AccountInfo) -> Result<u8, ProgramError> {
    if mint.owner != &TOKEN_2022 {
        return Err(err(Error::BadAccount));
    }
    let d = mint.try_borrow_data()?;
    d.get(44).copied().ok_or(err(Error::BadAccount))
}

/// Token-2022 TransferChecked, signed by `auth`.
fn transfer_ix(src: &Pubkey, mint: &Pubkey, dst: &Pubkey, auth: &Pubkey, amount: u64, dec: u8) -> Instruction {
    let mut data = [12u8; 10];
    put(&mut data, 1, &amount.to_le_bytes());
    data[9] = dec;
    Instruction {
        program_id: TOKEN_2022,
        accounts: vec![
            AccountMeta::new(*src, false),
            AccountMeta::new_readonly(*mint, false),
            AccountMeta::new(*dst, false),
            AccountMeta::new_readonly(*auth, true),
        ],
        data: data.to_vec(),
    }
}

/// Token-2022 CloseAccount: closes an empty token account and sends its rent to `to`.
fn close_ix(account: &Pubkey, to: &Pubkey, auth: &Pubkey) -> Instruction {
    Instruction {
        program_id: TOKEN_2022,
        accounts: vec![AccountMeta::new(*account, false), AccountMeta::new(*to, false), AccountMeta::new_readonly(*auth, true)],
        data: vec![9],
    }
}

/// A System Program instruction: 1 assign, 2 transfer, 8 allocate.
fn system_ix(tag: u32, body: &[u8], accounts: Vec<AccountMeta>) -> Instruction {
    let mut data = [0u8; 36];
    put(&mut data, 0, &tag.to_le_bytes());
    put(&mut data, 4, body);
    Instruction { program_id: system_program::ID, accounts, data: data[..4 + body.len()].to_vec() }
}

/// Creates a program-owned account at a derived address, even if someone sent lamports there first.
/// `all` is the instruction's account list and must include the payer, the account and the System Program.
fn create_pda(all: &[AccountInfo], payer: &Pubkey, acc: &AccountInfo, space: usize, program_id: &Pubkey, seeds: &[&[u8]]) -> ProgramResult {
    // Rent-exempt minimum: lamports_per_byte_year * threshold * (128 + space). Mainnet moved the threshold from
    // 2.0 to 1.0 (5,080 lamports a byte, checked 4 Dec 2026); the local validator still uses 2.0. The library's
    // `minimum_balance` multiplies by the float; this keeps float multiplication out of the binary.
    // ponytail: thresholds other than 1 and 2 round up to the next whole number of years.
    let rent = Rent::get()?;
    let years = if rent.exemption_threshold <= 1.0 { 1 } else if rent.exemption_threshold <= 2.0 { 2 } else { 3 };
    let need = rent.lamports_per_byte_year * years * (128 + space as u64);
    let have = **acc.try_borrow_lamports()?;
    if have < need {
        let pay = system_ix(2, &(need - have).to_le_bytes(), vec![AccountMeta::new(*payer, true), AccountMeta::new(*acc.key, false)]);
        invoke(&pay, all)?;
    }
    invoke_signed(&system_ix(8, &(space as u64).to_le_bytes(), vec![AccountMeta::new(*acc.key, true)]), all, &[seeds])?;
    invoke_signed(&system_ix(1, program_id.as_ref(), vec![AccountMeta::new(*acc.key, true)]), all, &[seeds])
}

fn create(program_id: &Pubkey, accounts: &[AccountInfo], data: &[u8]) -> ProgramResult {
    let it = &mut accounts.iter();
    let creator = next_account_info(it)?;
    let giveaway = next_account_info(it)?;
    let mint = next_account_info(it)?;
    let creator_token = next_account_info(it)?;
    let vault = next_account_info(it)?;
    let token_program = next_account_info(it)?;
    let system = next_account_info(it)?;

    if data.len() != 60 {
        return Err(ProgramError::InvalidInstructionData);
    }
    let id = u64::from_le_bytes(le(data, 0));
    let amount_each = u64::from_le_bytes(le(data, 8));
    let max_claims = u32::from_le_bytes(le(data, 16));
    let claim_end = i64::from_le_bytes(le(data, 20));
    let gate = Pubkey::new_from_array(le(data, 28));

    if !creator.is_signer || token_program.key != &TOKEN_2022 || system.key != &system_program::ID {
        return Err(err(Error::BadAccount));
    }
    if amount_each == 0 || max_claims == 0 || claim_end <= Clock::get()?.unix_timestamp {
        return Err(err(Error::BadAmount));
    }
    let total = amount_each.checked_mul(max_claims as u64).ok_or(err(Error::BadAmount))?;

    let id_bytes = id.to_le_bytes();
    let (address, bump) = derive(&[GIVEAWAY_SEED, creator.key.as_ref(), &id_bytes], program_id)?;
    if giveaway.key != &address || !giveaway.try_borrow_data()?.is_empty() {
        return Err(err(Error::BadAccount));
    }
    let dec = decimals(mint)?;
    token_account(vault, mint.key, giveaway.key)?;

    create_pda(accounts, creator.key, giveaway, GIVEAWAY_LEN, program_id, &[GIVEAWAY_SEED, creator.key.as_ref(), &id_bytes, &[bump]])?;
    Giveaway { bump, creator: *creator.key, mint: *mint.key, gate, id, amount_each, max_claims, claimed: 0, claim_end }
        .store(giveaway)?;

    invoke(&transfer_ix(creator_token.key, mint.key, vault.key, creator.key, total, dec), accounts)
}

fn claim(program_id: &Pubkey, accounts: &[AccountInfo]) -> ProgramResult {
    let it = &mut accounts.iter();
    let claimant = next_account_info(it)?;
    let payer = next_account_info(it)?; // pays the receipt's rent; the claimant, or whoever sponsors the claim
    let giveaway = next_account_info(it)?;
    let receipt = next_account_info(it)?;
    let mint = next_account_info(it)?;
    let vault = next_account_info(it)?;
    let claimant_token = next_account_info(it)?;
    let token_program = next_account_info(it)?;
    let system = next_account_info(it)?;

    let mut g = Giveaway::load(giveaway, program_id)?;
    if !claimant.is_signer
        || !payer.is_signer
        || token_program.key != &TOKEN_2022
        || system.key != &system_program::ID
        || mint.key != &g.mint
    {
        return Err(err(Error::BadAccount));
    }
    if g.gate != Pubkey::default() {
        let gate = next_account_info(it)?;
        if gate.key != &g.gate || !gate.is_signer {
            return Err(err(Error::GateMustSign));
        }
    }
    if Clock::get()?.unix_timestamp > g.claim_end {
        return Err(err(Error::ClaimsClosed));
    }
    if g.claimed >= g.max_claims {
        return Err(err(Error::AllClaimed));
    }
    token_account(vault, &g.mint, giveaway.key)?;
    token_account(claimant_token, &g.mint, claimant.key)?;

    // One receipt per wallet per giveaway. Its existence is the "already claimed" flag.
    let (receipt_address, receipt_bump) = derive(&[CLAIM_SEED, giveaway.key.as_ref(), claimant.key.as_ref()], program_id)?;
    if receipt.key != &receipt_address {
        return Err(err(Error::BadAccount));
    }
    if receipt.owner == program_id {
        return Err(err(Error::AlreadyClaimed));
    }
    // The receipt records the giveaway and the claimant, so anyone can list a giveaway's claims.
    // ponytail: receipts are never closed, so each claim leaves about 0.0013 SOL of rent behind.
    // Add a close-receipt instruction if giveaways get large.
    create_pda(accounts, payer.key, receipt, RECEIPT_LEN, program_id, &[CLAIM_SEED, giveaway.key.as_ref(), claimant.key.as_ref(), &[receipt_bump]])?;
    {
        let mut d = receipt.try_borrow_mut_data()?;
        put(&mut d, 0, giveaway.key.as_ref());
        put(&mut d, 32, claimant.key.as_ref());
    }

    g.claimed += 1;
    g.store(giveaway)?;

    let id_bytes = g.id.to_le_bytes();
    invoke_signed(
        &transfer_ix(vault.key, mint.key, claimant_token.key, giveaway.key, g.amount_each, decimals(mint)?),
        accounts,
        &[&[GIVEAWAY_SEED, g.creator.as_ref(), &id_bytes, &[g.bump]]],
    )
}

fn close(program_id: &Pubkey, accounts: &[AccountInfo]) -> ProgramResult {
    let it = &mut accounts.iter();
    let creator = next_account_info(it)?;
    let giveaway = next_account_info(it)?;
    let mint = next_account_info(it)?;
    let vault = next_account_info(it)?;
    let creator_token = next_account_info(it)?;
    let token_program = next_account_info(it)?;
    let cash_mint = next_account_info(it)?;
    let vault_cash = next_account_info(it)?;
    let creator_cash = next_account_info(it)?;

    let g = Giveaway::load(giveaway, program_id)?;
    if !creator.is_signer || creator.key != &g.creator || token_program.key != &TOKEN_2022 || mint.key != &g.mint {
        return Err(err(Error::BadAccount));
    }
    if Clock::get()?.unix_timestamp <= g.claim_end && g.claimed < g.max_claims {
        return Err(err(Error::TooEarlyToClose));
    }
    let id_bytes = g.id.to_le_bytes();
    let seeds: &[&[u8]] = &[GIVEAWAY_SEED, g.creator.as_ref(), &id_bytes, &[g.bump]];

    // Unclaimed outcome tokens go back, then the vault account is closed and its rent returned.
    let left = token_account(vault, &g.mint, giveaway.key)?;
    if left > 0 {
        invoke_signed(&transfer_ix(vault.key, mint.key, creator_token.key, giveaway.key, left, decimals(mint)?), accounts, &[seeds])?;
    }
    invoke_signed(&close_ix(vault.key, creator.key, giveaway.key), accounts, &[seeds])?;

    // If the market settled first, World may have paid CASH into the vault's CASH account.
    // The address is derived here so the sweep cannot be skipped by passing another account.
    let (cash_address, _) = derive(&[giveaway.key.as_ref(), TOKEN_2022.as_ref(), CASH_MINT.as_ref()], &ATA_PROGRAM)?;
    if cash_mint.key != &CASH_MINT || vault_cash.key != &cash_address {
        return Err(err(Error::BadAccount));
    }
    if !vault_cash.try_borrow_data()?.is_empty() {
        let cash = token_account(vault_cash, &CASH_MINT, giveaway.key)?;
        if cash > 0 {
            // ponytail: CASH has a transfer-hook slot with no program set (checked 3 Dec 2026). If World
            // sets one, this transfer needs the hook's accounts and `close` must be upgraded to pass them.
            invoke_signed(&transfer_ix(vault_cash.key, cash_mint.key, creator_cash.key, giveaway.key, cash, decimals(cash_mint)?), accounts, &[seeds])?;
        }
        invoke_signed(&close_ix(vault_cash.key, creator.key, giveaway.key), accounts, &[seeds])?;
    }

    // Delete the giveaway record: clear its tag so it can never be loaded again, and return its rent.
    // An account with no lamports is removed when the transaction ends.
    put(&mut giveaway.try_borrow_mut_data()?, 0, &[0]);
    let rent = **giveaway.try_borrow_lamports()?;
    **giveaway.try_borrow_mut_lamports()? = 0;
    **creator.try_borrow_mut_lamports()? += rent;
    Ok(())
}
