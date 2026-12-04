# Payvanta

**Verify. Understand. Pay confidently.**

Payvanta is a payables agent for the QDay Aevum testnet. An AI reads an invoice, but **the on-chain rules decide** whether the agent may pay it. Before any tUSD8 moves, the contracts check the payee's name against a registry (Confirmation of Payee), the owner's spending limits, and whether the invoice was already paid.

- Live app: https://payvanta-kohl.vercel.app
- Network: QDay Aevum Testnet (chain ID 44005), test tokens only
- Tracks: Confirmation of Payee + Native AI Assistants (agentic payments)

## The problem

Paying the wrong account, a fake supplier, or the same invoice twice is expensive, and an AI agent that can pay invoices makes the risk larger: a malicious invoice can try to talk the agent into paying someone else. Payvanta limits what the agent can ever do, and does not rely on the AI behaving well.

## How it works

```mermaid
flowchart LR
  I[Invoice text] --> AI[AI assistant: Gemini reads and extracts fields]
  AI --> UI[Assistant page]
  UI --> C{On-chain checks, read from Aevum}
  C -->|all pass| S[Owner signs a free message]
  S --> API[Server: verifies signature, simulates payInvoice]
  API --> P[PayvantaPayables contract]
  P --> R[PayeeRegistry: name matches and verified]
  P --> T[tUSD8 transfer to the payee]
  C -->|any fails| B[Blocked, with the reason]
  B --> M[Owner can pay manually after review]
```

1. **The AI only reads.** `POST /api/assistant` extracts payee, address, amount and reference. Invoice text is treated as untrusted. If it contains instructions aimed at an AI, it is flagged and agent payment is switched off for that invoice. Extracted fields are validated, so a bad address or amount becomes empty.
2. **The contracts decide.** The page reads the registry, the policy, today's spend, the allowance and the invoice status from Aevum. Any failed check blocks the agent and names the reason.
3. **The owner authorises, the agent pays.** The owner signs a free message in their wallet (the invoice, payee, amount and a timestamp). The server verifies it, simulates the payment against the contract, and only then sends it from the agent wallet.
4. **Everything is auditable.** Each payment emits `InvoicePaid`. The dashboard lists every payment from the chain with a receipt page that reports success only after reading the confirmed transaction.

## Smart contracts (Aevum testnet)

| Contract | Address |
| --- | --- |
| PayeeRegistry | `0x5d1fD27BFBfee52840A3d39C1E294F35A2e5fdc4` |
| PayvantaPayables | `0xF2D56370EC36664Af5e22112b5bDb68B4Ac51D41` |
| tUSD8 (existing token, 6 decimals) | `0x456569838f1d43009A91ebA4263147Afd7233483` |

Details and deploy transactions: [DEPLOYMENTS.md](DEPLOYMENTS.md).

**PayeeRegistry**: payees register a name for their own address (names are unique); a verifier address marks them verified or revokes them. `confirmPayee(address, name)` returns whether the name matches and whether the payee is verified.

**PayvantaPayables**: the owner sets a policy for one agent address: per-payment cap, daily cap, expiry, and can revoke at any time. `payInvoice` (agent) and `payAsOwner` (owner) both require a matching, verified payee and an unpaid invoice; the agent path also enforces the policy. Invoice references are hashed and can be paid only once. Custom errors name the exact reason a payment is refused.

Tests: 20 Foundry tests (8 registry, 12 payables) cover the payment path and every refusal: wrong name, unverified payee, over the per-payment cap, over the daily cap, replayed invoice, revoked agent, wrong caller and expired policy. Run `cd contracts && forge test`.

## API reference

| Route | Method | Purpose |
| --- | --- | --- |
| `/api/assistant` | POST | Body `{ invoiceText }`. Returns extracted `fields`, a `flagged` boolean for hidden instructions, and a `summary`. |
| `/api/agent/pay` | POST | Body: owner, payee, payeeName, amount, invoiceRef, timestamp, signature. Verifies the owner's signature, simulates `payInvoice`, then sends it from the agent wallet. Returns `{ hash }` or a plain-language reason. |
| `/api/activity` | GET | Lists confirmed `InvoicePaid` events from the Aevum explorer, newest first. |

