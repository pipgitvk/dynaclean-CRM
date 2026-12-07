/** @type {import('next').NextConfig} */
const nextConfig = {
  logging: {
    incomingRequests: false,
  },
  /** Large CRM app — lowers peak RAM during `next build` on small VPS hosts. */
  experimental: {
    webpackMemoryOptimizations: true,
  },
  serverExternalPackages: ["face-api.js", "@tensorflow/tfjs", "node-cron"],
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
      {
        protocol: "https",
        hostname: "dynacleanindustries.com",
      },
    ],
  },
  async rewrites() {
    return {
      afterFiles: [
        {
          source: "/admin-dashboard/gem-crm/support/l1-links/:path*",
          destination: "/admin-dashboard/gem-crm/l1-links-sales/:path*",
        },
        {
          source: "/admin-dashboard/gem-crm/support/direct-l1-links/:path*",
          destination: "/admin-dashboard/gem-crm/l1-links-direct/:path*",
        },
        {
          source: "/director-dashboard/:path+",
          destination: "/user-dashboard/:path+",
        },
        {
          source: "/warehouse-incharge/:path+",
          destination: "/user-dashboard/:path+",
        },
        // Handle common misspellings/pluralizations for expense attachments
        {
          source: "/expenses_attachments/:path*",
          destination: "/expense_attachments/:path*",
        },
        {
          source: "/expenses_atachments/:path*",
          destination: "/expense_attachments/:path*",
        },
        {
          source: "/expense_atachments/:path*",
          destination: "/expense_attachments/:path*",
        },
        {
          source: "/expenses-attachments/:path*",
          destination: "/expense_attachments/:path*",
        },
        // Serve uploaded files via catch-all API route (query-string rewrites do not
        // reliably pass :path* into ?path=, which caused {"error":"File path required"}).
        {
          source: "/uploads/:path*",
          destination: "/api/serve/:path*",
        },
        // Serve company documents via catch-all API route
        {
          source: "/company_documents/:path*",
          destination: "/api/serve/:path*",
        },
        // Order invoice / e-way bill uploads (public/Order/accounts/)
        {
          source: "/Order/:path*",
          destination: "/api/serve/Order/:path*",
        },
        {
          source: "/attachments/:path*",
          destination: "/api/serve/attachments/:path*",
        },
        {
          source: "/completion_files/:path*",
          destination: "/api/serve/completion_files/:path*",
        },
      ],
      beforeFiles: [],
      fallback: [],
    };
  },
};

export default nextConfig;
