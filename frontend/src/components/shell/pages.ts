/** Dashboard pages: route, name in the dictionary, and icon path. */
export const PAGES = [
  { to: "/home", key: "home", icon: "M3 11l9-7 9 7v9h-6v-6H9v6H3z" },
  { to: "/review", key: "review", icon: "M4 12.5l5 5L20 6.5" },
  { to: "/inbox", key: "messages", icon: "M4 5h16v11H10l-5 4v-4H4z" },
  { to: "/quotes", key: "quotes", icon: "M6 3h9l4 4v14H6zM9 11h7M9 15h7" },
  // Large screens only: phones reach it through the tabs under Quotes.
  { to: "/orders", key: "orders", icon: "M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8" },
  { to: "/catalog", key: "prices", icon: "M4 4h8l8 8-8 8-8-8zM8 8h.01" },
  // Not in the phone bar: phones open it from the top of the page.
  {
    to: "/settings",
    key: "settings",
    icon: "M4 8h9M19 8h1M4 16h1M11 16h9M16 5.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5M8 13.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5",
  },
] as const;
