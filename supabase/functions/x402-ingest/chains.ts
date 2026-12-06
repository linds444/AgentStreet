// Canonical addresses and instruction layouts come from the x402 repository and Circle.
export const BASE_USDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
export const SOLANA_USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
export const CHANNEL_PROGRAM = 'CHNLxYvVA28MJP9PrFuDXccuoGXAx7jBacfLEkahyGsX';
export const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const PROXIES = ['0x402085c248eea27d92e8b30b2c58ed07f9e20001', '0x4020a4f3b7b90cca423b9fabcc0ce57c6c240002'];
const SETTLEMENT_TOPICS = [
  '0x97088ec3606cfe8cc112180570d03fcde05f9b8e1bfef8e27784eaf5dd5691b6',
  '0xde5b89d10fc800c459329c382fabfcad0be0ed7e5328e01fae04e507b09ef5d8',
];
const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

export type Settlement = {
  tx_ref: string;
  event_index: number;
  settled_at: string;
  payer: string;
  receiver: string;
  amount_atomic: string;
  evidence: 'protocol_contract' | 'protocol_program' | 'attested_settlement';
  submitter?: string;
  facilitator?: string;
  service_id?: string;
  service_name?: string;
  category?: string;
};

export type Checkpoint = {
  block?: number;
  log?: number;
  head?: string;
  before?: string;
  nextHead?: string;
  nextHeadAt?: string;
  cursor?: string;
};

export type Batch = {
  rows: Settlement[];
  checkpoint: Checkpoint;
  from: string | null;
  through: string | null;
  backlog: boolean;
};

type BaseLog = { address: string; topics: string[]; data: string; logIndex: string; blockNumber: string; transactionHash: string };
type BaseReceipt = { status: string; to: string | null; from: string; logs: BaseLog[]; transactionHash: string };
type Block = { number: string; timestamp: string };
type Signature = { signature: string; blockTime: number | null; err: unknown };
type Instruction = { programId: string; accounts?: string[]; data?: string; parsed?: { type: string; info: Record<string, unknown> } };
type SolanaTx = {
  blockTime: number | null;
  transaction: { signatures: string[]; message: { accountKeys: { pubkey: string }[]; instructions: Instruction[] } };
  meta: {
    err: unknown;
    innerInstructions: { index: number; instructions: Instruction[] }[] | null;
    preTokenBalances: TokenBalance[];
    postTokenBalances: TokenBalance[];
  } | null;
};
type TokenBalance = { accountIndex: number; mint: string; owner?: string };
export type Rpc = <T>(method: string, params: unknown[]) => Promise<T>;

export function rpc(url: string): Rpc {
  return async <T>(method: string, params: unknown[]) => {
    const response = await fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      signal: AbortSignal.timeout(9000),
    });
    if (!response.ok) throw new Error(`RPC HTTP ${response.status}`);
    const data = await response.json() as { result?: T; error?: { code: number } };
    if (data.error || data.result === undefined) throw new Error(`RPC ${method} failed (${data.error?.code ?? 'bad response'})`);
    return data.result;
  };
}

function time(seconds: number) {
  return new Date(seconds * 1000).toISOString();
}

function baseTransfers(receipt: BaseReceipt, settledAt: string): Settlement[] {
  if (receipt.status !== '0x1') return [];
  return receipt.logs.flatMap(log => {
    if (log.address.toLowerCase() !== BASE_USDC || log.topics.length !== 3 || log.topics[0] !== TRANSFER ||
        !/^0x[0-9a-f]{64}$/i.test(log.topics[1]) || !/^0x[0-9a-f]{64}$/i.test(log.topics[2]) ||
        !/^0x[0-9a-f]{64}$/i.test(log.data) || BigInt(log.data) <= 0n) return [];
    return [{
      tx_ref: receipt.transactionHash.toLowerCase(), event_index: Number(log.logIndex), settled_at: settledAt,
      payer: '0x' + log.topics[1].slice(-40).toLowerCase(), receiver: '0x' + log.topics[2].slice(-40).toLowerCase(),
      amount_atomic: BigInt(log.data).toString(), evidence: 'protocol_contract', submitter: receipt.from.toLowerCase(),
    }];
  });
}

