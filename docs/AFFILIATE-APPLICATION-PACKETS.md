# Port of Call affiliate network application packets

Prepared 2026-12-19 (CT). **Drafts only.** Nothing here has been submitted, no accounts have been created, and nothing has been pushed.

Provider lists come from `src/catalogs/*.json` (32 providers total, all with `affiliateConfigured: false` and `affiliateUrlTemplate: null`). Network evidence comes from `docs/NETWORK-EVIDENCE.md`.

---

## 0. Shared facts (use in every application)

| Item | Value |
|---|---|
| Publisher / brand / website display name | **Port of Call** |
| Account email | `[portofcall-project-email]` (the dedicated project email only, never a personal email) |
| Website URL | `https://portofcall.<subdomain>.workers.dev` |
| Entity | US Sole Proprietorship (Texas), no DBA |
| Tax classification | **Individual / Sole Proprietor** |
| Tax ID | Free IRS EIN, entered **only** in each network's private tax/payout settings (W-9) |
| Payout destination | Personal checking account, entered **only** in private payout settings |
| Business budget | $0 |

**Privacy rules for every network**
- Public profile, display name, logo, and description fields: `Port of Call` only.
- Legal name, EIN, address, phone, and bank details go only into private account, tax, and payout settings. Never put them in a public profile, bio, or description.
- Sign up with email + password using `[portofcall-project-email]`. Do **not** use "Continue with Google/Apple" if that account is personal.
- Skip optional LinkedIn, social, or personal-profile fields unless a neutral Port of Call-branded profile exists.

**Before clicking Submit on any network**
1. The live site must be deployed at `https://portofcall.<subdomain>.workers.dev`. Reviewers check that the URL loads.
2. `/disclosures` (FTC affiliate disclosure and unlicensed-insurance notice) and `/privacy` must be live and linked in the footer.
3. The workers.dev subdomain must be neutral (not tied to a personal name or email).
4. The owner approves each submission. Nothing is submitted automatically.

### Ready-to-paste descriptions

**Short (~150 chars):**

> Port of Call: a multi-vertical directory of software, services and tools for developers, small businesses and AI-assisted workflows.

**Long (1 paragraph):**

> Port of Call is a multi-vertical directory of software, services, and tools for developers, small businesses, and AI-assisted workflows, covering web scraping and data APIs, hosting, developer tools and AI platforms, B2B operations software, LLC formation, travel and eSIMs, VPN and mobile plans, home services, and business insurance. Listings are factual catalog entries that people and AI assistants can browse or filter. Every referral link is presented on a human-readable handoff page (`/<vertical>/go/<provider>`) that shows an FTC affiliate disclosure, and the link is clicked directly by a human in their own browser. Port of Call never clicks links automatically, sends no bot or incentivized traffic, and never prefetches or auto-redirects through affiliate links. It has no user accounts and collects no personal information. Its insurance section is a neutral, unlicensed directory with objective filtering only and no health, Medicare, or ACA products.

### Sub-ID convention (all networks)

Port of Call's code generates `<vertical>_<provider>_<mcp|web>`, where `<vertical>` is the catalog slug (for example `portofcall-hosting`), `<provider>` is the provider ID, and the suffix is `mcp` when the visitor arrived from an MCP handoff and `web` when they arrived from the website. The sub-ID is appended only after a human clicks "continue" on the handoff page. The server never follows the link.

Each network spells its sub-ID parameter differently. Put the right parameter into each provider's `affiliateUrlTemplate` as `{sub_id}` after approval.

| Network | Sub-ID query parameter | Example template suffix | Source |
|---|---|---|---|
| Impact | `subId1` | `...?subId1={sub_id}` | impact.com Help Center, "Sub ID & Shared ID Parameters Explained for Partners" |
| CJ Affiliate | `SID` | `...?SID={sub_id}` | CJ Developer Portal, "On-Click Tracking" (example `...?SID=12345x67890`); CJ Commission Detail API lists `sid` as the publisher Shopper ID |
| PartnerStack | `sid` | `...?sid={sub_id}` | PartnerStack Support, "Tracking conversions via Sub IDs" |
| Awin | `clickref` | `...&clickref={sub_id}` | Awin Success Center, "How can I analyse the performance of certain campaign?" (example `...&clickref=youtube_home`) |
| FlexOffers | `fobs` | `...?fobs={sub_id}` | FlexOffers Support, "How do I modify my link, adding Campaign IDs or Subtracking IDs?" (`fobs` = Sub ID 1) |

