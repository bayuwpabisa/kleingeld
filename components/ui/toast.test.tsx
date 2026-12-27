import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { useToast } from "@/components/ui/toast";
import { renderWithProviders } from "@/test/render-with-providers";

function Triggers({ onUndo = () => {} }: { onUndo?: () => void }) {
  const toast = useToast();
  return (
    <>
      <button onClick={() => toast.show({ message: "Transaksi disimpan" })}>
        Simpan
      </button>
      <button
        onClick={() =>
          toast.show({
            message: "Transaksi dihapus",
            action: { label: "Urungkan", onClick: onUndo },
          })
        }
      >
        Hapus
      </button>
    </>
  );
}

function setup(onUndo?: () => void) {
  jest.useFakeTimers();
  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
  renderWithProviders(<Triggers onUndo={onUndo} />);
  return { user, status: screen.getByRole("status") };
}

function wait(ms: number) {
  act(() => {
    jest.advanceTimersByTime(ms);
  });
}

/**
 * Presses F8 where the focus is. Returns whether the event was cancelled:
 * F8 is the browser's own key when there is no toast to go to.
 */
function pressF8(modifiers: KeyboardEventInit = {}) {
  const target = document.activeElement ?? document.body;
  return !fireEvent.keyDown(target, { key: "F8", ...modifiers });
}

afterEach(() => {
  jest.useRealTimers();
});

