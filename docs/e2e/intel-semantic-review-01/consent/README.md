# COGNITIVE_ANALYSIS_V1 — the approved consent text (Product Copy Gate)

**APPROVED verbatim by the Product Owner on 2026-12-15** ("ARC 1 — Stage 1 Completion Authorization" §1, DEC-01).
Approval is of the **Arabic** text, character for character. The English text is its meaning, for the English
interface (contract §4.11: Arabic first). Changing a single character creates `COGNITIVE_ANALYSIS_V2`, and everyone
is asked again; a version is never edited.

| File | What | SHA-256 |
|---|---|---|
| `COGNITIVE_ANALYSIS_V1.ar.txt` | Title, a blank line, then four paragraphs separated by blank lines. UTF-8, no BOM, LF, no final newline. This is the catalogue's `text_ar` | `95cdfbef8163f846249758f73988230e3a844a59249d94849bd0c8853c717266` |
| `COGNITIVE_ANALYSIS_V1.en.txt` | The same structure, in English (meaning). This is the catalogue's `text_en` | `287c95077e5db9a3d0a3b9a25fa26b658699efc04dbea2af236cf83b9f527b43` |
| `…button-accept.ar.txt` / `…button-decline.ar.txt` | The button labels «أوافق» / «لا أوافق الآن» | see `SHA256SUMS` |
| `…button-accept.en.txt` / `…button-decline.en.txt` | "I agree" / "Not now" | see `SHA256SUMS` |

**Presentation rules** (approved earlier, unchanged):
- The full text is shown before the first analysis.
- Nothing is pre-selected, and both buttons are equally prominent.
- "Not now" leaves the conversation fully usable. The person is asked again only on a new version, or when they open the
  understanding surface.
- The same text is shown, unchanged, on the understanding surface, beside the pause, withdraw and delete controls.

**Installation is NOT done.** Installing the text (an operator act, `0235`) makes consent binding. The PO orders that
it must not be installed before every capability and right the text promises is complete and proven. A future change of
data-processing provider requires an updated disclosure (a new version) and consent before any data goes to the new
provider.
