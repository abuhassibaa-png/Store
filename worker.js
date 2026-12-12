/**
 * Store CRM — Cloudflare Worker API (مجاني بالكامل على الخطة المجانية)
 * قاعدة البيانات: Cloudflare D1 (binding باسم DB)
 * كلمة سر لوحة التحكم: Secret باسم ADMIN_PASSWORD
 */
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,Authorization"
};
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", ...CORS } });

function isAdmin(req, env) {
  const auth = req.headers.get("Authorization") || "";
  return env.ADMIN_PASSWORD && auth === "Bearer " + env.ADMIN_PASSWORD;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const path = url.pathname;
    const method = req.method;
    if (method === "OPTIONS") return new Response(null, { headers: CORS });

    try {
      /* ---------- عام: المنتجات ---------- */
      if (path === "/api/products" && method === "GET") {
        const { results } = await env.DB.prepare(
          "SELECT * FROM products WHERE active=1 ORDER BY id DESC").all();
        return json(results);
      }

      /* ---------- عام: إنشاء طلب ---------- */
      if (path === "/api/orders" && method === "POST") {
        const body = await req.json();
        const { name, phone, address, notes, items } = body || {};
        if (!name || !phone || !Array.isArray(items) || !items.length)
          return json({ error: "الاسم ورقم الموبايل والمنتجات مطلوبة" }, 400);

        // التحقق من المنتجات والأسعار من قاعدة البيانات (مش من العميل)
        let subtotal = 0; const lines = [];
        for (const it of items) {
          const p = await env.DB.prepare(
            "SELECT * FROM products WHERE id=? AND active=1").bind(it.id).first();
          if (!p) return json({ error: "منتج غير موجود: " + it.id }, 400);
          const qty = Math.max(1, parseInt(it.qty) || 1);
          subtotal += p.price * qty;
          lines.push({ id: p.id, name: p.name, price: p.price, qty });
        }
        const FREE_OVER = parseFloat(env.FREE_SHIPPING_OVER || "1000");
        const FEE = parseFloat(env.SHIPPING_FEE || "60");
        const shipping = FREE_OVER && subtotal >= FREE_OVER ? 0 : FEE;
        const total = subtotal + shipping;

        // العميل: إنشاء أو تحديث برقم الموبايل
        await env.DB.prepare(
          `INSERT INTO customers (name, phone, address) VALUES (?,?,?)
           ON CONFLICT(phone) DO UPDATE SET name=excluded.name, address=excluded.address`
        ).bind(name, phone, address || "").run();
        const customer = await env.DB.prepare(
          "SELECT id FROM customers WHERE phone=?").bind(phone).first();

        const order = await env.DB.prepare(
          `INSERT INTO orders (customer_id, name, phone, address, notes, subtotal, shipping, total)
           VALUES (?,?,?,?,?,?,?,?) RETURNING id`
        ).bind(customer.id, name, phone, address || "", notes || "", subtotal, shipping, total).first();

        for (const l of lines) {
          await env.DB.prepare(
            "INSERT INTO order_items (order_id, product_id, name, price, qty) VALUES (?,?,?,?,?)"
          ).bind(order.id, l.id, l.name, l.price, l.qty).run();
          await env.DB.prepare(
            "UPDATE products SET stock = MAX(stock - ?, 0) WHERE id=?").bind(l.qty, l.id).run();
        }
        return json({ ok: true, orderId: order.id, subtotal, shipping, total }, 201);
      }

      /* ---------- لوحة التحكم (محمية بكلمة سر) ---------- */
      if (path.startsWith("/api/admin/")) {
        if (!isAdmin(req, env)) return json({ error: "غير مصرح" }, 401);

        if (path === "/api/admin/stats" && method === "GET") {
          const one = async sql => (await env.DB.prepare(sql).first()) || {};
          const orders = await one("SELECT COUNT(*) c, COALESCE(SUM(total),0) rev FROM orders");
          const today = await one("SELECT COUNT(*) c, COALESCE(SUM(total),0) rev FROM orders WHERE date(created_at)=date('now')");
          const products = await one("SELECT COUNT(*) c FROM products");
          const customers = await one("SELECT COUNT(*) c FROM customers");
          const byStatus = (await env.DB.prepare(
            "SELECT status, COUNT(*) c FROM orders GROUP BY status").all()).results;
          const recent = (await env.DB.prepare(
            "SELECT * FROM orders ORDER BY id DESC LIMIT 8").all()).results;
          return json({ orders, today, products: products.c, customers: customers.c, byStatus, recent });
        }

        if (path === "/api/admin/products" && method === "GET") {
          const { results } = await env.DB.prepare("SELECT * FROM products ORDER BY id DESC").all();
          return json(results);
        }
        if (path === "/api/admin/products" && method === "POST") {
          const b = await req.json();
          const r = await env.DB.prepare(
            `INSERT INTO products (name, category, price, old_price, emoji, image, description, stock, active)
             VALUES (?,?,?,?,?,?,?,?,?) RETURNING id`
          ).bind(b.name, b.category || "عام", b.price || 0, b.old_price || null,
                 b.emoji || "🛍️", b.image || "", b.description || "",
                 b.stock || 0, b.active === 0 ? 0 : 1).first();
          return json({ ok: true, id: r.id }, 201);
        }
        const pm = path.match(/^\/api\/admin\/products\/(\d+)$/);
        if (pm && method === "PUT") {
          const b = await req.json();
          await env.DB.prepare(
            `UPDATE products SET name=?, category=?, price=?, old_price=?, emoji=?, image=?,
             description=?, stock=?, active=? WHERE id=?`
          ).bind(b.name, b.category || "عام", b.price || 0, b.old_price || null,
                 b.emoji || "🛍️", b.image || "", b.description || "",
                 b.stock || 0, b.active === 0 ? 0 : 1, pm[1]).run();
          return json({ ok: true });
        }
        if (pm && method === "DELETE") {
          await env.DB.prepare("DELETE FROM products WHERE id=?").bind(pm[1]).run();
          return json({ ok: true });
        }

        if (path === "/api/admin/orders" && method === "GET") {
          const status = url.searchParams.get("status");
          const q = status
            ? env.DB.prepare("SELECT * FROM orders WHERE status=? ORDER BY id DESC").bind(status)
            : env.DB.prepare("SELECT * FROM orders ORDER BY id DESC");
          const orders = (await q.all()).results;
          for (const o of orders) {
            o.items = (await env.DB.prepare(
              "SELECT * FROM order_items WHERE order_id=?").bind(o.id).all()).results;
          }
          return json(orders);
        }
        const om = path.match(/^\/api\/admin\/orders\/(\d+)$/);
        if (om && method === "PUT") {
          const b = await req.json();
          const allowed = ["جديد","قيد التجهيز","تم الشحن","تم التسليم","ملغي"];
          if (!allowed.includes(b.status)) return json({ error: "حالة غير صحيحة" }, 400);
          await env.DB.prepare("UPDATE orders SET status=? WHERE id=?").bind(b.status, om[1]).run();
          return json({ ok: true });
        }

        if (path === "/api/admin/customers" && method === "GET") {
          const { results } = await env.DB.prepare(
            `SELECT c.*, COUNT(o.id) orders_count, COALESCE(SUM(o.total),0) total_spent,
                    MAX(o.created_at) last_order
             FROM customers c LEFT JOIN orders o ON o.customer_id=c.id
             GROUP BY c.id ORDER BY total_spent DESC`).all();
          return json(results);
        }
      }

      return json({ error: "غير موجود" }, 404);
    } catch (e) {
      return json({ error: "خطأ في السيرفر", detail: String(e) }, 500);
    }
  }
};
