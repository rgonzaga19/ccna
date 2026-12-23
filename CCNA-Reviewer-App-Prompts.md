# CCNA Reviewer App: Build Prompts

Paste these into your AI builder (Claude Code, Claude artifacts, Lovable, Cursor, etc.) **in order**. Each prompt builds on the previous one. Wait for each to work before sending the next.

## Facts to know first (checked Dec 15, 2026)

- The exam is Cisco **200-301 CCNA**, 120 minutes. Cisco publishes no question count and no passing score.
- **v1.1 (6 domains) can be taken until Feb 2, 2027. v2.0 (5 domains) starts Feb 3, 2027.** The prompts below target **v2.0 as the default** and keep **v1.1 as a toggle**, because your exam date decides which one you need.
- v2.0 shifts from "describe" to **troubleshooting and interpreting output** (show commands, logs, packet captures). It also adds an AI domain, including evaluating output from agentic AI assistants.
- Always verify against Cisco's official topic list before finalizing content: https://learningcontent.cisco.com/documents/marketing/exam-topics/200-301_CCNA_v2.0_Exam_Topics_PDF.pdf

---

## PROMPT 0: Master context (send first, keep pinned)

```
You are my senior full-stack engineer and a Cisco-certified networking instructor. We are building "CCNA Reviewer", a complete study app for the Cisco 200-301 CCNA exam.

GOALS
- Help a learner pass the CCNA through active recall, realistic exam practice, and hands-on command-line/troubleshooting drills.
- Default to the CCNA v2.0 blueprint (first exam date Feb 3, 2027). Include a v1.1 blueprint toggle (last exam date Feb 2, 2027).

TECH DEFAULTS (change only if you justify it)
- React + TypeScript + Vite, Tailwind CSS, Zustand for state, IndexedDB (Dexie) for offline storage, Vitest for tests.
- Installable PWA that works fully offline. No backend required for v1; all content ships as versioned JSON.
- Mobile-first, dark mode, keyboard accessible, WCAG AA contrast.

CONTENT RULES
- Every question, flashcard and lesson must map to exactly one official exam topic ID (e.g. "3.3.c").
- Technical accuracy matters more than quantity. Use real Cisco IOS/IOS XE syntax and realistic `show` output. If unsure of a detail, flag it with "needs verification" instead of guessing.
- Write original content. Do not copy Cisco Press text, other vendors' questions, or exam dumps.
- Never claim the app predicts a real score. Cisco does not publish a passing score; use "readiness estimate" wording.

WORKING STYLE
- Plan first, then build in small verified steps. After each step, run the type-check and tests, and tell me what changed and what to try.
- Ask me before making any choice that is hard to undo.

Confirm you understand, then wait for Prompt 1.
```

---

## PROMPT 1: Blueprint data model and app scaffold