export function baseSettlement(receipt: BaseReceipt, settledAt: string): Settlement[] {
  if (!receipt.to || !PROXIES.includes(receipt.to.toLowerCase())) return [];
  const events = receipt.logs.filter(log => log.address.toLowerCase() === receipt.to?.toLowerCase() &&
    SETTLEMENT_TOPICS.includes(log.topics[0]));
  const transfers = baseTransfers(receipt, settledAt);
  return events.length === 1 && transfers.length === 1 ? transfers : [];
}

export async function scanBase(call: Rpc, checkpoint: Checkpoint): Promise<Batch> {
  if (await call<string>('eth_chainId', []) !== '0x2105') throw new Error('Unexpected Base chain ID');
  const latest = await call<Block>('eth_getBlockByNumber', ['finalized', false]);
  const tip = Number(latest.number);
  const from = Math.max(0, checkpoint.block ?? tip - 9000);
  if (from > tip) return { rows: [], checkpoint, from: null, through: time(Number(latest.timestamp)), backlog: false };
  const to = Math.min(tip, from + 11999);
  const hex = (value: number) => '0x' + value.toString(16);
  const logs = await call<BaseLog[]>('eth_getLogs', [{
    fromBlock: hex(from), toBlock: hex(to), address: PROXIES, topics: [SETTLEMENT_TOPICS],
  }]);
  const candidates = logs.filter(log => Number(log.blockNumber) !== from || Number(log.logIndex) > (checkpoint.log ?? -1))
    .sort((a, b) => Number(a.blockNumber) - Number(b.blockNumber) || Number(a.logIndex) - Number(b.logIndex));
  const slice = candidates.slice(0, 60);
  const cache = new Map<string, Promise<Block>>();
  const block = (ref: string) => {
    const prior = cache.get(ref);
    if (prior) return prior;
    const next = call<Block>('eth_getBlockByNumber', [ref, false]);
    cache.set(ref, next);
    return next;
  };
  const rows: Settlement[] = [];
  for (let i = 0; i < slice.length; i += 4) {
    const group = slice.slice(i, i + 4);
    rows.push(...(await Promise.all(group.map(async event => {
      const [receipt, b] = await Promise.all([
        call<BaseReceipt>('eth_getTransactionReceipt', [event.transactionHash]), block(event.blockNumber),
      ]);
      if (!receipt || receipt.transactionHash.toLowerCase() !== event.transactionHash.toLowerCase()) {
        throw new Error('Base receipt temporarily unavailable');
      }
      return baseSettlement(receipt, time(Number(b.timestamp)));
    }))).flat());
  }
  const last = slice.at(-1);
  const more = Boolean(last && candidates.length > slice.length);
  const covered = more && last ? Number(last.blockNumber) - 1 : to;
  return {
    rows: rows.filter((row, index) => rows.findIndex(other => other.tx_ref === row.tx_ref && other.event_index === row.event_index) === index),
    checkpoint: more && last ? { block: Number(last.blockNumber), log: Number(last.logIndex) } : { block: to + 1 },
    from: checkpoint.block === undefined ? time(Number((await block(hex(from))).timestamp)) : null,
    through: covered >= from ? time(Number((await block(hex(covered))).timestamp)) : null,
    backlog: more || to < tip,
  };
}

function decode58(value: string) {
  let number = 0n;
  for (const char of value) {
    const digit = BASE58.indexOf(char);
    if (digit < 0) return [];
    number = number * 58n + BigInt(digit);
  }
  const bytes: number[] = [];
  for (; number > 0n; number >>= 8n) bytes.unshift(Number(number & 255n));
  for (const char of value) { if (char !== '1') break; bytes.unshift(0); }
  return bytes;
}

