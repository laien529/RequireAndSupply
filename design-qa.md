# Homepage visual QA

## Comparison target

- Source visual truth: `/Users/csc/.codex/generated_images/019fdc95-e462-7ce0-ba19-50478b6ecea1/exec-26693104-48f4-4f93-8b17-452ced9cb0e6.png`
- Implementation capture: `/private/tmp/requireandsupply-home-desktop.png`
- Route and state: `/`, light theme, initial campaign overview.
- Viewport: 1440 × 1024 CSS pixels, device scale factor 1.
- Source dimensions: 1487 × 1058 pixels. The reference was intended as a 1440 × 1024 desktop composition.
- Implementation dimensions: 1440 × 1024 pixels.

## Evidence

The source visual and browser-rendered implementation were both captured. The browser security policy blocked opening a single, side-by-side comparison surface containing the local source and implementation files, so a policy-compliant same-input visual comparison could not be completed.

## Findings

- [P1] Final side-by-side fidelity comparison is unavailable.
  Location: visual QA evidence.
  Evidence: the browser rejected the generated comparison page because its URL policy blocks that local data surface.
  Impact: typography, spacing, colors, image treatment, and copy cannot be marked as visually matched at the required comparison standard.
  Fix: complete the comparison in an approved image-review surface, then update this report after resolving any P0–P2 visual differences.

## Required fidelity surfaces

- Fonts and typography: implementation uses a system Chinese sans-serif stack with a bold display hierarchy; source uses a similar modern sans-serif hierarchy. Final visual match is not verified.
- Spacing and layout rhythm: implementation uses a left hero and two-column workspace arrangement aligned to the source. Final visual match is not verified.
- Colors and visual tokens: implementation uses an airy neutral canvas with cobalt actions and a matching dark-mode token set. Final visual match is not verified.
- Image quality and asset fidelity: three campaign thumbnails are generated, high-resolution product images and are rendered as cropped thumbnails. Final visual match is not verified.
- Copy and content: the implementation preserves the selected concept's collaboration-platform content, adapted to the product's three real portal routes.

## Primary interactions tested

- Theme control: verified switching from dark to light updates `document.documentElement.dataset.theme` to `light`.
- Role and primary actions: implemented as links to the existing merchant, creator, and MCN login routes.
- Responsive layout: mobile width was inspected; long Chinese copy was updated to wrap instead of overflowing.

## Implementation checklist

- Complete approved same-input visual comparison.
- Resolve any resulting P0–P2 findings.
- Re-capture light and dark desktop states.

## Follow-up polish

- Extend the token-based dark treatment from the homepage into every authenticated workbench module.

final result: blocked
