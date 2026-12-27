import { renderHook } from "@testing-library/react";
import { createElement } from "react";
import { renderToString } from "react-dom/server";

import { PHONE_WIDTH, setViewportWidth } from "@/test/viewport";

import { DESKTOP_MEDIA, useMediaQuery } from "./use-media-query";

function MediaProbe() {
  return String(useMediaQuery(DESKTOP_MEDIA));
}

describe("useMediaQuery", () => {
  it("is true when the query matches", () => {
    const { result } = renderHook(() => useMediaQuery("(min-width: 1024px)"));
    expect(result.current).toBe(true);
  });

  it("is false when it does not", () => {
    setViewportWidth(PHONE_WIDTH);
    const { result } = renderHook(() => useMediaQuery("(min-width: 1024px)"));
    expect(result.current).toBe(false);
  });

  // The window is unknown on the server, even where the query would match.
  it("is null on the server", () => {
    expect(renderToString(createElement(MediaProbe))).toBe("null");
  });
});
