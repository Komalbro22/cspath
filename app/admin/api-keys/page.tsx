import { ApiKeysClient } from "@/components/admin/ApiKeysClient";
import { Breadcrumbs } from "@/components/admin/AdminPrimitives";
import { createClient } from "@/lib/supabase/server";

export default async function AdminApiKeysPage() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("api_keys")
    .select("id, name, key_prefix, scopes, revoked_at, last_used_at, created_at")
    .order("created_at", { ascending: false });

  const tableReady = !error;
  const keys = error ? [] : (data ?? []);

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Breadcrumbs
          items={[
            { label: "Overview", href: "/admin" },
            { label: "API Keys" },
          ]}
        />
        <h1 className="text-3xl font-bold text-ink">API Keys</h1>
        <p className="text-sm text-ink-muted">
          Issue scoped, SHA-256-hashed Bearer keys for the Content Management REST
          API (<code>/api/v1/*</code>). See <code>API_GUIDE.md</code> for full
          endpoint &amp; field docs.
        </p>
      </div>

      <ApiKeysClient keys={keys} tableReady={tableReady} />
    </div>
  );
}
