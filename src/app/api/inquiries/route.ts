import { NextRequest, NextResponse } from "next/server";
import { createContactMessage, createWholesaleInquiry } from "@/lib/store-service";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      type: "wholesale" | "contact";
      fullName?: string;
      name?: string;
      email?: string;
      mobile?: string;
      phone?: string;
      buyerType?: string;
      addressPin?: string;
      requirements?: string;
      message?: string;
    };

    if (body.type === "wholesale") {
      if (!body.fullName?.trim() || !body.email?.trim() || !body.mobile?.trim() || !body.requirements?.trim()) {
        return NextResponse.json({ error: "Missing required wholesale inquiry fields." }, { status: 400 });
      }
      const record = createWholesaleInquiry({
        fullName: body.fullName.trim(),
        email: body.email.trim(),
        mobile: body.mobile.trim(),
        buyerType: body.buyerType || "Aquarium Retailer",
        addressPin: body.addressPin?.trim() || "",
        requirements: body.requirements.trim(),
      });
      return NextResponse.json({ record }, { status: 201 });
    }

    if (!body.name?.trim() || !body.email?.trim() || !body.message?.trim()) {
      return NextResponse.json({ error: "Name, email, and message are required." }, { status: 400 });
    }
    const record = createContactMessage({
      name: body.name.trim(),
      email: body.email.trim(),
      phone: body.phone?.trim() || "",
      message: body.message.trim(),
    });
    return NextResponse.json({ record }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to save inquiry." }, { status: 500 });
  }
}
