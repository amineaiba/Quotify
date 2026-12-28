import type { LandingText } from "./landingFr";

export const landingEn: LandingText = {
  signIn: "Sign in",
  tryIt: "Try Quotify",
  heroTitle: "Your clients ask for a price on WhatsApp. Quotify answers with yours.",
  heroBody:
    "It reads the message, works out the price from your price list and sends the quote. When a rule holds a reply, it waits for your OK.",
  chooseBusiness: "Choose a business",
  fromClient: "A client, on WhatsApp",
  business: {
    print: {
      name: "Print shop",
      message: "Hi, how much for *500 flyers* in A5 and *200 business cards*?",
      main: { name: "A5 flyers", unit: "pieces" },
      extra: { name: "Business cards", unit: "pieces" },
    },
    cleaning: {
      name: "Cleaning",
      message: "Hello, how much for *12 office visits* and the windows *twice*?",
      main: { name: "Office cleaning", unit: "visits" },
      extra: { name: "Window cleaning", unit: "visits" },
    },
    car: {
      name: "Car rental",
      message: "Hi, I need a Clio for *4 days* and a baby seat for *4 days*. How much?",
      main: { name: "Renault Clio", unit: "days" },
      extra: { name: "Baby seat", unit: "days" },
    },
    catering: {
      name: "Catering",
      message: "Hello, I need *80 lunches* and *80 drinks* for Thursday. How much?",
      main: { name: "Full lunch", unit: "meals" },
      extra: { name: "Drink", unit: "pieces" },
    },
  },
  pricesTitle: "The price comes from your list, not from the AI.",
  pricesBody:
    "You set a price for each item, and a lower one for large quantities. Quotify finds the right line and does the math.",
  fromQuantity: (quantity) => `From ${quantity}`,
  applied: (quantity) => `The client asks for ${quantity}`,
  heldTitle: "You have the last word.",
  heldBody:
    "When a client asks for a discount, delivery, or a total above your limit, nothing goes out. You read the request, edit the price, and the message follows.",
  heldHint: "Try it: change a price on the quote.",
  heldMessage: "Hi, 150 lunches delivered on Thursday, can you do me a better price?",
  heldLunch: { name: "Full lunch", unit: "meals" },
  heldDelivery: { name: "Delivery", unit: "trip" },
  heldReply: (lunch, delivery, total) =>
    `Hello, here is your quote.\n150 lunches: ${lunch}\nDelivery: ${delivery}\nTotal: ${total}`,
  closingTitle: "Your prices are in your head. Put them in Quotify.",
  closingBody: "Add your items and their prices from your phone.",
};
