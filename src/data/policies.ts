export interface FAQGroup {
  id: string;
  title: string;
  items: {
    question: string;
    answer: string;
  }[];
}

export const FAQ_GROUPS: FAQGroup[] = [
  {
    id: "shopping-care",
    title: "Shopping & Care Information",
    items: [
      {
        question: "Are all fish & shrimp farm-conditioned before dispatch?",
        answer:
          "Yes! Every live fish, shrimp, snail, and crayfish at THE MYSTERY & BEAUTY OF THE OCEAN (MBO) undergoes a 48-hour quarantine and fasting/purging cycle at our Kanchrapara facility before packing. This keeps ammonia levels near zero during transit.",
      },
      {
        question: "How should I acclimatize my livestock upon arrival?",
        answer:
          "Float the sealed oxygen bag in your aquarium for 15–20 minutes to equalize temperature. Then open the bag into a clean bucket and slowly drip or add small cups of tank water over 30–40 minutes before netting the livestock into your aquarium. Never pour bag water into your tank.",
      },
      {
        question: "Can I visit your physical store in Kanchrapara?",
        answer:
          "Yes! You are welcome at Milannagar, Rathtala, Kanchrapara, Pin - 743145 (Mon–Sun, 10:00 AM – 8:30 PM). Call or WhatsApp +91 8240087372 before visiting for rare livestock availability.",
      },
      {
        question: "Do you supply bulk orders for pet shops and breeders?",
        answer:
          "Yes, MBO handles both Retail and Wholesale orders pan-India. Visit our Wholesale Order page or message +91 8240087372 on WhatsApp for weekly stocklists and breeder rates.",
      },
    ],
  },
  {
    id: "payment-delivery",
    title: "Payment & Chargeable Delivery",
    items: [
      {
        question: "Why are delivery charges informed over a phone call?",
        answer:
          "We pack every aquarium order carefully using oxygenated thermocol boxes and custom cushioning based on livestock size and distance. Delivery charges apply and are confirmed with you over a phone call before final order confirmation — no minimum order amount is required.",
      },
      {
        question: "What is the maximum delivery time for MBO orders?",
        answer:
          "Live animals and aquatic plants are dispatched Monday through Thursday after a 48-hour quarantine check, with a maximum delivery time of 7 days from order confirmation.",
      },
      {
        question: "What payment methods are accepted (including Pay by QR & COD)?",
        answer:
          "We accept Pay by BharatPe UPI QR Code (BHARATPE2E0V0J6X4F58370@unitype · SOURAV PAUL), UPI (GPay, PhonePe, Paytm, BHIM), Credit/Debit Cards, NetBanking, and Cash on Delivery (COD — requires 50% advance via UPI QR, with the remaining 50% and delivery charges collected before shipment). All payments are verified on our server before order placement.",
      },
      {
        question: "What is the delivery radius for MBO orders?",
        answer:
          "We deliver across PIN codes within 30 km of Milannagar, Rathtala, Kanchrapara (PIN 743145). Delivery charges are discussed and informed before order confirmation.",
      },
    ],
  },
  {
    id: "live-arrival-returns",
    title: "Live Arrival & Returns",
    items: [
      {
        question: "What is MBO's Live Arrival / DOA (Dead on Arrival) Policy?",
        answer:
          "MBO guarantees live arrival in insulated oxygenated packaging. If any livestock arrives DOA, send an uninterrupted 360-degree unboxing video starting from the sealed parcel label within 3 hours of delivery to WhatsApp +91 8240087372 or themysteryandbeautyoftheocean@gmail.com.",
      },
      {
        question: "How are DOA refunds or replacements issued?",
        answer:
          "Once verified via the unboxing video within the 3-hour window, we issue an instant store credit voucher or free livestock replacement in your next order (or a pro-rata refund for the affected specimen value; shipping fees are non-refundable).",
      },
      {
        question: "What if I miss the courier delivery attempt?",
        answer:
          "Live arrival guarantee is void if a delivery attempt fails due to an incorrect address, unreachable phone number, or rescheduled delivery. Please keep your phone active on the expected delivery day.",
      },
    ],
  },
];

export const STORE_INFO = {
  brandFull: "THE MYSTERY & BEAUTY OF THE OCEAN (MBO)",
  brandShort: "MBO",
  brandSub: "The Mystery & Beauty of the Ocean",
  ownerName: "SOURAV PAUL",
  logoUrl: "/images/mbo-logo.jpg",
  tagline: "A world of underwater wonders",
  phoneDisplay: "+91 8240087372",
  phoneRaw: "8240087372",
  whatsappUrl:
    "https://wa.me/918240087372?text=Hi%20MBO%20(The%20Mystery%20%26%20Beauty%20of%20the%20Ocean)%2C%20I%20would%20like%20to%20know%20more%20about%20your%20aquarium%20products.",
  email: "themysteryandbeautyoftheocean@gmail.com",
  facebookUrl: "https://www.facebook.com/share/1A6aDehvKn/",
  address: "Milannagar , Rathtala , Kanchrapara Pin - 743145",
  mapsUrl:
    "https://www.google.com/maps/search/?api=1&query=Milannagar+Rathtala+Kanchrapara+743145+West+Bengal",
  hours: "Monday – Sunday: 10:00 AM – 8:30 PM IST (Live Dispatch: Mon–Thu)",
  marqueeText:
    "LIVE ARRIVAL GUARANTEE · CHARGEABLE PAN-INDIA SHIPPING · SAFE INSULATED PACKAGING · MON–THU LIVE DISPATCH · WHOLESALE ORDERS AVAILABLE",
};

export const PAYMENT_UPI_CONFIG = {
  upiId: "BHARATPE2E0V0J6X4F58370@unitype",
  merchantName: "SOURAV PAUL",
  providerLabel: "BharatPe · BHIM UPI",
};
