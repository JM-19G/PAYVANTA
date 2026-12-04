import { decodeEventLog } from "viem";
import { ADDRESSES, EXPLORER, payablesAbi } from "@/lib/aevum";

const INVOICE_PAID_TOPIC = "0x41b01a69040bf4730a16a3b92c0fd31b8eb972b999135a92d95d0a2830345006";

type Topics = [`0x${string}`, ...`0x${string}`[]];

export async function GET(request: Request) {
  const owner = new URL(request.url).searchParams.get("owner")?.toLowerCase() ?? null;

  const url =
    `${EXPLORER}/api?module=logs&action=getLogs&fromBlock=0&toBlock=latest` +
    `&address=${ADDRESSES.payables}&topic0=${INVOICE_PAID_TOPIC}`;

  let res: Response;
  try {
    res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(30_000) });
  } catch (e) {
    const cause = (e as { cause?: { code?: string; message?: string } })?.cause;
    console.error("activity fetch failed:", (e as Error)?.message, cause?.code ?? cause?.message ?? "");
    return Response.json({ error: "Could not reach the Aevum explorer." }, { status: 502 });
  }
  if (!res.ok) return Response.json({ error: "The Aevum explorer returned an error." }, { status: 502 });

  const body = await res.json().catch(() => null);
  const rows: Array<Record<string, unknown>> = Array.isArray(body?.result) ? body.result : [];

  const items = [];
  for (const row of rows) {
    try {
      const event = decodeEventLog({
        abi: payablesAbi,
        eventName: "InvoicePaid",
        data: row.data as `0x${string}`,
        topics: row.topics as Topics,
      });
      if (owner && event.args.owner.toLowerCase() !== owner) continue;
      items.push({
        hash: String(row.transactionHash),
        block: Number(BigInt(String(row.blockNumber))),
        logIndex: Number(BigInt(String(row.logIndex))),
        timestamp: Number(BigInt(String(row.timeStamp))),
        invoiceId: event.args.invoiceId,
        owner: event.args.owner,
        payee: event.args.payee,
        amount: event.args.amount.toString(),
        paidByAgent: event.args.paidByAgent,
      });
    } catch {
      // skip a log that does not decode
    }
  }

  items.sort((a, b) => b.block - a.block || b.logIndex - a.logIndex);
  return Response.json({ items: items.slice(0, 50) });
}
