-- قاعدة بيانات المتجر (Cloudflare D1) — شغّل الملف ده مرة واحدة عند الإعداد
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  category TEXT DEFAULT 'عام',
  price REAL NOT NULL DEFAULT 0,
  old_price REAL,
  emoji TEXT DEFAULT '🛍️',
  image TEXT DEFAULT '',
  description TEXT DEFAULT '',
  stock INTEGER DEFAULT 0,
  active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT UNIQUE NOT NULL,
  address TEXT DEFAULT '',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER REFERENCES customers(id),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  subtotal REAL DEFAULT 0,
  shipping REAL DEFAULT 0,
  total REAL DEFAULT 0,
  status TEXT DEFAULT 'جديد',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER REFERENCES orders(id),
  product_id INTEGER,
  name TEXT,
  price REAL,
  qty INTEGER DEFAULT 1
);

-- منتجات تجريبية (عدّلها أو امسحها من لوحة التحكم)
INSERT INTO products (name, category, price, old_price, emoji, description, stock) VALUES
('سماعات بلوتوث لاسلكية','إلكترونيات',499,799,'🎧','صوت نقي، عزل ضوضاء، وبطارية تدوم 30 ساعة.',50),
('ساعة ذكية','إلكترونيات',899,1299,'⌚','قياس نبض القلب والنوم، وشاشة لمس ملونة.',40),
('باور بانك 20000 مللي أمبير','إلكترونيات',350,NULL,'🔋','شحن سريع ومنفذين USB، يكفي 4 شحنات كاملة.',80),
('لوحة مفاتيح ميكانيكية','إلكترونيات',1100,NULL,'⌨️','إضاءة RGB ومفاتيح سريعة الاستجابة.',25),
('حذاء رياضي','أزياء',750,950,'👟','خفيف ومريح، مناسب للجري والمشي اليومي.',60),
('حقيبة ظهر عصرية','أزياء',450,NULL,'🎒','جيب مبطن للابتوب وخامة ضد الماء.',45),
('نظارة شمسية','أزياء',299,NULL,'🕶️','حماية UV400 وتصميم يناسب كل الوجوه.',70),
('ماكينة قهوة','المنزل',1850,NULL,'☕','إسبريسو وكابتشينو في البيت بضغطة واحدة.',15),
('خلاط كهربائي','المنزل',950,1200,'🍹','محرك قوي 800 واط ووعاء زجاجي 1.5 لتر.',30),
('مصباح مكتب LED','المنزل',250,NULL,'💡','إضاءة قابلة للتعديل وحماية للعين.',90),
('كرسي مكتب مريح','المنزل',2450,NULL,'🪑','دعم للظهر وارتفاع قابل للتعديل.',12),
('عطر شرقي فاخر','عناية وجمال',550,700,'🌸','عود ومسك، ثبات يدوم طوال اليوم.',55);
