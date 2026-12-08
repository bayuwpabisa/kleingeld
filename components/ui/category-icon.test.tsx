import { render } from "@testing-library/react";

import { CATEGORY_ICON_NAMES } from "@/schemas/category-icons";

import { CategoryIcon } from "./category-icon";

describe("CategoryIcon", () => {
  it("draws the icon named by the category, hidden from screen readers", () => {
    const { container } = render(<CategoryIcon name="utensils" />);
    const svg = container.querySelector("svg");
    expect(svg).toHaveAttribute("data-icon", "utensils");
    expect(svg).toHaveAttribute("aria-hidden", "true");
  });

  it.each(CATEGORY_ICON_NAMES)("draws the curated icon %s", (name) => {
    const { container } = render(<CategoryIcon name={name} />);
    expect(container.querySelector("svg")).toHaveAttribute("data-icon", name);
  });

  it("falls back to a tag for an unknown name", () => {
    const { container } = render(<CategoryIcon name="rocket-ship" />);
    expect(container.querySelector("svg")).toHaveAttribute("data-icon", "tag");
  });
});
