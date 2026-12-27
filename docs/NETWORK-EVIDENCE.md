# Network-only provider evidence (checked 2026-12-19)

Policy: list only providers whose affiliate/referral program runs on Impact, CJ, PartnerStack, FlexOffers or Awin.
Evidence is recorded per provider in `networkEvidenceUrl`. The owner should re-confirm each program before applying.

| Vertical | Provider | Network | Evidence |
|---|---|---|---|
| scraping | Apify | partnerstack | market.partnerstack.com/program/apify (Apify's own page also mentions FirstPromoter for payouts) |
| scraping | Bright Data | partnerstack | brightdata.com/affiliate links to dash.partnerstack.com |
| hosting | Liquid Web | impact | app.impact.com campaign signup link for Liquid Web |
| hosting | Cloudways | flexoffers | flexoffers.com Cloudways program (Active) |
| hosting | SiteGround | flexoffers | flexoffers.com SiteGround program (Active) |
| hosting | DigitalOcean | flexoffers | flexoffers.com DigitalOcean program (Active) |
| b2b-saas | Shopify | flexoffers | flexoffers.com Shopify program (Active) |
| b2b-saas | Rippling | partnerstack | market.partnerstack.com/program/rippling |
| b2b-saas | Deel | partnerstack | deel.com/partner/affiliates references PartnerStack |
| llc-formation | Tailor Brands | partnerstack | market.partnerstack.com/program/tailorbrands (own site also uses HasOffers) |
| llc-formation | ZenBusiness | awin | zenbusiness.com/affiliate-program links Awin merchant profile |
| llc-formation | LegalZoom | flexoffers | flexoffers.com LegalZoom program (Active) |
| travel | Airalo | flexoffers | flexoffers.com Airalo program (Active) |
| travel | Viator | flexoffers | flexoffers.com "Viator – A TripAdvisor Company (AU)" listing (regional; confirm US availability) |
| travel | GetYourGuide | flexoffers | flexoffers.com "Getyourguide Global" listing |
| travel | Booking.com | cj | booking.com affiliate page instructs registration with CJ |
| vpn | NordVPN | flexoffers | flexoffers.com NordVPN listing (FlexOffers rate-limited verification; confirm status) |
| vpn | Surfshark | impact | surfshark.com/affiliate: available on Impact Radius, CJ, Awin and others |
| vpn | Mint Mobile | flexoffers | flexoffers.com Mint Mobile listing (confirm status) |
| home-services | Thumbtack | flexoffers | flexoffers.com Thumbtack program |
| home-services | HomeAdvisor | flexoffers | flexoffers.com Home Advisor program |
| insurance | ERGO NEXT | flexoffers | flexoffers.com ERGO NEXT listing |
| insurance | Insurify | flexoffers | flexoffers.com Insurify listing |
| insurance | Simply Business | flexoffers | flexoffers.com Simply Business US listing |
| insurance | Insureon | flexoffers | flexoffers.com Insureon listing |
| insurance | Thimble | flexoffers | flexoffers.com Thimble listing |

## Added 2026-12-19 (later update)
| Vertical | Provider | Subcategory | Network | Evidence |
|---|---|---|---|---|
| devtools | ElevenLabs | ai_voice_and_agents | partnerstack | https://elevenlabs.io/affiliates links dash.partnerstack.com/elevenlabsinc |
| devtools | Botpress | ai_voice_and_agents | partnerstack | https://botpress.com/partners: commissions managed through PartnerStack |
| devtools | Devs.ai | ai_voice_and_agents | partnerstack | https://market.partnerstack.com/program/devsai |
| devtools | Envato | digital_assets_and_templates | impact | https://www.envato.com/affiliates/ links app.impact.com Envato Elements signup |
| b2b-saas | FreshBooks | accounting_invoicing_tax | partnerstack | https://market.partnerstack.com/program/freshbooks |
| b2b-saas | QuickBooks | accounting_invoicing_tax | partnerstack | https://market.partnerstack.com/program/quickbooks (Impact participation reported but not independently confirmed; quickbooks.intuit.com was intermittently unreachable from the build box, returned 200 via an external fetch) |

Not added: **Quaderno**. Reported as PartnerStack, but https://quaderno.io/affiliates and its support article point to https://partners.quaderno.io/, which runs on FirstPromoter, and no PartnerStack listing was found. Needs owner decision.

Commission terms supplied with the request (e.g. recurring percentages) are not stored in the catalog.

## Removed (no established-network program verified, or direct-only)
- ScrapingBee (FirstPromoter, direct)
- Vercel, Supabase, PostHog, Sentry (no network program found) → `portofcall-devtools` currently has **zero** providers
- Vori (partner/referral program, no network found)
- Jerry (direct referral partner program), The Zebra, Sigo Seguros (customer referral program), Hiscox (direct), EverQuote, Tivly (direct affiliate pages)
