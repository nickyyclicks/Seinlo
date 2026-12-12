# Seinlo: business data collection, licensing and display assessment

Research date: 12 December 2026. Research only: nothing in the app, database or packages was changed.

This is not legal advice. It sets out what the licences, terms and laws say, what Seinlo can safely do now, and which questions a Dutch lawyer has to answer before launch.

## Update 12 December 2026 (Phase 11): what Seinlo uses now

This section records a product decision; it is not new legal research. The rest of this document is unchanged.

- **OpenStreetMap is no longer used.** OSM-derived records were removed by migration `20261219000000_live_discovery.sql`, so the ODbL attribution and share-alike points in section 3 no longer apply to new data.
- **Companies are found by a web search** (Claude Haiku 5.5 with Anthropic's web search tool, under Anthropic's paid commercial terms). The search only suggests a company name and website; nothing a search result says is stored as a fact.
- **Every stored fact comes from the company's own website** (section 7 applies): KVK number, address, company form, services, social media pages and technologies. Phone numbers and e-mail addresses are not stored, only whether a contact route exists. robots.txt is respected and a site that says it does not want sales approaches is skipped.
- **Clear one-person businesses (eenmanszaken) are left out**, which lowers the chance that company data is also personal data. The rule is lenient, so some companies run by one person can still come through: the GDPR points in section 7 still apply.
- **The address is checked at PDOK** (section 5).
- **Lawyer:** whether reading up to 10 pages per company website for a commercial lead service fits the text-and-data-mining exception, given that Seinlo honours robots.txt but not every machine-readable TDM opt-out format.

## How to read this

Every finding has one of two labels:

- **Confirmed**: read in the licence, terms or official page itself (sources at the end). For some items it was read in an earlier session; those are marked.
- **Lawyer**: the texts leave the question open, sources disagree, or I could not read the primary text. A Dutch lawyer (privacy plus database/IP) must answer these.

Three activities are treated separately throughout, because the law treats them differently:

