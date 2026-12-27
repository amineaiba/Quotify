import type { Dictionary } from "./fr";
import { plural } from "./plural";

const n = plural("ar");

export const ar: Dictionary = {
  nav: {
    home: "الرئيسية",
    review: "للمراجعة",
    messages: "الرسائل",
    quotes: "العروض",
    prices: "الأسعار",
    main: "القائمة الرئيسية",
  },
  settings: {
    title: "الإعدادات",
    language: "اللغة",
    darkTheme: "الوضع الداكن",
    lightTheme: "الوضع الفاتح",
    logout: "تسجيل الخروج",
  },
  common: {
    loading: "جارٍ التحميل…",
    retry: "أعد المحاولة",
    loadFailed: "تعذّر عرض هذه الصفحة",
  },
  errors: {
    network: "لا يوجد اتصال بالخادم. تحقّق من الإنترنت وأعد المحاولة.",
    unknown: "لم تنجح العملية. أعد المحاولة.",
    alreadyReviewed: "تمت معالجة هذا الرد من قبل. أعد تحميل الصفحة.",
    totalMismatch: "الرسالة لا تحتوي على المجموع الصحيح. صحّحها قبل الإرسال.",
  },
  quote: {
    title: "عرض سعر",
    total: "المجموع",
    priceFor: (name) => `سعر ${name}`,
    unitPrice: (quantity, price) => `${quantity} بسعر ${price}`,
    oldTotal: "المجموع السابق",
    status: {
      pending: "في الانتظار",
      approved: "أرسلته أنت",
      auto_sent: "تم الإرسال",
      rejected: "مرفوض",
    },
  },
  home: {
    held: (count) =>
      n(count, {
        one: "رد واحد ينتظر موافقتك",
        two: "ردّان ينتظران موافقتك",
        few: `${count} ردود تنتظر موافقتك`,
        many: `${count} ردًّا ينتظر موافقتك`,
        other: `${count} رد ينتظر موافقتك`,
      }),
    nothingHeld: "لا شيء ينتظر موافقتك",
    open: "عرض الردود",
    sentToday: (count) =>
      n(count, {
        zero: "لم يُرسل أي عرض اليوم",
        one: "أُرسل عرض واحد اليوم",
        two: "أُرسل عرضان اليوم",
        few: `أُرسلت ${count} عروض اليوم`,
        many: `أُرسل ${count} عرضًا اليوم`,
        other: `أُرسل ${count} عرض اليوم`,
      }),
    confirmedToday: (count) =>
      n(count, {
        zero: "لم تُؤكَّد أي طلبية اليوم",
        one: "تأكدت طلبية واحدة اليوم",
        two: "تأكدت طلبيتان اليوم",
        few: `تأكدت ${count} طلبيات اليوم`,
        many: `تأكدت ${count} طلبية اليوم`,
        other: `تأكدت ${count} طلبية اليوم`,
      }),
  },
  review: {
    queue: "ردود في الانتظار",
    noPrice: "بدون سعر",
    clientMessage: "رسالة الزبون",
    reason: {
      low_confidence: "المساعد غير متأكد من هذا الرد. راجعه قبل الإرسال.",
      rate_limited: "أرسل هذا الزبون رسائل كثيرة في وقت قصير، فترك المساعد الرد لك.",
      unknown: "هذا الرد ينتظر موافقتك.",
    },
    reply: "ردّك على واتساب",
    sendQuote: "إرسال العرض",
    sendReply: "إرسال الرد",
    sending: "جارٍ الإرسال…",
    reject: "رفض",
    confirmReject: "هل ترفض هذا الرد؟ لن يصل أي شيء إلى الزبون.",
    missingPrice: "ضع سعرًا لكل سطر.",
    missingTotal: (total) => `اكتب المجموع ${total} في الرسالة لتتمكن من إرسالها.`,
    emptyMessage: "اكتب رسالة لتتمكن من إرسالها.",
    sentTo: (name) => `تم الإرسال إلى ${name}`,
    rejected: (name) => `تم رفض الرد على ${name}`,
    emptyTitle: "لا شيء للمراجعة",
    emptyBody: "عندما لا يكون المساعد متأكدًا من رد، ينتظر هنا قبل إرساله.",
  },
};
