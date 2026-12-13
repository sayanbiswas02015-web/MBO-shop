import { NextRequest, NextResponse } from "next/server";
import { getAdminSessionIdFromCookies, requireAdmin } from "@/lib/auth";
import {
  AdminAuthError,
  changeAdminPassword,
  changeAdminRegisteredEmail,
} from "@/lib/admin-account-service";

export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;

  try {
    const body = (await req.json()) as {
      action?: "change_email" | "change_password";
      currentPassword?: string;
      newEmail?: string;
      newPassword?: string;
      confirmPassword?: string;
    };

    if (body.action === "change_email") {
      const updated = changeAdminRegisteredEmail({
        adminId: auth.admin.id,
        currentPassword: body.currentPassword || "",
        newEmail: body.newEmail || "",
      });
      return NextResponse.json({
        ok: true,
        admin: updated,
        message: `Registered email updated to ${updated.email}.`,
      });
    }

    if (body.action === "change_password") {
      if (
        body.confirmPassword !== undefined &&
        body.newPassword !== body.confirmPassword
      ) {
        return NextResponse.json(
          { error: "New password and confirm password do not match." },
          { status: 400 }
        );
      }

      const currentSid = await getAdminSessionIdFromCookies();
      const result = changeAdminPassword({
        adminId: auth.admin.id,
        currentPassword: body.currentPassword || "",
        newPassword: body.newPassword || "",
        keepSessionId: currentSid,
      });
      return NextResponse.json({
        ok: true,
        revokedOtherSessions: result.revokedOtherSessions,
        message: "Administrator password updated successfully.",
      });
    }

    return NextResponse.json({ error: "Invalid account action." }, { status: 400 });
  } catch (err) {
    if (err instanceof AdminAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not update administrator account." }, { status: 500 });
  }
}
