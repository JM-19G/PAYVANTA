import { SiteHeader } from "@/components/site-header";
import { AssistantPanel } from "@/components/assistant-panel";

export const metadata = { title: "Assistant | Payvanta" };

export default function AssistantPage() {
  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-3xl space-y-6 px-6 py-8">
        <div>
          <h1 className="font-heading text-2xl font-bold">Invoice assistant</h1>
          <p className="text-muted">
            An AI reads the invoice. Your on-chain rules decide whether the agent pays.
          </p>
        </div>
        <AssistantPanel />
      </main>
    </div>
  );
}