```
Scaffold the app and build the data layer.

1. Create the project (see tech defaults) with this structure: /src/features, /src/data, /src/lib, /src/components, /tests.

2. Create /src/data/blueprints/v2.0.json and v1.1.json with: version, effectiveFrom, lastExamDate (v1.1 only), domains[] (id, name, weight), topics[] (id like "3.3", title, optional subtopics like "3.3.c").

   v2.0 domains and weights (official):
   1.0 Network Infrastructure and Connectivity 25%
   2.0 Switching and Network Access 25%
   3.0 IP Routing 20%
   4.0 Network Services and Security 20%
   5.0 AI, and Network Operations and Management 10%

   v2.0 topics:
   1.1 Diagnose interface and cable (copper/fiber) issues: collisions, errors, duplex/speed mismatch, distance, signal levels, pinout, cable types
   1.2 Hypervisors, virtual machines, containers
   1.3 Troubleshoot IPv4 addressing, assignment, subnetting (public/private)
   1.4 Troubleshoot IPv6 addressing, assignment, prefix sizing (unicast, modified EUI-64)
   1.5 Wireless principles (1.5.a band/channel, b RF characteristics, c security protocols, d interference)
   1.6 Troubleshoot wired and wireless client connectivity on Windows, macOS, Linux
   1.7 Troubleshoot DHCPv4 client, server, relay on IOS
   2.1 Configure infrastructure connectivity (a L2/L3 interfaces, b 802.1Q trunks, c LACP/EtherChannel, d SVI)
   2.2 Configure L2 switch ports for edge hosts (a desktop/printer/IoT, b APs, c VoIP phone, d virtualized hosts, e network appliances; VLAN, PoE, LACP)
   2.3 Validate network documentation with CDP and LLDP
   2.4 Troubleshoot L2/L3 connectivity with show commands, logs, ping, extended ping, traceroute, packet capture output
   2.5 Rapid PVST+ (a root port/bridge and port names, b port states/roles, c PortFast, d root guard/loop guard/BPDU guard)
   3.1 Interpret a routing table (protocol, prefix/mask, AD, metric, default route)
   3.2 Troubleshoot IPv4/IPv6 static routing (default, network, host, floating)
   3.3 Single-area OSPFv2 and OSPFv3 (a neighbor adjacencies excluding authentication, b point-to-point, c broadcast DR/BDR, d router ID)
   3.4 Interpret operational status of HSRP and VRRP
   4.1 Local usernames and AAA client (TACACS+, RADIUS) for management
   4.2 Secure file transfer with SFTP/SCP for config and software
   4.3 NAT/PAT on IOS XE
   4.4 Diagnose DNS records (A, AAAA, CNAME, MX, NS, PTR)
   4.5 IPsec remote-access and site-to-site VPNs (protocols, transport modes)
   4.6 IPv4 ACLs (standard, extended, numbered, named)
   4.7 L2 security (a DHCP snooping, b DAI, c storm control, d RA guard, e port security)
   5.1 Role of agentic AI in network operations
   5.2 Select a generative-AI prompt for network ops (data classification, output format, persona, instructions)
   5.3 Network management approaches (device-based, cloud-based, controller-based, automation-based, infrastructure as code)
   5.4 Function of SNMP
   5.5 Use configuration management such as Ansible to execute commands
   5.6 Interpret syslog content, severity levels, facilities

   For v1.1, use these official weights: Network Fundamentals 20, Network Access 20, IP Connectivity 25, IP Services 10, Security Fundamentals 15, Automation and Programmability 10. Before filling in v1.1 topic lists, fetch Cisco's official v1.1 PDF (https://learningcontent.cisco.com/documents/marketing/exam-topics/200-301-CCNA-v1.1.pdf) and use it as the source. Do not write v1.1 topics from memory.

3. Define TypeScript types and a Zod schema for: Question (id, topicId, type: single|multi|dragdrop|fillblank|exhibit|cli-sim, difficulty 1-3, stem, options, answer, explanation, whyWrong per option, exhibit, tags, source:"original", reviewed:boolean), Flashcard, Lesson, Lab, UserProgress, StudySession.

4. Build a content validator script (`npm run validate:content`) that fails if any item has an unknown topic ID, a missing explanation, or duplicate stems, and prints coverage per topic against the domain weights.

5. Build the app shell: bottom nav (Home, Learn, Practice, Labs, Progress, Settings), a blueprint switcher (v2.0 default / v1.1) in Settings, and an exam-date countdown that warns if the chosen exam date is on or after Feb 3, 2027 while v1.1 is selected.

Run the type-check and tests, then summarize.
```

---

## PROMPT 2: Learn mode (lessons and cheat sheets)

```
Build Learn mode.

- Home for Learn: the 5 domains as cards showing weight, topic count and completion %. Tapping a domain lists its topics; tapping a topic opens a lesson.
- Lesson format (render from JSON/Markdown): (1) "Exam focus" box with what the objective's verb demands (describe vs configure vs troubleshoot/interpret), (2) concise explanation with a diagram, (3) "Config" block with real IOS/IOS XE commands, (4) "Verify" block with realistic show output, (5) "Common faults and fixes" table, (6) "Remember" 3-bullet recap, (7) 3 inline check questions.
- Diagrams: use inline SVG or Mermaid components (OSPF DR/BDR election, STP port roles, NAT inside/outside, trunk/VLAN, HSRP failover).
- Cheat-sheet library per domain (one printable page each): subnet table, AD values, STP port states/roles, OSPF states, ACL rules of thumb, syslog severity 0-7, common port numbers, DNS record types, wireless bands/channels.
- Bookmarks and notes per lesson, stored locally.

Write the lesson content for Domain 3 (IP Routing) completely as the reference implementation (topics 3.1 to 3.4) so I can review quality before we scale to other domains. Mark every lesson reviewed:false until I approve.
```