Character rules: Impact `subId1` is alphanumeric, up to 255 characters. Awin asks for lowercase and limits `clickref` to 50 characters for full display in reports. The longest Port of Call sub-ID is `portofcall-home-services_homeadvisor_mcp` (39 characters), and every sub-ID uses only lowercase letters, digits, hyphens, and underscores, so all of them fit.

---

## 1. Impact

**Providers in Port of Call catalogs: 3**

| Vertical | Provider | Provider ID | Sub-ID template |
|---|---|---|---|
| portofcall-devtools | Envato | `envato` | `portofcall-devtools_envato_<mcp|web>` |
| portofcall-hosting | Liquid Web | `liquid-web` | `portofcall-hosting_liquid-web_<mcp|web>` |
| portofcall-vpn | Surfshark | `surfshark` | `portofcall-vpn_surfshark_<mcp|web>` |

Confirmation flags: none from `NETWORK-EVIDENCE.md` for these three. Surfshark also lists CJ and Awin, but the catalog assigns it to Impact.

**1. Signup URL:** https://app.impact.com/signup/none/create-new-mediapartner-account-flow.ihtml (linked as the partner signup from https://impact.com/partners/; guide: https://help.impact.com/en/support/solutions/articles/48001236554-sign-up-as-a-partner-on-impact-com)

**2. Account type / tax / privacy checklist**
- [ ] Sign up with **Email** (not Google/Apple) using `[portofcall-project-email]`. impact.com requires first/last name and a mobile number for verification. These are private account fields, so enter them there only.
- [ ] Account details: Country = United States, currency = USD. **Account name: change it to `Port of Call`** if it was pre-filled from a personal name.
- [ ] Checklist, "Categorize your business": **Operating as** = a single individual (sole proprietor).
- [ ] Checklist, "Connect your channels": add the website `https://portofcall.<subdomain>.workers.dev` and verify ownership with the method impact.com offers.
- [ ] Checklist, "Personalize your profile" (this is what brands see): display name `Port of Call`, Port of Call logo, and the long description below. No personal name.
- [ ] After approval, Finance/Tax: submit the W-9 as **Individual / Sole Proprietor** with the EIN, in private tax settings only.
- [ ] Payout: bank withdrawal to the personal checking account, in private payout settings only.

**3. Recommended promotional method / category selections**
- **I am:** the closest option to a software/tools directory or comparison site. Pick "Content" or "Review/Comparison" if those are offered.
- **Who promotes primarily through:** Website.
- **Where I provide:** the option for content, listings, or referrals (not coupon, loyalty, cashback, or paid search).

**4. Publisher description (Impact profile)**

> Port of Call is a multi-vertical directory of software, services, and tools for developers, small businesses, and AI-assisted workflows, including developer tools, hosting, VPNs, and digital assets. Listings are factual catalog entries that people and AI assistants can browse or filter. Every referral link is presented on a human-readable handoff page (`/<vertical>/go/<provider>`) that shows an FTC affiliate disclosure, and the link is clicked directly by a human in their own browser. Port of Call never clicks links automatically, sends no bot or incentivized traffic, and never prefetches or auto-redirects through affiliate links. It has no user accounts and collects no personal information.

**5. Sub-ID:** parameter `subId1`. Template: `<impact tracking link>?subId1={sub_id}`, value `portofcall-devtools_envato_mcp` and so on.

**6. Fees / prerequisites / gotchas**
- No publisher signup fee found.
- Minimum payout threshold: **$10 USD** (impact.com Help Center, "Get Paid as a Partner").
- If impact.com can't pay you for 6 months because tax or payment details are missing, it charges a monthly maintenance fee from month 7 ($10 USD/month under direct invoicing). Keep payout and tax details valid.
- impact.com asks for at least one verified property. Deploy the site first.
- Changing bank details triggers a 48-hour withdrawal pause.

---

## 2. CJ Affiliate

**Providers in Port of Call catalogs: 1**

