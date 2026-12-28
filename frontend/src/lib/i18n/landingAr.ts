import type { LandingText } from "./landingFr";

export const landingAr: LandingText = {
  signIn: "تسجيل الدخول",
  tryIt: "جرّب Quotify",
  heroTitle: "زبائنك يسألون عن السعر على واتساب. Quotify يرد بأسعارك أنت.",
  heroBody:
    "يقرأ الرسالة، ويحسب من قائمة أسعارك، ويرسل عرض السعر. وعندما توقفه قاعدة أمان، ينتظر موافقتك.",
  chooseBusiness: "اختر نشاطًا",
  fromClient: "زبون على واتساب",
  business: {
    print: {
      name: "مطبعة",
      message: "سلام، شحال *500 فلاير* A5 و*200 بطاقة زيارة*؟",
      main: { name: "فلاير A5", unit: "قطعة" },
      extra: { name: "بطاقات زيارة", unit: "قطعة" },
    },
    cleaning: {
      name: "تنظيف",
      message: "السلام عليكم، شحال *12 زيارة* لتنظيف المكتب والزجاج *مرتين*؟",
      main: { name: "تنظيف مكتب", unit: "زيارة" },
      extra: { name: "غسل الزجاج", unit: "زيارة" },
    },
    car: {
      name: "كراء سيارات",
      message: "سلام، نحب كليو *4 أيام* مع كرسي أطفال *4 أيام*، شحال؟",
      main: { name: "رونو كليو", unit: "أيام" },
      extra: { name: "كرسي أطفال", unit: "أيام" },
    },
    catering: {
      name: "إطعام",
      message: "السلام عليكم، نحتاج *80 وجبة غداء* و*80 مشروبًا* ليوم الخميس. كم السعر؟",
      main: { name: "وجبة غداء كاملة", unit: "وجبة" },
      extra: { name: "مشروب", unit: "قطعة" },
    },
  },
  pricesTitle: "السعر من قائمتك، وليس من الذكاء الاصطناعي.",
  pricesBody:
    "تضع سعرًا لكل منتج أو خدمة، وسعرًا أقل للكميات الكبيرة. Quotify يجد السطر المناسب ويقوم بالحساب.",
  fromQuantity: (quantity) => `ابتداءً من ${quantity}`,
  applied: (quantity) => `الزبون يطلب ${quantity}`,
  heldTitle: "الكلمة الأخيرة لك.",
  heldBody:
    "عند طلب خصم أو توصيل أو مبلغ يتجاوز حدّك، لا يرسل شيئًا. تقرأ الطلب، وتصحّح السعر، والرسالة تتغيّر معه.",
  heldHint: "جرّب: غيّر سعرًا في العرض.",
  heldMessage: "سلام، 150 وجبة غداء مع التوصيل يوم الخميس، تديرولنا سعر؟",
  heldLunch: { name: "وجبة غداء كاملة", unit: "وجبة" },
  heldDelivery: { name: "التوصيل", unit: "رحلة" },
  heldReply: (lunch, delivery, total) =>
    `السلام عليكم، هذا عرض السعر.\n150 وجبة غداء: ${lunch}\nالتوصيل: ${delivery}\nالمجموع: ${total}`,
  closingTitle: "أسعارك في رأسك. ضعها في Quotify.",
  closingBody: "أضف منتجاتك وخدماتك وأسعارها من هاتفك.",
};