---

## PROMPT 3: Flashcards with spaced repetition

```
Build Flashcards.

- Card types: basic, cloze, and "command to purpose" (show a command, recall what it does and when to use it).
- Scheduler: implement SM-2 (or FSRS if you can do it reliably). Ratings: Again / Hard / Good / Easy. Persist per-card ease, interval, due date, lapses.
- Daily queue: due cards first, then new cards capped by a user setting (default 15). Show "due today" on Home.
- Filters: by domain, topic, tag, "leeches" (cards failed 4+ times), bookmarked.
- Authoring: generate 25 high-quality cards per topic for Domain 4 (Network Services and Security) covering every topic 4.1 to 4.7 (e.g. DHCP snooping vs DAI vs port security, standard vs extended ACL placement, NAT terms, AAA TACACS+ vs RADIUS, DNS record types).
- Add a "Create my own card" flow and CSV import/export.
- Add a "Why I missed it" tag on failed cards (misread / don't know / confused with X) to feed analytics later.

Add unit tests for the scheduler (interval growth, lapse reset, due-date ordering).
```

---

## PROMPT 4: Practice engine (quizzes by topic)

```
Build the Practice engine.

- Modes: Topic drill (10 questions), Domain drill (20), Weak-spots (auto-picks the topics where my accuracy is lowest), Mistake review (only questions I got wrong), and Quick 5 (daily).
- Question types to support: single choice, multiple choice ("choose two/three" with exact-count validation), drag-and-drop ordering/matching, fill-in-the-blank (accept command abbreviations and case rules sensibly, e.g. "sh ip int br"), and exhibit questions (show a `show` output or topology image and ask what's wrong).
- After each answer: instant feedback with the correct answer, why it is right, why each wrong option is wrong, the linked lesson, and a "Report an error" button.
- Timer is optional in drills. Add a confidence slider (guessed / unsure / sure) to detect lucky guesses.
- Randomize option order, but keep "all/none of the above" stable.
- Generate an initial question bank of at least 15 questions per topic for Domains 1 and 2, weighted toward v2.0 verbs: troubleshoot, diagnose, interpret, validate. At least 40% should be scenario or exhibit based (e.g. given `show interfaces` output with CRC errors and a duplex mismatch, identify the cause).
- Run `npm run validate:content` and fix any failures.

Do not copy questions from any commercial source. Every question gets reviewed:false until I approve a batch.
```

---

## PROMPT 5: Timed exam simulator

```
Build the Mock Exam simulator.

- Exam setup: 120-minute countdown, no pause, one question at a time, "flag for review", a review screen listing unanswered/flagged items, and a final submit confirmation. Match the real exam's look: plain, dense, no instant feedback.
- Question mix follows the active blueprint's domain weights (v2.0: 25/25/20/20/10). Provide 3 lengths: Full (default 100 questions, adjustable in settings since Cisco publishes no official count), Half (50), Sprint (25).
- Include a performance-based section: at least 2 CLI/exhibit tasks per full exam (see Prompt 7 for the simulator; for now stub them).
- Results: overall % and domain-by-domain breakdown vs weight, time per question, flagged-vs-correct stats, and a ranked "Fix these first" list of topics. Label the overall result "readiness estimate" and use a user-set target (default 80%). Make clear Cisco does not publish a passing score.
- Full answer review after submitting, with explanations.
- Save every attempt to history with the blueprint version used.
- Anti-repeat: avoid showing questions seen in the last 2 attempts unless the pool is exhausted.

Add tests for domain-weight sampling accuracy (sample 1000 exams and assert weights within tolerance).
```

---

## PROMPT 6: Subnetting and addressing trainer

```
Build a dedicated Subnetting and Addressing trainer (topics 1.3 and 1.4 are heavily tested).

Drills (infinite, randomly generated, with step-by-step worked solutions):
1. Given IP/prefix, find network, broadcast, first/last host, mask, wildcard.
2. Given a requirement (e.g. "60 hosts"), choose the smallest prefix.
3. VLSM: allocate a /24 across 4 LANs and 2 point-to-point links.
4. Is this host in the same subnet as that gateway? (troubleshooting framing: "Host can ping gateway but not the server, find the config fault.")
5. Public vs private vs APIPA vs loopback identification.
6. IPv6: shorten/expand addresses, identify address type (global unicast, link-local, ULA), build a modified EUI-64 interface ID from a MAC, find prefix/subnet IDs.
Features: speed mode with a timer and streaks, "magic number" method hints, binary view toggle, accuracy per skill, and a "target: under 30 seconds per problem" progress bar.
All answers must be computed by a tested library function, never hard-coded. Add unit tests with known-good edge cases (/31, /32, /30, /24 boundaries, EUI-64 bit flip).
```

