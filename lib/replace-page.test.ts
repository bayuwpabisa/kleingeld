import { replacePage } from "./replace-page";

// jsdom only follows a change of the hash, which is enough to tell `replace`
// from `assign`: the second one would add a history entry.
describe("replacePage", () => {
  it("opens the page in place of the current history entry", () => {
    const entries = window.history.length;

    replacePage("/#keluar");

    expect(window.location.hash).toBe("#keluar");
    expect(window.history.length).toBe(entries);
  });
});
