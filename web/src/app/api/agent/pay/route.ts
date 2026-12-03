import {
  BaseError,
  ContractFunctionRevertedError,
  createPublicClient,
  createWalletClient,
  http,
  isAddress,
  keccak256,
  parseUnits,
  toBytes,
  verifyMessage,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { ADDRESSES, TUSD8_DECIMALS, aevum, payablesAbi } from "@/lib/aevum";
import { agentPayMessage } from "@/lib/agent-message";

export const maxDuration = 60;

const reasons: Record<string, string> = {
  PolicyInactive: "The agent policy is not active.",
  NotAgent: "This server's agent wallet is not the agent in your policy.",
  PolicyExpired: "The agent policy has expired.",
  ZeroAmount: "The amount must be above zero.",
  OverPerTxCap: "Over the per-payment cap.",
  OverDailyCap: "This would exceed today's spending cap.",
  PayeeNameMismatch: "The payee name does not match the registry.",
  PayeeNotVerified: "The payee has not been verified.",
  InvoiceAlreadyPaid: "This invoice was already paid.",
  TransferFailed: "The token transfer failed. Check your balance and allowance.",
};

function revertName(err: unknown): string | null {
  if (err instanceof BaseError) {
    const revert = err.walk((e) => e instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError) return revert.data?.errorName ?? null;
  }
  return null;
}

const bad = (error: string, status = 400) => Response.json({ error }, { status });

export async function POST(request: Request) {
  const rawKey = process.env.AGENT_PRIVATE_KEY?.trim();
  if (!rawKey || !/^0x[0-9a-fA-F]{64}$/.test(rawKey)) {
    return bad("Agent payments are not configured on this server.", 503);
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return bad("Invalid request.");
  }

  const owner = String(body.owner ?? "");
  const payee = String(body.payee ?? "");
  const payeeName = String(body.payeeName ?? "").trim();
  const amount = String(body.amount ?? "");
  const invoiceRef = String(body.invoiceRef ?? "").trim();
  const timestamp = Number(body.timestamp);
  const signature = String(body.signature ?? "");

  if (!isAddress(owner, { strict: false }) || !isAddress(payee, { strict: false })) {
    return bad("Invalid wallet address.");
  }
  if (!payeeName || payeeName.length > 120 || !invoiceRef || invoiceRef.length > 60) {
    return bad("Invalid payee name or invoice reference.");
  }
  if (!/^\d+(\.\d{1,6})?$/.test(amount)) return bad("Invalid amount.");
  if (!Number.isFinite(timestamp) || Math.abs(Date.now() / 1000 - timestamp) > 300) {
    return bad("The signed request has expired. Try again.");
  }
  if (!/^0x[0-9a-fA-F]+$/.test(signature)) return bad("Invalid signature.");

  const message = agentPayMessage({ owner, payee, payeeName, amount, invoiceRef, timestamp });
  let signedByOwner = false;
  try {
    signedByOwner = await verifyMessage({
      address: owner as `0x${string}`,
      message,
      signature: signature as `0x${string}`,
    });
  } catch {
    signedByOwner = false;
  }
  if (!signedByOwner) return bad("The owner's signature could not be verified.", 401);

  const account = privateKeyToAccount(rawKey as `0x${string}`);
  const publicClient = createPublicClient({ chain: aevum, transport: http() });
  const walletClient = createWalletClient({ account, chain: aevum, transport: http() });

  const amountUnits = parseUnits(amount, TUSD8_DECIMALS);
  const invoiceId = keccak256(toBytes(invoiceRef));
  const args = [owner as `0x${string}`, payee as `0x${string}`, payeeName, amountUnits, invoiceId] as const;

  try {
    await publicClient.simulateContract({
      account,
      address: ADDRESSES.payables,
      abi: payablesAbi,
      functionName: "payInvoice",
      args,
    });
  } catch (err) {
    const name = revertName(err);
    const message2 = (name && reasons[name]) || "The contract rejected this payment.";
    return Response.json({ error: message2, reason: name }, { status: 422 });
  }

  try {
    const hash = await walletClient.writeContract({
      address: ADDRESSES.payables,
      abi: payablesAbi,
      functionName: "payInvoice",
      args,
      account,
      chain: aevum,
      type: "legacy",
    });
    const receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 40_000 });
    if (receipt.status !== "success") {
      return Response.json({ error: "The transaction was reverted on-chain.", hash }, { status: 422 });
    }
    return Response.json({ hash, agent: account.address });
  } catch (err) {
    console.error("agent pay failed", err instanceof Error ? err.message : err);
    return bad("Could not send the payment to Aevum. Try again in a moment.", 502);
  }
}
