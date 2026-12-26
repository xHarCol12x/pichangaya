import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const PUBLIC_SUFFIX_DOMAINS = new Set([
    "vercel.app",
    "onrender.com",
    "railway.app",
    "netlify.app",
    "herokuapp.com",
    "fly.dev",
    "pages.dev",
    "workers.dev",
]);

const MULTI_PART_TLDS = new Set([
    "com.pe",
    "org.pe",
    "net.pe",
    "gob.pe",
    "edu.pe",
    "co.uk",
    "com.ar",
    "com.br",
    "com.co",
    "com.mx",
]);

const IPV4_REGEX = /^\d{1,3}(?:\.\d{1,3}){3}$/;

function getRegistrableDomain(hostname: string): string {
    const host = hostname.toLowerCase();
    if (host === "localhost" || host === "127.0.0.1" || host === "::1" || IPV4_REGEX.test(host) || host.includes(":")) {
        return host;
    }

    const parts = host.split(".").filter(Boolean);
    if (parts.length <= 2) {
        return host;
    }

    const lastTwo = parts.slice(-2).join(".");
    if (PUBLIC_SUFFIX_DOMAINS.has(lastTwo) || MULTI_PART_TLDS.has(lastTwo)) {
        return parts.slice(-3).join(".");
    }

    return lastTwo;
}

function isSameSiteApi(requestUrl: URL, apiUrlRaw: string | undefined): boolean {
    const target = (apiUrlRaw || "http://localhost:3001").trim();
    if (target.startsWith("/")) {
        return true;
    }

    try {
        const apiUrl = new URL(target);
        const reqHost = requestUrl.hostname.toLowerCase();
        const apiHost = apiUrl.hostname.toLowerCase();

        // Exact same host (including localhost / 127.0.0.1 across ports)
        if (reqHost === apiHost) {
            return true;
        }

        // Different IPs or localhost vs IP cannot share browser cookies
        if (
            reqHost === "localhost" ||
            apiHost === "localhost" ||
            IPV4_REGEX.test(reqHost) ||
            IPV4_REGEX.test(apiHost) ||
            reqHost.includes(":") ||
            apiHost.includes(":")
        ) {
            return false;
        }

        return getRegistrableDomain(reqHost) === getRegistrableDomain(apiHost);
    } catch {
        return false;
    }
}

export function proxy(request: NextRequest) {
    const { pathname } = request.nextUrl;

    if (!isSameSiteApi(request.nextUrl, process.env.NEXT_PUBLIC_API_URL)) {
        return NextResponse.next();
    }

    const hasAccessToken = Boolean(request.cookies.get("access_token")?.value);
    const hasRefreshToken = Boolean(request.cookies.get("refresh_token")?.value);

    if (pathname.startsWith("/dashboard")) {
        if (!hasAccessToken && !hasRefreshToken) {
            return NextResponse.redirect(new URL("/login", request.url));
        }
        return NextResponse.next();
    }

    // The API rejected this session: going back to the dashboard would loop
    const isSessionExpired = request.nextUrl.searchParams.get("session") === "expired";

    if (!isSessionExpired && (pathname === "/login" || pathname === "/register") && hasAccessToken) {
        return NextResponse.redirect(new URL("/dashboard", request.url));
    }

    return NextResponse.next();
}

export const config = {
    matcher: ["/dashboard/:path*", "/login", "/register"],
};
