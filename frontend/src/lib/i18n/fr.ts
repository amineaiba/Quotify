import { plural } from "./plural";

const n = plural("fr");

export const fr = {
  nav: {
    home: "Accueil",
    review: "À valider",
    messages: "Messages",
    quotes: "Devis",
    prices: "Tarifs",
    main: "Menu principal",
  },
  settings: {
    title: "Réglages",
    language: "Langue",
    darkTheme: "Thème sombre",
    lightTheme: "Thème clair",
    logout: "Se déconnecter",
  },
  common: {
    loading: "Chargement…",
    retry: "Réessayer",
    loadFailed: "Impossible d'afficher cette page",
  },
  errors: {
    network: "Pas de connexion au serveur. Vérifiez internet et réessayez.",
    unknown: "Ça n'a pas marché. Réessayez.",
    alreadyReviewed: "Cette réponse a déjà été traitée. Rechargez la page.",
    totalMismatch: "Le message ne contient pas le bon total. Corrigez-le avant l'envoi.",
  },
  quote: {
    title: "Devis",
    total: "Total",
    priceFor: (name: string) => `Prix pour ${name}`,
    unitPrice: (quantity: string, price: string) => `${quantity} à ${price}`,
    oldTotal: "Ancien total",
    status: {
      pending: "En attente",
      approved: "Envoyé par vous",
      auto_sent: "Envoyé",
      rejected: "Refusé",
    },
  },
  home: {
    held: (count: number) =>
      n(count, {
        one: `${count} réponse attend votre accord`,
        other: `${count} réponses attendent votre accord`,
      }),
    nothingHeld: "Rien n'attend votre accord",
    open: "Voir les réponses",
    sentToday: (count: number) =>
      n(count, { one: `${count} devis envoyé`, other: `${count} devis envoyés` }) + " aujourd'hui",
    confirmedToday: (count: number) =>
      n(count, { one: `${count} commande confirmée`, other: `${count} commandes confirmées` }) +
      " aujourd'hui",
  },
  review: {
    queue: "Réponses en attente",
    noPrice: "Sans prix",
    clientMessage: "Message du client",
    reason: {
      low_confidence: "L'agent n'est pas sûr de cette réponse. Vérifiez-la avant l'envoi.",
      rate_limited:
        "Ce client a envoyé beaucoup de messages en peu de temps. L'agent vous laisse la main.",
      unknown: "Cette réponse attend votre accord.",
    },
    reply: "Votre réponse sur WhatsApp",
    sendQuote: "Envoyer le devis",
    sendReply: "Envoyer la réponse",
    sending: "Envoi…",
    reject: "Refuser",
    confirmReject: "Refuser cette réponse ? Le client ne recevra rien.",
    missingPrice: "Mettez un prix sur chaque ligne.",
    missingTotal: (total: string) => `Écrivez le total de ${total} dans le message pour l'envoyer.`,
    emptyMessage: "Écrivez un message pour l'envoyer.",
    sentTo: (name: string) => `Envoyé à ${name}`,
    rejected: (name: string) => `Réponse à ${name} refusée`,
    emptyTitle: "Tout est validé",
    emptyBody: "Quand l'agent n'est pas sûr d'une réponse, elle attend ici avant de partir.",
  },
};

/** Every language must have exactly these keys. */
export type Dictionary = typeof fr;