| Vertical | Provider | Provider ID | Sub-ID template |
|---|---|---|---|
| portofcall-travel | Booking.com | `booking-com` | `portofcall-travel_booking-com_<mcp|web>` |

Confirmation flags: none. Booking.com's affiliate page says to register with CJ.

**1. Signup URL:** https://signup.cj.com/member/signup/publisher/ (redirects to https://public.cj.com/signup/publisher; also linked from https://www.cj.com/publisher)

**2. Account type / tax / privacy checklist**
- [ ] Register with `[portofcall-project-email]`.
- [ ] Account / company name: `Port of Call`. Business type: **Individual / Sole Proprietor**.
- [ ] Promotional property: website `https://portofcall.<subdomain>.workers.dev`, property name `Port of Call`. Note the **PID** (Promotional Property ID), which goes into link codes.
- [ ] Tax: W-9 as **Individual / Sole Proprietor** with the EIN, in private tax settings only.
- [ ] Payment: direct deposit to the personal checking account, in private payment settings only.
- [ ] Public profile fields visible to advertisers: `Port of Call` and the description below only.

**3. Recommended promotional method / category selections**
- Promotional property type: **Website**.
- Category / vertical: Travel (Booking.com), plus Software / Technology if multiple can be chosen.
- Promotional model: content or directory/comparison site. Not coupon, loyalty/cashback, incentive, or paid search.

**4. Publisher description (CJ)**

> Port of Call is a multi-vertical directory of software, services, and tools for developers, small businesses, and AI-assisted workflows, including a travel, eSIM, and activities section. Listings are factual catalog entries that people and AI assistants can browse or filter. Every referral link is presented on a human-readable handoff page (`/<vertical>/go/<provider>`) that shows an FTC affiliate disclosure, and the link is clicked directly by a human in their own browser. Port of Call never clicks links automatically, sends no bot or incentivized traffic, and never prefetches or auto-redirects through affiliate links. It has no user accounts and collects no personal information.

**5. Sub-ID:** parameter `SID`. Template: `<CJ click link>?SID={sub_id}`, for example `...?SID=portofcall-travel_booking-com_web`. CJ's example writes it uppercase as `SID`. Keep that casing when building templates.

**6. Fees / prerequisites / gotchas**
- No publisher signup fee found.
- Payouts: CJ pays around the 20th (and around the 28th for some currencies) once closed commissions reach the **minimum payment amount you set** in the account (CJ, "Understanding CJ's Publisher Payment Cycle"). Set it low.
- Advertisers approve publishers individually. Booking.com reviews the site, so deploy first.
- Only one catalog provider is on CJ, so apply when ready, but the payoff is narrow.

---

## 3. PartnerStack

**Providers in Port of Call catalogs: 10**

| Vertical | Provider | Provider ID | Sub-ID template |
|---|---|---|---|
| portofcall-scraping | Apify | `apify` | `portofcall-scraping_apify_<mcp|web>` |
| portofcall-scraping | Bright Data | `bright-data` | `portofcall-scraping_bright-data_<mcp|web>` |
| portofcall-devtools | ElevenLabs | `elevenlabs` | `portofcall-devtools_elevenlabs_<mcp|web>` |
| portofcall-devtools | Botpress | `botpress` | `portofcall-devtools_botpress_<mcp|web>` |
| portofcall-devtools | Devs.ai | `devs-ai` | `portofcall-devtools_devs-ai_<mcp|web>` |
| portofcall-b2b-saas | Rippling | `rippling` | `portofcall-b2b-saas_rippling_<mcp|web>` |
| portofcall-b2b-saas | Deel | `deel` | `portofcall-b2b-saas_deel_<mcp|web>` |
| portofcall-b2b-saas | FreshBooks | `freshbooks` | `portofcall-b2b-saas_freshbooks_<mcp|web>` |
| portofcall-b2b-saas | QuickBooks | `quickbooks` | `portofcall-b2b-saas_quickbooks_<mcp|web>` |
| portofcall-llc-formation | Tailor Brands | `tailor-brands` | `portofcall-llc-formation_tailor-brands_<mcp|web>` |

