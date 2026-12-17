# Alberta Direct - Hero Persona CUJ & "As-Is Today" Reference Exemplar

Use this reference exemplar to calibrate the depth, specificity, and structure of `docs/CUJ_BLUEPRINT.md`. Each persona contrasts how Albertans navigate the bureaucracy today ("As-Is") against the top Agentic Critical User Journey ("To-Be") mapped directly onto the `polyglot_adk_mcp` ADK 2.x + FastAPI + GoA Citizen Portal + SEP-1865 MCP App architecture.

---

## 1. Life Milestones: Marcus & Jen (Red Deer - First-Time Parents)

**Definition of Done:** "Certificate, health coverage, and child benefit are in motion without retyping our details."

### How It Works Today in Alberta & Canada (As-Is)
- **Hospital Discharge (Alberta Health Care Insurance Plan Temporary Number):** Birth staff at Red Deer Regional Hospital register the newborn in Netcare / Person Directory to generate an Alberta Personal Health Number (PHN) when both parents are eligible residents; however, formally adding the child or updating family/marital records still relies on paper/PDF Alberta Health Care Insurance Plan Notice of Change - ADDITION forms taken to a registry agent or mailed whenever anything falls outside the happy path.
- **Online Birth Registry (`obrs.alberta.ca`):** Exhausted parents must log onto a desktop browser (mobile layouts often break), face a strict 60-minute session timeout where clicking the browser Back button wipes all typed entries, and navigate rigid character-count and punctuation rules (68-character max, strict Roman alphabet validation).
- **Bundled Social Insurance Number & Canada Child Benefit Handoff (Automated Benefits Application):** Inside `obrs.alberta.ca`, the birth mother / person who gave birth can check boxes to request a federal Social Insurance Number (SIN) and consent to Service Alberta forwarding the birth registration to the Canada Revenue Agency (CRA) for the Canada Child Benefit (CCB), but only if her SIN is entered accurately and her marital status with the Canada Revenue Agency is already up to date.
- **The Marital Status & Certificate Trap:** `obrs.alberta.ca` does not transmit marital status to the Canada Revenue Agency; if Marcus and Jen became common-law or married recently without filing Canada Revenue Agency Form RC65 (or updating CRA My Account), Canada Child Benefit payments stall or miscalculate. Ordering the physical birth certificate requires jumping out to a separate registry agent payment flow ($40 fee + 4-week mail wait) or Alberta.ca Account order.
- **Value Stream Baseline (As-Is -> To-Be):** Active touch time drops from ~95 minutes across 4 separate portals/forms to ~4 minutes in 1 guided session; calendar wait drops from ~28 days (mail & certificate/benefit lag) to same-day digital filing (or ~21 days postal wait if parents choose the printable federal paper form); duplicate fields re-keyed drop from ~42 to 0; statutory consent guardrails preserved: 2; first-time-right rework traps prevented: 60-minute `obrs.alberta.ca` session wipe and missing Canada Revenue Agency Form RC65 marital-status sync.
- **Honest Boundaries:** Forwarding registration details to Service Canada and the Canada Revenue Agency crosses into federal departments, so citizens must be offered a pre-populated printable paper form option (`shares_data_externally: true`) if they prefer mailing forms themselves.

