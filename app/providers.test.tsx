import { z } from "zod";

import "./providers";

describe("Providers module", () => {
  it("turns off Zod's compiled parser, whose eval check the CSP blocks", () => {
    expect(z.config().jitless).toBe(true);
  });
});
