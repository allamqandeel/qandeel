# QANDEEL — Connected Worlds v2
## S8B-07 CP2-B — `PUB-SEL-01` — The Public World as a World of Topics: Publisher-Selected Publication — Controlled Amendment v1.0

**Status:** `CANDIDATE CONTROLLED AMENDMENT — PRODUCT DECISIONS APPROVED BY THE PRODUCT OWNER (N-2-C, "FINAL PO RESOLUTIONS N-1
THROUGH N-5", 2026-11-30; C-1, "S8B-07 CP2-B FINAL IMPLEMENTATION AUTHORIZATION — REPLAY-DIST-01", 2026-11-30) — NOT
EFFECTIVE — NOTHING IMPLEMENTED`. It binds from the merge of the S8B-07 CP2-B pull request that carries it (Draft PR #420),
after the Product Owner approves that pull request. Until then nothing below is in force. Its mechanism is Stage 9 work
(§5), which is not started and not authorized.

**Scope (C-1): every Public publication, of all three content types:**
1. a directly written topic ("Write your topic", S8A-05 CP1);
2. a topic published from QANDEEL ("Publish from QANDEEL", S8A-05 CP2);
3. a Replay video (`REPLAY-DIST-01`).

It covers the Public World's publication philosophy and privacy rules (§2 – §3), where a publication is placed and how
other people reach it (§4), and how that relates to QANDEEL's internal semantic placement (§4.2).

**Amends, narrowly and only in that scope:**
- the Public World Product Definition v1, §6, §7, §12 and §17 (quoted in §6);
- A-4(a) and A-4(c) of the [S8A-05 Public Semantic Placement amendment](QANDEEL_S8A-05_PUBLIC_SEMANTIC_PLACEMENT_CONTROLLED_AMENDMENT_v1.0.md),
  for all three content types (quoted in §6). C-1 replaces N-2-C's earlier "for Replay videos only" narrowing.

**Does not amend:** the Public publication gates (CW2-08), the audience gate (I-05A), A-1's sections, A-3, the Public
discussion contract, `REPLAY-DIST-01`, or anything in COSMOS.

**Authority:**
- the Product Owner, N-2-C (2026-11-30), which rejects the earlier options N-2-A (an in-app link and a publisher's list)
  and N-2-B (automatic semantic placement) in their stated form;
- the Product Owner, C-1 (2026-11-30), which extends the publisher's choice to every Public content type and resolves the
  conflict recorded in the earlier candidate (a privacy rule against automatic placement for every publication beside an
  automatic placement kept for two of the three types);
- the Public World Product Definition §28 rule 5 ("later decisions govern").

**Task:** S8B-07 CP2-B. This is not a new task and not a Connected Worlds phase. Record:
[S8B-07 record](../../../e2e/QANDEEL_S8B_07_ORIGINAL_AUDIO_REPLAY_RECORD_v1.md) §23.22 (N-2-C) and §23.23 (C-1).

This record is additive. The Public World Product Definition v1 is hash-pinned
(`connected-worlds-v2/CW2_SOURCE_PROVENANCE.sha256`) and stays byte-identical, as does the S8A-05 A-4 amendment. Each
passage narrowed here binds as narrowed only after this record becomes effective; until then the originals bind as
written.

---

# 1. Why an amendment is needed

`REPLAY-DIST-01` makes a Replay video publishable through the shared Public path. How another person reaches a published
Replay video (G-2) had no product answer. The Product Owner's answer is a statement about the Public World itself, not
about Replay alone (N-2-C), and it governs every Public publication (C-1). It therefore belongs in the Public World's own
contract.

# 2. The philosophy

The Public World is a world of topics, ideas and interests. It is not a social network built on personal relationships
between users.

In principle, publishing resembles choosing a fitting topical community, as on Reddit. Reddit's other social features
are not imported.

For every publication — a written topic, a topic published from QANDEEL, or a Replay video:
- the person chooses the place, the idea cluster, in which to publish it in the Public World;
- other people discover it, read it or watch it through the idea cluster in which it was published.

# 3. Privacy rules (mandatory)

1. No public personal pages that display a user's publications.
2. No public list of publications that serves as a door into another user's page.
3. No access to another user's Personal or Shared World through published content.
4. No new means of personal contact between users because something was published.
5. No disclosure of private data beyond the material the person chose to publish.
6. The person decides where the publication is placed.
7. No automatic semantic place is imposed on the person.

These rules bind every Public publication, of all three types, without exception. They agree with Product Definition §6
("not a social network of people"; no DM; "the public profile must not become a door to direct contact"). They make that
section concrete: a Public Identity is a label on what was published, never a page.

# 4. Where a publication is placed

## 4.1 The person chooses the visible idea cluster

The person chooses, at publication, the idea cluster in which the publication appears. It is listed in that cluster, and
it is discovered, read or watched there. QANDEEL may suggest a cluster; the person decides. Nothing is placed without the
person's choice, and no cluster is chosen for them.

## 4.2 The visible cluster is not the internal placement

The idea cluster the person chooses is the visible place. QANDEEL's semantic engine may still organize a publication
semantically INSIDE the chosen cluster — for example the deterministic placement from its reviewed meaning that S8A-05
A-4 defines — but only inside it:
- the engine never moves a publication out of the cluster the person chose;
- the engine's internal frame (A-4's region vocabulary) stays internal; it is not presented as the person's choice and is
  not a substitute for it;
- a cluster is never chosen automatically, even where the engine's placement is certain.

## 4.3 The mechanism is Stage 9's

All of the following is designed in Stage 9:
- which idea clusters exist and can be chosen;
- how a chosen cluster is shown;
- how a publication is listed and found in it;
- whether a cluster is one of A-1's sections, one of A-4's regions or a new visible layer;
- how it is reached from another account.

That design comes with:
- no new COSMOS engine design;
- no rebuild of Replay;
- no profile surface and no interim personal page.

# 5. Status and ownership

Nothing here is implemented, and no Public engine or COSMOS change is made now (C-1).
- **CP2-B delivers Replay's side only,** proven as far as the closed Public gate (`REPLAY-DIST-01` §9).
- **Stage 9 owns the rest, for all three content types:** choosing the cluster, listing, discovery and viewing
  (`QAN-BL-REPLAY-S9-01` A-11), `PUB-GATE` and real publication (its obligation A-1), and viewing from another account (its
  obligation A-4).
- **G-2 and `QAN-BL-REPLAY-PUB-01` stay open** until both their Replay-side and Public-side parts meet this scope.

None of this is PASS before it is proven.

# 6. Relation to the effective texts

| Text | As written (the Product Definition translated from its Arabic) | As narrowed by this record (all three content types) |
|---|---|---|
| Product Definition §6 | "Public World revolves around Experiences, not around discovering people"; the publisher may have a visible Public Identity, but "the public profile must not become a door to direct contact" | Unchanged in substance. §3 adds that no public page lists a person's publications, and no published content opens a path to another person's worlds |
| Product Definition §7 | One Public Identity per person, used for publishing, comments, listening and viewing | Unchanged. The identity is shown as a label on content, never as a browsable page (§3) |
| Product Definition §12 | QANDEEL analyses the content and proposes its semantic placement; the publisher reviews, then accepts or corrects | The publisher chooses the visible idea cluster. QANDEEL's analysis may suggest one, and may place the publication semantically inside the chosen cluster (§4.2); it never chooses the cluster |
| Product Definition §17 | A person may publish a Replay in the Public World | Unchanged. §4 says where and how it is reached, as for every publication |
| S8A-05 A-4(a) | the region vocabulary "is QANDEEL's internal frame: … a person never picks a region, and no region name is shown" | **Narrowed (C-1):** the person picks the visible idea cluster for every publication. A-4's regions stay QANDEEL's internal frame inside that cluster (§4.2). Whether a cluster is one of A-4's regions or a new visible layer is decided in Stage 9's design |
| S8A-05 A-4(c) | "Nothing but the reviewed dominant sub-region chooses the place" | **Narrowed (C-1):** the person's chosen cluster decides where the publication appears. Inside it, the reviewed dominant sub-region may still choose the internal place deterministically (§4.2) |

**The conflict C-1 resolves.** The earlier candidate (N-2-C) kept A-1 and A-4 unchanged for directly written topics and
"Publish from QANDEEL" topics, while its §3 rule 7 bound them too. That set a privacy rule against automatic placement
beside an automatic placement. C-1 removes the conflict:
- §3 and §4 bind all three types alike;
- A-4 is narrowed for all three, as quoted above;
- A-1's one user-chosen section ("not geography") is unchanged, and how it relates to the idea cluster is Stage 9's design
  (§4.3).

# 7. Not authorized

This record authorizes none of the following:
- implementation;
- Stage 9;
- a Public placement, engine or discovery change;
- a COSMOS change;
- a profile or listing surface.
