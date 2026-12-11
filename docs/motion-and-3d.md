# Motion and 3D Evaluation

## 1. Current dependency tree

No `motion`/`framer-motion`, `three`, or `@react-three/fiber` is installed. The repository uses CSS transitions/keyframes and Radix's data-state transitions.

## 2. Motion decision

The required interactions are already implemented without a runtime animation library:

- page entrance: `.reveal` (320ms, opacity + 10px translate);
- button press: 120ms translate/scale;
- glass hover: background and shadow transitions;
- sheets/dialogs: Radix `data-open`/`data-closed` animations;
- theme switching: no transition flash (next-themes `disableTransitionOnChange`);
- reduced motion: global media query disables animation.

Adding Motion would duplicate this behaviour and add a client runtime to every route. It is **not installed**. If future work needs shared-element transitions or gesture-driven sheets, Motion is the recommended addition and should replace, not wrap, the CSS equivalents.

## 3. React Three Fiber / Three.js

**Not installed.** There is no product justification:

- Financial workflows must be fast and accessible; WebGL adds bundle, battery and mobile GPU cost.
- The landing page uses real DamFi interface screenshots, which communicate the product better than a decorative 3D object.
- A 3D coin or gradient blob would be the generic crypto decoration the brief forbids.

If a future brand campaign needs a 3D visual, isolate it in a lazy-loaded marketing route with a static fallback and a strict performance budget; never in wallet, activity or forms.

## 4. Performance guardrails

- No animation on scroll except the single entrance.
- No blur on dense data rows; blur only on chrome/panels.
- Opaque fallback for `backdrop-filter`.
- Reduced-motion respected globally.
- No new animation dependency added without measured benefit.
