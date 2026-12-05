import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/"] }],
    sitemap: "https://unggaslabs.tech/sitemap.xml",
    host: "https://unggaslabs.tech",
  };
}
