export function buildOpenApiSpec() {
  return {
    openapi: "3.0.3",
    info: {
      title: "AngryVPN API",
      version: "1.0.0",
      description:
        "AngryVPN backend service powered by Node.js, Express, TypeScript, Prisma, PostgreSQL, Redis, JWT + Refresh Token rotation, RBAC, and Marzban Xray orchestration.",
    },
    servers: [
      { url: "http://localhost:8080", description: "Local Docker / Dev API" },
    ],
    tags: [
      { name: "System", description: "Health checks for Postgres, Redis, and Marzban" },
      { name: "Public", description: "Catalog, server nodes, and Rute Pintar split routing" },
      { name: "Auth", description: "JWT Access + Rotating Refresh Token authentication and RBAC profile" },
      { name: "Portal", description: "Customer trials, orders, payment proofs, and reseller portal" },
      { name: "Subscriptions", description: "Clash, v2rayNG, Shadowrocket, base64, and QR profile downloads" },
      { name: "Admin", description: "Operator & RBAC ADMIN verification and node telemetry endpoints" },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
          description: "Short-lived JWT access token returned by login/refresh/trials/orders.",
        },
        AdminKeyAuth: {
          type: "apiKey",
          in: "header",
          name: "X-Admin-Key",
          description: "Operator API key or authenticated user with role ADMIN.",
        },
      },
      schemas: {
        ErrorResponse: {
          type: "object",
          properties: {
            error: { type: "string" },
            detail: { type: "string" },
          },
          required: ["detail"],
        },
        UserInfo: {
          type: "object",
          properties: {
            id: { type: "string" },
            handle: { type: "string" },
            display_name: { type: "string" },
            role: { type: "string", enum: ["USER", "RESELLER", "ADMIN"] },
            reseller_code: { type: "string", nullable: true },
          },
        },
        TokenSessionResponse: {
          type: "object",
          properties: {
            access_token: { type: "string" },
            refresh_token: { type: "string" },
            token_type: { type: "string", example: "bearer" },
            expires_in: { type: "integer", example: 900 },
            user: { $ref: "#/components/schemas/UserInfo" },
          },
        },
        OrderSummary: {
          type: "object",
          properties: {
            id: { type: "string" },
            order_code: { type: "string" },
            tier: { type: "string" },
            duration_months: { type: "integer" },
            device_count: { type: "integer" },
            amount_idr: { type: "integer" },
            payment_method: { type: "string" },
            payment_reference: { type: "string", nullable: true },
            reseller_code: { type: "string", nullable: true },
            reseller_commission_idr: { type: "integer" },
            status: { type: "string" },
            created_at: { type: "string", format: "date-time" },
            verified_at: { type: "string", format: "date-time", nullable: true },
          },
        },
        SubscriptionSummary: {
          type: "object",
          properties: {
            id: { type: "string" },
            marzban_username: { type: "string" },
            sub_token: { type: "string" },
            plan_code: { type: "string" },
            max_devices: { type: "integer" },
            monthly_quota_gb: { type: "integer" },
            total_quota_bytes: { type: "integer" },
            used_bytes: { type: "integer" },
            status: { type: "string" },
            expires_at: { type: "string", format: "date-time" },
            clash_yaml_url: { type: "string" },
            v2rayng_rules_url: { type: "string" },
            shadowrocket_conf_url: { type: "string" },
            raw_links: { type: "array", items: { type: "string" } },
          },
        },
      },
    },
    paths: {
      "/health": {
        get: {
          tags: ["System"],
          summary: "Check PostgreSQL, Redis, and Marzban health",
          responses: {
            "200": { description: "Service telemetry status" },
          },
        },
      },
      "/api/plans": {
        get: {
          tags: ["Public"],
          summary: "List plan matrix and trial specification (cached in Redis)",
          responses: { "200": { description: "Plan catalog" } },
        },
      },
      "/api/nodes/status": {
        get: {
          tags: ["Public"],
          summary: "List gateway locations and health (cached in Redis)",
          responses: { "200": { description: "Gateway node directory" } },
        },
      },
      "/api/routing/check": {
        get: {
          tags: ["Public"],
          summary: "Simulate Rute Pintar split-route decision for a domain or IP",
          parameters: [
            { name: "target", in: "query", required: true, schema: { type: "string" } },
          ],
          responses: {
            "200": { description: "DIRECT, TUNNEL, or BLACKHOLE verdict" },
          },
        },
      },
      "/api/auth/login": {
        post: {
          tags: ["Auth"],
          summary: "Authenticate customer/reseller/admin and issue access + refresh tokens",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["handle", "password"],
                  properties: {
                    handle: { type: "string" },
                    password: { type: "string" },
                  },
                },
              },
            },
          },
          responses: {
            "200": {
              description: "Authenticated session",
              content: { "application/json": { schema: { $ref: "#/components/schemas/TokenSessionResponse" } } },
            },
            "401": { description: "Invalid credentials" },
            "429": { description: "Rate limit exceeded" },
          },
        },
      },
      "/api/auth/refresh": {
        post: {
          tags: ["Auth"],
          summary: "Rotate refresh token and issue a fresh JWT access token",
          requestBody: {
            required: false,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: { refresh_token: { type: "string" } },
                },
              },
            },
          },
          responses: {
            "200": {
              description: "Rotated access + refresh token pair",
              content: { "application/json": { schema: { $ref: "#/components/schemas/TokenSessionResponse" } } },
            },
            "401": { description: "Expired, revoked, or reused refresh token" },
          },
        },
      },
      "/api/auth/logout": {
        post: {
          tags: ["Auth"],
          summary: "Revoke active refresh token and clear session cookie",
          responses: { "200": { description: "Logged out" } },
        },
      },
      "/api/auth/me": {
        get: {
          tags: ["Auth"],
          security: [{ bearerAuth: [] }],
          summary: "Return authenticated user identity and RBAC role",
          responses: { "200": { description: "Current user" }, "401": { description: "Unauthorized" } },
        },
      },
      "/api/trials": {
        post: {
          tags: ["Portal"],
          summary: "Claim a 1 GB / 7-day trial account provisioned in Marzban",
          responses: {
            "200": { description: "Trial provisioned and JWT tokens issued" },
            "409": { description: "Handle already claimed" },
            "429": { description: "Rate limit exceeded" },
          },
        },
      },
      "/api/orders": {
        post: {
          tags: ["Portal"],
          summary: "Create a monthly plan order (pending manual QRIS/Bank confirmation)",
          responses: { "200": { description: "Order created" }, "400": { description: "Invalid plan or referral" } },
        },
      },
      "/api/orders/addon": {
        post: {
          tags: ["Portal"],
          security: [{ bearerAuth: [] }],
          summary: "Create a +50 GB quota add-on order for paid subscribers",
          responses: { "200": { description: "Add-on order created" } },
        },
      },
      "/api/orders/{orderCode}/proof": {
        post: {
          tags: ["Portal"],
          security: [{ bearerAuth: [] }],
          summary: "Attach payment transfer reference to an order",
          parameters: [{ name: "orderCode", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "Order transitioned to awaiting_verification" } },
        },
      },
      "/api/portal/me": {
        get: {
          tags: ["Portal"],
          security: [{ bearerAuth: [] }],
          summary: "Retrieve portal state, subscriptions synced from Marzban, and order history",
          responses: { "200": { description: "Portal state" } },
        },
      },
      "/api/portal/reseller/activate": {
        post: {
          tags: ["Portal"],
          security: [{ bearerAuth: [] }],
          summary: "Activate reseller code (promotes RBAC role from USER to RESELLER)",
          responses: { "200": { description: "Reseller activated" } },
        },
      },
      "/api/portal/reseller/stats": {
        get: {
          tags: ["Portal"],
          security: [{ bearerAuth: [] }],
          summary: "Reseller-only earnings stats (RBAC RESELLER or ADMIN required)",
          responses: {
            "200": { description: "Commission stats" },
            "403": { description: "RBAC role RESELLER or ADMIN required" },
          },
        },
      },
      "/api/sub/{token}/clash.yaml": {
        get: {
          tags: ["Subscriptions"],
          summary: "Download Clash Meta YAML profile",
          parameters: [{ name: "token", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "YAML config" } },
        },
      },
      "/api/sub/{token}/v2rayng-rules.json": {
        get: {
          tags: ["Subscriptions"],
          summary: "Download v2rayNG JSON routing ruleset",
          parameters: [{ name: "token", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "JSON ruleset" } },
        },
      },
      "/api/sub/{token}/shadowrocket.conf": {
        get: {
          tags: ["Subscriptions"],
          summary: "Download Shadowrocket config file",
          parameters: [{ name: "token", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "Shadowrocket config" } },
        },
      },
      "/api/sub/{token}/sub.txt": {
        get: {
          tags: ["Subscriptions"],
          summary: "Download Base64 subscription feed",
          parameters: [{ name: "token", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "Base64 URI list" } },
        },
      },
      "/api/sub/{token}/qr.png": {
        get: {
          tags: ["Subscriptions"],
          summary: "Render subscription QR code PNG",
          parameters: [
            { name: "token", in: "path", required: true, schema: { type: "string" } },
            { name: "mode", in: "query", schema: { type: "string", enum: ["clash", "v2rayng", "sub", "first_link"] } },
          ],
          responses: { "200": { description: "PNG QR image" } },
        },
      },
      "/api/admin/overview": {
        get: {
          tags: ["Admin"],
          security: [{ AdminKeyAuth: [] }, { bearerAuth: [] }],
          summary: "Dashboard KPIs, revenue/quota/telemetry chart series, server list, and audit logs",
          responses: { "200": { description: "Full overview dataset" }, "403": { description: "Forbidden" } },
        },
      },
      "/api/admin/automation/run": {
        post: {
          tags: ["Admin"],
          security: [{ AdminKeyAuth: [] }, { bearerAuth: [] }],
          summary: "Execute immediate Marzban sync, expired subscription sweep, and live TCP node probes",
          responses: { "200": { description: "Automation run summary" } },
        },
      },
      "/api/admin/config": {
        get: {
          tags: ["Admin"],
          security: [{ AdminKeyAuth: [] }, { bearerAuth: [] }],
          summary: "Get dynamic VPN platform settings",
          responses: { "200": { description: "Platform settings" } },
        },
        patch: {
          tags: ["Admin"],
          security: [{ AdminKeyAuth: [] }, { bearerAuth: [] }],
          summary: "Update trial quota, reseller commission, automation toggles, or maintenance mode",
          responses: { "200": { description: "Updated platform settings" } },
        },
      },
      "/api/admin/subscriptions": {
        get: {
          tags: ["Admin"],
          security: [{ AdminKeyAuth: [] }, { bearerAuth: [] }],
          summary: "List VPN subscriptions with owner info",
          responses: { "200": { description: "Subscriptions list" } },
        },
      },
      "/api/admin/subscriptions/{subId}": {
        patch: {
          tags: ["Admin"],
          security: [{ AdminKeyAuth: [] }, { bearerAuth: [] }],
          summary: "Suspend/reactivate, add quota GB, or extend validity synced to Marzban",
          parameters: [{ name: "subId", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "Updated subscription" } },
        },
      },
      "/api/admin/customers": {
        get: {
          tags: ["Admin"],
          security: [{ AdminKeyAuth: [] }, { bearerAuth: [] }],
          summary: "List customers with RBAC roles and activity counts",
          responses: { "200": { description: "Customers list" } },
        },
      },
      "/api/admin/orders": {
        get: {
          tags: ["Admin"],
          security: [{ AdminKeyAuth: [] }, { bearerAuth: [] }],
          summary: "List latest 100 orders (RBAC ADMIN or X-Admin-Key)",
          responses: { "200": { description: "Orders list" }, "403": { description: "Forbidden" } },
        },
      },
      "/api/admin/orders/{orderCode}/approve": {
        post: {
          tags: ["Admin"],
          security: [{ AdminKeyAuth: [] }, { bearerAuth: [] }],
          summary: "Verify paid order, provision Marzban subscription, and accrue 15% reseller commission",
          parameters: [{ name: "orderCode", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "Order paid and provisioned" }, "403": { description: "Forbidden" } },
        },
      },
      "/api/admin/orders/{orderCode}/cancel": {
        post: {
          tags: ["Admin"],
          security: [{ AdminKeyAuth: [] }, { bearerAuth: [] }],
          summary: "Cancel unpaid order",
          parameters: [{ name: "orderCode", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "Order cancelled" } },
        },
      },
      "/api/admin/nodes/{nodeCode}": {
        patch: {
          tags: ["Admin"],
          security: [{ AdminKeyAuth: [] }, { bearerAuth: [] }],
          summary: "Update gateway node health telemetry and invalidate Redis cache",
          parameters: [{ name: "nodeCode", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "Updated node status" } },
        },
      },
      "/api/admin/users/{customerId}/role": {
        patch: {
          tags: ["Admin"],
          security: [{ AdminKeyAuth: [] }, { bearerAuth: [] }],
          summary: "Update account RBAC role (USER, RESELLER, ADMIN)",
          parameters: [{ name: "customerId", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "Updated user role" } },
        },
      },
    },
  };
}
