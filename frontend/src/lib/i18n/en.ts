import type { Dictionary } from "./fr";
import { plural } from "./plural";

const n = plural("en");

export const en: Dictionary = {
  nav: {
    home: "Home",
    review: "To review",
    messages: "Messages",
    quotes: "Quotes",
    prices: "Prices",
    main: "Main menu",
  },
  settings: {
    title: "Settings",
    language: "Language",
    darkTheme: "Dark theme",
    lightTheme: "Light theme",
    logout: "Log out",
  },
  common: {
    loading: "Loading…",
    retry: "Try again",
    loadFailed: "Can't show this page",
  },
  errors: {
    network: "Can't reach the server. Check your internet and try again.",
    unknown: "That didn't work. Try again.",
    alreadyReviewed: "This reply was already handled. Reload the page.",
    totalMismatch: "The message doesn't have the right total. Fix it before you send.",
  },
  quote: {
    title: "Quote",
    total: "Total",
    priceFor: (name) => `Price for ${name}`,
    unitPrice: (quantity, price) => `${quantity} at ${price}`,
    oldTotal: "Old total",
    status: {
      pending: "Waiting",
      approved: "Sent by you",
      auto_sent: "Sent",
      rejected: "Rejected",
    },
  },
  home: {
    held: (count) =>
      n(count, {
        one: `${count} reply is waiting for you`,
        other: `${count} replies are waiting for you`,
      }),
    nothingHeld: "Nothing is waiting for you",
    open: "See the replies",
    sentToday: (count) =>
      n(count, { one: `${count} quote`, other: `${count} quotes` }) + " sent today",
    confirmedToday: (count) =>
      n(count, { one: `${count} order`, other: `${count} orders` }) + " confirmed today",
  },
  review: {
    queue: "Waiting replies",
    noPrice: "No price",
    clientMessage: "Client's message",
    reason: {
      low_confidence: "The agent isn't sure about this reply. Check it before you send.",
      rate_limited: "This client sent many messages in a short time. The agent left this one to you.",
      unknown: "This reply is waiting for your OK.",
    },
    reply: "Your WhatsApp reply",
    sendQuote: "Send quote",
    sendReply: "Send reply",
    sending: "Sending…",
    reject: "Reject",
    confirmReject: "Reject this reply? The client will get nothing.",
    missingPrice: "Put a price on every line.",
    missingTotal: (total) => `Write the total of ${total} in the message to send it.`,
    emptyMessage: "Write a message to send it.",
    sentTo: (name) => `Sent to ${name}`,
    rejected: (name) => `Reply to ${name} rejected`,
    emptyTitle: "All done",
    emptyBody: "When the agent isn't sure about a reply, it waits here before it goes out.",
  },
};
