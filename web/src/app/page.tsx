import { PolicyOverview } from "@/components/policy-overview";
import { ActivityFeed } from "@/components/activity-feed";
import { SiteHeader } from "@/components/site-header";

export default function Home() {
  return (
    <div className="min-h-screen">
      <SiteHeader />

      <main className="mx-auto max-w-5xl space-y-6 px-6 py-8">
        <div>
          <h1 className="font-heading text-2xl font-bold">Dashboard</h1>
          <p className="text-muted">Verify. Understand. Pay confidently.</p>
        </div>

        <PolicyOverview />

        <ActivityFeed />
      </main>
    </div>
  );
}
