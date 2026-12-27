/** Dashboard pages: route, name in the dictionary, and icon path. */
export const PAGES = [
  { to: "/home", key: "home", icon: "M3 11l9-7 9 7v9h-6v-6H9v6H3z" },
  { to: "/review", key: "review", icon: "M4 12.5l5 5L20 6.5" },
  { to: "/inbox", key: "messages", icon: "M4 5h16v11H10l-5 4v-4H4z" },
  { to: "/quotes", key: "quotes", icon: "M6 3h9l4 4v14H6zM9 11h7M9 15h7" },
  { to: "/catalog", key: "prices", icon: "M4 4h8l8 8-8 8-8-8zM8 8h.01" },
] as const;
