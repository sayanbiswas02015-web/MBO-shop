import { NextRequest, NextResponse } from "next/server";
import { resetCustomerPasswordWithToken } from "@/lib/customer-service";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      email?: string;
      resetToken?: string;
      newPassword?: string;
      confirmPassword?: string;
    };

    if (
      body.confirmPassword !== undefined &&
      body.newPassword !== body.confirmPassword
    ) {
      return NextResponse.json(
        { error: "New password and confirm password do not match." },
        { status: 400 }
      );
    }

    const result = resetCustomerPasswordWithToken({
      email: body.email || "",
      resetToken: body.resetToken || "",
      newPassword: body.newPassword || "",
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({
      ok: true,
      email: result.email,
      message: "Your new password has been saved! Please sign in.",
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not reset password.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
