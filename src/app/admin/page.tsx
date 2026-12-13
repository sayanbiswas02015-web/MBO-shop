import { notFound } from "next/navigation";

// Public /admin route is disabled for security; private admin portal is at /mbo-control
export default function BlockedAdminRoute() {
  notFound();
}