Confirmation flags from `NETWORK-EVIDENCE.md`:
- **Apify:** the PartnerStack listing exists, but Apify's own page also mentions FirstPromoter for payouts. Confirm commissions are paid through PartnerStack.
- **Tailor Brands:** the PartnerStack listing exists, but its own site also uses HasOffers. Confirm.
- **QuickBooks:** listed on PartnerStack marketplace. Impact participation was reported but not independently confirmed. Keep it under PartnerStack unless confirmed otherwise.
- **Quaderno:** not in the catalogs. Its program runs on FirstPromoter, not PartnerStack. Needs an owner decision, and under the network-only rule it stays out.

**1. Signup URL:** https://dash.partnerstack.com/signup (marketplace: https://market.partnerstack.com/). Guide: https://support.partnerstack.com/hc/en-us/articles/20574018677395-Joining-the-PartnerStack-Network

**2. Account type / tax / privacy checklist**
- [ ] Sign up with `[portofcall-project-email]`. PartnerStack says a business-domain email strengthens the application. If the project email is on a Port of Call domain, use it. Otherwise the project email is still fine.
- [ ] **Business name: `Port of Call`**.
- [ ] **Business website:** `https://portofcall.<subdomain>.workers.dev`. It must load, or the application can be rejected.
- [ ] **LinkedIn Profile URL:** this field is requested, and PartnerStack says it must match the account. **Privacy flag:** a personal LinkedIn would expose personal identity. Leave it blank if optional, or use a Port of Call brand page if one exists. The owner decides.
- [ ] Location: United States.
- [ ] Tax / payout: W-9 as **Individual / Sole Proprietor** with the EIN, and payout to the personal checking account (direct deposit, Stripe, or PayPal). Private payout settings only.

**3. Recommended promotional method / category selections**
- Partner type: **Affiliate** and/or **Content creator**. If neither fits, use "Other": `Software directory`.
- Industries: Software / SaaS, Developer tools, Business services.
- Sales channels: Website / content.
- Audience location: United States / Global.
- Customer types: Developers, small businesses, startups.
- Preferred commission structure: Revenue share / recurring (CPA if asked).

**4. Publisher description (PartnerStack business description)**

> Port of Call is a multi-vertical directory of software, services, and tools for developers, small businesses, and AI-assisted workflows, including scraping and data APIs, AI voice and agent platforms, HR and global-payroll software, accounting, and LLC formation. Listings are factual catalog entries that people and AI assistants can browse or filter. Every referral link is presented on a human-readable handoff page (`/<vertical>/go/<provider>`) that shows an FTC affiliate disclosure, and the link is clicked directly by a human in their own browser. Port of Call never clicks links automatically, sends no bot or incentivized traffic, and never prefetches or auto-redirects through affiliate links. It has no user accounts and collects no personal information.

**5. Sub-ID:** parameter `sid` (additional ones: `sid1`, `sid2`, ...). Template: `<partnerstack link>?sid={sub_id}`, for example `...?sid=portofcall-scraping_apify_mcp`. PartnerStack notes that Sub IDs may not work for every partnered company. Check the first reports.

**6. Fees / prerequisites / gotchas**
- No signup fee found.
- Two-step approval: first join the **PartnerStack Network** (reviewed in about 5 business days), then apply to each marketplace program. Program applications can be filled in while the network review is pending.
- Minimum withdrawal: **$5 USD**. Commissions are typically paid out around the 13th of the month.
- Largest network by catalog count (10 providers), so it is the highest priority.

---

## 4. Awin

**Providers in Port of Call catalogs: 1**

| Vertical | Provider | Provider ID | Sub-ID template |
|---|---|---|---|
| portofcall-llc-formation | ZenBusiness | `zenbusiness` | `portofcall-llc-formation_zenbusiness_<mcp|web>` |

Confirmation flags: none.

**1. Signup URL:** https://ui.awin.com/publisher-signup/en/awin (guide: https://success.awin.com/s/article/How-do-I-join-Awin-as-a-Publisher)

