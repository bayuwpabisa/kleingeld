import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { useState } from "react";

import {
  CATEGORY_ICONS,
  type CategoryIconName,
} from "@/schemas/category-icons";

import { CategoryIconPicker } from "./category-icon-picker";

function Picker({
  initial,
  error,
}: {
  initial: CategoryIconName | null;
  error?: string;
}) {
  const [value, setValue] = useState(initial);
  return (
    <CategoryIconPicker
      name="icon"
      value={value}
      onChange={setValue}
      error={error}
    />
  );
}

const group = () => screen.getByRole("group", { name: "Ikon" });

describe("CategoryIconPicker", () => {
  it("offers every curated icon as a radio named by its label", () => {
    render(<Picker initial="house" />);

    const radios = screen.getAllByRole("radio");
    expect(radios.map((radio) => radio.getAttribute("aria-label"))).toEqual(
      CATEGORY_ICONS.map((icon) => icon.label),
    );
    expect(screen.getByRole("radio", { name: "Rumah" })).toBeChecked();
    expect(group()).toHaveAccessibleDescription("Dipilih: Rumah");
  });

  it("picks an icon by click and by arrow key", async () => {
    render(<Picker initial="house" />);

    await userEvent.click(screen.getByRole("radio", { name: "Mobil" }));
    expect(screen.getByRole("radio", { name: "Mobil" })).toBeChecked();
    expect(screen.getByText("Dipilih: Mobil")).toBeInTheDocument();

    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "Bensin" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Bensin" })).toHaveFocus();
    expect(screen.getByText("Dipilih: Bensin")).toBeInTheDocument();
  });

  it("says an old icon stays until another one is picked", () => {
    render(<Picker initial={null} />);

    expect(
      screen.getAllByRole("radio").filter((radio) => radio.matches(":checked")),
    ).toStrictEqual([]);
    expect(
      screen.getByText(
        "Ikon lama tetap dipakai sampai kamu memilih yang lain.",
      ),
    ).toBeInTheDocument();
  });

  it("shows an error under the icons", () => {
    render(<Picker initial={null} error="Pilih ikon" />);
    expect(group()).toHaveAccessibleDescription(/Pilih ikon/);
  });

  it("has no axe violations", async () => {
    const { container } = render(<Picker initial="house" />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
