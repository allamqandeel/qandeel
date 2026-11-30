# QANDEEL — Connected Worlds v2
## S8B-07 CP2-B — `PUB-SEL-01` — The Public World as a World of Topics: Publisher-Selected Publication of a Replay Video — Controlled Amendment v1.0

**Status:** `CANDIDATE CONTROLLED AMENDMENT — PRODUCT DECISION APPROVED BY THE PRODUCT OWNER (N-2-C, "FINAL PO RESOLUTIONS N-1
THROUGH N-5", 2026-11-30) — NOT EFFECTIVE — NOTHING IMPLEMENTED`. It binds from the merge of the S8B-07 CP2-B pull request
that carries it (Draft PR #420), after the Product Owner approves that pull request. Until then nothing below is in
force. Its mechanism is Stage 9 work (§5), which is not started and not authorized.

**Scope:**
- the Public World's publication philosophy and its privacy rules (§2 – §3), which bind every Public publication;
- where a Replay video is published, and how other people reach it (§4).

The placement of directly written topics and of "Publish from QANDEEL" topics is outside it (§6).

**Amends, narrowly and only in that scope:**
- the Public World Product Definition v1, §6, §7, §12 and §17 (quoted in §6);
- A-4(a) and A-4(c) of the [S8A-05 Public Semantic Placement amendment](QANDEEL_S8A-05_PUBLIC_SEMANTIC_PLACEMENT_CONTROLLED_AMENDMENT_v1.0.md), for Replay videos only (quoted in §6).

**Does not amend:** the Public publication gates (CW2-08), the audience gate (I-05A), A-1's sections, A-3, the Public
discussion contract, or `REPLAY-DIST-01`.

**Authority:**
- the Product Owner, N-2-C (2026-11-30), which rejects the earlier options N-2-A (an in-app link and a publisher's list)
  and N-2-B (automatic semantic placement) in their stated form;
- the Public World Product Definition §28 rule 5 ("later decisions govern").

**Task:** S8B-07 CP2-B. This is not a new task and not a Connected Worlds phase. Record:
[S8B-07 record](../../../e2e/QANDEEL_S8B_07_ORIGINAL_AUDIO_REPLAY_RECORD_v1.md) §23.22.

This record is additive. The Public World Product Definition v1 is hash-pinned
(`connected-worlds-v2/CW2_SOURCE_PROVENANCE.sha256`) and stays byte-identical, as does the S8A-05 A-4 amendment. Each passage narrowed
here binds as narrowed only after this record becomes effective.

---

# 1. Why an amendment is needed

`REPLAY-DIST-01` makes a Replay video publishable through the shared Public path. How another person reaches a published
Replay video (G-2) had no product answer. The Product Owner's answer is a statement about the Public World itself, not
about Replay alone. It therefore belongs in the Public World's own contract.

# 2. The philosophy

The Public World is a world of topics, ideas and interests. It is not a social network built on personal relationships
between users.

In principle, publishing resembles choosing a fitting topical community, as on Reddit. Reddit's other social features
are not imported.

For a Replay video:
- the person chooses the place, the idea cluster, in which to publish it in the Public World;
- other people discover it and watch it through the idea cluster in which it was published.

# 3. Privacy rules (mandatory)

1. No public personal pages that display a user's publications.
2. No public list of publications that serves as a door into another user's page.
3. No access to another user's Personal or Shared World through published content.
4. No new means of personal contact between users because a video was published.
5. No disclosure of private data beyond the material the person chose to publish.
6. The person decides where the video is published.
7. No automatic semantic place is imposed on the person.

These rules bind every Public publication. They agree with Product Definition §6 ("not a social network of people"; no
DM; "the public profile must not become a door to direct contact"). They make that section concrete: a Public Identity is
a label on what was published, never a page.

# 4. Where a Replay video is published

The person chooses, at publication, the idea cluster in which the video is published. The video is listed in that
cluster, and it is discovered and watched there. QANDEEL may suggest a cluster, but nothing is placed without the person's
choice.

The mechanism is Stage 9's:
- which idea clusters exist and can be chosen;
- how a chosen cluster is shown;
- how the video is listed and found in it;
- how it is watched from another account.

It is designed there, with:
- no new COSMOS engine design;
- no rebuild of Replay;
- no profile surface and no interim personal page.

# 5. Status and ownership

Nothing here is implemented.
- **CP2-B delivers Replay's side only,** proven as far as the closed Public gate (`REPLAY-DIST-01` §9).
- **Stage 9 owns the rest:** choosing the cluster, listing, discovery and viewing (`QAN-BL-REPLAY-S9-01` A-11),
  `PUB-GATE` and real publication (its obligation A-1), and viewing from another account (its obligation A-4).
- **G-2 and `QAN-BL-REPLAY-PUB-01` stay open** until both their Replay-side and Public-side parts meet this scope.

None of this is PASS before it is proven.

# 6. Relation to the effective texts

| Text | As written (the Product Definition translated from its Arabic) | As narrowed by this record |
|---|---|---|
| Product Definition §6 | "Public World revolves around Experiences, not around discovering people"; the publisher may have a visible Public Identity, but "the public profile must not become a door to direct contact" | Unchanged in substance. §3 adds that no public page lists a person's publications, and no published content opens a path to another person's worlds |
| Product Definition §7 | One Public Identity per person, used for publishing, comments, listening and viewing | Unchanged. The identity is shown as a label on content, never as a browsable page (§3) |
| Product Definition §12 | QANDEEL analyses the content and proposes its semantic placement; the publisher reviews, then accepts or corrects | **For a Replay video:** the publisher chooses the idea cluster. QANDEEL may only suggest one (§4) |
| Product Definition §17 | A person may publish a Replay in the Public World | Unchanged. §4 says where and how it is reached |
| S8A-05 A-4(a) | the region vocabulary "is QANDEEL's internal frame: … a person never picks a region, and no region name is shown" | **For a Replay video only:** the person chooses the idea cluster in which it is published. Whether a cluster is one of A-4's regions or a new visible layer is decided in Stage 9's design |
| S8A-05 A-4(c) | "Nothing but the reviewed dominant sub-region chooses the place" | **For a Replay video only:** the person's chosen cluster decides where the video is published. Placement inside the cluster may stay deterministic |

**Declared, and not resolved here.** For directly written topics and "Publish from QANDEEL" topics, A-1 (one
user-chosen section, "not geography") and A-4 (deterministic placement from the reviewed meaning, "a person never picks a
region") stay effective and unchanged. §3's privacy rules bind them; §4's publisher-selected placement does not. Whether
§4 extends to them is the Product Owner's decision (record §23.22).

# 7. Not authorized

This record authorizes none of the following:
- implementation;
- Stage 9;
- a Public placement or discovery change;
- a COSMOS change;
- a profile or listing surface.