## Safety and trust controls

- Least privilege: the agent can only call `payInvoice`, only for the owner who set its policy, only within the caps and expiry.
- Budget caps: per payment and per day (the day resets at 00:00 UTC, which is 1:00 AM in Nigeria).
- Revocation: one transaction, available on the dashboard.
- Exact approvals: the owner approves tUSD8 spending in the exact amount of an invoice.
- Prompt-injection guard: untrusted invoice text, structured output, validated fields, and a flag that switches agent payment off.
- Authorised payments only: the server refuses unless the owner's wallet signed the exact request, so a stranger on the public site cannot make the agent pay.
- Key handling: the agent key is a server-side secret (never in the browser or in Git). It belongs to a test wallet that holds gas only; the contract caps what it could ever move.
- Receipts only report success after reading the confirmed transaction.

## Proof on Aevum

| What | Transaction |
| --- | --- |
| Agent pays 1.00 tUSD8 to Acme | `0xa172e9ec6b34294f8c446361debe4bc3576228d92d4f036401294b7cd37d9e61` |
| Owner pays 0.50 tUSD8 (manual path, from the app) | `0x6835c443af2140e736561e648c67256f8e9b074bb189bf3492e5588254f2db82` |
| Agent pays 0.50 tUSD8 (AI assistant, live site) | `0xacf456681ef96a1a8060efba22d40c0005e1594cec292fb4238f7a991394d2a8` |

View any of them at `https://explorer-test.qday.info/tx/<hash>`. The blocked cases (replayed invoice, over the cap, name mismatch) were also run on-chain simulations against the deployed contract.

## Known assumptions and limitations

- Test network and test tokens only. Nothing here is audited.
- One trusted verifier address approves payees. A real deployment would use an attestation or governance process, or the ERC-8004 identity standard.
- The agent signs with a server-held key. For production this should become a smart account with scoped session keys (ERC-4337) or a hardware-backed signer.
- The explorer cannot verify contract source yet (noted in the starter kit), so the source here is the reference.
- Blocked attempts are reverts, which leave no on-chain record. They are explained in the app when they happen.
- The activity feed reads the explorer's API, so it can be slow when the explorer is slow.
- The AI step depends on the Gemini API being available; a fallback list of models is used.

## Roadmap

1. Smart-account session keys for the agent (ERC-4337) instead of a server key.
2. ERC-8004 identity for payees and a proper verification workflow.
3. Recurring and batch payments, and payroll streaming.
4. A recorded audit log of blocked attempts.
5. Naira invoice display with clear tUSD8 settlement.

## Run it yourself

```bash
# contracts
cd contracts
forge test

# app
cd ../web
npm install
cp .env.example .env.local   # then fill in the values
npm run dev
```

`web/.env.local` needs `GEMINI_API_KEY`, `GEMINI_MODEL` and `AGENT_PRIVATE_KEY` (a test-only wallet funded with a little tQDAY and named as the agent in the owner's policy). Never commit this file. Compile contracts with `evm_version = "shanghai"` (set in `foundry.toml`).

## Tech

Solidity 0.8.20 and Foundry; Next.js 16, React, Tailwind CSS, wagmi and viem; Google Gemini API for invoice extraction; Vercel hosting.

## Credits and AI assistance

Network settings and the tUSD8 address come from the Aevum Starter Kit documentation (MIT, PQA Labs); no starter-kit code was copied. AI tools (Claude, ChatGPT, Gemini) assisted with design direction, code and documentation; the contracts, tests and deployments were run and checked by the author. See [NOTICE.md](NOTICE.md) for dependencies and licences.

## Licence

MIT. See [LICENSE](LICENSE).
