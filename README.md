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