---

## PROMPT 7: CLI and troubleshooting simulator (performance-based practice)

```
Build the Command-Line and Troubleshooting Lab simulator. This is the most important feature for CCNA v2.0.

ENGINE
- A simulated Cisco IOS terminal in the browser: modes (user EXEC, privileged EXEC, global config, interface config, router/line config), prompt changes, `?` help, tab completion, command abbreviations, `no` forms, `do` in config mode, `show running-config`, and plausible error messages ("% Invalid input detected at '^' marker.").
- Each lab is data-driven JSON: devices, interfaces, starting configs, expected end state, a hidden fault (for troubleshooting labs), hints, and a validator that checks final device state (not just the typed text).
- Show command output is generated from the simulated state so it reacts to config changes (`show ip route`, `show ip interface brief`, `show vlan brief`, `show interfaces trunk`, `show spanning-tree`, `show ip ospf neighbor`, `show access-lists`, `show ip nat translations`).

LAB TYPES
1. Configure: e.g. trunk + native VLAN, EtherChannel (LACP), single-area OSPF with a DR/BDR, standard and extended ACLs, NAT/PAT overload, port security, DHCP snooping.
2. Troubleshoot: broken network with a symptom ("PC1 cannot reach the server") and the learner finds and fixes it. Faults to include: duplex mismatch, wrong VLAN on access port, native VLAN mismatch, wrong subnet mask, missing default route, OSPF area/hello/network-type mismatch, ACL order/direction, NAT inside/outside swapped, shutdown interface, DHCP relay missing.
3. Interpret: no typing, just an exhibit (show output, syslog lines, packet capture summary) and a multiple-choice diagnosis.

Build 12 labs total, at least 2 per area above. Add a hint ladder (nudge, then specific, then solution), an optional timer, and a "compare to solution" diff at the end. Include a prominent label: "Simulator. Behavior is simplified; real IOS may differ."

Add unit tests for the command parser and 3 end-to-end lab validators.
```

---

## PROMPT 8: AI domain and "AI assistant output" practice (new in v2.0)

```
Build the Domain 5 practice module for CCNA v2.0.

1. Prompt-selection drills (topic 5.2): present a network-ops task (e.g. "summarize these syslog messages for an on-call engineer") and 3-4 candidate prompts. The learner picks the best based on data classification (no secrets or customer data in a public AI), output format, persona, and clear instructions. Explain each choice.
2. Agentic-AI review drills (topic 5.1, and the exam-description note that you may evaluate output and recommendations from agentic AI and digital network assistants): show a fault scenario plus an AI assistant's diagnosis and proposed fix. The learner decides: accept, modify, or reject, and why (e.g. the AI suggests clearing an OSPF process in production, or blames the wrong interface). Include scenarios where the AI is correct, so the answer is not always "reject".
3. Syslog interpreter (5.6): parse a pasted syslog line like `%LINEPROTO-5-UPDOWN: ...` into facility, severity (0-7 with mnemonics), mnemonic, and message, then quiz on it.
4. Flash modules for SNMP (5.4: versions, traps vs polls, community vs v3 auth/priv), management approaches (5.3: device-, cloud-, controller-, automation-based, IaC), and a mini Ansible lab (5.5): read a playbook, predict the effect, fix a broken task.

Keep this content original and clearly marked as exam-practice, not vendor documentation.
```

---

## PROMPT 9: Progress, analytics and study planner