**2. Account type / tax / privacy checklist**
- [ ] Register with `[portofcall-project-email]`.
- [ ] Account / publisher name: `Port of Call`. Account type: **Individual / Sole Proprietor**.
- [ ] Primary region: United States. Awin says this is where the audience is, not where you live.
- [ ] Promotional space URL: `https://portofcall.<subdomain>.workers.dev`.
- [ ] Tax: W-9 as **Individual / Sole Proprietor** with the EIN, in private payment/tax details only.
- [ ] Payment: bank transfer to the personal checking account, in private payment details only. Set the payment threshold to the **$20 USD** minimum (the default is $50 if you don't set one).

**3. Recommended promotional method / category selections**
- Promotional type: **Content** / website (directory or comparison). Not cashback, coupon, incentive, or browser extension.
- Sectors: Business / B2B services, Software / Technology, Finance & Insurance only if relevant. Pick the closest available options.

**4. Publisher description (Awin promotional space description)**

> Port of Call is a multi-vertical directory of software, services, and tools for developers, small businesses, and AI-assisted workflows, including an LLC formation and registered agent section. Listings are factual catalog entries that people and AI assistants can browse or filter. Every referral link is presented on a human-readable handoff page (`/<vertical>/go/<provider>`) that shows an FTC affiliate disclosure, and the link is clicked directly by a human in their own browser. Port of Call never clicks links automatically, sends no bot or incentivized traffic, and never prefetches or auto-redirects through affiliate links. It has no user accounts and collects no personal information.

**5. Sub-ID:** parameter `clickref` (`clickref2` to `clickref6` also exist; only `clickref` is visible to advertisers). Template: `<awin link>&clickref={sub_id}`, for example `...&clickref=portofcall-llc-formation_zenbusiness_web`.

**6. Fees / prerequisites / gotchas: $0 budget caveat**
- **Signup deposit:** Awin's official help article "What are the requirements for joining the Awin network?" confirms new publishers pay a **signup deposit**. Third-party reviews report it as about **$5 USD (£5 on the UK site)**, charged to a card, credited to the account, and **refunded with the first commission payment** once the threshold is reached. If the application is declined, the refund reportedly has to be requested. The exact US amount is shown on the signup form.
- This conflicts with the strict **$0 budget**. Options: (a) ask ZenBusiness's affiliate team for an Awin invitation link, which reportedly waives the deposit; (b) defer Awin; or (c) the owner explicitly approves the refundable ~$5 outlay. Only ZenBusiness is on Awin, so deferring costs little.
- Minimum payment threshold: $20 USD (default $50 if unset). Payments twice a month.
- Advertisers approve publishers separately. The site must be live.

---

## 5. FlexOffers

**Providers in Port of Call catalogs: 17**

| Vertical | Provider | Provider ID | Sub-ID template |
|---|---|---|---|
| portofcall-hosting | Cloudways | `cloudways` | `portofcall-hosting_cloudways_<mcp|web>` |
| portofcall-hosting | SiteGround | `siteground` | `portofcall-hosting_siteground_<mcp|web>` |
| portofcall-hosting | DigitalOcean | `digitalocean` | `portofcall-hosting_digitalocean_<mcp|web>` |
| portofcall-b2b-saas | Shopify Partners | `shopify-partners` | `portofcall-b2b-saas_shopify-partners_<mcp|web>` |
| portofcall-llc-formation | LegalZoom | `legalzoom` | `portofcall-llc-formation_legalzoom_<mcp|web>` |
| portofcall-travel | Airalo | `airalo` | `portofcall-travel_airalo_<mcp|web>` |
| portofcall-travel | Viator | `viator` | `portofcall-travel_viator_<mcp|web>` |
| portofcall-travel | GetYourGuide | `getyourguide` | `portofcall-travel_getyourguide_<mcp|web>` |
| portofcall-vpn | NordVPN | `nordvpn` | `portofcall-vpn_nordvpn_<mcp|web>` |
| portofcall-vpn | Mint Mobile | `mint-mobile` | `portofcall-vpn_mint-mobile_<mcp|web>` |
| portofcall-home-services | Thumbtack | `thumbtack` | `portofcall-home-services_thumbtack_<mcp|web>` |
| portofcall-home-services | HomeAdvisor | `homeadvisor` | `portofcall-home-services_homeadvisor_<mcp|web>` |
| portofcall-insurance | ERGO NEXT Insurance | `ergo-next` | `portofcall-insurance_ergo-next_<mcp|web>` |
| portofcall-insurance | Insurify | `insurify` | `portofcall-insurance_insurify_<mcp|web>` |
| portofcall-insurance | Simply Business | `simply-business` | `portofcall-insurance_simply-business_<mcp|web>` |
| portofcall-insurance | Insureon | `insureon` | `portofcall-insurance_insureon_<mcp|web>` |
| portofcall-insurance | Thimble | `thimble` | `portofcall-insurance_thimble_<mcp|web>` |

Confirmation flags from `NETWORK-EVIDENCE.md`:
- **Viator:** the FlexOffers listing found is "Viator – A TripAdvisor Company (AU)", a regional listing. Confirm a US program is available.
- **NordVPN:** FlexOffers rate-limited verification. Confirm the program is active.
- **Mint Mobile:** confirm program status.

**1. Signup URL:** https://www.flexoffers.com/sign-up/ (linked from https://www.flexoffers.com/publishers/; continues to the publisher registration form at publisherprobeta.flexoffers.com)

**2. Account type / tax / privacy checklist**
- [ ] Register with `[portofcall-project-email]`.
- [ ] Publisher / company name: `Port of Call`. Business type: **Individual / Sole Proprietor**.
- [ ] Website: `https://portofcall.<subdomain>.workers.dev`.
- [ ] Tax: W-9 through FlexOffers' payee (Tipalti) registration as **Individual / Sole Proprietor** with the EIN, in private tax settings only.
- [ ] Payment: **Local Bank Transfer** (US) to the personal checking account, in private payout settings only. It costs $1 per payment with a $25 monthly threshold.

**3. Recommended promotional method / category selections**
- Publisher type: **Product Comparison, Reviews, or Discovery**, and/or **Services and Tools** (FlexOffers' "Services and Tools" type covers technology that isn't an app). Content/Blog/Media is an acceptable secondary choice.
- Do **not** select coupon, loyalty/cashback, paid search, browser extension, or sub-network.
- Categories: Software, Web hosting, Business services, Travel, Insurance (business/auto comparison only).

**4. Publisher description (FlexOffers)**

> Port of Call is a multi-vertical directory of software, services, and tools for developers, small businesses, and AI-assisted workflows, including hosting, commerce platforms, LLC formation, travel and eSIMs, VPN and mobile plans, home services, and business insurance. Listings are factual catalog entries that people and AI assistants can browse or filter. Every referral link is presented on a human-readable handoff page (`/<vertical>/go/<provider>`) that shows an FTC affiliate disclosure, and the link is clicked directly by a human in their own browser. Port of Call never clicks links automatically, sends no bot or incentivized traffic, and never prefetches or auto-redirects through affiliate links. It has no user accounts and collects no personal information. Its insurance section is a neutral, unlicensed directory with objective filtering only and no health, Medicare, or ACA products.

**5. Sub-ID:** parameter `fobs` (Sub ID 1; `fobs2` to `fobs5` are Sub IDs 2 to 5). Template: `<flexoffers link>?fobs={sub_id}`, for example `...?fobs=portofcall-hosting_cloudways_mcp`.

**6. Fees / prerequisites / gotchas**
- No publisher signup fee found. The network fees FlexOffers publishes (3% of sales, 20% of leads, $50 monthly minimum) are charged to **advertisers**, not publishers.
- Payout thresholds and fees: $25 monthly threshold. Local Bank Transfer costs $1 per payment, PayPal $1, and checks $3.
- Two-stage approval: FlexOffers network approval first, then each advertiser program.
- Insurance programs may have extra compliance terms. Keep the neutral, unlicensed directory language and accept only flat-fee click/lead/quote terms.
- Largest network by catalog count (17 providers).

---

## Summary

| Network | Catalog providers | Sub-ID parameter | Signup fee | Minimum payout |
|---|---|---|---|---|
| Impact | 3 | `subId1` | None found | $10 |
| CJ Affiliate | 1 | `SID` | None found | Publisher-set minimum |
| PartnerStack | 10 | `sid` | None found | $5 withdrawal |
| Awin | 1 | `clickref` | **Refundable signup deposit (~$5 reported)**, conflicts with $0 budget | $20 USD (default $50) |
| FlexOffers | 17 | `fobs` | None found | $25 monthly |
| **Total** | **32** | | | |
