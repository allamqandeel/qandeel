# Preserved execution contracts (INTEL-SEMANTIC-REVIEW-01, OD-5)

**Status: HISTORICAL AUTHORITY, preserved verbatim.** Preserving a text here does not approve it, re-approve it or change its
lifecycle. Each file is a byte-for-byte copy of the out-of-repository original; its own banner (for example "FOR PO APPROVAL"
or "PROPOSED") is left exactly as it was written. The approval status below is the one the repository already records
elsewhere; nothing is inferred from preservation.

Decision: the Product Owner's OD-5 in the INTEL-SEMANTIC-REVIEW-01 Phase C approval (2026-12-14): preserve the RB-2,
S8B-03 v1.2 and S8B-05/06 v1.2 texts (with their related approved amendments) in the repository, verbatim, with SHA-256,
provenance, approval status and date, in the first suitable ARC 1 change. Preserved on 2026-12-14.

| File | SHA-256 | Original location (operator machine) | Approval status as recorded | Where the approval is recorded |
|---|---|---|---|---|
| `RB2_EXECUTION_CONTRACT_v1.1.md` | `bf4665a77a6b6357e658eb795042005a77983aadd70f5d3885b08338e6fc8399` | `E:\QANDEEL_REPORTS\S8B-07\CP2-A\REPLAY-LOCAL-02\amendment\rb2\` | Architecture accepted; execution authorised slice by slice: "RB-2/S1 ONLY" (2026-11-23), "M-2 + S3" (2026-11-24). The banner inside still reads PROPOSED | S8B-07 canonical record §15–§19 (§19 binds over §18); merged as #405, #408, #409, #413; migration headers 0201–0203 |
| `RB2_EXECUTION_CONTRACT_v1.1.1_ADDENDUM.md` | `f0763e399e2838560b368fbd984fde44e6e810bae783ab3dad80a3426ed402e6` | same folder | As v1.1 (its limited corrections, 2026-11-23) | as above |
| `S8B-03_WP0_RESEARCH_AND_IMPLEMENTATION_CONTRACT_v1.2_FINAL_FOR_PO_APPROVAL.md` | `ea11b8ee066978e3e1e5b510e935c719b162e875b27a5ed27a6e543e679ab12b` | `E:\QANDEEL_REPORTS\S8B-03\` | Approved in full 2026-10-31 (decisions D1–D5) | S8B-03 canonical record §1–§2; the MACHINE_ASR controlled amendment (E1–E13) in this repository; merged as #370, #371 |
| `S8B-05_S8B-06_INTEGRATED_LIVE_CALL_CONTRACT_v1.2_FINAL_FOR_PO_EXECUTION_APPROVAL.md` | `2d316403b0ee3ecc772fa0a65bc5078f60eca92cf025dff1bf0065ad4171f811` | `E:\QANDEEL_REPORTS\S8B-05\` | Execution approved 2026-11-02. Part A is normative (R1–R7; call-queue order O1/O2/O3a/O3b, B1–B4; permits; latency L1–L6; acceptance #1–#40); Part B holds v1.0, v1.1 and A1 verbatim | S8B-05 / S8B-06 implementation records; merged as #374, #375, #377, #379 |
| `S8B-05_CONTRACT_v1.2_AMENDMENT_DEC-R1-1_O3B_TIMING.md` | `b17dc6aad226461bdad8ecae2ad4455db7f74b452689bfe181d448041d04798c` | `E:\QANDEEL_REPORTS\S8B-05\` | Approved 2026-11-03 (DEC-R1-1) | S8B-05 implementation record |

`SHA256SUMS` beside this file lists the same digests; `sha256sum -c SHA256SUMS` in this folder re-proves them.

What this does **not** do: it does not change any of these contracts, does not reopen the work they governed, and does not
authorise any change to the call queue's order, the permits or the latency rules (INTEL-SEMANTIC-REVIEW-01 §3.4: such a
change would still need its own approval against Part A of the S8B-05/06 text preserved here).