### Top Agentic CUJ (To-Be)
- **Trigger & Zero-Typing Intake:** Hospital birth webhook (or a smartphone photo of the hospital crib card + parents' driver's licences) pre-populates `session.state["citizen_profile"]` with baby details, hospital location, and masked parent identifiers.
- **Policy Grounding Domains:** `alberta.ca` and `canada.ca` (verifying `obrs.alberta.ca` naming rules, Alberta's optional free integrated youth ID/health card eligibility, and Canada Revenue Agency Form RC65 marital-status prerequisites).
- **Key Graph Pattern:** Wave Chaining (`birth_reg_id` emitted in Wave 1 hydrates Wave 2 federal and registry actions).
- **Plan Synthesis & Approval Gate:** Renders a 2-wave DAG showing masked personal details and flags whether Canada Revenue Agency marital status needs syncing before Canada Child Benefit submission. Marcus & Jen approve once via native HITL confirmation.
- **Topological Wave Execution:**
  - **Wave 1 (`hitl_consent`, Actor: `Alberta Direct Agent`):** `POST /provincial/vital-stats/birth-registration` -> emits `birth_reg_id`, and `POST /provincial/ahcip/add-dependant` confirms Alberta Health Care Insurance Plan enrolment.
  - **Wave 2 (`hitl_consent`, Actor: `Alberta Direct Agent`, Depends on: `birth_registration`):** Chains `birth_reg_id` into `POST /federal/service-canada/sin` + `POST /federal/cra/ccb-aba` (`shares_data_externally: true`, includes printable paper form fallback) and submits the $40 registry birth certificate order.
- **Done Receipt & Hero UI Payoff:** Emits a unified digital receipt + QR Express Pass with tracking IDs across Vital Statistics, Alberta Health Care Insurance Plan, Service Canada, and the Canada Revenue Agency. **Hero UI Payoff:** Live "0 fields retyped" counter + 4-agency unified receipt.

---

## 2. Crisis & Loss: Dev, 41 (Edmonton - Injured Ironworker)

**Definition of Done:** "Money is coming in and I've told what happened once."

### How It Works Today in Alberta & Canada (As-Is)
- **The "Tell It Three Times" Mandate:** For a Workers' Compensation Board of Alberta (WCB-Alberta) claim to begin adjudication, three separate parties must independently submit matching incident narratives under different statutory deadlines:
  - **Employer:** Must report to the Workers' Compensation Board of Alberta within 72 hours if Dev misses work past the day of injury or needs treatment beyond first aid (employer owes wages for the day of the accident plus medical transport).
  - **Physician / Occupational Injury Service Clinic:** Dev must tell the doctor it happened at work so the clinic files a medical injury report within 48 hours (ideally via an Occupational Injury Service clinic).
  - **Injured Worker (Dev):** While in pain or medicated, Dev must download the myWCB app or fill out the Worker Report of Injury PDF, re-explaining the exact mechanism of injury, witnesses, job site, and pre-injury paystub/shift details.
- **Income & Appointment Limbo:** Until all three reports converge and an adjudicator classifies the file as a Lost-Time Claim, wage-loss replacement is paused. If a claim is delayed or disputed, workers must separately navigate Service Canada (`canada.ca`) for Employment Insurance Sickness Benefits (requiring an employer Record of Employment) and coordinate physiotherapy / Millard Health return-to-work appointments manually by phone.
- **Value Stream Baseline (As-Is -> To-Be):** Active touch time drops from ~75 minutes across 3 separate injury narratives/calls to ~5 minutes (1 voice clip + photo + 1-tap approval); calendar wait to synchronize all 3 statutory filings drops from ~10 days of adjudication limbo to same-day digital dispatch + 1 scheduled clinic visit (~2 days); duplicate fields re-keyed drop from ~36 to 0; statutory guardrails preserved: 2 (citizen consent + in-person Occupational Injury Service assessment); first-time-right rework trap prevented: mismatched 3-party injury timelines delaying wage replacement.
- **Honest Boundaries:** The follow-up clinical assessment requires an in-person clinic visit (`requires_human_interaction: true`, offering `Make an Appointment`), and any fallback Employment Insurance bridge crosses into federal Service Canada (`shares_data_externally: true`, offering a printable paper form).

### Top Agentic CUJ (To-Be)
- **Trigger & Zero-Typing Intake ("Tell It Once"):** Dev speaks a 45-second voice note describing the fall/injury on the Edmonton site and snaps a photo of his emergency room discharge sheet and latest paystub. Intake extraction hydrates a canonical `WorkplaceIncident` inside `citizen_profile`.
- **Policy Grounding Domains:** `wcb.ab.ca` and `canada.ca` (verifying 72-hour employer / 48-hour physician reporting windows, Edmonton Occupational Injury Service clinic routing, wage-replacement rules, and Employment Insurance Sickness bridge rules).
- **Key Graph Pattern:** 1-to-Many Fan-Out (1 voice narrative hydrates 3 statutory outbound payloads).
- **Plan Synthesis & Approval Gate:** Presents a visual plan showing one incident narrative hydrating the Workers' Compensation Board of Alberta Worker Report, Employer 72-hour Notice draft, and Occupational Injury Service physiotherapy booking plus direct-deposit verification. Dev reviews masked banking/personal details and approves once.
- **Topological Wave Execution:**
  - **Wave 1 (`hitl_consent`, Actor: `Alberta Direct Agent`):** `POST /agencies/wcb/worker-report` -> emits `wcb_claim_number`, and `POST /agencies/wcb/employer-ping` dispatches structured 72-hour employer notification.
  - **Wave 2 (`hitl_consent` + `manual_in_person`, Depends on: `wcb_worker_report`):** Passes `wcb_claim_number` to `POST /health/ois-clinic/book-appointment` (`requires_human_interaction: true`, links 48-hour clinic report automatically) and `POST /agencies/wcb/payout-setup` for direct deposit.
- **Done Receipt & Hero UI Payoff:** Claim number, estimated first bi-weekly wage-replacement date, confirmed Edmonton Occupational Injury Service clinic appointment, and a QR card for direct billing at reception. **Hero UI Payoff:** All 3 statutory clocks (48h / 72h / worker report) turn green from 1 voice clip.

---

## 3. The Safety Net: Jordan, 18 (Edmonton - Aging Out of Foster Care)

**Definition of Done:** "I need housing, income support, and ID, done when someone, or something, has stitched it together for me."

### How It Works Today in Alberta & Canada (As-Is)
- **The Catch-22 Loop:** Getting an Alberta Identification Card at a registry agent requires proof of identity and proof of Alberta residency (lease or utility bill). Signing a lease or opening a bank account for direct deposit requires valid government photo ID. Applying for standard Income Support requires both ID and banking/address details.
- **Siloed Youth Transition Programs:** Youth with an open Children's Services file on their 18th birthday qualify for Alberta's Transition to Adulthood Program (financial support up to age 22, transitional supports to 23), Advancing Futures bursaries, and assistance via Alberta Navigation and Support Centres or the Vulnerable / Homeless Identification Program (fee-waived IDs and secure storage), but applying requires emailing `cfs.taprogramquestions@gov.ab.ca` or visiting a Navigation Centre in person to coordinate a caseworker attestation.
- **Value Stream Baseline (As-Is -> To-Be):** Active touch time drops from ~120 minutes across 4 disconnected offices/emails to ~15 minutes (mobile intake + 1 scheduled registry counter visit); calendar wait drops from ~21 days of ID-vs-address Catch-22 bounce-backs to ~2 days (immediate digital fee-waiver voucher + scheduled registry visit unlocking same-day emergency allowance); duplicate fields re-keyed drop from ~30 to 0; statutory guardrails preserved: 2 (consent + mandatory in-person Alberta Registries photo ID issuance); first-time-right rework trap prevented: arriving at a registry counter without a fee-waiver voucher or care-of address letter.
- **Honest Boundaries:** Issuing a physical Alberta photo ID requires an in-person registry visit (`manual_in_person`, `requires_human_interaction: true`), so the workflow must pause cleanly after issuing the fee-waiver voucher and resume once the temporary ID is verified.

### Top Agentic CUJ (To-Be)
- **Trigger & Zero-Typing Intake:** Mobile voice chat + photo of expired ID or foster discharge letter. No mailing address or credit card is required.
- **Policy Grounding Domains:** `alberta.ca` and `edmonton.ca` (identifying the deadlock-breaking sequence: Children's Services guardian history + Edmonton Navigation and Support Centre care-of mailing address + fee-waiver voucher).
- **Key Graph Pattern:** Deadlock Breaking + Stateful Pause/Resume (automates Wave 1 vouchers, pauses at in-person registry visit, unlocks Wave 2 emergency funds).
- **Plan Synthesis & Approval Gate:** Dependency-aware DAG showing how the Catch-22 breaks:
  - **Wave 1 (`hitl_consent`, Actor: `Alberta Direct Agent`):** `POST /provincial/cfs/tap-enrollment` (Transition to Adulthood Program) + `POST /provincial/vhid/fee-waiver` (ID fee-waiver voucher) + `POST /municipal/edmonton/housing-intake` (transitional housing + care-of address letter, `shares_data_externally: true` printable letter option).
  - **Wave 2 (`manual_in_person`, Actor: `Jordan + Edmonton Registry Agent`, Depends on: `vhid_fee_waiver`):** Present portable QR Voucher at Edmonton Registry (`requires_human_interaction: true`, appointment booking) for immediate temporary ID.
  - **Wave 3 (`auto_api`, Actor: `Alberta Direct Agent`, Depends on: `registry_temp_id`):** Release emergency transitional allowance / Income Support once ID checkpoint completes.
- **Done Receipt & Hero UI Payoff:** Gracefully pauses graph state at the registry checkpoint while emitting a portable QR Express Pass (critical because Jordan has no mailbox). **Hero UI Payoff:** Portable QR Express Pass breaking the ID-housing-income Catch-22.

---

## 4. Business & The Farm: Dale, 67 (Near Vegreville - Canola Farm Succession)

**Definition of Done:** "I need to sort out land titles, the farm business, and agriculture programs, done when I know every step and who owns it."

### How It Works Today in Alberta & Canada (As-Is)
- **Fragmented Federal Tax vs. Provincial Land Rules:** Transferring a family farm during Dale's lifetime (inter vivos) without triggering a massive capital gains tax bill requires satisfying Canada Revenue Agency Income Tax Act Subsection 73(3) / 73(3.1) ("used principally in a farming business", generally >50% of ownership years with active family engagement). A principal residence farmhouse on the quarter-section does not roll over under Subsection 73(3) unless separately sheltered, and an income tax rollover does not automatically exempt Goods and Services Tax unless joint elections are filed.
- **Paper-Heavy Land Titles & Agriculture Programs:** Transferring legal parcels in Minburn County requires pulling titles/encumbrances via Alberta's Spatial Information System (SPIN2), drafting a Transfer of Land + Affidavit of Value + Dower Act consent (if married), creating a Document Registration Request, and submitting wet-ink/notarized packages to Alberta Land Titles, while separately contacting Agriculture Financial Services Corporation so crop insurance, AgriStability, and farm loans do not lapse mid-season when title ownership changes.
- **Value Stream Baseline (As-Is -> To-Be):** Active preparation touch time drops from ~240 minutes of gathering land descriptions, tax bills, and separate program packets to ~25 minutes of guided review and specialist scheduling; calendar wait drops from ~60 days of back-and-forth missing paperwork to ~14 days bounded honestly by accountant certification and wet-ink lawyer execution; duplicate fields re-keyed drop from ~55 to 0; statutory guardrails preserved: 3 (Agricultural Accountant tax certification, Alberta Lawyer Dower Act wet-ink signing, Daughter co-signature); first-time-right rework trap prevented: mid-season crop insurance lapse or unsheltered farmhouse principal residence rollover error.
- **Honest Boundaries:** Legal land transfer deeds and tax rollover elections must NEVER be auto-submitted without licensed professionals; they require `professional_review` (Agricultural Accountant, Alberta Lawyer/Notary) and `manual_in_person` wet-ink execution plus printable federal tax / provincial transfer packets (`shares_data_externally: true`).

### Top Agentic CUJ (To-Be)
- **Trigger & Zero-Typing Intake:** Dale uploads a photo of a County of Minburn property tax assessment notice or legal land description (e.g., `NW-14-52-14-W4`). Live Alberta Open Data (`open.alberta.ca`) resolves parcel boundaries and ownership context into `citizen_profile`.
- **Policy Grounding Domains:** `alberta.ca`, `canada.ca`, and `afsc.ca` (pulling Income Tax Act Subsection 73(3) rollover conditions, Goods and Services Tax joint election rules, Dower Act requirements, SPIN2 registration codes, and Agriculture Financial Services Corporation crop insurance assignment deadlines).
- **Key Graph Pattern:** Multi-Actor RACI Swimlane DAG (`assigned_actor` + `execution_mode` separating automated preparation from accountant, lawyer, Dale, and daughter actions).
- **Topological Wave Execution:**
  - **Wave 1 (`auto_api`, Actor: `Alberta Direct Agent`):** `GET /open-data/parcel` + `POST /provincial/spin2/draft-drr-packet` + `POST /agencies/afsc/succession-precheck` (pre-fills land title registration brief and Agriculture Financial Services Corporation transfer checklist).
  - **Wave 2 (`professional_review`, Actor: `Agricultural Accountant`, Depends on: `parcel_lookup`):** Certify Adjusted Cost Base / Fair Market Value election under Income Tax Act Subsection 73(3), farmhouse principal residence split, and Goods and Services Tax joint election (`shares_data_externally: true` printable CRA packet).
  - **Wave 3 (`manual_in_person`, Actor: `Dale, Spouse & Alberta Lawyer`, Depends on: `accountant_signoff`):** Execute Dower Act consent and wet-ink Transfer of Land (`requires_human_interaction: true` appointment booking).
  - **Wave 4 (`hitl_consent`, Actor: `Daughter`, Depends on: `land_title_filing`):** Co-sign Agriculture Financial Services Corporation crop insurance and AgriStability assumption.
- **Done Receipt & Hero UI Payoff:** Interactive Master Succession Roadmap + QR Share Link Dale can hand directly to his daughter, accountant, and lawyer. **Hero UI Payoff:** Color-coded Owner Swimlane DAG showing every step and who owns it.

---

## Live 60-Minute Event Cheat Sheet: 1 Engine, 4 Personas

| Dimension | 1. Marcus & Jen (Birth) | 2. Dev (Workplace Injury) | 3. Jordan (Foster Exit) | 4. Dale (Farm Succession) |
| :--- | :--- | :--- | :--- | :--- |
| **Hero Intake Modal** | Hospital webhook or crib-card photo | 45s Voice note + emergency room slip photo | Mobile chat + expired ID photo | County tax bill photo + Open Data parcel lookup |
| **Search Domains Hit** | `alberta.ca`, `canada.ca` | `wcb.ab.ca`, `canada.ca` | `alberta.ca`, `edmonton.ca` | `alberta.ca`, `canada.ca`, `afsc.ca` |
| **Key Graph Feature Tested** | Wave Chaining: Birth Reg ID -> SIN & Child Benefit | 1-to-Many Fan-Out: 1 voice story -> WCB + Employer + Clinic | Deadlock Breaking + Pause/Resume: Fee waiver -> Registry pause -> Funds | Multi-Actor RACI DAG: Agent, Dale, Daughter, Accountant, Lawyer |
| **As-Is -> To-Be Value Stream** | 95m / 28d -> 4m / 0d digital (0 fields retyped; 2 guardrails) | 75m / 10d -> 5m / 2d clinic (0 fields retyped; 2 guardrails) | 120m / 21d -> 15m / 2d registry (0 fields retyped; 2 guardrails) | 240m / 60d -> 25m / 14d legal (0 fields retyped; 3 guardrails) |
| **Mock FastAPI Endpoints** | `/vital-stats/birth`, `/ahcip/dependant`, `/cra/ccb-aba` | `/wcb/worker-report`, `/wcb/employer-ping`, `/ois/book` | `/cfs/tap-enroll`, `/vhid/waiver`, `/edmonton/housing-co` | `/open-data/parcel`, `/spin2/draft-drr`, `/afsc/transfer-brief` |
| **Paper Form / Human Seams** | Federal SIN & Child Benefit paper option | In-person clinic appointment + federal EI option | In-person registry ID visit + municipal housing letter | Accountant & lawyer review + printable CRA tax packet |
| **Hero UI Payoff** | Live "0 fields retyped" counter + 4-agency receipt | 3 statutory timers (48h/72h) turn green from 1 voice clip | Portable QR Express Pass (no mailbox needed) | Color-coded Owner Swimlane workflow roadmap |
