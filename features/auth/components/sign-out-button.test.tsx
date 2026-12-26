import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Activity } from "react";
import { ApiError } from "@/lib/api/client";
import { authClient } from "@/lib/auth-client";
import { makeQueryClient } from "@/lib/query-client";
import { replacePage } from "@/lib/replace-page";
import { makeStore } from "@/lib/store/store";
import { showToast } from "@/lib/store/toast-slice";
import { renderWithProviders } from "@/test/render-with-providers";
import { SignOutButton } from "./sign-out-button";

jest.mock("@/lib/auth-client", () => ({
  authClient: { signOut: jest.fn() },
}));
jest.mock("@/lib/replace-page", () => ({ replacePage: jest.fn() }));

const signOut = jest.mocked(authClient.signOut);
type Result = Awaited<ReturnType<typeof signOut>>;

afterEach(() => jest.clearAllMocks());

function renderButton() {
  renderWithProviders(<SignOutButton />);
  return screen.getByRole("button", { name: "Keluar" });
}

describe("SignOutButton", () => {
  // A full page load, not the router: Next keeps the pages it leaves in the
  // DOM (<Activity>), with the name and email of the user who just left.
  it.each(["button", "nav"] as const)(
    "signs out and leaves for the landing page with a full page load (%s)",
    async (appearance) => {
      signOut.mockResolvedValue({ data: {}, error: null } as unknown as Result);
      renderWithProviders(<SignOutButton appearance={appearance} />);
      const button = screen.getByRole("button", { name: "Keluar" });

      await userEvent.click(button);

      expect(signOut).toHaveBeenCalledTimes(1);
      expect(replacePage).toHaveBeenCalledTimes(1);
      expect(replacePage).toHaveBeenCalledWith("/");
      // Busy until the browser shows the next page.
      expect(button).toBeDisabled();
    },
  );

  it("forgets the signed-in user's data, so the next user never sees it", async () => {
    signOut.mockResolvedValue({ data: {}, error: null } as unknown as Result);
    const { queryClient } = renderWithProviders(<SignOutButton />);
    queryClient.setQueryData(["transactions", "list"], { total: 3 });

    await userEvent.click(screen.getByRole("button", { name: "Keluar" }));

    expect(queryClient.getQueryData(["transactions", "list"])).toBeUndefined();
  });

  // A toast with an action stays until it is closed; its Urungkan belongs to
  // the user who just left.
  it("closes the signed-in user's toast", async () => {
    signOut.mockResolvedValue({ data: {}, error: null } as unknown as Result);
    const { store } = renderWithProviders(<SignOutButton />);
    act(() => {
      store.dispatch(
        showToast({
          message: "Transaksi dihapus",
          action: { label: "Urungkan", onClick: () => {} },
        }),
      );
    });
    expect(screen.getByRole("status")).toHaveTextContent("Transaksi dihapus");

    await userEvent.click(screen.getByRole("button", { name: "Keluar" }));

    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("stays put and says so when signing out fails", async () => {
    signOut.mockResolvedValue({
      data: null,
      error: { status: 500, statusText: "Error" },
    } as unknown as Result);

    const button = renderButton();
    await userEvent.click(button);

    expect(await screen.findByText(/Gagal keluar/)).toBeInTheDocument();
    expect(button).toBeEnabled();
    expect(replacePage).not.toHaveBeenCalled();
  });

  // Without a connection the auth client throws instead of answering with an
  // error.
  it("stays put and says so when the network is down", async () => {
    signOut.mockRejectedValue(new TypeError("Failed to fetch"));

    const button = renderButton();
    await userEvent.click(button);

    expect(
      await screen.findByText(/Gagal keluar/, undefined, { timeout: 1000 }),
    ).toBeInTheDocument();
    expect(button).toBeEnabled();
    expect(replacePage).not.toHaveBeenCalled();
  });

  // The page being left still works until the next one arrives. A 401 for a
  // request that was under way would send the browser to /login instead.
  it("ignores the answer to a request that was under way", async () => {
    signOut.mockResolvedValue({ data: {}, error: null } as unknown as Result);
    const store = makeStore();
    const onUnauthorized = jest.fn();
    const queryClient = makeQueryClient({
      dispatch: store.dispatch,
      onUnauthorized,
    });
    let answer: (error: ApiError) => void = () => {};
    const request = queryClient.prefetchQuery({
      queryKey: ["transactions", "list"],
      queryFn: () =>
        new Promise<never>((_, reject) => {
          answer = reject;
        }),
    });
    renderWithProviders(<SignOutButton />, { store, queryClient });

    await userEvent.click(screen.getByRole("button", { name: "Keluar" }));
    answer(
      new ApiError({
        status: 401,
        code: "unauthorized",
        message: "Belum masuk",
      }),
    );
    await request;

    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  // DESIGN.md › States: busy = disabled + spinner, also for the sidebar item.
  it("shows a spinner instead of its icon while signing out from the sidebar", async () => {
    signOut.mockReturnValue(new Promise(() => {}));
    renderWithProviders(<SignOutButton appearance="nav" />);
    const button = screen.getByRole("button", { name: "Keluar" });
    expect(button.querySelector(".animate-spin")).toBeNull();

    await userEvent.click(button);

    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button.querySelector(".animate-spin")).not.toBeNull();
    expect(button.querySelector(".lucide-log-out")).toBeNull();
  });

  // With cacheComponents, Next hides a page it leaves (<Activity>) and keeps
  // its state: the button stayed busy when the user signed in again.
  it.each(["button", "nav"] as const)(
    "is ready again when its page comes back after signing out (%s)",
    async (appearance) => {
      signOut.mockResolvedValue({ data: {}, error: null } as unknown as Result);
      const page = (mode: "visible" | "hidden") => (
        <Activity mode={mode}>
          <SignOutButton appearance={appearance} />
        </Activity>
      );
      const { rerender } = renderWithProviders(page("visible"));

      await userEvent.click(screen.getByRole("button", { name: "Keluar" }));
      // Busy until the next page replaces this one.
      expect(screen.getByRole("button", { name: "Keluar" })).toBeDisabled();

      rerender(page("hidden"));
      rerender(page("visible"));

      const button = screen.getByRole("button", { name: "Keluar" });
      expect(button).toBeEnabled();
      expect(button).not.toHaveAttribute("aria-busy");
    },
  );
});
