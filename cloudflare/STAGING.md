# Cloudflare staging deployment

This workflow deploys only the isolated Charity API Worker and applies migrations only to the D1 database whose ID is supplied as a GitHub Actions environment secret. It does not create or select a database automatically.

## One-time prerequisites

1. Create a dedicated Cloudflare D1 database named `stramos-wisdom-staging`. Do not reuse a production database.
2. Enable the account's `workers.dev` subdomain and create the staging Worker name `stramos-wisdom-api-staging` if it does not already exist.
3. Confirm Cloudflare billing controls and the agreed monthly spend ceiling before enabling public traffic. This workflow cannot enforce an account-level spend cap.
4. In GitHub repository Settings → Environments, create an environment named `staging`. Add these environment secrets:
   - `CLOUDFLARE_API_TOKEN`: scoped to the one Cloudflare account; Workers Scripts write and D1 write permissions only as needed.
   - `CLOUDFLARE_ACCOUNT_ID`: 32-character account ID.
   - `STAGING_D1_DATABASE_ID`: ID of the dedicated staging database, never production.
   - `STAGING_ADMIN_API_TOKEN`: random secret of at least 32 characters.
5. Restrict who can deploy to the `staging` environment using GitHub environment protection rules.

## Deploy

Run the **Deploy Charity API to Cloudflare Staging** workflow manually from branch `cloudflare/d1-api-staging`.

Supply:
- `cors_origin`: exact HTTPS origin of the staging frontend.
- `worker_url`: exact staging Worker URL, e.g. `https://stramos-wisdom-api-staging.<your-workers-subdomain>.workers.dev`.

The workflow validates the values, generates a temporary Wrangler config using only the staging database ID, applies migrations remotely, deploys the Worker, sets the admin secret, and checks health/public API/admin authorization. It never reads or writes production database IDs.

## Security and cost boundary

The public volunteer, partner and donation-intent submission routes currently have input validation but no durable abuse/rate limiting or CAPTCHA. Keep the staging URL non-promoted and do not use it for real public campaigns until abuse controls and operational monitoring are in place. No payment is processed by the donation-intent endpoint.

No remote resources are provisioned by CI preflight. D1 database creation and billing controls are deliberately separate from the deployment workflow.
