export function agentPayMessage(p: {
  owner: string;
  payee: string;
  payeeName: string;
  amount: string;
  invoiceRef: string;
  timestamp: number;
}) {
  return [
    "Payvanta: authorize the agent to pay this invoice",
    `Invoice: ${p.invoiceRef}`,
    `Payee: ${p.payee.toLowerCase()}`,
    `Name: ${p.payeeName}`,
    `Amount: ${p.amount} tUSD8`,
    `Owner: ${p.owner.toLowerCase()}`,
    `Time: ${p.timestamp}`,
  ].join("\n");
}
