<h1 align="center">Shanhai&nbsp;Nexus</h1>

<p align="center"><strong>Compare AI subscriptions, estimate API costs and read merchant reviews.</strong></p>

<p align="center">
  <a href="https://shanhainexus.com/">Website</a> ·
  <a href="https://shanhainexus.com/services?group=all">Directory</a> ·
  <a href="https://shanhainexus.com/docs/quotes-api">API</a> ·
  <a href="#run-locally">Setup</a> ·
  <a href="README.md">中文</a>
</p>

Shanhai Nexus (山海知序) is an independent guide to AI subscriptions, API relays, [payments](https://shanhainexus.com/categories/payments), [cloud hosting](https://shanhainexus.com/categories/vps) and network services. Compare offers for the same plan, trace a price to its source and read what customers say about delivery, refunds and support. The interface is available in Simplified Chinese, Traditional Chinese and English.

## Comparing subscription prices

Three listings for “ChatGPT Plus, one month” can offer three different things. One merchant may renew your existing account, another may send a code, and a third may supply a separate account. Pick a delivery method before comparing prices.

[Account top-ups](https://shanhainexus.com/?price=ai&product=ChatGPT&billing=month&delivery=topup&tier=Plus#home-prices) · [Redemption codes](https://shanhainexus.com/?price=ai&product=ChatGPT&billing=month&delivery=code&tier=Plus#home-prices) · [Ready-made accounts](https://shanhainexus.com/?price=ai&product=ChatGPT&billing=month&delivery=account&tier=Plus#home-prices)

![The English price chart for monthly ChatGPT Plus top-ups, with delivery filters, price distribution and links to source listings](docs/screenshots/quotes-en.png)

On December 29, 2026, the Singapore view showed **1,607 monthly top-up quotes from 363 merchants**. The lowest was **¥61.50**, the median was **¥129.00**, and the middle half fell between **¥119.90 and ¥142.50**. Select a bar to see examples in that range.

Of those quotes, 1,597 were third-party reference prices. Check the observation time and open the original listing to confirm availability, the checkout price and the refund policy.

## Estimating API costs

Open [API relays](https://shanhainexus.com/categories/ai-relay), choose a model and adjust the two monthly usage sliders. The example below uses 15 million input tokens and 5 million output tokens. For a workload that processes long documents, increase the input volume to see how each provider’s estimate changes.

![Monthly cost estimates using the same model and token volumes across API providers](docs/screenshots/relay.png)

## Exploring the directory

At 20:41 Singapore time on December 29, 2026, the [directory](https://shanhainexus.com/services?group=all) listed **2,007 providers** in the Singapore view. Of these, **963** had public quotes. [AI subscription sellers](https://shanhainexus.com/services?group=ai-retail) listed **35,918 products**. The screenshots were taken earlier that day. Availability varies by [content region](https://shanhainexus.com/policy).

<p align="center">
  <img src="docs/screenshots/phone-home.png" width="32%" alt="Mobile search and price index">
  <img src="docs/screenshots/phone-chart.png" width="32%" alt="Merchants in a selected price range on mobile">
  <img src="docs/screenshots/phone-profile.png" width="32%" alt="A merchant preview with product names, prices and observation dates">
</p>

- **[Directory](https://shanhainexus.com/services?group=all)** — Search by merchant, domain or product. Select the eye icon to preview a profile. Press <kbd>Ctrl</kbd> + <kbd>K</kbd> or <kbd>⌘</kbd> + <kbd>K</kbd> for quick search.
- **[Rankings](https://shanhainexus.com/rankings)** — Browse shops and products by unique visitors over the past 24 hours or all time. Merchant profiles show ratings and the number of people who rated them.
- **[Community](https://shanhainexus.com/community)** — Signed-in members can rate a merchant anonymously or post under their account name. Reviews and posts go through moderation before publication.
- **[Reviews and insights](https://shanhainexus.com/observations)** — Follow citations from editorial guides and third-party reviews to their original sources.
- **[Browser tools](https://shanhainexus.com/tools)** — Calculate subscription costs with exchange rates and fees, look up a card issuer by BIN, check browser settings, generate TOTP codes, or create passwords and sample form data.

<details>
<summary>View the home page, quick search, community and tools in Chinese</summary>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/home-dark.png">
  <img src="docs/screenshots/home-live.png" width="100%" alt="Search, subscription price index and service categories">
</picture>

![Quick search for ChatGPT across domains and products](docs/screenshots/search.png)

![Community tabs, recent directory updates and the public welcome post](docs/screenshots/community-live.png)

![Six browser tools in the Chinese interface](docs/screenshots/tools.png)

</details>

## Quotes API

Sign in to [your account](https://shanhainexus.com/account#quote-api) to request one free key. The full key is shown once. Store it in the server environment as `SHANHAI_QUOTE_KEY`. Each key allows up to 30 requests per minute.

The following request returns up to five monthly Plus top-up quotes in ascending price order.

```bash
curl -fsS -H "Authorization: Bearer $SHANHAI_QUOTE_KEY" \
  'https://shanhainexus.com/api/v1/quotes?category=ai&product=ChatGPT&tier=Plus&period=month&delivery=topup&sort=price_asc&limit=5'
```

`price_cny` is the quoted amount in yuan. `observed_at` records the observation or verification time. A `reference_only` value of `true` flags a reference quote. Results follow the requesting region’s display rules. See the [API documentation](https://shanhainexus.com/docs/quotes-api) for filters, pagination and errors.

## Run locally

Use Node.js 24 LTS and npm. The app uses the Next.js App Router, TypeScript, Tailwind CSS and SQLite.

```bash
git clone https://github.com/kundbd/shanhai-nexus.git
cd shanhai-nexus
npm ci
npm run db:migrate
npm run dev
```

Open [localhost:3000](http://localhost:3000). The initial migration creates `data/directory.sqlite` with 22 published and 3 archived sample profiles. Browsing, search and local tools work without external credentials.

Production databases, member data, secrets and collection snapshots are excluded. Back up existing installations before upgrading. The [development guide in Chinese](docs/development.md) covers optional services, tests and upgrades.

## Feedback and license

[Submit a listing or correction](https://shanhainexus.com/contact) with a public URL and the observation date. For a [software issue](https://github.com/kundbd/shanhai-nexus/issues), include reproduction steps, browser and screen size. Keep credentials, API keys and order details private.

The [Shanhai Nexus Source Available License 1.1](LICENSE) permits eligible users to study the source, develop locally and run personal or internal noncommercial deployments. Commercial use, public hosting, competing services and bulk reuse of site data require written permission. Section 4 excludes Anthropic, PBC and the related entities, people and systems it defines. Each version is subject to the license distributed with it.

See [third-party icon credits](public/ai-product-icons/SOURCE.txt). For permissions and partnerships, contact [beachwayt@gmail.com](mailto:beachwayt@gmail.com).
