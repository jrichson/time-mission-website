# SEO audit and plan: Time Mission V2 (US site)

Status: audit done, nothing changed yet. Waiting for approval before editing.
Built from `jefferson/website-v2-scoreboard` at commit ad7002d.

## 1. How the site is built
- **Framework:** Astro static build, hosted on Cloudflare Pages. A Pages Function handles the leaderboard API.
- **Pages:** `src/pages/*.astro`, with body copy in `src/partials/*.frag.txt`. City pages are built from `src/lib/location-page-shell.ts`. SEO landing pages come from `src/lib/seo-landing/pages.mjs`.
- **Titles, meta, canonical, hreflang:** set per page and resolved in the shared head component. Spanish copy lives in `src/data/site/page-i18n.json` (`/es/...` mirrors).
- **Venue data:** `data/locations.json`. It holds the name, address, geo, phone, hours, booking URL, FAQs and the mall or center name. It holds no price, parking, food or dress code.
- **Schema:** Organization on every page and BreadcrumbList on most. City pages already have EntertainmentBusiness and FAQPage.
- **Sitemap:** `dist/sitemap.xml`, 194 URLs (97 English, 97 Spanish).
- **Redirects:** `public/_redirects`, 647 lines. It covers EU cities (moved to timemission.eu) and old `.html` URLs.

## 2. Key findings
1. **Stray "STEP INTO THE" in H1s.** The homepage and the 9 open city H1s hold a hidden SEO line plus the visible "STEP INTO THE" words, so Google reads "...Mission Rooms. STEP INTO THE". Fixable in markup only, with no visual change.
2. **774 city-prefixed copies** (for example `/houston/faq`, `/houston/groups/birthdays`) are indexable but point their canonical at the general page. Google lists these as "Duplicate, Google chose canonical." They are the most likely cause of the 485 "not indexed" pages. They are not harmful, but it also means **no city group page can rank** today.
3. **Titles:** 62 of 194 are over 60 characters. City titles run 54 to 67, and the "Things to do" titles run 60 to 68.
4. **Meta descriptions:** 99 of 194 are over 155 characters. 6 are duplicates (blog and press pairs).
5. **Duplicate titles:** the blog index and 3 blog posts each have the same title on the English and Spanish versions. Fine for hreflang pairs, but the Spanish title should be translated.
6. **City FAQs are thin.** Houston, Dallas and Edison have 0 venue FAQs, Orland Park has 1, and the others have 3 to 4. The target is 6 to 8.
7. **No price data on city pages.** There's no Offer or priceRange in the schema, and nothing in the venue data.
8. **Sitelinks:** Google picks sitelinks from indexable pages linked to the main result. Nashville's sitelinks show Free Ticket Sign-Up, Creator Program, Teacher Pass, Press Images and the Spanish sign-up, because those are indexable and in the sitemap. Other cities' sign-up pages are already noindex. You can't force sitelinks, but you can remove bad candidates and give Google clear good ones.
9. **The canonical tag is already clean** (no query string) on every page checked. A Yext UTM URL competing with /philadelphia means Google indexed that URL before V2. The V2 canonical fixes it over time. Changing the Yext listing URL to the clean `/philadelphia` stops new copies.

## 3. Plan, page by page (needs your OK)

### A. Titles and meta (every page)
- **Homepage:** "Time Mission | Immersive Experience, 25+ Mission Rooms" (54). The meta mentions time travel once.
- **City pages:** "Time Mission [City], [ST] | 25+ Mission Rooms" (about 40 to 50). The meta works in "things to do in [City]" and "escape room alternative."
- **SEO pages:** shorten to under 60 characters, for example "Things to Do in Orland Park, IL | Time Mission".
- **All metas** under 155 characters, unique, with one benefit and one call to action.

### B. H1 fix (markup only)
- Keep "STEP INTO THE MISSION" exactly as it looks, but move those visual words out of the `<h1>`.
- The `<h1>` becomes a single clean line. On city pages it includes the city name, for example "Time Mission Dallas at Mockingbird Station".