function solanaTransfers(tx: SolanaTx, group: { index: number; instructions: Instruction[] }, payout?: { from: string; to: string; payer: string }): Settlement[] {
  if (!tx.meta || tx.meta.err || tx.blockTime === null) return [];
  const keys = tx.transaction.message.accountKeys.map(key => key.pubkey);
  const balances = [...(tx.meta.preTokenBalances ?? []), ...(tx.meta.postTokenBalances ?? [])];
  const owner = (address: unknown) => balances.find(row => row.mint === SOLANA_USDC && keys[row.accountIndex] === address)?.owner;
  return group.instructions.flatMap((instruction, ordinal) => {
    const info = instruction.parsed?.info;
    if (instruction.programId !== TOKEN_PROGRAM || !info || !['transfer', 'transferChecked'].includes(instruction.parsed?.type ?? '')) return [];
    if (payout && (info.source !== payout.from || info.destination !== payout.to)) return [];
    const payer = payout?.payer ?? owner(info.source);
    const receiver = owner(info.destination);
    const amount = (info.tokenAmount as { amount?: string } | undefined)?.amount ?? info.amount;
    if (!payer || !receiver || typeof amount !== 'string' || !/^[0-9]{1,25}$/.test(amount) || BigInt(amount) <= 0n) return [];
    return [{
      tx_ref: tx.transaction.signatures[0], event_index: group.index * 1000 + ordinal, settled_at: time(tx.blockTime!),
      payer, receiver, amount_atomic: amount, evidence: 'protocol_program',
      submitter: keys[0],
    }];
  });
}

export function solanaSettlement(tx: SolanaTx): Settlement[] {
  if (!tx.meta || tx.meta.err) return [];
  return (tx.meta.innerInstructions ?? []).flatMap(group => {
    const parent = tx.transaction.message.instructions[group.index];
    // Distribute is the payout instruction. Other operations include deposits and refunds.
    if (!parent || parent.programId !== CHANNEL_PROGRAM || !parent.data || decode58(parent.data)[0] !== 7 ||
        parent.accounts?.[7] !== SOLANA_USDC || parent.accounts[8] !== TOKEN_PROGRAM) return [];
    const payer = parent.accounts[1];
    const from = parent.accounts[3];
    const to = parent.accounts[5];
    if (!payer || !from || !to) return [];
    return solanaTransfers(tx, group, { payer, from, to });
  });
}

export async function scanSolana(call: Rpc, checkpoint: Checkpoint): Promise<Batch> {
  const genesis = await call<string>('getGenesisHash', []);
  if (!genesis.startsWith('5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp')) throw new Error('Unexpected Solana genesis hash');
  const limit = 16;
  const finalizedSlot = await call<number>('getSlot', [{ commitment:'finalized' }]);
  const batch = await call<Signature[]>('getSignaturesForAddress', [CHANNEL_PROGRAM, {
    limit, commitment: 'finalized', until: checkpoint.head,
    before: checkpoint.before,
  }]);
  const rows: Settlement[] = [];
  for (let i = 0; i < batch.length; i += 4) {
    rows.push(...(await Promise.all(batch.slice(i, i + 4).map(async candidate => {
      if (candidate.err) return [];
      const tx = await solanaTx(call, candidate.signature);
      if (!tx) throw new Error('Finalized Solana transaction temporarily unavailable');
      return solanaSettlement(tx);
    }))).flat());
  }
  const newest = batch[0];
  const oldest = batch.at(-1);
  const nextHead = checkpoint.nextHead ?? newest?.signature;
  const nextHeadAt = checkpoint.nextHeadAt ?? (newest?.blockTime ? time(newest.blockTime) : undefined);
  const more = Boolean(checkpoint.head && oldest && batch.length === limit);
  const finalizedAt = !more ? await call<number | null>('getBlockTime', [finalizedSlot]) : null;
  return {
    rows,
    checkpoint: more ? { head: checkpoint.head, before: oldest?.signature, nextHead, nextHeadAt } :
      { head: nextHead ?? checkpoint.head },
    from: !checkpoint.head && oldest?.blockTime ? time(oldest.blockTime) : null,
    through: more ? null : finalizedAt ? time(finalizedAt) : nextHeadAt ?? null,
    backlog: more,
  };
}

export function solanaTx(call: Rpc, signature: string) {
  return call<SolanaTx | null>('getTransaction', [signature, {
    commitment: 'finalized', encoding: 'jsonParsed', maxSupportedTransactionVersion: 1,
  }]);
}

export { baseTransfers, solanaTransfers };
