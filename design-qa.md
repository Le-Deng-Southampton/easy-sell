# Design QA

- source visual truth: `artifacts/ui-design/selected-dialogue-ui-and-icon-reference.png`
- implementation URL: `http://127.0.0.1:3000/dashboard`
- intended viewport: `1440 x 1024`
- target state: first available product selected; reference-video form collapsed
- icon scope: excluded at the user's request

## Evidence status

The dashboard returns HTTP 200 and its rendered HTML contains the selected headline and the inline reference-video entry. The Product Design in-app browser control surface is not available in this Codex session after tool discovery, so a browser-rendered implementation screenshot cannot be captured.

Without a rendered screenshot, the source and implementation cannot be placed into one combined comparison image. Code inspection, HTTP success, tests, and generated design images are not substitutes for the required visual comparison.

## Intended audience adjustments

The implementation intentionally adapts the selected visual for the confirmed MVP audience: Chinese individual merchants rather than professional content-operation teams.

- Primary navigation is limited to `开始创作`, `我的商品`, and `内容记录`.
- Settings and service state are secondary account-area actions.
- The first screen asks which product should acquire customers rather than exposing AI or queue concepts.
- Reference-video import stays in the same guided flow and is clearly optional.
- One primary generation action replaces duplicate competing actions.
- Supporting copy states the expected wait and that the result can be edited.

## Required fidelity surfaces

- Fonts and typography: source-inspired system Chinese font stack is implemented; browser-level weight, wrapping, and antialiasing comparison is blocked.
- Spacing and layout rhythm: desktop composition, narrow navigation, prompt surface, product summary, reference import, and primary action are implemented; pixel comparison is blocked.
- Colors and visual tokens: near-black surfaces, violet emphasis, restrained borders, and muted secondary text are implemented; sampled rendered comparison is blocked.
- Image quality and asset fidelity: the product image remains a real project asset; rendered crop and sharpness comparison is blocked.
- Copy and content: audience-focused Chinese copy is present in the HTTP-rendered page; visible wrapping and truncation comparison is blocked.

## Verification completed

- Focused UI TypeScript check: passed.
- Repository test suite: 67 passed, 0 failed.
- `git diff --check` for the changed UI files: passed.
- Dashboard HTTP check: 200.
- Dashboard HTML contains the selected headline and inline reference-video control.

## Remaining blocking check

Capture `/dashboard` at `1440 x 1024` in the Codex in-app browser, combine that screenshot with the source visual, and resolve all P0/P1/P2 differences before declaring visual parity.

final result: blocked