1. **Showing facts about one company** (for example "Bakkerij X, Groningen, website x.nl, 4 open vacancies"). Single facts are not protected by copyright or database rights. The questions here are privacy and source terms.
2. **Redistributing a source database** (handing over the whole set, or a large part, of somebody else's database). This is where database rights, licences and share-alike apply.
3. **Generating new insights** (scores, signals, website checks, outreach drafts). These are Seinlo's own work. They stay limited only if they still contain the source data, or if they are personal data.

## Summary table

| Source | Classification | One-line reason |
|---|---|---|
| Public company websites | **Suitable with conditions** | The company's own publication. Conditions: GDPR for anything that identifies a person, respecting robots.txt and the text-and-data-mining opt-out, no copying of their text or images beyond what is needed. |
| OpenStreetMap Netherlands (ODbL) | **Suitable with conditions** | Free for commercial use, but showing OSM records to paying customers counts as "public use", so attribution and share-alike apply to the OSM-derived database. |
| PDOK (BAG, Locatieserver, CBS areas) | **Suitable for commercial use** | BAG is public domain; addresses and areas without names. |
| TenderNed | **Suitable with conditions** | Announcements are CC0, but contact persons inside them are still personal data. |
| GLEIF (LEI data) | **Suitable for commercial use** | CC0. Small conditions (no logo, no implied endorsement). Very few Dutch small businesses have an LEI, so its value is low. |
| KVK open dataset Basis Bedrijfsgegevens | **Suitable for commercial use, but not suitable for discovery** | CC BY 4.0, but no company name, no KVK number, no address, and only BVs and NVs. It cannot identify a single business. |
| KVK Handelsregister via the paid API | **Requires additional permission or licensing** | Cheap, but KVK's terms forbid serving several customers from your own collection of KVK data (art. 7 of the database conditions, enforcement suspended since 2021), and the court case on KVK's database right is still at the EU Court of Justice. |

## 1. KVK open dataset Basis Bedrijfsgegevens

**What it is (confirmed).** A free dataset that KVK publishes as a "high-value dataset" under EU Implementing Regulation 2023/138 and the Dutch Wet hergebruik van overheidsinformatie. You can download it in bulk (a ZIP file with one CSV file, separated by semicolons, refreshed every working day) or query it through an API.

**What is in it (confirmed).** Only BVs and NVs. Per company:

- start date of activities (`datumAanvang`);
- active yes/no (`actief`);
- insolvency code (`insolventieCode`: bankruptcy, debt restructuring, suspension of payment);
- legal form (`rechtsvormCode`: BV or NV);
- the first two digits of the postcode of the visiting address (`postcodeRegio`);
- SBI activity codes, with main and secondary activity (`activiteiten`);
- member state (`lidstaat`).

**What is not in it (confirmed).** Company name, KVK number, street address, full postcode, website, number of employees, and any sole proprietorship (eenmanszaak). KVK's stated reason: it cannot judge case by case whether a name, KVK number or address is personal data, so it leaves them out of every record.

**Can it identify individual businesses? No.** The bulk file has no name and no number, and a two-digit postcode covers a whole region (for example "97" is most of Groningen province). The API is the wrong way round for discovery: you put in a KVK number you already know and get these fields back. It does not return the number, and it is limited to one query per minute per IP address (plus 200 per five minutes for all users together).

**Rule on combining (confirmed).** The terms forbid enriching the dataset "in such a way that the data can be traced to an individual person". Linking it with other sources is otherwise allowed.

**What it can do for Seinlo.** Market context, not leads. For example: "In postcode region 97 there are 1,240 active BVs in construction, 85 of them started this year." It could feed a "market size" line in an agency's settings or onboarding. It cannot fill a lead list.

**Licence: CC BY 4.0 (confirmed).**
- Attribution: name KVK as the source, link the licence and say if you changed the data. KVK gives no fixed wording. A sentence such as "Bron: KVK Handelsregister Open Dataset Basis Bedrijfsgegevens, CC BY 4.0" fits the licence.
- No share-alike.
- Storing, combining, AI analysis, showing and redistributing are all allowed.

**Personal data.** None by design. Sole proprietorships are excluded.

**Classification: suitable for commercial use, not suitable for company discovery.**

### Compared with the paid KVK API

**Cost (confirmed on developers.kvk.nl, 12 December 2026).**

| Item | Price |
|---|---|
| Subscription | €6.40 per month (one page still says €6.20) |
| Zoeken | €0 per query |
| Basisprofiel, Vestigingsprofiel, Naamgeving | €0.02 per query each |
| Mutatieservice | €1,279 per year |

Limits: 300,000 queries per month and 100 per second. KVK APIs carry no VAT.

**What the Zoeken API can search on (confirmed).**
- You can search by: name, KVK number, RSIN, branch number, street with house number, postcode (only together with a house number), place (`plaats`) and type.
- You cannot search by SBI code or activity, and you cannot search by municipality.
- It returns: name, KVK number, branch number, address and type. It does not return website, phone number or SBI code.
- Pagination: at most 100 pages of 100 results each.

**What this means.** Even the paid API does not do category discovery. To find "all hairdressers in Groningen" you would have to list every company in the place (limited to 10,000 results per search) and then buy a Basisprofiel per company (€0.02) to learn its SBI code. KVK's bulk product for selections by sector and region is the separate, paid KVK Dataservice.

**Conclusion.** Money is not the obstacle; €6.40 a month is trivial. The obstacles are:

1. the terms on reuse (see section 2);
2. the fact that the API is not built for the geographic plus category search Seinlo needs.

The paid API is therefore not legally necessary, and not even the most practical route to discovery. Section 9 sets out a launch combination without it.

## 2. KVK Handelsregister (public register data, commercial reuse)

**What can be collected.** Through the API or KVK's own website you can collect name, KVK number, addresses, SBI codes, number of employees and the non-mailing indicator. For sole proprietorships this includes the owner's trade name, which is often the owner's own name.

**Confirmed rules from the KVK terms of use and API agreement** (read 11 December 2026 in an earlier session; already recorded in README.md, "KVK terms"):

- Wherever KVK data is shown, show the date it was fetched and the sentence "Voor actuele informatie met juridische derdenwerking dient u altijd het Handelsregister te raadplegen."
- Never suggest Seinlo works for, with or on behalf of KVK, and never use the KVK logo.
- Never make data searchable by a person's name.
- Respect the non-mailing indicator (NMI). KVK describes it as a "nee-nee sticker" in the register: the address may not be used for advertising mail or door-to-door sales. KVK says itself that the NMI does not cover e-mail or phone; for e-mail the Telecommunicatiewet applies (section 8).
- KVK numbers and addresses of sole proprietorships are personal data. KVK's privacy FAQ (confirmed) calls the KVK number of an eenmanszaak "indirect personal data", and says BV and NV data are not personal data.
- **Art. 7 of the KVK database conditions** forbids building your own collection of KVK data and using it to serve several customers. This is exactly Seinlo's model: one company database, many agencies. KVK suspended enforcing it in July 2021, pending the court case below.

**Court case (confirmed through rechtspraak.nl and legal news, ECLI:NL:GHARL:2026:313).** The trade association VVZBI is suing KVK. Timeline:

| Date | Step |
|---|---|
| December 2021 | Court of Midden-Nederland: KVK has no database right on the Handelsregister. |
| 2024 | Appeal court Arnhem-Leeuwarden, interim judgment (ECLI:NL:GHARL:2024:6204): reusing extracts unchanged is "reuse" under the Open Data Directive and cannot be blocked with a database right. This is a provisional view. |
| 20 January 2026 | The appeal court referred questions to the EU Court of Justice: can a public body be the "maker" of a database under art. 7(1) of the Database Directive, and is passing on register extracts "reuse"? |

No ruling has been found yet.

**The answers per question.**

| Question | Answer |
|---|---|
| Store in Seinlo's database? | Yes, for your own use under the agreement. Storing it to serve several agencies is the art. 7 question. **Lawyer.** |
| Combine with other sources? | Not forbidden by the terms as read. Combining does not cure the art. 7 issue. |
| AI business intelligence? | Scores and signals are Seinlo's own work. Showing the underlying KVK fields to customers is the art. 7 question. |
| Show individual profiles to paying customers? | Single facts about one company are not a "substantial part" of a database. Repeated, systematic display of many records can still count as reuse under database law (Databankenwet art. 2(1)(b), "repeated and systematic extraction"). Together with art. 7 this is the core open question. **Lawyer.** |
| Redistribute or expose via SaaS? | Not without permission while art. 7 stands. Export features (CSV of KVK fields) carry the highest risk. |
| Attribution | The mandatory sentence and the fetch date (confirmed). |
| Share-alike | None. The risk is a database right or contract, not share-alike. |
| Personal data | All sole proprietorship and vof data: trade name with the person's name, address (often a home address), KVK number. Also director and owner names, if fetched. |
| Sole proprietorships | Visiting addresses can always be shielded by the owner (confirmed, KVK). Seinlo should never show a home address, never search by person name, and treat the whole record as personal data under the GDPR. |
| Deletion and correction | GDPR art. 16 (correction), 17 (erasure) and 21 (objection) apply to Seinlo's copy, even though KVK itself is exempt from some of these rights for the register (confirmed, KVK privacy page). Refresh data regularly so shielded addresses and changes are carried over. |

**Classification: requires additional permission or licensing** for Seinlo's multi-customer model. That holds until either KVK gives written permission (a licence or reseller arrangement), or the EU Court of Justice and the appeal court rule that KVK has no database right.

## 3. OpenStreetMap Netherlands (ODbL 1.0)

**What can be collected.** Shops, offices, craft and service businesses with tags such as `name`, `website`, `shop=*`, `office=*`, `craft=*`, `opening_hours` and coordinates. A bulk extract of the Netherlands is available (for example from Geofabrik). Coverage is uneven: good for shops and hospitality, weaker for offices and home-based sole traders.

**Licence: Open Database License 1.0 (confirmed).**
- Commercial use is allowed.
- The OSM Foundation's guidelines "carry no formal legal weight". The ODbL text is binding, and the Foundation "cannot grant exceptions".

**The three cases in the ODbL.**

- **Derivative Database**: OSM data that you "adapt, modify, enhance, correct or extend". A table of OSM businesses cleaned up and enriched with crawled website data is a Derivative Database.
- **Collective Database**: OSM kept as an independent database next to other, unrelated databases.
- **Produced Work**: a finished result, such as a map image or a report. The guideline is clear (confirmed): if the result "is intended for the extraction of the original data, then it is a database and not a Produced Work". Business profile pages that show OSM names and addresses record by record therefore count as a database, not a Produced Work.

**Public use (confirmed, ODbL definition of "Publicly").** Use counts as public when it reaches people other than you, your employees and those under your control. Paying customers are outside Seinlo, so showing OSM-derived records to agencies is public use. Paying does not change this; the FAQ says recipients may redistribute "without payment".

**Share-alike (ODbL art. 4.4, confirmed).** If you publicly use a Derivative Database, you must offer that Derivative Database under the ODbL, or offer the means to recreate it. Anyone who asks, including a competitor, can then get the OSM-derived business table with Seinlo's corrections and additions to it.

**Combining with other data (confirmed, Collective Database guideline).**
- Data counts as independent only if, for a given kind of data, it is "either all OSM or all non-OSM" within a regional cut of at least a whole country.
- Matching non-OSM rows to OSM rows (on name, address or OSM id) is a "reference" for a database join, which takes it out of the safe cases.
- The guideline's own example of a proprietary restaurant list merged and deduplicated with OSM says the proprietary data "may be subject to the ODbL share-alike terms".

**Substantial extract (confirmed, Substantial guideline).**
- A one-off extract of fewer than 100 features is not substantial.
- Systematic extraction ("all eating places within an area") is substantial at any size.
- Seinlo's use is systematic, so the 100-feature rule does not help.

**Attribution (ODbL art. 4.3, confirmed).**
- Credit "OpenStreetMap" and make clear the data is under the ODbL, for example "© OpenStreetMap-bijdragers, ODbL" with a link to openstreetmap.org/copyright.
- Place it where users would look: on each profile where OSM data appears and in the about or source information.
- Any CSV export must also carry the attribution and the licence link.

**AI insights.** A score or text Seinlo generates is new analysis. If it is shown as a finished result and not as a way to extract OSM data, it is closest to a Produced Work. Produced Works need attribution, and the underlying derivative database must be offered on request (ODbL art. 4.5–4.6). Seinlo's own signal data (vacancies, page speed, website checks) comes from the company website, not from OSM.

**The key design choice.** Keep OSM in its own layer:

- One table holds the OSM-derived fields: OSM id, name, coordinates, category tags, website tag and Seinlo's corrections to them. Seinlo stays ready to publish that table under the ODbL whenever asked. This costs little: it is OSM data anyway.
- Seinlo's own findings (signals, scores, checks, drafts) live in separate tables, keyed on the website domain and not on the OSM id. They come from the company's website, an independent source.
- Whether that separation keeps Seinlo's own tables outside the "Derivative Database" is not settled by the guidelines, which were written mainly for maps. **Lawyer.**

**Personal data.** OSM includes home-based businesses, and some `name` values are a person's name. The ODbL says nothing about privacy; the GDPR applies to Seinlo's copy as normal.

**Sole proprietorships.** No special OSM rule. The GDPR rules from section 7 apply.

**Deletion and correction.** Refresh from OSM regularly. If a business asks Seinlo to delete its data, Seinlo must stop processing it (GDPR), even though it stays in OSM. Seinlo keeps a suppression list so the next OSM import does not add the business back.

**Classification: suitable with conditions.** The conditions:
1. attribution;
2. readiness to publish the OSM-derived layer under the ODbL;
3. a design that keeps Seinlo's own findings separate.

## 4. GLEIF (LEI data)

**What it is.** The global register of Legal Entity Identifiers. Per entity: legal name, legal and head-office address, legal form, registration authority and number (for Dutch entities usually the KVK number), status and parent relations.

**Licence (from the GLEIF LEI Data Terms of Use; the page was only partly read verbatim).**
- Data is under CC0: no attribution required, commercial use, combining and redistribution allowed.
- Section IV adds:
  - no use of the GLEIF logo or trademark;
  - no implied endorsement or misleading association with GLEIF;
  - use the official access service and do not get around its technical limits.
- Golden Copy files are free, three times a day.
- **Lawyer: low priority.** Read section IV once in full before relying on it.

**Value for Seinlo.** Low. Only entities that need an LEI have one: mostly companies with financial-market reporting duties, not the local small and medium businesses that are Seinlo's target. It does give name plus KVK number legally and free, for the entities it covers.

**Personal data.** Rare (entities only). An LEI for a sole trader would be personal data.

**Classification: suitable for commercial use** (but of little help with discovery).

## 5. PDOK (BAG, Locatieserver, CBS areas)

**BAG (Basisregistratie Adressen en Gebouwen).**
- "Publiek domein" (public domain mark 1.0) on data.overheid.nl; owner Kadaster (confirmed).
- Addresses, buildings, building year, use purpose and coordinates. No names of people or businesses.

**Locatieserver.**
- PDOK's free geocoding service: address or postcode to coordinates, municipality and province, plus reverse geocoding and suggestions.
- No rate limits are documented on its wiki (confirmed).
- Use it sparingly, and cache the results.

**CBS Wijken en Buurten / Gebiedsindelingen.**
- Boundaries of municipalities, districts and neighbourhoods, with key figures.
- The PDOK pages read did not state a licence. CBS publishes its open data under CC BY 4.0 as a rule. **Check before use:** if it is CC BY, add "Bron: CBS".

**The answers per question.**
- Storing, combining, AI use, showing and redistributing are all allowed.
- No share-alike.
- Attribution is not required for BAG, and is good practice.

**Personal data.** An address on its own is not about a person. Linking a BAG address to a sole proprietorship can turn it into a home address of an identifiable person. So the rule is the same as for KVK: never show the address of an eenmanszaak in Seinlo unless the business publishes it itself as its business address.

**Classification: suitable for commercial use.**

## 6. TenderNed

**What it is.** The Dutch government tender platform. All announcements are public (confirmed).

**Licence.**
- The announcement dataset on data.overheid.nl is CC0 1.0; owner PIANOo (confirmed).
- Access routes:
  - RSS feed and the TNS publication web service, with no login stated;
  - half-yearly Excel files;
  - an XML API that needs a username and password from TenderNed. Asking for these is an account request the owner makes herself.
- TenderNed's site terms (art. 16) say the rights in the site texts and databases belong to the State and that trademarks need permission. The CC0 dataset licence is the specific permission for the announcement data.
- Not mentioned in the terms read: scraping the website itself. Use the open data feeds, not the website.

**Value for Seinlo.**
- Announcements of marketing, communications and web assignments by public bodies are a useful signal for agencies themselves ("a municipality is looking for a website builder").
- Award notices show which companies won public contracts, a possible growth signal.

**Personal data (confirmed).** TenderNed itself "does not provide personal data to third parties". Announcements can still contain names, e-mail addresses and phone numbers of contact persons at the contracting authority. CC0 waives copyright and database rights, not the GDPR. Seinlo should drop personal contact fields on import, or keep only the organisation's general contact details.

**Sole proprietorships.** Award winners can be sole traders: their name is then personal data. The normal GDPR rules apply.

**Classification: suitable with conditions** (strip personal contact data; use the open feeds).

## 7. Public company websites

This is Seinlo's richest and most legally solid source: the company publishes the information itself so that customers can find it.

**What can be collected.**

- Business facts: company name, services, location, opening hours, vacancies, technology used, page speed, SEO basics, social links, and the KVK number. Dutch businesses must show their KVK number on their website; I believe this is Handelsregisterbesluit 2008 art. 50, but the statute was behind a bot check. **Verify.**
- Business contact details: general e-mail (info@), general phone number, contact form.

**Copyright and database rights (Auteurswet, Databankenwet).**
- Facts are free. A small business website is rarely a protected database.
- Crawling makes copies. The text-and-data-mining exception (Auteurswet art. 15o, in force since 2020, with a matching exception in the Databankenwet) allows this for commercial purposes, unless the rightsholder has opted out in a machine-readable way.
- Whether robots.txt alone counts as such an opt-out is unsettled. A 2024 Dutch judgment (DPG Media and others against HowardsHome) required the opt-out to be machine-readable and aimed at the right crawlers.
- Seinlo already respects robots.txt (`inspectWebsite`). It should also honour `noai`/TDM-reservation signals if present, and identify its crawler clearly in its user agent.
- Do not republish the site's text or images. Short quoted evidence (a vacancy title, a sentence as proof of a signal) is fine under the quotation right (Auteurswet art. 15a), with a link to the source page.
- Screenshots in website checks: shown to the agency and to the company itself. Low risk, but keep them private and delete them with the check.
- Website terms of use: under CJEU C-30/14 (Ryanair) the owner of an unprotected database can limit use by contract. A "no scraping" line in a footer is rarely accepted as a binding contract by a crawler. **Lawyer, low priority.** Seinlo should still skip sites whose terms clearly forbid automated collection.

**Personal data (GDPR).** These all count as personal data:
- names and photos of staff;
- personal e-mail addresses (jan@bedrijf.nl);
- direct phone numbers;
- everything about a sole proprietorship or small vof whose name contains the owner's name.

Even info@ of a one-person business points to one person.

- Legal basis: legitimate interest (GDPR art. 6(1)(f)). The EU Court of Justice confirmed on 4 October 2024 (C-621/22, KNLTB) that a purely commercial interest can be a legitimate interest, if the processing is necessary and passes the balancing test. The Dutch Data Protection Authority (AP) took a stricter line earlier and has since updated its scraping guidance (April 2025). I could not read that PDF (access refused). **Lawyer:** confirm how the AP now applies this to B2B lead generation.
- Data minimisation (art. 5(1)(c)):
  - collect business facts;
  - store no staff names, photos or private details;
  - store a person's name only when it is the business's own contact point and needed for the outreach draft.
- Informing people (art. 14): for sole proprietorships and named contacts, Seinlo must provide the art. 14 information. It needs a public privacy notice about its company database. The first outreach message from the agency can carry a short notice with a link. Whether the "disproportionate effort" exception (art. 14(5)(b)) covers the rest is a judgment call. **Lawyer.**
- Right to object (art. 21(2)–(3)): an objection to direct marketing is absolute. Seinlo needs a public way for businesses to opt out, and a suppression list that keeps them out of every agency's leads for good.
- Impact assessment (art. 35): systematic scoring of many businesses, combined from several sources, may need a DPIA. The AP's list of processing that requires one includes large-scale profiling and combining data sets. **Lawyer;** doing a short DPIA is cheap insurance.
- Roles:
  - Seinlo is controller for its company database and scoring.
  - Each agency is controller for its own outreach.
  - Whether they are joint controllers (art. 26) for the lead list is open. **Lawyer.**

**Monitoring changes.** Re-crawling is fine for business facts. For personal data, keep only the current value and a short history (storage limitation, art. 5(1)(e)). Set a fixed retention period, for example: delete companies that have not been a lead for 12 months, and remove signal evidence after 12 months.

**Classification: suitable with conditions.**

## 8. Outreach drafts (applies to every source)

**Seinlo only drafts; agencies send.** The sending rules therefore bind the agency, but Seinlo should not steer them into a breach.

**E-mail: Telecommunicatiewet art. 11.7.**
- Unsolicited commercial e-mail needs prior consent.
- Since 2009 the Dutch opt-in also covers legal persons, not only consumers.
- I could not read the statute text in this session (bot check). **Lawyer:** confirm whether any exception applies to addresses a business publishes for contact, and how ACM applies this to a single personalised message.
- Practical consequence: cold e-mail from an agency to a business is legally risky in the Netherlands.
- Seinlo's drafts work best as messages for a contact form, LinkedIn, a phone call or a letter, or for an e-mail where a lawful basis exists.

**Phone.** B2B calls are not covered by the consumer opt-in rule of 2021, but the receiver can object. **Lawyer to confirm.**

**Post.** Respect the KVK non-mailing indicator, if known.

**Every message:** clear sender identity and a simple way to opt out, which then feeds Seinlo's suppression list.

## 9. Smallest combination to launch without the paid KVK API

| Layer | Source | Licence | What it gives |
|---|---|---|---|
| Discovery | OpenStreetMap NL extract | ODbL | Businesses with name, category, location and website, searchable by region and category |
| Location | PDOK Locatieserver + BAG (+ CBS areas) | Public domain (CBS: check) | Municipality, province, coordinates, area filters |
| Profile and signals | The company's own website | Own publication; GDPR plus text-and-data-mining rules | Services, vacancies, speed, SEO, KVK number shown on the site, contact route |
| Optional signal | TenderNed open data | CC0 | Public tenders and awards |
| Optional context | KVK open dataset | CC BY 4.0 | Market size per sector and region (no leads) |

Why this is the smallest set that works:

- **OSM is the only free source that combines a business name, a category and a location in bulk.** It replaces KVK for discovery, without art. 7 risk.
- **The website is what Seinlo analyses anyway.** It also supplies the KVK number legally, because the company itself publishes it.
- **PDOK makes location filters reliable.** Without it, place names in OSM are inconsistent.
- **What you give up:**
  - companies without a website, or missing from OSM, are not found (many sole traders, which also lowers privacy risk);
  - no employee counts from KVK (the size signal would come from the website: team page, vacancies);
  - no KVK non-mailing flag (it only concerns post);
  - no automatic "active or dissolved" check (a dead website is a proxy).
- **KVK can come back later**, without changing the model, once a lawyer has cleared it or KVK gives permission. One option is a per-company check that an agency triggers itself, which may fit "own use" better than bulk storage. **Lawyer.**

**Conditions to meet before launch:**

1. ODbL attribution on profiles and exports, and a ready ODbL release of the OSM-derived layer.
2. A public privacy notice for the company database (GDPR art. 13–14), a public opt-out page and a permanent suppression list (art. 21).
3. Data minimisation: no staff names, photos or home addresses. For sole proprietorships, show only what the business publishes as its business details.
4. A fixed retention period, with deletion carried out automatically.
5. A short DPIA.
6. Crawler: robots.txt (already done), text-and-data-mining opt-out signals, a clear user agent, and polite rates.
7. Strip personal contact fields from TenderNed data.
8. Outreach drafts default to channels that do not need e-mail consent, or carry a clear warning to the agency about art. 11.7.


## Sources

Read in this session (12 December 2026):

- KVK open dataset: [developer documentation](https://developers.kvk.nl/nl/documentation/open-dataset-basis-bedrijfsgegevens-api), [product page](https://www.kvk.nl/producten-bestellen/kvk-handelsregister-open-data-set/), [data.overheid.nl entry](https://data.overheid.nl/dataset/kvk-handelsregister-open-dataset-basis-bedrijfsgegevens)
- KVK API: [pricing](https://developers.kvk.nl/pricing), [Zoeken API documentation](https://developers.kvk.nl/documentation/zoeken-api), [terms of use page](https://developers.kvk.nl/terms-of-use). The agreement PDFs could not be read as text in this session; the terms were read on 11 December 2026 (README.md).
- KVK privacy and the non-mailing indicator: [privacy](https://www.kvk.nl/over-kvk/privacy/), [privacy FAQ](https://www.kvk.nl/over-kvk/veelgestelde-vragen-over-privacy-en-het-handelsregister/), [shielding addresses](https://www.kvk.nl/over-het-handelsregister/afschermen-van-je-bezoekadres-wat-is-mogelijk/), [NMI](https://www.kvk.nl/over-het-handelsregister/adres-beschermen-tegen-reclamepost-en-verkoop-aan-de-deur/)
- Court case: [ECLI:NL:GHARL:2026:313](https://uitspraken.rechtspraak.nl/details?id=ECLI%3ANL%3AGHARL%3A2026%3A313), [ECLI:NL:GHARL:2024:6204](https://uitspraken.rechtspraak.nl/details?id=ECLI%3ANL%3AGHARL%3A2024%3A6204), [IE-Forum](https://www.ie-forum.nl/artikelen/prejudiciele-vragen-over-databankenrecht-en-hergebruik-van-handelsregistergegevens), [IT en Recht](https://www.itenrecht.nl/artikelen/hof-arnhem-leeuwarden-legt-hvj-eu-vragen-voor-over-databankenrecht-kvk-en-hergebruik-handelsregister)
- OpenStreetMap: [Licence and Legal FAQ](https://osmfoundation.org/wiki/Licence/Licence_and_Legal_FAQ), [Produced Work guideline](https://osmfoundation.org/wiki/Licence/Community_Guidelines/Produced_Work_-_Guideline), [Collective Database guideline](https://osmfoundation.org/wiki/Licence/Community_Guidelines/Collective_Database_Guideline_Guideline), [Substantial guideline](https://osmfoundation.org/wiki/Licence/Community_Guidelines/Substantial_-_Guideline), [Regional Cuts guideline](https://osmfoundation.org/wiki/Licence/Community_Guidelines/Regional_Cuts_-_Guideline), [Geocoding guideline](https://osmfoundation.org/wiki/Licence/Community_Guidelines/Geocoding_-_Guideline), [Attribution guidelines](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines), [copyright page](https://www.openstreetmap.org/copyright)
- GLEIF: [LEI Data Terms of Use](https://www.gleif.org/en/meta/lei-data-terms-of-use) (partly verbatim), [Golden Copy](https://www.gleif.org/en/lei-data/gleif-golden-copy)
- PDOK: [BAG on data.overheid.nl](https://data.overheid.nl/dataset/10491-bag), [BAG at PDOK](https://www.pdok.nl/introductie/-/article/basisregistratie-adressen-en-gebouwen-ba-1), [Locatieserver wiki](https://github.com/PDOK/locatieserver/wiki/API-Locatieserver), [CBS Wijken en Buurten](https://www.pdok.nl/introductie/-/article/cbs-wijken-en-buurten)
- TenderNed: [dataset](https://data.overheid.nl/dataset/aankondigingen-van-overheidsopdrachten---tenderned), [terms of use](https://www.tenderned.nl/cms/en/english/tenderned-terms-use)
- Privacy and copyright background (search results, primary texts not opened): [CJEU C-621/22 judgment](https://eur-lex.europa.eu/legal-content/NL/TXT/PDF/?uri=CELEX%3A62022CJ0621), [AP scraping guidance April 2025](https://www.autoriteitpersoonsgegevens.nl/system/files?file=2025-04%2FHandreiking+scraping_april+2025.pdf), [Advocatenblad on commercial interest](https://magazine.advocatenblad.nl/2025-01/commercieel-belang-kan-gerechtvaardigd-zijn/), [DPG Media v HowardsHome commentary](https://copyrightblog.kluweriplaw.com/2025/01/16/dpg-media-et-al-vs-howardshome-a-national-ruling-on-dsms-press-publishers-rights-and-tdm-exceptions/?output=pdf), [ACM on spam](https://www.acm.nl/nl/spam)

Could not be read (bot check or access refused): the statute texts on wetten.overheid.nl (Telecommunicatiewet, Handelsregisterwet) and the AP website. Statements that rely on them are marked "Lawyer" or "verify".
