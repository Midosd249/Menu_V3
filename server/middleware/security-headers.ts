import { defineEventHandler, setResponseHeader } from "h3";
import { SECURITY_HEADERS } from "@/lib/security-headers";

// Applies the shared security headers to every response the Nitro server
// produces (documents, server functions, API routes). Static assets are
// covered by the identical header block in vercel.json; a test keeps the
// two in sync. Returning nothing lets the request continue to its route.
export default defineEventHandler((event) => {
  for (const [name, value] of SECURITY_HEADERS) {
    setResponseHeader(event, name, value);
  }
});