```
Build Progress and the Study Planner.

- Dashboard: readiness estimate overall, by domain (compared to the exam weights), by topic heatmap, streak, time studied, questions answered, accuracy trend (7/30 days), flashcard retention rate.
- Weakness engine: rank topics by (weight x error rate x recency of mistakes) and recommend the next 3 actions ("Do the 10-question drill on 2.5 Rapid PVST+", "Review 12 due cards").
- Error analysis: show the "Why I missed it" breakdown (misread / knowledge gap / confusion) and the most-confused pairs (e.g. standard vs extended ACL, RADIUS vs TACACS+).
- Study planner: user enters exam date and weekly hours; generate a day-by-day plan that front-loads high-weight domains, schedules review days, a mock exam each week in the last 4 weeks, and a light final day. Recalculate automatically if they fall behind. If the date is after Feb 2, 2027, make sure the plan uses v2.0, and warn if v1.1 is selected.
- Local notifications/reminders (opt-in) for daily review.
- Export/import all progress as a JSON file (backup) and a printable weekly report.
- Privacy: everything stays on-device; state that clearly in Settings.
```

---

## PROMPT 10: Content scale-up pass (repeat per domain)

```
Use this prompt once per domain, replacing {DOMAIN}.

Generate the full content set for {DOMAIN} of the active blueprint:
- A lesson for every topic (use the Prompt 2 lesson format).
- 25 flashcards per topic.
- At least 20 practice questions per topic (mix of types, at least 40% scenario/exhibit, 3 difficulty levels).
- 2 CLI labs where the domain suits it.

Before writing, research the topics by checking Cisco's official exam topics PDF and Cisco documentation / Cisco U. Cite in the file's `source` field which official page each technical fact came from. Where you could not verify a command, version-specific behavior or default value, mark it "needs verification" instead of guessing.

Then:
1. Run `npm run validate:content` and fix every failure.
2. Show me the coverage table (items per topic vs domain weight).
3. List the 10 items you are least sure about so I can review them first.

Do not mark anything reviewed:true.
```

Suggested order: Domain 3, 2, 1, 4, 5. (Domain 3 is already the reference from Prompt 2.)

---

## PROMPT 11: Quality assurance and accuracy audit

```
Audit the app for correctness and exam fidelity.

1. Content audit: for a random sample of 60 questions across all domains, independently re-derive the answer, check the IOS syntax, and flag any ambiguous stem, two-correct-answer problem, or answer that depends on platform/version. Output a table: id, issue, severity, proposed fix.
2. Blueprint audit: fetch the official Cisco v2.0 exam topics PDF again and diff it against /src/data/blueprints/v2.0.json. Report any missing, renamed or reweighted topic.
3. Verb audit: for topics whose verb is "troubleshoot", "diagnose", "interpret" or "validate", confirm there are practice items that require analyzing output, not just recalling definitions.
4. Engineering audit: test coverage report, accessibility check (keyboard, screen reader labels, contrast), Lighthouse PWA/offline check, and an IndexedDB migration test (upgrade the schema without losing progress).
5. Legal/ethics check: no copied exam questions, no "braindump" content, Cisco trademarks used only descriptively, and a footer disclaimer: "Not affiliated with or endorsed by Cisco Systems, Inc."

Fix everything in severity high and medium and report the rest.
```

---

## PROMPT 12: Polish and release

```
Prepare the release.

- Onboarding: choose blueprint (v2.0 default), exam date, weekly hours, current level (new / some experience / retaking). Offer a 15-question diagnostic that seeds the weakness engine and the study plan.
- Empty states, loading states, error boundaries, and a friendly offline indicator.
- App icon, manifest, splash screen, and installability prompts.
- A "What's new / content version" screen so updated questions can ship without wiping progress.
- A README with setup, content-authoring guide (how to add a question/lab, the validator, and the review workflow), and the list of data sources.
- Deployment config for static hosting (Netlify, Vercel or GitHub Pages).

Then give me a final checklist of what I should personally review before using it for real exam prep.
```

---

## Optional add-ons

**Voice drill mode:** "Add a hands-free mode that reads flashcards aloud using the Web Speech API and accepts spoken answers. Show a transcript so I can correct misheard answers."

**Packet-capture reader:** "Add exhibit questions with simplified Wireshark-style packet lists (DHCP DORA, ARP, ICMP, OSPF hello, DNS query/response) and ask what the capture proves or what is failing. This supports topic 2.4."

**Wireless lab:** "Add an interactive 2.4 GHz and 5 GHz channel planner: place APs, see overlap and interference, and answer channel-selection questions. This supports topic 1.5."

**Study-group mode:** "Add shareable challenge links that contain a seed for the same 10 questions, with local-only score comparison, no accounts."
