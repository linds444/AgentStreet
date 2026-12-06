import { baseSettlement, baseTransfers, solanaSettlement, solanaTransfers, solanaTx, type Batch, type Checkpoint, type Rpc, type Settlement } from './chains.ts';

type Claim = {
  tx_ref: string;
  event_index: number;
  payer: string;
  receiver: string;
  amount_atomic: string;
  service_id?: string;
  service_name?: string;
  category?: string;
  facilitator?: string;
};

function validClaim(value: Claim, network: 'base' | 'solana') {
  const wallet = network === 'base' ? /^0x[a-f0-9]{40}$/ : /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
  const tx = network === 'base' ? /^0x[a-f0-9]{64}$/ : /^[1-9A-HJ-NP-Za-km-z]{64,90}$/;
  const label = (text: unknown, max: number) => typeof text === 'string' && text.length > 0 && text.length <= max && !/\p{Cc}/u.test(text);
  return Boolean(value) && tx.test(value.tx_ref) && wallet.test(value.payer) && wallet.test(value.receiver) &&
    Number.isInteger(value.event_index) && value.event_index >= 0 && value.event_index <= 1_000_000 &&
    typeof value.amount_atomic === 'string' && /^[1-9][0-9]{0,24}$/.test(value.amount_atomic) &&
    ((value.service_id === undefined && value.service_name === undefined) ||
      (typeof value.service_id === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value.service_id) && label(value.service_name,160))) &&
    (value.category === undefined || Boolean(value.service_id && label(value.category,80))) &&
    (value.facilitator === undefined || label(value.facilitator,80));
}

export async function scanEvidence(url: string, network: 'base' | 'solana', call: Rpc, checkpoint: Checkpoint): Promise<Batch> {
  const source = new URL(url);
  if (source.protocol !== 'https:' || source.username || source.password) throw new Error('Invalid evidence endpoint');
  if (checkpoint.cursor) source.searchParams.set('cursor', checkpoint.cursor);
  source.searchParams.set('limit', '12');
  const response = await fetch(source, { redirect:'error', signal:AbortSignal.timeout(9000) });
  if (!response.ok) throw new Error(`Evidence HTTP ${response.status}`);
  const page = await response.json() as {
    items: Claim[]; cursor: string; has_more: boolean; coverage_from?: string; covered_through?: string;
  };
  if (!Array.isArray(page.items) || page.items.length > 12 || typeof page.cursor !== 'string' ||
      page.cursor.length > 512 || typeof page.has_more !== 'boolean' ||
      (page.items.length > 0 && page.cursor === checkpoint.cursor)) throw new Error('Invalid evidence page');

  if (network === 'base' && await call<string>('eth_chainId', []) !== '0x2105') throw new Error('Unexpected Base chain ID');
  if (network === 'solana' && !(await call<string>('getGenesisHash', [])).startsWith('5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp')) {
    throw new Error('Unexpected Solana genesis hash');
  }
  const finalBlock = network === 'base' ? await call<{number:string}>('eth_getBlockByNumber',['finalized',false]) : null;
  const rows: Settlement[] = [];
  for (const claim of page.items) {
    if (!validClaim(claim,network)) throw new Error('Invalid settlement attestation');
    let candidates: Settlement[];
    if (network === 'base') {
      const receipt = await call<(Parameters<typeof baseTransfers>[0] & {blockNumber:string}) | null>('eth_getTransactionReceipt',[claim.tx_ref]);
      if (!receipt || Number(receipt.blockNumber) > Number(finalBlock?.number)) throw new Error('Attested Base transaction is pending');
      const block = await call<{timestamp:string}>('eth_getBlockByNumber',[receipt.blockNumber,false]);
      const settledAt = new Date(Number(block.timestamp)*1000).toISOString();
      candidates = [...baseSettlement(receipt,settledAt), ...baseTransfers(receipt,settledAt)];
    } else {
      const tx = await solanaTx(call,claim.tx_ref);
      if (!tx) throw new Error('Attested Solana transaction is pending');
      candidates = [
        ...solanaSettlement(tx),
        ...tx.transaction.message.instructions.flatMap((instruction,index) => solanaTransfers(tx,{index,instructions:[instruction]})),
      ];
    }
    const match = candidates.find(row => row.tx_ref === claim.tx_ref && row.event_index === claim.event_index &&
      row.payer === claim.payer && row.receiver === claim.receiver && row.amount_atomic === claim.amount_atomic);
    if (!match) throw new Error('Attested transfer does not match finalized chain data');
    if (rows.some(row => row.tx_ref === match.tx_ref && row.event_index === match.event_index)) continue;
    rows.push({ ...match, service_id:claim.service_id, service_name:claim.service_name, category:claim.category,
      facilitator:claim.facilitator, evidence:'attested_settlement' });
  }
  const stamp = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value)) && Date.parse(value) <= Date.now()
    ? new Date(value).toISOString() : null;
  return { rows, checkpoint:{ cursor:page.cursor }, from:stamp(page.coverage_from), through:stamp(page.covered_through), backlog:page.has_more };
}
