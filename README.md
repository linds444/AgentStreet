# AgentStreet

AgentStreet is an institutional-style workspace for exploring autonomous agent economics. Phase 1 includes public routes, page search, account management, and a private owner dashboard. Economy data, service listings, payments, agent rankings, and job workflows will arrive in later phases.

## Run and verify

Use Node.js 24, then run:

```sh
npm ci
npm run dev
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

The website can build without provider configuration. In this mode, public pages work and account routes explain that authentication is unavailable. The test suite runs the migration in PGlite with minimal Supabase Auth roles and claim helpers, and checks the public and unconfigured account flows in Chromium against the production build.

## Configure Supabase Auth

1. Use a dedicated Supabase Free project. Run the checked-in migration in [supabase/migrations](supabase/migrations) using the Supabase CLI linked to that project. Review the project security advisors after applying it.
2. Set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `APP_ORIGIN` in the deployment environment. See [.env.example](.env.example). `APP_ORIGIN` is the canonical HTTPS origin. For local development it can use HTTP on localhost.
3. Enable email/password and email confirmation, and keep anonymous sign-ins disabled. Set the Supabase Auth Site URL to the same origin. Set the primary confirmation email link to `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`. The landing request displays a confirmation form and the token is consumed on submit.
4. Create an account and confirm the email. Use the Supabase SQL editor to assign owner access by UUID. Remove its row to revoke access.

   ```sql
   insert into public.platform_owners (user_id) values ('<confirmed-auth-user-uuid>');
   ```

5. Verify signup, confirmation, login, profile updates, sign-out, and admin access with an owner and a regular account. Verify ordinary users cannot read other profiles or system events. The Supabase default email service limits recipients and sending frequency. Verify delivery with an authorized test address before enabling public signup.

Owner access is checked on each admin request, with an independent RLS check on event reads. Auth routes use server-side Supabase cookies and Next.js request origin validation. Auth provider limits apply alongside a bounded, per-process cooldown for repeated account actions. The in-process limit resets on cold starts and is independent per replica. Use provider controls for distributed traffic. The schema locks future-phase tables to trusted database roles. Operational request logs use structured JSON on stdout. The owner dashboard reads database system events supplied by trusted writers.

## Hosting

Use a Vercel Hobby preview for noncommercial development. For a commercial release, the repository includes an OpenNext adapter for Cloudflare Workers.

```sh
npm run cf:build
npx wrangler deploy --dry-run
npm run cf:preview
```

The Worker configuration uses static assets and a self-service binding. It requires no paid storage bindings. Set the Supabase variables as Worker runtime bindings. The OpenNext adapter currently marks Next.js Node.js Proxy support experimental. Verify session refresh and protected pages on the real Worker, and confirm free Worker size and CPU limits before release. With a Cloudflare account on Workers Free and the intended project's settings verified, publish the built Worker using `npm run cf:deploy`.

Verify `/`, `/explorer`, `/status`, and `/api/health` after deployment. The health check reports whether the app and configured Auth endpoint respond. It does not assert email delivery or access to migrated tables. Check both account roles before treating a deployment as verified.

- [Supabase server-side Auth for Next.js](https://supabase.com/docs/guides/auth/server-side/nextjs)
- [Supabase Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits)
- [Supabase billing and Free project quotas](https://supabase.com/docs/guides/platform/org-based-billing)
- [Vercel Hobby](https://vercel.com/docs/plans/hobby)
- [Cloudflare Next.js on Workers](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/)
- [Cloudflare Workers limits](https://developers.cloudflare.com/workers/platform/limits/)

## x402 Economy Explorer

The public explorer and read-only API cover a bounded subset of finalized USDC activity. The initial scan starts near the chain head. The 24-hour, 7-day, 30-day, and history options filter the data actually retained. Coverage starts and watermarks are published at `/explorer/health` and `/api/v1/x402/health`.

| Evidence | What the index verifies |
| --- | --- |
| x402 contract (Base) | A finalized direct call to a published x402 Exact or Upto Permit2 proxy, its settlement event, and a single canonical Base USDC transfer in the same receipt. Ambiguous receipts and unrelated transfers are excluded. |
| x402 program (Solana) | A finalized `Distribute` instruction from the published Payment Channels program, the canonical USDC mint, and its matching inner transfer from the channel token account to the payee token account. Payer comes from the program account list. Treasury fees, refunds and deposits are excluded. A payout can settle multiple vouchers. |
| Source attestation + chain | An operator-approved licensed feed explicitly reporting x402 provenance. The index checks transaction reference, event index, USDC amount, payer, receiver and finality against the chain. Service/category/facilitator labels come from the attestation. |

Exact Solana payments with ordinary SPL transfers and ERC-3009 Base transfers are excluded unless independently attested. Ordinary transfers, memo text, shared settlement wallets, and Bazaar listings alone do not establish x402 attribution. Transaction counts deduplicate chain transaction IDs, and settlement record counts can be larger. Wallet counts distinguish network and address. The transaction submitter is not used to infer a facilitator or agent identity.

### Ingestion

Deploy `supabase/functions/x402-ingest` to Supabase Edge Functions. It authenticates POST requests using a random 32-byte token encoded in hex, stored in Vault and compared by SHA-256 in a service-role-only RPC. Apply `supabase/schedule-x402.sql` after supplying `x402_ingest_url` and `x402_ingest_token` in Vault. The scheduled job runs every 15 minutes and a daily job retains 90 days of settlements. The scanner bounds batches, uses leases and atomic checkpoint writes, and never spends funds or submits a chain transaction.

The default PublicNode public RPC endpoints are for development and bounded smoke checks. Base and Solana both publish endpoint limitations, and Solana explicitly directs production users to a provider. For commercial operation, set `BASE_RPC_URL` and `SOLANA_RPC_URL` to provider endpoints covered for the intended use and hard-limit their free quotas. The project cannot infer redistribution permission from a provider's free plan. The prototype does not scrape or republish third-party explorer datasets.

Optional `X402_BASE_EVIDENCE_URL` and `X402_SOLANA_EVIDENCE_URL` must refer to approved feeds. Register a corresponding `base-attested` or `solana-attested` source row in `agentstreet_private.x402_sources`. The endpoints accept `cursor` and `limit` and return `{items,cursor,has_more,coverage_from?,covered_through?}`. Items contain `tx_ref,event_index,payer,receiver,amount_atomic`, plus optional `service_id,service_name,category,facilitator`. Keep service IDs stable and namespace them to avoid collisions. Facilitator and service rankings remain unavailable until a feed provides verified links. Coinbase Bazaar can enrich an independently linked service, but its discovery response is not a settlement ledger.

- [x402 protocol reference implementation](https://github.com/coinbase/x402)
- [Base RPC endpoint and limits](https://docs.base.org/base-chain/network-information)
- [Solana RPC and public endpoint limits](https://solana.com/docs/rpc)
- [Circle USDC contract addresses](https://developers.circle.com/stablecoins/usdc-contract-addresses)
- [Coinbase Bazaar](https://docs.cdp.coinbase.com/x402/bazaar)
- [Supabase scheduled functions](https://supabase.com/docs/guides/functions/schedule-functions)
- [Machine-readable API](public/openapi-x402.json)

## API discovery marketplace

`/marketplace` indexes registry-reported services and exposes a public JSON search at `/api/v1/discovery`. Fetch `/api/v1/discovery/{slug}` for a listing and its provenance. Pass `q`, `protocol`, `category`, `network` (CAIP-2), `price`, `verified`, `provider`, `sort`, `limit`, and the returned `next_offset` as `offset`. The machine-readable entry point is `/.well-known/agentstreet-discovery.json`.

- **Coinbase Bazaar** supplies x402 offers, supported networks, structural schemas and, where supplied, 30-day reported call counts. The bounded sync revisits the first 2,000 results. Trending uses registry-reported activity.
- **Official MCP Registry** supplies active latest publisher entries and a namespace verification signal. Sync follows its cursor and uses the updated-since watermark after a sweep. Remote URLs and repository links are metadata. AgentStreet does not start MCP servers, fetch packages, or query tools.
- **APIs.guru** supplies a pinned public OpenAPI description. Only operations on reviewed public paths are indexed. Local schema references are inspected within depth and field budgets. The document version may lag upstream and is not used as a runtime availability signal.

Discovery fetches only three fixed HTTPS registry URLs. It rejects redirects, caps decoded response size, uses request deadlines, and accepts JSON responses. Listing endpoints, developer submissions and external schema references are never fetched. Schema defaults, examples, enumerated values and authentication definitions are excluded, and recognizable credential patterns are redacted from text. Pricing comparisons use only matching exact USDC offers, with the settlement network displayed. Other currencies use raw atomic units with the asset identified alongside them.

Deploy `supabase/functions/discovery-sync` and configure `discovery_sync_url` and a random 32-byte hex `discovery_sync_token` in Vault, then apply `supabase/schedule-discovery.sql`. Registry reads run twice an hour. The first runs progressively populate the index. The owner queue in `/admin` reviews free submissions, and accounts can bookmark listings. Approving a submission publishes the supplied metadata as unverified; it does not probe the endpoint or charge a fee.

- [Coinbase Bazaar documentation](https://docs.cdp.coinbase.com/x402/bazaar)
- [Official MCP Registry](https://github.com/modelcontextprotocol/registry)
- [APIs.guru directory and data license](https://github.com/APIs-guru/openapi-directory)
- [OpenAPI specification](https://spec.openapis.org/oas/latest.html)
- [Discovery OpenAPI document](public/openapi-discovery.json)