describe("Toast", () => {
  it("keeps an empty live region in the page before any toast", () => {
    const { status } = setup();

    expect(status).toBeEmptyDOMElement();
  });

  it("shows the message in the live region and hides it after 4 seconds", async () => {
    const { user, status } = setup();

    await user.click(screen.getByRole("button", { name: "Simpan" }));
    expect(status).toHaveTextContent("Transaksi disimpan");

    wait(3900);
    expect(status).toHaveTextContent("Transaksi disimpan");

    wait(100);
    expect(status).toBeEmptyDOMElement();
  });

  it("stays while hovered and starts counting again after", async () => {
    const { user, status } = setup();

    await user.click(screen.getByRole("button", { name: "Simpan" }));
    await user.hover(screen.getByText("Transaksi disimpan"));
    wait(10_000);
    expect(status).toHaveTextContent("Transaksi disimpan");

    await user.unhover(screen.getByText("Transaksi disimpan"));
    wait(4000);
    expect(status).toBeEmptyDOMElement();
  });

  it("stays while focus is inside it", async () => {
    const { user, status } = setup();

    await user.click(screen.getByRole("button", { name: "Simpan" }));
    act(() => {
      screen.getByRole("button", { name: "Tutup" }).focus();
    });
    wait(10_000);

    expect(status).toHaveTextContent("Transaksi disimpan");
  });

  // WCAG 2.2.1: an action that disappears after 4 seconds cannot be reached
  // in time from the keyboard or a screen reader (audit F4).
  it("keeps a toast with an action until it is closed", async () => {
    const { user, status } = setup();

    await user.click(screen.getByRole("button", { name: "Hapus" }));
    wait(60_000);
    expect(status).toHaveTextContent("Transaksi dihapus");

    await user.click(screen.getByRole("button", { name: "Tutup" }));
    expect(status).toBeEmptyDOMElement();
  });

  // `data-toast` makes the page keep room for the toast (app/globals.css):
  // one that stays covered the focused "Muat lebih banyak" on phones (F4, R2).
  it("marks the shown toast so the page keeps room for it", async () => {
    const { user, status } = setup();
    expect(status.querySelector("[data-toast]")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Hapus" }));

    expect(status.firstElementChild).toHaveAttribute("data-toast");
  });

  it("hides a toast without an action after 4 seconds, also after one with an action", async () => {
    const { user, status } = setup();

    await user.click(screen.getByRole("button", { name: "Hapus" }));
    await user.click(screen.getByRole("button", { name: "Simpan" }));
    wait(4000);

    expect(status).toBeEmptyDOMElement();
  });

  it("runs the action and closes when Urungkan is pressed", async () => {
    const onUndo = jest.fn();
    const { user, status } = setup(onUndo);

    await user.click(screen.getByRole("button", { name: "Hapus" }));
    await user.click(screen.getByRole("button", { name: "Urungkan" }));

    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(status).toBeEmptyDOMElement();
  });

  it("returns focus to where it came from after Urungkan", async () => {
    const { user } = setup();

    await user.click(screen.getByRole("button", { name: "Hapus" }));
    await user.tab();
    expect(screen.getByRole("button", { name: "Urungkan" })).toHaveFocus();

    await user.keyboard("{Enter}");
    expect(screen.getByRole("button", { name: "Hapus" })).toHaveFocus();
  });

  it("closes with the Tutup button", async () => {
    const { user, status } = setup();

    await user.click(screen.getByRole("button", { name: "Simpan" }));
    await user.click(screen.getByRole("button", { name: "Tutup" }));

    expect(status).toBeEmptyDOMElement();
  });

  it("replaces the current toast with a new one", async () => {
    const { user, status } = setup();

    await user.click(screen.getByRole("button", { name: "Simpan" }));
    await user.click(screen.getByRole("button", { name: "Hapus" }));

    expect(status).toHaveTextContent("Transaksi dihapus");
    expect(status).not.toHaveTextContent("Transaksi disimpan");
  });

  it("restarts the timer after a toast closed while hovered", async () => {
    const { user, status } = setup();

    await user.click(screen.getByRole("button", { name: "Simpan" }));
    await user.hover(screen.getByText("Transaksi disimpan"));
    await user.click(screen.getByRole("button", { name: "Tutup" }));

    await user.click(screen.getByRole("button", { name: "Simpan" }));
    wait(4000);
    expect(status).toBeEmptyDOMElement();
  });

  // The toast sits at the end of the page: from the list, Urungkan took 45
  // presses of Tab (audit 21 Nov). F8 goes there in one (Radix's key).
  describe("F8 shortcut", () => {
    it("moves focus to the action, and back after it is used", async () => {
      const { user } = setup();
      await user.click(screen.getByRole("button", { name: "Hapus" }));

      expect(pressF8()).toBe(true);
      expect(screen.getByRole("button", { name: "Urungkan" })).toHaveFocus();

      await user.keyboard("{Enter}");
      expect(screen.getByRole("button", { name: "Hapus" })).toHaveFocus();
    });

    it("moves focus to Tutup on a toast without an action, which then stays", async () => {
      const { user, status } = setup();
      await user.click(screen.getByRole("button", { name: "Simpan" }));

      expect(pressF8()).toBe(true);
      expect(screen.getByRole("button", { name: "Tutup" })).toHaveFocus();
      wait(10_000);
      expect(status).toHaveTextContent("Transaksi disimpan");
    });

    it("leaves F8 to the browser when there is no toast", async () => {
      const { user } = setup();
      await user.click(screen.getByRole("button", { name: "Simpan" }));
      await user.click(screen.getByRole("button", { name: "Tutup" }));
      act(() => screen.getByRole("button", { name: "Hapus" }).focus());

      expect(pressF8()).toBe(false);
      expect(screen.getByRole("button", { name: "Hapus" })).toHaveFocus();
    });

    it.each(["shiftKey", "ctrlKey", "altKey", "metaKey"])(
      "ignores F8 with %s",
      async (modifier) => {
        const { user } = setup();
        await user.click(screen.getByRole("button", { name: "Hapus" }));

        expect(pressF8({ [modifier]: true })).toBe(false);
        expect(screen.getByRole("button", { name: "Hapus" })).toHaveFocus();
      },
    );

    it("closes with Escape from inside and returns focus", async () => {
      const onUndo = jest.fn();
      const { user, status } = setup(onUndo);
      await user.click(screen.getByRole("button", { name: "Hapus" }));
      pressF8();

      await user.keyboard("{Escape}");

      expect(status).toBeEmptyDOMElement();
      expect(onUndo).not.toHaveBeenCalled();
      expect(screen.getByRole("button", { name: "Hapus" })).toHaveFocus();
    });

    // Moving inside the toast must not change where the focus goes back to:
    // Urungkan leaves the page with the toast.
    it("returns focus to the page after moving from Urungkan to Tutup", async () => {
      const { user, status } = setup();
      await user.click(screen.getByRole("button", { name: "Hapus" }));
      pressF8();
      await user.tab();
      expect(screen.getByRole("button", { name: "Tutup" })).toHaveFocus();

      await user.keyboard("{Escape}");

      expect(status).toBeEmptyDOMElement();
      expect(screen.getByRole("button", { name: "Hapus" })).toHaveFocus();
    });

    it("stays on Escape pressed outside it", async () => {
      const { user, status } = setup();
      await user.click(screen.getByRole("button", { name: "Hapus" }));

      await user.keyboard("{Escape}");

      expect(status).toHaveTextContent("Transaksi dihapus");
    });

    it("names the key: on its target, on the area, and as a hint beside an action", async () => {
      const { user, status } = setup();
      expect(status).toHaveAccessibleName("Notifikasi (F8)");

      await user.click(screen.getByRole("button", { name: "Hapus" }));
      expect(screen.getByRole("button", { name: "Urungkan" })).toHaveAttribute(
        "aria-keyshortcuts",
        "F8",
      );
      expect(screen.getByRole("button", { name: "Tutup" })).not.toHaveAttribute(
        "aria-keyshortcuts",
      );
      // Read once, as the action's shortcut, not as part of the message.
      expect(status.querySelector("kbd")).toHaveTextContent("F8");
      expect(status.querySelector("kbd")).toHaveAttribute(
        "aria-hidden",
        "true",
      );

      await user.click(screen.getByRole("button", { name: "Simpan" }));
      expect(screen.getByRole("button", { name: "Tutup" })).toHaveAttribute(
        "aria-keyshortcuts",
        "F8",
      );
      expect(status.querySelector("kbd")).toBeNull();
    });
  });

  it("has no axe violations while shown", async () => {
    const { user } = setup();

    await user.click(screen.getByRole("button", { name: "Hapus" }));
    jest.useRealTimers();

    expect(await axe(document.body)).toHaveNoViolations();
  });

  it("throws a clear error outside the app providers", () => {
    const spy = jest.spyOn(console, "error").mockImplementation(() => {});

    expect(() => render(<Triggers />)).toThrow(/Provider/);
    spy.mockRestore();
  });
});
