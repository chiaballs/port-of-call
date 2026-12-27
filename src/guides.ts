import type { VerticalSlug } from "./schema";

export interface GuideSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface GuideTable {
  caption: string;
  headers: string[];
  rows: string[][];
}

export interface GuideFaq {
  question: string;
  answer: string;
}

export interface Guide {
  slug: string;
  vertical: VerticalSlug;
  title: string;
  shortTitle: string;
  description: string;
  eyebrow: string;
  updated: string;
  readMinutes: number;
  featured?: boolean;
  featuredProviders: string[];
  takeaways: string[];
  intro: string;
  comparisonTable: GuideTable;
  sections: GuideSection[];
  faqs: GuideFaq[];
  relatedSlugs: string[];
}

const GUIDES: Guide[] = [
  {
    slug: "managed-web-hosting-buyer-guide",
    vertical: "portofcall-hosting",
    title: "Shared vs. Managed VPS vs. Cloud Hosting: How to Pick the Right Tier",
    shortTitle: "Web Hosting Tiers Compared",
    description:
      "Compare shared hosting, managed cloud platforms, managed VPS/dedicated servers, and self-managed cloud infrastructure across SiteGround, Cloudways, Liquid Web, and DigitalOcean.",
    eyebrow: "Web Hosting",
    updated: "2026-12-19",
    readMinutes: 6,
    featuredProviders: ["siteground", "cloudways", "liquid-web", "digitalocean"],
    takeaways: [
      "Your hosting choice comes down to two axes: how much server administration you want to handle yourself, and how isolated your compute resources need to be.",
      "SiteGround covers shared, cloud, and WordPress hosting; Cloudways adds a managed layer on top of third-party cloud infrastructure; Liquid Web focuses on managed VPS, dedicated, and cloud servers; DigitalOcean offers self-managed cloud infrastructure (Droplets, managed databases, app hosting).",
      "Always compare renewal rates, backup policies, staging tools, and support scope on each host's official site—not just introductory offers.",
    ],
    intro:
      "Choosing web hosting is much easier once you separate marketing labels from architecture. Almost every site fits into one of four tiers: shared hosting, managed cloud platforms, managed VPS or dedicated servers, or self-managed cloud infrastructure. Here is how those tiers work and how the four providers in Port of Call's Web Hosting directory map to them.",
    comparisonTable: {
      caption: "Hosting tiers and providers listed in Port of Call's Web Hosting directory",
      headers: ["Provider", "Catalog Category", "Management Level", "Typical Workload Fit"],
      rows: [
        [
          "SiteGround",
          "Shared and cloud hosting",
          "Managed hosting control panel",
          "Content sites, small business websites, and managed WordPress setups",
        ],
        [
          "Cloudways",
          "Managed cloud hosting",
          "Managed platform on third-party cloud",
          "Teams wanting cloud scalability without maintaining raw Linux servers",
        ],
        [
          "Liquid Web",
          "Managed hosting",
          "Managed VPS, dedicated & cloud",
          "High-availability business sites, WooCommerce stores, and agency workloads",
        ],
        [
          "DigitalOcean",
          "Cloud infrastructure",
          "Self-managed (with managed DB/App options)",
          "Developers deploying custom apps, APIs, containers, and Droplets",
        ],
      ],
    },
    sections: [
      {
        heading: "1. Decide how much server ops you want to own",
        paragraphs: [
          "With self-managed cloud infrastructure like DigitalOcean, you get full control over virtual machines (Droplets), networking, and runtimes, alongside optional managed databases and app hosting. That flexibility is ideal for developers, but OS patching, security hardening, and monitoring remain your responsibility.",
          "Managed providers take server maintenance off your plate. SiteGround handles shared, cloud, and WordPress environments through an approachable control panel; Cloudways puts a managed deployment layer on top of third-party cloud providers; and Liquid Web specializes in managed VPS, dedicated servers, and cloud hosting for teams that want dedicated resources with managed support.",
        ],
      },
      {
        heading: "2. Buyer checklist before choosing a hosting plan",
        paragraphs: [
          "Before signing up for any plan, verify these operational details directly on the provider's official website:",
        ],
        bullets: [
          "Renewal pricing vs. promotional pricing: Confirm what the plan costs after any initial billing term.",
          "Backups and restores: Check whether automated daily backups and one-click restores are included or billed as add-ons.",
          "Resource limits: Look at CPU, RAM, storage, bandwidth, and inode or visit limits—not just 'unlimited' headlines.",
          "Staging and migrations: Confirm whether staging environments and site migration tools are included for your CMS or framework.",
          "Support channels and SLAs: Verify live support hours, response channels, and what issues fall inside vs. outside managed support.",
        ],
      },
    ],
    faqs: [
      {
        question: "When should a site move off shared hosting?",
        answer:
          "Consider moving to managed cloud or managed VPS hosting when traffic spikes cause slowdowns, you run resource-heavy e-commerce or membership plugins, or you need isolated resources and custom server configuration.",
      },
      {
        question: "Can I use DigitalOcean if I am not a Linux administrator?",
        answer:
          "DigitalOcean is built primarily for developers. If you want cloud infrastructure without managing the underlying server stack yourself, compare a managed cloud layer like Cloudways or a managed host like Liquid Web or SiteGround.",
      },
    ],
    relatedSlugs: [
      "llc-formation-and-registered-agent-guide",
      "cloud-and-app-hosting-options-guide",
    ],
  },
  {
    slug: "llc-formation-and-registered-agent-guide",
    vertical: "portofcall-llc-formation",
    title: "LLC Formation & Registered Agents: What to Compare Before Filing",
    shortTitle: "LLC Formation & Registered Agents",
    description:
      "Compare online LLC formation services and registered agent offerings across Tailor Brands, ZenBusiness, and LegalZoom—including state fees and compliance checklists.",
    eyebrow: "Business Formation",
    updated: "2026-12-19",
    readMinutes: 6,
    featuredProviders: ["tailor-brands", "zenbusiness", "legalzoom"],
    takeaways: [
      "Every LLC filing involves two separate costs: the state filing fee (set by your state) and any optional service fee charged by a formation provider.",
      "Tailor Brands, ZenBusiness, and LegalZoom all offer online LLC formation, but differ in how they bundle branding, ongoing compliance, registered agent service, and legal document services.",
      "Port of Call does not provide legal or tax advice—confirm state requirements and current package pricing directly on each provider's official website or with a qualified professional.",
    ],
    intro:
      "Forming a Limited Liability Company (LLC) can be done directly through your state's Secretary of State website or with the help of an online formation service. Online platforms streamline paperwork and offer add-ons such as registered agent service, EIN filing assistance, and annual compliance reminders. Before choosing a package, compare what is included in the base tier versus recurring annual renewals.",
    comparisonTable: {
      caption: "Online LLC formation services listed in Port of Call's SMB Formation directory",
      headers: ["Provider", "Category", "Core Focus", "Key Items to Verify on Official Site"],
      rows: [
        [
          "Tailor Brands",
          "Formation service",
          "LLC formation paired with branding and related small-business tools",
          "Package tiers, registered agent renewal cost, and optional branding add-ons",
        ],
        [
          "ZenBusiness",
          "Formation service",
          "Online business formation, registered agent, and ongoing compliance services",
          "Included filing services, renewal rates, and expedited filing options",
        ],
        [
          "LegalZoom",
          "Formation service",
          "Online legal services including business formation and registered agent service",
          "Formation package scope, operating agreement inclusion, and legal plan terms",
        ],
      ],
    },
    sections: [
      {
        heading: "1. Understand what a registered agent actually does",
        paragraphs: [
          "Most U.S. states require an LLC to list a registered agent with a physical street address in the state of formation who is available during regular business hours to receive official state correspondence and service of process (legal notices).",
          "Many founders can act as their own registered agent if they have a qualifying in-state physical address and keep regular hours, though that address typically becomes part of the public record. Commercial registered agent services—offered by formation providers or standalone agents—provide a commercial address and forward official notices for an annual fee.",
        ],
      },
      {
        heading: "2. What to compare before selecting a formation package",
        paragraphs: [
          "Headline formation prices rarely tell the full story. Compare the full first-year and second-year cost using this checklist:",
        ],
        bullets: [
          "State filing fees: Charged separately by the state regardless of which service you use—verify your state's current fee.",
          "Registered agent renewals: Check whether registered agent service is included for year one or billed separately, and verify the annual renewal rate.",
          "Operating agreement & EIN: Note that an Employer Identification Number (EIN) can be obtained directly from the IRS at no cost, while providers may charge a convenience fee to file it for you.",
          "Annual reports and compliance alerts: Confirm what ongoing state filings your state requires and whether compliance monitoring auto-renews.",
          "Cancelation and upsells: Review every checkbox during checkout so you only select add-ons you actually need.",
        ],
      },
    ],
    faqs: [
      {
        question: "Do I have to use an online formation service to start an LLC?",
        answer:
          "No. You can file Articles of Organization directly with your state's business filing office and apply for an EIN directly with the IRS. Online formation services are optional tools for founders who prefer guided workflows or bundled registered agent and compliance services.",
      },
      {
        question: "Does Port of Call provide legal or tax advice on business structure?",
        answer:
          "No. Port of Call is an informational comparison directory only. Consult a licensed attorney or CPA for advice on entity structure, state selection, or tax elections.",
      },
    ],
    relatedSlugs: [
      "managed-web-hosting-buyer-guide",
      "b2b-commerce-and-ops-saas-buyer-guide",
    ],
  },
  {
    slug: "web-scraping-and-data-api-buyer-guide",
    vertical: "portofcall-scraping",
    title: "Web Scraping Platforms vs. Proxy and Scraping APIs: What to Compare",
    shortTitle: "Scraping & Data APIs Compared",
    description:
      "A factual buyer's guide to web scraping and data collection tools, comparing Apify's Actor platform with Bright Data's proxy networks and scraping APIs across interfaces, free tiers, billing models, and compliance checks.",
    eyebrow: "Search, Web Scraping & Data APIs",
    updated: "2026-12-24",
    readMinutes: 6,
    featuredProviders: ["apify", "bright-data"],
    takeaways: [
      "Scraping and data API providers differ mainly in what they run for you: reusable scraping and automation programs, proxy network access, or ready-made APIs that return page content or search results.",
      "Apify is a cloud platform for running web scraping and automation tools called Actors, with an API and dataset storage. Bright Data provides proxy networks, web scraping APIs, and web data collection products.",
      "Both providers list an official MCP server and REST APIs, a free tier with monthly credits, and pay-as-you-go billing, according to their official documentation as checked on 2026-12-21.",
      "Usage-based costs such as proxy bandwidth can add up on heavy crawls, so set spend limits and confirm current pricing on each provider's official site.",
      "Check each target site's terms of use, robots rules, and applicable law before collecting data, and avoid collecting personal information you do not need.",
    ],
    intro:
      "Developers, data teams, and AI assistants increasingly need structured data from the public web, whether for price monitoring, research, search results, or feeding an automated workflow. The tools that collect that data are built differently: some run scraping code you choose on managed cloud infrastructure, while others sell proxy access and APIs that fetch pages for you. This guide explains the criteria to compare and shows how the two providers in Port of Call's Search, Web Scraping & Data APIs directory line up, so you can verify the details on each provider's official site.",
    comparisonTable: {
      caption: "Scraping and data API providers listed in Port of Call's Search, Web Scraping & Data APIs directory",
      headers: ["Provider", "Catalog Category", "Product Model", "Interfaces Listed", "Billing Model Listed"],
      rows: [
        [
          "Apify",
          "Scraping platform",
          "Cloud platform for running web scraping and automation tools (Actors), with dataset storage and the Apify Store of community and official Actors",
          "Official MCP server, REST API, CLI, webhooks, and JavaScript/Python SDKs",
          "Free tier with monthly platform usage credits; pay-as-you-go compute usage beyond included plan credits",
        ],
        [
          "Bright Data",
          "Scraping and proxy",
          "Proxy networks (residential, ISP, and datacenter), web scraping APIs, and web data collection products",
          "Official MCP server, REST APIs, and webhooks",
          "Free tier with monthly API credits across Web Unlocker, SERP, and Web Scraper APIs; pay-as-you-go billing without long-term commitment",
        ],
      ],
    },
    sections: [
      {
        heading: "1. Start with the job: run scrapers, fetch pages, or route traffic",
        paragraphs: [
          "Before comparing providers, decide which part of the data collection job you want a provider to handle. If you want to run ready-made or custom scraping and automation programs without managing servers, a platform model like Apify fits: it runs Actors in the cloud, stores their output as datasets, and lets AI agents discover and run Store Actors as tools through the official Apify MCP server.",
          "If the harder problem is reaching pages reliably, for example pages that block automated requests or return different results by location, a proxy and scraping API provider like Bright Data fits: it offers residential, ISP, and datacenter proxy networks plus Web Unlocker, SERP, Web Scraper, and Browser APIs.",
        ],
      },
      {
        heading: "2. Check how AI assistants and code connect",
        paragraphs: [
          "Both listed providers document an official MCP server, which lets compatible AI assistants call their tools directly, and both document REST APIs and webhooks. Apify also documents a CLI and JavaScript and Python SDKs, and Bright Data documents SDKs. If an AI assistant will trigger collection jobs, confirm which tools the MCP server exposes and how results are returned before building a workflow around it.",
        ],
      },
      {
        heading: "3. Understand free tiers, usage billing, and spend limits",
        paragraphs: [
          "Both providers offer a free tier with monthly credits and self-serve signup, and both support pay-as-you-go billing. Free tier limits differ in kind: Apify's free tier caps monthly platform credits and Actor memory and concurrency, and Bright Data's monthly free API credits can be used across its Web Unlocker, SERP, Web Scraper, and Browser APIs.",
          "Port of Call does not store provider prices. Check current credit amounts, per-unit rates, and plan terms on each provider's official pricing page, and set usage or spend limits where the provider offers them.",
        ],
        bullets: [
          "Proxy traffic: On Apify, residential proxy traffic is metered separately and can consume credits quickly on heavy crawls.",
          "Bandwidth and browser costs: Bright Data bills usage-based bandwidth and scraping-browser costs, which require monitoring spend limits.",
          "Verification steps: Bright Data residential and ISP proxy zones require identity and compliance (KYC) verification before full activation.",
        ],
      },
      {
        heading: "4. Compliance and responsible data collection checklist",
        paragraphs: [
          "Scraping tools do not decide whether a particular collection is allowed. Before running a job, review these points:",
        ],
        bullets: [
          "Target site rules: Read the target site's terms of use and robots rules, and prefer official APIs or data feeds where they exist.",
          "Personal data: Avoid collecting personal information unless you have a lawful basis and a clear need, and check privacy obligations that apply to you.",
          "Authentication and access controls: Do not bypass logins, paywalls, or technical access controls you are not authorized to use.",
          "Load: Rate-limit requests so collection does not degrade the target site.",
          "Provider compliance: Both listed providers state SOC 2 and GDPR compliance in their documentation; confirm current attestations on their official sites.",
        ],
      },
    ],
    faqs: [
      {
        question: "What is the difference between Apify and Bright Data in Port of Call's directory?",
        answer:
          "Apify is listed as a scraping platform: a cloud platform for running web scraping and automation tools (Actors) with an API and dataset storage. Bright Data is listed under scraping and proxy: it provides proxy networks, web scraping APIs, and web data collection products. Which model fits depends on whether you mainly need to run scraping programs or mainly need proxy access and page-fetching APIs.",
      },
      {
        question: "Can AI assistants use these providers directly?",
        answer:
          "Both providers list an official MCP server, which compatible AI assistants can use to call their tools. Apify's official MCP server lets AI agents discover and run Apify Store Actors as tools. Confirm current MCP capabilities in each provider's official documentation.",
      },
      {
        question: "Do these providers have free tiers?",
        answer:
          "Yes. Apify's free tier includes monthly platform usage credits, and Bright Data's free tier includes monthly API credits across its Web Unlocker, SERP, and Web Scraper APIs. Limits apply, and Port of Call does not store the credit amounts, so check each provider's official site.",
      },
      {
        question: "Why doesn't this guide list prices?",
        answer:
          "Credit amounts, per-unit usage rates, and plan terms change regularly. Port of Call links to each provider through a handoff page that shows the affiliate disclosure before you continue, so you can verify current pricing on the official site.",
      },
    ],
    relatedSlugs: ["cloud-and-app-hosting-options-guide"],
  },
  {
    slug: "b2b-commerce-and-ops-saas-buyer-guide",
    vertical: "portofcall-b2b-saas",
    title: "B2B Commerce, HR, Payroll & Accounting Software: What Small Businesses Should Compare",
    shortTitle: "B2B Commerce & Ops SaaS",
    description:
      "A factual buyer's guide to business operations software, comparing Shopify Partners, Rippling, Deel, FreshBooks, and QuickBooks across signup model, product scope, integrations, and renewal terms.",
    eyebrow: "B2B Commerce & Ops SaaS",
    updated: "2026-12-24",
    readMinutes: 7,
    featuredProviders: ["shopify-partners", "rippling", "deel", "freshbooks", "quickbooks"],
    takeaways: [
      "Business operations software covers different jobs: building online stores, managing HR and payroll, paying international contractors and employees, and bookkeeping and invoicing.",
      "Signup models differ. Shopify Partners, FreshBooks, and QuickBooks offer self-serve signup, while Rippling requires a sales-led demo and custom quote, and Deel's employer-of-record and payroll onboarding typically starts with a sales demo.",
      "FreshBooks and QuickBooks note that introductory promotional discounts renew at standard subscription rates, so compare renewal terms, plan limits, and add-on costs.",
      "Port of Call does not store subscription prices; confirm current plans, seat or headcount charges, and contract terms on each provider's official site.",
    ],
    intro:
      "Small businesses and the developers who support them often choose several operations tools at once: a commerce platform for selling online, HR and payroll software as the team grows, and accounting software to track money. These products are sold in different ways and scale on different units, such as clients, employees, or contractors. This guide groups the five providers in Port of Call's B2B Commerce & Ops SaaS directory by the job they do and lists the facts to verify on each provider's official site.",
    comparisonTable: {
      caption: "Providers listed in Port of Call's B2B Commerce & Ops SaaS directory",
      headers: ["Provider", "Catalog Category", "Main Scope Listed", "Signup Model Listed", "Integration Interfaces Listed"],
      rows: [
        [
          "Shopify Partners",
          "Commerce platform",
          "Shopify's partner program for developers, designers, and agencies building on Shopify, with unlimited non-production development stores",
          "Self-serve partner registration; free partner account",
          "Official Shopify Dev MCP, GraphQL/REST APIs, webhooks, and Shopify CLI",
        ],
        [
          "Rippling",
          "HR and operations",
          "Workforce management platform combining HR, payroll, IT device management, and finance tools",
          "Sales-led demo and custom quote required",
          "REST API and webhooks",
        ],
        [
          "Deel",
          "HR and operations",
          "Global payroll, employer-of-record (EOR), and international contractor management",
          "EOR and payroll onboarding typically starts via sales demo",
          "REST API, sandbox environment, and webhooks",
        ],
        [
          "FreshBooks",
          "Accounting and invoicing",
          "Cloud accounting and invoicing for freelancers and small businesses",
          "Self-serve",
          "REST API and webhooks (Callbacks API)",
        ],
        [
          "QuickBooks",
          "Accounting and invoicing",
          "Accounting software from Intuit for small businesses, widely supported by US bookkeepers and tax workflows",
          "Self-serve",
          "REST API, webhooks, and official SDKs",
        ],
      ],
    },
    sections: [
      {
        heading: "1. Group tools by the business job",
        paragraphs: [
          "These five providers are not direct substitutes for each other. Shopify Partners is a program for developers, designers, and agencies building on Shopify. Rippling combines HR, payroll, IT, and finance tools in one modular platform, while Deel focuses on global payroll, employer-of-record services, and international contractor management. FreshBooks and QuickBooks are cloud accounting and invoicing products for small businesses.",
          "Listing the jobs your business needs done first makes the comparison narrower and keeps unrelated products from being compared on the wrong criteria.",
        ],
      },
      {
        heading: "2. Know whether signup is self-serve or sales-led",
        paragraphs: [
          "Self-serve products let you create an account and start a trial or plan online. Sales-led products require a demo and a quote before onboarding. Rippling requires a sales-led demo and custom quote, with no self-serve public signup. Deel documents that EOR and payroll onboarding typically starts via a sales demo and involves entity compliance checks. Shopify Partners, FreshBooks, and QuickBooks list self-serve signup.",
        ],
      },
      {
        heading: "3. Check plan limits, add-ons, and renewal terms",
        paragraphs: [
          "Subscription costs often depend on limits and add-ons that are easy to miss on a pricing page. Verify these details on each provider's official site:",
        ],
        bullets: [
          "FreshBooks: Entry plans cap the number of active billable clients and charge extra per team member, and promotional introductory discounts renew at standard rates.",
          "QuickBooks: Introductory promo discounts revert to standard monthly rates after the promotional window, and payroll, time tracking, and live bookkeeping are separate paid add-ons.",
          "Rippling: Modular pricing scales per employee per month across HR, IT, and finance add-ons.",
          "Deel: Per-contractor and per-EOR-employee pricing scales with headcount and country.",
          "Shopify Partners: A partner account is free and includes unlimited non-production development stores; confirm what applies when a store moves to production on Shopify's official site.",
        ],
      },
      {
        heading: "4. Review integrations, APIs, and security documentation",
        paragraphs: [
          "If you or an AI assistant will connect these tools to other systems, check the documented interfaces. All five providers list REST APIs and webhooks. Shopify Partners also lists the official Shopify Dev MCP and Shopify CLI, Deel lists a sandbox environment, and QuickBooks lists official SDKs.",
          "Rippling and Deel state SOC 2 and GDPR compliance in their public documentation. Ask any provider for its current security documentation and data processing terms before connecting payroll or financial data.",
        ],
      },
    ],
    faqs: [
      {
        question: "Which of these providers can a small business sign up for without talking to sales?",
        answer:
          "Shopify Partners, FreshBooks, and QuickBooks list self-serve signup. Rippling requires a sales-led demo and custom quote, and Deel's employer-of-record and global payroll onboarding typically starts with a sales demo. Confirm current signup options on each provider's official site.",
      },
      {
        question: "What is the difference between Rippling and Deel as listed in Port of Call?",
        answer:
          "Rippling is listed as a workforce management platform combining HR, payroll, IT device management, and finance tools. Deel is listed as a global payroll, employer-of-record, and contractor management platform. Businesses comparing them can check which modules, countries, and employment models each supports on the providers' official sites.",
      },
      {
        question: "Are FreshBooks and QuickBooks priced the same after signup?",
        answer:
          "Both list introductory promotional discounts that renew at standard subscription rates. Plan limits and add-ons differ, for example FreshBooks entry plans cap active billable clients, and QuickBooks sells payroll, time tracking, and live bookkeeping as separate add-ons. Port of Call does not store prices, so compare current plans on each official site.",
      },
      {
        question: "Why doesn't this guide recommend one product?",
        answer:
          "Port of Call is an independent directory that lists factual product information and sorts listings objectively. The right tool depends on your business needs, location, and budget, which only you can assess with current information from each provider.",
      },
    ],
    relatedSlugs: ["llc-formation-and-registered-agent-guide"],
  },
  {
    slug: "cloud-and-app-hosting-options-guide",
    vertical: "portofcall-hosting",
    title: "Cloud Servers, App Platforms & Free Tiers: Comparing Hosting Options for Developers",
    shortTitle: "Cloud & App Hosting Options",
    description:
      "A factual guide to cloud infrastructure and application hosting platforms, comparing AWS, Google Cloud, Oracle Cloud, DigitalOcean, Hetzner, Vultr, Fly.io, Railway, and Render across management level, free tier terms, and developer interfaces.",
    eyebrow: "Web Hosting",
    updated: "2026-12-24",
    readMinutes: 8,
    featuredProviders: ["aws", "digitalocean", "fly-io", "google-cloud", "hetzner", "oracle-cloud", "railway", "render", "vultr"],
    takeaways: [
      "Developer hosting options fall into two broad groups: cloud infrastructure, where you manage virtual servers yourself, and application hosting platforms, which deploy apps, services, and databases from code or templates.",
      "Free tier terms vary widely. Some are time-limited credits, some are monthly allowances, and some free services sleep or stop when idle or when an allowance runs out.",
      "Several providers require a payment method or card verification at signup, even for free plans, and some free services are not intended for production workloads.",
      "Port of Call does not store hosting prices; confirm current usage rates, free tier limits, and billing rules on each provider's official site.",
    ],
    intro:
      "Port of Call's managed web hosting guide compares shared hosting, managed cloud platforms, managed VPS and dedicated servers, and self-managed cloud infrastructure using SiteGround, Cloudways, Liquid Web, and DigitalOcean. Since then, the Web Hosting directory has added cloud infrastructure providers and application hosting platforms aimed mostly at developers. This guide covers those options: what each provider offers, how its free tier works, and which limits to check before deploying.",
    comparisonTable: {
      caption: "Cloud infrastructure and application hosting providers listed in Port of Call's Web Hosting directory",
      headers: ["Provider", "Catalog Category", "What It Offers (Listed)", "Free Tier Terms Listed"],
      rows: [
        [
          "AWS",
          "Cloud infrastructure",
          "Virtual servers (Amazon EC2), storage, databases, and managed services",
          "New customers can open a Free Tier account on the Free plan with sign-up credits plus credits earned by exploring services, usable for up to 6 months; the account closes after 6 months or when credits run out",
        ],
        [
          "Google Cloud",
          "Cloud infrastructure",
          "Compute Engine virtual machines, Cloud Run serverless compute, Cloud Storage, BigQuery, and other services",
          "Free trial credit for new customers; Free Tier includes monthly free usage of more than 20 products, including one e2-micro VM in one of three US regions",
        ],
        [
          "Oracle Cloud",
          "Cloud infrastructure",
          "Virtual machines, storage, databases, and networking",
          "Always Free services available for an unlimited time with limitations, plus a 30-day free trial credit",
        ],
        [
          "DigitalOcean",
          "Cloud infrastructure",
          "Virtual machines (Droplets), managed databases, and app hosting",
          "No permanent always-free VM tier; payment method required on signup",
        ],
        [
          "Hetzner",
          "Cloud infrastructure",
          "Shared and dedicated vCPU cloud servers in Germany, Finland, Singapore, and the USA",
          "No free tier is listed for Hetzner Cloud servers",
        ],
        [
          "Vultr",
          "Cloud infrastructure",
          "Cloud Compute virtual machines, bare metal, cloud GPU, managed databases, and Kubernetes",
          "No permanent always-free VM tier; payment method verification required before provisioning",
        ],
        [
          "Fly.io",
          "App hosting platform",
          "Apps running in lightweight virtual machines (Fly Machines) across regions",
          "Free plan with a one-time starting credit and no credit card; the credit expires after 7 days, and Machines stop after 5 minutes of runtime while using it",
        ],
        [
          "Railway",
          "App hosting platform",
          "Services, databases, and static sites deployed from code or templates, billed by the second",
          "Free plan needs no credit card and includes a monthly usage allowance; container services sleep after 5 to 10 minutes without outbound traffic",
        ],
        [
          "Render",
          "App hosting platform",
          "Web services, static sites, background workers, cron jobs, and managed Postgres and Key Value stores",
          "Free web services spin down after 15 minutes without inbound traffic; Render says Free instances should not be used for production",
        ],
      ],
    },
    sections: [
      {
        heading: "1. Cloud infrastructure vs. application hosting platforms",
        paragraphs: [
          "Cloud infrastructure providers give you virtual servers and related services such as storage, databases, and networking. AWS, Google Cloud, Oracle Cloud, DigitalOcean, Hetzner, and Vultr are listed in this group. On unmanaged infrastructure, operating system patching, security hardening, and backups are generally your responsibility unless you use managed services.",
          "Application hosting platforms such as Fly.io, Railway, and Render focus on deploying applications. They run apps as services or lightweight virtual machines, and several can deploy from code or templates, which reduces the server administration you handle directly.",
        ],
      },
      {
        heading: "2. Read free tier terms carefully",
        paragraphs: [
          "Free tiers are not all the same, and the differences affect whether a free plan can run a real service:",
        ],
        bullets: [
          "Time-limited credits: AWS Free plan accounts close 6 months after opening or when credits run out, and Fly.io's no-card starting credit expires after 7 days.",
          "Always-available allowances: Oracle Cloud offers Always Free services for an unlimited time with limitations, and Google Cloud's Free Tier includes monthly free usage of more than 20 products. Oracle notes that idle Always Free compute instances may be reclaimed.",
          "Sleeping services: Railway Free plan container services sleep when idle, Render free web services spin down after 15 minutes without inbound traffic, and Fly.io stops Machines after 5 minutes of runtime while using the no-card credit.",
          "Data persistence: Render free web services have an ephemeral filesystem and cannot attach persistent disks.",
          "Card requirements: DigitalOcean and Google Cloud free trial signup require a payment method, Vultr requires payment method verification, and Oracle accepts credit cards or debit cards that function like credit cards but not prepaid or virtual cards.",
        ],
      },
      {
        heading: "3. Check billing behavior after the free tier",
        paragraphs: [
          "Usage-based billing can continue in ways that are easy to overlook. Vultr notes that stopped instances continue to accrue charges until they are destroyed, unless snapshot storage is used. Railway bills usage by the second, and DigitalOcean uses hourly pay-as-you-go billing with no long-term contract and no standard cash refund policy on consumed usage. Set budget alerts where a provider offers them, and remove unused resources when a project ends.",
        ],
      },
      {
        heading: "4. Developer interfaces and AI assistant support",
        paragraphs: [
          "If you manage infrastructure from code or through an AI assistant, check which interfaces each provider documents:",
        ],
        bullets: [
          "AWS publishes open source MCP servers for AWS in the awslabs/mcp repository.",
          "Google Cloud publishes official remote MCP servers, documented in its MCP servers documentation.",
          "DigitalOcean lists an official MCP server, REST API, and doctl CLI.",
          "Railway and Render each provide an official MCP server for managing resources from compatible AI apps.",
          "Hetzner documents a REST API and CLI, and Vultr documents a REST API, CLI, Terraform provider, and SDKs.",
        ],
      },
    ],
    faqs: [
      {
        question: "How is this guide different from the managed web hosting guide?",
        answer:
          "The managed web hosting guide compares shared hosting, managed cloud platforms, managed VPS and dedicated servers, and self-managed infrastructure using SiteGround, Cloudways, Liquid Web, and DigitalOcean. This guide covers the cloud infrastructure and application hosting providers added to the Web Hosting directory, with a focus on free tier terms and developer interfaces.",
      },
      {
        question: "Can a free tier run an always-on production service?",
        answer:
          "Often not. Railway and Render free services sleep or spin down when idle, Fly.io stops Machines after 5 minutes while using its no-card credit, and Render says Free instances should not be used for production applications. Check each provider's current free tier limits on its official site.",
      },
      {
        question: "Which providers list Always Free compute?",
        answer:
          "Oracle Cloud lists Always Free compute, including AMD-based micro instances and Arm-based Ampere A1 Flex instances within a monthly free allowance. Google Cloud's Free Tier covers one non-preemptible e2-micro VM per month in one of three US regions. Limits and eligibility can change, so confirm on the official sites.",
      },
      {
        question: "Why doesn't this guide list prices?",
        answer:
          "Cloud and app hosting rates, free allowances, and billing rules change frequently and depend on usage. Port of Call links to each provider through a handoff page that shows the disclosure before you continue, so you can verify current pricing on the official site.",
      },
    ],
    relatedSlugs: ["managed-web-hosting-buyer-guide", "web-scraping-and-data-api-buyer-guide"],
  },
];

const BY_SLUG = new Map<string, Guide>(GUIDES.map((g) => [g.slug, g]));

export function allGuides(): readonly Guide[] {
  return GUIDES;
}

export function getGuide(slug: string): Guide | undefined {
  return BY_SLUG.get(slug);
}

export function guidesForVertical(vertical: string): Guide[] {
  return GUIDES.filter((g) => g.vertical === vertical);
}

export function featuredGuides(): Guide[] {
  return GUIDES.filter((g) => g.featured);
}
