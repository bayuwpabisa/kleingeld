import { act } from "@testing-library/react";

/**
 * Waits one animation frame inside act(): code that moves the focus "in the
 * next frame" (useFocusAfterDelete) has run by then, so a test can check that
 * something did not happen yet.
 */
export const nextFrame = () =>
  act(
    () =>
      new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
  );
