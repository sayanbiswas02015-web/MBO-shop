import { describe, it } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import { sendCustomerPasswordOtpEmail, sendDirectAdminPasswordEmail } from "../src/lib/mailer";
import { getDb } from "../src/lib/db";
import {
  authenticateCustomerCredentials,
  issueCustomerPasswordOtp,
  registerCustomerAccount,
  resetCustomerPasswordWithToken,
  verifyCustomerPasswordOtp,
} from "../src/lib/customer-service";

function startLoopbackSmtpServer(): Promise<{
  port: number;
  getCapturedData: () => string;
  close: () => Promise<void>;
}> {
  return new Promise((resolve) => {
    let captured = "";
    const server = net.createServer((socket) => {
      socket.write("220 localhost ESMTP MBO-Test\r\n");
      let inData = false;
      let authStep = 0;

      socket.on("data", (chunk) => {
        const text = chunk.toString("utf8");
        if (inData) {
          captured += text;
          if (captured.includes("\r\n.\r\n") || captured.endsWith("\n.\r\n")) {
            inData = false;
            socket.write("250 2.0.0 OK queued\r\n");
          }
          return;
        }

        const lines = text.split(/\r?\n/).filter(Boolean);
        for (const line of lines) {
          const upper = line.toUpperCase();
          if (authStep > 0) {
            if (authStep === 1) {
              authStep = 2;
              socket.write("334 UGFzc3dvcmQ6\r\n");
            } else {
              authStep = 0;
              socket.write("235 2.7.0 Authentication successful\r\n");
            }
            continue;
          }
          if (upper.startsWith("EHLO") || upper.startsWith("HELO")) {
            socket.write("250-localhost\r\n250 AUTH LOGIN PLAIN\r\n");
          } else if (upper.startsWith("AUTH PLAIN")) {
            socket.write("235 2.7.0 Authentication successful\r\n");
          } else if (upper.startsWith("AUTH LOGIN")) {
            authStep = 1;
            socket.write("334 VXNlcm5hbWU6\r\n");
          } else if (upper.startsWith("MAIL FROM:") || upper.startsWith("RCPT TO:")) {
            socket.write("250 2.1.0 OK\r\n");
          } else if (upper === "DATA") {
            inData = true;
            socket.write("354 End data with <CR><LF>.<CR><LF>\r\n");
          } else if (upper === "QUIT") {
            socket.write("221 2.0.0 Bye\r\n");
            socket.end();
          } else {
            socket.write("250 OK\r\n");
          }
        }
      });
    });

    server.listen(0, "127.0.0.1", () => {
      const addr = server.address() as net.AddressInfo;
      resolve({
        port: addr.port,
        getCapturedData: () => captured,
        close: () =>
          new Promise<void>((res) => {
            server.close(() => res());
          }),
      });
    });
  });
}

describe("Admin Forgot Password Direct Mailer", () => {
  it("reports unconfigured explicitly when SMTP host/user/pass are missing", async () => {
    const res = await sendDirectAdminPasswordEmail({
      toEmail: "admin@example.com",
      adminName: "MBO Store Owner",
      username: "mboadmin",
      passwordValue: "SecretPass123",
      loginUrl: "http://localhost:3000/mbo-control/login",
      isTemporary: false,
      smtpOverride: {
        host: "",
        port: 587,
        user: "",
        pass: "",
        from: "noreply@example.com",
      },
    });
    assert.equal(res.delivered, false);
    assert.equal(res.mode, "unconfigured");
    assert.ok(res.error && res.error.includes("SMTP"));
  });

  it("delivers direct administrator password email over live SMTP via nodemailer", async () => {
    const smtp = await startLoopbackSmtpServer();
    try {
      const res = await sendDirectAdminPasswordEmail({
        toEmail: "themysteryandbeautyoftheocean@gmail.com",
        adminName: "MBO Store Owner",
        username: "mboadmin",
        passwordValue: "TestPass#2026",
        loginUrl: "http://localhost:3000/mbo-control/login",
        isTemporary: false,
        smtpOverride: {
          host: "127.0.0.1",
          port: smtp.port,
          user: "mbo-mailer@example.com",
          pass: "app-password-test",
          from: "themysteryandbeautyoftheocean@gmail.com",
        },
      });
      assert.equal(res.delivered, true, `SMTP send failed: ${res.error}`);
      assert.equal(res.mode, "smtp");

      const mailRaw = smtp.getCapturedData().replace(/=\r?\n/g, "");
      assert.ok(mailRaw.includes("MBO Control - Admin Login Password"));
      assert.ok(mailRaw.includes("mboadmin"));
      assert.ok(mailRaw.includes("TestPass#2026"));
      assert.ok(mailRaw.includes("http://localhost:3000/mbo-control/login"));
    } finally {
      await smtp.close();
    }
  });
});

