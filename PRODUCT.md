# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Open: decided later in the `/oneshot` build session, not during design. The design deliverable is static HTML/CSS mockups in `design/mockup/`.

## Users

- **Students** (primary): members of one class or programming club, tens to a few hundred people, mostly Vietnamese high-school or university students. They read a problem, write code, submit, and iterate until accepted, often in the evening and often many submissions per problem. During contests they work under a clock.
- **Problem setters** (teacher / club lead): create problems, upload test data (.zip), and run internal contests. They work through a simple admin page.

## Product Purpose

Chấm (working name) is an online judge for one class or club, inspired by DMOJ. It lets a setter publish problems and contests and lets students solve them with automatic judging. Success: a student goes from reading a statement to knowing exactly why their submission failed without leaving the page, and a setter can run a class contest without outside tools.

## Positioning

A class-sized judge, not a community portal: it keeps DMOJ's core loop (statement, submit, per-test judging, contests) and drops the social and gamified layer. Submitting and seeing results happen on the problem page itself, so the student never loses the statement or the code they are editing.

## Operating Context

- Practice: students browse the problem list, open a problem, submit, read per-test results, resubmit.
- Contests: ICPC or IOI format, optional invite code, a countdown on every contest page, scoreboard; other people's submissions are hidden until the contest ends.
- Submissions list: everyone's results are visible (verdict, time, language); code is visible only to its author and to teachers (setters).
- Accounts: students self-register; setters hold a setter role.

## Capabilities and Constraints

- UI language: Vietnamese only. Problem statements may be in Vietnamese or English.
- Languages judged: C++ (17/20) and Python 3.
- Scoring: every problem is scored by subtasks with points. ICPC contests count only full-score problems plus penalty time; IOI contests sum points.
- Verdicts: AC, WA, TLE, MLE, RE, CE, IE, plus queued and judging. Each test reports verdict, time and memory.
- Failing a sample test reveals its input, expected output and the user's output. Hidden test data is never shown.
- Statements contain LaTeX math, optional images, limits, input/output format, 1–3 samples and subtasks.
- Out of scope for v1: rating, blog/announcements, comments, organizations, tickets, editorials. Profile is minimal (name and solved problems).

## Brand Commitments

- Working name "Chấm"; may change.
- Visual base explicitly chosen by the user: inspired by Linear (crisp, restrained, strong type), adapted, and must not pass as Linear.

## Evidence on Hand

No real problems, users or test data yet. Mockups use one realistic sample problem written for the design; no fabricated user counts, testimonials or school names.

## Product Principles

1. The loop is the product: read, submit, understand the verdict. Everything else is secondary.
2. Never make the student lose context: statement, code and result stay together.
3. Explain failures precisely: which subtask, which test, what time and memory, and the diff when the test is public.
4. Fair by default: hidden tests stay hidden, others' code stays private (students never see it; teachers do), contest submissions stay hidden until the end.
5. Small and calm: a class tool, not a social network.

## Accessibility & Inclusion

Full Vietnamese diacritics in every font. Verdicts are never conveyed by color alone (always a text label). Light and dark themes, following the system by default.
