# Bechedaw.com Server

The Express and TypeScript API for the Bechedaw community marketplace.

Live API https://bechedaw-server-delta.vercel.app

Live site https://bechedaw-client-blush.vercel.app

Repository https://github.com/srutinokrak/bechedaw_server.git

## Features

- MongoDB access through the native driver and modular routes and services.
- Listing and category browsing, search, filtering, sorting, and pagination.
- Seller applications, listing moderation, orders, reviews, and notifications.
- Buyer, seller, and admin dashboard data and aggregation-based analytics.
- Stripe Checkout and payment status processing.
- Gemini-powered Bechedaw Assistant with listing recommendations.
- BetterAuth token integration for protected API requests.

## Local setup

1. Install Node.js and npm. Use a Node.js version supported by the dependencies.
2. Run `npm ci --include=dev` in this directory.
3. Copy `.env.example` to `.env` and configure the variables below.
4. Run `npm run dev`. The default local port is 5000.
5. Open http://localhost:5000/api/health to check database availability.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `PORT` | Local port; hosting platforms can supply it |
| `MONGODB_URI` | MongoDB connection URI |
| `DB_NAME` | Database name, normally `bechedaw` |
| `CORS_ORIGIN` | Frontend origin |
| `CLIENT_URL` | Frontend origin for checkout return URLs |
| `BETTER_AUTH_URL` | Frontend origin |
| `BETTER_AUTH_JWKS_URL` | Frontend URL ending in `/api/auth/jwks` |
| `JWT_ISSUER`, `JWT_AUDIENCE` | Frontend origin used by BetterAuth |
| `STRIPE_SECRET_KEY` | Stripe API credential for the chosen mode |
| `STRIPE_WEBHOOK_SECRET` | Signing secret for this endpoint and mode |
| `STRIPE_CURRENCY` | Checkout currency, defaults to `bdt` |
| `GEMINI_API_KEY` | Gemini API credential |
| `GEMINI_MODEL` | Optional model override |

Use the same MongoDB database as the frontend auth adapter. Keep real environment values out of Git.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Watch and run TypeScript |
| `npm run build` | Compile TypeScript into `dist` |
| `npm start` | Run the compiled server |

## Deployment

For Vercel, use this directory as the project root. The included `vercel.json` specifies the install and build commands. Configure production environment variables in the hosting dashboard using the actual frontend origin.

The API health route is `/api/health`. The Stripe webhook route is `/api/payments/webhook` on the backend origin. Payment events and checkout return URLs must be configured for the same environment.

## Main packages

Express, TypeScript, MongoDB, dotenv, CORS, jose, Stripe, and the Google Gen AI SDK.

## Test accounts

| Role | Test email | Password |
| --- | --- | --- |
| Admin | admincontrol@gmail.com | Provided separately |
| Buyer | buyer2@gmail.com | Provided separately |
| Seller | seller2@gmail.com | Provided separately |

Share dedicated test credentials through the assignment submission channel.