### C. City pages (9 open)
- Add a short copy block using each phrase once: an immersive experience in [City] (paired with "25+ mission rooms, teams of 2 to 5"), escape room alternative, things to do, fun things to do for adults, indoor activities, date night, teens and families, and the mall or center name.
- Link to team building and birthday parties with descriptive anchor text.
- Add a **Plan your visit** block (address, hours, parking, pricing, what to wear). Address and hours come from data. Parking, pricing and what to wear stay TODO until you send them.

### D. Group pages
- The general pages already exist: birthdays, corporate, field-trips, holidays, private-events, bachelor-ette.
- **Recommended:** make `/[city]/groups/[type]` real city pages. Each would get its own canonical, city H1 and title, 150 to 300 words, and stay in the sitemap. They keep each city's booking buttons, forms and nav, which they already do. Start with corporate, birthdays and field-trips across the 9 open cities (27 pages).
- Leave holidays, private-events and bachelor-ette city copies canonical to the general page for now.

### E. FAQ
- Expand `/faq` with the 9 questions from your brief.
- Show 6 to 8 on each city page, with FAQPage schema that matches the visible text.
- Price, parking and food answers stay TODO until you confirm the facts.

### F. Structured data
- **City pages:** keep EntertainmentBusiness and add image and priceRange once the price is known. Keep Breadcrumb.
- **SEO and group pages:** add FAQPage wherever an FAQ shows.

### G. Technical
- **Sitemap:** list only indexable, self-canonical pages. Add the 27 new city group pages. Keep the 774 copies out (they already are).
- **Sitelinks cleanup:** noindex and drop from the sitemap: `/press/images`, `/press/brand-guidelines`, `/[city]/creators`, `/creators`, `/houston/spinandscore/rules`, legal pages are optional. Keep `/nashville/signup` indexable only until the free-ticket offer ends.
- **City-page links:** add a consistent "Plan your visit" link row (Book, Birthday Parties, Team Building, Things to Do, FAQ, Directions). This is the main signal for good sitelinks.
- **Redirect map:** I need the list of old V1 URLs from Search Console (Pages > Not indexed > export) to build it. The V1 `.html` URLs and EU cities are already covered.
- **Alt text:** audit all images and add what is shown plus the city.
- **Internal links:** home and city pages link to group pages with anchors like "team building in Dallas."

### H. /offers page (proposal only)
- A simple page listing current official promos, pulled from the venue ticker data (for example, opening offers and educator passes), with a "no other codes are valid" line.
- Title: "Time Mission Promo Codes & Offers | Official".
- Not built until you OK it.

## 4. Facts (from the FAQ page) and what is still TODO
Facts I'll use, taken from `/faq`:
- **Session length:** 60, 90 or 120 minutes. Most groups play 15 to 20 missions in 90 minutes.
- **Missions:** 25 to 30 depending on location, each 1 to 5 minutes, any order, replayable.
- **Ages:** 6 to 106. Ages 6 to 13 need an adult in the group, and 14+ can play alone.
- **Teams:** 2 to 5 players. Bigger groups split into teams that compete.
- **Booking:** booking ahead is recommended, especially on weekends, and walk-ins are welcome when there's space.
- **Parking:** available at most locations, except Philadelphia (transit, rideshare, paid garages or street parking).
- **What to wear:** closed-toe shoes (no sandals), sneakers and flexible clothing.
- **Food:** varies by location. Most have seating for cake and snacks, and some are mission-only.
- **Lockers:** free small lockers. **Waiver:** required for everyone, signed by a parent or guardian for players under 18.
- **Military:** 10% off with ID, walk-in only.

Still TODO (not on the site anywhere):
1. Price per person. Needed for "how much is Time Mission" and priceRange in the schema.
2. Food and drink policy for each city, if you want city-specific answers instead of "varies by location."
3. Old V1 URL export from Search Console, for the redirect map.
4. Current official promo codes, if you want /offers.

## 5. Not changing
- Hero headline, hero subtext, design, layout and booking flow.
- EU site and `/es` pages, beyond keeping their titles and meta in sync.

