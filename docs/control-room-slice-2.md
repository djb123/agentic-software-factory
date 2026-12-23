# Discovery through exact review (#65)

Run the [foreground launcher](factory-cli.md#open-the-local-control-room)
and pair in a private browser. This is a five-minute sample, not live intake.
Stay connected renews idle access only. Cancel the sample to switch fixtures;
stop the launcher with Ctrl+C.

## Human acceptance checklist

1. Navigate Setup, Discovery and Activity by keyboard. Check the horizontal
   navigation stays in place, the simulation label stays visible in Discovery
   and a real-intent action does not open a sample.
2. Open **Sample idea**. Use Tab, arrows and Space to preview owners. Check
   that Discuss explains the choice without recording it. Confirm, choose
   summary fields and confirm again. Type a custom empty-export rule. Switch
   away and back mid-edit: content must hide, then return with the caret only
   after the same session and revision are confirmed.
3. Defer file naming. Prepare and inspect the incomplete draft. Revisit File
   name, enter a name, confirm and prepare the specification. Choose **Review
   specification**. Read the outcome, scope, exclusions and acceptance
   criteria. Open **View exact specification** with Enter and compare
   the title, serialized body, criteria and evidence. There
   is no approval or write action. Return and change export access: check the
   impact warning and refresh the affected question.
4. Cancel. Try sample issue 42 for baseline changes and 42@r1 for review
   without questions. Reissue pairing from the terminal while editing and
   return: verify re-pairing and loss guidance, not restored private text.
5. Repeat at phone width and 200–400% zoom, without images and with reduced
   motion. Check focus visibility, draft access, wrapping and no page-wide
   horizontal scroll. With VoiceOver, navigate landmarks and headings, hear
   option labels, selection, blockers and recovery, and distinguish control
   annotations from literal markers. Confirm focus after Discuss and Clear.

## Evidence and limits

The [browser suite](../tests/control-room.browser.ts) drives the built loopback
app. It captures synthetic Discovery at 1440, 980, 390 and 320 CSS pixels and
exact review under ignored `.cache/control-room-evidence/`. It checks tentative
versus confirmed state, focus and caret recovery, stale and lost responses,
offline expiry, exact text and accessibility-tree annotations. These checks
do not certify VoiceOver or replace final human acceptance.

[Parity tests](../tests/control-room-discovery.test.ts) replay fixture commands
through the shared controller, headless CLI and decoded UI transport. Compare
revisions, decisions, blockers and unchanged issue strings before rendering.
The launch owner removes expired and cancelled samples, retaining only a
terminal summary and bounded metadata. Replaying a request returns a receipt,
not private detail. A new explicit review is required after revalidation.
The paired document can show custom answers it confirmed until the sample
ends or access is lost. Routine state never returns raw answers. A new
pairing sees their recorded status instead. The browser receives no approval handle. The [request policy](local-control-room-threat-model.md)
and [session limits](control-room-session.md) still apply.

The factory scene and mark are local, as are Manrope and IBM Plex Mono with
their license notices. Four decorative 240 × 152 SVGs illustrate owners,
members, summary fields and totals. Labels and trade-offs stand alone. No
prototype application code, remote font request or illustration service is
required.