describe("Customer Forgot Password Email OTP & Reset Flow", () => {
  it("delivers 6-digit customer OTP email over live SMTP via nodemailer", async () => {
    const smtp = await startLoopbackSmtpServer();
    try {
      const res = await sendCustomerPasswordOtpEmail({
        toEmail: "cust-otp@example.com",
        customerName: "Sayan Aquarist",
        otpCode: "482917",
        expiresMinutes: 10,
        smtpOverride: {
          host: "127.0.0.1",
          port: smtp.port,
          user: "mbo-mailer@example.com",
          pass: "app-password-test",
          from: "themysteryandbeautyoftheocean@gmail.com",
        },
      });
      assert.equal(res.delivered, true, `SMTP send failed: ${res.error}`);
      assert.equal(res.mode, "smtp");

      const mailRaw = smtp.getCapturedData().replace(/=\r?\n/g, "");
      assert.ok(mailRaw.includes("482917"));
      assert.ok(mailRaw.includes("Sayan Aquarist"));
      assert.ok(mailRaw.includes("Customer Account Password Reset"));
    } finally {
      await smtp.close();
    }
  });

  it("issues OTP, rejects wrong OTP, verifies matching OTP, and resets password securely", () => {
    const db = getDb();
    const email = `otp.flow.${Date.now()}@example.com`;
    let accountId: string | null = null;
    let customerId: string | null = null;

    try {
      const created = registerCustomerAccount({
        name: "OTP Reset Tester",
        email,
        phone: "9876501122",
        password: "OldPassword#1",
      });
      accountId = created.id;
      customerId = created.customerId;

      const missing = issueCustomerPasswordOtp(`nonexistent.${Date.now()}@example.com`);
      assert.equal(missing.ok, false);
      if (!missing.ok) assert.equal(missing.status, 404);

      const issued = issueCustomerPasswordOtp(email);
      assert.equal(issued.ok, true);
      if (!issued.ok) return;
      assert.match(issued.otpCode, /^\d{6}$/);

      // Wrong OTP should fail and decrement remaining attempts
      const wrongOtp = issued.otpCode === "000000" ? "111111" : "000000";
      const badVerify = verifyCustomerPasswordOtp(email, wrongOtp);
      assert.equal(badVerify.ok, false);
      if (!badVerify.ok) assert.match(badVerify.error, /Invalid OTP/i);

      // Correct OTP yields reset token
      const goodVerify = verifyCustomerPasswordOtp(email, issued.otpCode);
      assert.equal(goodVerify.ok, true);
      if (!goodVerify.ok) return;
      assert.ok(goodVerify.resetToken.length >= 32);

      // Reset password using verified token
      const resetRes = resetCustomerPasswordWithToken({
        email,
        resetToken: goodVerify.resetToken,
        newPassword: "NewPassword#2026",
      });
      assert.equal(resetRes.ok, true);

      // Old password fails, new password authenticates cleanly
      assert.equal(authenticateCustomerCredentials(email, "OldPassword#1"), null);
      const signedIn = authenticateCustomerCredentials(email, "NewPassword#2026");
      assert.ok(signedIn);
      assert.equal(signedIn.email, email);

      // Replaying consumed reset token must fail
      const replay = resetCustomerPasswordWithToken({
        email,
        resetToken: goodVerify.resetToken,
        newPassword: "AnotherPassword#3",
      });
      assert.equal(replay.ok, false);
    } finally {
      if (accountId) {
        db.prepare("DELETE FROM customer_password_otps WHERE account_id = ?").run(accountId);
        db.prepare("DELETE FROM customer_sessions WHERE account_id = ?").run(accountId);
        db.prepare("DELETE FROM customer_accounts WHERE id = ?").run(accountId);
      }
      if (customerId) {
        db.prepare("DELETE FROM customers WHERE id = ?").run(customerId);
      }
    }
  });
});
