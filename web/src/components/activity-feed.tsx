"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useReadContracts } from "wagmi";
import { formatUnits } from "viem";
import { ADDRESSES, TUSD8_DECIMALS, aevum, registryAbi } from "@/lib/aevum";

type Item = {
  hash: string;
  block: number;
  timestamp: number;
  payee: `0x${string}`;
  amount: string;
  paidByAgent: boolean;
};

const card = "rounded-2xl border border-border bg-surface p-6";

export function ActivityFeed() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/activity", { cache: "no-store" })
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (cancelled) return;
        if (!ok) setError(data?.error ?? "Could not load payments.");
        else {
          setError(null);
          setItems(data.items as Item[]);
        }
      })
      .catch(() => {
        if (!cancelled) setError("Could not load payments.");
      });
    return () => {
      cancelled = true;
    };
  }, [reload]);

  const payees = Array.from(new Set((items ?? []).map((i) => i.payee)));
  const names = useReadContracts({
    contracts: payees.map((payee) => ({
      address: ADDRESSES.registry,
      abi: registryAbi,
      functionName: "getPayee" as const,
      args: [payee] as const,
      chainId: aevum.id,
    })),
    query: { enabled: payees.length > 0 },
  });
  const nameOf = (payee: string) => {
    const index = payees.findIndex((p) => p.toLowerCase() === payee.toLowerCase());
    const result = names.data?.[index]?.result as readonly [string, boolean] | undefined;
    return result?.[0] || `${payee.slice(0, 6)}...${payee.slice(-4)}`;
  };

  return (
    <section className={card}>
      <div className="flex items-center justify-between">
        <h2 className="font-heading text-lg font-bold">Recent activity</h2>
        <button
          className="text-sm text-primary hover:underline"
          onClick={() => {
            setItems(null);
            setReload((n) => n + 1);
          }}
        >
          Refresh
        </button>
      </div>
      <p className="mt-1 text-sm text-muted">
        Every confirmed payment, read from Aevum. Anyone can verify these on the explorer.
      </p>

      {error ? (
        <p className="mt-4 text-sm text-danger">{error}</p>
      ) : !items ? (
        <p className="mt-4 text-sm text-muted">Loading payments from Aevum...</p>
      ) : items.length === 0 ? (
        <p className="mt-4 text-sm text-muted">No payments yet.</p>
      ) : (
        <ul className="mt-4 divide-y divide-border">
          {items.map((item) => (
            <li key={item.hash} className="flex items-center justify-between gap-4 py-3">
              <div>
                <p className="font-semibold">Paid {nameOf(item.payee)}</p>
                <p className="text-sm text-muted">
                  {item.paidByAgent ? "Paid by the agent" : "Paid by the owner"} ·{" "}
                  {new Date(item.timestamp * 1000).toLocaleString("en-GB", {
                    dateStyle: "medium",
                    timeStyle: "short",
                    timeZone: "Africa/Lagos",
                  })}{" "}
                  WAT
                </p>
              </div>
              <div className="flex items-center gap-4">
                <Link href={`/receipt?tx=${item.hash}`} className="text-sm text-primary hover:underline">
                  View receipt
                </Link>
                <span className="text-sm text-muted">
                  {Number(formatUnits(BigInt(item.amount), TUSD8_DECIMALS)).toFixed(2)} tUSD8
                </span>
                <span className="rounded-full bg-success/15 px-3 py-1 text-xs font-semibold text-success">Paid</span>
              </div>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-4 text-xs text-muted">
        Blocked attempts never reach the chain, so they are explained on the Assistant page when they happen.
      </p>
    </section>
  );
}