## Appendix: current title, meta length, H1 and H2s (English pages)
| URL | Title (chars) | Meta (chars) | H1 | H2s |
|---|---|---|---|---|
| / | Time Mission – 25+ Interactive Mission Rooms (44) | 137 | Time Mission — 25+ Interactive Mission Rooms. STEP INTO THE | About Time Mission / BRING THE WHOLE CREW / Leaderboard / FREQUENTLY ASKED / READY TO PLAY? … |
| /about | About \| Time Mission (20) | 146 | THE GAME IS REAL | WHAT'S THE MISSION? / Time Mission Lincoln / Time Mission West Nyack / Time Mission Manassas / Time Mission Philadelphia … |
| /accessibility | Accessibility Statement \| Time Mission (38) | 144 | ACCESSIBILITY STATEMENT | Our Standard / What We Do / Known Limitations / Assistance / Formal Complaints … |
| /blog | Blog \| Time Mission (19) | 106 | TIME MISSION BLOG | Recent posts / Join our newsletter / Book Your Adventure |
| /blog/boston-announcement | Time Mission Announces Boston Location \| Time Mission (53) | 112 | Time Mission Announces New Immersive Adventure Steps from Boston's Fan | About Time Mission / About LOL Entertainment / Join our newsletter / Book Your Adventure |
| /blog/nashville-announcement | Time Mission Nashville Opening in 2026 \| Time Mission (53) | 135 | START THE COUNTDOWN: TIME MISSION TO OPEN IN MUSIC CITY THIS YEAR | How does Time Mission work? / Preparing for Opening by End o / Join our newsletter / Book Your Adventure |
| /blog/time-mission-global-expansion-2027 | Time Mission Announces Global Expansion \| Time Mission (54) | 136 | Time Mission announces major global expansion with 15 to 20 new locati | Join our newsletter / Book Your Adventure |
| /boston | Time Mission Boston, MA \| Coming Soon (37) | 114 | Boston — 25+ Interactive Mission Rooms Coming Soon. STEP INTO THE | WHAT'S THE MISSION? / Unlimited Ways to Play / BRING THE WHOLE CREW / FREQUENTLY ASKED / STAY CLOSE TO LAUNCH … |
| /chicago | Time Mission Chicago: Mount Prospect & Orland Park Locations (60) | 162 | Time Mission Chicago | Time Mission locations near Ch / The same mission at both locat / Plan your Chicago-area mission / Frequently Asked / Pick your Chicago-area locatio … |
| /code-of-conduct | Code of Conduct \| Time Mission (30) | 92 | CODE OF CONDUCT | Smoking Policy / Language and Behavior / Outside Food and Beverage / Dress Code / Weapons Policy … |
| /contact | Contact Us \| Time Mission (25) | 107 | CONTACT US | Send Us a Message / Contact by Location / DON'T MISS A THING / Join our newsletter / Book Your Adventure |
| /cookies | Cookie Policy \| Time Mission (28) | 118 | COOKIE POLICY | What Are Cookies? / Categories We Use / Third-Party Cookies / Your Choices / Do Not Track … |
| /creators | Time Mission Creator Program (28) | 135 | Time Mission Collab With Us | Join our newsletter / Book Your Adventure |
| /dallas | Time Mission Dallas, TX at Mockingbird Station – 25+ Mission Rooms (66) | 95 | Time Mission Dallas at Mockingbird Station — 25+ Interactive Mission R | WHAT'S THE MISSION? / Unlimited Ways to Play / BRING THE WHOLE CREW / FREQUENTLY ASKED / BOOK YOUR MISSION … |
| /dallas/birthday-parties | Birthday Party Places in Dallas, TX \| Time Mission (50) | 167 | Birthday Parties in Dallas | A birthday party place in Dall / A session built for your crew / Three steps. That is it. / Where to find Time Mission Dal / More party and event ideas … |
| /dallas/creators | Creator Program \| Time Mission Dallas (37) | 158 | Time Mission Collab With Us | Join our newsletter / Book Your Adventure |
| /dallas/educators | Dallas Educator Offers: Be the First to Know \| Time Mission (59) | 101 | Be the First to Know | Join our newsletter / Book Your Adventure |
| /dallas/kids-and-family | Indoor Activities for Kids in Dallas, TX \| Time Mission (55) | 145 | Indoor Activities for Kids in Dallas | Built for kids and adults to p / Ages and family rules / Plan a family visit to Time Mi / Planning a kids event? / Frequently Asked … |
| /dallas/things-to-do | Things to Do in Dallas, TX: 25+ Mission Rooms \| Time Mission (60) | 154 | Things to Do in Dallas | An indoor thing to do in Dalla / Ways to spend an afternoon or  / Visit Time Mission Dallas / More from Time Mission Dallas / Frequently Asked … |
| /donation | Donate \| Time Mission (21) | 105 | DONATION REQUESTS | Donation request form / Have a community request? / How requests work / Join our newsletter / Book Your Adventure |
| /edison | Time Mission Edison, NJ at Supercharged – 25+ Mission Rooms (59) | 126 | Time Mission Edison at Supercharged Entertainment — 25+ Interactive Mi | WHAT'S THE MISSION? / Unlimited Ways to Play / BRING THE WHOLE CREW / FREQUENTLY ASKED / BOOK YOUR MISSION … |
| /edison/birthday-parties | Birthday Party Places in Edison, NJ \| Time Mission (50) | 167 | Birthday Parties in Edison | A birthday party place in Edis / A session built for your crew / Three steps. That is it. / Where to find Time Mission Edi / More party and event ideas … |
| /edison/kids-and-family | Indoor Activities for Kids in Edison, NJ \| Time Mission (55) | 145 | Indoor Activities for Kids in Edison | Built for kids and adults to p / Ages and family rules / Plan a family visit to Time Mi / Planning a kids event? / Frequently Asked … |
| /edison/things-to-do | Things to Do in Edison, NJ: 25+ Mission Rooms \| Time Mission (60) | 154 | Things to Do in Edison | An indoor thing to do in Ediso / Ways to spend an afternoon or  / Visit Time Mission Edison / More from Time Mission Edison / Frequently Asked … |
| /faq | FAQ \| Time Mission (18) | 120 | FREQUENTLY ASKED QUESTIONS | What should I know before visi / STILL HAVE QUESTIONS? / DON'T MISS A THING / Join our newsletter / Book Your Adventure |
| /gift-cards | Gift Cards \| Time Mission (25) | 94 | GIVE THE GIFT OF ADVENTURE | FREQUENTLY ASKED / GIVE THE GIFT OF TIME MISSION / DON'T MISS A THING / Join our newsletter / Book Your Adventure |
| /groups | Groups & Events \| Time Mission (30) | 133 | YOUR CREW, GAME ON | Pick Your Party / What group events can Time Mis / Built For Groups / The Reviews Speak For Themselv / FREQUENTLY ASKED … |
| /groups/bachelor-ette | Bachelor & Bachelorette Parties \| Time Mission (46) | 140 | BACHELOR & BACHELORETTE | A last-night-out that beats an / A Session Built For Your Crew / Three steps. That's it. / Frequently Asked / Ready to level up the night? … |
| /groups/birthdays | Birthday Parties \| Time Mission (31) | 154 | BIRTHDAY PARTIES | A birthday that beats anything / A Session Built For Your Crew / Three steps. That's it. / Frequently Asked / Ready to celebrate? … |
| /groups/corporate | Corporate Events & Team Outings \| Time Mission (46) | 160 | CORPORATE EVENTS | A team outing that beats anyth / A Session Built For Your Team / Three steps. That's it. / Frequently Asked / Ready to level up the next off … |
| /groups/field-trips | Field Trips & School Groups \| Time Mission (42) | 154 | FIELD TRIPS | A field trip that beats anythi / Sessions For Your Class / Three steps. That's it. / Frequently Asked / Ready to book the next field t … |
| /groups/holidays | Holiday Parties at Time Mission (31) | 151 | HOLIDAY PARTIES | A holiday party that beats any / A Session For Your Season / Three steps. That's it. / Frequently Asked / Ready to upgrade the holiday p … |
| /groups/private-events | Private Events & Venue Buyouts \| Time Mission (45) | 147 | PRIVATE EVENTS | A private event that beats any / A Venue Built Around Your Even / Three steps. That's it. / Frequently Asked / Ready to take over the venue? … |
| /houston | Time Mission Houston, TX at Marq'E – 25+ Mission Rooms (54) | 128 | Time Mission Houston at Marq'E — 25+ Interactive Mission Rooms STEP IN | WHAT'S THE MISSION? / Unlimited Ways to Play / BRING THE WHOLE CREW / FREQUENTLY ASKED / BOOK YOUR MISSION … |
| /houston/birthday-parties | Birthday Party Places in Houston, TX \| Time Mission (51) | 169 | Birthday Parties in Houston | A birthday party place in Hous / A session built for your crew / Three steps. That is it. / Where to find Time Mission Hou / More party and event ideas … |
| /houston/creators | Creator Program \| Time Mission Houston (38) | 159 | Time Mission Collab With Us | Join our newsletter / Book Your Adventure |
| /houston/educators | Educators Free Through December 31 \| Time Mission Houston (57) | 134 | Educators Free Now Through Dec 31 | Join our newsletter / Book Your Adventure |
| /houston/holiday-party | Holiday Parties \| Time Mission Houston (38) | 140 | Take Your Holiday Party to the Next Level | Let’s build your holiday party / Start the conversation / Join our newsletter / Book Your Adventure |
| /houston/kids-and-family | Indoor Activities for Kids in Houston, TX \| Time Mission (56) | 146 | Indoor Activities for Kids in Houston | Built for kids and adults to p / Ages and family rules / Plan a family visit to Time Mi / Planning a kids event? / Frequently Asked … |
| /houston/spinandscore/rules | Spin & Score Official Rules \| Time Mission Houston (50) | 141 | SPIN & SCORE OFFICIAL RULES | 1. Sponsor / 2. Eligibility / 3. Promotion Period / 4. How to Enter / 5. Prizes … |
| /houston/things-to-do | Things to Do in Houston, TX: 25+ Mission Rooms \| Time Mission (61) | 156 | Things to Do in Houston | An indoor thing to do in Houst / Ways to spend an afternoon or  / Visit Time Mission Houston / More from Time Mission Houston / Frequently Asked … |
| /leaderboard | Leaderboard \| Time Mission (26) | 103 | Leaderboard | Join our newsletter / Book Your Adventure |
| /licensing | Licensing \| Time Mission (24) | 158 | LICENSING | What You Get / Who We Work With / Corporate Contact / Start a Conversation / Join our newsletter … |
| /lincoln | Time Mission Lincoln, RI at R1 Indoor Karting – 25+ Mission Rooms (65) | 95 | Time Mission Lincoln at R1 Indoor Karting — 25+ Interactive Mission Ro | WHAT'S THE MISSION? / Unlimited Ways to Play / BRING THE WHOLE CREW / FREQUENTLY ASKED / READY TO PLAY? … |
| /lincoln/birthday-parties | Birthday Party Places in Lincoln, RI \| Time Mission (51) | 169 | Birthday Parties in Lincoln | A birthday party place in Linc / A session built for your crew / Three steps. That is it. / Where to find Time Mission Lin / More party and event ideas … |
| /lincoln/creators | Creator Program \| Time Mission Lincoln (38) | 159 | Time Mission Collab With Us | Join our newsletter / Book Your Adventure |
| /lincoln/kids-and-family | Indoor Activities for Kids in Lincoln, RI \| Time Mission (56) | 146 | Indoor Activities for Kids in Lincoln | Built for kids and adults to p / Ages and family rules / Plan a family visit to Time Mi / Planning a kids event? / Frequently Asked … |
| /lincoln/things-to-do | Things to Do in Lincoln, RI: 25+ Mission Rooms \| Time Mission (61) | 156 | Things to Do in Lincoln | An indoor thing to do in Linco / Ways to spend an afternoon or  / Visit Time Mission Lincoln / More from Time Mission Lincoln / Frequently Asked … |
| /locations | Locations \| Time Mission (24) | 124 | OUR LOCATIONS | Where is Time Mission located? / DON'T MISS A THING / Join our newsletter / Book Your Adventure |
| /manassas | Time Mission Manassas, VA – 25+ Interactive Mission Rooms (57) | 96 | Time Mission Manassas — 25+ Interactive Mission Rooms. STEP INTO THE | WHAT'S THE MISSION? / Unlimited Ways to Play / BRING THE WHOLE CREW / FREQUENTLY ASKED / READY TO PLAY? … |
| /manassas/birthday-parties | Birthday Party Places in Manassas, VA \| Time Mission (52) | 171 | Birthday Parties in Manassas | A birthday party place in Mana / A session built for your crew / Three steps. That is it. / Where to find Time Mission Man / More party and event ideas … |
| /manassas/creators | Creator Program \| Time Mission Manassas (39) | 160 | Time Mission Collab With Us | Join our newsletter / Book Your Adventure |
| /manassas/educators | Educators Free Through December 31 \| Time Mission Manassas (58) | 136 | Educators Free Now Through Dec 31 | Join our newsletter / Book Your Adventure |
| /manassas/holiday-party | Holiday Parties \| Time Mission Manassas (39) | 141 | Take Your Holiday Party to the Next Level | Let’s build your holiday party / Start the conversation / Join our newsletter / Book Your Adventure |
| /manassas/kids-and-family | Indoor Activities for Kids in Manassas, VA \| Time Mission (57) | 147 | Indoor Activities for Kids in Manassas | Built for kids and adults to p / Ages and family rules / Plan a family visit to Time Mi / Planning a kids event? / Frequently Asked … |
| /manassas/things-to-do | Things to Do in Manassas, VA: 25+ Mission Rooms \| Time Mission (62) | 158 | Things to Do in Manassas | An indoor thing to do in Manas / Ways to spend an afternoon or  / Visit Time Mission Manassas / More from Time Mission Manassa / Frequently Asked … |
| /missions | Missions \| Time Mission (23) | 122 | The Missions 30 | GLITCH MATRIX / BIG BANG / MAGMA MAYHEM / PERSIAN PALACE / SERVER HEIST … |
| /mount-prospect | Time Mission Mount Prospect, IL at Randhurst – 25+ Mission Rooms (64) | 92 | Time Mission Mount Prospect at Randhurst Village — 25+ Interactive Mis | WHAT'S THE MISSION? / Unlimited Ways to Play / BRING THE WHOLE CREW / FREQUENTLY ASKED / READY TO PLAY? … |
| /mount-prospect/birthday-parties | Birthday Party Places in Mount Prospect, IL \| Time Mission (58) | 183 | Birthday Parties in Mount Prospect | A birthday party place in Moun / A session built for your crew / Three steps. That is it. / Where to find Time Mission Mou / More party and event ideas … |
| /mount-prospect/creators | Creator Program \| Time Mission Mount Prospect (45) | 166 | Time Mission Collab With Us | Join our newsletter / Book Your Adventure |
| /mount-prospect/educators | Educators Free Through December 31 \| Time Mission Mount Prospect (64) | 148 | Educators Free Now Through Dec 31 | Join our newsletter / Book Your Adventure |
| /mount-prospect/holiday-party | Holiday Parties \| Time Mission Mount Prospect (45) | 147 | Take Your Holiday Party to the Next Level | Let’s build your holiday party / Start the conversation / Join our newsletter / Book Your Adventure |
| /mount-prospect/kids-and-family | Indoor Activities for Kids in Mount Prospect, IL \| Time Mission (63) | 153 | Indoor Activities for Kids in Mount Prospect | Built for kids and adults to p / Ages and family rules / Plan a family visit to Time Mi / Planning a kids event? / Frequently Asked … |
| /mount-prospect/things-to-do | Things to Do in Mount Prospect, IL: 25+ Mission Rooms \| Time Mission (68) | 170 | Things to Do in Mount Prospect | An indoor thing to do in Mount / Ways to spend an afternoon or  / Visit Time Mission Mount Prosp / More from Time Mission Mount P / Frequently Asked … |
| /nashville | Time Mission Nashville, TN \| Coming Soon (40) | 120 | Nashville — 25+ Interactive Mission Rooms Coming Soon. STEP INTO THE | WHAT'S THE MISSION? / Unlimited Ways to Play / BRING THE WHOLE CREW / FREQUENTLY ASKED / STAY CLOSE TO LAUNCH … |
| /nashville/creators | Creator Program \| Time Mission Nashville (40) | 161 | Time Mission Collab With Us | Join our newsletter / Book Your Adventure |
| /nashville/educators | Nashville Teacher Pass: Free Play January 5–29, 2027 \| Time Mission (67) | 146 | Big Things. This December! | Calling All Teachers: Play for / Here's how to lock in your fre / Don't Miss Out—Register by Oct / Join our newsletter / Book Your Adventure |
| /nashville/signup | Nashville Free Ticket Sign-Up \| Time Mission (44) | 143 | Time Mission Nashville Ticket Sign-Up | Join our newsletter / Book Your Adventure |
| /orland-park | Time Mission Orland Park, IL at Orland Square – 25+ Mission Rooms (65) | 136 | Time Mission Orland Park at Orland Square — 25+ Interactive Mission Ro | WHAT'S THE MISSION? / Unlimited Ways to Play / BRING THE WHOLE CREW / FREQUENTLY ASKED / BOOK YOUR MISSION … |
| /orland-park/birthday-parties | Birthday Party Places in Orland Park, IL \| Time Mission (55) | 177 | Birthday Parties in Orland Park | A birthday party place in Orla / A session built for your crew / Three steps. That is it. / Where to find Time Mission Orl / More party and event ideas … |
| /orland-park/creators | Creator Program \| Time Mission Orland Park (42) | 163 | Time Mission Collab With Us | Join our newsletter / Book Your Adventure |
| /orland-park/educators | Educators Free Through December 31 \| Time Mission Orland Park (61) | 142 | Educators Free Now Through Dec 31 | Join our newsletter / Book Your Adventure |
| /orland-park/holiday-party | Holiday Parties \| Time Mission Orland Park (42) | 144 | Take Your Holiday Party to the Next Level | Let’s build your holiday party / Start the conversation / Join our newsletter / Book Your Adventure |
| /orland-park/kids-and-family | Indoor Activities for Kids in Orland Park, IL \| Time Mission (60) | 150 | Indoor Activities for Kids in Orland Park | Built for kids and adults to p / Ages and family rules / Plan a family visit to Time Mi / Planning a kids event? / Frequently Asked … |
| /orland-park/things-to-do | Things to Do in Orland Park, IL: 25+ Mission Rooms \| Time Mission (65) | 164 | Things to Do in Orland Park | An indoor thing to do in Orlan / Ways to spend an afternoon or  / Visit Time Mission Orland Park / More from Time Mission Orland  / Frequently Asked … |
| /philadelphia | Time Mission Philadelphia, PA in Center City – 25+ Mission Rooms (64) | 138 | Time Mission Philadelphia in Center City — 25+ Interactive Mission Roo | WHAT'S THE MISSION? / Unlimited Ways to Play / AN ESCAPE ROOM ALTERNATIVE IN  / BRING THE WHOLE CREW / FREQUENTLY ASKED … |
| /philadelphia/birthday-parties | Birthday Party Places in Philadelphia, PA \| Time Mission (56) | 179 | Birthday Parties in Philadelphia | A birthday party place in Phil / A session built for your crew / Three steps. That is it. / Where to find Time Mission Phi / More party and event ideas … |
| /philadelphia/creators | Creator Program \| Time Mission Philadelphia (43) | 164 | Time Mission Collab With Us | Join our newsletter / Book Your Adventure |
| /philadelphia/educators | Educators Free Through December 31 \| Time Mission Philadelphia (62) | 144 | Educators Free Now Through Dec 31 | Join our newsletter / Book Your Adventure |
| /philadelphia/holiday-party | Holiday Parties \| Time Mission Philadelphia (43) | 145 | Take Your Holiday Party to the Next Level | Let’s build your holiday party / Start the conversation / Join our newsletter / Book Your Adventure |
| /philadelphia/kids-and-family | Indoor Activities for Kids in Philadelphia, PA \| Time Mission (61) | 151 | Indoor Activities for Kids in Philadelphia | Built for kids and adults to p / Ages and family rules / Plan a family visit to Time Mi / Planning a kids event? / Frequently Asked … |
| /philadelphia/things-to-do | Things to Do in Philadelphia, PA: 25+ Mission Rooms \| Time Mission (66) | 166 | Things to Do in Philadelphia | An indoor thing to do in Phila / Ways to spend an afternoon or  / Visit Time Mission Philadelphi / More from Time Mission Philade / Frequently Asked … |
| /press | Press \| Time Mission (20) | 107 | Press Room | In the News / New escape room, video game ex / Interactive adventure Time Mis / Portal-hopping adventure Time  / Press Releases … |
| /press/brand-guidelines | Brand Guidelines \| Time Mission (31) | 58 | BRAND GUIDE | Write and show the brand clear / Join our newsletter / Book Your Adventure |
| /press/images | Press Images \| Time Mission (27) | 57 | PRESS IMAGES | Join our newsletter / Book Your Adventure |
| /press/in-the-news | Time Mission in the News \| Media Coverage (41) | 157 | IN THE NEWS | New escape room, video game ex / Interactive adventure Time Mis / Portal-hopping adventure Time  / Time Mission is LOL Entertainm / A New Kind of Game Night: Time … |
| /press/releases | Time Mission Press Releases \| Company News (42) | 157 | PRESS RELEASES | START THE COUNTDOWN: TIME MISS / Time Mission Announces New Imm / Time Mission announces major g / Join our newsletter / Book Your Adventure |
| /privacy | Privacy Policy \| Time Mission (29) | 82 | PRIVACY POLICY | Operator-Specific Privacy Poli / Data We Collect / Text Messages (SMS) / Data from Time Mission Locatio / Use of Data … |
| /scottsdale | Time Mission Scottsdale, AZ \| Coming Soon (41) | 120 | Scottsdale — 25+ Interactive Mission Rooms Coming Soon. STEP INTO THE | WHAT'S THE MISSION? / Unlimited Ways to Play / BRING THE WHOLE CREW / FREQUENTLY ASKED / STAY CLOSE TO LAUNCH … |
| /terms | Terms and Conditions \| Time Mission (35) | 84 | TERMS AND CONDITIONS | Site-Specific Terms and Condit / Use of the Website / Third-Party Operators / Liability / Data Collection and Advertisin … |
| /time-mission-vs-escape-rooms | Escape Room Near Me? Time Mission vs. Escape Rooms Compared (59) | 159 | Time Mission vs. Escape Rooms | How Time Mission is different  / What escape room fans like abo / How a Time Mission visit works / Find Time Mission near you / Frequently Asked … |
| /waiver | Waiver \| Time Mission (21) | 54 | WAIVER | Join our newsletter / Book Your Adventure |
| /west-nyack | Time Mission West Nyack, NY at Palisades Center – 25+ Mission Rooms (67) | 112 | Time Mission West Nyack at Palisades Center — 25+ Interactive Mission  | WHAT'S THE MISSION? / Unlimited Ways to Play / BRING THE WHOLE CREW / FREQUENTLY ASKED / READY TO PLAY? … |
| /west-nyack/birthday-parties | Birthday Party Places in West Nyack, NY \| Time Mission (54) | 175 | Birthday Parties in West Nyack | A birthday party place in West / A session built for your crew / Three steps. That is it. / Where to find Time Mission Wes / More party and event ideas … |
| /west-nyack/creators | Creator Program \| Time Mission West Nyack (41) | 162 | Time Mission Collab With Us | Join our newsletter / Book Your Adventure |
| /west-nyack/kids-and-family | Indoor Activities for Kids in West Nyack, NY \| Time Mission (59) | 149 | Indoor Activities for Kids in West Nyack | Built for kids and adults to p / Ages and family rules / Plan a family visit to Time Mi / Planning a kids event? / Frequently Asked … |
| /west-nyack/things-to-do | Things to Do in West Nyack, NY: 25+ Mission Rooms \| Time Mission (64) | 162 | Things to Do in West Nyack | An indoor thing to do in West  / Ways to spend an afternoon or  / Visit Time Mission West Nyack / More from Time Mission West Ny / Frequently Asked … |