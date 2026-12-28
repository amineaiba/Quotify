export const landingFr = {
  signIn: "Se connecter",
  tryIt: "Essayer Quotify",
  heroTitle: "Vos clients demandent un prix sur WhatsApp. Quotify répond avec le vôtre.",
  heroBody:
    "Il lit le message, calcule avec votre liste de prix et envoie le devis. Quand une règle retient une réponse, elle attend votre accord.",
  chooseBusiness: "Choisissez une activité",
  fromClient: "Un client, sur WhatsApp",
  business: {
    print: {
      name: "Imprimerie",
      message: "Salam, chhal *500 flyers* A5 w\u00a0*200 cartes de visite* ?",
      main: { name: "Flyers A5", unit: "pièces" },
      extra: { name: "Cartes de visite", unit: "pièces" },
    },
    cleaning: {
      name: "Nettoyage",
      message: "Bonjour, combien pour *12 passages* au bureau et les vitres *2 fois* ?",
      main: { name: "Ménage de bureau", unit: "passages" },
      extra: { name: "Lavage des vitres", unit: "passages" },
    },
    car: {
      name: "Location",
      message: "Salam, n7eb Clio *4 jours* avec un siège bébé *4 jours*, chhal ?",
      main: { name: "Renault Clio", unit: "jours" },
      extra: { name: "Siège bébé", unit: "jours" },
    },
    catering: {
      name: "Traiteur",
      message: "Bonjour, il me faut *80 déjeuners* et *80 boissons* pour jeudi. Quel prix ?",
      main: { name: "Déjeuner complet", unit: "repas" },
      extra: { name: "Boisson", unit: "pièces" },
    },
  },
  pricesTitle: "Le prix vient de votre liste, pas de l'IA.",
  pricesBody:
    "Vous donnez un prix à chaque article, et un prix plus bas pour les grandes quantités. Quotify trouve la bonne ligne et fait le calcul.",
  fromQuantity: (quantity: string) => `À partir de ${quantity}`,
  applied: (quantity: string) => `Le client en demande ${quantity}`,
  heldTitle: "Vous gardez le dernier mot.",
  heldBody:
    "Remise, livraison ou montant au-dessus de votre limite : rien ne part sans vous. Vous lisez la demande, vous corrigez le prix, et le message suit.",
  heldHint: "Essayez : changez un prix sur le devis.",
  heldMessage: "Salam, 150 déjeuners livrés jeudi, vous me faites un prix ?",
  heldLunch: { name: "Déjeuner complet", unit: "repas" },
  heldDelivery: { name: "Livraison", unit: "trajet" },
  heldReply: (lunch: string, delivery: string, total: string) =>
    `Bonjour, voici votre devis.\n150 déjeuners : ${lunch}\nLivraison : ${delivery}\nTotal : ${total}`,
  closingTitle: "Vos prix sont dans votre tête. Mettez-les dans Quotify.",
  closingBody: "Ajoutez vos articles et leurs prix depuis votre téléphone.",
};

export type LandingText = typeof landingFr;
