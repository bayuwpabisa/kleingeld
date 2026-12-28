import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { authClient } from "@/lib/auth-client";
import { renderWithProviders } from "@/test/render-with-providers";
import { setUrl } from "@/test/url-navigation";
import { SignInOptionsFromUrl } from "./sign-in-options-from-url";

// The URL hooks read jsdom's location; the demo button only needs a router
// once it is clicked, which these tests do not do.
jest.mock("next/navigation", () => ({
  ...jest.requireActual<typeof import("@/test/url-navigation")>(
    "@/test/url-navigation",
  ),
  useRouter: jest.fn(),
}));
jest.mock("@/lib/auth-client", () => ({
  authClient: {
    signIn: { social: jest.fn(), demo: jest.fn() },
  },
}));

const social = jest.mocked(authClient.signIn.social);

type SocialResult = Awaited<ReturnType<typeof social>>;
// On success the browser leaves for the provider.
const leaving: SocialResult = {
  data: { redirect: true, url: "https://accounts.google.com/" },
  error: null,
};

async function signInWithGoogle() {
  social.mockResolvedValue(leaving);
  await userEvent.click(
    screen.getByRole("button", { name: "Lanjut dengan Google" }),
  );
}

function renderAt(url: string) {
  setUrl(url);
  renderWithProviders(<SignInOptionsFromUrl providers={["google"]} />);
}

afterEach(() => {
  setUrl("/");
  jest.clearAllMocks();
});

describe("SignInOptionsFromUrl", () => {
  it("comes back to the page in ?next= after signing in", async () => {
    renderAt("/login?next=/budgets");

    await signInWithGoogle();

    expect(social).toHaveBeenCalledWith(
      expect.objectContaining({ callbackURL: "/budgets" }),
    );
  });

  // An open redirect: "//host" is another site to the browser.
  it("goes to the dashboard when ?next= points to another site", async () => {
    renderAt("/login?next=//situs-lain.example");

    await signInWithGoogle();

    expect(social).toHaveBeenCalledWith(
      expect.objectContaining({ callbackURL: "/dashboard" }),
    );
  });

  it("says so when the sign-in came back with ?error=", () => {
    renderAt("/login?error=OAuthCallback");

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Gagal masuk. Coba lagi, atau pakai akun demo.",
    );
  });

  it("shows no message and goes to the dashboard without parameters", async () => {
    renderAt("/login");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await signInWithGoogle();

    expect(social).toHaveBeenCalledWith(
      expect.objectContaining({ callbackURL: "/dashboard" }),
    );
  });
});
